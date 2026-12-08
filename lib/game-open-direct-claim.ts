/**
 * Water Pour game-open payout via ArcadeXRewards.claimDirect (no spin).
 * Eligibility stays off-chain; contract only verifies the EIP-712 voucher and pays.
 */

import {
  encodePacked,
  keccak256,
  type Address,
  type Hex,
} from "viem";
import { slugifyGameName } from "@/lib/game-assets";
import { gameOpenClaimDayKey } from "@/lib/game-open-claim";

/** Deployed claimDirect-capable ArcadeXRewards (Celo). */
export const ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT = (
  process.env.NEXT_PUBLIC_ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT?.trim() ||
  "0x67758F1423bfA0D66FDbe79F6102ED06Ad93F75a"
) as Address;

/** Celo USDT (6 decimals). */
export const DIRECT_CLAIM_USDT =
  "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address;

/** Water Pour on-chain payout: 0.03 USDT = 30_000 (6 decimals). */
export const WATER_POUR_DIRECT_CLAIM_USDT = 0.03;
export const WATER_POUR_DIRECT_CLAIM_AMOUNT = BigInt(30_000);

const WATER_POUR_SLUGS = new Set(["water-pour", "waterpour", "water"]);

export function isWaterPourGame(gameId: string, gameName?: string): boolean {
  const id = gameId.trim().toLowerCase();
  if (WATER_POUR_SLUGS.has(id) || id.includes("water-pour") || id.includes("waterpour")) {
    return true;
  }
  const nameSlug = slugifyGameName(gameName ?? "");
  return WATER_POUR_SLUGS.has(nameSlug) || nameSlug.includes("water-pour");
}

/**
 * Stable per-wallet-day voucher id (backend-derived; not an on-chain registry).
 * claimId = keccak256(abi.encodePacked("game-open", "water-pour", utcDay))
 */
export function waterPourDirectClaimId(utcDay = gameOpenClaimDayKey()): Hex {
  return keccak256(
    encodePacked(
      ["string", "string", "string"],
      ["game-open", "water-pour", utcDay]
    )
  );
}
