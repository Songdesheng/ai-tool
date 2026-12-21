<template>
  <el-popover v-model:visible="settingsVisible" trigger="click" placement="top-start" width="min(360px, calc(100vw - 24px))" :disabled="disabled" :showArrow="false" :popperStyle="{ padding: '16px' }">
    <template #reference>
      <el-button class="settingsButton" text size="small" :disabled="disabled" :aria-expanded="settingsVisible" aria-label="图片生成设置">
        <span class="ratioShape" :style="ratioStyle(ratio, 14)" aria-hidden="true" />
        <span><template v-if="ratio">{{ ratio }} · </template><template v-if="sizes.length > 1 && size">{{ size }} · </template>{{ count }}张</span>
        <component :is="settingsVisible ? IconChevronDown : IconChevronUp" :size="14" aria-hidden="true" />
      </el-button>
    </template>
    <div class="generationSettings nodrag nopan nowheel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop @wheel.stop>
      <template v-if="sizes.length > 1">
        <div class="sectionLabel">分辨率</div>
        <el-radio-group v-model="size" class="sizeOptions" :disabled="disabled" aria-label="图片分辨率">
          <el-radio-button v-for="item in sizes" :key="item" :value="item">{{ item }}</el-radio-button>
        </el-radio-group>
      </template>

      <div class="sectionLabel">画面比例</div>
      <div class="ratioOptions" role="group" aria-label="画面比例">
        <button
          v-for="item in ratios"
          :key="item"
          type="button"
          class="ratioButton"
          :disabled="disabled"
          :aria-label="`画面比例 ${item} ${ratioOrientation(item)}`"
          :aria-pressed="ratio === item"
          @click="ratio = item">
          <span class="ratioShapeBox" aria-hidden="true">
            <span class="ratioShape" :style="ratioStyle(item, 18)" />
          </span>
          <span class="ratioText">{{ item }}</span>
          <span class="ratioOrientation">{{ ratioOrientation(item) }}</span>
        </button>
      </div>

      <div class="sectionLabel countLabel">生成张数</div>
      <div class="countSegment" role="group" aria-label="生成张数">
        <button
          v-for="item in countOptions"
          :key="item"
          type="button"
          class="countButton"
          :class="{ active: count === item }"
          :disabled="disabled"
          :aria-pressed="count === item"
          @click="count = item">
          {{ item }}张
        </button>
      </div>

      <modelForm v-model="other" :rules="model?.rules" :disabled="disabled" />
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { ElButton, ElPopover, ElRadioGroup, ElRadioButton } from "element-plus";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-vue";
import type { NodeMediaModel } from "@toonflow/nodes-scaffold/runtime";
import modelForm from "./modelForm.vue";

defineProps<{ sizes: string[]; ratios: string[]; model?: NodeMediaModel; disabled?: boolean }>();
const settingsVisible = ref(false);
const size = defineModel<string>("size", { required: true });
const ratio = defineModel<string>("ratio", { required: true });
const count = defineModel<number>("count", { default: 1 });
const other = defineModel<Record<string, unknown>>("other", { required: true });
const countOptions = [1, 2, 3, 4] as const;

function parseRatio(value: string) {
  const [width = 1, height = 1] = value.split(":").map(Number);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return { width: 1, height: 1 };
  return { width, height };
}

function ratioStyle(value: string, maxPx = 18) {
  const { width, height } = parseRatio(value);
  return {
    width: `${Math.max(8, Math.round(maxPx * Math.min(width / height, 1)))}px`,
    height: `${Math.max(8, Math.round(maxPx * Math.min(height / width, 1)))}px`,
  };
}

function ratioOrientation(value: string) {
  const { width, height } = parseRatio(value);
  if (Math.abs(width - height) < 0.001) return "方形";
  return width > height ? "横版" : "竖版";
}
</script>

<style scoped lang="scss">
.ratioShape {
  display: inline-block;
  flex-shrink: 0;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  box-sizing: border-box;
}

.settingsButton {
  flex-shrink: 0;
  :deep(> span) { gap: 6px; }
}

.generationSettings {
  text-align: left;

  .sectionLabel {
    margin-bottom: 10px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    font-weight: 500;
  }

  .countLabel {
    margin-top: 16px;
  }

  .sizeOptions {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;

    .el-radio-button {
      flex: 1;
      --el-radio-button-checked-bg-color: var(--el-fill-color);
      --el-radio-button-checked-text-color: var(--el-text-color-primary);
      --el-radio-button-checked-border-color: var(--el-text-color-regular);

      :deep(.el-radio-button__inner) {
        width: 100%;
        padding: 8px 12px;
        border: 1px solid var(--el-border-color);
        border-radius: var(--el-border-radius-base);
        box-shadow: none;

        &:hover { color: var(--el-text-color-primary); }
      }

      &.is-active :deep(.el-radio-button__inner) {
        border-color: var(--el-text-color-regular);
      }
    }
  }

  .ratioOptions {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;

    .ratioButton {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 76px;
      padding: 8px 4px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 12px;
      background: var(--el-fill-color-light);
      color: var(--el-text-color-secondary);
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

      &:hover:not(:disabled) {
        border-color: var(--el-border-color);
        background: var(--el-fill-color);
        color: var(--el-text-color-primary);
      }

      &[aria-pressed="true"] {
        border-color: var(--el-text-color-regular);
        background: var(--el-fill-color);
        color: var(--el-text-color-primary);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }

      .ratioShapeBox {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        margin-bottom: 2px;
      }

      .ratioText {
        font-size: 13px;
        font-weight: 500;
        line-height: 1.2;
      }

      .ratioOrientation {
        color: var(--el-text-color-secondary);
        font-size: 11px;
        line-height: 1.2;
      }
    }
  }

  .countSegment {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 12px;
    background: var(--el-fill-color-light);

    .countButton {
      height: 32px;
      border: 0;
      border-radius: 9px;
      background: transparent;
      color: var(--el-text-color-secondary);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;

      &:hover:not(:disabled) {
        color: var(--el-text-color-primary);
      }

      &.active {
        background: var(--el-bg-color);
        color: var(--el-text-color-primary);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }
    }
  }
}
</style>
