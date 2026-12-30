import type {
  Collaborator,
  DocumentRow,
  DocumentSummary,
  EditorContent,
  User,
  VersionDetail,
  VersionSummary,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      (payload && typeof payload.error === "string" && payload.error) ||
      `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const api = {
  session: () => request<{ user: User }>("/api/session"),
  switchUser: (userId: string) =>
    request<{ user: User }>("/api/session", {
      method: "POST",
      body: JSON.stringify({ userId }),
    }),
  users: () => request<{ users: User[] }>("/api/users"),

  documents: () => request<{ documents: DocumentSummary[] }>("/api/documents"),
  document: (id: string) =>
    request<{ document: DocumentRow; access: "owner" | "edit" | "view" }>(
      `/api/documents/${id}`,
    ),
  createDocument: (title?: string) =>
    request<{ document: DocumentRow }>("/api/documents", {
      method: "POST",
      body: JSON.stringify(title ? { title } : {}),
    }),
  updateDocument: (id: string, patch: { title?: string; content?: EditorContent }) =>
    request<{ document: DocumentRow }>(`/api/documents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteDocument: (id: string) =>
    request<{ deleted: boolean }>(`/api/documents/${id}`, { method: "DELETE" }),

  importFile: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ document: DocumentRow }>("/api/documents/import", {
      method: "POST",
      body: form,
    });
  },

  versions: (id: string) =>
    request<{ versions: VersionSummary[] }>(`/api/documents/${id}/versions`),
  version: (id: string, versionId: string) =>
    request<{ version: VersionDetail }>(`/api/documents/${id}/versions/${versionId}`),
  restoreVersion: (id: string, versionId: string) =>
    request<{ document: DocumentRow; versions: VersionSummary[] }>(
      `/api/documents/${id}/versions/${versionId}/restore`,
      { method: "POST" },
    ),

  collaborators: (id: string) =>
    request<{ collaborators: Collaborator[]; access: string }>(
      `/api/documents/${id}/shares`,
    ),
  share: (id: string, userId: string, permission: "view" | "edit") =>
    request<{ collaborators: Collaborator[] }>(`/api/documents/${id}/shares`, {
      method: "POST",
      body: JSON.stringify({ userId, permission }),
    }),
  revoke: (id: string, userId: string) =>
    request<{ collaborators: Collaborator[] }>(
      `/api/documents/${id}/shares?userId=${userId}`,
      { method: "DELETE" },
    ),
};
