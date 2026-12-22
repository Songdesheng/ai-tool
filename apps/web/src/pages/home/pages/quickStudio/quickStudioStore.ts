import http from "@/lib/http";
import useWorkspaceFiles from "@/lib/workspaceFiles";

export type QuickMediaType = "image" | "video";

export type QuickReferenceFile = {
  path: string;
  mimeType: string;
  name: string;
  mediaType?: QuickMediaType;
};

export type QuickHistoryItem = {
  id: string;
  mediaType: QuickMediaType;
  path: string;
  mimeType: string;
  title?: string;
  prompt: string;
  modelKey: string;
  modelLabel: string;
  providerLabel: string;
  ratio: string;
  size?: string;
  resolution?: string;
  duration?: number;
  createdAt: number;
};

export type QuickPriceQuote = {
  price: string;
  tips: string;
  totalAmount?: number;
};

type WorkspaceListResult = {
  path: string;
  absolutePath: string;
  directories: { name: string; path: string }[];
};

let studioDirPromise: Promise<string> | undefined;

export async function findQuickStudioDirectory(signal?: AbortSignal): Promise<string | undefined> {
  const rootInfo = await http<WorkspaceListResult>({ method: "GET", url: "/api/workspaces/list", signal });
  if (!rootInfo.directories.some(item => item.name === "quickStudio")) return undefined;
  const studioInfo = await http<WorkspaceListResult>({ method: "GET", url: "/api/workspaces/list", params: { path: "quickStudio" }, signal });
  return studioInfo.absolutePath;
}

export async function ensureQuickStudioDirectory(): Promise<string> {
  if (studioDirPromise) return studioDirPromise;
  studioDirPromise = (async () => {
    const rootInfo = await http<WorkspaceListResult>({ method: "GET", url: "/api/workspaces/list" });
    const rootDir = rootInfo.absolutePath;
    if (!rootInfo.directories.some(item => item.name === "quickStudio")) {
      const rootFiles = useWorkspaceFiles(rootDir);
      await rootFiles.mkdir("quickStudio").catch(() => {});
    }
    const studioInfo = await http<WorkspaceListResult>({ method: "GET", url: "/api/workspaces/list", params: { path: "quickStudio" } });
    const studioDir = studioInfo.absolutePath;
    const studioFiles = useWorkspaceFiles(studioDir);
    const existing = new Set(studioInfo.directories.map(item => item.name));
    for (const sub of ["images", "videos", "refs"]) {
      if (!existing.has(sub)) await studioFiles.mkdir(sub).catch(() => {});
    }
    return studioDir;
  })().catch(error => {
    studioDirPromise = undefined;
    throw error;
  });
  return studioDirPromise;
}

function historyPath(mediaType: QuickMediaType) {
  return mediaType === "image" ? "images/history.json" : "videos/history.json";
}

export async function loadQuickHistory(directory: string, mediaType: QuickMediaType, signal?: AbortSignal): Promise<QuickHistoryItem[]> {
  const files = useWorkspaceFiles(directory);
  try {
    const data = await files.readJson<unknown>(historyPath(mediaType), signal);
    if (!Array.isArray(data)) return [];
    return data.filter((item): item is QuickHistoryItem =>
      !!item && typeof item === "object" && typeof (item as QuickHistoryItem).path === "string",
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

export async function saveQuickHistory(directory: string, mediaType: QuickMediaType, items: QuickHistoryItem[]) {
  const files = useWorkspaceFiles(directory);
  await files.writeJson(historyPath(mediaType), items);
}

export async function uploadQuickReference(directory: string, file: File): Promise<QuickReferenceFile> {
  const files = useWorkspaceFiles(directory);
  const isVideo = file.type.startsWith("video/");
  const extMatch = file.name.match(/\.[a-zA-Z0-9]{1,10}$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : isVideo ? ".mp4" : file.type.includes("png") ? ".png" : ".jpg";
  const path = `refs/${crypto.randomUUID()}${ext}`;
  await files.write(path, file, true);
  return {
    path,
    mimeType: file.type || (isVideo ? "video/mp4" : "image/png"),
    name: file.name,
    mediaType: isVideo ? "video" : "image",
  };
}

export async function queryQuickPrice(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<QuickPriceQuote | null> {
  const response = await fetch("/api/ai/media/price", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
    body: JSON.stringify(payload),
    signal,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code !== 200) return null;
  return body.data ?? null;
}

export async function runQuickMediaGeneration(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Array<{ path: string; mimeType: string; mediaType: string }>> {
  const response = await fetch("/api/ai/media/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
    body: JSON.stringify(payload),
    signal,
  });
  const text = await response.text();
  const parsed = (() => {
    try { return JSON.parse(text.trim()); }
    catch { return null; }
  })();
  if (!response.ok || !parsed || parsed.code !== 200) {
    throw new Error(parsed?.message || `生成失败（HTTP ${response.status}）`);
  }
  return Array.isArray(parsed.data) ? parsed.data : [];
}
