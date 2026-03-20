"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const USER_EMAIL_KEY = "user_email";

type AuthContextValue = {
  token: string | null;
  refreshToken: string | null;
  userEmail: string | null;
  isAuthenticated: boolean;
  isReady: boolean;
  login: (
    accessToken: string,
    nextRefreshToken: string,
    nextUserEmail?: string
  ) => void;
  updateAccessToken: (accessToken: string) => void;
  updateUserEmail: (nextUserEmail: string) => void;
  logout: () => void;
};

type AuthProviderProps = {
  children: ReactNode;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const getStoredValue = (key: string) => {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(key);
};

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [token, setToken] = useState<string | null>(() =>
    getStoredValue(ACCESS_TOKEN_KEY)
  );
  const [refreshToken, setRefreshToken] = useState<string | null>(() =>
    getStoredValue(REFRESH_TOKEN_KEY)
  );
  const [userEmail, setUserEmail] = useState<string | null>(() =>
    getStoredValue(USER_EMAIL_KEY)
  );
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setIsReady(true);
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const updateAccessToken = useCallback((accessToken: string) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    }
    setToken(accessToken);
  }, []);

  const updateUserEmail = useCallback((nextUserEmail: string) => {
    const normalizedEmail = nextUserEmail.trim().toLowerCase();

    if (!normalizedEmail) {
      return;
    }

    if (typeof window !== "undefined") {
      window.localStorage.setItem(USER_EMAIL_KEY, normalizedEmail);
    }

    setUserEmail(normalizedEmail);
  }, []);

  const login = useCallback(
    (
      accessToken: string,
      nextRefreshToken: string,
      nextUserEmail?: string
    ) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
        window.localStorage.setItem(REFRESH_TOKEN_KEY, nextRefreshToken);
      }

      const normalizedEmail =
        typeof nextUserEmail === "string"
          ? nextUserEmail.trim().toLowerCase()
          : "";

      if (normalizedEmail) {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(USER_EMAIL_KEY, normalizedEmail);
        }
        setUserEmail(normalizedEmail);
      }

      setToken(accessToken);
      setRefreshToken(nextRefreshToken);
    },
    []
  );

  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
      window.localStorage.removeItem(USER_EMAIL_KEY);
    }

    setToken(null);
    setRefreshToken(null);
    setUserEmail(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      refreshToken,
      userEmail,
      isAuthenticated: Boolean(token),
      isReady,
      login,
      updateAccessToken,
      updateUserEmail,
      logout,
    }),
    [
      token,
      refreshToken,
      userEmail,
      isReady,
      login,
      updateAccessToken,
      updateUserEmail,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
};
