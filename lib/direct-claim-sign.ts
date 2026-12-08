import {
  type Address,
  type Hex,
  hashTypedData,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT } from "@/lib/game-open-direct-claim";

const DIRECT_CLAIM_TYPES = {
  DirectClaim: [
    { name: "player", type: "address" },
    { name: "token", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "claimId", type: "bytes32" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

function getDirectClaimSignerPrivateKey(): Hex {
  const raw =
    process.env.DIRECT_CLAIM_PRIVATE_KEY?.trim() ||
    process.env.DIRECT_CLAIM_SIGNER_PRIVATE_KEY?.trim() ||
    "";
  if (!raw) {
    throw new Error(
      "DIRECT_CLAIM_PRIVATE_KEY is not configured (must match on-chain directClaimSigner)."
    );
  }
  const normalized = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error("DIRECT_CLAIM_PRIVATE_KEY is not a valid private key.");
  }
  return normalized as Hex;
}

export function getDirectClaimSignerAddress(): Address {
  return privateKeyToAccount(getDirectClaimSignerPrivateKey()).address;
}

function directClaimDomain(verifyingContract: Address) {
  return {
    name: "ArcadeXRewards",
    version: "1",
    chainId: celo.id,
    verifyingContract,
  } as const;
}

export async function signDirectClaim(params: {
  player: Address;
  token: Address;
  amount: bigint;
  claimId: Hex;
  deadline: bigint;
  verifyingContract?: Address;
}): Promise<Hex> {
  const account = privateKeyToAccount(getDirectClaimSignerPrivateKey());
  const verifyingContract =
    params.verifyingContract ?? ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT;

  return account.signTypedData({
    domain: directClaimDomain(verifyingContract),
    types: DIRECT_CLAIM_TYPES,
    primaryType: "DirectClaim",
    message: {
      player: params.player,
      token: params.token,
      amount: params.amount,
      claimId: params.claimId,
      deadline: params.deadline,
    },
  });
}

export function hashDirectClaim(params: {
  player: Address;
  token: Address;
  amount: bigint;
  claimId: Hex;
  deadline: bigint;
  verifyingContract?: Address;
}): Hex {
  const verifyingContract =
    params.verifyingContract ?? ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT;
  return hashTypedData({
    domain: directClaimDomain(verifyingContract),
    types: DIRECT_CLAIM_TYPES,
    primaryType: "DirectClaim",
    message: {
      player: params.player,
      token: params.token,
      amount: params.amount,
      claimId: params.claimId,
      deadline: params.deadline,
    },
  });
}
