export const DASHBOARD_PREFERENCES_KEY = "dashboard_user_preferences";
export const DASHBOARD_PREFERENCES_EVENT = "dashboard-preferences-updated";

export type DashboardPreferences = {
  desktopNotifications: boolean;
  darkMode: boolean;
  marketingEmails: boolean;
};

export const getDefaultDashboardPreferences = (): DashboardPreferences => ({
  desktopNotifications: true,
  darkMode: false,
  marketingEmails: true,
});

export const readDashboardPreferences = (): DashboardPreferences => {
  if (typeof window === "undefined") {
    return getDefaultDashboardPreferences();
  }

  const rawValue = window.localStorage.getItem(DASHBOARD_PREFERENCES_KEY);
  if (!rawValue) {
    return getDefaultDashboardPreferences();
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<DashboardPreferences>;
    const defaults = getDefaultDashboardPreferences();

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
    return getDefaultDashboardPreferences();
  }
};

export const persistDashboardPreferences = (
  preferences: DashboardPreferences
) => {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(
    DASHBOARD_PREFERENCES_KEY,
    JSON.stringify(preferences)
  );
  window.dispatchEvent(
    new CustomEvent<DashboardPreferences>(DASHBOARD_PREFERENCES_EVENT, {
      detail: preferences,
    })
  );
};
