import useWorkspaceFiles from "@/lib/workspaceFiles";

export type CollageFitMode = "cover" | "contain";
export type CollageBackground = "black" | "white" | "transparent";
export type CollageOutputFormat = "jpeg" | "png" | "webp";
export type CollageCompressionLevel = "lossless" | "ultra" | "high" | "balanced" | "targetSize";

export type CollageFormatOption = {
  value: CollageOutputFormat;
  label: string;
  hint: string;
};

export type CollageCompressionOption = {
  value: CollageCompressionLevel;
  label: string;
  hint: string;
  quality?: number;
  formats?: CollageOutputFormat[];
};

export type CollageLayoutPreset = {
  id: string;
  label: string;
  rows: number;
  cols: number;
  hint: string;
};

export type CollageRatioOption = {
  value: string;
  label: string;
  ratio?: number;
};

export type CollageSourceItem = {
  id: string;
  source: "canvas" | "quickStudio" | "local";
  name: string;
  thumbUrl: string;
  directory?: string;
  path?: string;
  file?: File;
  mimeType: string;
  nodeId?: string;
  width?: number;
  height?: number;
};

export type CollageDimensions = {
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  gap: number;
  totalRatio: number;
  cellRatio: number;
  capped: boolean;
};

export const collageLayoutPresets: CollageLayoutPreset[] = [
  { id: "1x2", label: "2 宫格", rows: 1, cols: 2, hint: "1 × 2 横排" },
  { id: "2x1", label: "2 宫格", rows: 2, cols: 1, hint: "2 × 1 竖排" },
  { id: "2x2", label: "4 宫格", rows: 2, cols: 2, hint: "2 × 2" },
  { id: "2x3", label: "6 宫格", rows: 2, cols: 3, hint: "2 × 3 横版" },
  { id: "3x2", label: "6 宫格", rows: 3, cols: 2, hint: "3 × 2 竖版" },
  { id: "3x3", label: "9 宫格", rows: 3, cols: 3, hint: "3 × 3" },
];

export const collageRatioOptions: CollageRatioOption[] = [
  { value: "16:9", label: "16:9", ratio: 16 / 9 },
  { value: "9:16", label: "9:16", ratio: 9 / 16 },
  { value: "1:1", label: "1:1", ratio: 1 },
  { value: "4:3", label: "4:3", ratio: 4 / 3 },
  { value: "3:4", label: "3:4", ratio: 3 / 4 },
  { value: "3:2", label: "3:2", ratio: 3 / 2 },
  { value: "2:3", label: "2:3", ratio: 2 / 3 },
  { value: "21:9", label: "21:9", ratio: 21 / 9 },
  { value: "auto", label: "跟随单图" },
];

export const collageGapOptions = [0, 8, 16, 24] as const;

export const collageFormatOptions: CollageFormatOption[] = [
  { value: "jpeg", label: "JPG", hint: "通用兼容性最好，各大平台与模型全支持" },
  { value: "png", label: "PNG", hint: "100% 原始无损画质，支持透明背景" },
  { value: "webp", label: "WebP", hint: "同画质下体积最小，支持无损与有损压缩" },
];

export const collageCompressionOptions: CollageCompressionOption[] = [
  { value: "lossless", label: "无损 100%", hint: "100% 像素无损 WebP，体积比 PNG 更小", quality: 1, formats: ["webp"] },
  { value: "ultra", label: "超清 98%", hint: "98% 画质，肉眼几乎无损且大幅瘦身", quality: 0.98, formats: ["jpeg", "webp"] },
  { value: "high", label: "轻度 92%", hint: "92% 画质，高画质小体积", quality: 0.92, formats: ["jpeg", "webp"] },
  { value: "balanced", label: "均衡 82%", hint: "82% 画质，画质与体积均衡", quality: 0.82, formats: ["jpeg", "webp"] },
  { value: "targetSize", label: "按目标体积", hint: "自动寻找不超过上限的最高画质", formats: ["jpeg", "webp"] },
];

