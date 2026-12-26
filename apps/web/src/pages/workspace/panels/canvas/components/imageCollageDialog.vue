<template>
  <el-dialog
    v-model="visible"
    class="imageCollageDialog"
    title="图片合成"
    width="min(1180px, 92vw)"
    alignCenter
    appendToBody
    destroyOnClose
    :closeOnClickModal="false"
    @closed="resetState">
    <div class="collageBody">
      <aside class="controlColumn">
        <section class="controlBlock">
          <div class="blockHeader">
            <strong>宫格布局</strong>
            <span class="blockHint">共 {{ totalSlots }} 格</span>
          </div>
          <div class="layoutPresets" role="group" aria-label="常用宫格布局">
            <button
              v-for="preset in collageLayoutPresets"
              :key="preset.id"
              type="button"
              class="presetCard"
              :class="{ active: rows === preset.rows && cols === preset.cols }"
              :aria-pressed="rows === preset.rows && cols === preset.cols"
              :disabled="composing"
              @click="applyPreset(preset)">
              <span
                class="miniGrid"
                :style="{ gridTemplateColumns: `repeat(${preset.cols}, 1fr)`, gridTemplateRows: `repeat(${preset.rows}, 1fr)` }"
                aria-hidden="true">
                <i v-for="cell in preset.rows * preset.cols" :key="cell" />
              </span>
              <span class="presetName">{{ preset.label }}</span>
              <small class="presetSub">{{ preset.hint }}</small>
            </button>
          </div>
          <div class="customGridRow">
            <label class="gridInput">
              <span>行数</span>
              <el-input-number
                v-model="rows"
                size="small"
                :min="1"
                :max="5"
                :precision="0"
                :disabled="composing"
                controlsPosition="right"
                aria-label="合成行数" />
            </label>
            <span class="multiplyMark" aria-hidden="true">×</span>
            <label class="gridInput">
              <span>列数</span>
              <el-input-number
                v-model="cols"
                size="small"
                :min="1"
                :max="5"
                :precision="0"
                :disabled="composing"
                controlsPosition="right"
                aria-label="合成列数" />
            </label>
          </div>
        </section>

        <section class="controlBlock">
          <div class="blockHeader">
            <strong>输出比例</strong>
            <span class="blockHint">{{ ratioLabel }}</span>
          </div>
          <div class="chipGroup" role="group" aria-label="输出图片比例">
            <button
              v-for="item in collageRatioOptions"
              :key="item.value"
              type="button"
              class="chipButton"
              :class="{ active: ratioKey === item.value }"
              :aria-pressed="ratioKey === item.value"
              :disabled="composing"
              @click="ratioKey = item.value">
              {{ item.label }}
            </button>
          </div>
        </section>

        <section class="controlBlock">
          <div class="blockHeader">
            <strong>画面适配与间距</strong>
          </div>
          <div class="inlineControls">
            <div class="segmentedControl" role="group" aria-label="图片填充模式">
              <button
                type="button"
                class="segButton"
                :class="{ active: fitMode === 'cover' }"
                :disabled="composing"
                @click="fitMode = 'cover'">
                铺满裁切
              </button>
              <button
                type="button"
                class="segButton"
                :class="{ active: fitMode === 'contain' }"
                :disabled="composing"
                @click="fitMode = 'contain'">
                完整留边
              </button>
            </div>
            <div class="segmentedControl" role="group" aria-label="格子间距">
              <button
                v-for="value in collageGapOptions"
                :key="value"
                type="button"
                class="segButton"
                :class="{ active: gap === value }"
                :disabled="composing"
                @click="gap = value">
                {{ value === 0 ? "无缝" : `${value}px` }}
              </button>
            </div>
          </div>
          <div v-if="gap > 0 || fitMode === 'contain'" class="backgroundRow">
            <span class="rowLabel">底色</span>
            <div class="segmentedControl" role="group" aria-label="背景颜色">
              <button
                v-for="bg in backgroundOptions"
                :key="bg.value"
                type="button"
                class="segButton"
                :class="{ active: background === bg.value }"
                :disabled="composing"
                @click="background = bg.value">
                {{ bg.label }}
              </button>
            </div>
          </div>
          <div class="backgroundRow">
            <span class="rowLabel">序号标注</span>
            <div class="segmentedControl" role="group" aria-label="左上角序号标注">
              <button
                type="button"
                class="segButton"
                :class="{ active: showIndexBadge }"
                :disabled="composing"
                @click="showIndexBadge = true">
                显示
              </button>
              <button
                type="button"
                class="segButton"
                :class="{ active: !showIndexBadge }"
                :disabled="composing"
                @click="showIndexBadge = false">
                不显示
              </button>
            </div>
            <button
              v-if="showIndexBadge && hasCustomLabels"
              type="button"
              class="inlineResetButton"
              :disabled="composing"
              @click="resetSlotLabels">
              重置 0 起
            </button>
            <span v-else-if="showIndexBadge" class="badgeEditHint">点击左上角可修改</span>
          </div>
          <div class="inlineSettingRow">
            <span class="rowLabel">输出格式</span>
            <div class="segmentedControl" role="group" aria-label="输出图片格式">
              <button
                v-for="item in collageFormatOptions"
                :key="item.value"
                type="button"
                class="segButton"
                :class="{ active: format === item.value }"
                :aria-pressed="format === item.value"
                :title="item.hint"
                :disabled="composing"
                @click="selectFormat(item.value)">
                {{ item.label }}
              </button>
            </div>
          </div>
          <div class="compressionSection">
            <div class="compressionHeader">
              <span class="rowLabel">输出压缩</span>
              <span class="compressionMeta">{{ outputFormat.formatLabel }}</span>
            </div>
            <div v-if="format === 'png'" class="pngLosslessHint">
              PNG 为 100% 原始无损格式（支持透明背景）；如需压缩体积请切换为 JPG 或 WebP
            </div>
            <template v-else>
              <div class="chipGroup" role="group" aria-label="输出压缩程度">
                <button
                  v-for="item in availableCompressionOptions"
                  :key="item.value"
                  type="button"
                  class="chipButton"
                  :class="{ active: compression === item.value }"
                  :aria-pressed="compression === item.value"
                  :title="item.hint"
                  :disabled="composing"
                  @click="compression = item.value">
                  {{ item.label }}
                </button>
              </div>
              <div v-if="compression === 'targetSize'" class="targetSizeRow">
                <span class="rowLabel">目标上限</span>
                <div class="targetSizePresets" role="group" aria-label="常用目标体积上限">
                  <button
                    v-for="mb in collageTargetSizePresets"
                    :key="mb"
                    type="button"
                    class="miniChipButton"
                    :class="{ active: targetSizeMb === mb }"
                    :disabled="composing"
                    @click="targetSizeMb = mb">
                    {{ mb }}M
                  </button>
                </div>
                <el-input-number
                  v-model="targetSizeMb"
                  class="targetSizeInput"
                  size="small"
                  :min="1"
                  :max="100"
                  :precision="0"
                  :disabled="composing"
                  controlsPosition="right"
                  aria-label="自定义目标体积上限（MB）" />
                <span class="unitText">MB</span>
              </div>
            </template>
          </div>
        </section>

        <section class="controlBlock sourceSection">
          <div class="blockHeader">
            <strong>选择图片</strong>
            <div class="sourceActions">
              <button
                v-if="!publicWeb"
                type="button"
                class="sourceActionButton primary"
                :disabled="composing"
                @click="openQuickStudioPicker">
                <icon-sparkles :size="14" aria-hidden="true" />
                <span>图片创作</span>
              </button>
              <button
                type="button"
                class="sourceActionButton"
                :disabled="composing"
                @click="localInputRef?.click()">
                <icon-upload :size="14" aria-hidden="true" />
                <span>本地上传</span>
              </button>
            </div>
          </div>
          <input
            ref="localInputRef"
            type="file"
            accept="image/*"
            multiple
            hidden
            @change="handleLocalUpload" />

          <div class="canvasSourceTitle">
            <span>画布中的图片（{{ canvasImages.length }}）</span>
            <span v-if="activeSlotIndex !== null" class="targetSlotTip">将填入 {{ displaySlotLabel(activeSlotIndex) }} 号格</span>
          </div>

          <div v-if="!canvasImages.length" class="emptySourceHint">
            当前画布暂无图片节点，可点击上方「图片创作」或「本地上传」选取素材
          </div>
          <div v-else class="canvasSourceGrid">
            <button
              v-for="item in canvasImages"
              :key="item.id"
              type="button"
              class="sourceThumbCard"
              :class="{ selected: slotNumbersBySource.has(item.id) }"
              :title="`${item.name}${item.width && item.height ? ` (${item.width}×${item.height})` : ''}`"
              :disabled="composing"
              @click="appendSourceItems([item])">
              <div class="thumbFrame">
                <img :src="item.thumbUrl" :alt="item.name" loading="lazy" draggable="false" />
                <span v-if="slotNumbersBySource.has(item.id)" class="usedBadge">
                  {{ slotNumbersBySource.get(item.id)!.join(",") }}
                </span>
              </div>
              <span class="sourceName">{{ item.name }}</span>
            </button>
          </div>
        </section>
      </aside>

      <main class="previewColumn">
        <div class="previewTopBar">
          <div class="slotStatus" aria-live="polite">
            <span class="countPill" :class="{ ready: isFull }">已选 {{ filledCount }} / {{ totalSlots }} 张</span>
            <span class="statusHint">
              {{
                isFull
                  ? (showIndexBadge ? "拖动格子可换位，点击左上角编号可修改" : "拖动任意格子可交换位置")
                  : `还需选择 ${totalSlots - filledCount} 张图片，点击空格可定向填入`
              }}
            </span>
          </div>
          <div class="previewActions">
            <el-button
              v-if="canvasImages.length && !isFull"
              text
              size="small"
              :disabled="composing"
              @click="autoFillFromCanvas">
              顺序补齐画布图
            </el-button>
            <el-button
              v-if="filledCount > 0"
              text
              size="small"
              :disabled="composing"
              @click="clearAllSlots">
              清空
            </el-button>
          </div>
        </div>

        <div class="previewStage">
          <div class="stageInner">
            <div
              class="collageFrame"
              :class="backgroundClass"
              :style="previewFrameStyle">
            <div
              v-for="(slot, index) in slots"
              :key="index"
              class="collageCell"
              :class="{
                empty: !slot,
                activeTarget: activeSlotIndex === index,
                dragOver: dragOverIndex === index,
                dragging: dragSourceIndex === index,
              }"
              :draggable="!!slot && !composing && editingBadgeIndex !== index"
              @click="selectTargetSlot(index)"
              @dragstart="handleCellDragStart(index, $event)"
              @dragover.prevent="handleCellDragOver(index)"
              @dragleave="handleCellDragLeave(index)"
              @drop.prevent="handleCellDrop(index)"
              @dragend="handleCellDragEnd">
              <template v-if="slot">
                <img
                  :src="slot.thumbUrl"
                  :alt="slot.name"
                  class="cellImage"
                  :class="{ contain: fitMode === 'contain' }"
                  draggable="false" />
                <button
                  type="button"
                  class="cellRemoveButton"
                  title="移除该格图片"
                  aria-label="移除该格图片"
                  :disabled="composing"
                  @click.stop="removeSlot(index)">
                  <icon-x :size="12" />
                </button>
              </template>
              <template v-else>
                <div class="emptyCellBody">
                  <icon-plus :size="18" aria-hidden="true" />
                  <span>{{ displaySlotLabel(index) }} 号格</span>
                </div>
              </template>
              <label
                v-if="showIndexBadge"
                class="cellIndexBadge"
                :class="{ isEmpty: !(slotLabels[index] ?? '').trim(), isEditing: editingBadgeIndex === index }"
                title="点击修改该格左上角编号（清空则该格不显示）"
                @click.stop
                @mousedown.stop
                @dragstart.stop.prevent>
                <span class="badgeSizer" aria-hidden="true">{{ slotLabels[index] || "无" }}</span>
                <input
                  v-model="slotLabels[index]"
                  type="text"
                  class="badgeInput"
                  maxlength="12"
                  placeholder="无"
                  :disabled="composing"
                  :aria-label="`第 ${index} 格左上角编号`"
                  @focus="handleBadgeFocus(index, $event)"
                  @blur="handleBadgeBlur(index)"
                  @keydown.enter.stop.prevent="($event.target as HTMLInputElement).blur()"
                  @keydown.esc.stop.prevent="($event.target as HTMLInputElement).blur()" />
              </label>
            </div>
          </div>
          </div>
        </div>
      </main>
    </div>

    <template #footer>
      <div class="dialogFooter">
        <div class="qualitySummary" aria-live="polite">
          <span class="resolutionText">
            预计输出：<strong>{{ estimatedDimensions.width }} × {{ estimatedDimensions.height }} px</strong> · {{ outputFormat.formatLabel }}
          </span>
          <span v-if="filledCount > 0" class="sizeBadge">
            <template v-if="estimatingSize">正在估算大小…</template>
            <template v-else-if="estimatedTargetHint">
              {{ estimatedTargetHint }}
            </template>
            <template v-else-if="estimatedBytes !== null">
              预计{{ estimatedSizeExact ? "" : "约 " }}<strong>{{ formatFileSize(estimatedBytes) }}</strong>
            </template>
          </span>
          <span v-if="estimatedDimensions.capped" class="capHint">（已按 8K 安全上限等比保留最高画质）</span>
        </div>
        <div class="footerButtons">
          <el-button :disabled="composing" @click="visible = false">取消</el-button>
          <el-button
            type="primary"
            :loading="composing"
            :disabled="!canCompose"
            @click="composeCollage">
            {{ composing ? "正在高画质合成…" : `合成并生成图片节点（${filledCount}/${totalSlots}）` }}
          </el-button>
        </div>
      </div>
    </template>

    <el-dialog
      v-if="!publicWeb"
      v-model="quickPickerVisible"
      class="collageQuickPickerDialog"
      title="从图片创作选取"
      width="min(1080px, 88vw)"
      alignCenter
      appendToBody
      destroyOnClose>
      <quickStudioPicker
        :visible="quickPickerVisible"
        :mediaTypes="['image']"
        multiple
        confirmText="添加到合成"
        @confirm="handleQuickStudioConfirm"
        @cancel="quickPickerVisible = false" />
    </el-dialog>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElButton, ElDialog, ElInputNumber, ElMessage } from "element-plus";
