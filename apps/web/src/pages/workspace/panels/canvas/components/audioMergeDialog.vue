<template>
  <el-dialog
    v-model="visible"
    class="audioMergeDialog"
    title="音频合成"
    width="min(1040px, 92vw)"
    alignCenter
    appendToBody
    destroyOnClose
    :closeOnClickModal="false"
    @closed="resetState">
    <div class="mergeBody">
      <aside class="sourceColumn">
        <div class="sectionHeader">
          <strong>画布中的音频（{{ canvasAudios.length }}）</strong>
          <div class="headerActions">
            <button
              v-if="canvasAudios.length"
              type="button"
              class="actionChip"
              :disabled="merging"
              @click="appendAllCanvasAudios">
              <icon-playlist-add :size="14" aria-hidden="true" />
              <span>全部加入</span>
            </button>
            <button
              type="button"
              class="actionChip primary"
              :disabled="merging"
              @click="localInputRef?.click()">
              <icon-upload :size="14" aria-hidden="true" />
              <span>本地上传</span>
            </button>
          </div>
        </div>
        <input
          ref="localInputRef"
          type="file"
          accept="audio/*"
          multiple
          hidden
          @change="handleLocalUpload" />

        <div v-if="!canvasAudios.length" class="emptySourceHint">
          当前画布暂无音频节点，可点击上方「本地上传」添加音频文件
        </div>
        <div v-else class="sourceList">
          <div
            v-for="item in canvasAudios"
            :key="item.id"
            class="sourceRow"
            :class="{ used: countBySource.has(item.id) }">
            <button
              type="button"
              class="playButton"
              :class="{ playing: playingKey === item.id }"
              :title="playingKey === item.id ? '暂停试听' : '试听音频'"
              :aria-label="playingKey === item.id ? '暂停试听' : '试听音频'"
              @click.stop="togglePreview(item.id, item.previewUrl)">
              <component :is="playingKey === item.id ? IconPlayerPause : IconPlayerPlay" :size="14" fill="currentColor" />
            </button>
            <div class="itemInfo" @click="appendItems([item])">
              <span class="itemName" :title="item.name">{{ item.name }}</span>
              <span class="itemMeta">{{ formatAudioDuration(resolveDuration(item)) }}</span>
            </div>
            <span v-if="countBySource.has(item.id)" class="countBadge" title="已加入拼接次数">
              ×{{ countBySource.get(item.id) }}
            </span>
            <button
              type="button"
              class="addButton"
              :disabled="merging"
              title="加入拼接序列"
              aria-label="加入拼接序列"
              @click="appendItems([item])">
              <icon-plus :size="14" />
            </button>
          </div>
        </div>
      </aside>

      <main class="queueColumn">
        <div class="settingsBar">
          <div class="settingGroup">
            <span class="settingLabel">片段间隔</span>
            <div class="segmentedControl" role="group" aria-label="片段间隔静音时长">
              <button
                v-for="option in audioGapOptions"
                :key="option.value"
                type="button"
                class="segButton"
                :class="{ active: gapSeconds === option.value }"
                :disabled="merging"
                @click="gapSeconds = option.value">
                {{ option.label }}
              </button>
            </div>
          </div>
          <div class="settingGroup nameGroup">
            <span class="settingLabel">节点名称</span>
            <el-input
              v-model="outputLabel"
              size="small"
              maxlength="40"
              clearable
              :disabled="merging"
              :placeholder="defaultOutputLabel"
              aria-label="合成音频节点名称" />
          </div>
        </div>

        <div class="queueHeader">
          <div class="queueStatus" aria-live="polite">
            <span class="countPill" :class="{ ready: queue.length >= 2 }">已选 {{ queue.length }} 段</span>
            <span class="statusHint">
              {{ queue.length >= 2 ? "拖动条目可调整拼接顺序，点击播放键可核对音色" : "请从左侧点击或上传至少 2 段音频进行拼接" }}
            </span>
          </div>
          <el-button
            v-if="queue.length"
            text
            size="small"
            :disabled="merging"
            @click="clearQueue">
            清空
          </el-button>
        </div>

        <div class="queueStage">
          <div v-if="!queue.length" class="emptyQueue">
            <icon-wave-sine :size="36" stroke="1.35" aria-hidden="true" />
            <p>点击左侧画布音频加入拼接队列</p>
            <small>适合将同一角色多段分离人声拼接为高质量无损 WAV 资产</small>
          </div>
          <div v-else class="queueList">
            <template v-for="(entry, index) in queue" :key="entry.uid">
              <div
                class="queueItem"
                :class="{ dragging: dragSourceIndex === index, dragOver: dragOverIndex === index }"
                :draggable="!merging"
                @dragstart="handleDragStart(index, $event)"
                @dragover.prevent="handleDragOver(index)"
                @dragleave="handleDragLeave(index)"
                @drop.prevent="handleDrop(index)"
                @dragend="handleDragEnd">
                <span class="dragHandle" title="拖动调整顺序" aria-hidden="true">
                  <icon-grip-vertical :size="14" />
                </span>
                <span class="orderBadge">{{ index + 1 }}</span>
                <button
                  type="button"
                  class="playButton"
                  :class="{ playing: playingKey === entry.uid }"
                  :title="playingKey === entry.uid ? '暂停试听' : '试听该段'"
                  :aria-label="playingKey === entry.uid ? '暂停试听' : '试听该段'"
                  @click.stop="togglePreview(entry.uid, entry.item.previewUrl)">
                  <component :is="playingKey === entry.uid ? IconPlayerPause : IconPlayerPlay" :size="14" fill="currentColor" />
                </button>
                <div class="queueInfo">
                  <span class="queueName" :title="entry.item.name">{{ entry.item.name }}</span>
                  <span class="queueMeta">
                    {{ entry.item.source === "local" ? "本地音频" : "画布节点" }} · {{ formatAudioDuration(resolveDuration(entry.item)) }}
                  </span>
                </div>
                <div class="queueItemActions">
                  <button
                    type="button"
                    class="miniIconButton"
                    :disabled="merging || index === 0"
                    title="上移"
                    aria-label="上移"
                    @click="moveItem(index, -1)">
                    <icon-arrow-up :size="13" />
                  </button>
                  <button
                    type="button"
                    class="miniIconButton"
                    :disabled="merging || index === queue.length - 1"
                    title="下移"
                    aria-label="下移"
                    @click="moveItem(index, 1)">
                    <icon-arrow-down :size="13" />
                  </button>
                  <button
                    type="button"
                    class="miniIconButton danger"
                    :disabled="merging"
                    title="移除"
                    aria-label="移除"
                    @click="removeItem(index)">
                    <icon-x :size="13" />
                  </button>
                </div>
              </div>
              <div v-if="index < queue.length - 1 && gapSeconds > 0" class="gapDivider" aria-hidden="true">
                <span>+ {{ gapSeconds }} 秒静音间隔</span>
              </div>
            </template>
          </div>
        </div>
      </main>
    </div>

    <template #footer>
      <div class="dialogFooter">
        <div class="summaryText" aria-live="polite">
          <span>
            预计总时长：<strong>{{ estimatedTotalDuration > 0 ? formatAudioDuration(estimatedTotalDuration) : "--:--" }}</strong> · 无损 16-bit WAV
          </span>
        </div>
        <div class="footerButtons">
          <el-button :disabled="merging" @click="visible = false">取消</el-button>
          <el-button
            type="primary"
            :loading="merging"
            :disabled="!canMerge"
            @click="mergeAudios">
            {{ merging ? "正在无损合成…" : `合成并生成音频节点（${queue.length} 段）` }}
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElButton, ElDialog, ElInput, ElMessage } from "element-plus";
import {
  IconArrowDown,
  IconArrowUp,
  IconGripVertical,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlaylistAdd,
  IconPlus,
  IconUpload,
  IconWaveSine,
  IconX,
} from "@tabler/icons-vue";
import { getMediaMimeType } from "@toonflow/node-shared/mediaTypes";
import {
  audioGapOptions,
  formatAudioDuration,
  renderMergedAudioWav,
  type AudioMergeSourceItem,
} from "../audioMerge";

