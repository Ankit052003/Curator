"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { registerUser } from "@/lib/api";
import AuthShell from "@/components/AuthShell";
import { useAuth } from "@/context/AuthContext";

const GOOGLE_SIGNIN_URL =
  process.env.NEXT_PUBLIC_GOOGLE_SIGNIN_URL ??
  "https://accounts.google.com/signin/v2/identifier";

export default function RegisterPage() {
  const router = useRouter();
  const { token, isReady } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isReady) {
      return;
    }

    if (token) {
      router.replace("/dashboard");
    }
  }, [isReady, token, router]);

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (password.trim().length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      await registerUser({ email: normalizedEmail, password });
      router.replace("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to register");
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
      activeTab="register"
      description="Create your workspace in under a minute and start planning clearly."
      termsText="By creating an account, you agree to our Terms of Service and Privacy Policy."
      title="Create Account"
    >
      <form className="auth-form" onSubmit={handleRegister}>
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
            <span className="auth-field-hint">Use 8+ characters</span>
          </div>
          <input
            autoComplete="new-password"
            id="password"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create your password"
            required
            type="password"
            value={password}
          />
        </div>

        <div className="auth-field">
          <label htmlFor="confirmPassword">Confirm Password</label>
          <input
            autoComplete="new-password"
            id="confirmPassword"
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            required
            type="password"
            value={confirmPassword}
          />
        </div>

        {error ? <p className="auth-error">{error}</p> : null}

        <button className="auth-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Creating your account..." : "Create Account"}
        </button>

        <div className="auth-divider">
          <span>or continue with</span>
        </div>

        <div className="auth-socials">
          <button
            className="auth-social-btn auth-google-btn"
            onClick={handleGoogleContinue}
            aria-label="Continue with Google"
            type="button"
          >
            <span>Continue with Google</span>
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
