<template>
  <div class="defaultModelsPanel">
    <p class="subtitle">新建节点时默认选中的模型与参数。</p>
    <div class="noticeCard">
      设置后，在画布中新建图片、视频、音频、文本节点以及首页快速创作时，会自动默认选中对应模型与比例/清晰度/时长（保存在本地设置，改动即时生效）。
    </div>

    <div class="modelRows">
      <div v-for="row in rows" :key="row.key" class="modelRowBlock">
        <div class="modelRow">
          <div class="rowInfo">
            <div class="rowTitle">{{ row.title }}</div>
            <div class="rowDesc">{{ row.description }}</div>
          </div>
          <div class="rowControl">
            <el-select
              class="modelSelect"
              :modelValue="defaultModels[row.key]"
              filterable
              clearable
              :loading="row.loading"
              :placeholder="row.placeholder"
              :noDataText="row.emptyText"
              @update:modelValue="(value: string | undefined) => handleModelChange(row.key, value ?? '')">
              <template #prefix>
                <component :is="row.icon" :size="16" aria-hidden="true" />
              </template>
              <el-option-group v-for="group in row.groups" :key="group.id" :label="group.label">
                <el-option v-for="item in group.models" :key="item.value" :label="item.label" :value="item.value">
                  <div class="modelOption">
                    <modelIcon :model="item.modelId" :src="item.icon" :size="16" />
                    <modelLabel class="modelOptionLabel" :label="item.label" :providerId="group.id" :tags="item.tags" />
                  </div>
                </el-option>
              </el-option-group>
            </el-select>
          </div>
        </div>

        <div v-if="row.key === 'image' && selectedImageModel && imageRatios.length" class="subParamsBar">
          <div class="subParamItem">
            <span class="subParamLabel">默认比例</span>
            <el-select
              class="subParamSelect"
              size="small"
              :modelValue="defaultModels.imageRatio"
              clearable
              placeholder="跟随模型默认"
              @update:modelValue="(value: string | undefined) => updateDefaultModels({ imageRatio: value ?? '' })">
              <el-option v-for="ratio in imageRatios" :key="ratio" :label="ratio" :value="ratio" />
            </el-select>
          </div>
        </div>

        <div v-if="row.key === 'video' && (selectedVideoModel ? (videoResolutions.length || videoDurations.length || videoRatios.length) : true)" class="subParamsBar">
          <div v-if="selectedVideoModel && videoRatios.length" class="subParamItem">
            <span class="subParamLabel">默认比例</span>
            <el-select
              class="subParamSelect"
              size="small"
              :modelValue="defaultModels.videoRatio"
              clearable
              placeholder="跟随模型默认"
              @update:modelValue="(value: string | undefined) => updateDefaultModels({ videoRatio: value ?? '' })">
              <el-option v-for="ratio in videoRatios" :key="ratio" :label="ratio" :value="ratio" />
            </el-select>
          </div>
          <div v-if="selectedVideoModel && videoResolutions.length" class="subParamItem">
            <span class="subParamLabel">默认清晰度</span>
            <el-select
              class="subParamSelect"
              size="small"
              :modelValue="defaultModels.videoResolution"
              clearable
              placeholder="跟随模型默认"
              @update:modelValue="(value: string | undefined) => handleVideoResolutionChange(value ?? '')">
              <el-option v-for="res in videoResolutions" :key="res" :label="res" :value="res" />
            </el-select>
          </div>
          <div v-if="!selectedVideoModel || videoDurations.length" class="subParamItem">
            <span class="subParamLabel">默认秒数</span>
            <el-select
              class="subParamSelect"
              size="small"
              :modelValue="defaultModels.videoDuration ?? undefined"
              clearable
              filterable
              placeholder="跟随模型默认"
              @update:modelValue="(value: number | 'max' | undefined) => updateDefaultModels({ videoDuration: value === 'max' ? 'max' : typeof value === 'number' ? value : null })">
              <el-option label="最高秒数（自动选最大）" value="max" />
              <el-option v-for="sec in videoDurations" :key="sec" :label="`${sec} 秒`" :value="sec" />
            </el-select>
          </div>
        </div>
      </div>
    </div>

    <div class="panelFooter">
      <el-button text :disabled="!hasCustomDefault" @click="resetDefaults">恢复默认</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from "vue";