type QueueEntry = {
  uid: string;
  item: AudioMergeSourceItem;
};

const props = defineProps<{
  canvasAudios: AudioMergeSourceItem[];
  createNode: (payload: { blob: Blob; label: string; duration: number }) => Promise<void>;
}>();

const visible = defineModel<boolean>({ required: true });

const gapSeconds = ref(0.5);
const outputLabel = ref("");
const queue = ref<QueueEntry[]>([]);
const merging = ref(false);
const localInputRef = ref<HTMLInputElement>();
const durationCache = ref<Record<string, number>>({});
const playingKey = ref<string | null>(null);
const dragSourceIndex = ref<number | null>(null);
const dragOverIndex = ref<number | null>(null);
const localObjectUrls = new Set<string>();
let mergeController: AbortController | undefined;
let previewAudio: HTMLAudioElement | undefined;

const canMerge = computed(() => queue.value.length >= 2 && !merging.value);
const defaultOutputLabel = computed(() => queue.value.length ? `音频合成 · ${queue.value.length} 段` : "音频合成");

const countBySource = computed(() => {
  const map = new Map<string, number>();
  for (const entry of queue.value) {
    map.set(entry.item.id, (map.get(entry.item.id) ?? 0) + 1);
  }
  return map;
});

const estimatedTotalDuration = computed(() => {
  if (!queue.value.length) return 0;
  let total = 0;
  let known = 0;
  for (const entry of queue.value) {
    const dur = resolveDuration(entry.item);
    if (dur !== undefined && dur > 0) {
      total += dur;
      known++;
    }
  }
  if (!known) return 0;
  return total + gapSeconds.value * Math.max(0, queue.value.length - 1);
});

