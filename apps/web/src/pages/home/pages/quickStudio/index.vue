<template>
  <div
    class="quickStudio"
    :class="[mediaType === 'video' ? 'themeVideo' : 'themeImage', { hasHistory: history.length > 0 || pendingTasks.length > 0 }]"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop.prevent="handleDrop">
    <div class="ambientGlow" aria-hidden="true" />

    <header class="studioTopBar">
      <nav class="studioNavPill" aria-label="创作模式切换">
        <button
          type="button"
          class="studioNavItem"
          :class="{ active: mediaType === 'video' }"
          @click="emit('switchTab', 'quickVideo')">
          <icon-camera-ai :size="16" aria-hidden="true" />
          <span>视频创作</span>
        </button>
        <button
          type="button"
          class="studioNavItem"
          :class="{ active: mediaType === 'image' }"
          @click="emit('switchTab', 'quickImage')">
          <icon-photo-ai :size="16" aria-hidden="true" />
          <span>图片创作</span>
        </button>
        <button
          type="button"
          class="studioNavItem"
          @click="emit('switchTab', 'projects')">
          <icon-sitemap :size="16" aria-hidden="true" />
          <span>无限画布</span>
        </button>
      </nav>
    </header>

    <div class="studioScroll">
      <div class="studioInner">
        <section v-if="!history.length && !generating" class="heroHeader">
          <h1 class="heroTitle">
            {{ mediaType === "video" ? "用一句话，点亮你的下一帧电影画面" : "用一句话，定格你的下一张视觉大片" }}
          </h1>
          <p class="heroSubtitle">
            {{
              mediaType === "video"
                ? "支持文生视频、参考图生视频与首尾帧过渡，也可切换顶部「图片创作」或「无限画布」"
                : "支持文生图与多参考图垫图，支持批量生图，作品自动保存本地永不过期"
            }}
          </p>
        </section>

        <section
          class="composerShell"
          :class="{ dragActive }"
          aria-label="创作输入区">
          <div v-if="dragActive" class="dropOverlay" aria-hidden="true">
            <icon-upload :size="26" />
            <span>松开鼠标即可添加为{{ mediaType === "video" && videoRefMode === "frames" ? "首尾帧" : "参考图" }}</span>
          </div>

          <teleport :to="promptDialogRef?.metaTarget || 'body'" :disabled="!promptExpanded || !promptDialogRef?.metaTarget">
            <div v-if="mediaType === 'video'" :class="expandedHostClass">
              <div :class="expandedShellClass">
                <div class="composerMetaRow">
                  <div class="modeTabs" role="group" aria-label="视频参考模式">
                    <button
                      type="button"
                      class="modeTab"
                      :class="{ active: videoRefMode === 'reference' }"
                      :disabled="generating"
                      @click="videoRefMode = 'reference'">
                      参考图模式
                      <span class="tabCount">{{ refImages.length }}/9</span>
                    </button>
                    <button
                      type="button"
                      class="modeTab"
                      :class="{ active: videoRefMode === 'frames' }"
                      :disabled="generating"
                      @click="videoRefMode = 'frames'">
                      首尾帧模式
                      <span class="tabCount">{{ (firstFrame ? 1 : 0) + (lastFrame ? 1 : 0) }}/2</span>
                    </button>
                  </div>
                  <span class="metaHint">
                    {{ videoRefMode === "frames" ? "支持 PNG / JPEG / WEBP 拖拽或粘贴" : "支持图片 / 视频拖拽、粘贴或从创作记录选取" }}
                  </span>
                </div>
              </div>
            </div>
          </teleport>

          <input
            ref="refInput"
            type="file"
            accept="image/*"
            :multiple="mediaType === 'image' || videoRefMode === 'reference'"
            hidden
            :disabled="generating || uploading"
            @change="handleRefUpload" />

          <div class="composerMain">
            <teleport :to="promptDialogRef?.refsTarget || 'body'" :disabled="!promptExpanded || !promptDialogRef?.refsTarget">
              <div :class="expandedHostClass">
                <div :class="expandedShellClass">
                  <div class="uploadRail">
                    <template v-if="mediaType === 'video' && videoRefMode === 'frames'">
                      <div class="frameSlotStack">
                        <div v-if="firstFrame" class="refThumbBox frameBox">
                          <img :src="thumbSrc(firstFrame.path)" :alt="firstFrame.name" draggable="false" />
                          <span class="slotBadge">首帧</span>
                          <button type="button" class="removeChip" aria-label="移除首帧" @click="firstFrame = undefined">
                            <icon-x :size="12" />
                          </button>
                        </div>
                        <el-popover
                          v-else
                          v-model:visible="firstFrameMenuOpen"
                          trigger="click"
                          placement="bottom-start"
                          :width="210"
                          :disabled="generating || uploading"
                          popperClass="quickStudioPopover">
                          <template #reference>
                            <button
                              type="button"
                              class="uploadBox frameBox"
                              :disabled="generating || uploading">
                              <icon-upload :size="16" aria-hidden="true" />
                              <span>首帧</span>
                            </button>
                          </template>
                          <div class="uploadActionMenu">
                            <button type="button" class="uploadActionItem" @click="triggerFrameUpload('first')">
                              <icon-upload :size="15" aria-hidden="true" />
                              <span>本地上传图片</span>
                            </button>
                            <button type="button" class="uploadActionItem" @click="openQuickPicker('first')">
                              <icon-sparkles :size="15" aria-hidden="true" />
                              <span>从图片创作选择</span>
                            </button>
                          </div>
                        </el-popover>

                        <div v-if="lastFrame" class="refThumbBox frameBox">
                          <img :src="thumbSrc(lastFrame.path)" :alt="lastFrame.name" draggable="false" />
                          <span class="slotBadge">尾帧</span>
                          <button type="button" class="removeChip" aria-label="移除尾帧" @click="lastFrame = undefined">
                            <icon-x :size="12" />
                          </button>
                        </div>
                        <el-popover
                          v-else
                          v-model:visible="lastFrameMenuOpen"
                          trigger="click"
                          placement="bottom-start"
                          :width="210"
                          :disabled="generating || uploading"
                          popperClass="quickStudioPopover">
                          <template #reference>
                            <button
                              type="button"
                              class="uploadBox frameBox"
                              :disabled="generating || uploading">
                              <icon-upload :size="16" aria-hidden="true" />
                              <span>尾帧</span>
                            </button>
                          </template>
                          <div class="uploadActionMenu">
                            <button type="button" class="uploadActionItem" @click="triggerFrameUpload('last')">
                              <icon-upload :size="15" aria-hidden="true" />
                              <span>本地上传图片</span>
                            </button>
                            <button type="button" class="uploadActionItem" @click="openQuickPicker('last')">
                              <icon-sparkles :size="15" aria-hidden="true" />
                              <span>从图片创作选择</span>
                            </button>
                          </div>
                        </el-popover>
                      </div>
                    </template>

                    <template v-else>
                      <el-popover
                        v-model:visible="uploadMenuOpen"
                        trigger="click"
                        placement="bottom-start"
                        :width="232"
                        :disabled="generating || uploading"
                        popperClass="quickStudioPopover">
                        <template #reference>
                          <button
                            type="button"
                            class="uploadBox"
                            :disabled="generating || uploading">
                            <icon-upload :size="18" aria-hidden="true" />
                            <span>{{ mediaType === "video" ? "上传素材" : "参考图" }}</span>
                          </button>
                        </template>
                        <div class="uploadActionMenu">
                          <button type="button" class="uploadActionItem" @click="triggerGeneralUpload">
                            <icon-upload :size="15" aria-hidden="true" />
                            <span class="actionText">{{ mediaType === "video" ? "本地上传素材" : "本地上传图片" }}</span>
                            <span class="actionHint">{{ mediaType === "video" ? "图片·视频" : "可多选" }}</span>
                          </button>
                          <button type="button" class="uploadActionItem" @click="openQuickPicker('refs')">
                            <icon-sparkles :size="15" aria-hidden="true" />
                            <span class="actionText">{{ mediaType === "video" ? "从图片/视频创作选择" : "从图片创作选择" }}</span>
                          </button>
                        </div>
                      </el-popover>
                    </template>
                  </div>
                </div>
              </div>
            </teleport>

            <div class="promptWrap">
              <teleport :to="promptDialogRef?.refsTarget || 'body'" :disabled="!promptExpanded || !promptDialogRef?.refsTarget">
                <div v-if="(mediaType === 'image' || videoRefMode === 'reference') && refImages.length" :class="expandedHostClass">
                  <div :class="expandedShellClass">
                    <div class="refStrip">
                      <div v-for="(item, index) in refImages" :key="item.path" class="refPillThumb" :title="item.name">
                        <img
                          v-if="!failedRefThumbs[item.path]"
                          :src="thumbSrc(item.path)"
                          :alt="item.name"
                          draggable="false"
                          @error="handleRefThumbError(item)" />
                        <div v-else class="refThumbPlaceholder">
                          <icon-video v-if="refMediaType(item) === 'video'" :size="18" aria-hidden="true" />
                          <icon-photo-ai v-else :size="18" aria-hidden="true" />
                        </div>
                        <span class="refIndex">{{ refBadgeLabel(item, index) }}</span>
                        <button
                          type="button"
                          class="removeChip"
                          :aria-label="`移除参考素材 ${index + 1}`"
                          @click="refImages.splice(index, 1)">
                          <icon-x :size="11" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </teleport>

              <textarea
                ref="promptTextareaRef"
                v-model="prompt"
                class="promptTextarea"
                :rows="4"
                :disabled="generating"
                :placeholder="promptPlaceholder"
                @paste="handlePaste"
                @keydown.meta.enter.prevent="submitGeneration"
                @keydown.ctrl.enter.prevent="submitGeneration" />

              <button
                type="button"
                class="expandPromptButton"
                title="展开编辑提示词"
                aria-label="展开编辑提示词"
                @click="promptExpanded = true">
                <icon-arrows-maximize :size="15" />
              </button>
              <span v-if="prompt.length" class="wordCount" aria-live="polite">{{ prompt.length }} 字</span>
            </div>
          </div>

          <teleport :to="promptDialogRef?.footerTarget || 'body'" :disabled="!promptExpanded || !promptDialogRef?.footerTarget">
            <div :class="expandedHostClass">
              <div :class="expandedShellClass">
                <div class="composerToolbar">
            <div class="toolbarLeft">
              <el-popover
                v-model:visible="modelPopoverOpen"
                trigger="click"
                placement="bottom-start"
                :width="320"
                popperClass="quickStudioPopover">
                <template #reference>
                  <button type="button" class="pillControl modelPill" :disabled="generating">
                    <modelIcon v-if="selectedModel" :model="selectedModel.modelId" :src="selectedModel.icon" :size="15" />
                    <icon-sparkles v-else :size="15" aria-hidden="true" />
                    <span class="pillText">{{ selectedModel?.label || (mediaType === "image" ? "选择图片模型" : "选择视频模型") }}</span>
                    <icon-chevron-down :size="14" class="pillChevron" aria-hidden="true" />
                  </button>
                </template>
                <div class="modelPickerPanel">
                  <el-input
                    v-model="modelSearch"
                    size="small"
                    clearable
                    placeholder="搜索模型…"
                    class="modelSearchInput" />
                  <div class="modelListScroll">
                    <div v-if="!filteredModelGroups.length" class="popoverEmpty">
                      {{ mediaType === "image" ? "请先在设置中添加图片模型" : "请先在设置中添加视频模型" }}
                    </div>
                    <div v-for="group in filteredModelGroups" :key="group.id" class="modelGroupBlock">
                      <div class="modelGroupTitle">{{ group.label }}</div>
                      <button
                        v-for="item in group.models"
                        :key="item.modelId"
                        type="button"
                        class="modelChoiceRow"
                        :class="{ active: getNodeModelKey(item) === modelKey }"
                        @click="pickModel(getNodeModelKey(item))">
                        <modelIcon :model="item.modelId" :src="item.icon" :size="16" />
                        <modelLabel class="modelChoiceLabel" :label="item.label" :providerId="item.providerId" :tags="item.tags" />
                        <icon-check v-if="getNodeModelKey(item) === modelKey" :size="15" class="choiceCheck" />
                      </button>
                    </div>
                  </div>
                </div>
              </el-popover>

              <el-popover
                v-if="activeRatioOptions.length"
                v-model:visible="ratioPopoverOpen"
                trigger="click"
                placement="bottom-start"
                :width="316"
                popperClass="quickStudioPopover">
                <template #reference>
                  <button type="button" class="pillControl" :disabled="generating" title="画面比例">
                    <span class="miniRatioFrame" :style="miniRatioStyle(ratio)" aria-hidden="true" />
                    <span>{{ ratio }}</span>
                  </button>
                </template>
                <div class="ratioPopoverBody">
                  <div class="popoverTitle">画面比例</div>
                  <div class="ratioGrid">
                    <button
                      v-for="item in activeRatioOptions"
                      :key="item"
                      type="button"
                      class="ratioCard"
                      :class="{ active: ratio === item }"
                      @click="pickRatio(item)">
                      <span class="ratioShapeBox" aria-hidden="true">
                        <span class="ratioShape" :style="ratioStyle(item)" />
                      </span>
                      <span class="ratioText">{{ item }}</span>
                      <span class="ratioDir">{{ ratioOrientation(item) }}</span>
                    </button>
                  </div>
                </div>
              </el-popover>

              <template v-if="mediaType === 'image'">
                <div class="segmentedPill" role="group" aria-label="生成张数">
                  <icon-stack2 :size="14" class="segIcon" aria-hidden="true" />
                  <button
                    v-for="n in [1, 2, 3, 4]"
                    :key="n"
                    type="button"
                    class="segOption"
                    :class="{ active: imageCount === n }"
                    :disabled="generating"
                    @click="imageCount = n">
                    {{ n }}张
                  </button>
                </div>

                <el-popover
                  v-if="imageSizeOptions.length > 1"
                  v-model:visible="sizePopoverOpen"
                  trigger="click"
                  placement="bottom-start"
                  :width="180"
                  popperClass="quickStudioPopover">
                  <template #reference>
                    <button type="button" class="pillControl" :disabled="generating" title="清晰度">
                      <icon-adjustments-horizontal :size="14" aria-hidden="true" />
                      <span>{{ imageSize }}</span>
                    </button>
                  </template>
                  <div class="simpleOptionList">
                    <button
                      v-for="item in imageSizeOptions"
                      :key="item"
                      type="button"
                      class="simpleOptionRow"
                      :class="{ active: imageSize === item }"
                      @click="imageSize = item; sizePopoverOpen = false">
                      <span>{{ item }}</span>
                      <icon-check v-if="imageSize === item" :size="14" />
                    </button>
                  </div>
                </el-popover>
              </template>

              <template v-else>
                <el-popover
                  v-if="videoDurationOptions.length"
                  v-model:visible="durationPopoverOpen"
                  trigger="click"
                  placement="bottom-start"
                  :width="180"
                  popperClass="quickStudioPopover">
                  <template #reference>
                    <button type="button" class="pillControl" :disabled="generating" title="视频时长">
                      <icon-clock :size="14" class="durationIcon" aria-hidden="true" />
                      <span>{{ videoDuration }}s</span>
                    </button>
                  </template>
                  <div class="simpleOptionList">
                    <button
                      v-for="sec in videoDurationOptions"
                      :key="sec"
                      type="button"
                      class="simpleOptionRow"
                      :class="{ active: videoDuration === sec }"
                      @click="videoDuration = sec; durationPopoverOpen = false">
                      <span>{{ sec }} 秒</span>
                      <icon-check v-if="videoDuration === sec" :size="14" />
                    </button>
                  </div>
                </el-popover>

                <el-popover
                  v-if="videoResolutionOptions.length"
                  v-model:visible="resolutionPopoverOpen"
                  trigger="click"
                  placement="bottom-start"
                  :width="180"
                  popperClass="quickStudioPopover">
                  <template #reference>
                    <button type="button" class="pillControl" :disabled="generating" title="视频清晰度">
                      <span>{{ videoResolution }}</span>
                    </button>
                  </template>
                  <div class="simpleOptionList">
                    <button
                      v-for="res in videoResolutionOptions"
                      :key="res"
                      type="button"
                      class="simpleOptionRow"
                      :class="{ active: videoResolution === res }"
                      @click="videoResolution = res; resolutionPopoverOpen = false">
                      <span>{{ res }}</span>
                      <icon-check v-if="videoResolution === res" :size="14" />
                    </button>
                  </div>
                </el-popover>
              </template>
            </div>

            <div class="toolbarRight">
              <span v-if="priceQuote" class="priceBadge" :title="priceQuote.tips">
                预计 {{ priceQuote.price }}
              </span>

              <button
                v-if="generating"
                type="button"
                class="submitPill stopping"
                :disabled="submitting || cancellingAll"
                @click="cancelGeneration">
                <icon-player-stop-filled :size="15" aria-hidden="true" />
                <span>{{ activePendingTasks.length > 1 ? "停止全部" : "停止" }} · {{ formattedElapsed }}</span>
              </button>

              <button
                v-else
                type="button"
                class="submitPill"
                :disabled="!canSubmit"
                @click="submitGeneration">
                <icon-sparkles :size="16" aria-hidden="true" />
                <span>{{ submitLabel }}</span>
              </button>
            </div>
          </div>
              </div>
            </div>
          </teleport>
        </section>

        <section v-if="showPresets" class="presetsSection" aria-label="灵感试拍">
          <div class="presetsHeading">
            <icon-sparkles :size="14" aria-hidden="true" />
            <span>灵感试拍 · 点击直接填入上方创作框</span>
          </div>
          <div class="presetsGrid">
            <button
              v-for="preset in activePresets"
              :key="preset.title"
              type="button"
              class="presetCard"
              @click="applyPreset(preset)">
              <div class="presetCardHead">
                <span class="presetTitle">{{ preset.title }}</span>
                <span class="presetTag">{{ preset.tag }} · {{ preset.ratio }}</span>
              </div>
              <p class="presetDesc">{{ preset.prompt }}</p>
            </button>
          </div>
        </section>

        <section v-if="history.length || generating || pendingTasks.length" class="librarySection" aria-label="本地作品库">
          <header class="libraryHeader">
            <div class="libraryTitle">
              <span>{{ mediaType === "image" ? "本地图片作品库" : "本地视频作品库" }}</span>
              <span class="libraryMeta">（共 {{ history.length }} {{ mediaType === "image" ? "组" : "条" }}<template v-if="activePendingTasks.length">，{{ activePendingTasks.length }} 个生成中</template><template v-if="interruptedCount">，{{ interruptedCount }} 个待恢复</template>，已自动转存永不过期）</span>
            </div>
            <div class="libraryActions">
              <button type="button" class="ghostAction" @click="presetsExpanded = !presetsExpanded">
                <icon-sparkles :size="14" aria-hidden="true" />
                <span>{{ presetsExpanded ? "收起灵感" : "灵感试拍" }}</span>
              </button>
              <button type="button" class="ghostAction" :disabled="historyLoading" @click="refreshHistory">
                <icon-refresh :size="14" :class="{ spinIcon: historyLoading }" aria-hidden="true" />
                <span>刷新</span>
              </button>
            </div>
          </header>

          <div class="worksGrid">
            <article v-for="task in pendingTasks" :key="task.taskId" class="workCard pendingCard">
              <div class="workStage pendingStage" :class="{ interruptedStage: !!taskInterrupted[task.taskId] }">
                <div v-if="taskInterrupted[task.taskId]" class="pendingPulse interruptedPulse">
                  <span class="interruptedTitle">任务中断 · 可继续拉回</span>
                  <p class="interruptedReason" :title="taskInterrupted[task.taskId]">{{ taskInterrupted[task.taskId] }}</p>
                  <button
                    type="button"
                    class="resumeTaskButton"
                    :disabled="resumingIds.has(task.taskId)"
                    @click="resumeSingleTask(task.taskId)">
                    <icon-refresh :size="14" :class="{ spinIcon: resumingIds.has(task.taskId) }" aria-hidden="true" />
                    <span>{{ resumingIds.has(task.taskId) ? "恢复中…" : "继续拉回成片" }}</span>
                  </button>
                </div>
                <div v-else class="pendingPulse">
                  <span v-if="taskProgressPercent(task) !== undefined" class="pendingPercent">{{ taskProgressPercent(task) }}%</span>
                  <icon-loader2 v-else class="spinIcon" :size="26" aria-hidden="true" />
                  <div v-if="taskProgressPercent(task) !== undefined" class="pendingProgressTrack" role="progressbar" :aria-valuenow="taskProgressPercent(task)" aria-valuemin="0" aria-valuemax="100">
                    <div class="pendingProgressFill" :style="{ width: `${taskProgressPercent(task)}%` }" />
                  </div>
                  <span class="pendingStageLabel">{{ taskStageLabel(task) }}</span>
                  <span class="pendingTimer">{{ formatTaskElapsed(task) }}</span>
                </div>
                <span v-if="task.ratio" class="stageRatioBadge">{{ task.ratio }}</span>
              </div>
              <div class="workBody">
                <div class="workTitleRow">
                  <span class="workTitleText">{{ taskInterrupted[task.taskId] ? "已中断（可无损恢复）" : taskStageHeadline(task) }}</span>
                </div>
                <p class="workPrompt" :title="task.prompt">{{ task.prompt }}</p>
                <div class="workFoot">
                  <span class="workModelChip" :title="task.modelLabel">{{ task.modelLabel }}</span>
                  <div class="workActions">
                    <span class="workPendingTip">{{ taskInterrupted[task.taskId] ? "可恢复" : taskProgressPercent(task) !== undefined ? `${taskProgressPercent(task)}%` : taskStageLabel(task) }}</span>
                    <button
                      type="button"
                      class="iconActionButton danger"
                      :title="taskInterrupted[task.taskId] ? '移除该中断记录' : '停止该任务'"
                      :aria-label="taskInterrupted[task.taskId] ? '移除该中断记录' : '停止该任务'"
                      :disabled="cancellingIds.has(task.taskId)"
                      @click="cancelSingleTask(task.taskId)">
                      <icon-player-stop-filled :size="13" />
                    </button>
                  </div>
                </div>
              </div>
            </article>

            <article v-for="(item, index) in history" :key="item.id" class="workCard">
              <div class="workStage" @click="openPreview(item)">
                <img
                  v-if="mediaType === 'image'"
                  :src="thumbSrc(item.path, 512)"
                  :alt="item.prompt"
                  loading="lazy"
                  draggable="false"
                  @error="($event.target as HTMLImageElement).src = originalSrc(item.path)" />
                <div v-else class="videoStageBox">
                  <img
                    :src="thumbSrc(item.path, 512)"
                    :alt="item.prompt"
                    loading="lazy"
                    draggable="false"
                    @error="($event.target as HTMLImageElement).style.display = 'none'" />
                  <span class="playOverlay" aria-hidden="true">
                    <icon-player-play :size="22" fill="currentColor" />
                  </span>
                </div>

                <span v-if="item.ratio" class="stageRatioBadge">{{ item.ratio }}</span>
                <span v-if="mediaType === 'video' && item.duration" class="stageDurationBadge">{{ item.duration }}s</span>
              </div>

              <div class="workBody">
                <div class="workTitleRow">
                  <input
                    v-if="editingTitleId === item.id"
                    ref="titleInputRef"
                    v-model="editingTitleText"
                    type="text"
                    class="titleEditInput"
                    maxlength="60"
                    @blur="commitTitleEdit(item)"
                    @keydown.enter.prevent="commitTitleEdit(item)"
                    @keydown.esc.prevent="cancelTitleEdit" />
                  <template v-else>
                    <span class="workTitleText" :title="displayTitle(item, index)">{{ displayTitle(item, index) }}</span>
                    <button
                      type="button"
                      class="inlineEditButton"
                      title="重命名作品"
                      aria-label="重命名作品"
                      @click.stop="startTitleEdit(item, index)">
                      <icon-pencil :size="13" />
                    </button>
                  </template>
                </div>

                <p class="workPrompt" :title="item.prompt">{{ item.prompt }}</p>

                <div class="workFoot">
                  <span class="workModelChip" :title="item.modelLabel">{{ item.modelLabel }}</span>
                  <div class="workActions">
                    <button
                      type="button"
                      class="iconActionButton"
                      title="复用提示词与参数"
                      aria-label="复用提示词与参数"
                      @click="reuseItem(item)">
                      <icon-sparkles :size="15" />
                    </button>
                    <button
                      type="button"
                      class="iconActionButton"
                      title="下载原文件"
                      aria-label="下载原文件"
                      @click="downloadItem(item, index)">
                      <icon-download :size="15" />
                    </button>
                    <button
                      type="button"
                      class="iconActionButton danger"
                      title="删除作品"
                      aria-label="删除作品"
                      @click="deleteItem(item)">
                      <icon-trash :size="15" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>
    </div>

    <el-image-viewer
      v-if="previewImageUrl"
      :urlList="[previewImageUrl]"
      teleported
      @close="previewImageUrl = ''" />

    <el-dialog
      v-model="previewVideoVisible"
      :title="previewVideoItem?.title || previewVideoItem?.modelLabel || '视频预览'"
      width="min(920px, calc(100vw - 32px))"
      alignCenter
      appendToBody
      destroyOnClose>
      <div v-if="previewVideoItem" class="videoDialogContent">
        <videoPlayer
          :src="originalSrc(previewVideoItem.path)"
          :label="previewVideoItem.title || previewVideoItem.prompt.slice(0, 40) || '视频预览'" />
      </div>
    </el-dialog>

    <el-dialog
      :modelValue="!!quickPickerTarget"
      class="quickStudioPickerDialog"
      :title="quickPickerTitle"
      width="min(1080px, 88vw)"
      alignCenter
      appendToBody
      destroyOnClose
      @update:modelValue="quickPickerTarget = null">
      <quickStudioPicker
        :visible="!!quickPickerTarget"
        :mediaTypes="quickPickerMediaTypes"
        :multiple="quickPickerMultiple"
        :confirmText="quickPickerConfirmText"
        @confirm="handleQuickPickerConfirm"
        @cancel="quickPickerTarget = null" />
    </el-dialog>
    <promptEditorDialog
      ref="promptDialogRef"
      v-model="promptExpanded"
      v-model:text="prompt"
      :placeholder="promptPlaceholder"
      :disabled="generating"
      @submit="submitGeneration"
      @paste="handlePaste"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
      @closed="promptTextareaRef?.focus()" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { ElMessage } from "element-plus";