import { IconPlus, IconSparkles, IconUpload, IconX } from "@tabler/icons-vue";
import { publicWeb } from "@/stores/multiTenant";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { getMediaMimeType } from "@toonflow/node-shared/mediaTypes";
import quickStudioPicker from "@/pages/home/pages/quickStudio/quickStudioPicker.vue";
import type { QuickHistoryItem } from "@/pages/home/pages/quickStudio/quickStudioStore";
import {
  collageFormatOptions,
  collageGapOptions,
  collageLayoutPresets,
  collageRatioOptions,
  collageTargetSizePresets,
  computeCollageDimensions,
  estimateCollageSize,
  formatFileSize,
  getCompressionOptionsForFormat,
  renderCollageImage,
  resolveCollageOutputFormat,
  type CollageBackground,
  type CollageCompressionLevel,
  type CollageFitMode,
  type CollageLayoutPreset,
  type CollageOutputFormat,
  type CollageSourceItem,
} from "../imageCollage";

const props = defineProps<{
  canvasImages: CollageSourceItem[];
  createNode: (payload: { blob: Blob; label: string; width: number; height: number; mimeType: string; ext: string; qualityLabel: string }) => Promise<void>;
}>();

const visible = defineModel<boolean>({ required: true });

const backgroundOptions: { value: CollageBackground; label: string }[] = [
  { value: "black", label: "黑色" },
  { value: "white", label: "白色" },
  { value: "transparent", label: "透明" },
];

