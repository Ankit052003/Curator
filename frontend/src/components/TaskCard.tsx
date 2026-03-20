import type { Task } from "@/lib/api";

export type DashboardLane = "todo" | "inProgress" | "review" | "completed";

type TaskCardProps = {
  task: Task;
  lane: DashboardLane;
  disabled?: boolean;
  onToggle: (taskId: number) => void | Promise<void>;
  onDelete: (taskId: number) => void | Promise<void>;
};

const priorityLabels = ["Low", "Medium", "High"] as const;

const formatDate = (dateValue: string): string => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const laneLabel = (lane: DashboardLane): string => {
  if (lane === "todo") return "Todo";
  if (lane === "inProgress") return "In Progress";
  if (lane === "review") return "Review";
  return "Completed";
};

export default function TaskCard({
  task,
  lane,
  disabled = false,
  onToggle,
  onDelete,
}: TaskCardProps) {
  const priority = priorityLabels[task.id % priorityLabels.length];
  const createdDate = formatDate(task.createdAt);

  return (
    <article className="dash-card">
      <div className="dash-card-body">
        <div className="dash-card-top">
          <p className="dash-card-date">{createdDate}</p>
          <span className="dash-card-lane">{laneLabel(lane)}</span>
        </div>
        <h4>{task.title}</h4>

        <div className="dash-card-meta">
          <span>Priority {priority}</span>
          <span>{task.completed ? "Done" : "Pending"}</span>
        </div>

        <div className="dash-card-actions">
          <button disabled={disabled} onClick={() => onToggle(task.id)} type="button">
            {task.completed ? "Move to Todo" : "Mark Completed"}
          </button>
          <button
            className="danger"
            disabled={disabled}
            onClick={() => onDelete(task.id)}
            type="button"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