export const collageTargetSizePresets = [10, 14, 20, 28] as const;

// 兼顾最高画质（8K 级约 6700 万像素）与浏览器 Canvas 硬件上限、缩略图解码稳定性。
const maxCanvasEdge = 8192;
const maxCanvasPixels = 67_108_864;
const estimateMaxEdge = 1280;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
}

export function getCompressionOptionsForFormat(format: CollageOutputFormat): CollageCompressionOption[] {
  return collageCompressionOptions.filter(item => !item.formats || item.formats.includes(format));
}

export function resolveCollageOutputFormat(
  format: CollageOutputFormat,
  compression: CollageCompressionLevel,
  targetSizeMb = 14,
): { mimeType: string; ext: string; formatLabel: string; quality?: number } {
  if (format === "png") {
    return { mimeType: "image/png", ext: "png", formatLabel: "无损 PNG" };
  }
  const mimeType = format === "jpeg" ? "image/jpeg" : "image/webp";
  const ext = format === "jpeg" ? "jpg" : "webp";
  const name = format === "jpeg" ? "JPG" : "WebP";

  if (compression === "lossless" && format === "webp") {
    return { mimeType, ext, formatLabel: "无损 WebP（100%）", quality: 1 };
  }
  if (compression === "targetSize") {
    const safeMb = Math.max(1, Math.min(100, Math.round(targetSizeMb || 14)));
    return { mimeType, ext, formatLabel: `${name} 自动最优（≤ ${safeMb} MB）` };
  }
  const option = collageCompressionOptions.find(item => item.value === compression && (!item.formats || item.formats.includes(format)));
  const quality = option?.quality ?? 0.98;
  const percent = Math.round(quality * 100);
  return { mimeType, ext, formatLabel: `${name}（${percent}% 画质）`, quality };
}

function encodeCanvasBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      value => value ? resolve(value) : reject(new Error("合成图片编码失败")),
      mimeType,
      quality,
    );
  });
}

async function encodeToTargetSize(
  canvas: HTMLCanvasElement,
  format: "jpeg" | "webp",
  targetBytes: number,
  signal?: AbortSignal,
): Promise<{ blob: Blob; qualityLabel: string }> {
  const mimeType = format === "jpeg" ? "image/jpeg" : "image/webp";
  const name = format === "jpeg" ? "JPG" : "WebP";
  signal?.throwIfAborted();

  if (format === "webp") {
    // WebP 先尝试 100% 无损，若未超限直接保留最高无损画质。
    const lossless = await encodeCanvasBlob(canvas, mimeType, 1);
    signal?.throwIfAborted();
    if (lossless.size <= targetBytes) {
      return { blob: lossless, qualityLabel: "无损 WebP" };
    }
  }

  // 尝试 99% 超清近无损。
  const nearLossless = await encodeCanvasBlob(canvas, mimeType, 0.99);
  signal?.throwIfAborted();
  if (nearLossless.size <= targetBytes) {
    return { blob: nearLossless, qualityLabel: `${name} 99%` };
  }

  // 在 [0.50, 0.99] 区间做 6 轮二分查找，寻找不超过目标体积的最高画质。
  let low = 0.5;
  let high = 0.99;
  let bestBlob: Blob | undefined;
  let bestQuality = low;
  for (let step = 0; step < 6; step++) {
    signal?.throwIfAborted();
    const mid = Math.round(((low + high) / 2) * 1000) / 1000;
    const candidate = await encodeCanvasBlob(canvas, mimeType, mid);
    signal?.throwIfAborted();
    if (candidate.size <= targetBytes) {
      bestBlob = candidate;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
    }
  }
  if (bestBlob) {
    return { blob: bestBlob, qualityLabel: `${name} ${Math.round(bestQuality * 100)}%` };
  }

  // 极端大分辨率下 50% 仍超限时兜底尝试 40% 避免报错。
  const fallback = await encodeCanvasBlob(canvas, mimeType, 0.4);
  return { blob: fallback, qualityLabel: `${name} 40%` };
}