const rows = ref(2);
const cols = ref(2);
const ratioKey = ref("16:9");
const fitMode = ref<CollageFitMode>("cover");
const gap = ref(0);
const background = ref<CollageBackground>("black");
const format = ref<CollageOutputFormat>("jpeg");
const compression = ref<CollageCompressionLevel>("ultra");
const targetSizeMb = ref(14);
const showIndexBadge = ref(true);
const slots = ref<Array<CollageSourceItem | null>>([null, null, null, null]);
const slotLabels = ref<string[]>(["0", "1", "2", "3"]);
const editingBadgeIndex = ref<number | null>(null);
const activeSlotIndex = ref<number | null>(0);
const dragSourceIndex = ref<number | null>(null);
const dragOverIndex = ref<number | null>(null);
const quickPickerVisible = ref(false);
const localInputRef = ref<HTMLInputElement>();
const composing = ref(false);
const sizeCache = ref<Record<string, { width: number; height: number }>>({});
const estimatedBytes = ref<number | null>(null);
const estimatedSizeExact = ref(false);
const estimatedTargetHint = ref("");
const estimatingSize = ref(false);
const localObjectUrls = new Set<string>();
let composeController: AbortController | undefined;
let probeController: AbortController | undefined;
let estimateController: AbortController | undefined;
let estimateTimer: ReturnType<typeof setTimeout> | undefined;

