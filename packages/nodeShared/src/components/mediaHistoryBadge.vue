<template>
  <div v-if="items.length >= 2" class="historyBadgeHost nodrag nopan" @pointerdown.stop @mousedown.stop @dblclick.stop @click.stop>
    <el-popover
      v-model:visible="visible"
      trigger="click"
      placement="bottom-end"
      width="min(520px, calc(100vw - 32px))"
      :disabled="disabled"
      :showArrow="false"
      :offset="8"
      popperClass="mediaHistoryBadgePopper"
      :popperStyle="{ padding: '16px', borderRadius: '14px' }">
      <template #reference>
        <button
          type="button"
          class="historyBadgeTrigger"
          :disabled="disabled"
          :aria-expanded="visible"
          :aria-label="`查看历史记录（共 ${items.length} 条）`"
          :title="`历史记录（共 ${items.length} 条）`">
          <span class="badgeCount">{{ items.length }}</span>
          <icon-chevron-down class="badgeChevron" :class="{ open: visible }" :size="14" aria-hidden="true" />
        </button>
      </template>

      <div class="historyPopoverBody nodrag nopan nowheel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop @wheel.stop>
        <header class="historyHeader">
          <div class="headerLeft">
            <span class="headerTitle">历史记录</span>
            <span class="headerCount">{{ items.length }}</span>
          </div>
          <div class="headerActions">
            <button type="button" class="headerActionButton" @click="openFullscreen">
              <icon-arrows-maximize :size="15" aria-hidden="true" />
              <span>全屏查看</span>
            </button>
            <span class="headerDivider" aria-hidden="true" />
            <button type="button" class="headerIconButton" aria-label="关闭历史记录" title="关闭" @click="visible = false">
              <icon-x :size="16" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div class="historyGrid" role="list" aria-label="历史记录列表">
          <button
            v-for="item in items"
            :key="item.url"
            type="button"
            class="historyCard"
            :class="{ current: isCurrent(item) }"
            :disabled="disabled"
            :aria-pressed="isCurrent(item)"
            :title="item.url.split('/').at(-1)"
            @click="selectItem(item)">
            <img v-if="thumbUrls[item.url]" class="cardThumb" :src="thumbUrls[item.url]" :alt="item.url.split('/').at(-1) || '历史预览'" loading="lazy" draggable="false" @error="fallbackToOriginal(item)" />
            <div v-else class="cardFallback">
              <component :is="mediaType === 'image' ? IconPhoto : IconVideo" :size="22" aria-hidden="true" />
            </div>
            <span v-if="isCurrent(item)" class="currentBadge">
              <component :is="mediaType === 'image' ? IconPhoto : IconVideo" :size="13" aria-hidden="true" />
              <span>{{ mediaType === "image" ? "当前图片" : "当前视频" }}</span>
            </span>
          </button>
        </div>
      </div>
    </el-popover>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from "vue";
import { useNode } from "@vue-flow/core";
import { ElPopover } from "element-plus";
import { IconArrowsMaximize, IconChevronDown, IconPhoto, IconVideo, IconX } from "@tabler/icons-vue";
import { useNodeFiles } from "@toonflow/nodes-scaffold/workspaceFiles";
import type { NodeMediaValue } from "@toonflow/nodes-scaffold/values";
import { getMediaMimeType, isThumbnailName, thumbnailSizes } from "../mediaTypes";

const props = defineProps<{
  mediaType: "image" | "video";
  current?: NodeMediaValue;
  disabled?: boolean;
  refreshKey?: string | number | boolean;
}>();

const emit = defineEmits<{
  select: [value: NodeMediaValue];
  fullscreen: [];
}>();

const { id } = useNode();
const files = useNodeFiles();
const visible = ref(false);
const items = ref<NodeMediaValue[]>([]);
const thumbUrls = ref<Record<string, string>>({});
const fallbackTried = new Set<string>();
const releases: Array<() => void> = [];
let loadSeq = 0;

const normalizedCurrent = computed(() => props.current?.url.replaceAll("\\", "/") ?? "");

function isCurrent(item: NodeMediaValue) {
  return !!normalizedCurrent.value && item.url === normalizedCurrent.value;
}

function clearFallbackUrls() {
  while (releases.length) releases.pop()?.();
}

