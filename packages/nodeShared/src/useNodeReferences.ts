import { computed, h, inject, nextTick, onScopeDispose, ref, render } from "vue";
import { useNode, useVueFlow } from "@vue-flow/core";
import { IconMusic } from "@tabler/icons-vue";
import { isTypeCompatible, validateConnection, type NodeData } from "@toonflow/nodes-scaffold/connection";
import { useNodeEvent } from "@toonflow/nodes-scaffold/nodeEvent";
import { isNodeOutput, type NodeInputValue, type NodeMediaValue } from "@toonflow/nodes-scaffold/values";
import type { MentionItem } from "x-sender";

export type ReferenceMention = MentionItem & { value: string; label?: string; dataType?: string; previewable?: boolean };
export type MaterialMention = {
  id: string;
  name: string;
  dataType: "IMAGE" | "VIDEO" | "AUDIO" | "STRING";
  source: string;
  sourceHandle: string;
  disabled: boolean;
  media?: NodeMediaValue;
  /** 角色卡等复合节点：选中时一并连入的所有有效输出端口。 */
  bundleHandles?: Array<{ sourceHandle: string; dataType: "IMAGE" | "VIDEO" | "AUDIO" | "STRING" }>;
  /** 用于列表展示的辅助标签（如「角色卡 · 画像+音色」）。 */
  badge?: string;
  isCharacter?: boolean;
};

const audioIconElement = document.createElement("div");
render(h(IconMusic, { color: "#409eff" }), audioIconElement);
const audioAvatar = `data:image/svg+xml,${encodeURIComponent(audioIconElement.innerHTML)}`;
render(null, audioIconElement);

