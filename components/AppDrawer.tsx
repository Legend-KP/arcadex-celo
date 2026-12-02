"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import Logo from "@/components/Logo";
import {
  FAQ_URL,
  PRIVACY_POLICY_URL,
  SUPPORT_URL,
  TERMS_URL,
} from "@/lib/app-footer-links";
import {
  isTestModeUnlocked,
  unlockTestGame,
  unlockTestMode,
  verifyTestGamePassword,
} from "@/lib/test-game-access";
import { isDailyXpUiEnabled } from "@/lib/feature-flags";
import { useClaimUiOverlay } from "@/lib/use-ui-overlay-gate";
<<<<<<< Updated upstream
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
=======
import type { TestGameSummary } from "@/types";
>>>>>>> Stashed changes

export type AppView =
  | "home"
  | "games"
  | "contests"
  | "leaderboard"
  | "achievements";

type NavItem = { id: AppView | "sparks"; label: string };

function drawerNav(): NavItem[] {
  const items: NavItem[] = [
    { id: "home", label: "Home" },
    { id: "games", label: "Games" },
    { id: "contests", label: "Contests" },
  ];
  if (isDailyXpUiEnabled()) {
    items.push({ id: "leaderboard", label: "Daily XP Board" });
  }
  items.push(
    { id: "sparks", label: "Sparks" },
    { id: "achievements", label: "Achievements" }
  );
  return items;
}

const NAV = drawerNav();

interface AppDrawerProps {
  open: boolean;
  onClose: () => void;
  view: AppView;
  onNavigate: (view: AppView) => void;
  onOpenSparks: () => void;
  onOpenTutorial: () => void;
  onEditName: () => void;
  playerName: string;
  walletAddress: string;
  testGames?: TestGameSummary[];
}

