<template>
  <nodeSkeleton
    v-bind="nodeProps"
    class="characterSkeleton"
    :style="cardStyle"
    :titleDetail="resolution"
    :processing="running ? (stageText || true) : uploading"
    v-model:bottomVisible="node.selected"
    :topVisible="node.selected"
    topWidth="max-content"
    :downloadUrl="previewUrl"
    :downloadName="activeImage?.url.split(/[\\/]/).at(-1)"
    @fullscreen="previewVisible = true"
    :bottomWidth="660">
    <template #topActions>
      <mediaHistory
        mediaType="image"
        :current="activeImage"
        :disabled="generating || deleting || uploading"
        @select="applyLookImage" />
      <el-button
        :icon="IconUpload"
        :loading="uploading"
        :disabled="generating || deleting || uploading"
        text
        title="替换图片"
        aria-label="替换图片"
        @click.stop="triggerImageUpload">替换图片</el-button>
    </template>

    <div class="characterCardBody nopan">
      <input ref="imageInput" type="file" accept="image/*" hidden :disabled="generating || deleting || uploading" @change="handleImageUpload" />
      <input ref="audioInput" type="file" accept="audio/*" hidden :disabled="generating || deleting || uploading" @change="handleAudioUpload" />

      <div class="previewStage" :class="{ isEmpty: !previewUrl }" :style="previewStageStyle">
        <mediaNodePreview v-if="previewUrl" :src="previewUrl" class="imagePreview" @size="rememberLookSize">
          <img
            class="characterImage"
            :src="previewUrl"
            :alt="activeLook?.name || '角色形象'"
            draggable="false"
            @load="handleImageLoad"
            @dblclick.stop="previewVisible = true" />
        </mediaNodePreview>
        <div v-else class="emptyStage">
          <div class="emptyActions">
            <button type="button" class="emptyActionButton" :disabled="generating || deleting || uploading" @click.stop="triggerImageUpload">
              <icon-upload :size="16" aria-hidden="true" />
              <span>上传</span>
            </button>
            <button v-if="files.pickAsset" type="button" class="emptyActionButton" :disabled="generating || deleting || uploading" @click.stop="pickImageFromLibrary">
              <icon-folder :size="16" aria-hidden="true" />
              <span>素材库</span>
            </button>
            <button type="button" class="emptyActionButton" :disabled="generating || deleting || uploading" @click.stop="openCanvasImagePicker">
              <icon-photo :size="16" aria-hidden="true" />
              <span>从画布选择</span>
            </button>
            <button v-if="pickNodeQuickStudioFile" type="button" class="emptyActionButton" :disabled="generating || deleting || uploading" @click.stop="pickImageFromQuickStudio">
              <icon-sparkles :size="16" aria-hidden="true" />
              <span>图片创作</span>
            </button>
          </div>
          <p class="emptyHint">或选中后在下方直接生成</p>
        </div>

        <mediaHistoryBadge
          v-if="activeImage"
          mediaType="image"
          :current="activeImage"
          :refreshKey="generating"
          :disabled="generating || deleting || uploading"
          @select="applyLookImage"
          @fullscreen="previewVisible = true" />
        <nodeGenerationError :error="generating ? undefined : generationError" :refetchable="canRefetch" @dismiss="clearError" @refetch="generationState.refetch()" />
      </div>

      <div class="characterTray nodrag nopan" @pointerdown.stop @mousedown.stop @dblclick.stop>
        <div class="slotStrip">
          <el-popover
            v-model:visible="voicePopoverVisible"
            trigger="click"
            placement="top-start"
            width="300"
            :showArrow="false"
            :offset="8"
            :popperStyle="{ padding: '14px', borderRadius: '12px' }">
            <template #reference>
              <button
                type="button"
                class="traySlot voiceSlot"
                :class="{ active: !!data.voice }"
                :title="data.voice ? `角色音色：${data.voiceName || '已绑定'}` : '配置角色音色'"
                aria-label="配置角色音色">
                <icon-wave-sine :size="18" aria-hidden="true" />
                <span v-if="data.voice" class="voiceDot" aria-hidden="true" />
              </button>
            </template>
            <div class="voicePanel nodrag nopan nowheel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop>
              <div class="voiceHeader">
                <span class="voiceTitle">角色音色</span>
                <span v-if="data.voice" class="voiceStatus">已绑定</span>
                <span v-else class="voiceStatus empty">未设置</span>
              </div>
              <div v-if="voiceUrl" class="voicePlayerBox">
                <div class="voiceFileName" :title="data.voiceName || data.voice?.url">{{ data.voiceName || data.voice?.url.split('/').at(-1) }}</div>
                <audio class="voiceAudio" :src="voiceUrl" controls preload="metadata" />
              </div>
              <div class="voiceActions">
                <el-button size="small" :icon="IconUpload" :disabled="uploading" @click="triggerAudioUpload">上传音频</el-button>
                <el-button v-if="files.pickAsset" size="small" :icon="IconFolder" :disabled="uploading" @click="pickAudioFromLibrary">素材库</el-button>
                <el-button v-if="data.voice" size="small" type="danger" plain :icon="IconTrash" @click="clearVoice">移除</el-button>
              </div>
              <div class="canvasVoiceSection">
                <div class="canvasVoiceHeader">
                  <span>从画布选择</span>
                  <span class="canvasVoiceCount">{{ canvasAudioOptions.length }}</span>
                </div>
                <div v-if="!canvasAudioOptions.length" class="canvasVoiceEmpty">当前画布暂无可选音频节点</div>
                <div v-else class="canvasVoiceList">
                  <button
                    v-for="item in canvasAudioOptions"
                    :key="item.key"
                    type="button"
                    class="canvasVoiceItem"
                    :disabled="uploading"
                    :title="item.label"
                    @click="selectCanvasAudio(item)">
                    <icon-wave-sine class="itemIcon" :size="14" aria-hidden="true" />
                    <span class="itemLabel">{{ item.label }}</span>
                  </button>
                </div>
              </div>
            </div>
          </el-popover>

          <button
            v-for="look in visibleLookSlots"
            :key="look.id"
            type="button"
            class="traySlot lookSlot"
            :class="{ selected: look.id === data.activeLookId }"
            :title="look.name"
            :aria-pressed="look.id === data.activeLookId"
            @click="selectLook(look.id)">
            <img v-if="look.image && lookThumbUrls[look.image.url]" class="lookThumb" :src="lookThumbUrls[look.image.url]" :alt="look.name" draggable="false" />
            <icon-user v-else :size="16" aria-hidden="true" />
          </button>

          <button
            type="button"
            class="traySlot addLookSlot"
            title="新增造型"
            aria-label="新增造型"
            :disabled="generating || deleting"
            @click="addLook">
            <icon-plus :size="16" aria-hidden="true" />
          </button>
        </div>

        <div class="lookStatusBar">
          <div class="lookMeta">
            <input
              v-if="editingLookName"
              ref="lookNameInput"
              v-model="lookNameDraft"
              class="lookNameInput"
              aria-label="造型名称"
              @keydown.stop
              @keydown.enter="confirmRenameLook"
              @keydown.esc.prevent="editingLookName = false"
              @blur="confirmRenameLook" />
            <span v-else class="lookName" :title="`${activeLook?.name || '基础形象'}（双击重命名）`" @dblclick="startRenameLook">{{ activeLook?.name || "基础形象" }}</span>
            <span v-if="!activeImage" class="statusTag pending">待补充</span>
          </div>

          <el-dropdown trigger="click" placement="bottom-end" @command="handleLookCommand">
            <button type="button" class="moreMenuButton" aria-label="造型操作" title="更多操作">
              <icon-dots :size="16" aria-hidden="true" />
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="rename" :icon="IconPencil">重命名造型</el-dropdown-item>
                <el-dropdown-item command="upload" :icon="IconUpload">上传 / 替换图片</el-dropdown-item>
                <el-dropdown-item v-if="files.pickAsset" command="library" :icon="IconFolder">从素材库选择</el-dropdown-item>
                <el-dropdown-item command="canvas" :icon="IconPhoto">从画布选择</el-dropdown-item>
                <el-dropdown-item v-if="pickNodeQuickStudioFile" command="quickStudio" :icon="IconSparkles">从图片创作选择</el-dropdown-item>
                <el-dropdown-item v-if="data.looks.length > 1" divided command="delete" :icon="IconTrash">删除当前造型</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>
    </div>

    <template #bottom>
      <el-card class="promptCard" shadow="never" :bodyStyle="{ padding: '14px 16px 12px' }">
        <teleport :to="promptEditor?.headerTarget || 'body'" :disabled="!promptEditor?.headerTarget">
          <div class="referenceBar">
            <referencePicker
              :materials="materialMentions"
              :selectMaterial="selectMaterialReference"
              :selectAsset="selectAssetReference"
              :acceptTypes="['IMAGE']"
              accept="image/*"
              uploadHint="图片"
              :disabled="generating || deleting" />
            <referenceItem
              v-if="refList.length"
              v-model="refList"
              @preview="setReferencePreview"
              @remove="removeReference" />
          </div>
        </teleport>
        <promptInput
          ref="promptEditor"
          v-model="data.promptModel"
          v-model:text="data.prompt"
          :references="referenceMentions"
          :materials="materialMentions"
          :selectMaterial="selectMaterialReference"
          :selectAsset="selectAssetReference" />
        <teleport :to="promptEditor?.footerTarget || 'body'" :disabled="!promptEditor?.footerTarget">
          <div class="promptFooter">
            <modelSelect
              modelType="image"
              :empty="!models.length"
              :modelValue="selectedModel ? data.model : ''"
              :missing="!!data.model && !selectedModel && modelsLoaded"
              class="modelSelect"
              filterable
              :loading="modelsLoading"
              :disabled="generating || deleting"
              placeholder="选择模型"
              aria-label="生成模型"
              noDataText="请先在设置中添加图片模型"
              placement="top-start"
              @update:modelValue="selectModel"
              @visibleChange="(visible: boolean) => visible && loadModels().catch((error) => showNodeError(error, '模型读取失败'))">
              <template v-if="!selectedModel" #prefix><icon-sparkles :size="17" /></template>
              <template #label="{ label }"><modelLabel :label="label" :providerId="selectedModel?.providerId" :modelId="selectedModel?.modelId" :tags="selectedModel?.tags" :icon="selectedModel?.icon" /></template>
              <el-option-group v-for="provider in modelGroups" :key="provider.id" :label="provider.label">
                <el-option
                  v-for="item in provider.models"
                  :key="item.modelId"
                  :label="item.label"
                  :value="getNodeModelKey(item)">
                  <modelLabel :label="item.label" :providerId="item.providerId" :modelId="item.modelId" :tags="item.tags" :icon="item.icon" />
                </el-option>
              </el-option-group>
            </modelSelect>
            <imageGenerationSettings
              v-model:size="data.size"
              v-model:ratio="data.ratio"
              v-model:count="data.count"
              v-model:other="data.other"
              :model="selectedModel"
              :sizes="sizeOptions"
              :ratios="ratioOptions"
              :disabled="generating || deleting || !selectedModel"
              @update:size="modelMemory.remember"
              @update:ratio="modelMemory.remember"
              @update:count="modelMemory.remember"
              @update:other="modelMemory.remember" />
            <div class="generationActions">
              <mediaPrice v-if="generationInput" :quote="mediaQuote" />
              <el-button
                class="sendButton"
                :icon="running ? IconPlayerStopFilled : IconArrowUp"
                :disabled="costBlocked || cancelling || deleting || uploading || (!generating && (!pendingRecovery && (!generationPrompt || !selectedModel)))"
                :title="running ? '停止生成' : pendingRecovery ? '复查任务' : '生成角色形象'"
                :aria-label="running ? '停止生成' : pendingRecovery ? '复查任务' : '生成角色形象'"
                @click="running ? generationState.cancel().catch(error => showNodeError(error, '停止生成失败')) : startGeneration().catch((error) => showNodeError(error, '角色形象生成失败'))" />
            </div>
          </div>
        </teleport>
      </el-card>
    </template>
  </nodeSkeleton>

  <el-dialog
    v-model="canvasImageDialogVisible"
    class="characterCanvasImageDialog"
    title="从画布选择图片"
    width="min(760px, 88vw)"
    alignCenter
    appendToBody
    destroyOnClose>
    <div v-if="!canvasImageOptions.length" class="canvasImageEmpty">
      当前画布暂无可选图片节点
    </div>
    <div v-else class="canvasImageGrid">
      <button
        v-for="item in canvasImageOptions"
        :key="item.key"
        type="button"
        class="canvasImageCard"
        :disabled="uploading"
        :title="item.label"
        @click="selectCanvasImage(item)">
        <div class="canvasImageThumb">
          <img v-if="item.thumbUrl" :src="item.thumbUrl" :alt="item.label" loading="lazy" draggable="false" />
          <icon-photo v-else :size="24" aria-hidden="true" />
        </div>
        <span class="canvasImageLabel">{{ item.label }}</span>
      </button>
    </div>
  </el-dialog>

  <mediaImageViewer
    :visible="previewVisible && !!previewUrl"
    :current="activeImage"
    :fallbackSrc="previewUrl"
    :disabled="generating || deleting || uploading"
    @select="applyLookImage"
    @close="previewVisible = false" />
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from "vue";
import { ElButton, ElCard, ElDialog, ElDropdown, ElDropdownItem, ElDropdownMenu, ElMessage, ElOption, ElOptionGroup, ElPopover } from "element-plus";
import {
  IconArrowUp,
  IconDots,
  IconFolder,
  IconPencil,
  IconPhoto,
  IconPlayerStopFilled,
  IconPlus,
  IconSparkles,
  IconTrash,
  IconUpload,
  IconUser,
  IconWaveSine,
} from "@tabler/icons-vue";
import { useVueFlow } from "@vue-flow/core";
import {
  getAssetOutputs,
  getNodeModelIdentity,
  getNodeModelKey,
  nodeSkeleton,
  useNode,
  useNodeModelSelection,
  type NodeHandle,
  type NodeImageRequest,
  type NodeMediaModel,
  type NodeMediaValue,
} from "@toonflow/nodes-scaffold/runtime";
import { groupNodeModels } from "@toonflow/node-shared/groupNodeModels";
import imageGenerationSettings from "@toonflow/node-shared/imageGenerationSettings";
import mediaHistory from "@toonflow/node-shared/mediaHistory";
import mediaHistoryBadge from "@toonflow/node-shared/mediaHistoryBadge";
import mediaImageViewer from "@toonflow/node-shared/mediaImageViewer";
import mediaNodePreview from "@toonflow/node-shared/mediaNodePreview";
import mediaPrice from "@toonflow/node-shared/mediaPrice";
import { useMediaSize } from "@toonflow/node-shared/mediaThumbnail";
import { getMediaMimeType, thumbnailSizes } from "@toonflow/node-shared/mediaTypes";
import modelLabel from "@toonflow/node-shared/modelLabel";
import modelSelect from "@toonflow/node-shared/modelSelect";
import promptInput from "@toonflow/node-shared/promptInput";
import referenceItem from "@toonflow/node-shared/referenceItem";
import referencePicker from "@toonflow/node-shared/referencePicker";
import { showNodeError } from "@toonflow/node-shared/showNodeError";
import { useMediaPrice } from "@toonflow/node-shared/useMediaPrice";
import { getModelFormValues, useImageModelForm, useModelMemory } from "@toonflow/node-shared/useModelForm";
import { useNodeGeneration } from "@toonflow/node-shared/useNodeGeneration";
import nodeGenerationError from "@toonflow/node-shared/nodeGenerationError";
import { useNodeReferences } from "@toonflow/node-shared/useNodeReferences";

