/**
 * Per-game open claim — $0.01 USDT once per UTC day per (wallet, game).
 * Option C: one SHUFFLE campaign per game → on-chain spin + claim (Celoscan).
 * Water Pour uses ArcadeXRewards.claimDirect at 0.003 USDT (see game-open-direct-claim.ts).
 */

import { utcDayKey } from "@/lib/activity-week";

/** App UI label amount (banners, buttons) — not the on-chain payout. */
export const GAME_OPEN_CLAIM_USDT = 0.01;
/** Home banner display amount (marketing ceiling; not the per-claim payout). */
export const GAME_OPEN_CLAIM_BANNER_USDT = 0.1;
/** Earn Now popup button label (display only — not the on-chain payout). */
export const GAME_OPEN_CLAIM_POPUP_USDT = 0.12;
/** On-chain payout (USDT, 6 decimals) — 0.005 USDT. */
export const GAME_OPEN_CLAIM_AMOUNT_MICRO = 6_000;
/**
 * Shared cap for new game-open claims across every game.
 * Each claim is one spin plus one claim on ArcadeXRewards.
 * Resets with gameOpenClaimDayKey (00:00 UTC).
 * Slots are reserved at claim-sign (pending + claimed).
 */
export const GAME_OPEN_CLAIM_DAILY_CAP = 7_000;
/**
 * Max open-claim slots per wallet per UTC day (pending + claimed).
 * Reserved atomically at claim-sign so parallel requests cannot overshoot.
 */
export const GAME_OPEN_CLAIM_PER_WALLET_DAILY = 10;
export const GAME_OPEN_CLAIM_REWARD_AMOUNT = BigInt(5_000);

/** 0.01 stays 0.01; a leftover 0.012 pending reward still shows 0.012. */
export function formatGameOpenUsdt(amount: number): string {
  return amount.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

export function gameOpenClaimDayKey(now = Date.now()): string {
  return utcDayKey(now);
}

export type GameOpenClaimRecord = {
  wallet: string;
  gameId: string;
  utcDay: string;
  campaignId: number;
  amountMicro: number;
  status: "pending" | "paying" | "claimed";
  claimTx: string | null;
  spinTx?: string | null;
  nonce?: number;
  createdAt: number;
  claimedAt: number | null;
};
