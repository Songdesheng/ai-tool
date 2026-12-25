<template>
  <el-dialog
    v-model="visible"
    class="quickPromptEditorDialog"
    width="80%"
    alignCenter
    appendToBody
    :closeOnClickModal="false"
    :closeOnPressEscape="!findVisible"
    @opened="handleDialogOpened"
    @closed="emit('closed')">
    <template #header="{ titleId, titleClass }">
      <div class="dialogHeader" @keydown="editorKeydown">
        <div class="titleGroup">
          <span :id="titleId" :class="titleClass">生成提示词</span>
          <span class="charCount">{{ charCountText }}</span>
        </div>
        <div class="headerTools">
          <div class="fontZoom" role="group" aria-label="字号">
            <button
              type="button"
              class="iconButton"
              :title="`减小字号 (${shortcuts.zoomOut})`"
              :aria-label="`减小字号 (${shortcuts.zoomOut})`"
              :disabled="fontSize <= minFontSize"
              @click="setFontSize(fontSize - 1)">
              <icon-text-decrease :size="16" />
            </button>
            <button
              type="button"
              class="fontValue"
              :title="`重置字号 (${shortcuts.zoomReset})`"
              :aria-label="`重置字号 (${shortcuts.zoomReset})`"
              @click="setFontSize(defaultFontSize)">
              {{ fontSize }}px
            </button>
            <button
              type="button"
              class="iconButton"
              :title="`增大字号 (${shortcuts.zoomIn})`"
              :aria-label="`增大字号 (${shortcuts.zoomIn})`"
              :disabled="fontSize >= maxFontSize"
              @click="setFontSize(fontSize + 1)">
              <icon-text-increase :size="16" />
            </button>
          </div>
          <span class="toolDivider" />
          <button
            type="button"
            class="iconButton"
            :class="{ active: findVisible && !replaceVisible }"
            :title="`查找 (${shortcuts.find})`"
            :aria-label="`查找 (${shortcuts.find})`"
            @click="openFind(false)">
            <icon-search :size="16" />
          </button>
          <button
            type="button"
            class="iconButton"
            :class="{ active: findVisible && replaceVisible }"
            :title="`替换 (${shortcuts.replace})`"
            :aria-label="`替换 (${shortcuts.replace})`"
            @click="openFind(true)">
            <icon-replace :size="16" />
          </button>
        </div>
      </div>
    </template>

    <div
      class="promptEditorPanel"
      @keydown="editorKeydown"
      @dragover.prevent="emit('dragover', $event)"
      @dragleave="emit('dragleave')"
      @drop.prevent="emit('drop', $event)">
      <div class="expandedHeader">
        <div ref="metaTarget" class="expandedMetaTarget" />
        <div ref="refsTarget" class="expandedRefsTarget" />
      </div>

      <div class="editorArea">
        <div v-show="findVisible" class="findWidget" role="search">
          <button
            type="button"
            class="iconButton replaceToggle"
            :aria-expanded="replaceVisible"
            title="切换替换"
            aria-label="切换替换"
            @click="replaceVisible = !replaceVisible">
            <icon-chevron-right :size="14" />
          </button>
          <div class="findRows">
            <div class="findInput" :class="{ invalid: searchError }">
              <input
                ref="searchInput"
                v-model="searchText"
                placeholder="查找"
                aria-label="查找"
                @keydown="searchKeydown" />
              <button
                type="button"
                class="iconButton"
                :class="{ active: matchCase }"
                :aria-pressed="matchCase"
                :title="`区分大小写 (${shortcuts.matchCase})`"
                :aria-label="`区分大小写 (${shortcuts.matchCase})`"
                @click="matchCase = !matchCase">
                <icon-letter-case :size="16" />
              </button>
              <button
                type="button"
                class="iconButton"
                :class="{ active: wholeWord }"
                :aria-pressed="wholeWord"
                :title="`全字匹配 (${shortcuts.wholeWord})`"
                :aria-label="`全字匹配 (${shortcuts.wholeWord})`"
                @click="wholeWord = !wholeWord">
                <icon-abc :size="16" />
              </button>
              <button
                type="button"
                class="iconButton"
                :class="{ active: useRegex }"
                :aria-pressed="useRegex"
                :title="`使用正则表达式 (${shortcuts.regex})`"
                :aria-label="`使用正则表达式 (${shortcuts.regex})`"
                @click="useRegex = !useRegex">
                <icon-regex :size="16" />
              </button>
            </div>
            <div class="rowActions">
              <span class="matchCount" :class="{ noResult: searchText && !matches.length }" aria-live="polite">
                {{ searchError ? "正则表达式无效" : matches.length ? `${currentMatch + 1} / ${matches.length}` : searchText ? "无结果" : "" }}
              </span>
              <button
                type="button"
                class="iconButton"
                :title="`上一个匹配项 (${shortcuts.previous})`"
                :aria-label="`上一个匹配项 (${shortcuts.previous})`"
                :disabled="!matches.length"
                @click="moveMatch(-1)">
                <icon-arrow-up :size="16" />
              </button>
              <button
                type="button"
                class="iconButton"
                :title="`下一个匹配项 (${shortcuts.next})`"
                :aria-label="`下一个匹配项 (${shortcuts.next})`"
                :disabled="!matches.length"
                @click="moveMatch(1)">
                <icon-arrow-down :size="16" />
              </button>
              <button
                type="button"
                class="iconButton"
                :title="`关闭 (${shortcuts.close})`"
                :aria-label="`关闭 (${shortcuts.close})`"
                @click="closeFind">
                <icon-x :size="16" />
              </button>
            </div>

            <template v-if="replaceVisible">
              <div class="findInput">
                <input
                  ref="replaceInput"
                  v-model="replaceText"
                  placeholder="替换为"
                  aria-label="替换为"
                  @keydown="replaceKeydown" />
              </div>
              <div class="rowActions">
                <button
                  type="button"
                  class="textButton"
                  :title="`替换 (${shortcuts.replaceOne})`"
                  :disabled="!matches.length || disabled"
                  @click="replaceCurrent">
                  替换
                </button>
                <button
                  type="button"
                  class="textButton"
                  :title="`全部替换 (${shortcuts.replaceAll})`"
                  :disabled="!matches.length || disabled"
                  @click="replaceAllMatches">
                  全部替换
                </button>
              </div>
            </template>
          </div>
        </div>

        <div
          class="editorStage"
          :class="{ findOpen: findVisible, replaceOpen: findVisible && replaceVisible }"
          :style="{ '--editorFontSize': `${fontSize}px` }"
          @wheel="zoomByWheel">
          <div
            v-if="showBackdrop"
            ref="backdropRef"
            class="highlightBackdrop"
            aria-hidden="true">
            <div class="backdropContent">
              <template v-for="(segment, index) in highlightSegments" :key="index">
                <mark v-if="segment.matched" class="searchMark" :class="{ current: segment.current }">{{ segment.text }}</mark>
                <template v-else>{{ segment.text }}</template>
              </template>
              <span class="trailingSpacer">&nbsp;</span>
            </div>
          </div>

          <textarea
            ref="textareaRef"
            v-model="text"
            class="dialogTextarea"
            :class="{ hasBackdrop: showBackdrop }"
            :disabled="disabled"
            :placeholder="placeholder"
            aria-label="生成提示词"
            @scroll="syncBackdropScroll"
            @paste="emit('paste', $event)"
            @keydown.meta.enter.prevent="emit('submit')"
            @keydown.ctrl.enter.prevent="emit('submit')" />
          <span v-if="text.length" class="wordCount" aria-live="polite">{{ text.length }} 字</span>
        </div>
      </div>

      <div ref="footerTarget" class="expandedFooter" />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ElDialog } from "element-plus";
