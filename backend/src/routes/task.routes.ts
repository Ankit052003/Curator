import { Router } from "express";
import {
  createTask,
  getTaskSummary,
  getTasks,
  getTaskById,
  markTasksCompleted,
  updateTask,
  deleteTask,
  toggleTask,
} from "../controllers/task.controller";
import { verifyToken } from "../middleware/auth.middleware";

const router = Router();

router.use(verifyToken); // protect all routes

router.post("/", createTask);
router.get("/", getTasks);
router.get("/summary", getTaskSummary);
router.patch("/mark-completed", markTasksCompleted);
router.get("/:id", getTaskById);
router.patch("/:id", updateTask);
router.delete("/:id", deleteTask);
router.patch("/:id/toggle", toggleTask);

export default router;
