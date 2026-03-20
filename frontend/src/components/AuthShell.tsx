"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

type AuthTab = "login" | "register";

type AuthShellProps = {
  title: string;
  description: string;
  activeTab: AuthTab;
  termsText?: string;
  showSwitchLink?: boolean;
  children: ReactNode;
};

const LOGIN_VISUAL_IMAGES = [
  "/login-left.jpg",
  "/login-left1.jpg",
  "/login-left2.jpg",
];

export default function AuthShell({
  title,
  description,
  activeTab,
  termsText = "By signing in, you agree to our Terms of Service and Privacy Policy.",
  showSwitchLink = true,
  children,
}: AuthShellProps) {
  const [activeVisualIndex, setActiveVisualIndex] = useState(0);

  useEffect(() => {
    if (activeTab !== "login") {
      return;
    }

    const rotateInterval = window.setInterval(() => {
      setActiveVisualIndex((currentIndex) =>
        currentIndex === LOGIN_VISUAL_IMAGES.length - 1 ? 0 : currentIndex + 1
      );
    }, 2000);

    return () => window.clearInterval(rotateInterval);
  }, [activeTab]);

  const authSwitchAction =
    activeTab === "login"
      ? {
          href: "/register",
          label: "Create one",
          text: "Don't have an account?",
        }
      : {
          href: "/login",
          label: "Log in",
          text: "Already have an account?",
        };

  const visualIndicatorIndex = activeTab === "login" ? activeVisualIndex : 0;

  return (
    <main className="auth-layout auth-fade-in">
      <section className={`auth-frame ${activeTab === "login" ? "is-login" : ""}`}>
        <aside className="auth-visual">
          <div className="auth-visual-head">
            <Link className="auth-visual-brand" href="/">
              Curator
            </Link>
            <Link className="auth-visual-back" href="/">
              Back to website -&gt;
            </Link>
          </div>

          <div className="auth-visual-media">
            {LOGIN_VISUAL_IMAGES.map((image, index) => (
              <Image
                alt={`Login side visual ${index + 1}`}
                className={`auth-visual-image ${
                  visualIndicatorIndex === index ? "is-active" : ""
                }`}
                fill
                key={image}
                loading={index === 0 ? "eager" : "lazy"}
                priority={index === 0}
                sizes="(max-width: 980px) 100vw, 45vw"
                src={image}
              />
            ))}
            <div className="auth-visual-overlay" />

            <div aria-hidden="true" className="auth-visual-dots">
              {LOGIN_VISUAL_IMAGES.map((image, index) => (
                <span
                  className={visualIndicatorIndex === index ? "is-active" : ""}
                  key={image}
                />
              ))}
            </div>
          </div>
        </aside>

        <section className="auth-content">
          <div className="auth-hero">
            <h1>{title}</h1>
            <p>{description}</p>
            {showSwitchLink ? (
              <p className="auth-inline-switch">
                {authSwitchAction.text}{" "}
                <Link href={authSwitchAction.href}>{authSwitchAction.label}</Link>
              </p>
            ) : null}
          </div>

          <section className="auth-panel">{children}</section>

          {termsText ? <p className="auth-terms">{termsText}</p> : null}
        </section>
      </section>
    </main>
  );
}
