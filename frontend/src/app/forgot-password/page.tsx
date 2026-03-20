"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import { forgotPassword } from "@/lib/api";

export default function ForgotPasswordPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.trim().length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await forgotPassword({
        email: email.trim(),
        newPassword,
      });

      setSuccess(response.message);
      setTimeout(() => {
        router.replace("/login");
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      activeTab="login"
      description="No worries. Set a new password and get back to your tasks."
      showSwitchLink={false}
      termsText="After reset, login again with your new password."
      title="Forgot Password"
    >
      <form className="auth-form" onSubmit={handleReset}>
        <div className="auth-field">
          <label htmlFor="email">Email Address</label>
          <input
            autoComplete="email"
            id="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            required
            type="email"
            value={email}
          />
        </div>

        <div className="auth-field">
          <label htmlFor="newPassword">New Password</label>
          <input
            autoComplete="new-password"
            id="newPassword"
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="At least 8 characters"
            required
            type="password"
            value={newPassword}
          />
        </div>

        <div className="auth-field">
          <label htmlFor="confirmPassword">Confirm Password</label>
          <input
            autoComplete="new-password"
            id="confirmPassword"
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Re-enter your password"
            required
            type="password"
            value={confirmPassword}
          />
        </div>

        {error ? <p className="auth-error">{error}</p> : null}
        {success ? <p className="auth-success">{success}</p> : null}

        <button className="auth-submit" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Updating password..." : "Update Password"}
        </button>

        <button
          className="auth-secondary-btn"
          onClick={() => router.replace("/login")}
          type="button"
        >
          Back to Login
        </button>
      </form>
    </AuthShell>
  );
}