import { ElMessage } from "element-plus";
import { IconMusic, IconPhoto, IconTypography, IconVideo } from "@tabler/icons-vue";
import { modelIcon } from "@toonflow/model-icons";
import modelLabel from "@toonflow/node-shared/modelLabel";
import { getNodeProviderLabel } from "@toonflow/node-shared/groupNodeModels";
import { findNodeModel, getNodeModelKey, readNodeModels, type NodeMediaModel } from "@toonflow/nodes-scaffold/nodeAi";
import { defaultModels, modelChoices, modelChoicesLoading, refreshModelChoices, updateDefaultModels } from "@/stores/settings";

const props = defineProps<{ visible?: boolean }>();

type ModelFieldKey = "text" | "image" | "video" | "audio";

type OptionItem = {
  value: string;
  modelId: string;
  providerId: string;
  providerLabel: string;
  label: string;
  icon?: string;
  tags?: { text: string; style: string }[];
};

type OptionGroup = { id: string; label: string; models: OptionItem[] };

const fallbackImageRatios = ["16:9", "9:16", "4:3", "3:4", "1:1", "3:2", "2:3"];
const mediaModels = ref<NodeMediaModel[]>([]);
const mediaLoading = ref(false);

async function loadAllModels() {
  mediaLoading.value = true;
  try {
    const [, media] = await Promise.all([
      refreshModelChoices().catch(() => {}),
      readNodeModels("media").catch(() => [] as NodeMediaModel[]),
    ]);
    mediaModels.value = media as NodeMediaModel[];
  } finally {
    mediaLoading.value = false;
  }
}

onMounted(() => { void loadAllModels(); });
watch(() => props.visible, visible => { if (visible) void loadAllModels(); });

function groupOptions(items: OptionItem[]): OptionGroup[] {
  const groups = new Map<string, OptionGroup>();
  for (const item of items) {
    const existing = groups.get(item.providerId);
    if (existing) existing.models.push(item);
    else groups.set(item.providerId, { id: item.providerId, label: getNodeProviderLabel(item), models: [item] });
  }
  return [...groups.values()];
}

const textGroups = computed(() =>
  groupOptions(modelChoices.value.map(item => ({
    value: item.value,
    modelId: item.modelId,
    providerId: item.providerId,
    providerLabel: item.providerLabel,
    label: item.label,
    icon: item.icon,
    tags: item.tags,
  }))),
);

function mediaGroupsByType(type: "image" | "video" | "audio") {
  return groupOptions(
    mediaModels.value
      .filter(item => item.type === type)
      .map(item => ({
        value: getNodeModelKey(item),
        modelId: item.modelId,
        providerId: item.providerId,
        providerLabel: item.providerLabel,
        label: item.label,
        icon: item.icon,
        tags: item.tags,
      })),
  );
}

const imageGroups = computed(() => mediaGroupsByType("image"));
const videoGroups = computed(() => mediaGroupsByType("video"));
const audioGroups = computed(() => mediaGroupsByType("audio"));

const imageMediaModels = computed(() => mediaModels.value.filter(item => item.type === "image"));
const selectedImageModel = computed(() =>
  defaultModels.value.image ? findNodeModel(imageMediaModels.value, defaultModels.value.image) : undefined,
);

const videoMediaModels = computed(() => mediaModels.value.filter(item => item.type === "video"));
const selectedVideoModel = computed(() =>
  defaultModels.value.video ? findNodeModel(videoMediaModels.value, defaultModels.value.video) : undefined,
);

