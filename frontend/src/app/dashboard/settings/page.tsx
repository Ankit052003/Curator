"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  getTaskSummary,
  logoutUser,
  type AuthSession,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import UserMenu from "@/components/UserMenu";
import { persistDashboardPreferences } from "@/lib/dashboardPreferences";

const PROFILE_STORAGE_KEY = "dashboard_profile_settings";
const PREFERENCES_STORAGE_KEY = "dashboard_user_preferences";

type ProfileDetails = {
  fullName: string;
  email: string;
  timezone: string;
  language: string;
  role: string;
  membership: string;
};

type Preferences = {
  desktopNotifications: boolean;
  darkMode: boolean;
  marketingEmails: boolean;
};

type ToastTone = "success" | "error";

type ToastMessage = {
  id: number;
  tone: ToastTone;
  message: string;
};

type TaskCounts = {
  all: number;
  pending: number;
  completed: number;
};

const buildNameFromEmail = (email: string | null) => {
  if (!email) {
    return "Workspace User";
  }

  const source = email.split("@")[0] ?? "";
  if (!source.trim()) {
    return "Workspace User";
  }

  return source
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

const getDefaultProfile = (userEmail: string | null): ProfileDetails => ({
  fullName: buildNameFromEmail(userEmail),
  email: userEmail ?? "",
  timezone: "GMT+5:30 (India)",
  language: "English (US)",
  role: "Product Architect",
  membership: "Premium Curator",
});

const getDefaultPreferences = (): Preferences => ({
  desktopNotifications: true,
  darkMode: false,
  marketingEmails: true,
});

const readStoredProfile = (
  userEmail: string | null
): ProfileDetails | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const rawValue = window.localStorage.getItem(PROFILE_STORAGE_KEY);
  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<ProfileDetails>;
    const fallback = getDefaultProfile(userEmail);

    return {
      fullName: parsed.fullName?.trim() || fallback.fullName,
      email: parsed.email?.trim() || fallback.email,
      timezone: parsed.timezone?.trim() || fallback.timezone,
      language: parsed.language?.trim() || fallback.language,
      role: parsed.role?.trim() || fallback.role,
      membership: parsed.membership?.trim() || fallback.membership,
    };
  } catch {
    return null;
  }
};

const readStoredPreferences = (): Preferences | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const rawValue = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<Preferences>;
    const defaults = getDefaultPreferences();

    return {
      desktopNotifications:
        typeof parsed.desktopNotifications === "boolean"
          ? parsed.desktopNotifications
          : defaults.desktopNotifications,
      darkMode:
        typeof parsed.darkMode === "boolean"
          ? parsed.darkMode
          : defaults.darkMode,
      marketingEmails:
        typeof parsed.marketingEmails === "boolean"
          ? parsed.marketingEmails
          : defaults.marketingEmails,
    };
  } catch {
    return null;
  }
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
};