import {
  IconAbc,
  IconArrowDown,
  IconArrowUp,
  IconChevronRight,
  IconLetterCase,
  IconRegex,
  IconReplace,
  IconSearch,
  IconTextDecrease,
  IconTextIncrease,
  IconX,
} from "@tabler/icons-vue";

type SearchMatch = { start: number; end: number };
type HighlightSegment = { text: string; matched: boolean; current: boolean };

defineProps<{
  placeholder?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  submit: [];
  closed: [];
  paste: [event: ClipboardEvent];
  dragover: [event: DragEvent];
  dragleave: [];
  drop: [event: DragEvent];
}>();

const visible = defineModel<boolean>({ required: true });
const text = defineModel<string>("text", { required: true });

const metaTarget = ref<HTMLElement>();
const refsTarget = ref<HTMLElement>();
const footerTarget = ref<HTMLElement>();
const textareaRef = ref<HTMLTextAreaElement>();
const backdropRef = ref<HTMLElement>();
const searchInput = ref<HTMLInputElement>();
const replaceInput = ref<HTMLInputElement>();

defineExpose({
  metaTarget: computed(() => visible.value ? metaTarget.value : undefined),
  refsTarget: computed(() => visible.value ? refsTarget.value : undefined),
  footerTarget: computed(() => visible.value ? footerTarget.value : undefined),
});