const totalSlots = computed(() => Math.max(1, rows.value) * Math.max(1, cols.value));
const filledCount = computed(() => slots.value.filter(Boolean).length);
const isFull = computed(() => filledCount.value === totalSlots.value && totalSlots.value >= 2);
const canCompose = computed(() => isFull.value && !composing.value);

const ratioLabel = computed(() => collageRatioOptions.find(item => item.value === ratioKey.value)?.label ?? ratioKey.value);
const availableCompressionOptions = computed(() => getCompressionOptionsForFormat(format.value));
const outputFormat = computed(() => resolveCollageOutputFormat(format.value, compression.value, targetSizeMb.value));

function selectFormat(next: CollageOutputFormat) {
  format.value = next;
  if (next === "jpeg" && compression.value === "lossless") {
    compression.value = "ultra";
  }
}

const resolvedSlotSizes = computed(() =>
  slots.value.map(item => {
    if (!item) return undefined;
    if (item.width && item.height) return { width: item.width, height: item.height };
    return sizeCache.value[item.id];
  }),
);

const estimatedDimensions = computed(() =>
  computeCollageDimensions({
    rows: rows.value,
    cols: cols.value,
    ratioKey: ratioKey.value,
    fitMode: fitMode.value,
    gap: gap.value,
    sizes: resolvedSlotSizes.value,
  }),
);

const backgroundClass = computed(() =>
  background.value === "white" ? "bgWhite" : background.value === "transparent" ? "bgTransparent" : "bgBlack",
);

const previewFrameStyle = computed(() => {
  const { totalRatio, width, gap: scaledGap } = estimatedDimensions.value;
  // 按画布缩放比例估算预览态间距，保证预览与导出观感一致。
  const previewGap = gap.value === 0 ? 0 : Math.max(2, Math.min(12, Math.round((scaledGap / Math.max(1, width)) * 560)));
  return {
    "--frameRatio": String(totalRatio),
    gridTemplateColumns: `repeat(${cols.value}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows.value}, minmax(0, 1fr))`,
    gap: `${previewGap}px`,
    padding: previewGap ? `${previewGap}px` : "0px",
  };
});

const hasCustomLabels = computed(() =>
  slotLabels.value.some((label, index) => label.trim() !== String(index)),
);

const slotNumbersBySource = computed(() => {
  const map = new Map<string, string[]>();
  slots.value.forEach((item, index) => {
    if (!item) return;
    const list = map.get(item.id) ?? [];
    list.push(displaySlotLabel(index));
    map.set(item.id, list);
  });
  return map;
});

function displaySlotLabel(index: number) {
  const custom = slotLabels.value[index]?.trim();
  return custom || String(index);
}

function resetSlotLabels() {
  slotLabels.value = Array.from({ length: totalSlots.value }, (_, index) => String(index));
}

function handleBadgeFocus(index: number, event: FocusEvent) {
  editingBadgeIndex.value = index;
  const input = event.target as HTMLInputElement | null;
  input?.select();
}

function handleBadgeBlur(index: number) {
  if (editingBadgeIndex.value === index) editingBadgeIndex.value = null;
  const current = slotLabels.value[index];
  if (current !== undefined) {
    const trimmed = current.trim();
    if (trimmed !== current) {
      const next = [...slotLabels.value];
      next[index] = trimmed;
      slotLabels.value = next;
    }
  }
}

function syncSlotCount() {
  const target = totalSlots.value;
  const next = slots.value.slice(0, target);
  while (next.length < target) next.push(null);
  slots.value = next;

  const nextLabels = slotLabels.value.slice(0, target);
  while (nextLabels.length < target) nextLabels.push(String(nextLabels.length));
  slotLabels.value = nextLabels;

  if (activeSlotIndex.value !== null && activeSlotIndex.value >= target) {
    activeSlotIndex.value = next.findIndex(item => !item);
    if (activeSlotIndex.value === -1) activeSlotIndex.value = null;
  }
}

watch([rows, cols], () => {
  if (!Number.isInteger(rows.value) || rows.value < 1) rows.value = 1;
  if (!Number.isInteger(cols.value) || cols.value < 1) cols.value = 1;
  syncSlotCount();
});

watch(visible, opened => {
  if (opened) {
    syncSlotCount();
    const firstEmpty = slots.value.findIndex(item => !item);
    activeSlotIndex.value = firstEmpty >= 0 ? firstEmpty : null;
    void probeSourceSizes(props.canvasImages);
  } else {
    composeController?.abort();
    probeController?.abort();
    cancelSizeEstimate();
  }
});