import {
  IconAdjustmentsHorizontal,
  IconArrowsMaximize,
  IconCameraAi,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconDownload,
  IconLoader2,
  IconPencil,
  IconPhotoAi,
  IconPlayerPlay,
  IconPlayerStopFilled,
  IconRefresh,
  IconSitemap,
  IconSparkles,
  IconStack2,
  IconTrash,
  IconUpload,
  IconVideo,
  IconX,
} from "@tabler/icons-vue";
import { modelIcon } from "@toonflow/model-icons";
import modelLabel from "@toonflow/node-shared/modelLabel";
import { groupNodeModels } from "@toonflow/node-shared/groupNodeModels";
import { findNodeModel, getNodeModelIdentity, getNodeModelKey, readNodeModels, type NodeMediaModel } from "@toonflow/nodes-scaffold/nodeAi";
import { defaultModels } from "@/stores/settings";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import videoPlayer from "@/components/videoPlayer.vue";
import quickStudioPicker from "./quickStudioPicker.vue";
import promptEditorDialog from "./promptEditorDialog.vue";
import {
  cancelQuickMediaTasks,
  ensureQuickStudioDirectory,
  loadQuickHistory,
  loadQuickPendingTasks,
  queryQuickMediaTaskStatus,
  queryQuickPrice,
  saveQuickHistory,
  saveQuickPendingTasks,
  startQuickMediaTask,
  uploadQuickReference,
  type QuickHistoryItem,
  type QuickMediaType,
  type QuickPendingTask,
  type QuickPriceQuote,
  type QuickReferenceFile,
} from "./quickStudioStore";