defineOptions({
  inheritAttrs: false,
  icon: IconUser,
  handles: [
    { id: "in", type: "target", dataType: ["IMAGE", "STRING"], label: "参考图、文本输入" },
    { id: "image", type: "source", dataType: "IMAGE", label: "角色形象输出" },
    { id: "audio", type: "source", dataType: "AUDIO", label: "角色音色输出" },
  ] satisfies NodeHandle[],
});

type CharacterLook = {
  id: string;
  name: string;
  image?: NodeMediaValue;
};

type PromptModel = NonNullable<InstanceType<typeof promptInput>["$props"]["modelValue"]>;

const { id, node, nodeProps, nodeEvent, outputs, files, ai, updateNodeInternals } = useNode({
  label: "未命名角色",
  onModelsChanged: () => void refreshProviderModels(),
});

const data = computed(() => node.data as {
  looks: CharacterLook[];
  activeLookId: string;
  voice?: NodeMediaValue;
  voiceName?: string;
  prompt: string;
  promptModel: PromptModel;
  model: string;
  size: string;
  ratio: string;
  count: number;
  other: Record<string, unknown>;
});

if (!Array.isArray(data.value.looks) || !data.value.looks.length) {
  data.value.looks = [{ id: "base", name: "基础形象" }];
}
if (!data.value.activeLookId || !data.value.looks.some(item => item.id === data.value.activeLookId)) {
  data.value.activeLookId = data.value.looks[0]!.id;
}
data.value.prompt ??= "";
data.value.promptModel ??= [];
data.value.model ??= "";
data.value.size ??= "";
data.value.ratio ??= "1:1";
if (!Number.isInteger(data.value.count) || data.value.count < 1 || data.value.count > 4) data.value.count = 1;
data.value.other ??= {};

