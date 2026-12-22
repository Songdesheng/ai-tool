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

export type QuickPendingTask = {
  taskId: string;
  mediaType: QuickMediaType;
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

export type QuickMediaTaskResult = {
  code: number;
  data: Array<{ path: string; mimeType: string; mediaType: string }> | null;
  message: string;
};

export type QuickMediaTaskStatus = {
  taskId: string;
  state: "running" | "interrupted" | "succeeded" | "failed" | "cancelled";
  resumable?: boolean;
  elapsed?: number;
  progress?: number;
  stage?: string;
  result?: QuickMediaTaskResult;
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

function pendingTasksPath(mediaType: QuickMediaType) {
  return mediaType === "image" ? "images/pendingTasks.json" : "videos/pendingTasks.json";
}

export async function loadQuickPendingTasks(directory: string, mediaType: QuickMediaType, signal?: AbortSignal): Promise<QuickPendingTask[]> {
  const files = useWorkspaceFiles(directory);
  try {
    const data = await files.readJson<unknown>(pendingTasksPath(mediaType), signal);
    if (!Array.isArray(data)) return [];
    return data.filter((item): item is QuickPendingTask =>
      !!item && typeof item === "object"
      && typeof (item as QuickPendingTask).taskId === "string"
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((item as QuickPendingTask).taskId),
    );
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

export async function saveQuickPendingTasks(directory: string, mediaType: QuickMediaType, tasks: QuickPendingTask[]) {
  const files = useWorkspaceFiles(directory);
  await files.writeJson(pendingTasksPath(mediaType), tasks);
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

const rejectedStatuses = new Set([400, 401, 403, 404, 405, 413, 415, 422, 429]);

async function readApiResponse<T>(response: Response, fallbackMessage: string): Promise<T> {
  const text = await response.text();
  const parsed = (() => {
    try { return JSON.parse(text.trim()) as { code?: number; data?: T; message?: string }; }
    catch { return null; }
  })();
  if (!response.ok || !parsed || parsed.code !== 200) {
    const err = new Error(parsed?.message || `${fallbackMessage}（HTTP ${response.status}）`);
    if (rejectedStatuses.has(response.status)) Object.assign(err, { mediaTaskRejected: true, status: response.status });
    else Object.assign(err, { status: response.status });
    throw err;
  }
  return parsed.data as T;
}

export async function startQuickMediaTask(
  payload: Record<string, unknown>,
  taskId: string,
): Promise<{ taskId: string }> {
  const response = await fetch("/api/ai/media/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
    body: JSON.stringify({ ...payload, taskId }),
    signal: AbortSignal.timeout(30000),
  });
  return readApiResponse<{ taskId: string }>(response, "提交生成任务失败");
}

export async function queryQuickMediaTaskStatus(
  directory: string,
  taskIds: string[],
  resume = false,
  signal?: AbortSignal,
): Promise<QuickMediaTaskStatus[]> {
  const response = await fetch("/api/ai/media/tasks/status", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
    body: JSON.stringify({ directory, taskIds, ...(resume ? { resume: true } : {}) }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  return readApiResponse<QuickMediaTaskStatus[]>(response, "查询任务状态失败");
}

export async function cancelQuickMediaTasks(
  directory: string,
  taskIds: string[],
): Promise<void> {
  if (!taskIds.length) return;
  const response = await fetch("/api/ai/media/tasks/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
    body: JSON.stringify({ directory, taskIds }),
    signal: AbortSignal.timeout(10000),
  });
  await readApiResponse(response, "取消生成任务失败");
}
