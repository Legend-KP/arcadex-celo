"use client";

import type { Address, Hex } from "viem";
import { getAddress } from "viem";
import { claimDirectOnChain } from "@/lib/arcadex-rewards-direct-claim";
import {
  claimShuffleRewardOnChain,
  spinOnChain,
} from "@/lib/arcadex-rewards-spin";
import {
  ARCADEX_REWARDS_ABI,
  ARCADEX_REWARDS_CONTRACT_ADDRESS,
  isArcadeXRewardsConfigured,
} from "@/lib/arcadex-rewards";
import { getCeloPublicClient } from "@/lib/celo-public-client";
import { GAME_OPEN_CLAIM_USDT } from "@/lib/game-open-claim";
import { isWaterPourGame } from "@/lib/game-open-direct-claim";
import { walletAuthHeaders } from "@/lib/wallet-session-client";

export interface GameOpenClaimStatus {
  claimed: boolean;
  amountUsdt: number;
  campaignId: number | null;
  utcDay: string;
  payoutsEnabled: boolean;
  canClaim: boolean;
  /** False after the shared daily cap. Pending on-chain rewards can still be claimed. */
  claimsOpen: boolean;
  /** False after this wallet reserved 8 slots today. */
  walletClaimsOpen: boolean;
}

export interface GameOpenClaimSignResult {
  ok: boolean;
  gameId: string;
  campaignId?: number;
  nonce?: number;
  deadline: number;
  signature: Hex;
  rewardMode?: number;
  rewardTarget?: Address;
  rewardAmount?: string;
  rewardUsdt: number;
  /** Water Pour claimDirect path */
  mode?: "directClaim" | "spin";
  claimId?: Hex;
  token?: Address;
  amount?: string;
  contractAddress?: Address;
  utcDay?: string;
}

export async function fetchGameOpenClaimStatus(
  walletAddress: string,
  gameId: string,
  gameName?: string
): Promise<GameOpenClaimStatus> {
  const params = new URLSearchParams({ walletAddress, gameId });
  if (gameName?.trim()) params.set("gameName", gameName.trim());
  const res = await fetch(`/api/game-open-claim/status?${params}`, {
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as GameOpenClaimStatus & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error ?? "Could not load claim status.");
  }
  return {
    claimed: Boolean(data.claimed),
    amountUsdt:
      typeof data.amountUsdt === "number"
        ? data.amountUsdt
        : GAME_OPEN_CLAIM_USDT,
    campaignId:
      typeof data.campaignId === "number" ? data.campaignId : null,
    utcDay: typeof data.utcDay === "string" ? data.utcDay : "",
    payoutsEnabled: Boolean(data.payoutsEnabled),
    canClaim: Boolean(data.canClaim ?? (data.payoutsEnabled && !data.claimed)),
    claimsOpen: data.claimsOpen !== false,
    walletClaimsOpen: data.walletClaimsOpen !== false,
  };
}

export async function fetchGameOpenClaimStatuses(
  walletAddress: string,
  games: { id: string; name?: string }[]
): Promise<{
  claimsOpen: boolean;
  walletClaimsOpen: boolean;
  utcDay: string;
  byGameId: Record<string, GameOpenClaimStatus>;
}> {
  const res = await fetch("/api/game-open-claim/statuses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({
      walletAddress,
      games: games.map((game) => ({
        id: game.id,
        name: game.name ?? "",
      })),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    claimsOpen?: boolean;
    walletClaimsOpen?: boolean;
    utcDay?: string;
    byGameId?: Record<string, GameOpenClaimStatus>;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error ?? "Could not load claim status.");
  }
  const byGameId: Record<string, GameOpenClaimStatus> = {};
  for (const [id, row] of Object.entries(data.byGameId ?? {})) {
    byGameId[id] = {
      claimed: Boolean(row?.claimed),
      amountUsdt:
        typeof row?.amountUsdt === "number"
          ? row.amountUsdt
          : GAME_OPEN_CLAIM_USDT,
      campaignId: typeof row?.campaignId === "number" ? row.campaignId : null,
      utcDay: typeof row?.utcDay === "string" ? row.utcDay : "",
      payoutsEnabled: Boolean(row?.payoutsEnabled),
      canClaim: Boolean(row?.canClaim ?? (row?.payoutsEnabled && !row?.claimed)),
      claimsOpen: row?.claimsOpen !== false,
      walletClaimsOpen: row?.walletClaimsOpen !== false,
    };
  }
  return {
    claimsOpen: data.claimsOpen !== false,
    walletClaimsOpen: data.walletClaimsOpen !== false,
    utcDay: typeof data.utcDay === "string" ? data.utcDay : "",
    byGameId,
  };
}