type PromptPreset = {
  title: string;
  tag: string;
  ratio: string;
  prompt: string;
};

const videoPresets: PromptPreset[] = [
  {
    title: "雨夜车站 · 胶片推进",
    tag: "电影感",
    ratio: "16:9",
    prompt: "黄昏细雨中的老式火车站站台，穿蓝色透明雨衣的年轻人站在暖黄色时钟下抬头凝望，潮湿地面倒映霓虹灯光，35mm 胶片质感，缓推镜头，浅景深",
  },
  {
    title: "水墨云海 · 航拍穿云",
    tag: "东方美学",
    ratio: "16:9",
    prompt: "清晨群山之间翻涌的金色云海，航拍镜头贴着松林与绝壁高速掠过，远方古亭在薄雾中若隐若现，柔和丁达尔光线穿过云层，史诗级宽银幕",
  },
  {
    title: "霓虹机甲 · 竖屏特写",
    tag: "赛博竖屏",
    ratio: "9:16",
    prompt: "赛博朋克雨夜街头，一只精密的半透明机械猫跃上发光招牌，霓虹青紫色光线在金属外壳上流动，浅景深慢动作特写，雨滴在镜头前飞溅",
  },
  {
    title: "静谧茶室 · 微距光影",
    tag: "治愈系",
    ratio: "1:1",
    prompt: "午后阳光斜照在原木茶桌上，白瓷壶缓缓倾倒出琥珀色茶汤，细腻的热气在光柱中升腾翻卷，微距慢动作，极简高级静物摄影质感",
  },
];

const imagePresets: PromptPreset[] = [
  {
    title: "角色四宫格 · 设定参考",
    tag: "角色设计",
    ratio: "16:9",
    prompt: "16:9, 2x2 four-panel character turnaround reference sheet on a clean neutral studio backdrop, young East Asian woman in minimalist knitwear, natural soft lighting, consistent facial features across front, side, full body front and back views",
  },
  {
    title: "院线电影 · 黄金时刻",
    tag: "电影剧照",
    ratio: "16:9",
    prompt: "35mm 华语院线电影实拍质感，宽银幕特写镜头，清晨柔和温暖的金色斜阳透过古建筑窗棂洒在木质长桌的古画卷轴上，空气中微尘漂浮，浅景深胶片颗粒",
  },
  {
    title: "东方奇幻 · 云端古阁",
    tag: "概念插画",
    ratio: "3:4",
    prompt: "云雾缭绕的悬崖之巅矗立着飞檐青瓦古阁，朱红灯笼在暮色中散发暖光，仙鹤掠过瀑布与松林，细腻厚涂国风概念原画，宏大构图，电影级体积光",
  },
  {
    title: "极简静物 · 玻璃光影",
    tag: "商业摄影",
    ratio: "1:1",
    prompt: "高级杂志静物摄影，磨砂琥珀色香水瓶立于浅灰水波纹石材台面，午后硬朗日光穿过透明棱镜投射出柔和折射光斑，极简构图，超清微距细节",
  },
];

const props = defineProps<{ mediaType: QuickMediaType; active?: boolean }>();
const emit = defineEmits<{ (event: "switchTab", section: string): void }>();

const fallbackImageRatios = ["16:9", "9:16", "4:3", "3:4", "1:1", "3:2", "2:3"];
const studioDirectory = ref("");
const models = shallowRef<NodeMediaModel[]>([]);
const modelsLoading = ref(false);
const modelKey = ref("");
const modelSearch = ref("");
const modelPopoverOpen = ref(false);
const ratioPopoverOpen = ref(false);
const sizePopoverOpen = ref(false);
const durationPopoverOpen = ref(false);
const resolutionPopoverOpen = ref(false);

const prompt = ref("");
const promptExpanded = ref(false);
const promptTextareaRef = ref<HTMLTextAreaElement>();
const promptDialogRef = ref<InstanceType<typeof promptEditorDialog>>();
const promptPlaceholder = computed(() =>
  props.mediaType === "video"
    ? "描述你想生成的视频画面、运镜与氛围… 支持拖拽/粘贴参考图，⌘/Ctrl + Enter 发送"
    : "描述你想生成的图片画面、主体风格、光线构图… 支持拖拽/粘贴参考图垫图，⌘/Ctrl + Enter 发送",
);
const isPromptTeleported = computed(() => promptExpanded.value && !!promptDialogRef.value?.footerTarget);
const expandedHostClass = computed(() =>
  isPromptTeleported.value ? ["quickStudio", "expandedComposerHost", { themeVideo: props.mediaType === "video" }] : "teleportPassThrough",
);
const expandedShellClass = computed(() =>
  isPromptTeleported.value ? ["composerShell", "expandedComposerShell"] : "teleportPassThrough",
);
const ratio = ref(props.mediaType === "image" ? "1:1" : "16:9");
const imageSize = ref("2K");
const imageCount = ref(1);
const videoResolution = ref("720p");
const videoDuration = ref(5);
const videoRefMode = ref<"reference" | "frames">("reference");
const refImages = ref<QuickReferenceFile[]>([]);
const firstFrame = ref<QuickReferenceFile>();
const lastFrame = ref<QuickReferenceFile>();
const uploadTarget = ref<"refs" | "first" | "last">("refs");
const uploadMenuOpen = ref(false);
const firstFrameMenuOpen = ref(false);
const lastFrameMenuOpen = ref(false);
const quickPickerTarget = ref<"refs" | "first" | "last" | null>(null);
const failedRefThumbs = ref<Record<string, boolean>>({});
const refInput = ref<HTMLInputElement>();
const uploading = ref(false);
const dragActive = ref(false);

const history = ref<QuickHistoryItem[]>([]);
const pendingTasks = ref<QuickPendingTask[]>([]);
const historyLoading = ref(false);
const presetsExpanded = ref(false);
const submitting = ref(false);
const cancellingIds = ref(new Set<string>());
const resumingIds = ref(new Set<string>());
const cancellingAll = ref(false);
const nowTick = ref(Date.now());
const taskStartedAt = ref<Record<string, number>>({});
const taskProgress = ref<Record<string, { progress?: number; stage?: string }>>({});
const taskInterrupted = ref<Record<string, string>>({});
const activePendingTasks = computed(() => pendingTasks.value.filter(task => !taskInterrupted.value[task.taskId]));
const interruptedCount = computed(() => pendingTasks.value.length - activePendingTasks.value.length);
const generating = computed(() => submitting.value || activePendingTasks.value.length > 0);
const priceQuote = ref<QuickPriceQuote | null>(null);
const previewImageUrl = ref("");
const previewVideoVisible = ref(false);
const previewVideoItem = ref<QuickHistoryItem>();