function getImageRatios(model?: NodeMediaModel): string[] {
  if (!model) return [];
  const raw = model.imageRatios?.length ? model.imageRatios : (model as { ratio?: unknown }).ratio;
  if (Array.isArray(raw)) {
    const list = raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    if (list.length) return list;
  }
  return fallbackImageRatios;
}

function getVideoResolutions(model?: NodeMediaModel): string[] {
  if (!model?.durationResolutionMap?.length) return [];
  const set = new Set<string>();
  for (const item of model.durationResolutionMap) {
    for (const res of item.resolution ?? []) if (typeof res === "string" && res) set.add(res);
  }
  return [...set];
}

function getVideoDurations(model?: NodeMediaModel, resolution?: string): number[] {
  if (!model?.durationResolutionMap?.length) return [];
  const set = new Set<number>();
  for (const item of model.durationResolutionMap) {
    if (resolution && item.resolution?.length && !item.resolution.includes(resolution)) continue;
    for (const sec of item.duration ?? []) if (typeof sec === "number" && Number.isFinite(sec) && sec > 0) set.add(sec);
  }
  return [...set].sort((a, b) => a - b);
}

function getVideoRatios(model?: NodeMediaModel, resolution?: string): string[] {
  if (!model?.durationResolutionMap?.length) return [];
  const set = new Set<string>();
  for (const item of model.durationResolutionMap) {
    if (resolution && item.resolution?.length && !item.resolution.includes(resolution)) continue;
    for (const ratio of item.ratio ?? []) if (typeof ratio === "string" && ratio) set.add(ratio);
  }
  return [...set];
}

const imageRatios = computed(() => getImageRatios(selectedImageModel.value));
const videoResolutions = computed(() => getVideoResolutions(selectedVideoModel.value));
const videoDurations = computed(() => getVideoDurations(selectedVideoModel.value, defaultModels.value.videoResolution || undefined));
const videoRatios = computed(() => getVideoRatios(selectedVideoModel.value, defaultModels.value.videoResolution || undefined));

function handleModelChange(key: ModelFieldKey, value: string) {
  if (key === "image") {
    const nextModel = value ? findNodeModel(imageMediaModels.value, value) : undefined;
    const nextRatios = getImageRatios(nextModel);
    const nextRatio = nextRatios.includes(defaultModels.value.imageRatio) ? defaultModels.value.imageRatio : "";
    updateDefaultModels({ image: value, imageRatio: nextRatio });
    return;
  }
  if (key !== "video") {
    updateDefaultModels({ [key]: value });
    return;
  }
  const nextModel = value ? findNodeModel(videoMediaModels.value, value) : undefined;
  const nextResolutions = getVideoResolutions(nextModel);
  const nextResolution = nextResolutions.includes(defaultModels.value.videoResolution) ? defaultModels.value.videoResolution : "";
  const nextDurations = getVideoDurations(nextModel, nextResolution || undefined);
  const currentDuration = defaultModels.value.videoDuration;
  const nextDuration = currentDuration === "max"
    ? "max"
    : currentDuration !== null && nextDurations.includes(currentDuration)
      ? currentDuration : null;
  const nextRatios = getVideoRatios(nextModel, nextResolution || undefined);
  const nextRatio = nextRatios.includes(defaultModels.value.videoRatio) ? defaultModels.value.videoRatio : "";
  updateDefaultModels({ video: value, videoResolution: nextResolution, videoDuration: nextDuration, videoRatio: nextRatio });
}

function handleVideoResolutionChange(resolution: string) {
  const nextDurations = getVideoDurations(selectedVideoModel.value, resolution || undefined);
  const currentDuration = defaultModels.value.videoDuration;
  const nextDuration = currentDuration === "max"
    ? "max"
    : currentDuration !== null && nextDurations.includes(currentDuration)
      ? currentDuration : null;
  const nextRatios = getVideoRatios(selectedVideoModel.value, resolution || undefined);
  const nextRatio = nextRatios.includes(defaultModels.value.videoRatio) ? defaultModels.value.videoRatio : "";
  updateDefaultModels({ videoResolution: resolution, videoDuration: nextDuration, videoRatio: nextRatio });
}