/** Shared UTC-day cap. Does not require a wallet. */
export async function fetchGameOpenClaimDay(): Promise<{
  claimsOpen: boolean;
  utcDay: string;
}> {
  const res = await fetch("/api/game-open-claim/day", { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as {
    claimsOpen?: boolean;
    utcDay?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error ?? "Could not load claim day.");
  }
  return {
    claimsOpen: data.claimsOpen !== false,
    utcDay: typeof data.utcDay === "string" ? data.utcDay : "",
  };
}

/** On-chain wonRewards[player][campaignId].pending — spin saved, claim not finished. */
export async function fetchWonRewardPending(
  walletAddress: string,
  campaignId: number
): Promise<{ pending: boolean; rewardAmount: bigint }> {
  if (!isArcadeXRewardsConfigured()) {
    return { pending: false, rewardAmount: BigInt(0) };
  }
  const result = await getCeloPublicClient().readContract({
    address: ARCADEX_REWARDS_CONTRACT_ADDRESS,
    abi: ARCADEX_REWARDS_ABI,
    functionName: "getWonReward",
    args: [getAddress(walletAddress), BigInt(campaignId)],
  });
  const [pending, , , rewardAmount] = result as readonly [
    boolean,
    number,
    Address,
    bigint,
  ];
  return { pending: Boolean(pending), rewardAmount };
}

/** Finish a spin that already reserved USDT. Does not call spin again. */
export async function claimPendingGameOpenReward(
  campaignId: number
): Promise<{ txHash: Hex }> {
  return claimShuffleRewardOnChain(campaignId);
}

async function signGameOpenClaim(
  walletAddress: string,
  gameId: string,
  forceNew = false,
  gameName?: string
): Promise<GameOpenClaimSignResult> {
  const res = await fetch("/api/game-open-claim/claim-sign", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...walletAuthHeaders(),
    },
    body: JSON.stringify({ walletAddress, gameId, gameName, forceNew }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as GameOpenClaimSignResult & {
    error?: string;
    code?: string;
  };
  if (!res.ok || !data.signature) {
    throw new Error(data.error ?? "Could not prepare game open claim.");
  }
  return data;
}

async function syncGameOpenClaim(opts: {
  walletAddress: string;
  gameId: string;
  txHash: string;
  campaignId: number;
  nonce: number;
}): Promise<{ ok: boolean; needsClaim: boolean }> {
  const res = await fetch("/api/game-open-claim/claim-sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...walletAuthHeaders(),
    },
    body: JSON.stringify(opts),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    needsClaim?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error ?? "Could not sync game open claim.");
  }
  return { ok: true, needsClaim: Boolean(data.needsClaim) };
}

async function syncWaterPourDirectClaim(opts: {
  walletAddress: string;
  gameId: string;
  gameName?: string;
  txHash: string;
}): Promise<void> {
  const res = await fetch("/api/game-open-claim/claim-sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...walletAuthHeaders(),
    },
    body: JSON.stringify({ ...opts, mode: "directClaim" }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error ?? "Could not sync direct claim.");
  }
}

/**
 * Claim flow: server EIP-712 sign → on-chain spin → sync ledger → claim USDT.
 * Water Pour: server DirectClaim sign → single claimDirect tx (0.003 USDT).
 */
