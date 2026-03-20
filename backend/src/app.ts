import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import taskRoutes from "./routes/task.routes";

const app = express();
app.use(cors());
app.use(express.json());
app.use("/auth", authRoutes);
app.use("/tasks", taskRoutes);

app.get("/", (_req, res) => {
  res.json({ message: "Task Management API is running" });
});

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

export default app;