export function resolveCollageRatio(
  ratioKey: string,
  rows: number,
  cols: number,
  sizes: Array<{ width?: number; height?: number } | undefined>,
): { totalRatio: number; cellRatio: number } {
  const safeRows = Math.max(1, Math.round(rows));
  const safeCols = Math.max(1, Math.round(cols));
  const option = collageRatioOptions.find(item => item.value === ratioKey);
  if (option?.ratio) {
    const totalRatio = option.ratio;
    return { totalRatio, cellRatio: (totalRatio * safeRows) / safeCols };
  }
  const firstKnown = sizes.find(item => item?.width && item?.height && item.width > 0 && item.height > 0);
  const cellRatio = firstKnown ? firstKnown.width! / firstKnown.height! : 16 / 9;
  return { totalRatio: (cellRatio * safeCols) / safeRows, cellRatio };
}

export function computeCollageDimensions(options: {
  rows: number;
  cols: number;
  ratioKey: string;
  fitMode: CollageFitMode;
  gap: number;
  sizes: Array<{ width?: number; height?: number } | undefined>;
}): CollageDimensions {
  const rows = Math.max(1, Math.min(5, Math.round(options.rows)));
  const cols = Math.max(1, Math.min(5, Math.round(options.cols)));
  const baseGap = Math.max(0, Math.min(64, Math.round(options.gap)));
  const { totalRatio, cellRatio } = resolveCollageRatio(options.ratioKey, rows, cols, options.sizes);

  const validSizes = options.sizes.filter(
    (item): item is { width: number; height: number } =>
      !!item && Number.isFinite(item.width) && Number.isFinite(item.height) && (item.width ?? 0) > 0 && (item.height ?? 0) > 0,
  );

  let rawCellWidth = 1024;
  if (validSizes.length) {
    let bestWidth = 0;
    for (const { width, height } of validSizes) {
      // cover 模式取按目标格比例裁切后的原生像素宽度；contain 模式取完整容纳原图所需的原生像素宽度。
      const candidate = options.fitMode === "cover"
        ? Math.min(width, height * cellRatio)
        : Math.max(width, height * cellRatio);
      if (candidate > bestWidth) bestWidth = candidate;
    }
    rawCellWidth = Math.max(64, bestWidth);
  } else if (cellRatio < 1) {
    rawCellWidth = Math.max(512, Math.round(1024 * cellRatio));
  }
  const rawCellHeight = Math.max(64, rawCellWidth / cellRatio);

  const rawWidth = rawCellWidth * cols + baseGap * (cols - 1);
  const rawHeight = rawCellHeight * rows + baseGap * (rows - 1);
  const edgeScale = Math.min(1, maxCanvasEdge / rawWidth, maxCanvasEdge / rawHeight);
  const pixelScale = Math.min(1, Math.sqrt(maxCanvasPixels / Math.max(1, rawWidth * rawHeight)));
  const scale = Math.min(edgeScale, pixelScale);

  const gap = Math.round(baseGap * scale);
  const width = Math.max(cols, Math.round(rawWidth * scale));
  const height = Math.max(rows, Math.round(rawHeight * scale));
  const cellWidth = Math.max(1, Math.round((width - gap * (cols - 1)) / cols));
  const cellHeight = Math.max(1, Math.round((height - gap * (rows - 1)) / rows));

  return {
    width,
    height,
    cellWidth,
    cellHeight,
    gap,
    totalRatio,
    cellRatio,
    capped: scale < 0.999,
  };
}

