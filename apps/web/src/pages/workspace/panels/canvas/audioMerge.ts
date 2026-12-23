import useWorkspaceFiles from "@/lib/workspaceFiles";

export type AudioMergeSourceItem = {
  id: string;
  source: "canvas" | "local";
  name: string;
  previewUrl: string;
  directory?: string;
  path?: string;
  file?: File;
  mimeType: string;
  nodeId?: string;
  selected?: boolean;
  duration?: number;
};

export type AudioGapOption = {
  value: number;
  label: string;
};

export const audioGapOptions: AudioGapOption[] = [
  { value: 0, label: "无缝" },
  { value: 0.2, label: "0.2 秒" },
  { value: 0.5, label: "0.5 秒" },
  { value: 1, label: "1.0 秒" },
];

const maxSampleRate = 48000;
const minSampleRate = 16000;
const edgeFadeSeconds = 0.005;

export function formatAudioDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "--:--";
  const rounded = Math.round(seconds * 10) / 10;
  const mins = Math.floor(rounded / 60);
  const secs = rounded - mins * 60;
  return `${mins}:${secs.toFixed(1).padStart(4, "0")}`;
}

async function readAudioArrayBuffer(item: AudioMergeSourceItem, signal?: AbortSignal): Promise<ArrayBuffer> {
  signal?.throwIfAborted();
  if (item.source === "local" && item.file) {
    return await item.file.arrayBuffer();
  }
  if (item.directory && item.path) {
    const buffer = await useWorkspaceFiles(item.directory).read(item.path);
    signal?.throwIfAborted();
    return buffer;
  }
  throw new Error(`无法读取音频「${item.name}」的原始文件`);
}

async function decodeAudioItem(ctx: AudioContext, item: AudioMergeSourceItem, signal?: AbortSignal): Promise<AudioBuffer> {
  const raw = await readAudioArrayBuffer(item, signal);
  signal?.throwIfAborted();
  try {
    // decodeAudioData 会接管 ArrayBuffer，传入副本避免复用异常。
    return await ctx.decodeAudioData(raw.slice(0));
  } catch {
    throw new Error(`无法解码音频「${item.name}」，请确认音频格式有效`);
  }
}

function encodeWav16Bit(buffer: AudioBuffer): Blob {
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let ch = 0; ch < channels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch]![frame] ?? 0));
      view.setInt16(offset, sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff), true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function renderMergedAudioWav(options: {
  items: AudioMergeSourceItem[];
  gapSeconds: number;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; duration: number; sampleRate: number; channels: number }> {
  const { items, gapSeconds, signal } = options;
  if (items.length < 2) throw new Error("请至少选择 2 段音频进行合成");
  const safeGap = Math.max(0, Math.min(5, Number.isFinite(gapSeconds) ? gapSeconds : 0));

  const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error("当前浏览器不支持音频合成");

  const decodeCtx = new AudioCtx();
  const decoded: AudioBuffer[] = [];
  try {
    for (const item of items) {
      signal?.throwIfAborted();
      decoded.push(await decodeAudioItem(decodeCtx, item, signal));
    }
  } finally {
    await decodeCtx.close().catch(() => {});
  }
  signal?.throwIfAborted();

  const targetChannels = decoded.some(buf => buf.numberOfChannels > 1) ? 2 : 1;
  const maxSourceRate = Math.max(...decoded.map(buf => buf.sampleRate));
  const targetSampleRate = Math.max(minSampleRate, Math.min(maxSampleRate, maxSourceRate));
  const totalSeconds = decoded.reduce((sum, buf) => sum + buf.duration, 0) + safeGap * (decoded.length - 1);
  if (!(totalSeconds > 0)) throw new Error("选中音频时长无效，无法合成");

  const totalFrames = Math.max(1, Math.ceil(totalSeconds * targetSampleRate));
  const offline = new OfflineAudioContext(targetChannels, totalFrames, targetSampleRate);

  let cursor = 0;
  for (let index = 0; index < decoded.length; index++) {
    const buffer = decoded[index]!;
    const source = offline.createBufferSource();
    source.buffer = buffer;

    // 仅在接缝处施加极短 5ms 微淡入淡出，消除硬拼接爆音且不损失人声字头字尾。
    const fade = Math.min(edgeFadeSeconds, buffer.duration / 6);
    if (fade > 0.0005) {
      const gain = offline.createGain();
      const startTime = cursor;
      const endTime = cursor + buffer.duration;
      gain.gain.setValueAtTime(index === 0 ? 1 : 0, startTime);
      if (index > 0) gain.gain.linearRampToValueAtTime(1, startTime + fade);
      if (index < decoded.length - 1) {
        gain.gain.setValueAtTime(1, Math.max(startTime + fade, endTime - fade));
        gain.gain.linearRampToValueAtTime(0, endTime);
      }
      source.connect(gain);
      gain.connect(offline.destination);
    } else {
      source.connect(offline.destination);
    }

    source.start(cursor);
    cursor += buffer.duration + safeGap;
  }

  const rendered = await offline.startRendering();
  signal?.throwIfAborted();
  const blob = encodeWav16Bit(rendered);
  return {
    blob,
    duration: rendered.duration,
    sampleRate: rendered.sampleRate,
    channels: rendered.numberOfChannels,
  };
}