export function useNodeReferences(handleId = "in") {
  const { id, node } = useNode<NodeData & { referenceOrder?: Record<string, string[]> }>();
  const flow = useVueFlow();
  const { findNode, removeEdges } = flow;
  const selectNodeAsset = inject<((targetId: string, targetHandleId: string) => Promise<{ source: string; sourceHandle: string } | undefined>) | undefined>("selectNodeAsset", undefined);
  let disposed = false;
  onScopeDispose(() => { disposed = true; });
  const inputValues = ref<NodeInputValue[]>([]);
  const previews = ref(new Map<string, string>());
  const refList = computed({
    get() {
      const order = new Map(node.data.referenceOrder?.[handleId]?.map((key, index) => [key, index]));
      return [...inputValues.value].sort((a, b) => (order.get(referenceKey(a)) ?? order.size) - (order.get(referenceKey(b)) ?? order.size));
    },
    set(values: NodeInputValue[]) {
      node.data.referenceOrder = { ...node.data.referenceOrder, [handleId]: values.map(referenceKey) };
    },
  });
  const referenceMentions = computed<ReferenceMention[]>(() => refList.value.flatMap((item, index) =>
    typeof item.dataType === "string" && ["IMAGE", "VIDEO", "AUDIO", "STRING", "FILE"].includes(item.dataType)
      ? [{
          id: referenceKey(item),
          label: findNode<NodeData>(item.source)?.data.label?.trim() || item.source,
          dataType: item.dataType,
          name: item.dataType === "AUDIO"
            ? `参考 ${index + 1}：${findNode<NodeData>(item.source)?.data.label?.trim() || item.value?.url.split(/[\\/]/).pop() || "音频"}`
            : `参考 ${index + 1}`,
          value: `{{ref ${index + 1}}}`,
          avatar: item.dataType === "AUDIO" ? audioAvatar : previews.value.get(referenceKey(item)) || undefined,
          previewable: item.dataType === "IMAGE" || item.dataType === "VIDEO",
        }]
      : []
  ));
  const materialMentions = computed<MaterialMention[]>(() => {
    const connectedKeys = new Set(
      flow.getEdges.value
        .filter(edge => edge.target === id && edge.targetHandle === handleId && edge.sourceHandle)
        .map(edge => referenceKey({ source: edge.source, sourceHandle: edge.sourceHandle! })),
    );
    const targetHandle = node.data.handles?.find(handle => handle.type === "target" && handle.id === handleId);
    return flow.getNodes.value.flatMap(sourceNode => {
      if (sourceNode.id === id) return [];
      const data = sourceNode.data as NodeData;
      const entries = (data.handles ?? []).flatMap<MaterialMention>(handle => {
        if (handle.type !== "source") return [];
        const connection = { source: sourceNode.id, sourceHandle: handle.id, target: id, targetHandle: handleId };
        const key = referenceKey(connection);
        if (connectedKeys.has(key)) return [];
        const output = data.outputs?.[handle.id];
        const valid = isNodeOutput(output) && isTypeCompatible(output.dataType, handle.dataType);
        const dataType = valid ? output.dataType : (Array.isArray(handle.dataType) ? handle.dataType : handle.dataType.split(","))
          .map(type => type.trim()).find(type => ["IMAGE", "VIDEO", "AUDIO", "STRING"].includes(type));
        if (dataType !== "IMAGE" && dataType !== "VIDEO" && dataType !== "AUDIO" && dataType !== "STRING") return [];
        return [{
          id: key,
          name: data.label?.trim() || sourceNode.id,
          dataType,
          source: sourceNode.id,
          sourceHandle: handle.id,
          disabled: !valid || (output.dataType === "STRING" && !output.value.trim()) || !flow.nodesConnectable.value
            || !targetHandle || !isTypeCompatible(output.dataType, targetHandle.dataType)
            || sourceNode.connectable === false || node.connectable === false
            || !validateConnection(connection, { sourceNode, targetNode: node, nodes: flow.getNodes.value, edges: flow.getEdges.value }),
          media: valid && (output.dataType === "IMAGE" || output.dataType === "VIDEO" || output.dataType === "AUDIO") ? output.value : undefined,
        }];
      });

      if (sourceNode.type === "remote-characterNode") {
        const usable = entries.filter(item => !item.disabled);
        if (!usable.length) return entries;
        const imageItem = usable.find(item => item.dataType === "IMAGE");
        const audioItem = usable.find(item => item.dataType === "AUDIO");
        const primary = imageItem ?? audioItem ?? usable[0]!;
        const bundleHandles = usable.map(item => ({ sourceHandle: item.sourceHandle, dataType: item.dataType }));
        const badge = imageItem && audioItem
          ? "角色卡 · 画像+音色"
          : imageItem
            ? "角色卡 · 仅画像"
            : audioItem
              ? "角色卡 · 仅音色"
              : "角色卡";
        return [{
          ...primary,
          bundleHandles,
          badge,
          isCharacter: true,
        }];
      }

      return entries;
    });
  });

  async function selectMaterialReference(referenceId: string) {
    if (disposed || findNode(id) !== node) return;
    const current = materialMentions.value.find(item => item.id === referenceId);
    if (!current || current.disabled) return;
    const sourceNode = findNode(current.source);
    const handlesToConnect = current.bundleHandles?.length
      ? current.bundleHandles.map(item => item.sourceHandle)
      : [current.sourceHandle];

    for (const sourceHandle of handlesToConnect) {
      const connection = { source: current.source, sourceHandle, target: id, targetHandle: handleId };
      const alreadyConnected = flow.getEdges.value.some(
        edge => edge.source === current.source && edge.sourceHandle === sourceHandle && edge.target === id && edge.targetHandle === handleId,
      );
      if (alreadyConnected) continue;
      if (sourceNode && !validateConnection(connection, { sourceNode, targetNode: node, nodes: flow.getNodes.value, edges: flow.getEdges.value })) {
        continue;
      }
      flow.addEdges({ id: crypto.randomUUID(), source: current.source, sourceHandle, target: id, targetHandle: handleId });
    }
    await nextTick();
    if (!disposed) return referenceMentions.value.find(item => item.id === referenceId);
  }

  async function selectAssetReference() {
    if (disposed || findNode(id) !== node) return;
    if (!selectNodeAsset) throw new Error("当前画布未提供全局素材库选择能力");
    const source = await selectNodeAsset(id, handleId);
    await nextTick();
    if (!disposed && source) return referenceMentions.value.find(item => item.id === referenceKey(source));
  }

  useNodeEvent().on(`input:${handleId}`, (values) => {
    inputValues.value = values;
    const ids = new Set(values.filter(item => item.dataType === "IMAGE" || item.dataType === "VIDEO").map(referenceKey));
    for (const key of previews.value.keys()) {
      if (!ids.has(key)) previews.value.delete(key);
    }
  });

  function setReferencePreview(item: NodeInputValue, url: string) {
    previews.value.set(referenceKey(item), url);
  }

  function removeReference(item: NodeInputValue) {
    removeEdges(edges => edges.filter(edge =>
      edge.target === id && edge.targetHandle === handleId && edge.source === item.source && edge.sourceHandle === item.sourceHandle
    ));
  }

  return { refList, referenceMentions, materialMentions, selectMaterialReference, selectAssetReference, setReferencePreview, removeReference };
}

function referenceKey(item: { source: string; sourceHandle: string }) {
  return encodeURIComponent(JSON.stringify([item.source, item.sourceHandle]));
}
