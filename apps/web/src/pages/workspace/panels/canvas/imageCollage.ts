import useWorkspaceFiles from "@/lib/workspaceFiles";

export type CollageFitMode = "cover" | "contain";
export type CollageBackground = "black" | "white" | "transparent";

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

// 兼顾最高画质（8K 级约 6700 万像素）与浏览器 Canvas 硬件上限、缩略图解码稳定性。
const maxCanvasEdge = 8192;
const maxCanvasPixels = 67_108_864;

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

export async function renderCollagePng(options: {
  slots: Array<CollageSourceItem | null>;
  rows: number;
  cols: number;
  ratioKey: string;
  fitMode: CollageFitMode;
  gap: number;
  background: CollageBackground;
  showIndexBadge?: boolean;
  indexLabels?: string[];
  signal?: AbortSignal;
}): Promise<{ blob: Blob; width: number; height: number }> {
  const { slots, rows, cols, ratioKey, fitMode, gap: baseGap, background, showIndexBadge = true, indexLabels, signal } = options;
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
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (background !== "transparent") {
      ctx.fillStyle = background === "white" ? "#ffffff" : "#000000";
      ctx.fillRect(0, 0, dimensions.width, dimensions.height);
    } else {
      ctx.clearRect(0, 0, dimensions.width, dimensions.height);
    }

    const usableWidth = dimensions.width - dimensions.gap * (cols - 1);
    const usableHeight = dimensions.height - dimensions.gap * (rows - 1);

    for (let row = 0; row < rows; row++) {
      const top = Math.floor((row * usableHeight) / rows) + row * dimensions.gap;
      const bottom = Math.floor(((row + 1) * usableHeight) / rows) + row * dimensions.gap;
      const cellHeight = Math.max(1, bottom - top);

      for (let col = 0; col < cols; col++) {
        const bitmap = bitmaps[row * cols + col];
        if (!bitmap) continue;
        const left = Math.floor((col * usableWidth) / cols) + col * dimensions.gap;
        const right = Math.floor(((col + 1) * usableWidth) / cols) + col * dimensions.gap;
        const cellWidth = Math.max(1, right - left);

        const srcRatio = bitmap.width / bitmap.height;
        const dstRatio = cellWidth / cellHeight;

        if (fitMode === "cover") {
          let sx = 0;
          let sy = 0;
          let sw = bitmap.width;
          let sh = bitmap.height;
          if (srcRatio > dstRatio) {
            sw = bitmap.height * dstRatio;
            sx = (bitmap.width - sw) / 2;
          } else if (srcRatio < dstRatio) {
            sh = bitmap.width / dstRatio;
            sy = (bitmap.height - sh) / 2;
          }
          ctx.drawImage(bitmap, sx, sy, sw, sh, left, top, cellWidth, cellHeight);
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
          ctx.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, dx, dy, dw, dh);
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

    signal?.throwIfAborted();
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error("合成 PNG 编码失败")), "image/png");
    });
    return { blob, width: dimensions.width, height: dimensions.height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    for (const bitmap of bitmaps) bitmap?.close();
  }
}