function resolveDuration(item: AudioMergeSourceItem): number | undefined {
  if (item.duration !== undefined && Number.isFinite(item.duration) && item.duration > 0) return item.duration;
  return durationCache.value[item.id];
}

function probeDurations(items: AudioMergeSourceItem[]) {
  for (const item of items) {
    if (resolveDuration(item) !== undefined || !item.previewUrl) continue;
    const probe = new Audio();
    probe.preload = "metadata";
    const cleanup = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.removeAttribute("src");
      probe.load();
    };
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        durationCache.value = { ...durationCache.value, [item.id]: probe.duration };
      }
      cleanup();
    };
    probe.onerror = cleanup;
    probe.src = item.previewUrl;
  }
}

watch(visible, opened => {
  if (opened) {
    probeDurations(props.canvasAudios);
    if (!queue.value.length) {
      const preselected = props.canvasAudios.filter(item => item.selected);
      if (preselected.length) appendItems(preselected);
    }
  } else {
    stopPreview();
    mergeController?.abort();
  }
});

watch(() => props.canvasAudios, list => {
  if (visible.value && list.length) probeDurations(list);
});

function stopPreview() {
  if (previewAudio) {
    previewAudio.pause();
    previewAudio.onended = null;
    previewAudio.onerror = null;
    previewAudio.removeAttribute("src");
    previewAudio.load();
    previewAudio = undefined;
  }
  playingKey.value = null;
}

function togglePreview(key: string, url: string) {
  if (!url) return;
  if (playingKey.value === key) {
    stopPreview();
    return;
  }
  stopPreview();
  const audio = new Audio(url);
  previewAudio = audio;
  playingKey.value = key;
  audio.onended = () => {
    if (previewAudio === audio) stopPreview();
  };
  audio.onerror = () => {
    if (previewAudio === audio) {
      stopPreview();
      ElMessage.warning("该音频暂无法试听");
    }
  };
  void audio.play().catch(() => {
    if (previewAudio === audio) stopPreview();
  });
}

function appendItems(items: AudioMergeSourceItem[]) {
  if (!items.length || merging.value) return;
  const added = items.map(item => ({ uid: crypto.randomUUID(), item }));
  queue.value = [...queue.value, ...added];
  probeDurations(items);
}

function appendAllCanvasAudios() {
  if (!props.canvasAudios.length || merging.value) return;
  appendItems(props.canvasAudios);
}

async function handleLocalUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []).filter(file => file.type.startsWith("audio/") || /\.(mp3|wav|m4a|flac|ogg|aac|webm)$/i.test(file.name));
  input.value = "";
  if (!files.length) return;
  const items: AudioMergeSourceItem[] = files.map(file => {
    const objectUrl = URL.createObjectURL(file);
    localObjectUrls.add(objectUrl);
    return {
      id: `local:${crypto.randomUUID()}`,
      source: "local",
      name: file.name,
      previewUrl: objectUrl,
      file,
      mimeType: getMediaMimeType(file) || file.type || "audio/wav",
    };
  });
  appendItems(items);
}

function moveItem(index: number, delta: -1 | 1) {
  const target = index + delta;
  if (merging.value || target < 0 || target >= queue.value.length) return;
  const next = [...queue.value];
  const [moved] = next.splice(index, 1);
  if (!moved) return;
  next.splice(target, 0, moved);
  queue.value = next;
}

function removeItem(index: number) {
  if (merging.value) return;
  const target = queue.value[index];
  if (target && playingKey.value === target.uid) stopPreview();
  queue.value = queue.value.filter((_, idx) => idx !== index);
}

function clearQueue() {
  if (merging.value) return;
  stopPreview();
  queue.value = [];
}

function handleDragStart(index: number, event: DragEvent) {
  if (merging.value) return;
  dragSourceIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }
}