const activeLook = computed(() => data.value.looks.find(item => item.id === data.value.activeLookId) ?? data.value.looks[0]);
const activeImage = computed<NodeMediaValue | undefined>(() => activeLook.value?.image);
const visibleLookSlots = computed(() =>
  data.value.looks.length > 1 || data.value.looks.some(item => !!item.image) ? data.value.looks : [],
);

watch(activeImage, image => {
  if (image) outputs.value.image = { dataType: "IMAGE", value: { ...image } };
  else delete outputs.value.image;
}, { immediate: true });

watch(() => data.value.voice, voice => {
  if (voice) outputs.value.audio = { dataType: "AUDIO", value: { ...voice } };
  else delete outputs.value.audio;
}, { immediate: true });

const { refList, referenceMentions, materialMentions, selectMaterialReference, selectAssetReference, setReferencePreview, removeReference } = useNodeReferences();
const models = shallowRef<NodeMediaModel[]>([]);
const modelsLoading = ref(false);
const modelsLoaded = ref(false);
const uploading = ref(false);
const previewVisible = ref(false);
const canvasImageDialogVisible = ref(false);
const voicePopoverVisible = ref(false);
const pickNodeQuickStudioFile = inject<((targetId: string, kind: "image" | "video") => Promise<File | undefined>) | undefined>("pickNodeQuickStudioFile", undefined);
const editingLookName = ref(false);
const lookNameDraft = ref("");
const lookNameInput = ref<HTMLInputElement>();
const imageInput = ref<HTMLInputElement>();
const audioInput = ref<HTMLInputElement>();
const promptEditor = ref<InstanceType<typeof promptInput>>();
let disposed = false;
const deleting = ref(false);
let generationController: AbortController | undefined;
let generation: Promise<void> | undefined;
let modelsRequest: Promise<void> | undefined;
let modelsRefreshPending = false;