async function refreshItems() {
  const seq = ++loadSeq;
  try {
    const ws = files.getWorkspaceFiles();
    const { entries } = await ws.list(`assets/${id}`).catch((error: { response?: { data?: { data?: { code?: string } } } }) => {
      if (error.response?.data?.data?.code !== "ENOENT") throw error;
      return { entries: [] };
    });
    if (seq !== loadSeq) return;
    const results = new Map<string, NodeMediaValue>();
    for (const entry of entries) {
      const mimeType = getMediaMimeType({ name: entry.name, type: "" });
      if (entry.type === "file" && mimeType?.startsWith(`${props.mediaType}/`) && !isThumbnailName(entry.name)) {
        const url = entry.path.replaceAll("\\", "/");
        results.set(url, { url, mimeType });
      }
    }
    if (props.current) {
      const currentUrl = props.current.url.replaceAll("\\", "/");
      results.set(currentUrl, { ...props.current, url: currentUrl });
    }
    const sorted = [...results.values()].sort((left, right) => right.url.localeCompare(left.url, "zh-CN", { numeric: true }));
    items.value = sorted;
  } catch {
    if (seq === loadSeq) items.value = [];
  }
}

async function loadThumbnails() {
  clearFallbackUrls();
  fallbackTried.clear();
  const next: Record<string, string> = {};
  const ws = files.getWorkspaceFiles();
  for (const item of items.value) {
    if (ws.thumbnailUrl) {
      next[item.url] = ws.thumbnailUrl(item.url, thumbnailSizes[0]!);
    } else if (ws.acquireUrl) {
      const acquired = ws.acquireUrl(item.url, item.mimeType);
      releases.push(() => acquired.release());
      void acquired.url.then(url => { thumbUrls.value = { ...thumbUrls.value, [item.url]: url }; }).catch(() => {});
    }
  }
  thumbUrls.value = next;
}

function fallbackToOriginal(item: NodeMediaValue) {
  if (fallbackTried.has(item.url)) return;
  fallbackTried.add(item.url);
  if (props.mediaType !== "image") return;
  try {
    const ws = files.getWorkspaceFiles();
    if (!ws.acquireUrl) return;
    const acquired = ws.acquireUrl(item.url, item.mimeType);
    releases.push(() => acquired.release());
    void acquired.url.then(url => {
      if (url && thumbUrls.value[item.url] !== url) thumbUrls.value = { ...thumbUrls.value, [item.url]: url };
    }).catch(() => {});
  } catch { /* ignore */ }
}

onMounted(() => { void refreshItems(); });
onScopeDispose(() => { clearFallbackUrls(); });

watch([normalizedCurrent, () => props.refreshKey], () => { void refreshItems(); });
watch(() => props.disabled, disabled => { if (disabled) visible.value = false; });
watch(visible, open => {
  if (open) {
    void refreshItems().then(() => loadThumbnails());
  }
});

function selectItem(item: NodeMediaValue) {
  if (props.disabled) return;
  emit("select", { ...item });
}

function openFullscreen() {
  visible.value = false;
  emit("fullscreen");
}
</script>

<style scoped lang="scss">
.historyBadgeHost {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 6;
}

.historyBadgeTrigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 10px;
  background: rgba(20, 22, 26, 0.78);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  backdrop-filter: blur(8px);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;

  &:hover:not(:disabled) {
    background: rgba(20, 22, 26, 0.92);
    border-color: rgba(255, 255, 255, 0.28);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .badgeChevron {
    transition: transform 0.15s ease;

    &.open {
      transform: rotate(180deg);
    }
  }
}

.historyPopoverBody {
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: left;

  .historyHeader {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;

    .headerLeft {
      display: flex;
      align-items: baseline;
      gap: 8px;

      .headerTitle {
        color: var(--el-text-color-primary);
        font-size: 14px;
        font-weight: 600;
      }

      .headerCount {
        color: var(--el-text-color-secondary);
        font-size: 13px;
      }
    }

    .headerActions {
      display: flex;
      align-items: center;
      gap: 8px;

      .headerActionButton {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--el-text-color-regular);
        font-size: 13px;
        cursor: pointer;

        &:hover {
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }
      }

      .headerDivider {
        width: 1px;
        height: 14px;
        background: var(--el-border-color);
      }

      .headerIconButton {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--el-text-color-regular);
        cursor: pointer;

        &:hover {
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }
      }
    }
  }

  .historyGrid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    max-height: 300px;
    overflow-y: auto;
    padding: 2px;

    .historyCard {
      position: relative;
      aspect-ratio: 1 / 1;
      padding: 0;
      overflow: hidden;
      border: 2px solid transparent;
      border-radius: 10px;
      background: var(--el-fill-color-light);
      cursor: pointer;
      transition: border-color 0.15s ease, transform 0.15s ease;

      &:hover:not(:disabled) {
        border-color: var(--el-border-color-darker);
      }

      &.current {
        border-color: var(--el-text-color-primary);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }

      .cardThumb {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .cardFallback {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        color: var(--el-text-color-secondary);
      }

      .currentBadge {
        position: absolute;
        top: 6px;
        left: 6px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 7px;
        border-radius: 6px;
        background: rgba(20, 22, 26, 0.72);
        color: #ffffff;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.2;
        backdrop-filter: blur(4px);
      }
    }
  }
}
</style>
