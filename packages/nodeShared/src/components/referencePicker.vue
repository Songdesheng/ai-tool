<template>
  <div class="referencePickerHost nodrag nopan" @pointerdown.stop @mousedown.stop @dblclick.stop @click.stop>
    <input ref="fileInput" type="file" :accept="accept" multiple hidden :disabled="disabled || uploading" @change="handleFileChange" />
    <el-popover
      v-model:visible="visible"
      trigger="click"
      placement="bottom-start"
      width="320"
      :disabled="disabled || uploading"
      :showArrow="false"
      :offset="8"
      popperClass="referencePickerPopper"
      :popperStyle="{ padding: '0', borderRadius: '14px', overflow: 'hidden' }">
      <template #reference>
        <button
          type="button"
          class="addReferenceButton"
          :disabled="disabled || uploading"
          :aria-expanded="visible"
          aria-label="添加参考素材"
          title="添加参考素材">
          <icon-loader2 v-if="uploading" class="spinIcon" :size="18" aria-hidden="true" />
          <icon-plus v-else :size="20" aria-hidden="true" />
        </button>
      </template>

      <div class="pickerMenu nodrag nopan nowheel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop @wheel.stop>
        <div class="pickerHeader">画布中可引用 · 选中后自动连线</div>
        <div v-if="availableMaterials.length" class="materialList" role="list" aria-label="画布中可引用的素材">
          <button
            v-for="item in availableMaterials"
            :key="item.id"
            type="button"
            class="materialItem"
            :disabled="disabled || uploading"
            :title="item.name"
            @click="chooseMaterial(item)">
            <span class="materialThumb">
              <img
                v-if="item.media && thumbUrls[item.media.url]"
                :src="thumbUrls[item.media.url]"
                :alt="item.name"
                loading="lazy"
                draggable="false"
                @error="fallbackToOriginal(item.media)" />
              <icon-music v-else-if="item.dataType === 'AUDIO'" :size="16" aria-hidden="true" />
              <icon-video v-else-if="item.dataType === 'VIDEO'" :size="16" aria-hidden="true" />
              <icon-photo v-else :size="16" aria-hidden="true" />
            </span>
            <span class="materialName">{{ item.name }}</span>
            <span v-if="item.badge" class="materialBadge" :class="{ character: item.isCharacter }">{{ item.badge }}</span>
          </button>
        </div>
        <div v-else class="emptyMaterials">画布中暂无可引用的素材</div>

        <div class="pickerFooter">
          <button type="button" class="footerAction" :disabled="disabled || uploading" @click="triggerUpload">
            <icon-upload class="actionIcon" :size="16" aria-hidden="true" />
            <span class="actionLabel">上传参考素材（可多选）</span>
            <span v-if="uploadHint" class="actionHint">{{ uploadHint }}</span>
          </button>
          <button v-if="selectAsset" type="button" class="footerAction" :disabled="disabled || uploading" @click="chooseFromLibrary">
            <icon-folder class="actionIcon" :size="16" aria-hidden="true" />
            <span class="actionLabel">从素材库选择</span>
          </button>
          <button v-if="selectNodeQuickStudio && quickStudioMediaTypes.length" type="button" class="footerAction" :disabled="disabled || uploading" @click="chooseFromQuickStudio">
            <icon-sparkles class="actionIcon" :size="16" aria-hidden="true" />
            <span class="actionLabel">{{ quickStudioLabel }}</span>
          </button>
        </div>
      </div>
    </el-popover>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onScopeDispose, ref, watch } from "vue";
import { useNode } from "@vue-flow/core";
import { ElMessage, ElPopover } from "element-plus";
import { IconFolder, IconLoader2, IconMusic, IconPhoto, IconPlus, IconSparkles, IconUpload, IconVideo } from "@tabler/icons-vue";
import { useNodeFiles } from "@toonflow/nodes-scaffold/workspaceFiles";
import type { NodeMediaValue } from "@toonflow/nodes-scaffold/values";
import type { MaterialMention } from "../useNodeReferences";
import { thumbnailSizes } from "../mediaTypes";

const props = withDefaults(defineProps<{
  materials: MaterialMention[];
  selectMaterial: (referenceId: string) => Promise<unknown>;
  selectAsset?: () => Promise<unknown>;
  acceptTypes?: Array<"IMAGE" | "VIDEO" | "AUDIO">;
  accept?: string;
  uploadHint?: string;
  handleId?: string;
  disabled?: boolean;
}>(), {
  acceptTypes: () => ["IMAGE"],
  accept: "image/*",
  uploadHint: "图片",
  handleId: "in",
  disabled: false,
});

const { id } = useNode();
const files = useNodeFiles();
const uploadNodeReferences = inject<((targetId: string, targetHandleId: string, files: File[]) => Promise<void>) | undefined>("uploadNodeReferences", undefined);
const selectNodeQuickStudio = inject<((targetId: string, targetHandleId: string, mediaTypes: Array<"image" | "video">) => Promise<void>) | undefined>("selectNodeQuickStudio", undefined);
const visible = ref(false);
const uploading = ref(false);
const fileInput = ref<HTMLInputElement>();
const thumbUrls = ref<Record<string, string>>({});
const fallbackTried = new Set<string>();
const releases: Array<() => void> = [];

const quickStudioMediaTypes = computed<Array<"image" | "video">>(() => {
  const result: Array<"image" | "video"> = [];
  if (props.acceptTypes.includes("IMAGE")) result.push("image");
  if (props.acceptTypes.includes("VIDEO")) result.push("video");
  return result;
});

const quickStudioLabel = computed(() => {
  if (quickStudioMediaTypes.value.includes("image") && quickStudioMediaTypes.value.includes("video")) return "从图片/视频创作选择";
  return quickStudioMediaTypes.value.includes("video") ? "从视频创作选择" : "从图片创作选择";
});

