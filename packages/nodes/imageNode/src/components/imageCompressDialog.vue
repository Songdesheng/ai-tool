<template>
  <el-dialog
    v-model="visible"
    class="imageCompressDialog"
    title="压缩图片"
    width="min(560px, calc(100vw - 32px))"
    alignCenter
    appendToBody
    destroyOnClose
    :closeOnClickModal="!submitting"
    @closed="resetState">
    <div class="compressBody nodrag nopan nowheel" @keydown.stop>
      <div class="previewSummary">
        <div class="thumbBox">
          <img v-if="src" :src="src" alt="原图预览" draggable="false" />
        </div>
        <div class="statColumn">
          <div class="statRow">
            <span class="statLabel">原图</span>
            <span class="statValue">
              <template v-if="sourceWidth && sourceHeight">{{ sourceWidth }} × {{ sourceHeight }} px · </template>
              <strong>{{ sourceBytes > 0 ? formatBytes(sourceBytes) : "读取中…" }}</strong>
            </span>
          </div>
          <div class="statRow highlight">
            <span class="statLabel">压缩后</span>
            <span class="statValue">
              <template v-if="encoding">计算中…</template>
              <template v-else-if="previewResult">
                {{ previewResult.width }} × {{ previewResult.height }} px ·
                <strong>{{ formatBytes(previewResult.blob.size) }}</strong>
                <span v-if="savedPercent !== null" class="savedBadge" :class="{ larger: savedPercent < 0 }">
                  {{ savedPercent >= 0 ? `节省 ${savedPercent}%` : `增加 ${Math.abs(savedPercent)}%` }}
                </span>
              </template>
              <template v-else>—</template>
            </span>
          </div>
          <div v-if="previewResult" class="statHint">
            {{ previewResult.qualityLabel }}
          </div>
        </div>
      </div>

      <div class="optionSection">
        <div class="optionHeader">
          <span class="optionLabel">输出格式</span>
        </div>
        <div class="segmentedRow" role="group" aria-label="输出格式">
          <button
            v-for="item in formatOptions"
            :key="item.value"
            type="button"
            class="segButton"
            :class="{ active: format === item.value }"
            :disabled="submitting"
            :title="item.hint"
            @click="selectFormat(item.value)">
            {{ item.label }}
          </button>
        </div>
      </div>

      <div class="optionSection">
        <div class="optionHeader">
          <span class="optionLabel">压缩程度</span>
          <span v-if="format === 'png'" class="optionTip">PNG 为无损格式，可通过下方缩放尺寸减小体积</span>
        </div>
        <template v-if="format !== 'png'">
          <div class="chipRow" role="group" aria-label="压缩程度">
            <button
              v-for="item in availableModes"
              :key="item.value"
              type="button"
              class="chipButton"
              :class="{ active: mode === item.value }"
              :disabled="submitting"
              :title="item.hint"
              @click="mode = item.value">
              {{ item.label }}
            </button>
          </div>
          <div v-if="mode === 'targetSize'" class="targetSizeRow">
            <span class="subLabel">目标上限</span>
            <div class="presetRow" role="group" aria-label="常用目标体积">
              <button
                v-for="mb in targetSizePresets"
                :key="mb"
                type="button"
                class="miniChip"
                :class="{ active: targetSizeMb === mb }"
                :disabled="submitting"
                @click="targetSizeMb = mb">
                {{ mb }}M
              </button>
            </div>
            <el-input-number
              v-model="targetSizeMb"
              class="targetInput"
              size="small"
              :min="0.2"
              :max="50"
              :step="0.5"
              :precision="1"
              :disabled="submitting"
              controlsPosition="right"
              aria-label="自定义目标体积上限（MB）" />
            <span class="unitText">MB</span>
          </div>
        </template>
      </div>

      <div class="optionSection">
        <div class="optionHeader">
          <span class="optionLabel">最大边长</span>
          <span class="optionTip">超过限制时自动等比缩小，不超过则保持原分辨率</span>
        </div>
        <div class="chipRow" role="group" aria-label="最大边长限制">
          <button
            v-for="item in maxEdgeOptions"
            :key="item.value"
            type="button"
            class="chipButton"
            :class="{ active: maxEdge === item.value }"
            :disabled="submitting"
            @click="maxEdge = item.value">
            {{ item.label }}
          </button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="dialogFooter">
        <el-button :disabled="submitting" @click="visible = false">取消</el-button>
        <div class="footerActions">
          <el-button
            :loading="submitting && submitAction === 'replace'"
            :disabled="submitting || encoding || !previewResult"
            @click="applyReplace">
            覆盖当前图片
          </el-button>
          <el-button
            type="primary"
            :loading="submitting && submitAction === 'newNode'"
            :disabled="submitting || encoding || !previewResult"
            @click="applyNewNode">
            生成新节点
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from "vue";
import { useNode, useVueFlow } from "@vue-flow/core";
import { ElButton, ElDialog, ElInputNumber, ElMessage } from "element-plus";
import { uploadNodeFile, useNodeFiles, type NodeMediaValue } from "@toonflow/nodes-scaffold/runtime";
import { showNodeError } from "@toonflow/node-shared/showNodeError";