function cancelSizeEstimate() {
  clearTimeout(estimateTimer);
  estimateTimer = undefined;
  estimateController?.abort();
  estimateController = undefined;
  estimatingSize.value = false;
}

function scheduleSizeEstimate() {
  cancelSizeEstimate();
  if (!visible.value || filledCount.value === 0) {
    estimatedBytes.value = null;
    estimatedSizeExact.value = false;
    estimatedTargetHint.value = "";
    return;
  }
  estimatingSize.value = true;
  estimateTimer = setTimeout(() => {
    const controller = estimateController = new AbortController();
    void estimateCollageSize({
      slots: [...slots.value],
      rows: rows.value,
      cols: cols.value,
      dimensions: estimatedDimensions.value,
      fitMode: fitMode.value,
      background: background.value,
      showIndexBadge: showIndexBadge.value,
      indexLabels: [...slotLabels.value],
      format: format.value,
      compression: compression.value,
      targetSizeMb: targetSizeMb.value,
      signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return;
      estimatedBytes.value = result.bytes;
      estimatedSizeExact.value = result.exact;
      estimatedTargetHint.value = result.targetAutoHint ?? "";
    }).catch(() => {
      if (!controller.signal.aborted) {
        estimatedBytes.value = null;
        estimatedSizeExact.value = false;
        estimatedTargetHint.value = "";
      }
    }).finally(() => {
      if (estimateController === controller) {
        estimateController = undefined;
        estimatingSize.value = false;
      }
    });
  }, 180);
}

watch(
  [
    visible,
    slots,
    rows,
    cols,
    ratioKey,
    fitMode,
    gap,
    background,
    showIndexBadge,
    slotLabels,
    format,
    compression,
    targetSizeMb,
    estimatedDimensions,
  ],
  scheduleSizeEstimate,
  { deep: true },
);

watch(() => props.canvasImages, list => {
  if (visible.value && list.length) void probeSourceSizes(list);
});

async function probeSourceSizes(items: CollageSourceItem[]) {
  const pending = items.filter(item => !item.width && !item.height && !sizeCache.value[item.id] && item.directory && item.path);
  if (!pending.length) return;
  probeController?.abort();
  const controller = probeController = new AbortController();
  for (const item of pending) {
    if (controller.signal.aborted) return;
    try {
      const size = await useWorkspaceFiles(item.directory!).imageSize(item.path!);
      if (controller.signal.aborted) return;
      if (size.width > 0 && size.height > 0) {
        sizeCache.value = { ...sizeCache.value, [item.id]: { width: size.width, height: size.height } };
      }
    } catch {
      // 探测失败时不影响合成，最终渲染会解码原图拿到精确像素尺寸。
    }
  }
}

function applyPreset(preset: CollageLayoutPreset) {
  rows.value = preset.rows;
  cols.value = preset.cols;
}

function selectTargetSlot(index: number) {
  if (composing.value) return;
  activeSlotIndex.value = activeSlotIndex.value === index ? null : index;
}

function appendSourceItems(items: CollageSourceItem[]) {
  if (!items.length || composing.value) return;
  const next = [...slots.value];
  let cursor = activeSlotIndex.value;
  let placed = 0;

  for (const item of items) {
    let targetIndex = -1;
    if (cursor !== null && cursor >= 0 && cursor < next.length && (!next[cursor] || placed === 0)) {
      targetIndex = cursor;
      cursor = null;
    } else {
      targetIndex = next.findIndex(slot => !slot);
    }
    if (targetIndex === -1) break;
    next[targetIndex] = item;
    placed++;
  }

  slots.value = next;
  const nextEmpty = next.findIndex(slot => !slot);
  activeSlotIndex.value = nextEmpty >= 0 ? nextEmpty : null;
  void probeSourceSizes(items);

  if (placed === 0) {
    ElMessage.warning(`当前 ${totalSlots.value} 格已选满，可点击某个格子替换或切换更大宫格`);
  } else if (placed < items.length) {
    ElMessage.info(`已按顺序填入前 ${placed} 张，剩余 ${items.length - placed} 张未放入`);
  }
}

function removeSlot(index: number) {
  if (composing.value) return;
  const next = [...slots.value];
  next[index] = null;
  slots.value = next;
  activeSlotIndex.value = index;
}

function clearAllSlots() {
  if (composing.value) return;
  slots.value = Array.from({ length: totalSlots.value }, () => null);
  activeSlotIndex.value = 0;
}

function autoFillFromCanvas() {
  if (composing.value || !props.canvasImages.length) return;
  const usedIds = new Set(slots.value.filter(Boolean).map(item => item!.id));
  const candidates = props.canvasImages.filter(item => !usedIds.has(item.id));
  const pool = candidates.length ? candidates : props.canvasImages;
  const needed = totalSlots.value - filledCount.value;
  if (needed <= 0) return;
  appendSourceItems(pool.slice(0, needed));
}

function openQuickStudioPicker() {
  if (composing.value) return;
  quickPickerVisible.value = true;
}

function quickStudioThumbUrl(directory: string, path: string) {
  return new URL(
    `/api/workspaces/files/read?${new URLSearchParams({ directory, path, thumbnail: "512" })}`,
    window.location.origin,
  ).href;
}

function handleQuickStudioConfirm(payload: { directory: string; items: QuickHistoryItem[] }) {
  quickPickerVisible.value = false;
  const items: CollageSourceItem[] = payload.items
    .filter(item => item.mediaType === "image")
    .map(item => ({
      id: `quickStudio:${payload.directory}:${item.path}`,
      source: "quickStudio",
      name: item.title?.trim() || item.path.split("/").pop() || item.id,
      thumbUrl: quickStudioThumbUrl(payload.directory, item.path),
      directory: payload.directory,
      path: item.path,
      mimeType: item.mimeType || "image/png",
    }));
  appendSourceItems(items);
}