const editingTitleId = ref<string | null>(null);
const editingTitleText = ref("");
const titleInputRef = ref<HTMLInputElement | HTMLInputElement[]>();

let pollController: AbortController | undefined;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let polling = false;
let unmounted = false;
let priceController: AbortController | undefined;
let elapsedTimer: ReturnType<typeof setInterval> | undefined;
let dragDepth = 0;

const modelGroups = computed(() => groupNodeModels(models.value));
const filteredModelGroups = computed(() => {
  const kw = modelSearch.value.trim().toLowerCase();
  if (!kw) return modelGroups.value;
  return modelGroups.value
    .map(group => ({
      ...group,
      models: group.models.filter(
        item =>
          item.label.toLowerCase().includes(kw) ||
          item.modelId.toLowerCase().includes(kw) ||
          group.label.toLowerCase().includes(kw),
      ),
    }))
    .filter(group => group.models.length > 0);
});

const selectedModel = computed(() => (modelKey.value ? findNodeModel(models.value, modelKey.value) : undefined));

const imageSizeOptions = computed(() =>
  selectedModel.value?.imageSizes?.length ? selectedModel.value.imageSizes : ["2K"],
);

const imageRatioOptions = computed(() => {
  if (!selectedModel.value) return fallbackImageRatios;
  const raw = selectedModel.value.imageRatios?.length
    ? selectedModel.value.imageRatios
    : (selectedModel.value as { ratio?: unknown }).ratio;
  if (Array.isArray(raw)) {
    const list = raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    if (list.length) return list;
  }
  return fallbackImageRatios;
});

const videoResolutionOptions = computed(() => {
  const map = selectedModel.value?.durationResolutionMap;
  if (!map?.length) return [];
  const set = new Set<string>();
  for (const item of map) for (const r of item.resolution ?? []) if (r) set.add(r);
  return [...set];
});

const videoDurationOptions = computed(() => {
  const map = selectedModel.value?.durationResolutionMap;
  if (!map?.length) return [];
  const set = new Set<number>();
  for (const item of map) {
    if (videoResolution.value && item.resolution?.length && !item.resolution.includes(videoResolution.value)) continue;
    for (const d of item.duration ?? []) if (typeof d === "number" && d > 0) set.add(d);
  }
  return [...set].sort((a, b) => a - b);
});

const videoRatioOptions = computed(() => {
  const map = selectedModel.value?.durationResolutionMap;
  if (!map?.length) return [];
  const set = new Set<string>();
  for (const item of map) {
    if (videoResolution.value && item.resolution?.length && !item.resolution.includes(videoResolution.value)) continue;
    for (const r of item.ratio ?? []) if (r) set.add(r);
  }
  return [...set];
});

const activeRatioOptions = computed(() => (props.mediaType === "image" ? imageRatioOptions.value : videoRatioOptions.value));
const activePresets = computed(() => (props.mediaType === "image" ? imagePresets : videoPresets));
const showPresets = computed(() => (!history.value.length && !generating.value) || presetsExpanded.value);

const canSubmit = computed(() => !!selectedModel.value && !!prompt.value.trim() && !generating.value && !uploading.value);

const submitLabel = computed(() => {
  if (props.mediaType === "image") {
    return imageCount.value > 1 ? `立即生图 · ${imageCount.value}张` : "立即生图";
  }
  return priceQuote.value?.price ? `立即生成 · ${priceQuote.value.price}` : "立即生成";
});

