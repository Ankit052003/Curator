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
  persistDashboardPreferences,
  readDashboardPreferences,
} from "@/lib/dashboardPreferences";

const PAGE_SIZE = 6;

type DashboardFilter = TaskFilterStatus;
type PriorityLevel = "high" | "medium" | "low";
type DashboardView = "list" | "calendar";
type DashboardSort = "latest" | "oldest" | "title";
type PriorityFilter = "all" | PriorityLevel;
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

const CALENDAR_MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const formatDate = (dateValue: string) =>
  DISPLAY_DATE_FORMATTER.format(new Date(dateValue));

const dateToKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;

const getCategory = (title: string) => {
  const normalized = title.toLowerCase();

  if (/(design|brand|ui|ux)/.test(normalized)) return "Design System";
  if (/(strategy|plan|sprint|roadmap)/.test(normalized)) return "Planning";
  if (/(report|finance|budget|analysis)/.test(normalized)) return "Reporting";
  if (/(review|qa|test|audit)/.test(normalized)) return "Review";
  if (/(release|deploy|build|dev)/.test(normalized)) return "Engineering";

  return "General";
};

const getCategoryIcon = (category: string) => {
  if (category === "Design System") return "DS";
  if (category === "Planning") return "PL";
  if (category === "Reporting") return "RP";
  if (category === "Review") return "RV";
  if (category === "Engineering") return "EN";
  return "GN";
};

const getPriority = (task: Task): PriorityLevel => {
  const score = (task.title.length + task.id) % 3;
  if (score === 0) return "high";
  if (score === 1) return "medium";
  return "low";
};

const getPriorityMeta = (priority: PriorityLevel) => {
  if (priority === "high") {
    return { label: "High", progress: 82 };
  }
  if (priority === "medium") {
    return { label: "Medium", progress: 62 };
  }
  return { label: "Low", progress: 42 };
};