async function decodeSourceBitmap(item: CollageSourceItem, signal?: AbortSignal): Promise<ImageBitmap> {
  signal?.throwIfAborted();
  let blob: Blob;
  if (item.source === "local" && item.file) {
    blob = item.file;
  } else if (item.directory && item.path) {
    const buffer = await useWorkspaceFiles(item.directory).read(item.path);
    signal?.throwIfAborted();
    blob = new Blob([buffer], { type: item.mimeType || "image/png" });
  } else {
    throw new Error(`无法读取图片「${item.name}」的原始文件`);
  }
  try {
    return await createImageBitmap(blob);
  } catch {
    // 少数浏览器对 SVG/特殊格式 createImageBitmap 失败时回退到 Image 解码。
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      signal?.throwIfAborted();
      return await createImageBitmap(image);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function drawCellIndexBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  cellLeft: number,
  cellTop: number,
  cellWidth: number,
  cellHeight: number,
) {
  const shortEdge = Math.min(cellWidth, cellHeight);
  let fontSize = Math.max(18, Math.round(shortEdge * 0.085));
  const margin = Math.max(6, Math.round(shortEdge * 0.022));
  const maxBoxWidth = Math.max(24, cellWidth - margin * 2);
  const fontFamily = `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;

  ctx.save();
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  let padX = Math.max(8, Math.round(fontSize * 0.34));
  let metrics = ctx.measureText(label);
  const rawWidth = Math.ceil(metrics.width + padX * 2);
  if (rawWidth > maxBoxWidth) {
    fontSize = Math.max(12, Math.floor((fontSize * maxBoxWidth) / rawWidth));
    padX = Math.max(6, Math.round(fontSize * 0.34));
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    metrics = ctx.measureText(label);
  }

  const boxHeight = Math.round(fontSize * 1.38);
  const boxWidth = Math.min(maxBoxWidth, Math.max(boxHeight, Math.ceil(metrics.width + padX * 2)));
  const x = cellLeft + margin;
  const y = cellTop + margin;
  const radius = Math.max(4, Math.round(fontSize * 0.18));

  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.roundRect(x, y, boxWidth, boxHeight, radius);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const ascent = metrics.actualBoundingBoxAscent;
  const descent = metrics.actualBoundingBoxDescent;
  const verticalOffset = Number.isFinite(ascent) && Number.isFinite(descent) ? (ascent - descent) / 2 : 0;
  ctx.fillText(label, x + boxWidth / 2, y + boxHeight / 2 + verticalOffset * 0.12, Math.max(1, boxWidth - padX * 2));
  ctx.restore();
}

function loadPreviewImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("已取消", "AbortError"));
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      image.onload = null;
      image.onerror = null;
    };
    const onAbort = () => {
      cleanup();
      reject(signal?.reason ?? new DOMException("已取消", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error("预览图加载失败"));
    };
    image.src = url;
  });
}

function drawCollageSources(
  ctx: CanvasRenderingContext2D,
  sources: Array<{ source: CanvasImageSource; width: number; height: number } | null>,
  options: {
    width: number;
    height: number;
    gap: number;
    rows: number;
    cols: number;
    fitMode: CollageFitMode;
    background: CollageBackground;
    showIndexBadge: boolean;
    indexLabels?: string[];
  },
) {
  const { width, height, gap, rows, cols, fitMode, background, showIndexBadge, indexLabels } = options;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (background !== "transparent") {
    ctx.fillStyle = background === "white" ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  const usableWidth = width - gap * (cols - 1);
  const usableHeight = height - gap * (rows - 1);

  for (let row = 0; row < rows; row++) {
    const top = Math.floor((row * usableHeight) / rows) + row * gap;
    const bottom = Math.floor(((row + 1) * usableHeight) / rows) + row * gap;
    const cellHeight = Math.max(1, bottom - top);

    for (let col = 0; col < cols; col++) {
      const entry = sources[row * cols + col];
      if (!entry || entry.width <= 0 || entry.height <= 0) continue;
      const left = Math.floor((col * usableWidth) / cols) + col * gap;
      const right = Math.floor(((col + 1) * usableWidth) / cols) + col * gap;
      const cellWidth = Math.max(1, right - left);

      const srcRatio = entry.width / entry.height;
      const dstRatio = cellWidth / cellHeight;

      if (fitMode === "cover") {
        let sx = 0;
        let sy = 0;
        let sw = entry.width;
        let sh = entry.height;
        if (srcRatio > dstRatio) {
          sw = entry.height * dstRatio;
          sx = (entry.width - sw) / 2;
        } else if (srcRatio < dstRatio) {
          sh = entry.width / dstRatio;
          sy = (entry.height - sh) / 2;
        }
        ctx.drawImage(entry.source, sx, sy, sw, sh, left, top, cellWidth, cellHeight);
      } else {
        let dw = cellWidth;
        let dh = cellHeight;
        if (srcRatio > dstRatio) {
          dh = cellWidth / srcRatio;
        } else {
          dw = cellHeight * srcRatio;
        }
        const dx = left + (cellWidth - dw) / 2;
        const dy = top + (cellHeight - dh) / 2;
        ctx.drawImage(entry.source, 0, 0, entry.width, entry.height, dx, dy, dw, dh);
      }

      if (showIndexBadge) {
        const cellIndex = row * cols + col;
        const badgeLabel = indexLabels ? (indexLabels[cellIndex] ?? "").trim() : String(cellIndex);
        if (badgeLabel) {
          drawCellIndexBadge(ctx, badgeLabel, left, top, cellWidth, cellHeight);
        }
      }
    }
  }
}

export async function estimateCollageSize(options: {
  slots: Array<CollageSourceItem | null>;
  rows: number;
  cols: number;
  dimensions: CollageDimensions;
  fitMode: CollageFitMode;
  background: CollageBackground;
  showIndexBadge?: boolean;
  indexLabels?: string[];
  format?: CollageOutputFormat;
  compression: CollageCompressionLevel;
  targetSizeMb?: number;
  signal?: AbortSignal;
}): Promise<{ bytes: number; exact: boolean; targetAutoHint?: string }> {
  const {
    slots, rows, cols, dimensions, fitMode, background,
    showIndexBadge = true, indexLabels, format = "jpeg", compression, targetSizeMb = 14, signal,
  } = options;
  const totalSlots = rows * cols;
  const effectiveCompression: CollageCompressionLevel =
    compression === "targetSize" ? (format === "webp" ? "lossless" : "ultra") : compression;
  const output = resolveCollageOutputFormat(format, effectiveCompression, targetSizeMb);
  const drawBackground: CollageBackground = format === "jpeg" && background === "transparent" ? "black" : background;
  const scale = Math.min(1, estimateMaxEdge / Math.max(1, dimensions.width, dimensions.height));
  const sampleWidth = Math.max(cols, Math.round(dimensions.width * scale));
  const sampleHeight = Math.max(rows, Math.round(dimensions.height * scale));
  const sampleGap = Math.round(dimensions.gap * scale);

  const sources: Array<{ source: CanvasImageSource; width: number; height: number } | null> = Array.from({ length: totalSlots }, () => null);
  for (let i = 0; i < totalSlots; i++) {
    signal?.throwIfAborted();
    const item = slots[i];
    if (!item?.thumbUrl) continue;
    try {
      const img = await loadPreviewImage(item.thumbUrl, signal);
      sources[i] = { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
    } catch {
      signal?.throwIfAborted();
    }
  }
  signal?.throwIfAborted();

  const canvas = document.createElement("canvas");
  try {
    canvas.width = sampleWidth;
    canvas.height = sampleHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("无法创建估算画布");
    drawCollageSources(ctx, sources, {
      width: sampleWidth,
      height: sampleHeight,
      gap: sampleGap,
      rows,
      cols,
      fitMode,
      background: drawBackground,
      showIndexBadge,
      indexLabels,
    });
    signal?.throwIfAborted();
    const blob = await encodeCanvasBlob(canvas, output.mimeType, output.quality);
    signal?.throwIfAborted();
    const estimated = scale >= 0.999
      ? blob.size
      : Math.max(
        blob.size,
        Math.round(
          blob.size * Math.pow(
            (dimensions.width * dimensions.height) / Math.max(1, sampleWidth * sampleHeight),
            output.mimeType === "image/png" || output.quality === 1 ? 0.94 : 0.86,
          ),
        ),
      );

    if (format !== "png" && compression === "targetSize") {
      const targetBytes = Math.max(1, Math.min(100, Math.round(targetSizeMb || 14))) * 1024 * 1024;
      if (estimated <= targetBytes) {
        return { bytes: estimated, exact: scale >= 0.999, targetAutoHint: format === "webp" ? "无损 WebP 即可满足" : "超清 JPG 即可满足" };
      }
      return { bytes: targetBytes, exact: false, targetAutoHint: `自动寻优最高画质，控制在 ≤ ${Math.round(targetSizeMb)} MB` };
    }

    return { bytes: estimated, exact: scale >= 0.999 };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function renderCollageImage(options: {
  slots: Array<CollageSourceItem | null>;
  rows: number;
  cols: number;
  ratioKey: string;
  fitMode: CollageFitMode;
  gap: number;
  background: CollageBackground;
  showIndexBadge?: boolean;
  indexLabels?: string[];
  format?: CollageOutputFormat;
  compression?: CollageCompressionLevel;
  targetSizeMb?: number;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; width: number; height: number; mimeType: string; ext: string; qualityLabel: string }> {
  const {
    slots, rows, cols, ratioKey, fitMode, gap: baseGap, background,
    showIndexBadge = true, indexLabels, format = "jpeg", compression = "ultra", targetSizeMb = 14, signal,
  } = options;
  const output = resolveCollageOutputFormat(format, compression, targetSizeMb);
  const drawBackground: CollageBackground = format === "jpeg" && background === "transparent" ? "black" : background;
  const totalSlots = rows * cols;
  const bitmaps: Array<ImageBitmap | null> = Array.from({ length: totalSlots }, () => null);
  const canvas = document.createElement("canvas");
  try {
    for (let i = 0; i < totalSlots; i++) {
      signal?.throwIfAborted();
      const item = slots[i];
      if (!item) continue;
      bitmaps[i] = await decodeSourceBitmap(item, signal);
    }
    signal?.throwIfAborted();

    const dimensions = computeCollageDimensions({
      rows,
      cols,
      ratioKey,
      fitMode,
      gap: baseGap,
      sizes: bitmaps.map(bitmap => bitmap ? { width: bitmap.width, height: bitmap.height } : undefined),
    });

    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("无法创建图片合成画布");

    drawCollageSources(
      ctx,
      bitmaps.map(bitmap => bitmap ? { source: bitmap, width: bitmap.width, height: bitmap.height } : null),
      {
        width: dimensions.width,
        height: dimensions.height,
        gap: dimensions.gap,
        rows,
        cols,
        fitMode,
        background: drawBackground,
        showIndexBadge,
        indexLabels,
      },
    );

    signal?.throwIfAborted();
    if (format !== "png" && compression === "targetSize") {
      const safeBytes = Math.max(1, Math.min(100, Number(targetSizeMb) || 14)) * 1024 * 1024;
      const encoded = await encodeToTargetSize(canvas, format, safeBytes, signal);
      return {
        blob: encoded.blob,
        width: dimensions.width,
        height: dimensions.height,
        mimeType: output.mimeType,
        ext: output.ext,
        qualityLabel: encoded.qualityLabel,
      };
    }

    const blob = await encodeCanvasBlob(canvas, output.mimeType, output.quality);
    return {
      blob,
      width: dimensions.width,
      height: dimensions.height,
      mimeType: output.mimeType,
      ext: output.ext,
      qualityLabel: output.formatLabel,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    for (const bitmap of bitmaps) bitmap?.close();
  }
}
