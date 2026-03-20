"use client";

import { FormEvent, useEffect, useState } from "react";
import { loginUser } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import Image from "next/image";
import AuthShell from "@/components/AuthShell";

const GOOGLE_SIGNIN_URL =
  process.env.NEXT_PUBLIC_GOOGLE_SIGNIN_URL ??
  "https://accounts.google.com/signin/v2/identifier";

export default function LoginPage() {
  const router = useRouter();
  const { login, token, isReady } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isReady) {
      return;
    }

    if (token) {
      router.replace("/dashboard");
    }
  }, [isReady, router, token]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      const response = await loginUser({ email: normalizedEmail, password });
      login(response.accessToken, response.refreshToken, normalizedEmail);
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to login");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleContinue = () => {
    window.location.href = GOOGLE_SIGNIN_URL;
  };

  if (!isReady) {
    return <main className="dash-loading">Loading...</main>;
  }

  return (
    <AuthShell
      activeTab="login"
      description="Welcome back. Pick up where you left off and keep your day on track."
      title="Welcome Back"
    >
      <form className="auth-form" onSubmit={handleLogin}>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>
          <input
            autoComplete="email"
            id="email"
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            required
            type="email"
            value={email}
          />
        </div>

        <div className="auth-field">
          <div className="auth-meta-row">
            <label htmlFor="password">Password</label>
            <button
              className="auth-link-button"
              onClick={() => router.push("/forgot-password")}
              type="button"
            >
              Forgot Password?
            </button>
          </div>
          <input
            autoComplete="current-password"
            id="password"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
            type="password"
            value={password}
          />
        </div>

        {error ? <p className="auth-error">{error}</p> : null}

        <button className="auth-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Signing you in..." : "Sign In"}
        </button>

        <div className="auth-divider">
          <span>or continue with</span>
        </div>

        <div className="auth-socials">
          <button
            className="auth-google-btn"
            onClick={handleGoogleContinue}
            aria-label="Continue with Google"
            type="button"
          >
            <Image
              alt="Google"
              className="auth-google-image"
              height={29}
              src="/image.png"
              width={86}
            />
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