function handleDragOver(index: number) {
  if (dragSourceIndex.value === null || dragSourceIndex.value === index) return;
  dragOverIndex.value = index;
}

function handleDragLeave(index: number) {
  if (dragOverIndex.value === index) dragOverIndex.value = null;
}

function handleDrop(targetIndex: number) {
  const sourceIndex = dragSourceIndex.value;
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
  if (sourceIndex === null || sourceIndex === targetIndex || merging.value) return;
  const next = [...queue.value];
  const [moved] = next.splice(sourceIndex, 1);
  if (!moved) return;
  next.splice(targetIndex, 0, moved);
  queue.value = next;
}

function handleDragEnd() {
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
}

async function mergeAudios() {
  if (!canMerge.value) return;
  stopPreview();
  merging.value = true;
  const controller = mergeController = new AbortController();
  try {
    const { blob, duration } = await renderMergedAudioWav({
      items: queue.value.map(entry => entry.item),
      gapSeconds: gapSeconds.value,
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    const label = outputLabel.value.trim() || defaultOutputLabel.value;
    await props.createNode({ blob, label, duration });
    visible.value = false;
  } catch (error) {
    if (!controller.signal.aborted) {
      ElMessage.error(error instanceof Error ? error.message : "音频合成失败");
    }
  } finally {
    if (mergeController === controller) mergeController = undefined;
    merging.value = false;
  }
}

function revokeLocalUrls() {
  for (const url of localObjectUrls) URL.revokeObjectURL(url);
  localObjectUrls.clear();
}

function resetState() {
  stopPreview();
  mergeController?.abort();
  revokeLocalUrls();
  queue.value = [];
  outputLabel.value = "";
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
}

onBeforeUnmount(() => {
  stopPreview();
  mergeController?.abort();
  revokeLocalUrls();
});
</script>

<style lang="scss" scoped>
:global(.audioMergeDialog) {
  display: flex;
  flex-direction: column;
  max-height: 86vh;
}

:global(.audioMergeDialog .el-dialog__body) {
  flex: 1;
  min-height: 0;
  padding-top: 12px;
  padding-bottom: 12px;
  overflow: hidden;
}

.mergeBody {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 18px;
  height: min(62vh, 560px);
  min-height: 400px;

  .sourceColumn {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    padding-right: 4px;

    .sectionHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      strong {
        font-size: 13px;
        font-weight: 600;
        color: var(--el-text-color-primary);
      }

      .headerActions {
        display: flex;
        align-items: center;
        gap: 6px;

        .actionChip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 26px;
          padding: 0 9px;
          border: 1px solid var(--el-border-color);
          border-radius: 7px;
          background: var(--el-fill-color-blank);
          color: var(--el-text-color-regular);
          font-size: 12px;
          cursor: pointer;
          transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;

          &:hover:not(:disabled) {
            border-color: var(--el-color-primary);
            color: var(--el-color-primary);
          }

          &.primary {
            border-color: var(--el-color-primary-light-5);
            background: var(--el-color-primary-light-9);
            color: var(--el-color-primary);
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }
    }

    .emptySourceHint {
      padding: 24px 14px;
      border: 1px dashed var(--el-border-color);
      border-radius: 10px;
      text-align: center;
      font-size: 12px;
      line-height: 1.5;
      color: var(--el-text-color-secondary);
    }

    .sourceList {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-right: 2px;

      .sourceRow {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 8px;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 9px;
        background: var(--el-fill-color-lighter);
        transition: border-color 0.15s ease, background-color 0.15s ease;

        &:hover {
          border-color: var(--el-color-primary-light-5);
        }

        &.used {
          border-color: var(--el-color-primary-light-5);
          background: var(--el-color-primary-light-9);
        }

        .itemInfo {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
          cursor: pointer;

          .itemName {
            font-size: 12px;
            font-weight: 500;
            color: var(--el-text-color-primary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .itemMeta {
            font-size: 11px;
            color: var(--el-text-color-secondary);
            font-variant-numeric: tabular-nums;
          }
        }

        .countBadge {
          padding: 1px 6px;
          border-radius: 999px;
          background: var(--el-color-primary);
          color: #ffffff;
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }

        .addButton {
          display: grid;
          place-items: center;
          width: 26px;
          height: 26px;
          padding: 0;
          border: 1px solid var(--el-border-color);
          border-radius: 7px;
          background: var(--el-bg-color);
          color: var(--el-text-color-regular);
          cursor: pointer;
          flex-shrink: 0;
          transition: border-color 0.15s ease, color 0.15s ease;

          &:hover:not(:disabled) {
            border-color: var(--el-color-primary);
            color: var(--el-color-primary);
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }
    }
  }

  .queueColumn {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    min-height: 0;

    .settingsBar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 10px 12px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 10px;
      background: var(--el-fill-color-lighter);

      .settingGroup {
        display: flex;
        align-items: center;
        gap: 8px;

        .settingLabel {
          font-size: 12px;
          color: var(--el-text-color-secondary);
          white-space: nowrap;
        }

        &.nameGroup {
          flex: 1;
          min-width: 190px;
        }
      }

      .segmentedControl {
        display: inline-flex;
        padding: 2px;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 8px;
        background: var(--el-bg-color);

        .segButton {
          height: 24px;
          padding: 0 9px;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: var(--el-text-color-secondary);
          font-size: 12px;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;

          &.active {
            background: var(--el-color-primary-light-9);
            color: var(--el-color-primary);
            font-weight: 600;
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }
    }

    .queueHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      .queueStatus {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;

        .countPill {
          padding: 2px 9px;
          border-radius: 999px;
          background: var(--el-fill-color);
          color: var(--el-text-color-regular);
          font-size: 12px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;

          &.ready {
            background: rgba(16, 185, 129, 0.14);
            color: #10b981;
          }
        }

        .statusHint {
          font-size: 12px;
          color: var(--el-text-color-secondary);
        }
      }
    }

    .queueStage {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 12px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 12px;
      background: var(--el-fill-color-darker);
      overflow-y: auto;

      .emptyQueue {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        color: var(--el-text-color-secondary);
        text-align: center;

        p {
          margin: 4px 0 0;
          font-size: 13px;
          color: var(--el-text-color-regular);
        }

        small {
          font-size: 12px;
          color: var(--el-text-color-placeholder);
        }
      }

      .queueList {
        display: flex;
        flex-direction: column;
        gap: 6px;

        .queueItem {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border: 1px solid var(--el-border-color-lighter);
          border-radius: 9px;
          background: var(--el-bg-color-overlay);
          cursor: grab;
          transition: border-color 0.15s ease, opacity 0.15s ease;

          &:active {
            cursor: grabbing;
          }

          &.dragging {
            opacity: 0.45;
          }

          &.dragOver {
            border-color: var(--el-color-primary);
            box-shadow: 0 0 0 1px var(--el-color-primary);
          }

          .dragHandle {
            display: grid;
            place-items: center;
            color: var(--el-text-color-placeholder);
            flex-shrink: 0;
          }

          .orderBadge {
            min-width: 20px;
            height: 20px;
            padding: 0 5px;
            border-radius: 5px;
            background: var(--el-fill-color);
            color: var(--el-text-color-regular);
            font-size: 11px;
            font-weight: 700;
            line-height: 20px;
            text-align: center;
            font-variant-numeric: tabular-nums;
            flex-shrink: 0;
          }

          .queueInfo {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;

            .queueName {
              font-size: 12px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .queueMeta {
              font-size: 11px;
              color: var(--el-text-color-secondary);
              font-variant-numeric: tabular-nums;
            }
          }

          .queueItemActions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;

            .miniIconButton {
              display: grid;
              place-items: center;
              width: 24px;
              height: 24px;
              padding: 0;
              border: 0;
              border-radius: 6px;
              background: transparent;
              color: var(--el-text-color-secondary);
              cursor: pointer;
              transition: background-color 0.15s ease, color 0.15s ease;

              &:hover:not(:disabled) {
                background: var(--el-fill-color);
                color: var(--el-text-color-primary);
              }

              &.danger:hover:not(:disabled) {
                background: color-mix(in srgb, var(--el-color-danger) 14%, transparent);
                color: var(--el-color-danger);
              }

              &:disabled {
                opacity: 0.35;
                cursor: not-allowed;
              }
            }
          }
        }

        .gapDivider {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          color: var(--el-text-color-placeholder);

          span {
            padding: 1px 8px;
            border-radius: 999px;
            background: var(--el-fill-color-lighter);
          }
        }
      }
    }
  }

  .playButton {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--el-border-color);
    border-radius: 50%;
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    cursor: pointer;
    flex-shrink: 0;
    transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

    &:hover {
      border-color: var(--el-color-primary);
      color: var(--el-color-primary);
    }

    &.playing {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary);
      color: #ffffff;
    }
  }
}

.dialogFooter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;

  .summaryText {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;

    strong {
      color: var(--el-text-color-primary);
    }
  }

  .footerButtons {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

@media (max-width: 820px) {
  .mergeBody {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
    max-height: 68vh;
    overflow-y: auto;
  }
}
</style>
