const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000")
).replace(/\/+$/, "");
const API_TARGET_LABEL = API_URL || "same-origin API";

const REQUEST_TIMEOUT_MS = 12000;
const GET_CACHE_TTL_MS = 15000;

type ApiErrorResponse = {
  message?: string;
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type Credentials = {
  email: string;
  password: string;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
};

export type RegisterResponse = {
  message: string;
  user?: {
    id: number;
    email: string;
    createdAt: string;
  };
};

export type MessageResponse = {
  message: string;
};

export type RefreshResponse = {
  accessToken: string;
};

export type Task = {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
  userId: number;
};

export type TaskFilterStatus = "all" | "pending" | "completed";

export type TaskQueryOptions = {
  search?: string;
  status?: TaskFilterStatus;
  page?: number;
  limit?: number;
};

export type TaskSummary = {
  all: number;
  pending: number;
  completed: number;
};

export type AuthSession = {
  accessToken: string;
  refreshToken: string | null;
  onAccessToken: (nextAccessToken: string) => void;
  onSessionExpired?: () => void;
};

type CacheEntry<T> = {
  expiresAt: number;
  data: T;
};

const taskCache = new Map<string, CacheEntry<Task[]>>();
const taskSummaryCache = new Map<string, CacheEntry<TaskSummary>>();

const makeSessionCacheKey = (session: AuthSession) =>
  session.refreshToken ?? session.accessToken;

const getCachedValue = <T>(
  cacheStore: Map<string, CacheEntry<T>>,
  key: string
): T | null => {
  const cached = cacheStore.get(key);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt < Date.now()) {
    cacheStore.delete(key);
    return null;
  }

  return cached.data;
};

const setCachedValue = <T>(
  cacheStore: Map<string, CacheEntry<T>>,
  key: string,
  data: T
) => {
  cacheStore.set(key, {
    data,
    expiresAt: Date.now() + GET_CACHE_TTL_MS,
  });
};

const clearTaskCaches = () => {
  taskCache.clear();
  taskSummaryCache.clear();
};

const parseJson = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        `Request timed out. Ensure backend API is running at ${API_TARGET_LABEL}.`,
        408
      );
    }

    throw new ApiError(
      `Unable to connect to API at ${API_TARGET_LABEL}. Start backend server and try again.`,
      0
    );
  } finally {
    clearTimeout(timeout);
  }

  const payload = await parseJson(response);
  const data = (payload ?? {}) as ApiErrorResponse;

  if (!response.ok) {
    if (response.status === 401 && path === "/auth/login") {
      throw new ApiError("Invalid email or password.", response.status);
    }

    if (response.status === 409 && path === "/auth/register") {
      throw new ApiError("User already exists. Please login instead.", response.status);
    }

    if (response.status === 401) {
      throw new ApiError(data.message ?? "Session expired. Please login again.", 401);
    }

    if (response.status === 404) {
      throw new ApiError(
        data.message ??
          `API route not found. Confirm backend is available at ${API_TARGET_LABEL}.`,
        response.status
      );
    }

    if (response.status === 503) {
      throw new ApiError(
        data.message ??
          "Backend database is currently unavailable. Please retry once the server is healthy.",
        response.status
      );
    }

    throw new ApiError(data.message ?? "Request failed", response.status);
  }

  return payload as T;
};

const withSession = async <T>(
  session: AuthSession,
  makeRequest: (accessToken: string) => Promise<T>
): Promise<T> => {
  try {
    return await makeRequest(session.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }

    if (!session.refreshToken) {
      session.onSessionExpired?.();
      throw new ApiError("Session expired. Please login again.", 401);
    }

    try {
      const refreshed = await refreshAccessToken(session.refreshToken);
      session.onAccessToken(refreshed.accessToken);
      return await makeRequest(refreshed.accessToken);
    } catch (refreshError) {
      session.onSessionExpired?.();

      if (refreshError instanceof ApiError && refreshError.status === 401) {
        throw new ApiError("Session expired. Please login again.", 401);
      }

      throw refreshError;
    }
  }
};

const buildTaskQuery = ({
  search,
  status = "all",
  page,
  limit = 100,
}: TaskQueryOptions = {}): string => {
  const params = new URLSearchParams();

  if (search && search.trim().length > 0) {
    params.set("search", search.trim());
  }

  if (status !== "all") {
    params.set("status", status);
  }

  if (typeof page === "number" && Number.isInteger(page) && page > 0) {
    params.set("page", String(page));
  }

  if (Number.isInteger(limit) && limit > 0) {
    params.set("limit", String(limit));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
};

export const registerUser = (data: Credentials) => {
  return request<RegisterResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
};

export const loginUser = (data: Credentials) => {
  return request<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(data),
  });
};

export const refreshAccessToken = (refreshToken: string) => {
  return request<RefreshResponse>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
};

export const forgotPassword = (data: {
  email: string;
  newPassword: string;
}) => {
  return request<MessageResponse>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(data),
  });
};

export const logoutUser = async (refreshToken: string | null) => {
  if (!refreshToken) {
    return;
  }

  await request<{ message: string }>("/auth/logout", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
};

export const getTasks = (
  session: AuthSession,
  options: TaskQueryOptions = {}
) => {
  const query = buildTaskQuery(options);
  const cacheKey = `${makeSessionCacheKey(session)}::${query || "all"}`;
  const cached = getCachedValue(taskCache, cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  return withSession(session, async (accessToken) => {
    const tasks = await request<Task[]>(`/tasks${query}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    setCachedValue(taskCache, cacheKey, tasks);
    return tasks;
  });
};

export const createTask = (session: AuthSession, data: { title: string }) => {
  return withSession(session, async (accessToken) => {
    const createdTask = await request<Task>("/tasks", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(data),
    });
    clearTaskCaches();
    return createdTask;
  });
};

export const updateTask = (
  session: AuthSession,
  taskId: number,
  data: { title?: string; completed?: boolean }
) => {
  return withSession(session, async (accessToken) => {
    const updatedTask = await request<Task>(`/tasks/${taskId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(data),
    });
    clearTaskCaches();
    return updatedTask;
  });
};

export const toggleTask = (session: AuthSession, taskId: number) => {
  return withSession(session, async (accessToken) => {
    const toggledTask = await request<Task>(`/tasks/${taskId}/toggle`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    clearTaskCaches();
    return toggledTask;
  });
};

export const deleteTask = (session: AuthSession, taskId: number) => {
  return withSession(session, async (accessToken) => {
    const result = await request<{ message: string }>(`/tasks/${taskId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    clearTaskCaches();
    return result;
  });
};

export const getTaskSummary = (session: AuthSession) => {
  const cacheKey = makeSessionCacheKey(session);
  const cached = getCachedValue(taskSummaryCache, cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  return withSession(session, async (accessToken) => {
    const summary = await request<TaskSummary>("/tasks/summary", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    setCachedValue(taskSummaryCache, cacheKey, summary);
    return summary;
  });
};

export const markTasksCompleted = (session: AuthSession, taskIds: number[]) => {
  return withSession(session, async (accessToken) => {
    const result = await request<{ updatedCount: number }>("/tasks/mark-completed", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ ids: taskIds }),
    });
    clearTaskCaches();
    return result;
  });
};