const selectedModel = useNodeModelSelection(models, computed({ get: () => data.value.model, set: value => { data.value.model = value; } }));
const modelMemory = useModelMemory("image", data, ["size", "ratio", "count"]);
const { sizeOptions, ratioOptions } = useImageModelForm(data, selectedModel);
const modelGroups = computed(() => groupNodeModels(models.value));

const previewUrl = files.useFileUrl(activeImage, error => showNodeError(error, "角色图片读取失败"));
const voiceUrl = files.useFileUrl(() => data.value.voice, error => showNodeError(error, "角色音色读取失败"));
const { resolution, aspect: imageAspect, remember: rememberSize } = useMediaSize(activeImage);
const lookSizeCache = reactive<Record<string, { width: number; height: number }>>({});
const defaultCardWidth = 276;

function recordLookSize(url: string | undefined, width: number, height: number) {
  if (!url || !(width > 0) || !(height > 0)) return;
  const cached = lookSizeCache[url];
  if (cached && cached.width === width && cached.height === height) return;
  lookSizeCache[url] = { width, height };
}

function rememberLookSize(width: number, height: number) {
  rememberSize(width, height);
  recordLookSize(activeImage.value?.url, width, height);
}

function handleImageLoad(event: Event) {
  const target = event.target as HTMLImageElement | null;
  if (target?.naturalWidth && target.naturalHeight) {
    rememberLookSize(target.naturalWidth, target.naturalHeight);
  }
}

