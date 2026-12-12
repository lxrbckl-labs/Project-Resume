/**
 * The typed client for the HTTP API (docs/api.md). Every function throws `ApiFailure` on an error
 * response; `code === "unauthenticated"` means the session is gone.
 */
import type {
  AgentToken,
  ApiError,
  AppSettings,
  AppSettingsInput,
  AuditEntry,
  CreateResumeInput,
  Instruction,
  InstructionInput,
  InstructionPatch,
  JobPostingInput,
  KbEntry,
  KbEntryInput,
  KbEntryPatch,
  KbEntrySummary,
  KbFolder,
  KbTree,
  KbUploadResult,
  Me,
  Resume,
  ResumeFilter,
  ResumeSummary,
  SaveResumeDataInput,
  ShareLink,
  ShareView,
  ShareViewStats,
  UpdateResumeInput,
  Version,
  VersionSummary,
} from "@resume/schema";

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly error: ApiError,
  ) {
    super(error.message);
  }
  get code(): ApiError["code"] {
    return this.error.code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const payload = body === undefined ? undefined : isForm ? body : JSON.stringify(body);
  const response = await fetch(path, {
    method,
    // Lets a save that starts as the tab closes still reach the server (browsers cap such bodies at 64 KB).
    keepalive: typeof payload === "string" && payload.length < 60_000,
    credentials: "same-origin",
    headers: {
      ...(method === "GET" ? {} : { "X-Requested-With": "resume" }),
      ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
    },
    body: payload,
  });
  if (!response.ok) {
    let error: ApiError = { code: "internal", message: `The server answered ${response.status}.` };
    try {
      const parsed = (await response.json()) as { error?: ApiError };
      if (parsed.error) error = parsed.error;
    } catch {
      // Not JSON: keep the generic message.
    }
    throw new ApiFailure(response.status, error);
  }
  return (await response.json()) as T;
}

const get = <T>(path: string) => request<T>("GET", path);
const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body);
const put = <T>(path: string, body?: unknown) => request<T>("PUT", path, body);
const patch = <T>(path: string, body?: unknown) => request<T>("PATCH", path, body);
const del = <T>(path: string) => request<T>("DELETE", path);

const query = (params: Record<string, string | number | undefined | null>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
};

type Ok = { ok: true };

export const api = {
  auth: {
    me: () => get<Me>("/api/me"),
    login: (username: string, password: string) =>
      post<Me>("/api/auth/login", { username, password }),
    logout: () => post<Ok>("/api/auth/logout"),
    changePassword: (current: string, next: string) =>
      post<Ok>("/api/auth/password", { current, next }),
  },
  resumes: {
    list: (params: { q?: string; filter?: ResumeFilter; tag?: string } = {}) =>
      get<{ resumes: ResumeSummary[]; tags: string[] }>(`/api/resumes${query(params)}`),
    create: (input: CreateResumeInput) => post<Resume>("/api/resumes", input),
    get: (id: string) => get<Resume>(`/api/resumes/${id}`),
    update: (id: string, input: UpdateResumeInput) => patch<Resume>(`/api/resumes/${id}`, input),
    saveData: (id: string, input: SaveResumeDataInput) =>
      put<Resume>(`/api/resumes/${id}/data`, input),
    trash: (id: string) => post<Resume>(`/api/resumes/${id}/trash`),
    restore: (id: string) => post<Resume>(`/api/resumes/${id}/restore`),
    remove: (id: string) => del<Ok>(`/api/resumes/${id}`),
    versions: (id: string) => get<{ versions: VersionSummary[] }>(`/api/resumes/${id}/versions`),
    version: (id: string, revision: number) =>
      get<Version>(`/api/resumes/${id}/versions/${revision}`),
    restoreVersion: (id: string, revision: number) =>
      post<Resume>(`/api/resumes/${id}/versions/${revision}/restore`),
    undo: (id: string) => post<Resume>(`/api/resumes/${id}/undo`),
    setJobPosting: (id: string, input: JobPostingInput) =>
      put<Resume>(`/api/resumes/${id}/job-posting`, input),
    clearJobPosting: (id: string) => del<Resume>(`/api/resumes/${id}/job-posting`),
    /** The URL of the PDF download (a plain link or `window.open`). */
    pdfUrl: (id: string) => `/api/resumes/${id}/pdf`,
  },
  settings: {
    get: () => get<AppSettings>("/api/settings"),
    update: (input: AppSettingsInput) => put<AppSettings>("/api/settings", input),
  },
  shares: {
    list: (resumeId: string) => get<{ shares: ShareLink[] }>(`/api/resumes/${resumeId}/shares`),
    create: (resumeId: string, name: string) =>
      post<ShareLink>(`/api/resumes/${resumeId}/shares`, { name }),
    revoke: (id: string) => post<ShareLink>(`/api/shares/${id}/revoke`),
    views: (id: string) => get<{ views: ShareView[] }>(`/api/shares/${id}/views`),
    stats: (days: number) =>
      get<ShareViewStats>(`/api/share-views${query({ days: String(days) })}`),
  },
  kb: {
    tree: () => get<KbTree>("/api/kb"),
    search: (q: string) => get<{ entries: KbEntrySummary[] }>(`/api/kb/entries${query({ q })}`),
    entry: (id: string) => get<KbEntry>(`/api/kb/entries/${id}`),
    createEntry: (input: KbEntryInput) => post<KbEntry>("/api/kb/entries", input),
    updateEntry: (id: string, input: KbEntryPatch) =>
      patch<KbEntry>(`/api/kb/entries/${id}`, input),
    removeEntry: (id: string) => del<Ok>(`/api/kb/entries/${id}`),
    createFolder: (name: string, parentId: string | null) =>
      post<KbFolder>("/api/kb/folders", { name, parentId }),
    updateFolder: (id: string, input: { name?: string; parentId?: string | null }) =>
      patch<KbFolder>(`/api/kb/folders/${id}`, input),
    removeFolder: (id: string) => del<Ok>(`/api/kb/folders/${id}`),
    /**
     * Upload files, keeping their folders. `path` is the file's path relative to what was picked
     * (`file.webkitRelativePath`, or the name for a loose file).
     */
    upload: (files: Array<{ file: File; path: string }>, folderId: string | null) => {
      const form = new FormData();
      for (const { file, path } of files) form.append("files", file, path);
      if (folderId) form.append("folderId", folderId);
      return post<KbUploadResult>("/api/kb/upload", form);
    },
  },
  instructions: {
    list: (resumeId?: string) =>
      get<{ instructions: Instruction[] }>(`/api/instructions${query({ resumeId })}`),
    create: (input: InstructionInput) => post<Instruction>("/api/instructions", input),
    update: (id: string, input: InstructionPatch) =>
      patch<Instruction>(`/api/instructions/${id}`, input),
    remove: (id: string) => del<Ok>(`/api/instructions/${id}`),
  },
  tokens: {
    list: () => get<{ tokens: AgentToken[] }>("/api/tokens"),
    create: (name: string, scope: "read" | "write") =>
      post<{ token: AgentToken; secret: string }>("/api/tokens", { name, scope }),
    revoke: (id: string) => post<AgentToken>(`/api/tokens/${id}/revoke`),
  },
  audit: {
    list: (params: { actor?: "all" | "agent" | "user"; limit?: number; before?: string } = {}) =>
      get<{ entries: AuditEntry[]; next: string | null }>(`/api/audit${query(params)}`),
  },
  uploads: {
    picture: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return post<{ url: string }>("/api/uploads/picture", form);
    },
  },
};
