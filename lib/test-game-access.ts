/** Password required to open admin-designated test games. */
export const TEST_GAME_PASSWORD = "AAKPRS";

const UNLOCK_KEY = "arcadex_test_game_unlock";
const UNLOCK_ALL_VALUE = "*";

function canUseSessionStorage(): boolean {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined";
}

export function verifyTestGamePassword(password: string): boolean {
  return password.trim() === TEST_GAME_PASSWORD;
}

export function isTestModeUnlocked(): boolean {
  if (!canUseSessionStorage()) return false;
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === UNLOCK_ALL_VALUE;
  } catch {
    return false;
  }
}

export function unlockTestMode(): void {
  if (!canUseSessionStorage()) return;
  try {
    sessionStorage.setItem(UNLOCK_KEY, UNLOCK_ALL_VALUE);
  } catch {
    // Private mode / quota — ignore; user will be prompted again.
  }
}

export function isTestGameUnlocked(gameId: string): boolean {
  if (!canUseSessionStorage() || !gameId) return false;
  try {
    const value = sessionStorage.getItem(UNLOCK_KEY);
    return value === UNLOCK_ALL_VALUE || value === gameId;
  } catch {
    return false;
  }
}

export function unlockTestGame(gameId: string): void {
  if (!canUseSessionStorage() || !gameId) return;
  try {
    sessionStorage.setItem(UNLOCK_KEY, UNLOCK_ALL_VALUE);
  } catch {
    // Private mode / quota — ignore; user will be prompted again.
  }
}