// 预查角色卡内各造型的真实像素尺寸（仅读元数据，不加载原图），切换造型时可即时按对应比例过渡。
watch(
  () => data.value.looks.map(look => look.image?.url ?? "").join("|"),
  () => {
    let imageSize: ((path: string) => Promise<{ width: number; height: number }>) | undefined;
    try {
      imageSize = files.getWorkspaceFiles().imageSize;
    } catch {
      return;
    }
    if (!imageSize) return;
    for (const look of data.value.looks) {
      const url = look.image?.url;
      if (!url || lookSizeCache[url]) continue;
      imageSize(url)
        .then(result => {
          if (!disposed && result?.width > 0 && result?.height > 0) {
            recordLookSize(url, result.width, result.height);
          }
        })
        .catch(() => {});
    }
  },
  { immediate: true },
);

const activeAspect = computed(() => {
  const url = activeImage.value?.url;
  if (url) {
    const cached = lookSizeCache[url];
    if (cached && cached.width > 0 && cached.height > 0) return cached.width / cached.height;
    if (imageAspect.value > 0) return imageAspect.value;
  }
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:：]\s*(\d+(?:\.\d+)?)\s*$/.exec(data.value.ratio || "");
  if (match && Number(match[1]) > 0 && Number(match[2]) > 0) {
    return Number(match[1]) / Number(match[2]);
  }
  return 1;
});

const cardDimensions = computed(() => {
  if (!activeImage.value) {
    return { width: defaultCardWidth, stageHeight: 0 };
  }
  const clamped = Math.min(2.4, Math.max(0.45, activeAspect.value));
  const width = clamped >= 1
    ? Math.round(Math.min(440, Math.max(defaultCardWidth, defaultCardWidth * Math.sqrt(clamped))))
    : Math.round(Math.max(240, Math.min(defaultCardWidth, defaultCardWidth * Math.pow(clamped, 0.25))));
  const stageHeight = Math.round(width / clamped);
  return { width, stageHeight };
});

const cardStyle = computed(() => ({
  width: `${cardDimensions.value.width}px`,
}));

const previewStageStyle = computed(() => {
  if (!activeImage.value || !cardDimensions.value.stageHeight) return undefined;
  return { height: `${cardDimensions.value.stageHeight}px` };
});

let layoutSyncTimer: ReturnType<typeof setTimeout> | undefined;
onScopeDispose(() => {
  if (layoutSyncTimer) clearTimeout(layoutSyncTimer);
});

watch(cardDimensions, async () => {
  await nextTick();
  updateNodeInternals();
  if (layoutSyncTimer) clearTimeout(layoutSyncTimer);
  layoutSyncTimer = setTimeout(() => {
    if (!disposed) updateNodeInternals();
  }, 240);
});

const lookThumbUrls = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  try {
    const ws = files.getWorkspaceFiles();
    for (const look of data.value.looks) {
      if (look.image && ws.thumbnailUrl) map[look.image.url] = ws.thumbnailUrl(look.image.url, thumbnailSizes[0]!);
    }
  } catch { /* ignore */ }
  return map;
});

const generationPrompt = computed(() =>
  [
    data.value.prompt.trim(),
    ...refList.value.flatMap((item, index) => (item.dataType === "STRING" && item.value?.trim() ? [`参考 ${index + 1}：\n${item.value.trim()}`] : [])),
  ]
    .filter(Boolean)
    .join("\n\n"),
);

const generationInput = computed<Omit<NodeImageRequest, "directory"> | undefined>(() => {
  const choice = selectedModel.value;
  if (!choice) return;
  return {
    ...getNodeModelIdentity(choice),
    prompt: generationPrompt.value,
    size: data.value.size,
    ratio: data.value.ratio,
    other: Object.keys(data.value.other).length ? { ...data.value.other } : undefined,
    outputDirectory: `assets/${id}`,
    images: refList.value.flatMap(item => item.dataType === "IMAGE" && item.value ? [{ path: item.value.url, mimeType: item.value.mimeType }] : []),
  };
});

const mediaQuote = useMediaPrice(ai, "image", () => generationInput.value, selectedModel);
const generationState = useNodeGeneration(outputs, () => generationController?.abort(), {
  ai,
  models,
  quote: mediaQuote,
  async recover(results, [task]) {
    const all = results.flat();
    const first = all.find(item => item.mediaType === "image");
    if (first) {
      const lookId = (task?.recoveryData as { lookId?: string } | undefined)?.lookId;
      applyLookImage({ url: first.path, mimeType: first.mimeType }, lookId);
    }
    return all;
  },
});
const { generating, running, costBlocked, pendingRecovery, canRefetch, cancelling, stageText, generationError, clearError } = generationState;

watch(generating, value => {
  if (!value && (modelsRefreshPending || !models.value.length)) void refreshProviderModels();
});

onMounted(() => {
  window.addEventListener("toonflow:plugin-installed", refreshProviderModels);
  window.addEventListener("toonflow:provider-config-changed", refreshProviderModels);
  void refreshProviderModels();
});

onScopeDispose(() => {
  disposed = true;
  window.removeEventListener("toonflow:plugin-installed", refreshProviderModels);
  window.removeEventListener("toonflow:provider-config-changed", refreshProviderModels);
  generationController?.abort();
});