function truncateWallet(wallet: string): string {
  if (!wallet || wallet.length < 12) return wallet || "Not connected";
  return `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
}

export default function AppDrawer({
  open,
  onClose,
  view,
  onNavigate,
  onOpenSparks,
  onOpenTutorial,
  onEditName,
  playerName,
  walletAddress,
  testGames = [],
}: AppDrawerProps) {
  const router = useRouter();
  const [testOpen, setTestOpen] = useState(false);
  const [testUnlocked, setTestUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPw, setShowPw] = useState(false);
  useBodyScrollLock(open || testOpen);

  const hasTestGames = testGames.length > 0;

  useClaimUiOverlay("test-access", Boolean(testOpen && hasTestGames));

  function openTest() {
    setPassword("");
    setError("");
    setShowPw(false);
    setTestUnlocked(isTestModeUnlocked());
    setTestOpen(true);
    onClose();
  }

  function closeTest() {
    setTestOpen(false);
    setPassword("");
    setError("");
  }

  function submitTestPassword() {
    if (!hasTestGames) return;
    if (!verifyTestGamePassword(password)) {
      setError("Wrong password.");
      setPassword("");
      return;
    }
    unlockTestMode();
    setPassword("");
    setError("");
    setTestUnlocked(true);
  }

  function openTestGame(gameId: string) {
    unlockTestGame(gameId);
    closeTest();
    router.push(`/game/${gameId}`);
  }

  const testModal =
    testOpen && hasTestGames ? (
      <div
        className="test-access-backdrop"
        onClick={closeTest}
        role="presentation"
      >
        <div
          className={`test-access-popup${testUnlocked ? " test-access-popup--list" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="test-access-title"
          onClick={(e) => e.stopPropagation()}
        >
          {testUnlocked ? (
            <>
              <h2 id="test-access-title" className="test-access-popup__title">
                Test games
              </h2>
              <p className="test-access-popup__subtitle">
                Select a game currently live for testing.
              </p>
              <div className="test-access-list" role="list">
                {testGames.map((game) => {
                  const imageSrc =
                    game.logo || game.thumbnail || game.fallbackImage;
                  return (
                    <div
                      key={game.id}
                      className="test-access-item"
                      role="listitem"
                    >
                      <img
                        src={imageSrc}
                        alt={game.name}
                        className="test-access-item__img"
                      />
                      <span className="test-access-item__name">
                        {game.name}
                      </span>
                      <button
                        type="button"
                        className="test-access-item__open"
                        onClick={() => openTestGame(game.id)}
                      >
                        Open
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="test-access-popup__actions">
                <button
                  type="button"
                  className="test-access-popup__btn test-access-popup__btn--ghost"
                  onClick={closeTest}
                >
                  Close
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 id="test-access-title" className="test-access-popup__title">
                Test access
              </h2>
              <p className="test-access-popup__subtitle">
                Enter the password to view games live for testing.
              </p>
              <div className="form-group" style={{ textAlign: "left", marginBottom: 12 }}>
                <label className="form-label" htmlFor="test-game-password">
                  Password
                </label>
                <div className="pw-wrap">
                  <input
                    id="test-game-password"
                    className={`form-input ${error ? "input-error" : ""}`}
                    type={showPw ? "text" : "password"}
                    placeholder="Enter password"
                    value={password}
                    autoFocus
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    onKeyDown={(e) => e.key === "Enter" && submitTestPassword()}
                  />
                  <button
                    className="pw-toggle"
                    onClick={() => setShowPw((v) => !v)}
                    type="button"
                    tabIndex={-1}
                  >
                    {showPw ? "🙈" : "👁"}
                  </button>
                </div>
                {error ? <p className="error-msg">{error}</p> : null}
              </div>
              <div className="test-access-popup__actions">
                <button
                  type="button"
                  className="test-access-popup__btn test-access-popup__btn--ghost"
                  onClick={closeTest}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="test-access-popup__btn"
                  onClick={submitTestPassword}
                >
                  Continue
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    ) : null;

  return (
    <>
      <div
        className={`app-drawer-backdrop${open ? " is-open" : ""}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        className={`app-drawer${open ? " is-open" : ""}`}
        aria-hidden={!open}
        aria-label="ArcadeX menu"
      >
        <div className="app-drawer__brand">
          <Logo variant="drawer" />
        </div>

        <div className="app-drawer__profile">
          <div className="app-drawer__avatar" aria-hidden>
            {(playerName.trim() || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="app-drawer__profile-text">
            <div className="app-drawer__name-row">
              <p className="app-drawer__name">
                {playerName.trim() || "Player"}
              </p>
              <button
                type="button"
                className="app-drawer__edit-name"
                onClick={() => {
                  onEditName();
                  onClose();
                }}
              >
                Edit
              </button>
            </div>
            <p className="app-drawer__wallet">
              {truncateWallet(walletAddress)}
            </p>
          </div>
        </div>

        <nav className="app-drawer__nav" aria-label="Primary">
          {NAV.map((item) => {
            const active = item.id !== "sparks" && item.id === view;
            return (
              <button
                key={item.id}
                type="button"
                className={`app-drawer__link${active ? " is-active" : ""}`}
                onClick={() => {
                  if (item.id === "sparks") {
                    onOpenSparks();
                    onClose();
                    return;
                  }
                  onNavigate(item.id);
                  onClose();
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="app-drawer__footer">
          <a
            href={PRIVACY_POLICY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="app-drawer__footer-link"
          >
            Privacy Policy
          </a>
          <a
            href={TERMS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="app-drawer__footer-link"
          >
            Terms &amp; Conditions
          </a>
          <a
            href={FAQ_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="app-drawer__footer-link"
          >
            FAQ
          </a>
          <a
            href={SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="app-drawer__footer-link"
          >
            Support
          </a>
          <button
            type="button"
            className="app-drawer__footer-link app-drawer__footer-link--button"
            onClick={() => {
              onOpenTutorial();
              onClose();
            }}
          >
            Tutorial
          </button>
          {hasTestGames ? (
            <button
              type="button"
              className="app-drawer__footer-link app-drawer__footer-link--button"
              onClick={openTest}
            >
              Test
            </button>
          ) : null}
        </div>
      </aside>
      {typeof document !== "undefined" && testModal
        ? createPortal(testModal, document.body)
        : testModal}
    </>
  );
}