async function handleLocalUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []).filter(file => file.type.startsWith("image/"));
  input.value = "";
  if (!files.length) return;
  const items: CollageSourceItem[] = [];
  for (const file of files) {
    const objectUrl = URL.createObjectURL(file);
    localObjectUrls.add(objectUrl);
    let width: number | undefined;
    let height: number | undefined;
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close();
    } catch {
      // 忽略探测异常，渲染时再次解码。
    }
    items.push({
      id: `local:${crypto.randomUUID()}`,
      source: "local",
      name: file.name,
      thumbUrl: objectUrl,
      file,
      mimeType: getMediaMimeType(file) || "image/png",
      width,
      height,
    });
  }
  appendSourceItems(items);
}

function handleCellDragStart(index: number, event: DragEvent) {
  if (!slots.value[index] || composing.value) return;
  dragSourceIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }
}

function handleCellDragOver(index: number) {
  if (dragSourceIndex.value === null || dragSourceIndex.value === index) return;
  dragOverIndex.value = index;
}

function handleCellDragLeave(index: number) {
  if (dragOverIndex.value === index) dragOverIndex.value = null;
}

function handleCellDrop(targetIndex: number) {
  const sourceIndex = dragSourceIndex.value;
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
  if (sourceIndex === null || sourceIndex === targetIndex || composing.value) return;
  const next = [...slots.value];
  const temp = next[sourceIndex] ?? null;
  next[sourceIndex] = next[targetIndex] ?? null;
  next[targetIndex] = temp;
  slots.value = next;
}

function handleCellDragEnd() {
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
}