export async function claimGameOpenReward(
  walletAddress: string,
  gameId: string,
  gameName?: string
): Promise<{
  claimed: boolean;
  amountUsdt: number;
  txHash: string;
  claimTxHash?: string;
}> {
  let prepare = await signGameOpenClaim(walletAddress, gameId, false, gameName);

  if (
    prepare.mode === "directClaim" ||
    isWaterPourGame(gameId, gameName)
  ) {
    if (!prepare.claimId || !prepare.token || !prepare.amount) {
      throw new Error("Direct claim voucher incomplete.");
    }
    const { txHash } = await claimDirectOnChain({
      token: prepare.token,
      amount: BigInt(prepare.amount),
      claimId: prepare.claimId,
      deadline: BigInt(prepare.deadline),
      signature: prepare.signature,
      contractAddress: prepare.contractAddress,
    });
    try {
      await syncWaterPourDirectClaim({
        walletAddress,
        gameId,
        gameName,
        txHash,
      });
    } catch {
      // On-chain payout already succeeded; ledger sync can catch up via status.
    }
    return {
      claimed: true,
      amountUsdt: prepare.rewardUsdt,
      txHash,
      claimTxHash: txHash,
    };
  }

  if (
    prepare.campaignId == null ||
    prepare.nonce == null ||
    prepare.rewardMode == null ||
    !prepare.rewardTarget ||
    !prepare.rewardAmount
  ) {
    throw new Error("Spin claim voucher incomplete.");
  }

  let campaignId = prepare.campaignId;
  let nonce = prepare.nonce;
  let rewardMode = prepare.rewardMode;
  let rewardTarget = prepare.rewardTarget;
  let rewardAmount = prepare.rewardAmount;

  let txHash: string;
  try {
    ({ txHash } = await spinOnChain({
      campaignId,
      rewardMode,
      rewardTarget,
      rewardAmount: BigInt(rewardAmount),
      nonce: BigInt(nonce),
      deadline: BigInt(prepare.deadline),
      signature: prepare.signature,
    }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();
    if (lower.includes("claimpending")) {
      const claimed = await claimShuffleRewardOnChain(campaignId);
      return {
        claimed: true,
        amountUsdt: prepare.rewardUsdt ?? GAME_OPEN_CLAIM_USDT,
        txHash: claimed.txHash,
        claimTxHash: claimed.txHash,
      };
    }
    if (
      !lower.includes("invalidspinsignature") &&
      !lower.includes("could not be verified")
    ) {
      throw err;
    }
    prepare = await signGameOpenClaim(walletAddress, gameId, true, gameName);
    if (
      prepare.campaignId == null ||
      prepare.nonce == null ||
      prepare.rewardMode == null ||
      !prepare.rewardTarget ||
      !prepare.rewardAmount
    ) {
      throw new Error("Spin claim voucher incomplete.");
    }
    campaignId = prepare.campaignId;
    nonce = prepare.nonce;
    rewardMode = prepare.rewardMode;
    rewardTarget = prepare.rewardTarget;
    rewardAmount = prepare.rewardAmount;
    ({ txHash } = await spinOnChain({
      campaignId,
      rewardMode,
      rewardTarget,
      rewardAmount: BigInt(rewardAmount),
      nonce: BigInt(nonce),
      deadline: BigInt(prepare.deadline),
      signature: prepare.signature,
    }));
  }

  const sync = await syncGameOpenClaim({
    walletAddress,
    gameId,
    txHash,
    campaignId,
    nonce,
  });

  let claimTxHash: string | undefined;
  if (sync.needsClaim) {
    const claimed = await claimShuffleRewardOnChain(campaignId);
    claimTxHash = claimed.txHash;
  }

  return {
    claimed: true,
    amountUsdt: prepare.rewardUsdt ?? GAME_OPEN_CLAIM_USDT,
    txHash,
    claimTxHash,
  };
}
