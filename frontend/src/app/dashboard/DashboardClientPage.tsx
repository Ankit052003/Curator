"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  createTask,
  deleteTask,
  getTasks,
  markTasksCompleted,
  logoutUser,
  toggleTask,
  updateTask,
  type AuthSession,
  type Task,
  type TaskFilterStatus,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import UserMenu from "@/components/UserMenu";
import {
  DASHBOARD_PREFERENCES_EVENT,
  DASHBOARD_PREFERENCES_KEY,
  readDashboardPreferences,
} from "@/lib/dashboardPreferences";

const PAGE_SIZE = 4;

type DashboardFilter = TaskFilterStatus;
type PriorityLevel = "high" | "medium" | "low";
type ToastTone = "success" | "error";

type ToastMessage = {
  id: number;
  tone: ToastTone;
  message: string;
};

const DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const formatDate = (dateValue: string) =>
  DISPLAY_DATE_FORMATTER.format(new Date(dateValue));

const getCategory = (title: string) => {
  const normalized = title.toLowerCase();

  if (/(design|brand|ui|ux)/.test(normalized)) return "Design System";
  if (/(strategy|plan|sprint|roadmap)/.test(normalized)) return "Planning";
  if (/(report|finance|budget|analysis)/.test(normalized)) return "Reporting";
  if (/(review|qa|test|audit)/.test(normalized)) return "Review";
  if (/(release|deploy|build|dev)/.test(normalized)) return "Engineering";

  return "General";
};

const getPriority = (task: Task): PriorityLevel => {
  const score = (task.title.length + task.id) % 3;
  if (score === 0) return "high";
  if (score === 1) return "medium";
  return "low";
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
};

const getGreetingLabel = () => {
  const hour = new Date().getHours();

  if (hour < 12) {
    return "Good morning";
  }

  if (hour < 17) {
    return "Good afternoon";
  }

  return "Good evening";
};