async function composeCollage() {
  if (!canCompose.value) return;
  composing.value = true;
  const controller = composeController = new AbortController();
  try {
    const { blob, width, height, mimeType, ext, qualityLabel } = await renderCollageImage({
      slots: slots.value,
      rows: rows.value,
      cols: cols.value,
      ratioKey: ratioKey.value,
      fitMode: fitMode.value,
      gap: gap.value,
      background: background.value,
      showIndexBadge: showIndexBadge.value,
      indexLabels: slotLabels.value,
      format: format.value,
      compression: compression.value,
      targetSizeMb: targetSizeMb.value,
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    const labelSuffix = ratioKey.value === "auto" ? `${rows.value}×${cols.value}` : `${totalSlots.value}宫格 ${ratioKey.value}`;
    await props.createNode({
      blob,
      label: `图片合成 · ${labelSuffix}`,
      width,
      height,
      mimeType,
      ext,
      qualityLabel,
    });
    visible.value = false;
  } catch (error) {
    if (!controller.signal.aborted) {
      ElMessage.error(error instanceof Error ? error.message : "图片合成失败");
    }
  } finally {
    if (composeController === controller) composeController = undefined;
    composing.value = false;
  }
}

function revokeLocalUrls() {
  for (const url of localObjectUrls) URL.revokeObjectURL(url);
  localObjectUrls.clear();
}

function resetState() {
  composeController?.abort();
  probeController?.abort();
  cancelSizeEstimate();
  revokeLocalUrls();
  slots.value = Array.from({ length: totalSlots.value }, () => null);
  slotLabels.value = Array.from({ length: totalSlots.value }, (_, index) => String(index));
  editingBadgeIndex.value = null;
  activeSlotIndex.value = 0;
  dragSourceIndex.value = null;
  dragOverIndex.value = null;
  quickPickerVisible.value = false;
  estimatedBytes.value = null;
  estimatedSizeExact.value = false;
  estimatedTargetHint.value = "";
}

onBeforeUnmount(() => {
  composeController?.abort();
  probeController?.abort();
  cancelSizeEstimate();
  revokeLocalUrls();
});
</script>

<style lang="scss" scoped>
:global(.imageCollageDialog) {
  display: flex;
  flex-direction: column;
  max-height: 88vh;
}

:global(.imageCollageDialog .el-dialog__body) {
  flex: 1;
  min-height: 0;
  padding-top: 12px;
  padding-bottom: 12px;
  overflow: hidden;
}

.collageBody {
  display: grid;
  grid-template-columns: 376px minmax(0, 1fr);
  gap: 18px;
  height: min(68vh, 660px);
  min-height: 460px;

  .controlColumn {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-height: 0;
    overflow-y: auto;
    padding-right: 4px;

    .controlBlock {
      display: flex;
      flex-direction: column;
      gap: 8px;

      .blockHeader {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;

        strong {
          font-size: 13px;
          font-weight: 600;
          color: var(--el-text-color-primary);
        }

        .blockHint {
          font-size: 12px;
          color: var(--el-text-color-secondary);
          font-variant-numeric: tabular-nums;
        }
      }

      .layoutPresets {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;

        .presetCard {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
          padding: 8px 6px;
          border: 1px solid var(--el-border-color-lighter);
          border-radius: 10px;
          background: var(--el-fill-color-lighter);
          color: var(--el-text-color-primary);
          cursor: pointer;
          transition: border-color 0.15s ease, background-color 0.15s ease;

          &:hover:not(:disabled) {
            border-color: var(--el-color-primary-light-5);
          }

          &.active {
            border-color: var(--el-color-primary);
            background: var(--el-color-primary-light-9);
            color: var(--el-color-primary);

            .miniGrid i {
              background: var(--el-color-primary);
              opacity: 0.72;
            }
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }

          .miniGrid {
            display: grid;
            gap: 2px;
            width: 28px;
            height: 22px;

            i {
              display: block;
              border-radius: 2px;
              background: var(--el-text-color-secondary);
              opacity: 0.45;
            }
          }

          .presetName {
            font-size: 12px;
            font-weight: 600;
            line-height: 1.2;
          }

          .presetSub {
            font-size: 11px;
            color: var(--el-text-color-secondary);
            line-height: 1.1;
          }
        }
      }

      .customGridRow {
        display: flex;
        align-items: center;
        gap: 8px;

        .gridInput {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: var(--el-text-color-secondary);

          span {
            flex-shrink: 0;
          }

          :deep(.el-input-number) {
            width: 100%;
          }
        }

        .multiplyMark {
          color: var(--el-text-color-secondary);
          font-size: 13px;
        }
      }

      .chipGroup {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;

        .chipButton {
          height: 28px;
          padding: 0 10px;
          border: 1px solid var(--el-border-color-lighter);
          border-radius: 7px;
          background: var(--el-fill-color-lighter);
          color: var(--el-text-color-regular);
          font-size: 12px;
          cursor: pointer;
          transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

          &:hover:not(:disabled) {
            border-color: var(--el-color-primary-light-5);
            color: var(--el-text-color-primary);
          }

          &.active {
            border-color: var(--el-color-primary);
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

      .inlineControls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .backgroundRow {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;

        .rowLabel {
          font-size: 12px;
          color: var(--el-text-color-secondary);
        }

        .badgeEditHint {
          font-size: 11px;
          color: var(--el-text-color-placeholder);
        }

        .inlineResetButton {
          height: 24px;
          padding: 0 8px;
          border: 1px solid var(--el-border-color-lighter);
          border-radius: 6px;
          background: transparent;
          color: var(--el-color-primary);
          font-size: 12px;
          cursor: pointer;
          transition: border-color 0.15s ease, background-color 0.15s ease;

          &:hover:not(:disabled) {
            border-color: var(--el-color-primary);
            background: var(--el-color-primary-light-9);
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }

      .compressionSection {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 2px;

        .compressionHeader {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;

          .rowLabel {
            font-size: 12px;
            color: var(--el-text-color-secondary);
          }

          .compressionMeta {
            font-size: 11px;
            color: var(--el-text-color-placeholder);
          }
        }

        .pngLosslessHint {
          font-size: 11px;
          line-height: 1.5;
          color: var(--el-text-color-secondary);
        }

        .targetSizeRow {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          margin-top: 2px;

          .rowLabel,
          .unitText {
            font-size: 12px;
            color: var(--el-text-color-secondary);
          }

          .targetSizePresets {
            display: inline-flex;
            gap: 4px;

            .miniChipButton {
              height: 24px;
              padding: 0 7px;
              border: 1px solid var(--el-border-color-lighter);
              border-radius: 6px;
              background: var(--el-fill-color-lighter);
              color: var(--el-text-color-regular);
              font-size: 11px;
              cursor: pointer;
              font-variant-numeric: tabular-nums;
              transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

              &:hover:not(:disabled) {
                border-color: var(--el-color-primary-light-5);
              }

              &.active {
                border-color: var(--el-color-primary);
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

          .targetSizeInput {
            width: 74px;
          }
        }
      }

      .segmentedControl {
        display: inline-flex;
        padding: 2px;
        border: 1px solid var(--el-border-color-lighter);
        border-radius: 8px;
        background: var(--el-fill-color-lighter);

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
            background: var(--el-bg-color);
            color: var(--el-text-color-primary);
            font-weight: 600;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
          }

          &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        }
      }

      &.sourceSection {
        flex: 1;
        min-height: 160px;

        .sourceActions {
          display: flex;
          align-items: center;
          gap: 6px;

          .sourceActionButton {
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

        .canvasSourceTitle {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          color: var(--el-text-color-secondary);

          .targetSlotTip {
            color: var(--el-color-primary);
            font-weight: 500;
          }
        }

        .emptySourceHint {
          padding: 18px 12px;
          border: 1px dashed var(--el-border-color);
          border-radius: 10px;
          text-align: center;
          font-size: 12px;
          line-height: 1.5;
          color: var(--el-text-color-secondary);
        }

        .canvasSourceGrid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;

          .sourceThumbCard {
            display: flex;
            flex-direction: column;
            gap: 4px;
            padding: 4px;
            border: 1px solid var(--el-border-color-lighter);
            border-radius: 8px;
            background: var(--el-fill-color-lighter);
            text-align: left;
            cursor: pointer;
            transition: border-color 0.15s ease, transform 0.15s ease;

            &:hover:not(:disabled) {
              border-color: var(--el-color-primary);
              transform: translateY(-1px);
            }

            &.selected {
              border-color: var(--el-color-primary);
              background: var(--el-color-primary-light-9);
            }

            &:disabled {
              opacity: 0.5;
              cursor: not-allowed;
            }

            .thumbFrame {
              position: relative;
              width: 100%;
              aspect-ratio: 4 / 3;
              border-radius: 5px;
              overflow: hidden;
              background: var(--el-fill-color-darker);

              img {
                width: 100%;
                height: 100%;
                object-fit: cover;
                display: block;
              }

              .usedBadge {
                position: absolute;
                top: 4px;
                right: 4px;
                min-width: 18px;
                height: 18px;
                padding: 0 5px;
                border-radius: 999px;
                background: var(--el-color-primary);
                color: #ffffff;
                font-size: 10px;
                font-weight: 600;
                line-height: 18px;
                text-align: center;
              }
            }

            .sourceName {
              font-size: 11px;
              color: var(--el-text-color-regular);
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }
          }
        }
      }
    }
  }

  .previewColumn {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    min-height: 0;

    .previewTopBar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;

      .slotStatus {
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

      .previewActions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
    }

    .previewStage {
      flex: 1;
      min-height: 0;
      display: grid;
      place-items: center;
      padding: 16px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 12px;
      background-color: var(--el-fill-color-darker);
      background-image:
        linear-gradient(45deg, rgba(255, 255, 255, 0.03) 25%, transparent 25%),
        linear-gradient(-45deg, rgba(255, 255, 255, 0.03) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.03) 75%),
        linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.03) 75%);
      background-size: 16px 16px;
      background-position: 0 0, 0 8px, 8px -8px, -8px 0;
      overflow: hidden;

      .stageInner {
        width: 100%;
        height: 100%;
        container-type: size;
        display: grid;
        place-items: center;
      }

      .collageFrame {
        display: grid;
        width: min(100cqw, calc(100cqh * var(--frameRatio, 1.7778)));
        height: min(100cqh, calc(100cqw / var(--frameRatio, 1.7778)));
        box-sizing: border-box;
        border-radius: 6px;
        overflow: hidden;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);

        &.bgBlack {
          background: #000000;
        }

        &.bgWhite {
          background: #ffffff;
        }

        &.bgTransparent {
          background: transparent;
        }

        .collageCell {
          position: relative;
          width: 100%;
          height: 100%;
          min-width: 0;
          min-height: 0;
          overflow: hidden;
          cursor: pointer;
          box-sizing: border-box;
          transition: outline-color 0.15s ease, opacity 0.15s ease;

          &.empty {
            border: 1px dashed rgba(255, 255, 255, 0.24);
            background: rgba(128, 128, 128, 0.14);
            display: grid;
            place-items: center;
          }

          &.activeTarget {
            outline: 2px solid var(--el-color-primary);
            outline-offset: -2px;
          }

          &.dragOver {
            outline: 2px solid #10b981;
            outline-offset: -2px;
          }

          &.dragging {
            opacity: 0.45;
          }

          .cellImage {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;

            &.contain {
              object-fit: contain;
            }
          }

          .cellIndexBadge {
            position: absolute;
            top: 6px;
            left: 6px;
            z-index: 2;
            display: inline-grid;
            align-items: center;
            min-width: 24px;
            max-width: calc(100% - 38px);
            height: 24px;
            padding: 0 6px;
            overflow: hidden;
            border: 1px solid transparent;
            border-radius: 4px;
            background: #000000;
            color: #ffffff;
            cursor: text;
            box-sizing: border-box;
            transition: border-color 0.15s ease, opacity 0.15s ease, background-color 0.15s ease;

            &:hover {
              border-color: rgba(255, 255, 255, 0.55);
            }

            &.isEditing {
              border-color: var(--el-color-primary);
              box-shadow: 0 0 0 1px var(--el-color-primary);
            }

            &.isEmpty:not(.isEditing) {
              background: rgba(0, 0, 0, 0.45);
              border: 1px dashed rgba(255, 255, 255, 0.4);
              color: rgba(255, 255, 255, 0.55);
            }

            .badgeSizer,
            .badgeInput {
              grid-area: 1 / 1;
              font-family: inherit;
              font-size: 12px;
              font-weight: 700;
              line-height: 22px;
              text-align: center;
              font-variant-numeric: tabular-nums;
            }

            .badgeSizer {
              visibility: hidden;
              white-space: pre;
              overflow: hidden;
              padding: 0 2px;
            }

            .badgeInput {
              width: 100%;
              min-width: 0;
              height: 100%;
              padding: 0;
              border: 0;
              outline: 0;
              background: transparent;
              color: inherit;

              &::placeholder {
                color: rgba(255, 255, 255, 0.45);
                font-weight: 500;
              }
            }
          }

          .cellRemoveButton {
            position: absolute;
            top: 6px;
            right: 6px;
            width: 22px;
            height: 22px;
            padding: 0;
            border: 0;
            border-radius: 50%;
            background: rgba(0, 0, 0, 0.72);
            color: #ffffff;
            display: grid;
            place-items: center;
            cursor: pointer;
            opacity: 0;
            transition: opacity 0.15s ease, background-color 0.15s ease;

            &:hover {
              background: var(--el-color-danger);
            }
          }

          &:hover .cellRemoveButton,
          &:focus-within .cellRemoveButton {
            opacity: 1;
          }

          .emptyCellBody {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            color: var(--el-text-color-secondary);
            font-size: 12px;
            user-select: none;
          }
        }
      }
    }
  }
}

.dialogFooter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;

  .qualitySummary {
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--el-text-color-secondary);

    .resolutionText {
      font-variant-numeric: tabular-nums;

      strong {
        color: var(--el-text-color-primary);
      }
    }

    .sizeBadge {
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
      font-variant-numeric: tabular-nums;

      strong {
        font-weight: 600;
      }
    }

    .capHint {
      color: var(--el-text-color-placeholder);
    }
  }

  .footerButtons {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

@media (max-width: 860px) {
  .collageBody {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
    max-height: 70vh;
    overflow-y: auto;

    .previewColumn .previewStage {
      min-height: 280px;
    }
  }
}
</style>