const fontSizeKey = "nodeShared.promptFontSize";
const defaultFontSize = 16;
const minFontSize = 12;
const maxFontSize = 40;
const fontSize = ref((() => {
  try {
    const saved = Number(localStorage.getItem(fontSizeKey));
    return saved >= minFontSize && saved <= maxFontSize ? saved : defaultFontSize;
  } catch {
    return defaultFontSize;
  }
})());

const isMac = navigator.platform.includes("Mac");
const shortcuts = isMac
  ? { find: "⌘F", replace: "⌥⌘F", zoomIn: "⌘=", zoomOut: "⌘-", zoomReset: "⌘0", matchCase: "⌥⌘C", wholeWord: "⌥⌘W", regex: "⌥⌘R", previous: "⇧Enter", next: "Enter", close: "Escape", replaceOne: "Enter", replaceAll: "⌘Enter" }
  : { find: "Ctrl+F", replace: "Ctrl+H", zoomIn: "Ctrl+=", zoomOut: "Ctrl+-", zoomReset: "Ctrl+0", matchCase: "Alt+C", wholeWord: "Alt+W", regex: "Alt+R", previous: "Shift+Enter", next: "Enter", close: "Escape", replaceOne: "Enter", replaceAll: "Ctrl+Alt+Enter" };

const findVisible = ref(false);
const replaceVisible = ref(false);
const matchCase = ref(false);
const wholeWord = ref(false);
const useRegex = ref(false);
const searchText = ref("");
const replaceText = ref("");
const searchError = ref(false);
const matches = ref<SearchMatch[]>([]);
const currentMatch = ref(0);
let searchAnchor = 0;

const charCountText = computed(() => `${text.value.length.toLocaleString()} 字`);
const showBackdrop = computed(() => findVisible.value && !!searchText.value && !searchError.value && matches.value.length > 0);

const highlightSegments = computed<HighlightSegment[]>(() => {
  if (!showBackdrop.value) return [];
  const source = text.value;
  const list = matches.value;
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i]!;
    if (item.start > cursor) segments.push({ text: source.slice(cursor, item.start), matched: false, current: false });
    segments.push({ text: source.slice(item.start, item.end), matched: true, current: i === currentMatch.value });
    cursor = item.end;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor), matched: false, current: false });
  return segments;
});