function formatDurationClock(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, "0");
  const ss = String(safe % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function formatTaskElapsed(task: QuickPendingTask) {
  const startedAt = taskStartedAt.value[task.taskId] ?? task.createdAt;
  return formatDurationClock((nowTick.value - startedAt) / 1000);
}

function taskProgressPercent(task: QuickPendingTask): number | undefined {
  return taskProgress.value[task.taskId]?.progress;
}

function taskStageLabel(task: QuickPendingTask): string {
  return taskProgress.value[task.taskId]?.stage || (props.mediaType === "image" ? "模型绘图中" : "生成中");
}

function taskStageHeadline(task: QuickPendingTask): string {
  const stage = taskStageLabel(task);
  const percent = taskProgressPercent(task);
  return percent !== undefined ? `${stage} · ${percent}%` : `${stage}…`;
}

const formattedElapsed = computed(() => {
  if (!activePendingTasks.value.length) return "00:00";
  const earliest = Math.min(...activePendingTasks.value.map(task => taskStartedAt.value[task.taskId] ?? task.createdAt));
  return formatDurationClock((nowTick.value - earliest) / 1000);
});

function parseRatio(value: string) {
  const [w = 1, h = 1] = value.split(":").map(Number);
  return w > 0 && h > 0 ? { width: w, height: h } : { width: 1, height: 1 };
}

function ratioStyle(value: string) {
  const { width, height } = parseRatio(value);
  return {
    width: `${Math.max(8, Math.round(16 * Math.min(width / height, 1)))}px`,
    height: `${Math.max(8, Math.round(16 * Math.min(height / width, 1)))}px`,
  };
}

function miniRatioStyle(value: string) {
  const { width, height } = parseRatio(value);
  return {
    width: `${Math.max(7, Math.round(13 * Math.min(width / height, 1)))}px`,
    height: `${Math.max(7, Math.round(13 * Math.min(height / width, 1)))}px`,
  };
}

function ratioOrientation(value: string) {
  const { width, height } = parseRatio(value);
  if (Math.abs(width - height) < 0.001) return "方形";
  return width > height ? "横版" : "竖版";
}

function displayTitle(item: QuickHistoryItem, index: number) {
  if (item.title?.trim()) return item.title.trim();
  const seq = String(Math.max(1, history.value.length - index)).padStart(2, "0");
  return props.mediaType === "image" ? `画稿 ${seq} · 图片生成` : `片花 ${seq} · 视频生成`;
}

function originalSrc(path: string) {
  if (!studioDirectory.value) return "";
  return new URL(
    `/api/workspaces/files/read?${new URLSearchParams({ directory: studioDirectory.value, path })}`,
    window.location.origin,
  ).href;
}

function thumbSrc(path: string, size = 256) {
  if (!studioDirectory.value) return "";
  return new URL(
    `/api/workspaces/files/read?${new URLSearchParams({ directory: studioDirectory.value, path, thumbnail: String(size) })}`,
    window.location.origin,
  ).href;
}

function applyDefaultsForSelectedModel(preferGlobalDefaults = false) {
  if (!selectedModel.value) return;
  if (props.mediaType === "image") {
    if (!imageSizeOptions.value.includes(imageSize.value)) imageSize.value = imageSizeOptions.value[0]!;
    const wantedRatio = preferGlobalDefaults && defaultModels.value.imageRatio ? defaultModels.value.imageRatio : ratio.value;
    ratio.value = imageRatioOptions.value.includes(wantedRatio) ? wantedRatio : imageRatioOptions.value[0]!;
  } else {
    const wantedRes = preferGlobalDefaults && defaultModels.value.videoResolution ? defaultModels.value.videoResolution : videoResolution.value;
    if (videoResolutionOptions.value.length) {
      videoResolution.value = videoResolutionOptions.value.includes(wantedRes) ? wantedRes : videoResolutionOptions.value[0]!;
    }
    const configuredDuration = defaultModels.value.videoDuration;
    if (videoDurationOptions.value.length) {
      if (configuredDuration === "max") {
        videoDuration.value = videoDurationOptions.value[videoDurationOptions.value.length - 1]!;
      } else {
        const wantedDur = preferGlobalDefaults && typeof configuredDuration === "number" ? configuredDuration : videoDuration.value;
        videoDuration.value = videoDurationOptions.value.includes(wantedDur) ? wantedDur : videoDurationOptions.value[0]!;
      }
    }
    const wantedRatio = preferGlobalDefaults && defaultModels.value.videoRatio ? defaultModels.value.videoRatio : ratio.value;
    if (videoRatioOptions.value.length) {
      ratio.value = videoRatioOptions.value.includes(wantedRatio) ? wantedRatio : videoRatioOptions.value[0]!;
    }
  }
}

function pickModel(value: string) {
  modelKey.value = value;
  modelPopoverOpen.value = false;
  applyDefaultsForSelectedModel(false);
}

function pickRatio(value: string) {
  ratio.value = value;
  ratioPopoverOpen.value = false;
}

function applyPreset(preset: PromptPreset) {
  prompt.value = preset.prompt;
  if (activeRatioOptions.value.includes(preset.ratio)) {
    ratio.value = preset.ratio;
  }
  ElMessage.success(`已填入灵感「${preset.title}」`);
}

watch(videoResolution, () => {
  if (props.mediaType !== "video") return;
  if (videoDurationOptions.value.length) {
    if (defaultModels.value.videoDuration === "max") {
      videoDuration.value = videoDurationOptions.value[videoDurationOptions.value.length - 1]!;
    } else if (!videoDurationOptions.value.includes(videoDuration.value)) {
      videoDuration.value = videoDurationOptions.value[0]!;
    }
  }
  if (videoRatioOptions.value.length && !videoRatioOptions.value.includes(ratio.value)) {
    ratio.value = videoRatioOptions.value[0]!;
  }
});

async function loadModels() {
  modelsLoading.value = true;
  try {
    const all = (await readNodeModels("media")) as NodeMediaModel[];
    models.value = all.filter(item => item.type === props.mediaType);
    if (!selectedModel.value) {
      const configuredKey = props.mediaType === "image" ? defaultModels.value.image : defaultModels.value.video;
      const preferred = configuredKey ? findNodeModel(models.value, configuredKey) : undefined;
      const choice = preferred ?? modelGroups.value[0]?.models[0];
      if (choice) {
        modelKey.value = getNodeModelKey(choice);
        applyDefaultsForSelectedModel(true);
      }
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取模型列表失败");
  } finally {
    modelsLoading.value = false;
  }
}

async function refreshHistory() {
  historyLoading.value = true;
  try {
    const dir = await ensureQuickStudioDirectory();
    if (unmounted) return;
    studioDirectory.value = dir;
    const [loadedHistory, loadedPending] = await Promise.all([
      loadQuickHistory(dir, props.mediaType),
      loadQuickPendingTasks(dir, props.mediaType),
    ]);
    if (unmounted) return;
    history.value = loadedHistory;
    // 保留本页刚提交但尚未轮询完的新任务，同时补入磁盘上的未完成任务。
    const mergedPending = new Map<string, QuickPendingTask>();
    for (const task of pendingTasks.value) mergedPending.set(task.taskId, task);
    for (const task of loadedPending) {
      if (!mergedPending.has(task.taskId)) mergedPending.set(task.taskId, task);
    }
    pendingTasks.value = [...mergedPending.values()].sort((a, b) => b.createdAt - a.createdAt);
    if (pendingTasks.value.length) {
      ensureTicker();
      void pollPendingTasks(true);
    } else {
      stopTicker();
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取生成记录失败");
  } finally {
    historyLoading.value = false;
  }
}

function buildRequestPayload(includeDirectory = true) {
  const choice = selectedModel.value;
  if (!choice) return undefined;
  const identity = getNodeModelIdentity(choice);
  const base: Record<string, unknown> = {
    mediaType: props.mediaType,
    providerId: identity.providerId,
    modelId: identity.modelId,
    prompt: prompt.value.trim(),
    outputDirectory: props.mediaType === "image" ? "images" : "videos",
  };
  if (includeDirectory && studioDirectory.value) base.directory = studioDirectory.value;

  if (props.mediaType === "image") {
    if (ratio.value) base.ratio = ratio.value;
    if (imageSize.value) base.size = imageSize.value;
    const images = refImages.value
      .filter(item => refMediaType(item) === "image")
      .map(item => ({ path: item.path, mimeType: item.mimeType }));
    if (images.length) base.images = images;
  } else {
    if (ratio.value) base.ratio = ratio.value;
    if (videoResolution.value) base.resolution = videoResolution.value;
    if (videoDuration.value) base.duration = videoDuration.value;
    if (videoRefMode.value === "frames") {
      if (firstFrame.value) base.firstFrame = { path: firstFrame.value.path, mimeType: firstFrame.value.mimeType };
      if (lastFrame.value) base.lastFrame = { path: lastFrame.value.path, mimeType: lastFrame.value.mimeType };
    } else if (refImages.value.length) {
      const images: Array<{ path: string; mimeType: string }> = [];
      const videos: Array<{ path: string; mimeType: string }> = [];
      const referenceOrder: Array<{ type: "image" | "video"; index: number }> = [];
      for (const item of refImages.value) {
        if (refMediaType(item) === "video") {
          const index = videos.push({ path: item.path, mimeType: item.mimeType }) - 1;
          referenceOrder.push({ type: "video", index });
        } else {
          const index = images.push({ path: item.path, mimeType: item.mimeType }) - 1;
          referenceOrder.push({ type: "image", index });
        }
      }
      if (images.length) base.images = images;
      if (videos.length) base.videos = videos;
      if (referenceOrder.length) base.referenceOrder = referenceOrder;
    }
  }
  return base;
}

let quoteTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  [selectedModel, ratio, imageSize, imageCount, videoResolution, videoDuration, videoRefMode, () => refImages.value.map(item => item.path).join(","), firstFrame, lastFrame],
  () => {
    clearTimeout(quoteTimer);
    priceController?.abort();
    if (!selectedModel.value) {
      priceQuote.value = null;
      return;
    }
    quoteTimer = setTimeout(async () => {
      const payload = buildRequestPayload(true);
      if (!payload) return;
      payload.prompt = prompt.value.trim() || "preview";
      const controller = new AbortController();
      priceController = controller;
      try {
        const quote = await queryQuickPrice(payload, controller.signal);
        if (controller.signal.aborted) return;
        if (!quote) {
          priceQuote.value = null;
          return;
        }
        if (props.mediaType === "image" && imageCount.value > 1 && typeof quote.totalAmount === "number") {
          const total = Math.round(quote.totalAmount * imageCount.value * 10000) / 10000;
          priceQuote.value = {
            price: `¥${total.toFixed(2)}`,
            tips: `${quote.price}/张 × ${imageCount.value} 张`,
            totalAmount: total,
          };
        } else {
          priceQuote.value = quote;
        }
      } catch {
        if (!controller.signal.aborted) priceQuote.value = null;
      }
    }, 180);
  },
  { immediate: true },
);

const quickPickerMediaTypes = computed<QuickMediaType[]>(() =>
  quickPickerTarget.value === "refs" && props.mediaType === "video" && videoRefMode.value === "reference"
    ? ["image", "video"]
    : ["image"],
);

const quickPickerMultiple = computed(() => quickPickerTarget.value === "refs");

const quickPickerTitle = computed(() =>
  quickPickerMediaTypes.value.length > 1 ? "图片 / 视频创作记录" : "图片创作记录",
);

const quickPickerConfirmText = computed(() => {
  if (quickPickerTarget.value === "first") return "设为首帧";
  if (quickPickerTarget.value === "last") return "设为尾帧";
  return "添加到参考";
});

function refMediaType(item: QuickReferenceFile): QuickMediaType {
  if (item.mediaType) return item.mediaType;
  return item.mimeType.startsWith("video/") ? "video" : "image";
}

function refBadgeLabel(item: QuickReferenceFile, index: number) {
  return `${refMediaType(item) === "video" ? "视" : "图"}${index + 1}`;
}

function handleRefThumbError(item: QuickReferenceFile) {
  failedRefThumbs.value = { ...failedRefThumbs.value, [item.path]: true };
}

function openQuickPicker(target: "refs" | "first" | "last") {
  uploadMenuOpen.value = false;
  firstFrameMenuOpen.value = false;
  lastFrameMenuOpen.value = false;
  quickPickerTarget.value = target;
}

function handleQuickPickerConfirm(payload: { directory: string; items: QuickHistoryItem[] }) {
  const target = quickPickerTarget.value;
  quickPickerTarget.value = null;
  if (!target || !payload.items.length) return;
  if (!studioDirectory.value) studioDirectory.value = payload.directory;
  const picked: QuickReferenceFile[] = payload.items.map(item => ({
    path: item.path,
    mimeType: item.mimeType || (item.mediaType === "video" ? "video/mp4" : "image/png"),
    name: item.title?.trim() || item.path.split("/").pop() || item.id,
    mediaType: item.mediaType,
  }));
  if (target === "first") {
    firstFrame.value = picked[0];
    return;
  }
  if (target === "last") {
    lastFrame.value = picked[0];
    return;
  }
  const existing = new Set(refImages.value.map(item => item.path));
  const unique = picked.filter(item => !existing.has(item.path));
  if (!unique.length) return;
  const remaining = Math.max(0, 9 - refImages.value.length);
  if (remaining === 0) {
    ElMessage.warning("最多添加 9 个参考素材");
    return;
  }
  const toAdd = unique.slice(0, remaining);
  refImages.value.push(...toAdd);
  if (unique.length > remaining) {
    ElMessage.warning(`已添加前 ${remaining} 项，参考素材最多 9 个`);
  }
}

function triggerGeneralUpload() {
  uploadMenuOpen.value = false;
  uploadTarget.value = "refs";
  if (refInput.value) {
    refInput.value.accept = props.mediaType === "video" && videoRefMode.value === "reference" ? "image/*,video/*" : "image/*";
    refInput.value.multiple = true;
    refInput.value.click();
  }
}

function triggerFrameUpload(which: "first" | "last") {
  firstFrameMenuOpen.value = false;
  lastFrameMenuOpen.value = false;
  uploadTarget.value = which;
  if (refInput.value) {
    refInput.value.accept = "image/*";
    refInput.value.multiple = false;
    refInput.value.click();
  }
}

async function ingestImageFiles(files: File[], target: "refs" | "first" | "last" = "refs") {
  const allowVideo = target === "refs" && props.mediaType === "video" && videoRefMode.value === "reference";
  const accepted = files.filter(file => file.type.startsWith("image/") || (allowVideo && file.type.startsWith("video/")));
  if (!accepted.length) return;
  uploading.value = true;
  try {
    const dir = studioDirectory.value || (studioDirectory.value = await ensureQuickStudioDirectory());
    if (target === "first") {
      firstFrame.value = await uploadQuickReference(dir, accepted[0]!);
    } else if (target === "last") {
      lastFrame.value = await uploadQuickReference(dir, accepted[0]!);
    } else if (props.mediaType === "video" && videoRefMode.value === "frames") {
      for (const file of accepted) {
        if (!firstFrame.value) firstFrame.value = await uploadQuickReference(dir, file);
        else if (!lastFrame.value) lastFrame.value = await uploadQuickReference(dir, file);
      }
    } else {
      const remaining = Math.max(0, 9 - refImages.value.length);
      for (const file of accepted.slice(0, remaining)) {
        const uploaded = await uploadQuickReference(dir, file);
        refImages.value.push(uploaded);
      }
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "上传参考素材失败");
  } finally {
    uploading.value = false;
  }
}

async function handleRefUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (!files.length) return;
  await ingestImageFiles(files, uploadTarget.value);
}

function handleDragOver(event: DragEvent) {
  if (!event.dataTransfer?.types?.includes("Files")) return;
  dragDepth += 1;
  dragActive.value = true;
}

function handleDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dragActive.value = false;
}

async function handleDrop(event: DragEvent) {
  dragDepth = 0;
  dragActive.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (!files.length) return;
  await ingestImageFiles(files, "refs");
}

async function handlePaste(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? []);
  if (!files.length) return;
  event.preventDefault();
  await ingestImageFiles(files, "refs");
}

function ensureTicker() {
  if (elapsedTimer) return;
  nowTick.value = Date.now();
  elapsedTimer = setInterval(() => {
    nowTick.value = Date.now();
  }, 1000);
}

function stopTicker() {
  clearInterval(elapsedTimer);
  elapsedTimer = undefined;
}

function clearPollTimer() {
  clearTimeout(pollTimer);
  pollTimer = undefined;
}

function schedulePoll(delay = 2000) {
  clearPollTimer();
  if (unmounted || !activePendingTasks.value.length) return;
  pollTimer = setTimeout(() => {
    pollTimer = undefined;
    void pollPendingTasks(false);
  }, delay);
}

