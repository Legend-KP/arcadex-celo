"use client";

import {
  encodeFunctionData,
  getAddress,
  toHex,
  type Address,
  type Hash,
  type Hex,
} from "viem";
import { celo } from "viem/chains";
import {
  appendAttributionSuffix,
  getAttributionSuffix,
} from "@/lib/attribution";
import {
  formatChainError,
  getCeloFeeCurrencyGasPrice,
  getCeloPublicClient,
  getCeloTransactionCount,
  resetCeloPublicClient,
  waitForCeloTransactionReceipt,
} from "@/lib/celo-public-client";
import { ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT } from "@/lib/game-open-direct-claim";
import {
  createMiniPayWalletClient,
  getInjectedProvider,
} from "@/lib/minipay";
import { CELO_USDT_FEE_CURRENCY } from "@/lib/spark-refill";

/**
 * claimDirect does ECDSA recover + ERC-20 transfer. Fixed gas skips MiniPay
 * eth_estimateGas, which often returns "An RPC error occurred" for new
 * contracts / CIP-64 feeCurrency probes in the MiniPay webview.
 */
const CLAIM_DIRECT_GAS_LIMIT = BigInt(350_000);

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
  { type: "error", name: "DirectClaimAlreadyUsed" },
  { type: "error", name: "DirectClaimExpired" },
  { type: "error", name: "DirectClaimSignerRequired" },
  { type: "error", name: "InvalidDirectClaimSignature" },
  { type: "error", name: "ExceedsMaxPayout" },
  { type: "error", name: "DailyPayoutCapExceeded" },
  { type: "error", name: "InsufficientTreasury" },
  { type: "error", name: "SignatureAlreadyUsed" },
  { type: "error", name: "PausedError" },
  { type: "error", name: "ZeroAddress" },
  { type: "error", name: "ZeroAmount" },
  { type: "error", name: "InvalidClaimId" },
  { type: "error", name: "Reentrancy" },
] as const;

function friendlyDirectClaimError(error: unknown): string {
  const text = formatChainError(error);
  const lower = text.toLowerCase();
  if (lower.includes("directclaimalreadyused")) {
    return "You already claimed today's Water Pour reward.";
  }
  if (lower.includes("directclaimexpired") || lower.includes("signaturealreadyused")) {
    return "This claim expired. Close and try again.";
  }
  if (
    lower.includes("invaliddirectclaimsignature") ||
    lower.includes("directclaimsignerrequired")
  ) {
    return "This claim could not be verified. Close and try again.";
  }
  if (lower.includes("exceedsmaxpayout") || lower.includes("insufficienttreasury")) {
    return "The prize pool can't cover this reward right now.";
  }
  if (lower.includes("dailypayoutcapexceeded")) {
    return "Today's direct-claim budget is used up. Try again tomorrow.";
  }
  if (lower.includes("paused")) {
    return "Claims are paused right now. Try again later.";
  }
  if (
    lower.includes("rpc error") ||
    lower.includes("unknown rpc") ||
    lower.includes("rpc request failed")
  ) {
    return "MiniPay could not prepare the claim. Close and try again.";
  }
  return text;
}

async function getClaimGasPrice(): Promise<bigint> {
  try {
    // CIP-64 USDT fee-currency price from public RPC (never MiniPay).
    return await getCeloFeeCurrencyGasPrice(CELO_USDT_FEE_CURRENCY);
  } catch {
    resetCeloPublicClient();
    return getCeloPublicClient().getGasPrice();
  }
}

async function simulateClaimDirect(opts: {
  account: Address;
  address: Address;
  args: readonly [Address, bigint, Hex, bigint, Hex];
}): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) resetCeloPublicClient();
    try {
      await getCeloPublicClient().simulateContract({
        account: opts.account,
        address: opts.address,
        abi: CLAIM_DIRECT_ABI,
        functionName: "claimDirect",
        args: opts.args,
      });
      return;
    } catch (err) {
      lastError = err;
      const msg = formatChainError(err).toLowerCase();
      const transient =
        msg.includes("network") ||
        msg.includes("timeout") ||
        msg.includes("rpc request failed") ||
        msg.includes("could not reach");
      if (!transient) throw new Error(friendlyDirectClaimError(err));
    }
  }
  throw new Error(friendlyDirectClaimError(lastError));
}

async function sendClaimViaMiniPayProvider(opts: {
  account: Address;
  to: Address;
  data: Hex;
  gasPrice: bigint;
  nonce: number;
}): Promise<Hash> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error("Open ArcadeX inside MiniPay to claim.");
  }

  const txHash = await provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: opts.account,
        to: opts.to,
        data: opts.data,
        value: "0x0",
        gas: toHex(CLAIM_DIRECT_GAS_LIMIT),
        gasPrice: toHex(opts.gasPrice),
        nonce: toHex(opts.nonce),
        // CIP-64: pay gas in USDT when MiniPay supports it.
        feeCurrency: CELO_USDT_FEE_CURRENCY,
      } as never,
    ],
  });

  if (typeof txHash !== "string" || !txHash.startsWith("0x")) {
    throw new Error("MiniPay did not return a transaction hash.");
  }
  return txHash as Hash;
}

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

  const [rawAccount] = await walletClient.getAddresses();
  if (!rawAccount) {
    throw new Error("No wallet account available.");
  }
  const account = getAddress(rawAccount);

  const address = getAddress(
    opts.contractAddress ?? ARCADEX_REWARDS_DIRECT_CLAIM_CONTRACT
  );
  const args = [
    getAddress(opts.token),
    opts.amount,
    opts.claimId,
    opts.deadline,
    opts.signature,
  ] as const;

  // Validate on public RPC (not MiniPay) so reverts decode cleanly.
  await simulateClaimDirect({ account, address, args });

  const data = appendAttributionSuffix(
    encodeFunctionData({
      abi: CLAIM_DIRECT_ABI,
      functionName: "claimDirect",
      args,
    })
  );

  const [gasPrice, nonce] = await Promise.all([
    getClaimGasPrice(),
    getCeloTransactionCount(account),
  ]);

  let hash: Hash;
  try {
    // Prefill gas/price/nonce so MiniPay never runs eth_estimateGas.
    hash = await sendClaimViaMiniPayProvider({
      account,
      to: address,
      data,
      gasPrice,
      nonce,
    });
  } catch (providerErr) {
    const msg = formatChainError(providerErr).toLowerCase();
    if (
      msg.includes("user rejected") ||
      msg.includes("user denied") ||
      msg.includes("rejected the request")
    ) {
      throw new Error("Claim cancelled in MiniPay.");
    }

    try {
      hash = await walletClient.writeContract({
        account,
        chain: celo,
        address,
        abi: CLAIM_DIRECT_ABI,
        functionName: "claimDirect",
        args,
        gas: CLAIM_DIRECT_GAS_LIMIT,
        gasPrice,
        nonce,
        dataSuffix: getAttributionSuffix(),
      });
    } catch (writeErr) {
      throw new Error(friendlyDirectClaimError(writeErr ?? providerErr));
    }
  }

  try {
    const receipt = await waitForCeloTransactionReceipt(hash);
    if (receipt.status !== "success") {
      throw new Error("Direct claim transaction failed.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("Direct claim")) throw err;
    // Submitted — status sync re-checks directClaimUsed on-chain.
  }

  return { txHash: hash };
}