async function refreshProviderModels(event?: Event) {
  if (event?.type === "toonflow:plugin-installed" && (event as CustomEvent<{ type?: string }>).detail?.type !== "provider") return;
  if (disposed || deleting.value) return;
  modelsRefreshPending = generating.value;
  if (modelsRefreshPending) return;
  try {
    await loadModels();
  } catch (error) {
    if (!disposed) showNodeError(error, "模型读取失败");
  }
}

async function loadModels() {
  if (modelsRequest) return modelsRequest;
  modelsLoading.value = true;
  modelsRequest = ai.getMediaModels()
    .then(list => {
      models.value = list.filter(item => item.type === "image");
      modelsLoaded.value = true;
      if (!data.value.model) modelMemory.apply(models.value, modelGroups.value[0]?.models[0]);
    })
    .finally(() => {
      modelsLoading.value = false;
      modelsRequest = undefined;
    });
  return modelsRequest;
}

function selectModel(value: string) {
  data.value.model = value;
  const choice = selectedModel.value;
  if (choice) data.value.other = getModelFormValues(choice, {});
  modelMemory.remember();
}

function applyLookImage(value: NodeMediaValue, lookId?: string) {
  const target = (lookId ? data.value.looks.find(item => item.id === lookId) : undefined) ?? activeLook.value;
  if (!target) return;
  target.image = { ...value };
  if (target.id === activeLook.value?.id) {
    outputs.value.image = { dataType: "IMAGE", value: { ...value } };
  }
}

function selectLook(lookId: string) {
  if (data.value.activeLookId === lookId) return;
  data.value.activeLookId = lookId;
}

function addLook() {
  const nextIndex = data.value.looks.length + 1;
  const newLook: CharacterLook = { id: crypto.randomUUID(), name: `造型 ${nextIndex}` };
  data.value.looks = [...data.value.looks, newLook];
  data.value.activeLookId = newLook.id;
}

async function startRenameLook() {
  if (!activeLook.value) return;
  lookNameDraft.value = activeLook.value.name;
  editingLookName.value = true;
  await nextTick();
  lookNameInput.value?.focus();
  lookNameInput.value?.select();
}

function confirmRenameLook() {
  if (!editingLookName.value) return;
  editingLookName.value = false;
  const name = lookNameDraft.value.trim();
  if (name && activeLook.value) activeLook.value.name = name;
}

function handleLookCommand(command: string) {
  if (command === "rename") void startRenameLook();
  else if (command === "upload") triggerImageUpload();
  else if (command === "library") void pickImageFromLibrary();
  else if (command === "canvas") openCanvasImagePicker();
  else if (command === "quickStudio") void pickImageFromQuickStudio();
  else if (command === "delete" && data.value.looks.length > 1 && activeLook.value) {
    const remaining = data.value.looks.filter(item => item.id !== activeLook.value!.id);
    data.value.looks = remaining;
    data.value.activeLookId = remaining[0]!.id;
  }
}

type CanvasImageOption = {
  key: string;
  label: string;
  path: string;
  mimeType: string;
  thumbUrl: string;
};

const canvasImageOptions = computed<CanvasImageOption[]>(() => {
  if (!canvasImageDialogVisible.value) return [];
  let workspace: ReturnType<typeof files.getWorkspaceFiles> | undefined;
  try {
    workspace = files.getWorkspaceFiles();
  } catch {
    return [];
  }
  const list: CanvasImageOption[] = [];
  for (const item of getNodes.value) {
    if (item.hidden || item.id === id) continue;
    for (const { output } of getAssetOutputs(item.data ?? {})) {
      if (output.dataType !== "IMAGE" || typeof output.value !== "object" || !output.value.url) continue;
      const path = output.value.url;
      list.push({
        key: `${item.id}:${path}`,
        label: String(item.data?.label || path.split("/").pop() || "画布图片"),
        path,
        mimeType: output.value.mimeType || "image/png",
        thumbUrl: workspace.thumbnailUrl?.(path, 512) ?? "",
      });
    }
  }
  return list;
});

function openCanvasImagePicker() {
  if (generating.value || deleting.value || uploading.value) return;
  canvasImageDialogVisible.value = true;
}

async function selectCanvasImage(option: CanvasImageOption) {
  if (uploading.value) return;
  canvasImageDialogVisible.value = false;
  try {
    const buffer = await files.getWorkspaceFiles().read(option.path);
    const baseName = option.path.split(/[\\/]/).pop() || "image.png";
    const file = new File([buffer], baseName, { type: option.mimeType || "image/png" });
    await saveUploadedImage(file);
  } catch (error) {
    showNodeError(error, "从画布读取图片失败");
  }
}

async function pickImageFromQuickStudio() {
  if (!pickNodeQuickStudioFile || uploading.value) return;
  try {
    const file = await pickNodeQuickStudioFile(id, "image");
    if (file) await saveUploadedImage(file);
  } catch (error) {
    showNodeError(error, "从图片创作读取图片失败");
  }
}

function triggerImageUpload() {
  imageInput.value?.click();
}

async function handleImageUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  await saveUploadedImage(file);
}