const availableMaterials = computed(() =>
  props.materials
    .filter(item => {
      if (item.disabled) return false;
      if (item.bundleHandles?.length) {
        return item.bundleHandles.some(handle => props.acceptTypes.includes(handle.dataType as "IMAGE" | "VIDEO" | "AUDIO"));
      }
      return props.acceptTypes.includes(item.dataType as "IMAGE" | "VIDEO" | "AUDIO");
    })
    .sort((left, right) => Number(!!right.isCharacter) - Number(!!left.isCharacter)),
);

function clearFallbackUrls() {
  while (releases.length) releases.pop()?.();
}

function loadThumbnails() {
  clearFallbackUrls();
  fallbackTried.clear();
  const next: Record<string, string> = {};
  try {
    const ws = files.getWorkspaceFiles();
    for (const item of availableMaterials.value) {
      const media = item.media;
      if (!media || (item.dataType !== "IMAGE" && item.dataType !== "VIDEO")) continue;
      if (ws.thumbnailUrl) {
        next[media.url] = ws.thumbnailUrl(media.url, thumbnailSizes[0]!);
      } else if (ws.acquireUrl && item.dataType === "IMAGE") {
        const acquired = ws.acquireUrl(media.url, media.mimeType);
        releases.push(() => acquired.release());
        void acquired.url.then(url => { thumbUrls.value = { ...thumbUrls.value, [media.url]: url }; }).catch(() => {});
      }
    }
  } catch { /* ignore */ }
  thumbUrls.value = next;
}

function fallbackToOriginal(media: NodeMediaValue) {
  if (fallbackTried.has(media.url)) return;
  fallbackTried.add(media.url);
  if (!media.mimeType.startsWith("image/")) return;
  try {
    const ws = files.getWorkspaceFiles();
    if (!ws.acquireUrl) return;
    const acquired = ws.acquireUrl(media.url, media.mimeType);
    releases.push(() => acquired.release());
    void acquired.url.then(url => {
      if (url && thumbUrls.value[media.url] !== url) thumbUrls.value = { ...thumbUrls.value, [media.url]: url };
    }).catch(() => {});
  } catch { /* ignore */ }
}

watch(visible, open => { if (open) loadThumbnails(); });
watch(() => props.disabled, disabled => { if (disabled) visible.value = false; });
onScopeDispose(() => { clearFallbackUrls(); });

async function chooseMaterial(item: MaterialMention) {
  if (props.disabled || uploading.value) return;
  try {
    await props.selectMaterial(item.id);
    visible.value = false;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "添加引用失败");
  }
}

function triggerUpload() {
  visible.value = false;
  fileInput.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = Array.from(input.files ?? []);
  input.value = "";
  if (!selected.length) return;
  if (!uploadNodeReferences) {
    ElMessage.error("当前画布暂不支持上传参考素材");
    return;
  }
  uploading.value = true;
  try {
    await uploadNodeReferences(id, props.handleId, selected);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "上传参考素材失败");
  } finally {
    uploading.value = false;
  }
}

async function chooseFromLibrary() {
  if (!props.selectAsset || props.disabled || uploading.value) return;
  visible.value = false;
  try {
    await props.selectAsset();
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "从素材库选择失败");
  }
}

async function chooseFromQuickStudio() {
  if (!selectNodeQuickStudio || !quickStudioMediaTypes.value.length || props.disabled || uploading.value) return;
  visible.value = false;
  try {
    await selectNodeQuickStudio(id, props.handleId, quickStudioMediaTypes.value);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "从创作记录选择失败");
  }
}
</script>

<style scoped lang="scss">
.referencePickerHost {
  flex-shrink: 0;
}

.addReferenceButton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;

  &:hover:not(:disabled) {
    border-color: var(--el-border-color-darker);
    background: var(--el-fill-color);
    color: var(--el-text-color-primary);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .spinIcon {
    animation: spin 1s linear infinite;
  }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.pickerMenu {
  display: flex;
  flex-direction: column;
  text-align: left;

  .pickerHeader {
    padding: 12px 14px 8px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    font-weight: 500;
  }

  .materialList {
    display: flex;
    flex-direction: column;
    max-height: 320px;
    overflow-y: auto;
    padding: 0 6px 6px;

    .materialItem {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 6px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--el-text-color-primary);
      font-size: 13px;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.12s ease;

      &:hover:not(:disabled) {
        background: var(--el-fill-color);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }

      .materialThumb {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        overflow: hidden;
        border-radius: 6px;
        background: var(--el-fill-color-light);
        color: var(--el-text-color-secondary);

        img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }

      .materialName {
        min-width: 0;
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .materialBadge {
        flex-shrink: 0;
        padding: 2px 6px;
        border-radius: 999px;
        background: var(--el-fill-color-light);
        color: var(--el-text-color-secondary);
        font-size: 11px;
        line-height: 1.3;
        white-space: nowrap;

        &.character {
          background: var(--el-color-primary-light-9);
          color: var(--el-color-primary);
          font-weight: 500;
        }
      }
    }
  }

  .emptyMaterials {
    padding: 16px 14px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    text-align: center;
  }

  .pickerFooter {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    border-top: 1px solid var(--el-border-color-lighter);

    .footerAction {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--el-text-color-primary);
      font-size: 13px;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.12s ease;

      &:hover:not(:disabled) {
        background: var(--el-fill-color);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }

      .actionIcon {
        flex-shrink: 0;
        color: var(--el-text-color-secondary);
      }

      .actionLabel {
        flex: 1;
        min-width: 0;
      }

      .actionHint {
        flex-shrink: 0;
        color: var(--el-text-color-secondary);
        font-size: 11px;
      }
    }
  }
}
</style>