type CompressFormat = "jpeg" | "webp" | "png";
type CompressMode = "ultra" | "high" | "balanced" | "compact" | "targetSize";

type CompressedResult = {
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
  ext: string;
  qualityLabel: string;
};

const props = defineProps<{
  source?: NodeMediaValue;
  src: string;
  replaceSource: (file: File) => Promise<unknown>;
}>();

const { node } = useNode();
const { addEdges, addNodes, findNode, getNodes, nodeTypes } = useVueFlow();
const files = useNodeFiles();
const batchHistory = inject<(action: () => Promise<void>) => Promise<void>>("batchCanvasHistory", action => action());

const formatOptions: Array<{ value: CompressFormat; label: string; hint: string }> = [
  { value: "jpeg", label: "JPG", hint: "通用兼容性最好，各大平台与模型全支持" },
  { value: "webp", label: "WebP", hint: "同等画质下体积最小" },
  { value: "png", label: "PNG", hint: "100% 无损画质，保留透明背景" },
];

const modeOptions: Array<{ value: CompressMode; label: string; hint: string; quality?: number }> = [
  { value: "ultra", label: "超清 98%", hint: "98% 画质，肉眼几乎无损", quality: 0.98 },
  { value: "high", label: "轻度 92%", hint: "92% 画质，高画质小体积", quality: 0.92 },
  { value: "balanced", label: "均衡 82%", hint: "82% 画质，画质与体积均衡", quality: 0.82 },
  { value: "compact", label: "高压缩 72%", hint: "72% 画质，大幅减小文件体积", quality: 0.72 },
  { value: "targetSize", label: "按目标体积", hint: "自动二分寻优不超过上限的最高画质" },
];

const targetSizePresets = [1, 2, 5, 10] as const;

const maxEdgeOptions = [
  { value: 0, label: "保持原尺寸" },
  { value: 2048, label: "≤ 2048px" },
  { value: 1536, label: "≤ 1536px" },
  { value: 1024, label: "≤ 1024px" },
] as const;

const visible = ref(false);
const format = ref<CompressFormat>("jpeg");
const mode = ref<CompressMode>("high");
const targetSizeMb = ref(2);
const maxEdge = ref(0);
const sourceBytes = ref(0);
const sourceWidth = ref(0);
const sourceHeight = ref(0);
const encoding = ref(false);
const submitting = ref(false);
const submitAction = ref<"replace" | "newNode" | "">("");
const previewResult = ref<CompressedResult | null>(null);

let sourceBitmap: ImageBitmap | null = null;
let encodeController: AbortController | undefined;
let encodeTimer: ReturnType<typeof setTimeout> | undefined;

const availableModes = computed(() => modeOptions);

const savedPercent = computed(() => {
  if (!sourceBytes.value || !previewResult.value) return null;
  return Math.round(((sourceBytes.value - previewResult.value.blob.size) / sourceBytes.value) * 100);
});

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
}

function selectFormat(next: CompressFormat) {
  format.value = next;
}

function releaseBitmap() {
  sourceBitmap?.close();
  sourceBitmap = null;
}

function cancelEncode() {
  if (encodeTimer) {
    clearTimeout(encodeTimer);
    encodeTimer = undefined;
  }
  encodeController?.abort();
  encodeController = undefined;
}

function resetState() {
  cancelEncode();
  releaseBitmap();
  sourceBytes.value = 0;
  sourceWidth.value = 0;
  sourceHeight.value = 0;
  previewResult.value = null;
  encoding.value = false;
  submitting.value = false;
  submitAction.value = "";
}

function encodeCanvasBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      value => (value ? resolve(value) : reject(new Error("图片编码失败"))),
      mimeType,
      quality,
    );
  });
}

