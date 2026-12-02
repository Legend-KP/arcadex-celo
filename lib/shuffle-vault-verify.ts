import {
  decodeEventLog,
  getAddress,
  type Address,
  type Hash,
} from "viem";
import { getCeloPublicClient, waitForCeloTransactionReceipt } from "@/lib/celo-public-client";
import {
  SHUFFLE_VAULT_ABI,
  SHUFFLE_VAULT_CONTRACT_ADDRESS,
  isShuffleVaultConfigured,
} from "@/lib/shuffle-vault";

function assertConfigured(): void {
  if (!isShuffleVaultConfigured()) {
    throw new Error("ShuffleVault contract address is not configured.");
  }
}

export async function readVaultShuffleNonce(walletAddress: string): Promise<bigint> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "shuffleNonce",
    args: [getAddress(walletAddress)],
  });
}

export async function readVaultCanEnter(walletAddress: string): Promise<boolean> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "canEnter",
    args: [getAddress(walletAddress)],
  });
}

export async function readVaultHasShuffledToday(
  walletAddress: string
): Promise<boolean> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "hasShuffledToday",
    args: [getAddress(walletAddress)],
  });
}

export async function readVaultEntryFee(): Promise<bigint> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "entryFee",
  });
}

export async function readVaultCampaignId(): Promise<bigint> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "campaignId",
  });
}

export async function readVaultAvailableUSDT(): Promise<bigint> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "availableUSDT",
  });
}

export async function readVaultPendingWin(walletAddress: string): Promise<{
  pending: boolean;
  amount: bigint;
  expiresAt: bigint;
}> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  const [pending, amount, expiresAt] = await publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "getPendingWin",
    args: [getAddress(walletAddress)],
  });
  return { pending, amount, expiresAt };
}

export async function readVaultEntriesOpen(): Promise<boolean> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "entriesOpen",
  });
}

export async function readVaultResultSigner(): Promise<Address> {
  assertConfigured();
  const publicClient = getCeloPublicClient();
  return publicClient.readContract({
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "resultSigner",
  });
}

export interface VerifiedVaultShuffle {
  player: Address;
  campaignId: bigint;
  rewardMode: number;
  rewardTarget: Address;
  rewardAmount: bigint;
  nonce: bigint;
  timestamp: bigint;
  entryFee: bigint;
}

export async function verifyVaultEnterAndShuffleTx(
  walletAddress: string,
  txHash: Hash,
  expectedCampaignId: number
): Promise<VerifiedVaultShuffle> {
  assertConfigured();
  const expectedPlayer = getAddress(walletAddress);
  const receipt = await waitForCeloTransactionReceipt(txHash, {
    timeoutMs: 20_000,
  });

  if (receipt.status !== "success") {
    throw new Error("Shuffle transaction did not succeed.");
  }

  if (
    receipt.to?.toLowerCase() !==
    SHUFFLE_VAULT_CONTRACT_ADDRESS.toLowerCase()
  ) {
    throw new Error("Transaction was not sent to ShuffleVault.");
  }

  let result: VerifiedVaultShuffle | null = null;
  let entryFee = BigInt(0);

  for (const log of receipt.logs) {
    if (
      log.address.toLowerCase() !==
      SHUFFLE_VAULT_CONTRACT_ADDRESS.toLowerCase()
    ) {
      continue;
    }

    try {
      const decoded = decodeEventLog({
        abi: SHUFFLE_VAULT_ABI,
        data: log.data,
        topics: log.topics,
      });

      if (decoded.eventName === "EntryPaid") {
        const args = decoded.args as {
          player: Address;
          amount: bigint;
        };
        if (getAddress(args.player) !== expectedPlayer) {
          throw new Error("Entry fee wallet does not match your account.");
        }
        entryFee = args.amount;
      }

      if (decoded.eventName === "ShuffleResult") {
        const args = decoded.args as {
          player: Address;
          campaignId: bigint;
          rewardMode: number;
          rewardTarget: Address;
          rewardAmount: bigint;
          nonce: bigint;
          timestamp: bigint;
        };

        if (getAddress(args.player) !== expectedPlayer) {
          throw new Error("Shuffle wallet does not match your account.");
        }
        if (Number(args.campaignId) !== expectedCampaignId) {
          throw new Error("Shuffle is for a different campaign.");
        }

        result = {
          player: getAddress(args.player),
          campaignId: args.campaignId,
          rewardMode: Number(args.rewardMode),
          rewardTarget: getAddress(args.rewardTarget),
          rewardAmount: args.rewardAmount,
          nonce: args.nonce,
          timestamp: args.timestamp,
          entryFee,
        };
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes("does not match") ||
          err.message.includes("different campaign"))
      ) {
        throw err;
      }
    }
  }

  if (!result) {
    throw new Error("No ShuffleResult event found in this transaction.");
  }

  result.entryFee = entryFee;
  return result;
}