async function pickImageFromLibrary() {
  if (!files.pickAsset || uploading.value) return;
  try {
    const file = await files.pickAsset("image");
    if (file) await saveUploadedImage(file);
  } catch (error) {
    showNodeError(error, "从素材库读取图片失败");
  }
}

async function saveUploadedImage(file: File) {
  if (uploading.value) return;
  uploading.value = true;
  try {
    const mimeType = getMediaMimeType(file) || file.type || "image/png";
    const path = await files.uploadFile(file);
    applyLookImage({ url: path, mimeType });
  } catch (error) {
    showNodeError(error, "图片上传失败");
  } finally {
    uploading.value = false;
  }
}

function triggerAudioUpload() {
  audioInput.value?.click();
}

async function handleAudioUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  await saveUploadedAudio(file);
}

async function pickAudioFromLibrary() {
  if (!files.pickAsset || uploading.value) return;
  try {
    const file = await files.pickAsset("audio");
    if (file) await saveUploadedAudio(file);
  } catch (error) {
    showNodeError(error, "从素材库读取音频失败");
  }
}

type CanvasAudioOption = {
  key: string;
  label: string;
  path: string;
  mimeType: string;
};

const { getNodes } = useVueFlow();
const canvasAudioOptions = computed<CanvasAudioOption[]>(() => {
  if (!voicePopoverVisible.value) return [];
  const list: CanvasAudioOption[] = [];
  for (const item of getNodes.value) {
    if (item.hidden || item.id === id) continue;
    for (const { output } of getAssetOutputs(item.data ?? {})) {
      if (output.dataType !== "AUDIO" || typeof output.value !== "object" || !output.value.url) continue;
      const path = output.value.url;
      list.push({
        key: `${item.id}:${path}`,
        label: String(item.data?.label || path.split("/").pop() || "画布音频"),
        path,
        mimeType: output.value.mimeType || "audio/wav",
      });
    }
  }
  return list;
});

async function selectCanvasAudio(option: CanvasAudioOption) {
  if (uploading.value) return;
  try {
    const buffer = await files.getWorkspaceFiles().read(option.path);
    const baseName = option.path.split(/[\\/]/).pop() || "voice.wav";
    const file = new File([buffer], baseName, { type: option.mimeType || "audio/wav" });
    await saveUploadedAudio(file, option.label);
  } catch (error) {
    showNodeError(error, "从画布读取音频失败");
  }
}

async function saveUploadedAudio(file: File, displayName?: string) {
  if (uploading.value) return;
  uploading.value = true;
  try {
    const mimeType = getMediaMimeType(file) || file.type || "audio/mpeg";
    const path = await files.uploadFile(file);
    data.value.voice = { url: path, mimeType };
    data.value.voiceName = displayName?.trim() || file.name;
    ElMessage.success("角色音色已更新");
  } catch (error) {
    showNodeError(error, "音色上传失败");
  } finally {
    uploading.value = false;
  }
}

function clearVoice() {
  data.value.voice = undefined;
  data.value.voiceName = undefined;
}

async function startGeneration() {
  if (cancelling.value) throw new Error("任务正在取消，请稍后重试");
  if (generating.value) throw new Error("角色形象正在生成，请等待完成");
  if (uploading.value) throw new Error("素材正在上传，请等待完成");
  if (deleting.value) throw new Error("节点正在删除");
  if (pendingRecovery.value) {
    generation = generationState.resume().catch(error => showNodeError(error, "任务复查失败"));
    return;
  }
  const input = generationInput.value;
  if (!generationPrompt.value) throw new Error("请输入角色描述提示词");
  if (refList.value.some(item => item.value === undefined)) throw new Error("引用节点暂无内容，请先补充引用内容");
  if (!input) throw new Error("请先选择图片模型");
  const controller = new AbortController();
  generationController = controller;
  const batchCount = Math.min(4, Math.max(1, Number(data.value.count) || 1));
  const lookId = activeLook.value?.id;
  const recoveryData = lookId ? { lookId } : undefined;
  generation = generationState.run(async directory => {
    let firstResult: { path: string; mimeType: string } | undefined;
    if (batchCount === 1) {
      const [result] = await generationState.generate("image", { ...input, directory }, controller.signal, recoveryData);
      firstResult = result;
    } else {
      const batchResults = await generationState.generateBatch(
        "image",
        Array.from({ length: batchCount }, () => ({ input: { ...input, directory }, recoveryData })),
        controller.signal,
      );
      controller.signal.throwIfAborted();
      firstResult = batchResults.flat()[0];
    }
    controller.signal.throwIfAborted();
    if (!firstResult) throw new Error("供应商未返回图片");
    applyLookImage({ url: firstResult.path, mimeType: firstResult.mimeType }, lookId);
  })
    .catch(error => showNodeError(error, "角色形象生成失败"))
    .finally(() => { generationController = undefined; });
}

nodeEvent.on("save", reason => {
  if (reason === "reload" && (generating.value || uploading.value || deleting.value)) throw new Error("角色卡处理中，请完成后再刷新节点");
});
nodeEvent.on("delete", async () => {
  if (uploading.value) throw new Error("素材上传中，请稍后删除节点");
  deleting.value = true;
  try {
    await generationState.cancel(false);
    await generation;
    await files.removeNodeFiles();
  } finally {
    deleting.value = false;
  }
});
</script>

