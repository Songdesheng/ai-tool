<template>
  <el-image-viewer
    v-if="visible && urlList.length"
    :urlList="urlList"
    :initialIndex="initialIndex"
    :zIndex="viewerZIndex"
    teleported
    @switch="handleSwitch"
    @close="emit('close')">
    <template #toolbar>
      <div
        v-if="items.length >= 2"
        class="mediaViewerBottomBar"
        @pointerdown.stop
        @mousedown.stop
        @click.stop>
        <span class="viewerCounter">
          <strong class="viewerCounterCurrent">{{ activeIndex + 1 }}</strong>
          <span class="viewerCounterSep">/</span>
          <span class="viewerCounterTotal">{{ items.length }}</span>
        </span>
        <span class="viewerDivider" aria-hidden="true" />
        <span v-if="isActiveCurrent" class="viewerCurrentTag">
          <icon-check :size="14" stroke="2.2" aria-hidden="true" />
          <span>当前主图</span>
        </span>
        <button
          v-else
          type="button"
          class="viewerSelectButton"
          :disabled="disabled || !activeItem"
          @click="selectActiveAsMain">
          <icon-star :size="14" stroke="2" aria-hidden="true" />
          <span>设为主图</span>
        </button>
      </div>
      <span v-else class="mediaViewerEmptyActions" aria-hidden="true" />
    </template>
  </el-image-viewer>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import { useNode } from "@vue-flow/core";
import { ElImageViewer } from "element-plus";
import { IconCheck, IconStar } from "@tabler/icons-vue";
import { useNodeFiles } from "@toonflow/nodes-scaffold/workspaceFiles";
import type { NodeMediaValue } from "@toonflow/nodes-scaffold/values";
import { getMediaMimeType, isThumbnailName } from "../mediaTypes";

const viewerZIndex = 3200;

const props = defineProps<{
  visible: boolean;
  current?: NodeMediaValue;
  fallbackSrc?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [value: NodeMediaValue];
}>();

const { id } = useNode();
const files = useNodeFiles();

const items = ref<NodeMediaValue[]>([]);
const urlList = ref<string[]>([]);
const initialIndex = ref(0);
const activeIndex = ref(0);
const releases: Array<() => void> = [];
let loadSeq = 0;

const normalizedCurrent = computed(() => props.current?.url.replaceAll("\\", "/") ?? "");
const activeItem = computed(() => items.value[activeIndex.value]);
const isActiveCurrent = computed(() => !!normalizedCurrent.value && activeItem.value?.url === normalizedCurrent.value);

function clearAcquiredUrls() {
  while (releases.length) releases.pop()?.();
}

async function loadGallery() {
  const seq = ++loadSeq;
  clearAcquiredUrls();

  const currentUrl = normalizedCurrent.value;
  let list: NodeMediaValue[] = [];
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
      if (entry.type === "file" && mimeType?.startsWith("image/") && !isThumbnailName(entry.name)) {
        const url = entry.path.replaceAll("\\", "/");
        results.set(url, { url, mimeType });
      }
    }
    if (props.current && currentUrl) {
      results.set(currentUrl, { ...props.current, url: currentUrl });
    }
    list = [...results.values()].sort((left, right) => right.url.localeCompare(left.url, "zh-CN", { numeric: true }));
  } catch {
    if (props.current && currentUrl) list = [{ ...props.current, url: currentUrl }];
  }

  if (seq !== loadSeq) return;

  if (!list.length) {
    items.value = [];
    urlList.value = props.fallbackSrc ? [props.fallbackSrc] : [];
    initialIndex.value = 0;
    activeIndex.value = 0;
    return;
  }

  const ws = (() => {
    try {
      return files.getWorkspaceFiles();
    } catch {
      return undefined;
    }
  })();

  const resolvedUrls = await Promise.all(
    list.map(async item => {
      if (item.url === currentUrl && props.fallbackSrc) return props.fallbackSrc;
      if (ws?.acquireUrl) {
        try {
          const acquired = ws.acquireUrl(item.url, item.mimeType);
          releases.push(() => acquired.release());
          return await acquired.url;
        } catch {
          return "";
        }
      }
      return "";
    }),
  );

  if (seq !== loadSeq) {
    clearAcquiredUrls();
    return;
  }

  const validItems: NodeMediaValue[] = [];
  const validUrls: string[] = [];
  for (let index = 0; index < list.length; index++) {
    const resolved = resolvedUrls[index];
    if (resolved) {
      validItems.push(list[index]!);
      validUrls.push(resolved);
    }
  }

  if (!validUrls.length && props.fallbackSrc) {
    items.value = props.current && currentUrl ? [{ ...props.current, url: currentUrl }] : [];
    urlList.value = [props.fallbackSrc];
    initialIndex.value = 0;
    activeIndex.value = 0;
    return;
  }

  const foundIndex = currentUrl ? validItems.findIndex(item => item.url === currentUrl) : 0;
  const start = foundIndex >= 0 ? foundIndex : 0;
  items.value = validItems;
  urlList.value = validUrls;
  initialIndex.value = start;
  activeIndex.value = start;
}

watch(
  () => props.visible,
  open => {
    if (open) {
      void loadGallery();
    } else {
      loadSeq++;
      clearAcquiredUrls();
      items.value = [];
      urlList.value = [];
      initialIndex.value = 0;
      activeIndex.value = 0;
    }
  },
  { immediate: true },
);

onScopeDispose(() => {
  loadSeq++;
  clearAcquiredUrls();
});

function handleSwitch(index: number) {
  activeIndex.value = index;
}

function selectActiveAsMain() {
  if (props.disabled || !activeItem.value || isActiveCurrent.value) return;
  emit("select", { ...activeItem.value });
}
</script>

<style lang="scss">
.el-image-viewer__actions:has(.mediaViewerBottomBar) {
  bottom: 28px;
  width: auto;
  height: auto;
  padding: 0;
  border-radius: 999px;
  background: transparent;

  .el-image-viewer__actions__inner {
    width: auto;
    height: auto;
    font-size: 13px;
    line-height: 1;
  }
}

.el-image-viewer__actions:has(.mediaViewerEmptyActions) {
  display: none;
}

.mediaViewerBottomBar {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px 6px 14px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(18, 18, 22, 0.88);
  backdrop-filter: blur(16px);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  color: #f4f4f5;
  font-size: 13px;
  line-height: 1;
  user-select: none;

  .viewerCounter {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
    flex-shrink: 0;
    font-size: 13px;
    font-variant-numeric: tabular-nums;

    .viewerCounterCurrent {
      font-weight: 600;
      color: #ffffff;
    }

    .viewerCounterSep,
    .viewerCounterTotal {
      color: rgba(255, 255, 255, 0.52);
      font-weight: 400;
    }
  }

  .viewerDivider {
    width: 1px;
    height: 14px;
    flex-shrink: 0;
    background: rgba(255, 255, 255, 0.14);
  }

  .viewerCurrentTag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    height: 28px;
    padding: 0 12px;
    border: 1px solid rgba(74, 222, 128, 0.28);
    border-radius: 999px;
    background: rgba(34, 197, 94, 0.16);
    color: #86efac;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
  }

  .viewerSelectButton {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: #3b82f6;
    color: #ffffff;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    box-shadow: 0 2px 10px rgba(59, 130, 246, 0.35);
    transition: background-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;

    &:hover:not(:disabled) {
      background: #2563eb;
      box-shadow: 0 4px 14px rgba(59, 130, 246, 0.45);
    }

    &:active:not(:disabled) {
      transform: scale(0.97);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}
</style>