export default function DashboardSettingsPage() {
  const router = useRouter();
  const {
    token,
    refreshToken,
    userEmail,
    updateUserEmail,
    updateAccessToken,
    logout,
    isReady,
  } = useAuth();

  const [profile, setProfile] = useState<ProfileDetails>(() =>
    getDefaultProfile(userEmail)
  );
  const [draftProfile, setDraftProfile] = useState<ProfileDetails>(() =>
    getDefaultProfile(userEmail)
  );
  const [preferences, setPreferences] = useState<Preferences>(
    getDefaultPreferences()
  );
  const [taskCounts, setTaskCounts] = useState<TaskCounts>({
    all: 0,
    pending: 0,
    completed: 0,
  });
  const [isCountsLoading, setIsCountsLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, message }]);

    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3000);
  }, []);

  const handleSessionExpired = useCallback(() => {
    logout();
    router.replace("/login");
  }, [logout, router]);

  const session = useMemo<AuthSession | null>(() => {
    if (!token) {
      return null;
    }

    return {
      accessToken: token,
      refreshToken,
      onAccessToken: updateAccessToken,
      onSessionExpired: handleSessionExpired,
    };
  }, [token, refreshToken, updateAccessToken, handleSessionExpired]);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    if (!session) {
      router.replace("/login");
      return;
    }

    const storedProfile = readStoredProfile(userEmail);
    const fallbackProfile = getDefaultProfile(userEmail);
    const nextProfile = storedProfile ?? fallbackProfile;
    setProfile(nextProfile);
    setDraftProfile(nextProfile);

    const storedPreferences = readStoredPreferences();
    setPreferences(storedPreferences ?? getDefaultPreferences());
  }, [isReady, session, router, userEmail]);

  const fetchTaskCounts = useCallback(async () => {
    if (!session) {
      return;
    }

    setIsCountsLoading(true);

    try {
      const summary = await getTaskSummary(session);
      setTaskCounts(summary);
    } catch (error) {
      showToast(
        getErrorMessage(error, "Unable to load task counters."),
        "error"
      );
    } finally {
      setIsCountsLoading(false);
    }
  }, [session, showToast]);

  useEffect(() => {
    if (!isReady || !session) {
      return;
    }

    void fetchTaskCounts();
  }, [isReady, session, fetchTaskCounts]);

  const handleTogglePreference = useCallback(
    async (key: keyof Preferences) => {
      if (key === "desktopNotifications" && !preferences.desktopNotifications) {
        if (typeof window !== "undefined" && "Notification" in window) {
          const permission = await window.Notification.requestPermission();
          if (permission !== "granted") {
            showToast(
              "Notification permission denied. Please allow notifications in your browser settings.",
              "error"
            );
            return;
          }
        }
      }

      setPreferences((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        persistDashboardPreferences(next);
        return next;
      });
    },
    [preferences.desktopNotifications, showToast]
  );

  const handleSaveChanges = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const normalizedEmail = draftProfile.email.trim().toLowerCase();
    const normalizedName = draftProfile.fullName.trim();
    const normalizedTimezone = draftProfile.timezone.trim();
    const normalizedLanguage = draftProfile.language.trim();

    if (!normalizedName || !normalizedTimezone || !normalizedLanguage) {
      showToast("Please complete all profile details before saving.", "error");
      return;
    }

    if (!emailPattern.test(normalizedEmail)) {
      showToast("Please enter a valid email address.", "error");
      return;
    }

    setIsSaving(true);

    const nextProfile: ProfileDetails = {
      ...draftProfile,
      fullName: normalizedName,
      email: normalizedEmail,
      timezone: normalizedTimezone,
      language: normalizedLanguage,
    };

    if (typeof window !== "undefined") {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
      persistDashboardPreferences(preferences);
    }

    updateUserEmail(normalizedEmail);
    setProfile(nextProfile);
    setDraftProfile(nextProfile);
    setIsEditing(false);
    setIsSaving(false);
    showToast("Settings saved successfully.");
  };

  const handleLogout = async () => {
    if (isSaving) {
      return;
    }

    setIsSaving(true);

    try {
      await logoutUser(refreshToken);
    } catch {
      // local logout still proceeds if API logout fails
    } finally {
      logout();
      router.replace("/login");
      setIsSaving(false);
    }
  };

  const userInitial = useMemo(() => {
    const source =
      profile.fullName.trim() ||
      (userEmail ? userEmail.split("@")[0]?.trim() : "") ||
      "U";

    return source.charAt(0).toUpperCase();
  }, [profile.fullName, userEmail]);

  if (!isReady) {
    return <main className="dash-loading">Loading settings...</main>;
  }

  if (!token) {
    return null;
  }

  return (
    <main className={`cur-shell cur-settings-shell ${preferences.darkMode ? "is-dark" : ""}`}>
      <div className="dash-toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div
            className={`dash-toast ${toast.tone === "error" ? "is-error" : ""}`}
            key={toast.id}
          >
            {toast.message}
          </div>
        ))}
      </div>

      <aside className="cur-sidebar cur-settings-sidebar">
        <button
          className="cur-brand"
          onClick={() => router.push("/dashboard")}
          type="button"
        >
          Curator
        </button>

        <p className="cur-sidebar-title">Workspace</p>
        <p className="cur-sidebar-subtitle">Management</p>

        <nav className="cur-nav">
          <button onClick={() => router.push("/dashboard")} type="button">
            <span>All Tasks</span>
            <em>{isCountsLoading ? "..." : taskCounts.all}</em>
          </button>
          <button onClick={() => router.push("/dashboard")} type="button">
            <span>Pending</span>
            <em>{isCountsLoading ? "..." : taskCounts.pending}</em>
          </button>
          <button onClick={() => router.push("/dashboard")} type="button">
            <span>Completed</span>
            <em>{isCountsLoading ? "..." : taskCounts.completed}</em>
          </button>
        </nav>

        <button
          className="cur-new-task-btn"
          onClick={() => router.push("/dashboard")}
          type="button"
        >
          + New Task
        </button>

        <div className="cur-side-bottom">
          <button onClick={() => router.push("/dashboard?view=archive")} type="button">
            Archive
          </button>
          <button
            className="is-active"
            onClick={() => router.push("/dashboard/settings")}
            type="button"
          >
            Settings
          </button>
          <button onClick={handleLogout} type="button">
            Logout
          </button>
        </div>
      </aside>

      <section className="cur-main">
        <header className="cur-topbar">
          <label className="cur-search" htmlFor="cur-settings-search">
            <span aria-hidden="true">Search</span>
            <input
              id="cur-settings-search"
              placeholder="Search workspace..."
              type="text"
            />
          </label>

          <div className="cur-top-actions">
            <button
              aria-label="Notifications"
              className="cur-icon-btn"
              onClick={() => showToast("No new notifications right now.")}
              type="button"
            >
              <Image
                alt="Notification"
                className="cur-icon-img"
                height={24}
                src="/notification.png"
                width={24}
              />
            </button>
            <button aria-label="Settings" className="cur-icon-btn is-active" type="button">
              <Image
                alt="Settings"
                className="cur-icon-img"
                height={24}
                src="/settings.png"
                width={24}
              />
            </button>
            <UserMenu
              fullName={profile.fullName}
              onGoArchive={() => router.push("/dashboard?view=archive")}
              onGoDashboard={() => router.push("/dashboard")}
              onGoSettings={() => router.push("/dashboard/settings")}
              onLogout={() => {
                void handleLogout();
              }}
              userEmail={profile.email || userEmail}
            />
          </div>
        </header>

        <section className="cur-content cur-settings-content">
          <div className="cur-head">
            <div>
              <h1>Account Settings</h1>
              <p>
                Keep your profile up to date and personalize how your workspace feels.
              </p>
            </div>
          </div>

          <form className="cur-settings-form" onSubmit={handleSaveChanges}>
            <div className="cur-settings-grid">
              <article className="cur-settings-card cur-profile-card">
                <div className="cur-profile-avatar-wrap">
                  <div className="cur-profile-avatar">{userInitial}</div>
                  <button
                    className="cur-profile-photo-btn"
                    onClick={() => showToast("Profile photo upload will be available soon.")}
                    type="button"
                  >
                    +
                  </button>
                </div>

                <h2>{profile.fullName}</h2>
                <p>{profile.role}</p>
                <span className="cur-profile-membership">{profile.membership}</span>
              </article>

              <article className="cur-settings-card cur-personal-card">
                <div className="cur-settings-card-head">
                  <h2>Personal Details</h2>
                  <button
                    onClick={() => {
                      if (isEditing) {
                        setDraftProfile(profile);
                      }
                      setIsEditing((prev) => !prev);
                    }}
                    type="button"
                  >
                    {isEditing ? "Cancel" : "Edit"}
                  </button>
                </div>

                <div className="cur-details-grid">
                  <label>
                    <span>Full Name</span>
                    <input
                      disabled={!isEditing}
                      onChange={(event) =>
                        setDraftProfile((prev) => ({
                          ...prev,
                          fullName: event.target.value,
                        }))
                      }
                      type="text"
                      value={draftProfile.fullName}
                    />
                  </label>

                  <label>
                    <span>Email Address</span>
                    <input
                      disabled={!isEditing}
                      onChange={(event) =>
                        setDraftProfile((prev) => ({
                          ...prev,
                          email: event.target.value,
                        }))
                      }
                      type="email"
                      value={draftProfile.email}
                    />
                  </label>

                  <label>
                    <span>Timezone</span>
                    <input
                      disabled={!isEditing}
                      onChange={(event) =>
                        setDraftProfile((prev) => ({
                          ...prev,
                          timezone: event.target.value,
                        }))
                      }
                      type="text"
                      value={draftProfile.timezone}
                    />
                  </label>

                  <label>
                    <span>Language</span>
                    <input
                      disabled={!isEditing}
                      onChange={(event) =>
                        setDraftProfile((prev) => ({
                          ...prev,
                          language: event.target.value,
                        }))
                      }
                      type="text"
                      value={draftProfile.language}
                    />
                  </label>
                </div>
              </article>

              <article className="cur-settings-card cur-quick-actions-card">
                <h3>Quick Actions</h3>
                <button onClick={() => router.push("/forgot-password")} type="button">
                  <span>Reset Password</span>
                  <span aria-hidden="true">&gt;</span>
                </button>
                <button
                  onClick={() =>
                    showToast("Billing dashboard is coming soon for this workspace.")
                  }
                  type="button"
                >
                  <span>Billing</span>
                  <span aria-hidden="true">&gt;</span>
                </button>
                <button className="danger" onClick={handleLogout} type="button">
                  <span>Logout</span>
                  <span aria-hidden="true">&gt;</span>
                </button>
              </article>

              <article className="cur-settings-card cur-preferences-card">
                <h3>Preferences</h3>

                <div className="cur-preference-item">
                  <div>
                    <h4>Desktop Notifications</h4>
                    <p>Get notified for urgent task deadlines.</p>
                  </div>
                  <button
                    aria-label="Toggle desktop notifications"
                    className={`cur-switch ${
                      preferences.desktopNotifications ? "is-on" : ""
                    }`}
                    onClick={() => void handleTogglePreference("desktopNotifications")}
                    type="button"
                  >
                    <span />
                  </button>
                </div>

                <div className="cur-preference-item">
                  <div>
                    <h4>Dark Mode</h4>
                    <p>Switch to a dark-focused settings workspace.</p>
                  </div>
                  <button
                    aria-label="Toggle dark mode"
                    className={`cur-switch ${preferences.darkMode ? "is-on" : ""}`}
                    onClick={() => void handleTogglePreference("darkMode")}
                    type="button"
                  >
                    <span />
                  </button>
                </div>

                <div className="cur-preference-item">
                  <div>
                    <h4>Marketing Emails</h4>
                    <p>Stay updated on new feature releases.</p>
                  </div>
                  <button
                    aria-label="Toggle marketing emails"
                    className={`cur-switch ${preferences.marketingEmails ? "is-on" : ""}`}
                    onClick={() => void handleTogglePreference("marketingEmails")}
                    type="button"
                  >
                    <span />
                  </button>
                </div>

                <div className="cur-save-row">
                  <button className="cur-settings-save-btn" disabled={isSaving} type="submit">
                    {isSaving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </article>
            </div>
          </form>
        </section>
      </section>
    </main>
  );
}