async function encodeToTargetSize(
  canvas: HTMLCanvasElement,
  targetFormat: "jpeg" | "webp",
  targetBytes: number,
  signal: AbortSignal,
): Promise<{ blob: Blob; qualityLabel: string }> {
  const mimeType = targetFormat === "jpeg" ? "image/jpeg" : "image/webp";
  const label = targetFormat === "jpeg" ? "JPG" : "WebP";
  signal.throwIfAborted();

  const top = await encodeCanvasBlob(canvas, mimeType, 0.99);
  signal.throwIfAborted();
  if (top.size <= targetBytes) {
    return { blob: top, qualityLabel: `${label} 99%（满足目标上限）` };
  }

  let low = 0.4;
  let high = 0.99;
  let bestBlob: Blob | undefined;
  let bestQuality = low;
  for (let step = 0; step < 6; step++) {
    signal.throwIfAborted();
    const mid = Math.round(((low + high) / 2) * 1000) / 1000;
    const candidate = await encodeCanvasBlob(canvas, mimeType, mid);
    signal.throwIfAborted();
    if (candidate.size <= targetBytes) {
      bestBlob = candidate;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
    }
  }
  if (bestBlob) {
    return { blob: bestBlob, qualityLabel: `${label} ${Math.round(bestQuality * 100)}%（自动寻优）` };
  }
  const fallback = await encodeCanvasBlob(canvas, mimeType, 0.35);
  return { blob: fallback, qualityLabel: `${label} 35%（最低兜底）` };
}