function setFontSize(size: number) {
  fontSize.value = Math.min(maxFontSize, Math.max(minFontSize, Math.round(size)));
  try {
    localStorage.setItem(fontSizeKey, String(fontSize.value));
  } catch {
    // 隐私模式或禁用存储时仅在当前会话生效。
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPattern(): RegExp | undefined {
  if (!searchText.value) return undefined;
  let source = useRegex.value ? searchText.value : escapeRegExp(searchText.value);
  if (wholeWord.value) source = `\\b(?:${source})\\b`;
  return new RegExp(source, matchCase.value ? "g" : "gi");
}

function refreshSearch(reveal = false) {
  searchError.value = false;
  if (!findVisible.value || !searchText.value) {
    matches.value = [];
    currentMatch.value = 0;
    return;
  }
  let regex: RegExp | undefined;
  try {
    regex = buildPattern();
  } catch {
    searchError.value = true;
    matches.value = [];
    currentMatch.value = 0;
    return;
  }
  if (!regex) return;
  const source = text.value;
  const found: SearchMatch[] = [];
  let hit: RegExpExecArray | null;
  while ((hit = regex.exec(source)) !== null) {
    if (hit[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    found.push({ start: hit.index, end: hit.index + hit[0].length });
    if (found.length >= 5000) break;
  }
  matches.value = found;
  if (!found.length) {
    currentMatch.value = 0;
    return;
  }
  const index = found.findIndex(item => item.start >= searchAnchor);
  currentMatch.value = index >= 0 ? index : 0;
  searchAnchor = found[currentMatch.value]!.start;
  if (reveal) void revealCurrentMatch();
}

function syncBackdropScroll() {
  if (!textareaRef.value || !backdropRef.value) return;
  backdropRef.value.scrollTop = textareaRef.value.scrollTop;
  backdropRef.value.scrollLeft = textareaRef.value.scrollLeft;
}

async function revealCurrentMatch() {
  await nextTick();
  const textarea = textareaRef.value;
  const backdrop = backdropRef.value;
  if (!textarea || !backdrop) return;
  const current = backdrop.querySelector<HTMLElement>("mark.current");
  if (!current) return;
  const targetTop = Math.max(0, current.offsetTop - textarea.clientHeight * 0.42);
  textarea.scrollTop = targetTop;
  syncBackdropScroll();
}

function moveMatch(step: number) {
  if (!matches.value.length) return;
  currentMatch.value = (currentMatch.value + step + matches.value.length) % matches.value.length;
  searchAnchor = matches.value[currentMatch.value]!.start;
  void revealCurrentMatch();
}

function replaceCurrent() {
  if (!matches.value.length) return;
  const match = matches.value[currentMatch.value];
  if (!match) return;
  const source = text.value;
  const matchedSlice = source.slice(match.start, match.end);
  let replacement = replaceText.value;
  if (useRegex.value) {
    try {
      const pattern = buildPattern();
      if (pattern) replacement = matchedSlice.replace(new RegExp(pattern.source, matchCase.value ? "" : "i"), replaceText.value);
    } catch {
      return;
    }
  }
  text.value = source.slice(0, match.start) + replacement + source.slice(match.end);
  searchAnchor = match.start + replacement.length;
  refreshSearch(true);
}

function replaceAllMatches() {
  if (!matches.value.length) return;
  let regex: RegExp | undefined;
  try {
    regex = buildPattern();
  } catch {
    return;
  }
  if (!regex) return;
  text.value = useRegex.value
    ? text.value.replace(regex, replaceText.value)
    : text.value.replace(regex, () => replaceText.value);
  searchAnchor = 0;
  refreshSearch(false);
}

async function openFind(withReplace: boolean) {
  const textarea = textareaRef.value;
  if (textarea && textarea.selectionStart !== textarea.selectionEnd) {
    const selected = text.value.slice(textarea.selectionStart, textarea.selectionEnd);
    if (selected && !selected.includes("\n") && selected.length <= 120) {
      searchText.value = selected;
    }
    searchAnchor = textarea.selectionStart;
  } else if (textarea) {
    searchAnchor = textarea.selectionStart;
  }
  findVisible.value = true;
  if (withReplace) replaceVisible.value = true;
  refreshSearch(true);
  await nextTick();
  const target = withReplace && searchText.value ? replaceInput.value : searchInput.value;
  target?.focus();
  target?.select();
}

function closeFind() {
  const match = matches.value[currentMatch.value];
  findVisible.value = false;
  replaceVisible.value = false;
  matches.value = [];
  void nextTick(() => {
    const textarea = textareaRef.value;
    if (!textarea) return;
    textarea.focus();
    if (match) textarea.setSelectionRange(match.start, match.end);
  });
}

function zoomByWheel(event: WheelEvent) {
  if (!(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  setFontSize(fontSize.value + (event.deltaY < 0 ? 1 : -1));
}

function editorKeydown(event: KeyboardEvent) {
  const primary = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  const key = event.key.toLowerCase();
  if (primary && !event.shiftKey) {
    if (!event.altKey && key === "f") {
      event.preventDefault();
      void openFind(false);
      return;
    }
    if ((isMac && event.altKey && key === "f") || (!isMac && !event.altKey && key === "h")) {
      event.preventDefault();
      void openFind(true);
      return;
    }
    if (!event.altKey && (event.key === "=" || event.key === "+")) {
      event.preventDefault();
      setFontSize(fontSize.value + 1);
      return;
    }
    if (!event.altKey && event.key === "-") {
      event.preventDefault();
      setFontSize(fontSize.value - 1);
      return;
    }
    if (!event.altKey && event.key === "0") {
      event.preventDefault();
      setFontSize(defaultFontSize);
      return;
    }
  }
  if (findVisible.value) {
    const option = isMac ? event.metaKey && event.altKey && !event.ctrlKey : event.altKey && !event.ctrlKey && !event.metaKey;
    if (option && key === "c") {
      event.preventDefault();
      matchCase.value = !matchCase.value;
      return;
    }
    if (option && key === "w") {
      event.preventDefault();
      wholeWord.value = !wholeWord.value;
      return;
    }
    if (option && key === "r") {
      event.preventDefault();
      useRegex.value = !useRegex.value;
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeFind();
    }
  }
}

function searchKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Enter") {
    event.preventDefault();
    moveMatch(event.shiftKey ? -1 : 1);
  }
}

function replaceKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Enter") {
    event.preventDefault();
    const all = isMac ? event.metaKey : event.ctrlKey && event.altKey;
    if (all) replaceAllMatches();
    else replaceCurrent();
  }
}

async function handleDialogOpened() {
  await nextTick();
  const textarea = textareaRef.value;
  if (!textarea) return;
  textarea.focus();
  const end = textarea.value.length;
  textarea.setSelectionRange(end, end);
  syncBackdropScroll();
}

watch([searchText, matchCase, wholeWord, useRegex], () => {
  refreshSearch(true);
});

watch(text, () => {
  if (findVisible.value) refreshSearch(false);
});

watch(visible, opened => {
  if (!opened) {
    findVisible.value = false;
    replaceVisible.value = false;
    matches.value = [];
  }
});

watch(fontSize, () => {
  if (showBackdrop.value) void nextTick(syncBackdropScroll);
});
</script>

<style lang="scss" scoped>
:global(.quickPromptEditorDialog) {
  display: flex;
  flex-direction: column;
  height: 80vh;
}

:global(.quickPromptEditorDialog .el-dialog__body) {
  flex: 1;
  min-height: 0;
}

.iconButton {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--el-fill-color);
    color: var(--el-text-color-primary);
  }

  &:focus-visible {
    outline: 1px solid var(--el-color-primary);
    outline-offset: -1px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }

  &.active {
    border-color: var(--el-color-primary-light-5);
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
}

.dialogHeader {
  display: flex;
  align-items: center;
  gap: 16px;

  .titleGroup {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;

    .charCount {
      font-size: 12px;
      color: var(--el-text-color-secondary);
      font-variant-numeric: tabular-nums;
    }
  }

  .headerTools {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;

    .fontZoom {
      display: flex;
      align-items: center;
      padding: 1px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 6px;

      .fontValue {
        min-width: 44px;
        height: 26px;
        padding: 0 4px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--el-text-color-regular);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        cursor: pointer;

        &:hover {
          background: var(--el-fill-color);
        }
      }
    }

    .toolDivider {
      width: 1px;
      height: 16px;
      margin: 0 8px;
      background: var(--el-border-color);
    }
  }
}