<style scoped lang="scss">
.characterSkeleton {
  width: 276px;
  transition: width 0.22s ease;
}

.characterCardBody {
  display: flex;
  flex-direction: column;
  width: calc(100% + 16px);
  margin: -8px;
  overflow: hidden;
  border-radius: calc(var(--el-card-border-radius, 12px) - 1px);
  background: var(--el-bg-color);

  .previewStage {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    overflow: hidden;
    background: var(--el-fill-color-light);
    transition: height 0.22s ease;

    &.isEmpty {
      min-height: 248px;
    }

    .imagePreview {
      width: 100%;
      height: 100%;

      .characterImage {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        cursor: zoom-in;
      }
    }

    .emptyStage {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      width: 100%;
      padding: 28px 16px;
      text-align: center;

      .emptyActions {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;

        .emptyActionButton {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 6px 14px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: var(--el-text-color-primary);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;

          &:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.08);
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }

      .emptyHint {
        margin: 2px 0 0;
        color: var(--el-text-color-secondary);
        font-size: 12px;
        opacity: 0.78;
      }
    }
  }

  .characterTray {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 14px;
    border-top: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);

    .slotStrip {
      display: flex;
      align-items: center;
      gap: 8px;
      overflow-x: auto;
      scrollbar-width: none;

      &::-webkit-scrollbar {
        display: none;
      }

      .traySlot {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 34px;
        height: 34px;
        padding: 0;
        overflow: hidden;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 8px;
        background: var(--el-fill-color-light);
        color: var(--el-text-color-secondary);
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

        &:hover:not(:disabled) {
          border-color: var(--el-border-color);
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }

        &.selected,
        &.active {
          border-color: var(--el-text-color-regular);
          color: var(--el-text-color-primary);
        }

        .lookThumb {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .voiceDot {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--el-color-success);
        }
      }
    }

    .lookStatusBar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      .lookMeta {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;

        .lookName {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: var(--el-text-color-primary);
          font-size: 13px;
          font-weight: 500;
          cursor: text;
        }

        .lookNameInput {
          width: 120px;
          height: 22px;
          padding: 0 6px;
          border: 1px solid var(--el-color-primary);
          border-radius: 4px;
          background: var(--el-bg-color);
          color: var(--el-text-color-primary);
          font-size: 12px;
          outline: none;
        }

        .statusTag {
          flex-shrink: 0;
          padding: 1px 7px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 500;
          line-height: 1.5;

          &.pending {
            background: rgba(245, 158, 11, 0.16);
            color: #f59e0b;
          }
        }
      }

      .moreMenuButton {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 24px;
        height: 24px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--el-text-color-secondary);
        cursor: pointer;

        &:hover {
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }
      }
    }
  }
}

.voicePanel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;

  .voiceHeader {
    display: flex;
    align-items: center;
    justify-content: space-between;

    .voiceTitle {
      color: var(--el-text-color-primary);
      font-size: 13px;
      font-weight: 600;
    }

    .voiceStatus {
      color: var(--el-color-success);
      font-size: 12px;

      &.empty {
        color: var(--el-text-color-secondary);
      }
    }
  }

  .voicePlayerBox {
    display: flex;
    flex-direction: column;
    gap: 6px;

    .voiceFileName {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--el-text-color-secondary);
      font-size: 12px;
    }

    .voiceAudio {
      width: 100%;
      height: 32px;
    }
  }

  .voiceActions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .canvasVoiceSection {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--el-border-color-lighter);

    .canvasVoiceHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: var(--el-text-color-secondary);

      .canvasVoiceCount {
        font-variant-numeric: tabular-nums;
      }
    }

    .canvasVoiceEmpty {
      padding: 8px 10px;
      border-radius: 7px;
      background: var(--el-fill-color-lighter);
      font-size: 12px;
      color: var(--el-text-color-placeholder);
      text-align: center;
    }

    .canvasVoiceList {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 156px;
      overflow-y: auto;

      .canvasVoiceItem {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 6px 8px;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 7px;
        background: var(--el-fill-color-lighter);
        color: var(--el-text-color-primary);
        font-size: 12px;
        text-align: left;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

        &:hover:not(:disabled) {
          border-color: var(--el-color-primary);
          background: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .itemIcon {
          flex-shrink: 0;
        }

        .itemLabel {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      }
    }
  }
}

.referenceBar {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.promptFooter {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;

  .modelSelect {
    flex: 1;
    min-width: 0;
  }

  .generationActions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .sendButton {
    flex-shrink: 0;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 50%;
    border: 0;
    background: var(--el-text-color-primary);
    color: var(--el-bg-color);

    &:disabled {
      opacity: 0.4;
    }
  }
}

.canvasImageEmpty {
  padding: 36px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.canvasImageGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
  gap: 10px;
  max-height: 60vh;
  overflow-y: auto;
  padding: 2px;

  .canvasImageCard {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 9px;
    background: var(--el-fill-color-lighter);
    color: var(--el-text-color-primary);
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s ease, transform 0.15s ease;

    &:hover:not(:disabled) {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .canvasImageThumb {
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 4 / 3;
      border-radius: 6px;
      overflow: hidden;
      background: var(--el-fill-color-darker);
      color: var(--el-text-color-placeholder);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .canvasImageLabel {
      font-size: 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>
