"use client";

import type { FormEvent } from "react";

export type DashboardSort = "latest" | "oldest" | "title";
export type DashboardFilter = "all" | "pending" | "completed";

type NavbarProps = {
  query: string;
  sortBy: DashboardSort;
  statusFilter: DashboardFilter;
  titleInput: string;
  isSaving: boolean;
  onQueryChange: (value: string) => void;
  onSortChange: (value: DashboardSort) => void;
  onStatusFilterChange: (value: DashboardFilter) => void;
  onTitleInputChange: (value: string) => void;
  onCreateTask: (event: FormEvent<HTMLFormElement>) => void;
  onLogout: () => void;
};

const castFilter = (value: string): DashboardFilter => {
  if (value === "pending" || value === "completed") {
    return value;
  }

  return "all";
};

const castSort = (value: string): DashboardSort => {
  if (value === "oldest" || value === "title") {
    return value;
  }

  return "latest";
};

export default function Navbar({
  query,
  sortBy,
  statusFilter,
  titleInput,
  isSaving,
  onQueryChange,
  onSortChange,
  onStatusFilterChange,
  onTitleInputChange,
  onCreateTask,
  onLogout,
}: NavbarProps) {
  return (
    <header className="dash-top-shell">
      <div className="dash-top-row">
        <label className="dash-search-label" htmlFor="dashboard-search">
          Search
        </label>
        <div className="dash-search-input">
          <input
            id="dashboard-search"
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search task title"
            type="text"
            value={query}
          />
        </div>

        <div className="dash-top-actions">
          <button className="dash-logout-btn" onClick={onLogout} type="button">
            Logout
          </button>
        </div>
      </div>

      <div className="dash-top-row dash-top-row-second">
        <form className="dash-create-form" onSubmit={onCreateTask}>
          <input
            onChange={(event) => onTitleInputChange(event.target.value)}
            placeholder="Add a new task..."
            required
            type="text"
            value={titleInput}
          />
          <button disabled={isSaving} type="submit">
            {isSaving ? "Saving..." : "Add"}
          </button>
        </form>

        <div className="dash-selects">
          <label>
            Filter
            <select
              onChange={(event) => onStatusFilterChange(castFilter(event.target.value))}
              value={statusFilter}
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
            </select>
          </label>

          <label>
            Sort
            <select
              onChange={(event) => onSortChange(castSort(event.target.value))}
              value={sortBy}
            >
              <option value="latest">Latest</option>
              <option value="oldest">Oldest</option>
              <option value="title">Title A-Z</option>
            </select>
          </label>
        </div>
      </div>
    </header>
  );
}