.promptEditorPanel {
  display: flex;
  flex-direction: column;
  height: 100%;

  .expandedHeader {
    display: flex;
    flex-direction: column;
    gap: 8px;

    &:has(.expandedMetaTarget:not(:empty), .expandedRefsTarget:not(:empty)) {
      margin-bottom: 12px;
    }

    .expandedMetaTarget:empty,
    .expandedRefsTarget:empty {
      display: none;
    }

    .expandedRefsTarget {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;

      :deep(> :first-child) {
        flex-shrink: 0;
      }

      :deep(> :nth-child(2)) {
        flex: 1;
        min-width: 0;
      }
    }
  }

  .expandedFooter:not(:empty) {
    margin-top: 12px;
  }

  .editorArea {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;

    .findWidget {
      position: absolute;
      top: 1px;
      right: 20px;
      z-index: 20;
      display: flex;
      gap: 2px;
      width: 470px;
      max-width: calc(100% - 40px);
      padding: 6px 8px 6px 3px;
      border: 1px solid var(--el-border-color-light);
      border-top: 0;
      border-radius: 0 0 8px 8px;
      background: var(--el-bg-color-overlay);
      box-shadow: 0 6px 16px rgb(0 0 0 / 14%);
      font-size: 13px;

      .replaceToggle {
        width: 18px;
        height: auto;
        align-self: stretch;

        svg {
          transition: transform 0.15s;
        }

        &[aria-expanded="true"] svg {
          transform: rotate(90deg);
        }
      }

      .findRows {
        display: grid;
        flex: 1;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 4px;
        align-items: center;
        min-width: 0;

        .findInput {
          display: flex;
          align-items: center;
          gap: 1px;
          height: 28px;
          padding: 0 2px 0 8px;
          border: 1px solid var(--el-border-color);
          border-radius: 5px;
          background: var(--el-fill-color-blank);

          &:focus-within {
            border-color: var(--el-color-primary);
          }

          &.invalid {
            border-color: var(--el-color-danger);
          }

          input {
            flex: 1;
            min-width: 0;
            height: 100%;
            padding: 0;
            border: 0;
            outline: 0;
            background: transparent;
            color: var(--el-text-color-primary);
            font: inherit;

            &::placeholder {
              color: var(--el-text-color-placeholder);
            }
          }

          .iconButton {
            width: 22px;
            height: 22px;
          }
        }

        .rowActions {
          display: flex;
          align-items: center;
          gap: 2px;

          .matchCount {
            min-width: 70px;
            padding: 0 6px;
            color: var(--el-text-color-secondary);
            font-size: 12px;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;

            &.noResult {
              color: var(--el-color-danger);
            }
          }

          .textButton {
            height: 26px;
            padding: 0 10px;
            border: 1px solid var(--el-border-color);
            border-radius: 5px;
            background: var(--el-fill-color-blank);
            color: var(--el-text-color-regular);
            font-size: 12px;
            white-space: nowrap;
            cursor: pointer;

            &:hover:not(:disabled) {
              border-color: var(--el-color-primary-light-5);
              color: var(--el-color-primary);
            }

            &:focus-visible {
              outline: 1px solid var(--el-color-primary);
              outline-offset: -1px;
            }

            &:disabled {
              opacity: 0.5;
              cursor: default;
            }
          }
        }
      }
    }

    .editorStage {
      --stagePadTop: 18px;
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 8px;
      background: var(--el-fill-color-blank);

      &.findOpen {
        --stagePadTop: 52px;
      }

      &.replaceOpen {
        --stagePadTop: 84px;
      }

      .wordCount {
        position: absolute;
        right: 14px;
        bottom: 8px;
        z-index: 3;
        pointer-events: none;
        user-select: none;
        font-size: 12px;
        line-height: 1.2;
        font-variant-numeric: tabular-nums;
        color: var(--el-text-color-placeholder);
      }

      .highlightBackdrop,
      .dialogTextarea {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        margin: 0;
        padding: var(--stagePadTop) 20px 18px;
        border: 0;
        font-family: inherit;
        font-size: var(--editorFontSize, 16px);
        line-height: 1.65;
        letter-spacing: normal;
        word-spacing: normal;
        white-space: pre-wrap;
        overflow-wrap: break-word;
        word-break: break-word;
        overflow-y: auto;
        overflow-x: hidden;
        scrollbar-gutter: stable;
        scrollbar-width: thin;

        &::-webkit-scrollbar {
          width: 8px;
        }
      }

      .highlightBackdrop {
        pointer-events: none;
        color: transparent;
        z-index: 1;
        scrollbar-color: transparent transparent;

        &::-webkit-scrollbar-thumb {
          background: transparent;
        }

        .backdropContent {
          min-height: 100%;

          .searchMark {
            padding: 0;
            border-radius: 2px;
            background-color: rgb(234 92 0 / 24%);
            color: transparent;

            &.current {
              background-color: rgb(255 170 60 / 78%);
            }
          }

          .trailingSpacer {
            visibility: hidden;
          }
        }
      }

      .dialogTextarea {
        position: relative;
        z-index: 2;
        outline: none;
        resize: none;
        background: transparent;
        color: var(--el-text-color-primary);

        &.hasBackdrop {
          background: transparent;
        }

        &::placeholder {
          color: var(--el-text-color-placeholder);
        }

        &:disabled {
          opacity: 0.65;
        }
      }
    }
  }
}

:global(html.dark) .promptEditorPanel .editorArea .editorStage .highlightBackdrop .backdropContent .searchMark {
  background-color: rgb(234 92 0 / 34%);

  &.current {
    background-color: rgb(158 106 3 / 88%);
  }
}
</style>
