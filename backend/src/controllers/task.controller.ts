import { Request, Response } from "express";
import prisma from "../prisma/client";

interface AuthenticatedRequest extends Request {
  user?: {
    userId: number;
  };
}

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_BULK_IDS = 500;

const getUserId = (req: AuthenticatedRequest): number | null => {
  return req.user?.userId ?? null;
};

const parsePositiveInt = (
  value: unknown,
  fieldName: string
): { value: number } | { error: string } => {
  if (typeof value !== "string" || value.trim().length === 0) {
    return { error: `${fieldName} must be a positive integer` };
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return { error: `${fieldName} must be a positive integer` };
  }

  return { value: parsed };
};

const parseTaskId = (
  rawId: unknown
): { taskId: number } | { error: string } => {
  const parsed = parsePositiveInt(rawId, "Task id");
  if ("error" in parsed) {
    return { error: "Invalid task id" };
  }

  return { taskId: parsed.value };
};

const parseCompletedFilter = (
  status: unknown
): { completed?: boolean } | { error: string } => {
  if (status === undefined) {
    return {};
  }

  if (typeof status !== "string") {
    return { error: "Status must be one of: true, false, completed, pending" };
  }

  const normalized = status.trim().toLowerCase();
  if (normalized === "true" || normalized === "completed") {
    return { completed: true };
  }

  if (normalized === "false" || normalized === "pending") {
    return { completed: false };
  }

  return { error: "Status must be one of: true, false, completed, pending" };
};

const parseIncludeMeta = (value: unknown): boolean => {
  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1";
};

const parseTaskIds = (
  value: unknown
): { taskIds: number[] } | { error: string } => {
  if (!Array.isArray(value)) {
    return { error: "ids must be an array of positive integers" };
  }

  const parsedIds: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isInteger(item) || item <= 0) {
      return { error: "ids must contain only positive integers" };
    }
    parsedIds.push(item);
  }

  const uniqueIds = [...new Set(parsedIds)];
  if (uniqueIds.length === 0) {
    return { error: "ids must contain at least one task id" };
  }

  if (uniqueIds.length > MAX_BULK_IDS) {
    return { error: `ids cannot exceed ${MAX_BULK_IDS} items per request` };
  }

  return { taskIds: uniqueIds };
};

// CREATE TASK
export const createTask = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const body = req.body as { title?: unknown } | undefined;
    if (!body || typeof body !== "object") {
      return res.status(400).json({
        message: "Request body must be a valid JSON object",
      });
    }

    const { title } = body;
    if (typeof title !== "string" || title.trim().length === 0) {
      return res
        .status(400)
        .json({ message: "Title must be a non-empty string" });
    }

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        userId,
      },
    });

    res.status(201).json(task);
  } catch (err) {
    console.error("createTask error:", err);
    res.status(500).json({ message: "Error creating task" });
  }
};

// GET ALL TASKS (Pagination + Filter + Search)
export const getTasks = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const rawPage = req.query.page;
    const rawLimit = req.query.limit;

    let page = DEFAULT_PAGE;
    let limit = DEFAULT_LIMIT;

    if (rawPage !== undefined) {
      const parsedPage = parsePositiveInt(rawPage, "page");
      if ("error" in parsedPage) {
        return res.status(400).json({ message: parsedPage.error });
      }
      page = parsedPage.value;
    }

    if (rawLimit !== undefined) {
      const parsedLimit = parsePositiveInt(rawLimit, "limit");
      if ("error" in parsedLimit) {
        return res.status(400).json({ message: parsedLimit.error });
      }
      limit = parsedLimit.value;
    }

    if (limit > MAX_LIMIT) {
      return res.status(400).json({
        message: `limit cannot exceed ${MAX_LIMIT}`,
      });
    }

    const completedFilter = parseCompletedFilter(req.query.status);
    if ("error" in completedFilter) {
      return res.status(400).json({ message: completedFilter.error });
    }

    const rawSearch = req.query.search;
    if (rawSearch !== undefined && typeof rawSearch !== "string") {
      return res
        .status(400)
        .json({ message: "search must be a string" });
    }

    const search = typeof rawSearch === "string" ? rawSearch.trim() : "";

    const where = {
      userId,
      completed: completedFilter.completed,
      title: search
        ? { contains: search, mode: "insensitive" as const }
        : undefined,
    };

    const shouldIncludeTotal = parseIncludeMeta(req.query.includeTotal);

    const tasksQuery = prisma.task.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    res.setHeader("X-Page", String(page));
    res.setHeader("X-Limit", String(limit));

    if (shouldIncludeTotal) {
      const [tasks, totalTasks] = await Promise.all([
        tasksQuery,
        prisma.task.count({ where }),
      ]);
      res.setHeader("X-Total-Count", String(totalTasks));
      return res.json(tasks);
    }

    const tasks = await tasksQuery;
    return res.json(tasks);
  } catch (err) {
    console.error("getTasks error:", err);
    res.status(500).json({ message: "Error fetching tasks" });
  }
};