async function pollPendingTasks(resume = false) {
  if (unmounted || polling) return;
  const dir = studioDirectory.value;
  const snapshot = resume ? [...pendingTasks.value] : [...activePendingTasks.value];
  if (!dir || !snapshot.length) {
    stopTicker();
    return;
  }
  polling = true;
  clearPollTimer();
  const controller = new AbortController();
  pollController = controller;
  let retryDelay = 2000;
  try {
    const statuses = await queryQuickMediaTaskStatus(
      dir,
      snapshot.map(task => task.taskId),
      resume,
      controller.signal,
    );
    if (unmounted || controller.signal.aborted) return;
    const byId = new Map(statuses.map(item => [item.taskId, item]));
    const completedEntries: QuickHistoryItem[] = [];
    const settledIds = new Set<string>();
    const errorMessages: string[] = [];
    const existingPaths = new Set(history.value.map(item => item.path));
    const nextStartedAt = { ...taskStartedAt.value };
    const nextProgress = { ...taskProgress.value };
    const nextInterrupted = { ...taskInterrupted.value };

    for (const task of snapshot) {
      const status = byId.get(task.taskId);
      if (!status) continue;
      if (typeof status.elapsed === "number") {
        nextStartedAt[task.taskId] = Math.min(nextStartedAt[task.taskId] ?? Infinity, Date.now() - status.elapsed);
      }
      if (status.state === "running") {
        delete nextInterrupted[task.taskId];
        nextProgress[task.taskId] = {
          ...(status.progress !== undefined ? { progress: status.progress } : {}),
          ...(status.stage ? { stage: status.stage } : {}),
        };
      }
      if (status.state === "interrupted" && status.resumable !== false) {
        delete nextProgress[task.taskId];
        const reason = status.result?.message || "上次生成或下载已中断，可点击继续拉回";
        if (!taskInterrupted.value[task.taskId]) errorMessages.push(reason);
        nextInterrupted[task.taskId] = reason;
        continue;
      }
      if (status.result) {
        if (status.result.code === 200 && status.result.data?.length) {
          for (const file of status.result.data) {
            if (existingPaths.has(file.path)) continue;
            existingPaths.add(file.path);
            completedEntries.push({
              id: crypto.randomUUID(),
              mediaType: task.mediaType,
              path: file.path,
              mimeType: file.mimeType,
              prompt: task.prompt,
              modelKey: task.modelKey,
              modelLabel: task.modelLabel,
              providerLabel: task.providerLabel,
              ratio: task.ratio,
              ...(task.mediaType === "image"
                ? { size: task.size }
                : { resolution: task.resolution, duration: task.duration }),
              createdAt: Date.now(),
            });
          }
          settledIds.add(task.taskId);
        } else {
          settledIds.add(task.taskId);
          // 499 为主动取消，404 为提交前页面中断未送达后端，这两种不弹异常错误。
          if (status.result.code !== 499 && status.result.code !== 404 && status.result.message) {
            errorMessages.push(status.result.message);
          }
        }
      } else if (status.state === "interrupted" && status.resumable === false) {
        settledIds.add(task.taskId);
        errorMessages.push("上次生成已中断，请重新生成");
      }
    }

    taskStartedAt.value = nextStartedAt;
    taskProgress.value = nextProgress;
    taskInterrupted.value = nextInterrupted;

    if (completedEntries.length) {
      history.value = [...completedEntries, ...history.value];
      // 先将成品写入 history.json，确认落盘后再移除 pendingTasks，避免极端断电丢图。
      await saveQuickHistory(dir, props.mediaType, history.value);
    }

    if (settledIds.size) {
      pendingTasks.value = pendingTasks.value.filter(task => !settledIds.has(task.taskId));
      const cleanedStartedAt: Record<string, number> = {};
      const cleanedProgress: Record<string, { progress?: number; stage?: string }> = {};
      const cleanedInterrupted: Record<string, string> = {};
      for (const task of pendingTasks.value) {
        if (taskStartedAt.value[task.taskId] !== undefined) cleanedStartedAt[task.taskId] = taskStartedAt.value[task.taskId]!;
        if (taskProgress.value[task.taskId] !== undefined) cleanedProgress[task.taskId] = taskProgress.value[task.taskId]!;
        if (taskInterrupted.value[task.taskId] !== undefined) cleanedInterrupted[task.taskId] = taskInterrupted.value[task.taskId]!;
      }
      taskStartedAt.value = cleanedStartedAt;
      taskProgress.value = cleanedProgress;
      taskInterrupted.value = cleanedInterrupted;
      await saveQuickPendingTasks(dir, props.mediaType, pendingTasks.value).catch(() => {});
    }

    if (completedEntries.length) {
      ElMessage.success(`已生成 ${completedEntries.length} ${props.mediaType === "image" ? "张图片" : "条视频"}`);
    }
    if (errorMessages.length) {
      ElMessage.error(errorMessages[0]!);
    }
  } catch {
    if (!unmounted && !controller.signal.aborted) {
      retryDelay = 3000;
    }
  } finally {
    if (pollController === controller) pollController = undefined;
    polling = false;
    if (!unmounted && activePendingTasks.value.length) {
      ensureTicker();
      schedulePoll(retryDelay);
    } else if (!activePendingTasks.value.length) {
      stopTicker();
    }
  }
}

async function resumeSingleTask(taskId: string) {
  const dir = studioDirectory.value;
  if (!dir || resumingIds.value.has(taskId)) return;
  resumingIds.value = new Set([...resumingIds.value, taskId]);
  try {
    const nextInterrupted = { ...taskInterrupted.value };
    delete nextInterrupted[taskId];
    taskInterrupted.value = nextInterrupted;
    await queryQuickMediaTaskStatus(dir, [taskId], true);
    if (unmounted) return;
    ensureTicker();
    void pollPendingTasks(false);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "恢复任务失败");
  } finally {
    const next = new Set(resumingIds.value);
    next.delete(taskId);
    resumingIds.value = next;
  }
}

async function cancelSingleTask(taskId: string) {
  const dir = studioDirectory.value;
  if (!dir || cancellingIds.value.has(taskId)) return;
  cancellingIds.value = new Set([...cancellingIds.value, taskId]);
  try {
    await cancelQuickMediaTasks(dir, [taskId]);
    pendingTasks.value = pendingTasks.value.filter(task => task.taskId !== taskId);
    const nextInterrupted = { ...taskInterrupted.value };
    delete nextInterrupted[taskId];
    taskInterrupted.value = nextInterrupted;
    await saveQuickPendingTasks(dir, props.mediaType, pendingTasks.value).catch(() => {});
    if (!activePendingTasks.value.length) {
      clearPollTimer();
      stopTicker();
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "停止任务失败");
  } finally {
    const next = new Set(cancellingIds.value);
    next.delete(taskId);
    cancellingIds.value = next;
  }
}

async function cancelGeneration() {
  const dir = studioDirectory.value;
  const ids = activePendingTasks.value.map(task => task.taskId);
  if (!dir || !ids.length || cancellingAll.value) return;
  cancellingAll.value = true;
  cancellingIds.value = new Set([...cancellingIds.value, ...ids]);
  try {
    await cancelQuickMediaTasks(dir, ids);
    const idSet = new Set(ids);
    pendingTasks.value = pendingTasks.value.filter(task => !idSet.has(task.taskId));
    await saveQuickPendingTasks(dir, props.mediaType, pendingTasks.value).catch(() => {});
    if (!activePendingTasks.value.length) {
      clearPollTimer();
      stopTicker();
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "停止生成失败");
  } finally {
    const next = new Set(cancellingIds.value);
    for (const id of ids) next.delete(id);
    cancellingIds.value = next;
    cancellingAll.value = false;
  }
}

async function submitGeneration() {
  if (!canSubmit.value) return;
  const choice = selectedModel.value;
  if (!choice) return;
  if (promptExpanded.value) promptExpanded.value = false;
  submitting.value = true;
  try {
    const dir = studioDirectory.value || (studioDirectory.value = await ensureQuickStudioDirectory());
    const payload = buildRequestPayload(true);
    if (!payload) return;
    const count = props.mediaType === "image" ? imageCount.value : 1;
    const now = Date.now();
    const newTasks: QuickPendingTask[] = Array.from({ length: count }, () => ({
      taskId: crypto.randomUUID(),
      mediaType: props.mediaType,
      prompt: prompt.value.trim(),
      modelKey: modelKey.value,
      modelLabel: choice.label,
      providerLabel: choice.providerLabel,
      ratio: ratio.value,
      ...(props.mediaType === "image"
        ? { size: imageSize.value }
        : { resolution: videoResolution.value, duration: videoDuration.value }),
      createdAt: now,
    }));

    // 先落盘再发单，确保提交后立刻刷新页面也能找回并复查这批任务。
    pendingTasks.value = [...newTasks, ...pendingTasks.value];
    const nextStartedAt = { ...taskStartedAt.value };
    for (const task of newTasks) nextStartedAt[task.taskId] = now;
    taskStartedAt.value = nextStartedAt;
    await saveQuickPendingTasks(dir, props.mediaType, pendingTasks.value);
    ensureTicker();

    const settled = await Promise.allSettled(
      newTasks.map(task => startQuickMediaTask(payload, task.taskId)),
    );
    if (unmounted) return;

    const rejectedIds = new Set<string>();
    let firstRejectMessage = "";
    settled.forEach((result, index) => {
      if (result.status === "rejected") {
        const reason = result.reason as { mediaTaskRejected?: boolean; message?: string } | undefined;
        if (reason?.mediaTaskRejected) {
          rejectedIds.add(newTasks[index]!.taskId);
          if (!firstRejectMessage) firstRejectMessage = reason.message || "提交生成失败";
        }
      }
    });

    if (rejectedIds.size) {
      pendingTasks.value = pendingTasks.value.filter(task => !rejectedIds.has(task.taskId));
      await saveQuickPendingTasks(dir, props.mediaType, pendingTasks.value).catch(() => {});
      ElMessage.error(firstRejectMessage || "提交生成失败");
    }

    if (pendingTasks.value.length) {
      schedulePoll(1200);
    } else {
      stopTicker();
    }
  } catch (error) {
    if (!unmounted) {
      ElMessage.error(error instanceof Error ? error.message : "提交生成失败，请重试");
    }
  } finally {
    submitting.value = false;
  }
}

async function startTitleEdit(item: QuickHistoryItem, index: number) {
  editingTitleId.value = item.id;
  editingTitleText.value = displayTitle(item, index);
  await nextTick();
  const target = Array.isArray(titleInputRef.value) ? titleInputRef.value[0] : titleInputRef.value;
  target?.focus();
  target?.select();
}

function cancelTitleEdit() {
  editingTitleId.value = null;
  editingTitleText.value = "";
}

async function commitTitleEdit(item: QuickHistoryItem) {
  if (editingTitleId.value !== item.id) return;
  const nextTitle = editingTitleText.value.trim();
  editingTitleId.value = null;
  if (!nextTitle || nextTitle === item.title) return;
  item.title = nextTitle;
  const dir = studioDirectory.value;
  if (dir) {
    await saveQuickHistory(dir, props.mediaType, history.value).catch(() => {});
  }
}

function openPreview(item: QuickHistoryItem) {
  if (props.mediaType === "image") {
    previewImageUrl.value = originalSrc(item.path);
  } else {
    previewVideoItem.value = item;
    previewVideoVisible.value = true;
  }
}

function reuseItem(item: QuickHistoryItem) {
  prompt.value = item.prompt;
  if (item.modelKey && findNodeModel(models.value, item.modelKey)) {
    modelKey.value = item.modelKey;
  }
  if (item.ratio) ratio.value = item.ratio;
  if (item.size) imageSize.value = item.size;
  if (item.resolution) videoResolution.value = item.resolution;
  if (item.duration) videoDuration.value = item.duration;
  ElMessage.success("已回填提示词与参数");
}

function downloadItem(item: QuickHistoryItem, index: number) {
  const rawName = item.path.split("/").at(-1) || "";
  const dot = rawName.lastIndexOf(".");
  const ext = dot > 0 ? rawName.slice(dot) : props.mediaType === "video" ? ".mp4" : ".png";
  const preferred = item.title?.trim() || displayTitle(item, index);
  const sanitized = preferred.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+|\.+$/g, "").trim();
  const fileName = sanitized
    ? (ext && sanitized.toLowerCase().endsWith(ext.toLowerCase()) ? sanitized : `${sanitized}${ext}`)
    : (rawName || `${props.mediaType}-${item.id}${ext}`);
  const link = document.createElement("a");
  link.href = originalSrc(item.path);
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}

async function deleteItem(item: QuickHistoryItem) {
  const dir = studioDirectory.value;
  if (!dir) return;
  history.value = history.value.filter(entry => entry.id !== item.id);
  try {
    await saveQuickHistory(dir, props.mediaType, history.value);
    await useWorkspaceFiles(dir).remove(item.path).catch(() => {});
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "删除失败");
  }
}

function onProviderChanged() {
  void loadModels();
}

onMounted(() => {
  window.addEventListener("toonflow:provider-config-changed", onProviderChanged);
  void loadModels();
  void refreshHistory();
});

watch(() => props.active, active => {
  if (!active) return;
  if (!models.value.length) void loadModels();
  if (pendingTasks.value.length && !polling) void pollPendingTasks(false);
});

onBeforeUnmount(() => {
  // 页面卸载或刷新时只停止本地轮询，绝不取消后端正在执行的生成任务。
  unmounted = true;
  window.removeEventListener("toonflow:provider-config-changed", onProviderChanged);
  clearTimeout(quoteTimer);
  clearPollTimer();
  stopTicker();
  priceController?.abort();
  pollController?.abort();
});
</script>

<style lang="scss" scoped>
.teleportPassThrough {
  display: contents;
}