async function runEncode(signal: AbortSignal): Promise<CompressedResult> {
  const bitmap = sourceBitmap;
  if (!bitmap) throw new Error("原图尚未加载完成");

  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = maxEdge.value > 0 && longest > maxEdge.value ? maxEdge.value / longest : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建压缩画布");
  try {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (format.value === "jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    signal.throwIfAborted();

    if (format.value === "png") {
      const blob = await encodeCanvasBlob(canvas, "image/png");
      return { blob, width, height, mimeType: "image/png", ext: "png", qualityLabel: "无损 PNG" };
    }

    const mimeType = format.value === "jpeg" ? "image/jpeg" : "image/webp";
    const ext = format.value === "jpeg" ? "jpg" : "webp";
    const name = format.value === "jpeg" ? "JPG" : "WebP";

    if (mode.value === "targetSize") {
      const targetBytes = Math.max(0.2, Math.min(50, Number(targetSizeMb.value) || 2)) * 1024 * 1024;
      const encoded = await encodeToTargetSize(canvas, format.value, targetBytes, signal);
      return { blob: encoded.blob, width, height, mimeType, ext, qualityLabel: encoded.qualityLabel };
    }

    const option = modeOptions.find(item => item.value === mode.value);
    const quality = option?.quality ?? 0.92;
    const blob = await encodeCanvasBlob(canvas, mimeType, quality);
    return {
      blob,
      width,
      height,
      mimeType,
      ext,
      qualityLabel: `${name} ${Math.round(quality * 100)}% 画质`,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function scheduleEncode() {
  cancelEncode();
  if (!visible.value || !sourceBitmap) return;
  encoding.value = true;
  encodeTimer = setTimeout(() => {
    const controller = encodeController = new AbortController();
    void runEncode(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) previewResult.value = result;
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          previewResult.value = null;
          showNodeError(error, "压缩预览失败");
        }
      })
      .finally(() => {
        if (encodeController === controller) {
          encodeController = undefined;
          encoding.value = false;
        }
      });
  }, 150);
}

async function open() {
  if (!props.source) {
    ElMessage.warning("请先上传或生成图片");
    return;
  }
  resetState();
  visible.value = true;
  encoding.value = true;
  try {
    const ws = files.getWorkspaceFiles();
    const raw = await ws.read(props.source.url);
    sourceBytes.value = raw.byteLength;
    const blob = new Blob([raw], { type: props.source.mimeType || "image/png" });
    const bitmap = await createImageBitmap(blob);
    if (!visible.value) {
      bitmap.close();
      return;
    }
    sourceBitmap = bitmap;
    sourceWidth.value = bitmap.width;
    sourceHeight.value = bitmap.height;
    scheduleEncode();
  } catch (error) {
    encoding.value = false;
    showNodeError(error, "读取原图失败");
  }
}

watch([format, mode, targetSizeMb, maxEdge], () => {
  if (visible.value && sourceBitmap) scheduleEncode();
});

function buildOutputFile(result: CompressedResult): File {
  const baseName = (props.source?.url.split(/[\\/]/).at(-1) || "image").replace(/\.[^.]+$/, "");
  return new File([result.blob], `${baseName}_compressed.${result.ext}`, { type: result.mimeType });
}

async function applyReplace() {
  const result = previewResult.value;
  if (!result || submitting.value) return;
  submitting.value = true;
  submitAction.value = "replace";
  try {
    await props.replaceSource(buildOutputFile(result));
    visible.value = false;
    ElMessage.success(`已覆盖当前图片（${formatBytes(result.blob.size)}）`);
  } catch (error) {
    showNodeError(error, "覆盖当前图片失败");
  } finally {
    submitting.value = false;
    submitAction.value = "";
  }
}

async function applyNewNode() {
  const result = previewResult.value;
  if (!result || submitting.value) return;
  if (findNode(node.id) !== node || !nodeTypes?.value?.["remote-imageNode"]) {
    ElMessage.error("画布节点已变化，请重试");
    return;
  }
  submitting.value = true;
  submitAction.value = "newNode";
  let workspace: ReturnType<typeof files.getWorkspaceFiles> | undefined;
  const newId = crypto.randomUUID();
  let committed = false;
  try {
    workspace = files.getWorkspaceFiles();
    const path = await uploadNodeFile(workspace, newId, buildOutputFile(result));
    const estWidth = Math.max(240, Math.min(440, Math.round((result.width / Math.max(1, result.height)) * 240 + 18)));
    const estHeight = 280;
    const x = node.computedPosition.x + node.dimensions.width + 80;
    let y = node.computedPosition.y;
    for (const other of [...getNodes.value].sort((left, right) => left.computedPosition.y - right.computedPosition.y)) {
      const pos = other.computedPosition;
      if (pos.x < x + estWidth && pos.x + other.dimensions.width > x && pos.y < y + estHeight && pos.y + other.dimensions.height > y) {
        y = pos.y + other.dimensions.height + 40;
      }
    }
    const baseLabel = String(node.data.label || "图片").trim();
    await batchHistory(async () => {
      addNodes([{
        id: newId,
        type: "remote-imageNode",
        position: { x, y },
        data: {
          label: `${baseLabel} · 压缩`,
          mediaSize: { url: path, width: result.width, height: result.height },
          outputs: {
            image: { dataType: "IMAGE", value: { url: path, mimeType: result.mimeType } },
          },
        },
      }]);
      addEdges([{
        id: `edge-${node.id}-${newId}`,
        source: node.id,
        sourceHandle: "image",
        target: newId,
        targetHandle: "in",
      }]);
      committed = true;
    });
    visible.value = false;
    ElMessage.success(`已生成压缩图片节点（${formatBytes(result.blob.size)}）`);
  } catch (error) {
    showNodeError(error, "生成压缩图片节点失败");
  } finally {
    if (!committed && workspace) {
      await workspace.remove(`assets/${newId}`, true).catch(() => {});
    }
    submitting.value = false;
    submitAction.value = "";
  }
}

onBeforeUnmount(resetState);

defineExpose({
  open,
  busy: computed(() => submitting.value),
});
</script>

<style scoped lang="scss">
.compressBody {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .previewSummary {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);

    .thumbBox {
      width: 72px;
      height: 72px;
      flex-shrink: 0;
      border-radius: 8px;
      overflow: hidden;
      background: var(--el-fill-color);
      display: grid;
      place-items: center;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .statColumn {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;

      .statRow {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--el-text-color-regular);

        &.highlight {
          color: var(--el-text-color-primary);
        }

        .statLabel {
          width: 46px;
          flex-shrink: 0;
          color: var(--el-text-color-secondary);
        }

        .statValue {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          font-variant-numeric: tabular-nums;
        }

        .savedBadge {
          padding: 1px 7px;
          border-radius: 999px;
          background: rgba(34, 197, 94, 0.16);
          color: #22c55e;
          font-size: 11px;
          font-weight: 500;

          &.larger {
            background: rgba(245, 158, 11, 0.16);
            color: #f59e0b;
          }
        }
      }

      .statHint {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .optionSection {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .optionHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      .optionLabel {
        font-size: 13px;
        font-weight: 500;
        color: var(--el-text-color-primary);
      }

      .optionTip {
        font-size: 11px;
        color: var(--el-text-color-secondary);
      }
    }

    .segmentedRow {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 9px;
      background: var(--el-fill-color-lighter);
      width: fit-content;

      .segButton {
        padding: 5px 16px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--el-text-color-regular);
        font-size: 13px;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;

        &.active {
          background: var(--el-color-primary);
          color: #ffffff;
          font-weight: 500;
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      }
    }

    .chipRow {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      .chipButton {
        padding: 5px 12px;
        border: 1px solid var(--el-border-color);
        border-radius: 8px;
        background: var(--el-fill-color-blank);
        color: var(--el-text-color-regular);
        font-size: 12px;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

        &:hover:not(:disabled) {
          border-color: var(--el-color-primary-light-5);
          color: var(--el-color-primary);
        }

        &.active {
          border-color: var(--el-color-primary);
          background: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
          font-weight: 500;
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      }
    }

    .targetSizeRow {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 2px;

      .subLabel,
      .unitText {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }

      .presetRow {
        display: inline-flex;
        gap: 6px;

        .miniChip {
          padding: 3px 9px;
          border: 1px solid var(--el-border-color);
          border-radius: 6px;
          background: var(--el-fill-color-blank);
          color: var(--el-text-color-regular);
          font-size: 12px;
          cursor: pointer;

          &.active {
            border-color: var(--el-color-primary);
            background: var(--el-color-primary-light-9);
            color: var(--el-color-primary);
          }
        }
      }

      .targetInput {
        width: 96px;
      }
    }
  }
}

.dialogFooter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  .footerActions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}
</style>
