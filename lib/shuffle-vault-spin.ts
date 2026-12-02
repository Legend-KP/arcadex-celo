"use client";

import {
  type Address,
  type Hash,
  type Hex,
  parseSignature,
  toHex,
} from "viem";
import { celo } from "viem/chains";
import { waitForCeloTransactionReceipt } from "@/lib/celo-public-client";
import { createMiniPayWalletClient } from "@/lib/minipay";
import {
  SHUFFLE_VAULT_ABI,
  SHUFFLE_VAULT_CONTRACT_ADDRESS,
  SHUFFLE_VAULT_USDT,
  isShuffleVaultConfigured,
} from "@/lib/shuffle-vault";

const RECEIVE_WITH_AUTHORIZATION_TYPES = {
  ReceiveWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

function randomAuthNonce(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Sign Celo USDT EIP-3009 ReceiveWithAuthorization for the vault entry fee,
 * then call enterAndShuffle in one MiniPay transaction.
 */
export async function enterAndShuffleOnVault(opts: {
  campaignId: number;
  rewardMode: number;
  rewardTarget: Address;
  rewardAmount: bigint;
  nonce: bigint;
  deadline: bigint;
  signature: Hex;
  entryFee: bigint;
  maxEntryFee?: bigint;
}): Promise<{ txHash: Hash }> {
  if (!isShuffleVaultConfigured()) {
    throw new Error("ShuffleVault is not configured yet.");
  }
  if (opts.entryFee <= BigInt(0)) {
    throw new Error("Shuffle entry fee is not configured on-chain yet.");
  }

  const walletClient = createMiniPayWalletClient();
  if (!walletClient) {
    throw new Error("Open ArcadeX inside MiniPay to shuffle.");
  }

  const [account] = await walletClient.getAddresses();
  if (!account) {
    throw new Error("No wallet account available.");
  }

  const validAfter = BigInt(0);
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + 15 * 60);
  const authNonce = randomAuthNonce();
  const maxEntryFee = opts.maxEntryFee ?? opts.entryFee;

  const authSig = await walletClient.signTypedData({
    account,
    domain: {
      name: "Tether USD",
      version: "1",
      chainId: celo.id,
      verifyingContract: SHUFFLE_VAULT_USDT,
    },
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization",
    message: {
      from: account,
      to: SHUFFLE_VAULT_CONTRACT_ADDRESS,
      value: opts.entryFee,
      validAfter,
      validBefore,
      nonce: authNonce,
    },
  });

  const parsed = parseSignature(authSig);
  const v = Number(parsed.v);
  const r = parsed.r;
  const s = parsed.s;

  const hash = await walletClient.writeContract({
    account,
    chain: celo,
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "enterAndShuffle",
    args: [
      BigInt(opts.campaignId),
      opts.rewardMode,
      opts.rewardTarget,
      opts.rewardAmount,
      opts.nonce,
      opts.deadline,
      maxEntryFee,
      opts.signature,
      validAfter,
      validBefore,
      authNonce,
      v,
      r,
      s,
    ],
  });

  try {
    const receipt = await waitForCeloTransactionReceipt(hash);
    if (receipt.status !== "success") {
      throw new Error("Shuffle transaction failed.");
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("Shuffle transaction failed.")
    ) {
      throw err;
    }
    // Submitted — sync re-verifies on the server.
  }

  return { txHash: hash };
}

export async function claimVaultRewardOnChain(): Promise<{ txHash: Hash }> {
  if (!isShuffleVaultConfigured()) {
    throw new Error("ShuffleVault is not configured yet.");
  }

  const walletClient = createMiniPayWalletClient();
  if (!walletClient) {
    throw new Error("Open ArcadeX inside MiniPay to claim.");
  }

  const [account] = await walletClient.getAddresses();
  if (!account) {
    throw new Error("No wallet account available.");
  }

  const hash = await walletClient.writeContract({
    account,
    chain: celo,
    address: SHUFFLE_VAULT_CONTRACT_ADDRESS,
    abi: SHUFFLE_VAULT_ABI,
    functionName: "claim",
    args: [],
  });

  const receipt = await waitForCeloTransactionReceipt(hash);
  if (receipt.status !== "success") {
    throw new Error("Claim transaction failed.");
  }

  return { txHash: hash };
}
