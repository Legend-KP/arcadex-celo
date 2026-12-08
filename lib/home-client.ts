import { Game, PlayerProfile, SparkSnapshot, StoredSparkState } from "@/types";
import {
  isWalletAddress,
  normalizeWalletAddress,
} from "@/lib/wallet-address";
import { walletAuthHeaders } from "@/lib/wallet-session-client";
import { GAMES_LIST_CLIENT_REFRESH_MS } from "@/lib/games-list-client-cache";

export type HomeShellPayload = {
  games: Game[];
  playCounts: Record<string, number>;
  testGameId: string | null;
  user: PlayerProfile | null;
  state: StoredSparkState | null;
  sparks: SparkSnapshot | null;
};

const inflight = new Map<string, Promise<HomeShellPayload>>();
let last: { key: string; at: number; data: HomeShellPayload } | null = null;
/** Align with session games-list refresh so Home/Spark/Profile share one fetch. */
const HOME_CLIENT_TTL_MS = GAMES_LIST_CLIENT_REFRESH_MS;
/** After quota errors, stop calling /api/home for a while. */
const HOME_QUOTA_BACKOFF_MS = 300_000;
let quotaBackoffUntil = 0;

function homeKey(walletAddress?: string): string {
  if (walletAddress && isWalletAddress(walletAddress)) {
    return normalizeWalletAddress(walletAddress);
  }
  return "*";
}

function isFresh(entry: { at: number } | null | undefined): boolean {
  return Boolean(entry && Date.now() - entry.at < HOME_CLIENT_TTL_MS);
}

/**
 * Reuse a recent shell when keys differ only by wallet vs anonymous.
 * Games/playCounts are identical; private fields may be null on `*`.
 */
function reuseCompatibleCache(key: string): HomeShellPayload | null {
  if (!last || !isFresh(last)) return null;
  if (last.key === key) return last.data;
  // Wallet request can reuse anonymous catalog only for games — still need
  // a wallet round-trip for sparks/profile, so do not short-circuit that case.
  if (key === "*" && last.key !== "*") return last.data;
  return null;
}

export function isHomeQuotaBackingOff(): boolean {
  return Date.now() < quotaBackoffUntil;
}

export async function fetchHomeShell(
  walletAddress?: string
): Promise<HomeShellPayload> {
  const key = homeKey(walletAddress);

  if (last && last.key === key && isFresh(last)) {
    return last.data;
  }

  const compatible = reuseCompatibleCache(key);
  if (compatible) return compatible;

  if (isHomeQuotaBackingOff()) {
    if (last?.data) return last.data;
    throw new Error(
      "Firestore quota exceeded recently. Showing cached games when available."
    );
  }

  const existing = inflight.get(key);
  if (existing) return existing;

  // Coalesce anonymous + wallet boots that overlap: wait for either.
  if (key !== "*") {
    const anon = inflight.get("*");
    if (anon) {
      // Let the anonymous fetch finish so the worker warms catalog cache,
      // then continue with the wallet-authenticated request.
      await anon.catch(() => null);
      if (last && last.key === key && isFresh(last)) return last.data;
    }
  }

  const promise = (async () => {
    const params =
      key !== "*"
        ? `?walletAddress=${encodeURIComponent(key)}`
        : "";
    const res = await fetch(`/api/home${params}`, {
      cache: "no-store",
      headers: walletAuthHeaders(),
    });
    const data = (await res.json()) as HomeShellPayload & { error?: string };
    if (!res.ok) {
      const message = data.error ?? "Could not load ArcadeX.";
      if (
        res.status === 429 ||
        /RESOURCE_EXHAUSTED|Quota exceeded|429/i.test(message)
      ) {
        quotaBackoffUntil = Date.now() + HOME_QUOTA_BACKOFF_MS;
      }
      throw new Error(message);
    }

    const payload: HomeShellPayload = {
      games: data.games ?? [],
      playCounts: data.playCounts ?? {},
      testGameId: data.testGameId ?? null,
      user: data.user ?? null,
      state: data.state ?? null,
      sparks: data.sparks ?? null,
    };
    last = { key, at: Date.now(), data: payload };
    return payload;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, promise);
  return promise;
}
