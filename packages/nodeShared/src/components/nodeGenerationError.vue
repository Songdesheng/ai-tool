<template>
  <div
    v-if="error"
    class="nodeGenerationError nodrag nopan nowheel"
    :class="{ compact }"
    role="alert"
    @pointerdown.stop
    @mousedown.stop
    @wheel.stop
    @dblclick.stop>
    <div class="errorCard">
      <div class="errorHeader">
        <div class="errorTitleGroup">
          <icon-circle-x-filled class="titleIcon" :size="16" aria-hidden="true" />
          <span class="errorTitle">生成失败</span>
        </div>
        <button
          type="button"
          class="dismissButton"
          title="关闭错误提示"
          aria-label="关闭错误提示"
          @click.stop="emit('dismiss')">
          <icon-x :size="13" />
        </button>
      </div>

      <div class="errorMessage" tabindex="0">{{ error.message }}</div>

      <div v-if="error.providerTaskId" class="taskRow">
        <span class="taskText" :title="error.providerTaskId">任务号：{{ error.providerTaskId }}</span>
        <button
          type="button"
          class="copyButton"
          :title="copied ? '已复制任务号' : '复制任务号'"
          aria-label="复制任务号"
          @click.stop="copyTaskId">
          <icon-check v-if="copied" :size="12" />
          <icon-copy v-else :size="12" />
        </button>
      </div>

      <div class="cautionBox">
        <icon-alert-triangle class="cautionIcon" :size="14" aria-hidden="true" />
        <span class="cautionText">{{ cautionText }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { IconAlertTriangle, IconCheck, IconCircleXFilled, IconCopy, IconX } from "@tabler/icons-vue";
import type { NodeGenerationError } from "../useNodeGeneration";

const props = defineProps<{
  error?: NodeGenerationError;
  compact?: boolean;
}>();

const emit = defineEmits<{ dismiss: [] }>();
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const cautionText = computed(() => {
  const provider = props.error?.providerLabel?.trim();
  if (provider) {
    return `请谨慎重试，避免多次扣费。请先到「${provider}」平台查看该任务状态。`;
  }
  return "请谨慎重试，避免多次扣费，请先到对应供应商平台查看任务状态。";
});

async function copyTaskId() {
  const taskId = props.error?.providerTaskId;
  if (!taskId) return;
  try {
    await navigator.clipboard.writeText(taskId);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied.value = false; }, 1800);
  } catch {
    // 忽略剪贴板权限拒绝。
  }
}

onBeforeUnmount(() => clearTimeout(copiedTimer));
</script>

<style lang="scss" scoped>
.nodeGenerationError {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  border-radius: inherit;
  background: color-mix(in srgb, var(--el-bg-color) 88%, transparent);
  backdrop-filter: blur(8px);
  box-sizing: border-box;
  overflow: hidden;

  .errorCard {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    max-height: 100%;
    padding: 10px 12px;
    border: 1px solid color-mix(in srgb, var(--el-color-danger) 42%, transparent);
    border-radius: 10px;
    background: var(--el-bg-color-overlay);
    box-shadow: 0 4px 16px rgb(0 0 0 / 16%);
    box-sizing: border-box;
    min-height: 0;

    .errorHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;

      .errorTitleGroup {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;

        .titleIcon {
          flex-shrink: 0;
          color: var(--el-color-danger);
        }

        .errorTitle {
          font-size: 13px;
          font-weight: 600;
          color: var(--el-color-danger);
          line-height: 1.2;
        }
      }

      .dismissButton {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--el-text-color-secondary);
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 0.15s ease, color 0.15s ease;

        &:hover {
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }
      }
    }

    .errorMessage {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      font-size: 12px;
      line-height: 1.45;
      color: var(--el-text-color-primary);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      user-select: text;
      cursor: text;
    }

    .taskRow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-shrink: 0;
      padding: 3px 7px;
      border-radius: 6px;
      background: var(--el-fill-color-lighter);
      font-size: 11px;
      color: var(--el-text-color-secondary);

      .taskText {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        user-select: text;
      }

      .copyButton {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--el-text-color-secondary);
        cursor: pointer;
        flex-shrink: 0;

        &:hover {
          background: var(--el-fill-color);
          color: var(--el-text-color-primary);
        }
      }
    }

    .cautionBox {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      flex-shrink: 0;
      padding: 6px 8px;
      border: 1px solid color-mix(in srgb, var(--el-color-warning) 45%, transparent);
      border-radius: 7px;
      background: color-mix(in srgb, var(--el-color-warning) 12%, transparent);
      color: var(--el-color-warning);
      font-size: 11px;
      line-height: 1.4;

      .cautionIcon {
        flex-shrink: 0;
        margin-top: 1px;
      }

      .cautionText {
        min-width: 0;
      }
    }
  }

  &.compact {
    padding: 6px;

    .errorCard {
      gap: 4px;
      padding: 7px 9px;

      .errorHeader .errorTitleGroup .errorTitle {
        font-size: 12px;
      }

      .errorMessage {
        font-size: 11px;
        line-height: 1.35;
      }

      .cautionBox {
        padding: 4px 6px;
        font-size: 11px;
      }
    }
  }
}
</style>