const buildCalendarCells = (monthDate: Date) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const totalDays = lastDay.getDate();
  const cells: Array<Date | null> = [];

  for (let index = 0; index < leadingBlanks; index += 1) {
    cells.push(null);
  }

  for (let day = 1; day <= totalDays; day += 1) {
    cells.push(new Date(year, month, day));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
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
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [sortBy, setSortBy] = useState<DashboardSort>("latest");
  const [dashboardView, setDashboardView] = useState<DashboardView>("list");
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
  const [newTaskIds, setNewTaskIds] = useState<number[]>([]);
  const [deletingTaskId, setDeletingTaskId] = useState<number | null>(null);
  const [savingEditTaskId, setSavingEditTaskId] = useState<number | null>(null);
  const [deleteCandidateId, setDeleteCandidateId] = useState<number | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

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
  }, [query, statusFilter, priorityFilter, sortBy]);

  useEffect(() => {
    if (searchParams.get("view") === "archive") {
      setStatusFilter("completed");
      setDashboardView("list");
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

  useEffect(() => {
    if (deleteCandidateId === null) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        setDeleteCandidateId(null);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [deleteCandidateId, isSaving]);

  const isArchiveView = searchParams.get("view") === "archive";

  const filteredTasks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const nextTasks = tasks.filter((task) => {
      if (statusFilter === "pending" && task.completed) {
        return false;
      }
      if (statusFilter === "completed" && !task.completed) {
        return false;
      }

      const taskPriority = getPriority(task);
      if (priorityFilter !== "all" && taskPriority !== priorityFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const category = getCategory(task.title).toLowerCase();
      const createdLabel = formatDate(task.createdAt).toLowerCase();

      return (
        task.title.toLowerCase().includes(normalizedQuery) ||
        category.includes(normalizedQuery) ||
        taskPriority.includes(normalizedQuery) ||
        createdLabel.includes(normalizedQuery)
      );
    });

    return nextTasks.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }

      if (sortBy === "title") {
        return a.title.localeCompare(b.title);
      }

      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [tasks, query, statusFilter, priorityFilter, sortBy]);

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

  const pendingCount = useMemo(
    () => tasks.filter((task) => !task.completed).length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((task) => task.completed).length,
    [tasks]
  );
  const highPriorityCount = useMemo(
    () =>
      tasks.filter((task) => !task.completed && getPriority(task) === "high")
        .length,
    [tasks]
  );

  const statCards = useMemo(
    () => [
      {
        id: "pending",
        label: "Pending",
        value: pendingCount,
        tone: "violet",
        icon: "\u25D4",
      },
      {
        id: "completed",
        label: "Completed",
        value: completedCount,
        tone: "emerald",
        icon: "\u2713",
      },
      {
        id: "priority",
        label: "High Priority",
        value: highPriorityCount,
        tone: "amber",
        icon: "!",
      },
      {
        id: "total",
        label: "Total Tasks",
        value: tasks.length,
        tone: "indigo",
        icon: "\u25CE",
      },
    ],
    [pendingCount, completedCount, highPriorityCount, tasks.length]
  );

  const calendarCells = useMemo(
    () => buildCalendarCells(calendarMonth),
    [calendarMonth]
  );

  const calendarTaskMap = useMemo(() => {
    const map = new Map<string, Task[]>();

    filteredTasks.forEach((task) => {
      const key = dateToKey(new Date(task.createdAt));
      const existing = map.get(key);
      if (existing) {
        existing.push(task);
      } else {
        map.set(key, [task]);
      }
    });

    return map;
  }, [filteredTasks]);

  const pageStart =
    filteredTasks.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(page * PAGE_SIZE, filteredTasks.length);
  const monthLabel = CALENDAR_MONTH_FORMATTER.format(calendarMonth);
  const todayKey = dateToKey(new Date());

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
      setNewTaskIds((prev) => [createdTask.id, ...prev]);
      setNewTitle("");
      setIsComposerOpen(false);
      showToast("Task created successfully.");

      window.setTimeout(() => {
        setNewTaskIds((prev) => prev.filter((id) => id !== createdTask.id));
      }, 700);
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

    setDeletingTaskId(taskId);
    setIsSaving(true);
    setError("");

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
      await deleteTask(session, taskId);
      setTasks((prev) => prev.filter((task) => task.id !== taskId));
      setNewTaskIds((prev) => prev.filter((id) => id !== taskId));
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
      setDeletingTaskId((current) => (current === taskId ? null : current));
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
    setSavingEditTaskId(taskId);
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
      setSavingEditTaskId((current) => (current === taskId ? null : current));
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

  const handleThemeToggle = () => {
    const current = readDashboardPreferences();
    const next = { ...current, darkMode: !isDarkMode };
    persistDashboardPreferences(next);
    setIsDarkMode(next.darkMode);
    showToast(next.darkMode ? "Dark mode enabled." : "Light mode enabled.");
  };

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setSortBy("latest");
    setPage(1);
  };

  const clearDisabled =
    query.trim().length === 0 &&
    statusFilter === "all" &&
    priorityFilter === "all" &&
    sortBy === "latest";

  const deleteCandidate = useMemo(
    () =>
      deleteCandidateId === null
        ? null
        : tasks.find((task) => task.id === deleteCandidateId) ?? null,
    [deleteCandidateId, tasks]
  );

  const closeDeleteModal = () => {
    if (!isSaving) {
      setDeleteCandidateId(null);
    }
  };

  const confirmDeleteModal = () => {
    if (deleteCandidateId === null) {
      return;
    }

    const taskId = deleteCandidateId;
    setDeleteCandidateId(null);
    void handleDelete(taskId);
  };

  const renderTaskCard = (task: Task) => {
    const priority = getPriority(task);
    const priorityMeta = getPriorityMeta(priority);
    const category = getCategory(task.title);
    const categoryIcon = getCategoryIcon(category);
    const progress = task.completed ? 100 : priorityMeta.progress;
    const isEditingTask = editingTaskId === task.id;
    const isSavingThisEdit = savingEditTaskId === task.id;
    const isDeletingTask = deletingTaskId === task.id;
    const isNewTask = newTaskIds.includes(task.id);

    return (
      <article
        className={`cur-task-card ${task.completed ? "is-complete" : ""} ${
          isEditingTask ? "is-editing" : ""
        } ${isSavingThisEdit ? "is-updating" : ""} ${
          isDeletingTask ? "is-deleting" : ""
        } ${isNewTask ? "is-new" : ""}`}
        key={task.id}
      >
        <span className="cur-task-progress" style={{ width: `${progress}%` }} />

        <div className="cur-task-row">
          <button
            aria-label={
              task.completed ? "Mark task as pending" : "Mark task as completed"
            }
            className={`cur-task-check ${task.completed ? "is-checked" : ""}`}
            disabled={isSaving}
            onClick={() => void handleToggle(task.id)}
            type="button"
          >
            {task.completed ? "\u2713" : ""}
          </button>

          <div className="cur-task-content">
            {isEditingTask ? (
              <form
                className={`cur-edit-form ${isSavingThisEdit ? "is-saving" : ""}`}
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
                <div className="cur-task-title-row">
                  <span aria-hidden="true" className="cur-task-category-icon">
                    {categoryIcon}
                  </span>
                  <h3>{task.title}</h3>
                </div>
                <div className="cur-task-meta">
                  <span>
                    {task.completed
                      ? `Completed ${formatDate(task.createdAt)}`
                      : formatDate(task.createdAt)}
                  </span>
                  <span className="cur-task-tag">{category}</span>
                  <span className={`cur-pill ${task.completed ? "archive" : priority}`}>
                    <span
                      aria-hidden="true"
                      className={`cur-priority-dot ${priority}`}
                    />
                    {task.completed
                      ? "ARCHIVE READY"
                      : `${priorityMeta.label.toUpperCase()} PRIORITY`}
                  </span>
                </div>
              </>
            )}
          </div>

          {isEditingTask ? null : (
            <div className="cur-task-actions">
              <button
                aria-label={`Edit task ${task.title}`}
                className="cur-icon-action"
                disabled={isSaving}
                onClick={() => {
                  setEditingTaskId(task.id);
                  setEditingTitle(task.title);
                  setError("");
                }}
                title="Edit task"
                type="button"
              >
                <span aria-hidden="true">{"\u270E"}</span>
              </button>
              <button
                aria-label={`Delete task ${task.title}`}
                className="cur-icon-action danger"
                disabled={isSaving}
                onClick={() => setDeleteCandidateId(task.id)}
                title="Delete task"
                type="button"
              >
                <span aria-hidden="true">{"\u2715"}</span>
              </button>
            </div>
          )}
        </div>
      </article>
    );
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
            <span className="cur-nav-main">
              <span aria-hidden="true" className="cur-nav-icon">
                {"\u25EB"}
              </span>
              <span>All Tasks</span>
            </span>
            <em>{tasks.length}</em>
          </button>
          <button
            className={statusFilter === "pending" ? "is-active" : ""}
            onClick={() => setStatusFilter("pending")}
            type="button"
          >
            <span className="cur-nav-main">
              <span aria-hidden="true" className="cur-nav-icon">
                {"\u25D4"}
              </span>
              <span>Pending</span>
            </span>
            <em>{pendingCount}</em>
          </button>
          <button
            className={statusFilter === "completed" ? "is-active" : ""}
            onClick={() => setStatusFilter("completed")}
            type="button"
          >
            <span className="cur-nav-main">
              <span aria-hidden="true" className="cur-nav-icon">
                {"\u2713"}
              </span>
              <span>Completed</span>
            </span>
            <em>{completedCount}</em>
          </button>
        </nav>

        <button
          className="cur-new-task-btn"
          onClick={() => setIsComposerOpen((prev) => !prev)}
          type="button"
        >
          <span aria-hidden="true">+</span>
          <span>New Task</span>
        </button>

        <div className="cur-side-bottom">
          <button
            className={isArchiveView ? "is-active" : ""}
            onClick={() => {
              setStatusFilter("completed");
              setDashboardView("list");
              setPage(1);
              router.push("/dashboard?view=archive");
            }}
            type="button"
          >
            <span aria-hidden="true">{"\u25A4"}</span>
            <span>Archive</span>
          </button>
          <button onClick={() => router.push("/dashboard/settings")} type="button">
            <span aria-hidden="true">{"\u2699"}</span>
            <span>Settings</span>
          </button>
          <button onClick={handleLogout} type="button">
            <span aria-hidden="true">{"\u21A9"}</span>
            <span>Logout</span>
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
              placeholder="Smart search by task, date, category, or priority..."
              type="text"
              value={query}
            />
          </label>

          <div className="cur-top-actions">
            <button
              aria-label="Notifications"
              className="cur-icon-btn"
              onClick={() => showToast("You are all caught up.")}
              type="button"
            >
              <Image
                alt="Notification"
                className="cur-icon-img"
                height={24}
                src="/notification.png"
                width={24}
              />
            </button>
            <button
              aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="cur-icon-btn"
              onClick={handleThemeToggle}
              type="button"
            >
              <span aria-hidden="true" className="cur-theme-icon">
                {isDarkMode ? "\u2600" : "\u263E"}
              </span>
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
                setDashboardView("list");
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
                  : "A minimalist workspace with richer interactions for faster focus."}
              </p>
            </div>
          </div>

          <section className="cur-stats-grid">
            {statCards.map((stat) => (
              <article className={`cur-stat-card tone-${stat.tone}`} key={stat.id}>
                <p>
                  <span aria-hidden="true">{stat.icon}</span>
                  {stat.label}
                </p>
                <strong>{stat.value}</strong>
              </article>
            ))}
          </section>

          <section className="cur-view-controls">
            <div className="cur-view-tabs">
              <button
                className={dashboardView === "list" ? "is-active" : ""}
                onClick={() => setDashboardView("list")}
                type="button"
              >
                <span aria-hidden="true">{"\u2630"}</span>
                <span>List</span>
              </button>
              <button
                className={dashboardView === "calendar" ? "is-active" : ""}
                onClick={() => setDashboardView("calendar")}
                type="button"
              >
                <span aria-hidden="true">{"\u25F7"}</span>
                <span>Calendar</span>
              </button>
            </div>

            <div className="cur-smart-filters">
              <label>
                Priority
                <select
                  onChange={(event) =>
                    setPriorityFilter(event.target.value as PriorityFilter)
                  }
                  value={priorityFilter}
                >
                  <option value="all">All</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>

              <label>
                Sort
                <select
                  onChange={(event) => setSortBy(event.target.value as DashboardSort)}
                  value={sortBy}
                >
                  <option value="latest">Latest</option>
                  <option value="oldest">Oldest</option>
                  <option value="title">Title A-Z</option>
                </select>
              </label>

              <button
                className="cur-filter-reset"
                disabled={clearDisabled}
                onClick={clearFilters}
                type="button"
              >
                Reset
              </button>
            </div>
          </section>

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
          {isLoading ? (
            <section className="cur-task-skeletons" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="cur-task-skeleton" key={index} />
              ))}
            </section>
          ) : null}

          {!isLoading && dashboardView === "list" ? (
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
                paginatedTasks.map((task) => renderTaskCard(task))
              )}
            </section>
          ) : null}

          {!isLoading && dashboardView === "calendar" ? (
            <section className="cur-calendar-view">
              <header className="cur-calendar-head">
                <button
                  onClick={() =>
                    setCalendarMonth(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                    )
                  }
                  type="button"
                >
                  {"\u2039"}
                </button>
                <h3>{monthLabel}</h3>
                <button
                  onClick={() =>
                    setCalendarMonth(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                    )
                  }
                  type="button"
                >
                  {"\u203A"}
                </button>
              </header>

              <div className="cur-calendar-weekdays">
                {WEEKDAY_LABELS.map((weekday) => (
                  <span key={weekday}>{weekday}</span>
                ))}
              </div>

              <div className="cur-calendar-grid">
                {calendarCells.map((cell, index) => {
                  if (!cell) {
                    return <div className="cur-calendar-cell is-empty" key={`empty-${index}`} />;
                  }

                  const key = dateToKey(cell);
                  const dayTasks = calendarTaskMap.get(key) ?? [];
                  const isToday = key === todayKey;

                  return (
                    <article
                      className={`cur-calendar-cell ${isToday ? "is-today" : ""}`}
                      key={key}
                    >
                      <p>{cell.getDate()}</p>
                      <div className="cur-calendar-list">
                        {dayTasks.slice(0, 3).map((task) => {
                          const priority = getPriority(task);

                          return (
                            <button
                              className="cur-calendar-item"
                              key={task.id}
                              onClick={() => void handleToggle(task.id)}
                              type="button"
                            >
                              <span
                                aria-hidden="true"
                                className={`cur-priority-dot ${priority}`}
                              />
                              <span>{task.title}</span>
                            </button>
                          );
                        })}

                        {dayTasks.length > 3 ? (
                          <span className="cur-calendar-more">
                            +{dayTasks.length - 3} more
                          </span>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          {dashboardView === "list" ? (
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
          ) : (
            <div className="cur-view-footer">
              <button
                className="cur-mark-read"
                disabled={isSaving || filteredTasks.every((task) => task.completed)}
                onClick={() => void handleMarkAllAsRead()}
                type="button"
              >
                Mark all as read
              </button>
            </div>
          )}
        </section>
      </section>

      {deleteCandidate ? (
        <div
          className="cur-modal-backdrop"
          onClick={closeDeleteModal}
          role="presentation"
        >
          <div
            aria-labelledby="cur-delete-title"
            aria-modal="true"
            className="cur-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <h2 id="cur-delete-title">Delete task?</h2>
            <p>
              This action will permanently remove{" "}
              <strong>{deleteCandidate.title}</strong>.
            </p>
            <div className="cur-modal-actions">
              <button disabled={isSaving} onClick={closeDeleteModal} type="button">
                Cancel
              </button>
              <button
                className="danger"
                disabled={isSaving}
                onClick={confirmDeleteModal}
                type="button"
              >
                {isSaving ? "Deleting..." : "Delete task"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}



