"use client";

import type { Address, Hex } from "viem";
import {
  claimVaultRewardOnChain,
  enterAndShuffleOnVault,
} from "@/lib/shuffle-vault-spin";
import {
  readVaultCanEnter,
  readVaultHasShuffledToday,
} from "@/lib/shuffle-vault-verify";
import { DEFAULT_SHUFFLE_CAMPAIGN_ID } from "@/lib/daily-play-mode";
import { clearCachedStreakStatus } from "@/lib/streak-client-cache";
import {
  markShuffleDoneToday,
} from "@/lib/shuffle-done-today";
import {
  isAlreadyCheckedInError,
  refreshSessionFromCheckIn,
  type StreakStatus,
} from "@/lib/streak-client";
import { setWalletSessionToken } from "@/lib/wallet-session-client";

export type ShuffleTheaterCard = {
  id: string;
  type: "usdt" | "spark" | "none";
  amount: number | null;
  label: string;
  sub: string;
  glyph: string;
  rarity: string;
};

export type ShufflePrepareResult = {
  ok: boolean;
  campaignId: number;
  nonce: number;
  deadline: number;
  signature: Hex;
  rewardMode: number;
  rewardTarget: Address;
  rewardAmount: string;
  entryFee: string;
  outcome: {
    id: string;
    type: "usdt" | "spark" | "none";
    amount: number | null;
  };
  theater: ShuffleTheaterCard[];
};

export type ShuffleSyncResult = {
  ok: boolean;
  walletAddress: string;
  campaignId: number;
  nonce: number;
  token: string;
  expiresIn: number;
  outcome: {
    id: string;
    type: "usdt" | "spark" | "none";
    amount: number | null;
  };
  needsClaim: boolean;
  infiniteSparkGranted: boolean;
  reward: { granted: boolean } | null;
};

export async function prepareDailyShuffle(
  walletAddress: string,
  campaignId: number = DEFAULT_SHUFFLE_CAMPAIGN_ID
): Promise<ShufflePrepareResult> {
  async function postPrepare(id: number) {
    const res = await fetch("/api/shuffle/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress, campaignId: id }),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as ShufflePrepareResult & {
      error?: string;
      code?: string;
      campaignId?: number;
    };
    return { res, data };
  }

  let { res, data } = await postPrepare(campaignId);

  // If the client still has a stale campaign id, retry once with the vault's active id.
  if (
    !res.ok &&
    data.code === "WRONG_CAMPAIGN" &&
    typeof data.campaignId === "number" &&
    data.campaignId !== campaignId
  ) {
    ({ res, data } = await postPrepare(data.campaignId));
  }

  if (!res.ok || !data.signature) {
    throw new Error(data.error ?? "Could not prepare today's shuffle.");
  }
  return data;
}

export async function syncShuffleSpin(opts: {
  walletAddress: string;
  txHash: string;
  campaignId: number;
  nonce: number;
}): Promise<ShuffleSyncResult> {
  const res = await fetch("/api/shuffle/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as ShuffleSyncResult & {
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error ?? "Could not sync shuffle.");
  }
  setWalletSessionToken(data.token);
  clearCachedStreakStatus();
  return data;
}

export async function fetchVaultShuffleStatus(walletAddress: string): Promise<{
  canEnter: boolean;
  shuffledToday: boolean;
}> {
  const [canEnter, shuffledToday] = await Promise.all([
    readVaultCanEnter(walletAddress),
    readVaultHasShuffledToday(walletAddress),
  ]);
  return { canEnter, shuffledToday };
}

/**
 * Paid Daily Shuffle on ShuffleVault:
 * prepare → USDT ReceiveWithAuthorization + enterAndShuffle → sync JWT.
 */
export async function performDailyShuffle(
  walletAddress: string,
  campaignId: number = DEFAULT_SHUFFLE_CAMPAIGN_ID
): Promise<{
  prepare: ShufflePrepareResult;
  sync: ShuffleSyncResult;
  txHash: string;
}> {
  try {
    const status = await fetchVaultShuffleStatus(walletAddress);
    if (!status.canEnter) {
      markShuffleDoneToday(walletAddress, campaignId);
      try {
        await refreshSessionFromCheckIn(walletAddress, campaignId);
      } catch {
        // ignore — session refresh is best-effort for vault mode
      }
      throw new Error(
        "Daily shuffle limit reached (or claim a pending win first)."
      );
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("Daily shuffle limit reached")
    ) {
      throw err;
    }
    // If RPC read fails, prepare will still enforce on-chain gates.
  }

  try {
    const prepare = await prepareDailyShuffle(walletAddress, campaignId);
    const entryFee = BigInt(prepare.entryFee || "0");
    const { txHash } = await enterAndShuffleOnVault({
      campaignId: prepare.campaignId,
      rewardMode: prepare.rewardMode,
      rewardTarget: prepare.rewardTarget,
      rewardAmount: BigInt(prepare.rewardAmount),
      nonce: BigInt(prepare.nonce),
      deadline: BigInt(prepare.deadline),
      signature: prepare.signature,
      entryFee,
      maxEntryFee: entryFee,
    });
    const sync = await syncShuffleSpin({
      walletAddress,
      txHash,
      campaignId: prepare.campaignId,
      nonce: prepare.nonce,
    });
    try {
      const status = await fetchVaultShuffleStatus(walletAddress);
      if (!status.canEnter) {
        markShuffleDoneToday(walletAddress, campaignId);
      }
    } catch {
      // leave local cache unset so more entries remain possible
    }
    return { prepare, sync, txHash };
  } catch (err) {
    if (isAlreadyCheckedInError(err)) {
      markShuffleDoneToday(walletAddress, campaignId);
      try {
        await refreshSessionFromCheckIn(walletAddress, campaignId);
      } catch {
        // ignore
      }
      throw err;
    }

    try {
      const status = await fetchVaultShuffleStatus(walletAddress);
      if (!status.canEnter) {
        markShuffleDoneToday(walletAddress, campaignId);
        await refreshSessionFromCheckIn(walletAddress, campaignId);
      }
    } catch {
      // fall through
    }
    throw err;
  }
}

export async function claimDailyShuffleReward(
  _campaignId: number = DEFAULT_SHUFFLE_CAMPAIGN_ID
) {
  return claimVaultRewardOnChain();
}

export type { StreakStatus };