.quickStudio {
  --studioAccent: #10b981;
  --studioAccentSoft: rgba(16, 185, 129, 0.14);
  --studioAccentBorder: rgba(16, 185, 129, 0.42);
  --studioButtonBg: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
  --studioButtonShadow: 0 8px 24px rgba(16, 185, 129, 0.32);
  --studioGlowTop: radial-gradient(62% 48% at 50% 0%, rgba(16, 185, 129, 0.14) 0%, rgba(6, 182, 212, 0.05) 45%, transparent 75%);
  --studioCardBg: color-mix(in srgb, var(--el-bg-color) 88%, transparent);
  --studioSurfaceBg: color-mix(in srgb, var(--el-bg-color) 92%, var(--el-fill-color-light));

  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--el-bg-color-page);

  &.themeVideo {
    --studioAccent: #8b5cf6;
    --studioAccentSoft: rgba(139, 92, 246, 0.16);
    --studioAccentBorder: rgba(139, 92, 246, 0.45);
    --studioButtonBg: linear-gradient(135deg, #6366f1 0%, #a855f7 52%, #d946ef 100%);
    --studioButtonShadow: 0 8px 26px rgba(139, 92, 246, 0.36);
    --studioGlowTop: radial-gradient(62% 48% at 50% 0%, rgba(124, 58, 237, 0.18) 0%, rgba(56, 189, 248, 0.06) 45%, transparent 75%);
  }

  &.expandedComposerHost {
    height: auto;
    min-height: 0;
    overflow: visible;
    background: transparent;

    .composerShell.expandedComposerShell {
      max-width: none;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      gap: 8px;

      &:focus-within {
        box-shadow: none;
      }

      .uploadRail {
        .uploadBox {
          width: auto;
          min-height: 44px;
          height: 44px;
          padding: 0 12px;
          border-radius: 10px;
          flex-direction: row;
          gap: 6px;
        }

        .frameSlotStack {
          flex-direction: row;
          gap: 8px;

          .frameBox {
            width: 82px;
            min-height: 44px;
            height: 44px;
            border-radius: 10px;
          }
        }
      }

      .refStrip {
        padding-right: 0;

        .refPillThumb {
          width: 44px;
          height: 44px;
          border-radius: 8px;
        }
      }

      .composerToolbar {
        padding-top: 0;
        border-top: 0;
      }
    }
  }

  .ambientGlow {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: var(--studioGlowTop);
    z-index: 0;
  }

  .studioTopBar {
    position: relative;
    z-index: 2;
    flex-shrink: 0;
    display: flex;
    justify-content: center;
    padding: 14px 20px 10px;
    border-bottom: 1px solid color-mix(in srgb, var(--el-border-color-lighter) 65%, transparent);
    backdrop-filter: blur(12px);

    .studioNavPill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      border: 1px solid var(--el-border-color-lighter);
      background: color-mix(in srgb, var(--el-bg-color) 80%, transparent);

      .studioNavItem {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 16px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--el-text-color-secondary);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;

        &:hover {
          color: var(--el-text-color-primary);
          background: var(--el-fill-color-light);
        }

        &.active {
          color: #ffffff;
          background: var(--studioButtonBg);
          box-shadow: 0 2px 12px var(--studioAccentSoft);
        }
      }
    }
  }

  .studioScroll {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 28px 28px 48px;
  }

  &.hasHistory .studioScroll {
    padding-top: 22px;
  }

  .studioInner {
    max-width: 1320px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .heroHeader {
    text-align: center;
    padding: 26px 16px 4px;

    .heroTitle {
      margin: 0;
      font-size: clamp(28px, 3.6vw, 42px);
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.2;
      color: var(--el-text-color-primary);
    }

    .heroSubtitle {
      margin: 12px auto 0;
      max-width: 680px;
      font-size: 14px;
      color: var(--el-text-color-secondary);
      line-height: 1.6;
    }
  }

  .composerShell {
    position: relative;
    width: 100%;
    max-width: 960px;
    margin: 0 auto;
    padding: 16px 18px 14px;
    border-radius: 20px;
    border: 1px solid color-mix(in srgb, var(--el-border-color) 75%, transparent);
    background: var(--studioSurfaceBg);
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.12);
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;

    &:focus-within {
      border-color: var(--studioAccentBorder);
      box-shadow: 0 18px 52px rgba(0, 0, 0, 0.16), 0 0 0 1px var(--studioAccentSoft);
    }

    &.dragActive {
      border-color: var(--studioAccent);
    }

    .dropOverlay {
      position: absolute;
      inset: 6px;
      z-index: 10;
      border-radius: 16px;
      border: 2px dashed var(--studioAccent);
      background: color-mix(in srgb, var(--el-bg-color) 88%, var(--studioAccentSoft));
      color: var(--el-text-color-primary);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 500;
      backdrop-filter: blur(6px);
    }

    .composerMetaRow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;

      .modeTabs {
        display: inline-flex;
        align-items: center;
        gap: 6px;

        .modeTab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 8px;
          border: 1px solid var(--el-border-color-lighter);
          background: var(--el-fill-color-lighter);
          color: var(--el-text-color-secondary);
          font-size: 12px;
          cursor: pointer;
          transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;

          .tabCount {
            opacity: 0.72;
            font-variant-numeric: tabular-nums;
          }

          &:hover:not(:disabled) {
            color: var(--el-text-color-primary);
          }

          &.active {
            border-color: var(--studioAccentBorder);
            background: var(--studioAccentSoft);
            color: var(--el-text-color-primary);
            font-weight: 500;
          }
        }
      }

      .metaHint {
        font-size: 11px;
        color: var(--el-text-color-placeholder);
      }
    }

    .composerMain {
      display: flex;
      align-items: stretch;
      gap: 14px;
    }

    .uploadRail {
      flex-shrink: 0;
      display: flex;

      .uploadBox {
        width: 82px;
        min-height: 108px;
        border-radius: 14px;
        border: 1px dashed var(--el-border-color);
        background: color-mix(in srgb, var(--el-fill-color-light) 70%, transparent);
        color: var(--el-text-color-secondary);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        font-size: 12px;
        cursor: pointer;
        transition: border-color 0.18s ease, color 0.18s ease, background-color 0.18s ease;

        &:hover:not(:disabled) {
          border-color: var(--studioAccent);
          color: var(--studioAccent);
          background: var(--studioAccentSoft);
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      }

      .frameSlotStack {
        display: flex;
        flex-direction: column;
        gap: 8px;

        .frameBox {
          width: 82px;
          min-height: 52px;
          height: 52px;
          border-radius: 11px;
          flex-direction: row;
          gap: 4px;
        }
      }

      .refThumbBox {
        position: relative;
        overflow: hidden;
        border: 1px solid var(--el-border-color-lighter);
        background: var(--el-fill-color-darker);

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .slotBadge {
          position: absolute;
          left: 4px;
          bottom: 4px;
          padding: 1px 5px;
          border-radius: 4px;
          background: rgba(0, 0, 0, 0.7);
          color: #ffffff;
          font-size: 10px;
          line-height: 1.3;
        }
      }
    }

    .promptWrap {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .refStrip {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        padding-right: 28px;

        .refPillThumb {
          position: relative;
          width: 52px;
          height: 52px;
          border-radius: 10px;
          overflow: hidden;
          border: 1px solid var(--el-border-color-lighter);
          background: var(--el-fill-color-darker);

          img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
          }

          .refThumbPlaceholder {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--el-text-color-secondary);
          }

          .refIndex {
            position: absolute;
            left: 3px;
            bottom: 3px;
            padding: 0 4px;
            border-radius: 4px;
            background: rgba(0, 0, 0, 0.72);
            color: #ffffff;
            font-size: 10px;
            line-height: 1.4;
          }
        }
      }

      .promptTextarea {
        width: 100%;
        flex: 1;
        min-height: 100px;
        padding: 4px 32px 22px 0;
        border: 0;
        outline: none;
        resize: none;
        background: transparent;
        color: var(--el-text-color-primary);
        font-family: inherit;
        font-size: 15px;
        line-height: 1.65;

        &::placeholder {
          color: var(--el-text-color-placeholder);
        }

        &:disabled {
          opacity: 0.65;
        }
      }

      .expandPromptButton {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 26px;
        height: 26px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: var(--el-text-color-secondary);
        display: grid;
        place-items: center;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;

        &:hover {
          background: var(--el-fill-color-light);
          color: var(--el-text-color-primary);
        }
      }

      .wordCount {
        position: absolute;
        right: 4px;
        bottom: 2px;
        z-index: 2;
        pointer-events: none;
        user-select: none;
        font-size: 11px;
        line-height: 1.2;
        font-variant-numeric: tabular-nums;
        color: var(--el-text-color-placeholder);
      }
    }

    .removeChip {
      position: absolute;
      top: 3px;
      right: 3px;
      width: 18px;
      height: 18px;
      border: 0;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.72);
      color: #ffffff;
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
    }

    .composerToolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-top: 10px;
      border-top: 1px solid color-mix(in srgb, var(--el-border-color-lighter) 70%, transparent);

      .toolbarLeft,
      .toolbarRight {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .pillControl {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--el-border-color-lighter);
        background: color-mix(in srgb, var(--el-fill-color-light) 75%, transparent);
        color: var(--el-text-color-primary);
        font-size: 13px;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;

        &:hover:not(:disabled) {
          border-color: var(--studioAccentBorder);
          background: var(--studioAccentSoft);
        }

        &:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        &.modelPill {
          max-width: 220px;

          .pillText {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
        }

        .pillChevron {
          opacity: 0.65;
          flex-shrink: 0;
        }

        .miniRatioFrame {
          border: 1.5px solid var(--studioAccent);
          border-radius: 2px;
          flex-shrink: 0;
        }

        .durationIcon {
          color: #f59e0b;
        }
      }

      .segmentedPill {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 34px;
        padding: 3px 4px 3px 10px;
        border-radius: 999px;
        border: 1px solid var(--el-border-color-lighter);
        background: color-mix(in srgb, var(--el-fill-color-light) 75%, transparent);

        .segIcon {
          color: var(--el-text-color-secondary);
          margin-right: 4px;
        }

        .segOption {
          height: 26px;
          padding: 0 9px;
          border: 0;
          border-radius: 999px;
          background: transparent;
          color: var(--el-text-color-secondary);
          font-size: 12px;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;

          &:hover:not(:disabled) {
            color: var(--el-text-color-primary);
          }

          &.active {
            background: var(--el-bg-color);
            color: var(--el-text-color-primary);
            font-weight: 600;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
          }
        }
      }

      .priceBadge {
        display: inline-flex;
        align-items: center;
        height: 30px;
        padding: 0 11px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.12);
        border: 1px solid rgba(16, 185, 129, 0.28);
        color: #10b981;
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .submitPill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 36px;
        padding: 0 20px;
        border: 0;
        border-radius: 999px;
        background: var(--studioButtonBg);
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: var(--studioButtonShadow);
        transition: transform 0.15s ease, opacity 0.15s ease, filter 0.15s ease;

        &:hover:not(:disabled) {
          filter: brightness(1.06);
          transform: translateY(-1px);
        }

        &:active:not(:disabled) {
          transform: translateY(0);
        }

        &:disabled {
          opacity: 0.45;
          cursor: not-allowed;
          box-shadow: none;
        }

        &.stopping {
          background: linear-gradient(135deg, #ef4444 0%, #f97316 100%);
          box-shadow: 0 6px 20px rgba(239, 68, 68, 0.28);
        }
      }
    }
  }

  .presetsSection {
    width: 100%;
    max-width: 1060px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 14px;

    .presetsHeading {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-size: 13px;
      color: var(--el-text-color-secondary);
    }

    .presetsGrid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;

      .presetCard {
        text-align: left;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid var(--el-border-color-lighter);
        background: var(--studioCardBg);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 8px;
        transition: border-color 0.18s ease, transform 0.18s ease, background-color 0.18s ease;

        &:hover {
          border-color: var(--studioAccentBorder);
          background: color-mix(in srgb, var(--studioCardBg) 90%, var(--studioAccentSoft));
          transform: translateY(-2px);
        }

        .presetCardHead {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;

          .presetTitle {
            font-size: 13px;
            font-weight: 600;
            color: var(--el-text-color-primary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .presetTag {
            flex-shrink: 0;
            padding: 2px 7px;
            border-radius: 6px;
            background: var(--el-fill-color-light);
            color: var(--el-text-color-secondary);
            font-size: 11px;
          }
        }

        .presetDesc {
          margin: 0;
          font-size: 12px;
          line-height: 1.55;
          color: var(--el-text-color-secondary);
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      }
    }
  }

  .librarySection {
    display: flex;
    flex-direction: column;
    gap: 16px;

    .libraryHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;

      .libraryTitle {
        font-size: 14px;
        font-weight: 600;
        color: var(--el-text-color-primary);

        .libraryMeta {
          font-weight: 400;
          color: var(--el-text-color-secondary);
        }
      }

      .libraryActions {
        display: flex;
        align-items: center;
        gap: 8px;

        .ghostAction {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 30px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid var(--el-border-color-lighter);
          background: transparent;
          color: var(--el-text-color-secondary);
          font-size: 12px;
          cursor: pointer;
          transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;

          &:hover:not(:disabled) {
            color: var(--el-text-color-primary);
            border-color: var(--el-border-color);
            background: var(--el-fill-color-light);
          }
        }
      }
    }

    .worksGrid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 18px;

      .workCard {
        display: flex;
        flex-direction: column;
        border-radius: 16px;
        overflow: hidden;
        border: 1px solid var(--el-border-color-lighter);
        background: var(--studioCardBg);
        transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;

        &:hover {
          border-color: var(--studioAccentBorder);
          transform: translateY(-2px);
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.14);
        }

        &.pendingCard {
          border-color: var(--studioAccentBorder);
        }

        .workStage {
          position: relative;
          aspect-ratio: 4 / 3;
          background: #090a0e;
          cursor: pointer;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;

          img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
          }

          .videoStageBox {
            position: relative;
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;

            .playOverlay {
              position: absolute;
              width: 46px;
              height: 46px;
              border-radius: 50%;
              background: rgba(0, 0, 0, 0.6);
              color: #ffffff;
              display: grid;
              place-items: center;
              backdrop-filter: blur(6px);
              transition: transform 0.18s ease, background-color 0.18s ease;
            }
          }

          &:hover .playOverlay {
            transform: scale(1.08);
            background: var(--studioAccent);
          }

          &.pendingStage {
            cursor: default;
            background: radial-gradient(circle at center, var(--studioAccentSoft) 0%, #090a0e 75%);

            &.interruptedStage {
              background: radial-gradient(circle at center, rgba(245, 158, 11, 0.18) 0%, #090a0e 78%);
            }

            .pendingPulse {
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 6px;
              width: 72%;
              color: #ffffff;

              &.interruptedPulse {
                width: 84%;
                gap: 8px;
                text-align: center;
              }

              .interruptedTitle {
                font-size: 13px;
                font-weight: 600;
                color: #fbbf24;
              }

              .interruptedReason {
                margin: 0;
                font-size: 12px;
                line-height: 1.45;
                color: rgba(255, 255, 255, 0.8);
                display: -webkit-box;
                -webkit-line-clamp: 3;
                -webkit-box-orient: vertical;
                overflow: hidden;
              }

              .resumeTaskButton {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 5px 12px;
                border: 0;
                border-radius: 999px;
                background: var(--studioButtonBg);
                color: #ffffff;
                font-size: 12px;
                font-weight: 500;
                cursor: pointer;
                transition: opacity 0.16s ease, transform 0.16s ease;

                &:hover:not(:disabled) {
                  opacity: 0.92;
                  transform: translateY(-1px);
                }

                &:disabled {
                  opacity: 0.6;
                  cursor: not-allowed;
                }
              }

              .pendingPercent {
                font-size: 22px;
                font-weight: 700;
                line-height: 1.1;
                font-variant-numeric: tabular-nums;
              }

              .pendingProgressTrack {
                width: 100%;
                height: 5px;
                border-radius: 999px;
                overflow: hidden;
                background: rgba(255, 255, 255, 0.16);

                .pendingProgressFill {
                  height: 100%;
                  border-radius: inherit;
                  background: var(--studioButtonBg);
                  transition: width 0.35s ease;
                }
              }

              .pendingStageLabel {
                font-size: 12px;
                color: rgba(255, 255, 255, 0.78);
              }

              .pendingTimer {
                font-size: 13px;
                font-weight: 600;
                color: rgba(255, 255, 255, 0.92);
                font-variant-numeric: tabular-nums;
              }
            }
          }

          .stageRatioBadge {
            position: absolute;
            left: 10px;
            bottom: 10px;
            padding: 2px 7px;
            border-radius: 6px;
            background: rgba(0, 0, 0, 0.68);
            color: #e5e7eb;
            font-size: 11px;
            font-weight: 500;
            backdrop-filter: blur(4px);
          }

          .stageDurationBadge {
            position: absolute;
            right: 10px;
            bottom: 10px;
            padding: 2px 7px;
            border-radius: 6px;
            background: rgba(0, 0, 0, 0.68);
            color: #e5e7eb;
            font-size: 11px;
            font-variant-numeric: tabular-nums;
          }
        }

        .workBody {
          padding: 12px 14px 14px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          flex: 1;

          .workTitleRow {
            display: flex;
            align-items: center;
            gap: 6px;
            min-height: 22px;

            .workTitleText {
              font-size: 13px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .inlineEditButton {
              flex-shrink: 0;
              width: 22px;
              height: 22px;
              border: 0;
              border-radius: 6px;
              background: transparent;
              color: var(--el-text-color-placeholder);
              display: grid;
              place-items: center;
              cursor: pointer;

              &:hover {
                background: var(--el-fill-color-light);
                color: var(--el-text-color-primary);
              }
            }

            .titleEditInput {
              width: 100%;
              height: 24px;
              padding: 0 6px;
              border-radius: 6px;
              border: 1px solid var(--studioAccent);
              background: var(--el-bg-color);
              color: var(--el-text-color-primary);
              font-size: 13px;
              outline: none;
            }
          }

          .workPrompt {
            margin: 0;
            font-size: 12px;
            line-height: 1.5;
            color: var(--el-text-color-secondary);
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
            min-height: 36px;
          }

          .workFoot {
            margin-top: auto;
            padding-top: 6px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;

            .workModelChip {
              max-width: 160px;
              padding: 3px 8px;
              border-radius: 6px;
              background: var(--el-fill-color-light);
              color: var(--el-text-color-secondary);
              font-size: 11px;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .workPendingTip {
              font-size: 11px;
              color: var(--studioAccent);
              font-weight: 500;
            }

            .workActions {
              display: inline-flex;
              align-items: center;
              gap: 2px;

              .iconActionButton {
                width: 28px;
                height: 28px;
                border: 0;
                border-radius: 8px;
                background: transparent;
                color: var(--el-text-color-secondary);
                display: grid;
                place-items: center;
                cursor: pointer;
                transition: background-color 0.15s ease, color 0.15s ease;

                &:hover {
                  background: var(--el-fill-color-light);
                  color: var(--el-text-color-primary);
                }

                &.danger:hover {
                  color: var(--el-color-danger);
                  background: var(--el-color-danger-light-9);
                }
              }
            }
          }
        }
      }
    }
  }

  .spinIcon {
    animation: quickSpin 1s linear infinite;
  }

  .videoDialogContent {
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 10px;
    overflow: hidden;
    background: #000000;
  }
}

.modelPickerPanel {
  display: flex;
  flex-direction: column;
  gap: 8px;

  .modelListScroll {
    max-height: 320px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .popoverEmpty {
    padding: 20px 8px;
    text-align: center;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .modelGroupBlock {
    display: flex;
    flex-direction: column;
    gap: 2px;

    .modelGroupTitle {
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 600;
      color: var(--el-text-color-placeholder);
    }

    .modelChoiceRow {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 7px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--el-text-color-primary);
      cursor: pointer;
      text-align: left;

      &:hover {
        background: var(--el-fill-color-light);
      }

      &.active {
        background: var(--el-color-primary-light-9);
        color: var(--el-color-primary);
      }

      .modelChoiceLabel {
        flex: 1;
        min-width: 0;
      }

      .choiceCheck {
        flex-shrink: 0;
      }
    }
  }
}

.ratioPopoverBody {
  display: flex;
  flex-direction: column;
  gap: 10px;

  .popoverTitle {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
  }

  .ratioGrid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;

    .ratioCard {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 8px 4px;
      border-radius: 10px;
      border: 1px solid var(--el-border-color-lighter);
      background: var(--el-fill-color-lighter);
      color: var(--el-text-color-primary);
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;

      &:hover {
        border-color: var(--el-color-primary-light-5);
      }

      &.active {
        border-color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }

      .ratioShapeBox {
        width: 20px;
        height: 20px;
        display: grid;
        place-items: center;

        .ratioShape {
          border: 1.5px solid currentColor;
          border-radius: 2px;
        }
      }

      .ratioText {
        font-size: 12px;
        font-weight: 600;
      }

      .ratioDir {
        font-size: 10px;
        color: var(--el-text-color-secondary);
      }
    }
  }
}

.simpleOptionList {
  display: flex;
  flex-direction: column;
  gap: 2px;

  .simpleOptionRow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--el-text-color-primary);
    font-size: 13px;
    cursor: pointer;

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.active {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
      font-weight: 600;
    }
  }
}

