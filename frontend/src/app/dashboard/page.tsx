import { Suspense } from "react";
import DashboardClientPage from "./DashboardClientPage";

const DashboardPageFallback = () => (
  <main className="dash-loading">Loading dashboard...</main>
);

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardPageFallback />}>
      <DashboardClientPage />
    </Suspense>
  );
}
