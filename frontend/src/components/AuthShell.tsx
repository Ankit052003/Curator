"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type AuthTab = "login" | "register";

type AuthShellProps = {
  title: string;
  description: string;
  activeTab: AuthTab;
  termsText?: string;
  children: ReactNode;
};

const PROJECT_FEATURES = [
  "Quick sign up, login, and password reset so users can get back to work fast.",
  "Secure session handling with access + refresh token flow.",
  "Daily task board with add, edit, complete, and delete actions.",
  "Search and status filters to find the right task instantly.",
  "Dark mode support for focused work sessions.",
  "Responsive experience tuned for mobile, tablet, and desktop.",
];

const PROJECT_METHODOLOGY = [
  "Frontend built with Next.js App Router + TypeScript for reliable production deployment.",
  "Authentication state handled in a shared React Context for predictable UX.",
  "API calls are centralized in one client layer with retry + refresh-token fallback.",
  "Task APIs are implemented in Express with Prisma and protected by JWT middleware.",
  "Database layer is PostgreSQL with Prisma models and query indexing for faster lookups.",
  "UI follows reusable components, consistent spacing, and responsive breakpoint strategy.",
];

export default function AuthShell({
  title,
  description,
  activeTab,
  termsText = "By signing in, you agree to our Terms of Service and Privacy Policy.",
  children,
}: AuthShellProps) {
  return (
    <main className="auth-layout">
      <header className="auth-topbar">
        <Link className="auth-brand" href="/">
          Curator
        </Link>

        <nav className="auth-topnav">
          <a href="#features">Features</a>
          <a href="#methodology">Methodology</a>
        </nav>
      </header>

      <section className="auth-content auth-fade-in">
        <div className="auth-hero">
          <h1>{title}</h1>
          <p>{description}</p>
        </div>

        <section className="auth-panel">
          <div className="auth-tabs">
            <Link
              className={`auth-tab ${activeTab === "login" ? "is-active" : ""}`}
              href="/login"
            >
              Login
            </Link>
            <Link
              className={`auth-tab ${activeTab === "register" ? "is-active" : ""}`}
              href="/register"
            >
              Sign Up
            </Link>
          </div>

          {children}
        </section>

        <p className="auth-terms">{termsText}</p>
      </section>

      <section className="auth-info-wrap">
        <section className="auth-info-block" id="features">
          <h2>Features</h2>
          <ul>
            {PROJECT_FEATURES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="auth-info-block" id="methodology">
          <h2>Methodology</h2>
          <ul>
            {PROJECT_METHODOLOGY.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </section>

      <footer className="auth-footer">
        (c) 2026 Curator Management Systems. All rights reserved.
      </footer>
    </main>
  );
}