.uploadActionMenu {
  display: flex;
  flex-direction: column;
  gap: 2px;

  .uploadActionItem {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--el-text-color-primary);
    font-size: 13px;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.14s ease;

    &:hover {
      background: var(--el-fill-color-light);
    }

    > svg {
      flex-shrink: 0;
      color: var(--el-text-color-secondary);
    }

    .actionText {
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

:global(.quickStudioPickerDialog) {
  display: flex;
  flex-direction: column;
  height: 80dvh;
  max-height: calc(100dvh - var(--titleBarHeight, 0px) - 32px);
  overflow: hidden;
}

:global(.quickStudioPickerDialog .el-dialog__body) {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

@media (max-width: 1200px) {
  .teleportPassThrough {
  display: contents;
}

.quickStudio {
    .presetsSection .presetsGrid,
    .librarySection .worksGrid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
}

@media (max-width: 860px) {
  .teleportPassThrough {
  display: contents;
}

.quickStudio {
    .studioScroll {
      padding: 18px 16px 36px;
    }

    .presetsSection .presetsGrid,
    .librarySection .worksGrid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
}

@media (max-width: 560px) {
  .teleportPassThrough {
  display: contents;
}

.quickStudio {
    .composerShell .composerMain {
      flex-direction: column;
    }

    .composerShell .uploadRail .uploadBox {
      width: 100%;
      min-height: 64px;
      flex-direction: row;
    }

    .presetsSection .presetsGrid,
    .librarySection .worksGrid {
      grid-template-columns: 1fr;
    }
  }
}

@keyframes quickSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
