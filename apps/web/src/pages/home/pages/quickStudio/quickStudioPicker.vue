<template>
  <div class="quickStudioPicker">
    <div class="pickerToolbar">
      <div v-if="mediaTypes.length > 1" class="typeTabs" role="tablist" aria-label="创作类型">
        <button
          v-for="type in mediaTypes"
          :key="type"
          type="button"
          class="typeTab"
          :class="{ active: activeType === type }"
          role="tab"
          :aria-selected="activeType === type"
          @click="activeType = type">
          <icon-photo-ai v-if="type === 'image'" :size="15" aria-hidden="true" />
          <icon-camera-ai v-else :size="15" aria-hidden="true" />
          <span>{{ type === "image" ? "图片创作" : "视频创作" }}</span>
          <span class="tabCount">{{ countByType(type) }}</span>
        </button>
      </div>
      <div v-else class="singleTypeLabel">
        <icon-photo-ai v-if="activeType === 'image'" :size="16" aria-hidden="true" />
        <icon-camera-ai v-else :size="16" aria-hidden="true" />
        <span>{{ activeType === "image" ? "图片创作" : "视频创作" }}</span>
        <span class="tabCount">{{ countByType(activeType) }}</span>
      </div>

      <el-input
        v-model="searchQuery"
        class="searchInput"
        :prefixIcon="IconSearch"
        placeholder="搜索标题或提示词"
        aria-label="搜索创作记录"
        clearable
        @keydown.esc.stop="searchQuery = ''" />

      <el-button
        class="refreshButton"
        text
        :icon="IconRefresh"
        :loading="loading"
        title="刷新"
        aria-label="刷新创作记录"
        @click="loadItems" />
    </div>

    <div class="pickerBody">
      <div v-if="loading && !activeItems.length" class="stateBox">
        <icon-loader2 class="spinIcon" :size="20" aria-hidden="true" />
        <span>正在读取创作记录…</span>
      </div>

      <div v-else-if="!filteredItems.length" class="stateBox">
        <icon-photo-ai v-if="activeType === 'image'" :size="32" aria-hidden="true" />
        <icon-camera-ai v-else :size="32" aria-hidden="true" />
        <p class="stateTitle">{{ searchQuery.trim() ? "没有找到匹配的创作记录" : emptyHint }}</p>
      </div>

      <div v-else class="mediaGrid" role="listbox" :aria-multiselectable="multiple" :aria-label="activeType === 'image' ? '图片创作列表' : '视频创作列表'">
        <div
          v-for="(item, index) in filteredItems"
          :key="itemKey(item)"
          class="mediaCard"
          :class="{ selected: selectionOrder.has(itemKey(item)), disabled: importing }"
          role="option"
          tabindex="0"
          :aria-selected="selectionOrder.has(itemKey(item))"
          @click="toggleItem(item)"
          @dblclick.stop="confirmSingle(item)"
          @keydown.enter.prevent="toggleItem(item)"
          @keydown.space.prevent="toggleItem(item)">
          <div class="cardThumb">
            <img
              v-if="thumbSrc(item)"
              :src="thumbSrc(item)"
              :alt="itemTitle(item, index)"
              loading="lazy"
              draggable="false"
              @error="handleThumbError(item)" />
            <div v-else class="thumbPlaceholder">
              <icon-video v-if="item.mediaType === 'video'" :size="26" aria-hidden="true" />
              <icon-photo v-else :size="26" aria-hidden="true" />
            </div>

            <span v-if="selectionOrder.has(itemKey(item))" class="orderBadge">
              <template v-if="multiple">{{ selectionOrder.get(itemKey(item)) }}</template>
              <icon-check v-else :size="13" aria-hidden="true" />
            </span>
            <span v-else class="checkRing" aria-hidden="true" />

            <span v-if="item.mediaType === 'video'" class="mediaBadge">
              <icon-video :size="12" aria-hidden="true" />
              <span v-if="item.duration">{{ item.duration }}s</span>
            </span>
            <span v-else-if="item.ratio" class="mediaBadge">{{ item.ratio }}</span>

            <button
              type="button"
              class="previewButton"
              title="预览"
              aria-label="预览素材"
              @click.stop="openPreview(item, index)"
              @dblclick.stop>
              <icon-eye :size="15" aria-hidden="true" />
            </button>
          </div>

          <div class="cardMeta">
            <div class="cardTitle" :title="itemTitle(item, index)">{{ itemTitle(item, index) }}</div>
            <div class="cardPrompt" :title="item.prompt">{{ item.prompt || "无提示词" }}</div>
            <div class="cardFoot">
              <span class="modelTag" :title="item.modelLabel">{{ item.modelLabel }}</span>
              <span class="timeTag">{{ formatTime(item.createdAt) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="pickerFooter">
      <div class="selectionInfo" aria-live="polite">
        <span>已选 {{ selectedItems.length }} 项</span>
        <span class="footerHint">{{ multiple ? "支持多选，双击单项可直接确认" : "点击选择一项，双击可直接确认" }}</span>
        <el-button v-if="selectedItems.length" text size="small" :disabled="importing" @click="selectedItems = []">清空</el-button>
      </div>
      <div class="footerActions">
        <el-button :disabled="importing" @click="emit('cancel')">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!selectedItems.length || !studioDirectory" @click="confirmSelected">
          {{ confirmText }}
        </el-button>
      </div>
    </div>

    <el-image-viewer v-if="previewItem?.mediaType === 'image' && previewUrl" :urlList="[previewUrl]" teleported @close="previewItem = undefined" />

    <el-dialog
      :modelValue="previewItem?.mediaType === 'video'"
      :title="previewTitle"
      width="min(800px, calc(100vw - 32px))"
      alignCenter
      appendToBody
      destroyOnClose
      @update:modelValue="previewItem = undefined">
      <videoPlayer v-if="previewItem?.mediaType === 'video' && previewUrl" :src="previewUrl" :label="previewTitle" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { ElButton, ElDialog, ElImageViewer, ElInput, ElMessage } from "element-plus";
import { IconCameraAi, IconCheck, IconEye, IconLoader2, IconPhoto, IconPhotoAi, IconRefresh, IconSearch, IconVideo } from "@tabler/icons-vue";
import dayjs from "dayjs";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import videoPlayer from "@/components/videoPlayer.vue";
import {
  findQuickStudioDirectory,
  loadQuickHistory,
  type QuickHistoryItem,
  type QuickMediaType,
} from "./quickStudioStore";

const props = withDefaults(defineProps<{
  visible: boolean;
  mediaTypes: QuickMediaType[];
  multiple?: boolean;
  confirmText?: string;
  importing?: boolean;
}>(), {
  multiple: true,
  confirmText: "导入并引用",
  importing: false,
});

const emit = defineEmits<{
  confirm: [payload: { directory: string; items: QuickHistoryItem[] }];
  cancel: [];
}>();

const activeType = ref<QuickMediaType>(props.mediaTypes[0] ?? "image");
const searchQuery = ref("");
const loading = ref(false);
const studioDirectory = ref("");
const imageHistory = shallowRef<QuickHistoryItem[]>([]);
const videoHistory = shallowRef<QuickHistoryItem[]>([]);
const selectedItems = ref<QuickHistoryItem[]>([]);
const fallbackUrls = ref<Record<string, string>>({});
const failedThumb = ref<Record<string, boolean>>({});
const previewItem = ref<QuickHistoryItem>();
const previewTitle = ref("");
const previewUrl = ref("");
let loadController: AbortController | undefined;

const activeItems = computed(() => (activeType.value === "image" ? imageHistory.value : videoHistory.value));

const filteredItems = computed(() => {
  const keyword = searchQuery.value.trim().toLocaleLowerCase();
  if (!keyword) return activeItems.value;
  return activeItems.value.filter(item =>
    (item.title ?? "").toLocaleLowerCase().includes(keyword)
    || (item.prompt ?? "").toLocaleLowerCase().includes(keyword)
    || (item.modelLabel ?? "").toLocaleLowerCase().includes(keyword),
  );
});

const selectionOrder = computed(() => new Map(selectedItems.value.map((item, index) => [itemKey(item), index + 1])));

const emptyHint = computed(() =>
  activeType.value === "image"
    ? "暂无图片创作记录，可先在首页「图片生成」创作"
    : "暂无视频创作记录，可先在首页「视频生成」创作",
);

function itemKey(item: QuickHistoryItem) {
  return `${item.mediaType}:${item.path}`;
}

function countByType(type: QuickMediaType) {
  return type === "image" ? imageHistory.value.length : videoHistory.value.length;
}

function itemTitle(item: QuickHistoryItem, index: number) {
  if (item.title?.trim()) return item.title.trim();
  const originIndex = activeItems.value.indexOf(item);
  const total = activeItems.value.length;
  const seq = String(Math.max(1, total - (originIndex >= 0 ? originIndex : index))).padStart(2, "0");
  return item.mediaType === "image" ? `画稿 ${seq} · 图片生成` : `片花 ${seq} · 视频生成`;
}

function formatTime(timestamp: number) {
  if (!timestamp) return "";
  return dayjs(timestamp).format("MM-DD HH:mm");
}

function thumbSrc(item: QuickHistoryItem) {
  const dir = studioDirectory.value;
  if (!dir) return "";
  const key = itemKey(item);
  if (failedThumb.value[key]) return "";
  if (fallbackUrls.value[key]) return fallbackUrls.value[key];
  return useWorkspaceFiles(dir).thumbnailUrl(item.path, 512);
}

function handleThumbError(item: QuickHistoryItem) {
  const key = itemKey(item);
  const dir = studioDirectory.value;
  if (item.mediaType === "image" && dir && !fallbackUrls.value[key]) {
    const acquired = useWorkspaceFiles(dir).acquireUrl(item.path);
    void acquired.url.then(url => {
      if (url) fallbackUrls.value = { ...fallbackUrls.value, [key]: url };
      else failedThumb.value = { ...failedThumb.value, [key]: true };
    }).catch(() => {
      failedThumb.value = { ...failedThumb.value, [key]: true };
    }).finally(() => acquired.release());
    return;
  }
  failedThumb.value = { ...failedThumb.value, [key]: true };
}

function toggleItem(item: QuickHistoryItem) {
  if (props.importing) return;
  const key = itemKey(item);
  if (selectionOrder.value.has(key)) {
    selectedItems.value = selectedItems.value.filter(entry => itemKey(entry) !== key);
  } else if (props.multiple) {
    selectedItems.value = [...selectedItems.value, item];
  } else {
    selectedItems.value = [item];
  }
}

function confirmSingle(item: QuickHistoryItem) {
  if (props.importing || !studioDirectory.value) return;
  emit("confirm", { directory: studioDirectory.value, items: [item] });
}

function confirmSelected() {
  if (props.importing || !studioDirectory.value || !selectedItems.value.length) return;
  emit("confirm", { directory: studioDirectory.value, items: [...selectedItems.value] });
}

async function openPreview(item: QuickHistoryItem, index: number) {
  const dir = studioDirectory.value;
  if (!dir) return;
  const acquired = useWorkspaceFiles(dir).acquireUrl(item.path);
  try {
    previewTitle.value = itemTitle(item, index);
    previewUrl.value = await acquired.url;
    previewItem.value = item;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "预览失败");
  } finally {
    acquired.release();
  }
}

async function loadItems() {
  loadController?.abort();
  const controller = new AbortController();
  loadController = controller;
  loading.value = true;
  fallbackUrls.value = {};
  failedThumb.value = {};
  try {
    const dir = await findQuickStudioDirectory(controller.signal);
    if (controller.signal.aborted) return;
    studioDirectory.value = dir ?? "";
    if (!dir) {
      imageHistory.value = [];
      videoHistory.value = [];
      return;
    }
    const [images, videos] = await Promise.all([
      props.mediaTypes.includes("image") ? loadQuickHistory(dir, "image", controller.signal) : Promise.resolve([]),
      props.mediaTypes.includes("video") ? loadQuickHistory(dir, "video", controller.signal) : Promise.resolve([]),
    ]);
    if (controller.signal.aborted) return;
    imageHistory.value = images;
    videoHistory.value = videos;
    if (props.mediaTypes.length > 1) {
      if (activeType.value === "image" && !images.length && videos.length) activeType.value = "video";
      else if (activeType.value === "video" && !videos.length && images.length) activeType.value = "image";
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      ElMessage.error(error instanceof Error ? error.message : "读取创作记录失败");
    }
  } finally {
    if (loadController === controller) {
      loading.value = false;
      loadController = undefined;
    }
  }
}

watch(
  () => [props.visible, props.mediaTypes.join(",")] as const,
  ([visible]) => {
    if (!visible) {
      loadController?.abort();
      selectedItems.value = [];
      searchQuery.value = "";
      previewItem.value = undefined;
      previewUrl.value = "";
      return;
    }
    if (!props.mediaTypes.includes(activeType.value)) {
      activeType.value = props.mediaTypes[0] ?? "image";
    }
    selectedItems.value = [];
    searchQuery.value = "";
    void loadItems();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  loadController?.abort();
});
</script>

<style lang="scss" scoped>
.quickStudioPicker {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  gap: 12px;

  .pickerToolbar {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: 10px;
    flex-wrap: wrap;

    .typeTabs {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 10px;
      background: var(--el-fill-color-light);

      .typeTab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--el-text-color-regular);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;

        &:hover {
          color: var(--el-text-color-primary);
        }

        &.active {
          background: var(--el-bg-color);
          color: var(--el-text-color-primary);
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        }
      }
    }

    .singleTypeLabel {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--el-text-color-primary);
      font-size: 14px;
      font-weight: 500;
    }

    .tabCount {
      padding: 0 6px;
      border-radius: 999px;
      background: var(--el-fill-color);
      color: var(--el-text-color-secondary);
      font-size: 11px;
      line-height: 18px;
    }

    .searchInput {
      width: 240px;
      margin-inline-start: auto;
    }

    .refreshButton {
      flex-shrink: 0;
      padding: 6px;
    }
  }

  .pickerBody {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 2px 4px 2px 2px;

    .stateBox {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      height: 100%;
      min-height: 260px;
      color: var(--el-text-color-secondary);
      font-size: 13px;

      .spinIcon {
        animation: spin 1s linear infinite;
      }

      .stateTitle {
        margin: 0;
      }
    }

    .mediaGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(188px, 1fr));
      gap: 12px;

      .mediaCard {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 10px;
        background: var(--el-fill-color-blank);
        cursor: pointer;
        transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;

        &:hover:not(.disabled) {
          border-color: var(--el-border-color-darker);

          .cardThumb .previewButton {
            opacity: 1;
          }
        }

        &:focus-visible {
          outline: 2px solid var(--el-color-primary);
          outline-offset: 1px;
        }

        &.selected {
          border-color: var(--el-color-primary);
          box-shadow: 0 0 0 1px var(--el-color-primary);
        }

        &.disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .cardThumb {
          position: relative;
          aspect-ratio: 16 / 10;
          overflow: hidden;
          background: var(--el-fill-color-light);

          img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
          }

          .thumbPlaceholder {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--el-text-color-secondary);
          }

          .orderBadge,
          .checkRing {
            position: absolute;
            top: 8px;
            left: 8px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 22px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 600;
          }

          .orderBadge {
            background: var(--el-color-primary);
            color: #ffffff;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
          }

          .checkRing {
            border: 1.5px solid rgba(255, 255, 255, 0.85);
            background: rgba(0, 0, 0, 0.28);
          }

          .mediaBadge {
            position: absolute;
            bottom: 8px;
            left: 8px;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 7px;
            border-radius: 6px;
            background: rgba(0, 0, 0, 0.58);
            color: #ffffff;
            font-size: 11px;
            line-height: 16px;
          }

          .previewButton {
            position: absolute;
            right: 8px;
            bottom: 8px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 28px;
            padding: 0;
            border: 0;
            border-radius: 7px;
            background: rgba(0, 0, 0, 0.58);
            color: #ffffff;
            cursor: pointer;
            opacity: 0;
            transition: opacity 0.15s ease, background-color 0.15s ease;

            &:hover {
              background: rgba(0, 0, 0, 0.78);
            }

            &:focus-visible {
              opacity: 1;
              outline: 2px solid var(--el-color-primary);
            }
          }
        }

        .cardMeta {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 9px 10px;

          .cardTitle {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: var(--el-text-color-primary);
            font-size: 13px;
            font-weight: 500;
          }

          .cardPrompt {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: var(--el-text-color-secondary);
            font-size: 12px;
          }

          .cardFoot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            margin-top: 2px;
            color: var(--el-text-color-placeholder);
            font-size: 11px;

            .modelTag {
              min-width: 0;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .timeTag {
              flex-shrink: 0;
            }
          }
        }
      }
    }
  }

  .pickerFooter {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
    gap: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--el-border-color-lighter);

    .selectionInfo {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--el-text-color-secondary);
      font-size: 13px;

      .footerHint {
        font-size: 12px;
        color: var(--el-text-color-placeholder);
      }
    }

    .footerActions {
      display: flex;
      align-items: center;
      gap: 8px;

      :deep(.el-button + .el-button) {
        margin-left: 0;
      }
    }
  }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