// GET TASK SUMMARY COUNTS
export const getTaskSummary = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const grouped = await prisma.task.groupBy({
      by: ["completed"],
      where: { userId },
      _count: { _all: true },
    });

    let completed = 0;
    let pending = 0;

    for (const row of grouped) {
      if (row.completed) {
        completed = row._count._all;
      } else {
        pending = row._count._all;
      }
    }

    return res.json({
      all: completed + pending,
      pending,
      completed,
    });
  } catch (err) {
    console.error("getTaskSummary error:", err);
    return res.status(500).json({ message: "Error fetching task summary" });
  }
};

// GET SINGLE TASK
export const getTaskById = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const parsedTaskId = parseTaskId(req.params.id);
    if ("error" in parsedTaskId) {
      return res.status(400).json({ message: parsedTaskId.error });
    }

    const task = await prisma.task.findFirst({
      where: {
        id: parsedTaskId.taskId,
        userId,
      },
    });

    if (!task)
      return res.status(404).json({ message: "Task not found" });

    res.json(task);
  } catch (err) {
    console.error("getTaskById error:", err);
    res.status(500).json({ message: "Error fetching task" });
  }
};

// UPDATE TASK
export const updateTask = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const parsedTaskId = parseTaskId(req.params.id);
    if ("error" in parsedTaskId) {
      return res.status(400).json({ message: parsedTaskId.error });
    }

    const body = req.body as
      | { title?: unknown; completed?: unknown }
      | undefined;
    if (!body || typeof body !== "object") {
      return res.status(400).json({
        message: "Request body must be a valid JSON object",
      });
    }

    const { title, completed } = body;

    const data: { title?: string; completed?: boolean } = {};

    if (title !== undefined) {
      if (typeof title !== "string" || title.trim().length === 0) {
        return res
          .status(400)
          .json({ message: "Title must be a non-empty string" });
      }
      data.title = title.trim();
    }

    if (completed !== undefined) {
      if (typeof completed === "boolean") {
        data.completed = completed;
      } else if (
        typeof completed === "string" &&
        (completed === "true" || completed === "false")
      ) {
        data.completed = completed === "true";
      } else {
        return res.status(400).json({
          message: "Completed must be a boolean",
        });
      }
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        message: "Provide at least one field to update",
      });
    }

    const existingTask = await prisma.task.findFirst({
      where: {
        id: parsedTaskId.taskId,
        userId,
      },
    });

    if (!existingTask)
      return res.status(404).json({ message: "Task not found" });

    const updatedTask = await prisma.task.update({
      where: {
        id: existingTask.id,
      },
      data,
    });

    res.json(updatedTask);
  } catch (err) {
    console.error("updateTask error:", err);
    res.status(500).json({ message: "Error updating task" });
  }
};

// DELETE TASK
export const deleteTask = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const parsedTaskId = parseTaskId(req.params.id);
    if ("error" in parsedTaskId) {
      return res.status(400).json({ message: parsedTaskId.error });
    }

    const task = await prisma.task.deleteMany({
      where: {
        id: parsedTaskId.taskId,
        userId,
      },
    });

    if (task.count === 0)
      return res.status(404).json({ message: "Task not found" });

    res.json({ message: "Task deleted" });
  } catch (err) {
    console.error("deleteTask error:", err);
    res.status(500).json({ message: "Error deleting task" });
  }
};

// TOGGLE TASK STATUS
export const toggleTask = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const parsedTaskId = parseTaskId(req.params.id);
    if ("error" in parsedTaskId) {
      return res.status(400).json({ message: parsedTaskId.error });
    }

    const task = await prisma.task.findFirst({
      where: {
        id: parsedTaskId.taskId,
        userId,
      },
    });

    if (!task)
      return res.status(404).json({ message: "Task not found" });

    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { completed: !task.completed },
    });

    res.json(updated);
  } catch (err) {
    console.error("toggleTask error:", err);
    res.status(500).json({ message: "Error toggling task" });
  }
};

// BULK MARK TASKS COMPLETED
export const markTasksCompleted = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const body = req.body as { ids?: unknown } | undefined;
    if (!body || typeof body !== "object") {
      return res.status(400).json({
        message: "Request body must be a valid JSON object",
      });
    }

    const parsedIds = parseTaskIds(body.ids);
    if ("error" in parsedIds) {
      return res.status(400).json({ message: parsedIds.error });
    }

    const result = await prisma.task.updateMany({
      where: {
        userId,
        id: { in: parsedIds.taskIds },
        completed: false,
      },
      data: {
        completed: true,
      },
    });

    return res.json({ updatedCount: result.count });
  } catch (err) {
    console.error("markTasksCompleted error:", err);
    return res.status(500).json({ message: "Error updating tasks" });
  }
};