export default function DashboardClientPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { token, refreshToken, userEmail, updateAccessToken, logout, isReady } =
    useAuth();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<DashboardFilter>("all");
  const [page, setPage] = useState(1);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [error, setError] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const toastIdRef = useRef(0);

  const showToast = useCallback((message: string, tone: ToastTone = "success") => {
    const id = toastIdRef.current + 1;
    toastIdRef.current = id;
    setToasts((prev) => [...prev, { id, tone, message }]);

    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3000);
  }, []);

  const handleSessionExpired = useCallback(() => {
    logout();
    router.replace("/login");
  }, [logout, router]);

  const session = useMemo<AuthSession | null>(() => {
    if (!token) {
      return null;
    }

    return {
      accessToken: token,
      refreshToken,
      onAccessToken: updateAccessToken,
      onSessionExpired: handleSessionExpired,
    };
  }, [token, refreshToken, updateAccessToken, handleSessionExpired]);

  const fetchTasks = useCallback(async () => {
    if (!session) {
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const response = await getTasks(session, { limit: 100 });
      setTasks(response);
    } catch (err) {
      const message = getErrorMessage(err, "Unable to load tasks.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsLoading(false);
    }
  }, [session, showToast]);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    if (!session) {
      router.replace("/login");
      return;
    }

    void fetchTasks();
  }, [isReady, session, fetchTasks, router]);

  useEffect(() => {
    if (!isComposerOpen) {
      return;
    }

    window.setTimeout(() => {
      composerInputRef.current?.focus();
    }, 0);
  }, [isComposerOpen]);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  useEffect(() => {
    if (searchParams.get("view") === "archive") {
      setStatusFilter("completed");
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncDarkMode = () => {
      setIsDarkMode(readDashboardPreferences().darkMode);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === DASHBOARD_PREFERENCES_KEY || event.key === null) {
        syncDarkMode();
      }
    };

    const handlePreferenceEvent = () => {
      syncDarkMode();
    };

    syncDarkMode();
    window.addEventListener("storage", handleStorage);
    window.addEventListener(DASHBOARD_PREFERENCES_EVENT, handlePreferenceEvent);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(
        DASHBOARD_PREFERENCES_EVENT,
        handlePreferenceEvent
      );
    };
  }, []);

  const isArchiveView = searchParams.get("view") === "archive";

  const filteredTasks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return [...tasks]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .filter((task) => {
        if (statusFilter === "pending" && task.completed) return false;
        if (statusFilter === "completed" && !task.completed) return false;
        if (!normalizedQuery) return true;
        return task.title.toLowerCase().includes(normalizedQuery);
      });
  }, [tasks, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedTasks = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredTasks.slice(start, start + PAGE_SIZE);
  }, [filteredTasks, page]);

  const pageNumbers = useMemo(() => {
    const maxButtons = 3;
    let start = Math.max(1, page - 1);
    const provisionalEnd = Math.min(totalPages, start + maxButtons - 1);

    if (provisionalEnd - start + 1 < maxButtons) {
      start = Math.max(1, provisionalEnd - maxButtons + 1);
    }

    const end = Math.min(totalPages, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, totalPages]);

  const activeCount = useMemo(
    () => tasks.filter((task) => !task.completed).length,
    [tasks]
  );
  const pendingCount = useMemo(
    () => tasks.filter((task) => !task.completed).length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((task) => task.completed).length,
    [tasks]
  );

  const pageStart =
    filteredTasks.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(page * PAGE_SIZE, filteredTasks.length);

  const userDisplayName = useMemo(() => {
    if (!userEmail) {
      return "Workspace User";
    }

    const normalized = userEmail.trim();
    if (!normalized) {
      return "Workspace User";
    }

    const source = normalized.includes("@")
      ? normalized.split("@")[0]
      : normalized;
    const normalizedSource = source.trim();
    if (!normalizedSource) {
      return "Workspace User";
    }

    return normalizedSource
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }, [userEmail]);

  const userFirstName = useMemo(() => {
    const source = userDisplayName.trim();
    if (!source) {
      return "there";
    }

    return source.split(" ")[0] || "there";
  }, [userDisplayName]);

  const greeting = useMemo(() => getGreetingLabel(), []);

  const replaceTask = useCallback((nextTask: Task) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === nextTask.id ? nextTask : task))
    );
  }, []);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session) {
      return;
    }

    const normalizedTitle = newTitle.trim();
    if (!normalizedTitle) {
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const createdTask = await createTask(session, { title: normalizedTitle });
      setTasks((prev) => [createdTask, ...prev]);
      setNewTitle("");
      setIsComposerOpen(false);
      showToast("Task created successfully.");
    } catch (err) {
      const message = getErrorMessage(err, "Unable to create task.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (taskId: number) => {
    if (!session) {
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const updatedTask = await toggleTask(session, taskId);
      replaceTask(updatedTask);
      showToast(updatedTask.completed ? "Task completed." : "Task moved back to pending.");
    } catch (err) {
      const message = getErrorMessage(err, "Unable to update task.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (taskId: number) => {
    if (!session) {
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      await deleteTask(session, taskId);
      setTasks((prev) => prev.filter((task) => task.id !== taskId));
      if (editingTaskId === taskId) {
        setEditingTaskId(null);
        setEditingTitle("");
      }
      showToast("Task deleted.");
    } catch (err) {
      const message = getErrorMessage(err, "Unable to delete task.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (
    event: FormEvent<HTMLFormElement>,
    taskId: number
  ) => {
    event.preventDefault();
    if (!session) {
      return;
    }

    const normalizedTitle = editingTitle.trim();
    if (!normalizedTitle) {
      setError("Title cannot be empty.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const updated = await updateTask(session, taskId, { title: normalizedTitle });
      replaceTask(updated);
      setEditingTaskId(null);
      setEditingTitle("");
      showToast("Task updated.");
    } catch (err) {
      const message = getErrorMessage(err, "Unable to update task.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (!session) {
      return;
    }

    const pendingTaskIds = filteredTasks
      .filter((task) => !task.completed)
      .map((task) => task.id);

    if (pendingTaskIds.length === 0) {
      showToast("No pending tasks in this list.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const response = await markTasksCompleted(session, pendingTaskIds);
      const idsToUpdate = new Set(pendingTaskIds);
      setTasks((prev) =>
        prev.map((task) =>
          idsToUpdate.has(task.id) ? { ...task, completed: true } : task
        )
      );

      showToast(`Marked ${response.updatedCount} task(s) as completed.`);
    } catch (err) {
      const message = getErrorMessage(err, "Unable to mark all tasks.");
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    if (isSaving) {
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      await logoutUser(refreshToken);
    } catch {
      // local logout still proceeds if API logout fails
    } finally {
      logout();
      router.replace("/login");
      setIsSaving(false);
    }
  };

  if (!isReady) {
    return <main className="dash-loading">Loading dashboard...</main>;
  }

  if (!session) {
    return null;
  }

  return (
    <main className={`cur-shell ${isDarkMode ? "is-dark" : ""}`}>
      <div className="dash-toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div
            className={`dash-toast ${toast.tone === "error" ? "is-error" : ""}`}
            key={toast.id}
          >
            {toast.message}
          </div>
        ))}
      </div>

      <aside className="cur-sidebar">
        <button
          className="cur-brand"
          onClick={() => {
            setStatusFilter("all");
            setPage(1);
            router.push("/dashboard");
          }}
          type="button"
        >
          Curator
        </button>

        <p className="cur-sidebar-title">Workspace</p>
        <p className="cur-sidebar-subtitle">Management</p>

        <nav className="cur-nav">
          <button
            className={statusFilter === "all" ? "is-active" : ""}
            onClick={() => setStatusFilter("all")}
            type="button"
          >
            <span>All Tasks</span>
            <em>{tasks.length}</em>
          </button>
          <button
            className={statusFilter === "pending" ? "is-active" : ""}
            onClick={() => setStatusFilter("pending")}
            type="button"
          >
            <span>Pending</span>
            <em>{pendingCount}</em>
          </button>
          <button
            className={statusFilter === "completed" ? "is-active" : ""}
            onClick={() => setStatusFilter("completed")}
            type="button"
          >
            <span>Completed</span>
            <em>{completedCount}</em>
          </button>
        </nav>

        <button
          className="cur-new-task-btn"
          onClick={() => setIsComposerOpen((prev) => !prev)}
          type="button"
        >
          + New Task
        </button>

        <div className="cur-side-bottom">
          <button
            className={isArchiveView ? "is-active" : ""}
            onClick={() => {
              setStatusFilter("completed");
              setPage(1);
              router.push("/dashboard?view=archive");
            }}
            type="button"
          >
            Archive
          </button>
          <button onClick={() => router.push("/dashboard/settings")} type="button">
            Settings
          </button>
          <button onClick={handleLogout} type="button">
            Logout
          </button>
        </div>
      </aside>

      <section className="cur-main">
        <header className="cur-topbar">
          <label className="cur-search" htmlFor="cur-task-search">
            <span aria-hidden="true">{"\u2315"}</span>
            <input
              id="cur-task-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tasks..."
              type="text"
              value={query}
            />
          </label>

          <div className="cur-top-actions">
            <button aria-label="Notifications" className="cur-icon-btn" type="button">
              <Image
                alt="Notification"
                className="cur-icon-img"
                height={24}
                src="/notification.png"
                width={24}
              />
            </button>
            <button
              aria-label="Settings"
              className="cur-icon-btn"
              onClick={() => router.push("/dashboard/settings")}
              type="button"
            >
              <Image
                alt="Settings"
                className="cur-icon-img"
                height={24}
                src="/settings.png"
                width={24}
              />
            </button>
            <UserMenu
              fullName={userDisplayName}
              onGoArchive={() => router.push("/dashboard?view=archive")}
              onGoDashboard={() => {
                setStatusFilter("all");
                setPage(1);
                router.push("/dashboard");
              }}
              onGoSettings={() => router.push("/dashboard/settings")}
              onLogout={() => {
                void handleLogout();
              }}
              userEmail={userEmail}
            />
          </div>
        </header>

        <section className="cur-content">
          <div className="cur-head">
            <div>
              <h1>
                {isArchiveView
                  ? "Archive"
                  : `${greeting}, ${userFirstName}`}
              </h1>
              <p>
                {isArchiveView
                  ? "Review completed tasks and keep your workspace clean."
                  : "Here is your focused task list for today."}
              </p>
            </div>

            <div className="cur-badges">
              <span>{activeCount} Active</span>
              <span>{tasks.length} Total</span>
            </div>
          </div>

          <form
            className={`cur-composer ${isComposerOpen ? "is-open" : ""}`}
            onSubmit={handleCreate}
          >
            <input
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Add a task you want to finish today..."
              ref={composerInputRef}
              required
              type="text"
              value={newTitle}
            />
            <button disabled={isSaving} type="submit">
              {isSaving ? "Saving..." : "Add Task"}
            </button>
            <button
              onClick={() => {
                setIsComposerOpen(false);
                setNewTitle("");
              }}
              type="button"
            >
              Cancel
            </button>
          </form>

          {error ? <p className="cur-msg cur-msg-error">{error}</p> : null}
          {isLoading ? <p className="cur-msg">Loading tasks...</p> : null}

          <section className="cur-task-list">
            {paginatedTasks.length === 0 ? (
              <div className="cur-empty-wrap">
                <p className="cur-empty">
                  No tasks found for this view. Add one small next step to get moving.
                </p>
                <button
                  className="cur-empty-action"
                  onClick={() => setIsComposerOpen(true)}
                  type="button"
                >
                  Create a task
                </button>
              </div>
            ) : (
              paginatedTasks.map((task) => {
                const priority = getPriority(task);
                const category = getCategory(task.title);
                const progress = 28 + ((task.id * 19) % 58);

                return (
                  <article
                    className={`cur-task-card ${task.completed ? "is-complete" : ""}`}
                    key={task.id}
                  >
                    {!task.completed ? (
                      <span
                        className="cur-task-progress"
                        style={{ width: `${progress}%` }}
                      />
                    ) : null}

                    <div className="cur-task-row">
                      <button
                        className={`cur-task-check ${task.completed ? "is-checked" : ""}`}
                        disabled={isSaving}
                        onClick={() => void handleToggle(task.id)}
                        type="button"
                      >
                        {task.completed ? "\u2713" : ""}
                      </button>

                      <div className="cur-task-content">
                        {editingTaskId === task.id ? (
                          <form
                            className="cur-edit-form"
                            onSubmit={(event) => void handleSaveEdit(event, task.id)}
                          >
                            <input
                              onChange={(event) => setEditingTitle(event.target.value)}
                              required
                              type="text"
                              value={editingTitle}
                            />
                            <div className="cur-edit-actions">
                              <button disabled={isSaving} type="submit">
                                Save
                              </button>
                              <button
                                disabled={isSaving}
                                onClick={() => {
                                  setEditingTaskId(null);
                                  setEditingTitle("");
                                }}
                                type="button"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <h3>{task.title}</h3>
                            <div className="cur-task-meta">
                              <span>
                                {task.completed
                                  ? `Completed ${formatDate(task.createdAt)}`
                                  : formatDate(task.createdAt)}
                              </span>
                              <span>{category}</span>
                              <span
                                className={`cur-pill ${
                                  task.completed ? "archive" : priority
                                }`}
                              >
                                {task.completed
                                  ? "ARCHIVE READY"
                                  : `PRIORITY ${priority.toUpperCase()}`}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      {editingTaskId === task.id ? null : (
                        <div className="cur-task-actions">
                          <button
                            disabled={isSaving}
                            onClick={() => {
                              setEditingTaskId(task.id);
                              setEditingTitle(task.title);
                              setError("");
                            }}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="danger"
                            disabled={isSaving}
                            onClick={() => void handleDelete(task.id)}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <footer className="cur-pagination">
            <p>
              {filteredTasks.length === 0
                ? "Showing 0 of 0 tasks"
                : `Showing ${pageStart}-${pageEnd} of ${filteredTasks.length} tasks`}
            </p>

            <div className="cur-page-controls">
              <button
                disabled={page === 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                type="button"
              >
                {"\u2039"}
              </button>

              {pageNumbers.map((pageNumber) => (
                <button
                  className={page === pageNumber ? "is-active" : ""}
                  key={pageNumber}
                  onClick={() => setPage(pageNumber)}
                  type="button"
                >
                  {pageNumber}
                </button>
              ))}

              <button
                disabled={page === totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                type="button"
              >
                {"\u203A"}
              </button>
            </div>

            <button
              className="cur-mark-read"
              disabled={isSaving || filteredTasks.every((task) => task.completed)}
              onClick={() => void handleMarkAllAsRead()}
              type="button"
            >
              Mark all as read
            </button>
          </footer>
        </section>
      </section>
    </main>
  );
}


