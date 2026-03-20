"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type UserMenuProps = {
  userEmail: string | null;
  fullName?: string | null;
  onGoDashboard: () => void;
  onGoArchive: () => void;
  onGoSettings: () => void;
  onLogout: () => void;
};

const getFallbackName = (email: string | null) => {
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

export default function UserMenu({
  userEmail,
  fullName,
  onGoDashboard,
  onGoArchive,
  onGoSettings,
  onLogout,
}: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayName = useMemo(
    () => (fullName && fullName.trim() ? fullName.trim() : getFallbackName(userEmail)),
    [fullName, userEmail]
  );

  const initial = useMemo(() => {
    const source = displayName.trim();
    if (!source) {
      return "U";
    }

    return source.charAt(0).toUpperCase();
  }, [displayName]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current) {
        return;
      }

      const target = event.target;
      if (target instanceof Node && !menuRef.current.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleAction = (action: () => void) => {
    setIsOpen(false);
    action();
  };

  return (
    <div className="cur-user-menu-wrap" ref={menuRef}>
      <button
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={userEmail ? `User ${userEmail}` : "User menu"}
        className="cur-avatar"
        onClick={() => setIsOpen((prev) => !prev)}
        title={displayName}
        type="button"
      >
        {initial}
      </button>

      {isOpen ? (
        <div className="cur-user-menu-panel" role="menu">
          <div className="cur-user-menu-head">
            <p>{displayName}</p>
            <span>{userEmail || "No email available"}</span>
          </div>

          <button onClick={() => handleAction(onGoDashboard)} type="button">
            Dashboard
          </button>
          <button onClick={() => handleAction(onGoArchive)} type="button">
            Archive
          </button>
          <button onClick={() => handleAction(onGoSettings)} type="button">
            Settings
          </button>
          <button
            className="danger"
            onClick={() => handleAction(onLogout)}
            type="button"
          >
            Logout
          </button>
        </div>
      ) : null}
    </div>
  );
}
