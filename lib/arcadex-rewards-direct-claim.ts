"use client";

import type { Address, Hash, Hex } from "viem";
import { celo } from "viem/chains";
import { getAttributionSuffix } from "@/lib/attribution";
import {
  formatChainError,
  getCeloPublicClient,
  waitForCeloTransactionReceipt,
} from "@/lib/celo-public-client";
import { createMiniPayWalletClient } from "@/lib/minipay";
import { ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT } from "@/lib/game-open-direct-claim";

const CLAIM_DIRECT_ABI = [
  {
    type: "function",
    name: "claimDirect",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "claimId", type: "bytes32" },
      { name: "deadline", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
] as const;

export async function claimDirectOnChain(opts: {
  token: Address;
  amount: bigint;
  claimId: Hex;
  deadline: bigint;
  signature: Hex;
  contractAddress?: Address;
}): Promise<{ txHash: Hash }> {
  const walletClient = createMiniPayWalletClient();
  if (!walletClient) {
    throw new Error("Open ArcadeX inside MiniPay to claim.");
  }

  const [account] = await walletClient.getAddresses();
  if (!account) {
    throw new Error("No wallet account available.");
  }

  const address = opts.contractAddress ?? ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT;
  const args = [
    opts.token,
    opts.amount,
    opts.claimId,
    opts.deadline,
    opts.signature,
  ] as const;

  try {
    await getCeloPublicClient().simulateContract({
      account,
      address,
      abi: CLAIM_DIRECT_ABI,
      functionName: "claimDirect",
      args,
    });
  } catch (err) {
    throw new Error(formatChainError(err));
  }

  const hash = await walletClient.writeContract({
    account,
    chain: celo,
    address,
    abi: CLAIM_DIRECT_ABI,
    functionName: "claimDirect",
    args,
    dataSuffix: getAttributionSuffix(),
  });

  try {
    const receipt = await waitForCeloTransactionReceipt(hash);
    if (receipt.status !== "success") {
      throw new Error("Direct claim transaction failed.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("Direct claim")) throw err;
    throw new Error(formatChainError(err));
  }

  return { txHash: hash };
}