const rows = computed<Array<{
  key: ModelFieldKey;
  title: string;
  description: string;
  icon: Component;
  groups: OptionGroup[];
  loading: boolean;
  placeholder: string;
  emptyText: string;
}>>(() => [
  {
    key: "text",
    title: "文本默认模型",
    description: "新建文本节点、对话及首页快速创作时默认使用",
    icon: IconTypography,
    groups: textGroups.value,
    loading: modelChoicesLoading.value,
    placeholder: "跟随系统默认",
    emptyText: "请先在「文本模型」中添加模型",
  },
  {
    key: "image",
    title: "图片默认模型",
    description: "新建图片生成与角色卡节点时默认使用，可进一步指定默认比例",
    icon: IconPhoto,
    groups: imageGroups.value,
    loading: mediaLoading.value,
    placeholder: "跟随上次使用 / 首个可用",
    emptyText: "请先在「媒体模型」中添加图片模型",
  },
  {
    key: "video",
    title: "视频默认模型",
    description: "新建视频生成节点时默认使用，可进一步指定默认比例、清晰度与秒数",
    icon: IconVideo,
    groups: videoGroups.value,
    loading: mediaLoading.value,
    placeholder: "跟随上次使用 / 首个可用",
    emptyText: "请先在「媒体模型」中添加视频模型",
  },
  {
    key: "audio",
    title: "音频默认模型",
    description: "新建音频生成节点时默认使用",
    icon: IconMusic,
    groups: audioGroups.value,
    loading: mediaLoading.value,
    placeholder: "跟随上次使用 / 首个可用",
    emptyText: "请先在「媒体模型」中添加音频模型",
  },
]);

const hasCustomDefault = computed(() =>
  Boolean(
    defaultModels.value.text
    || defaultModels.value.image
    || defaultModels.value.imageRatio
    || defaultModels.value.video
    || defaultModels.value.videoResolution
    || defaultModels.value.videoDuration !== null
    || defaultModels.value.videoRatio
    || defaultModels.value.audio,
  ),
);

function resetDefaults() {
  updateDefaultModels({
    text: "",
    image: "",
    imageRatio: "",
    video: "",
    videoResolution: "",
    videoDuration: null,
    videoRatio: "",
    audio: "",
  });
  ElMessage.success("已恢复默认模型设置");
}
</script>

<style lang="scss" scoped>
.defaultModelsPanel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 100%;

  .subtitle {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    line-height: 1.5;
  }

  .noticeCard {
    padding: 14px 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
    font-size: 13px;
    line-height: 1.6;
  }

  .modelRows {
    display: flex;
    flex-direction: column;
    gap: 22px;
    margin-top: 4px;

    .modelRowBlock {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .modelRow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;

      .rowInfo {
        min-width: 0;
        flex: 1;

        .rowTitle {
          color: var(--el-text-color-primary);
          font-size: 14px;
          font-weight: 600;
          line-height: 1.5;
        }

        .rowDesc {
          margin-top: 2px;
          color: var(--el-text-color-secondary);
          font-size: 12px;
          line-height: 1.5;
        }
      }

      .rowControl {
        flex-shrink: 0;
        width: 260px;

        .modelSelect {
          width: 100%;
        }
      }
    }

    .subParamsBar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 14px;
      padding: 10px 14px;
      border-radius: 8px;
      background: var(--el-fill-color-lighter);

      .subParamItem {
        display: flex;
        align-items: center;
        gap: 8px;

        .subParamLabel {
          color: var(--el-text-color-secondary);
          font-size: 12px;
          white-space: nowrap;
        }

        .subParamSelect {
          width: 124px;
        }
      }
    }
  }

  .panelFooter {
    display: flex;
    justify-content: flex-end;
    margin-top: auto;
    padding-top: 16px;
  }
}

.modelOption {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;

  .modelOptionLabel {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
