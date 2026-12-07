import { randomInt } from "crypto";
import {
  REWARD_OFFCHAIN,
  REWARD_USDT,
  SHUFFLE_VAULT_USDT,
} from "@/lib/shuffle-vault";

/** USDT on Celo uses 6 decimals. */
export const USDT_DECIMALS = 6;

/**
 * Hard daily USDT spend ceiling (human units).
 * Spec §4 example: ~$40 expected out per 1k entries — default leaves headroom.
 */
export const SHUFFLE_DAILY_USDT_BUDGET = Number(
  process.env.SHUFFLE_DAILY_USDT_BUDGET?.trim() || "50"
);

/** Integer micro-USDT (6 decimals) helpers for budget math. */
export function usdtToMicro(amount: number): number {
  return Math.round(amount * 10 ** USDT_DECIMALS);
}

export function microToUsdt(micro: number): number {
  return micro / 10 ** USDT_DECIMALS;
}

export const SHUFFLE_DAILY_USDT_BUDGET_MICRO = usdtToMicro(
  SHUFFLE_DAILY_USDT_BUDGET
);

export type ShuffleOutcomeType = "usdt" | "spark" | "none";

export interface ShuffleOutcomeDef {
  id: string;
  type: ShuffleOutcomeType;
  /** Display amount for USDT (human units). */
  amount: number | null;
  /** Relative integer weight (sum = SHUFFLE_WEIGHT_TOTAL). */
  weight: number;
  label: string;
  sub: string;
  glyph: string;
  rarity: "legendary" | "rare" | "uncommon" | "spark" | "none";
}

/**
 * Paid ShuffleVault odds (weights sum to 200).
 * USDT 0.40 / 0.20 / 0.1 → 5% / 10% / 15%; Spark 40%; BLNT 30%.
 */
export const SHUFFLE_WEIGHT_TOTAL = 200;

/**
 * Server-only odds table. Client may mirror labels for theater, but never
 * trust a client-supplied outcome.
 */
export const SHUFFLE_OUTCOMES: ShuffleOutcomeDef[] = [
  {
    id: "usdt_040",
    type: "usdt",
    amount: 0.4,
    weight: 10, // 10/200 = 5%
    label: "0.40 USDT",
    sub: "Jackpot",
    glyph: "Ⓤ",
    rarity: "legendary",
  },
  {
    id: "usdt_020",
    type: "usdt",
    amount: 0.2,
    weight: 20, // 20/200 = 10%
    label: "0.20 USDT",
    sub: "Big win",
    glyph: "Ⓤ",
    rarity: "rare",
  },
  {
    id: "usdt_010",
    type: "usdt",
    amount: 0.1,
    weight: 30, // 30/200 = 15%
    label: "0.1 USDT",
    sub: "Cash prize",
    glyph: "Ⓤ",
    rarity: "uncommon",
  },
  {
    id: "spark1",
    type: "spark",
    amount: null,
    weight: 40, // 40/200 = 20%
    label: "Infinite Spark",
    sub: "Unlimited plays · 24h",
    glyph: "⚡",
    rarity: "spark",
  },
  {
    id: "spark2",
    type: "spark",
    amount: null,
    weight: 40, // 40/200 = 20% (combined Spark = 40%)
    label: "Infinite Spark",
    sub: "Unlimited plays · 24h",
    glyph: "⚡",
    rarity: "spark",
  },
  {
    id: "blnt1",
    type: "none",
    amount: null,
    weight: 30, // 30/200 = 15%
    label: "Better luck next time",
    sub: "Try again tomorrow",
    glyph: "✦",
    rarity: "none",
  },
  {
    id: "blnt2",
    type: "none",
    amount: null,
    weight: 30, // 30/200 = 15% (combined BLNT = 30%)
    label: "Better luck next time",
    sub: "So close!",
    glyph: "✦",
    rarity: "none",
  },
];

export function usdtToBaseUnits(amount: number): bigint {
  return BigInt(usdtToMicro(amount));
}

export function secureWeightedPick(
  outcomes: ShuffleOutcomeDef[] = SHUFFLE_OUTCOMES
): ShuffleOutcomeDef {
  if (outcomes.length === 0) {
    throw new Error("No shuffle outcomes available.");
  }
  const total = outcomes.reduce((a, o) => a + o.weight, 0);
  if (total <= 0) {
    throw new Error("Shuffle outcome weights must be positive.");
  }
  const roll = randomInt(0, total);
  let cursor = 0;
  for (let i = 0; i < outcomes.length; i++) {
    cursor += outcomes[i].weight;
    if (roll < cursor) return outcomes[i];
  }
  return outcomes[outcomes.length - 1];
}

/**
 * Pick an outcome. USDT prizes that cannot fit in the remaining daily budget
 * are excluded so more users can still win smaller amounts within the cap.
 */
export function pickShuffleOutcome(opts: {
  /** Remaining daily USDT budget in human units. */
  remainingUsdt: number;
}): ShuffleOutcomeDef {
  const remainingMicro = usdtToMicro(opts.remainingUsdt);
  const pool = SHUFFLE_OUTCOMES.filter((o) => {
    if (o.type !== "usdt") return true;
    if (o.amount == null) return false;
    return usdtToMicro(o.amount) <= remainingMicro;
  });
  return secureWeightedPick(
    pool.length > 0 ? pool : SHUFFLE_OUTCOMES.filter((o) => o.type !== "usdt")
  );
}

export function outcomeToOnChainReward(outcome: ShuffleOutcomeDef): {
  rewardMode: number;
  rewardTarget: `0x${string}`;
  rewardAmount: bigint;
} {
  if (outcome.type === "usdt" && outcome.amount != null) {
    return {
      rewardMode: REWARD_USDT,
      rewardTarget: SHUFFLE_VAULT_USDT,
      rewardAmount: usdtToBaseUnits(outcome.amount),
    };
  }
  return {
    rewardMode: REWARD_OFFCHAIN,
    rewardTarget: "0x0000000000000000000000000000000000000000",
    rewardAmount: BigInt(0),
  };
}

/** Public labels for the theater grid (no weights). */
export function getShuffleTheaterCards() {
  return SHUFFLE_OUTCOMES.map(
    ({ id, type, amount, label, sub, glyph, rarity }) => ({
      id,
      type,
      amount,
      label,
      sub,
      glyph,
      rarity,
    })
  );
}
