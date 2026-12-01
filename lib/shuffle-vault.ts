import type { Address, Abi } from "viem";

/** Deployed ShuffleVault on Celo mainnet (standalone; wire on ui/v2 only). */
export const SHUFFLE_VAULT_CONTRACT_ADDRESS = (
  process.env.NEXT_PUBLIC_SHUFFLE_VAULT_CONTRACT?.trim() ||
  "0x933D11448BE53538b4e8813bbCe0E824620bfE1a"
) as Address;

export const SHUFFLE_VAULT_USDT = (
  "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"
) as Address;

/** Matches constructor default / live vault campaignId. */
export const SHUFFLE_VAULT_CAMPAIGN_ID = Number(
  process.env.SHUFFLE_CAMPAIGN_ID?.trim() ||
    process.env.NEXT_PUBLIC_SHUFFLE_CAMPAIGN_ID?.trim() ||
    "1"
);

export const REWARD_OFFCHAIN = 0;
export const REWARD_USDT = 2;

export function isShuffleVaultConfigured(): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(SHUFFLE_VAULT_CONTRACT_ADDRESS);
}

/**
 * ABI for the deployed ShuffleVault at
 * 0x933D11448BE53538b4e8813bbCe0E824620bfE1a
 */
export const SHUFFLE_VAULT_ABI = [
  {
    inputs: [{ internalType: "address", name: "initialResultSigner", type: "address" }],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  { inputs: [], name: "AlreadyPaused", type: "error" },
  { inputs: [], name: "AlreadyShuffledToday", type: "error" },
  { inputs: [], name: "ClaimPending", type: "error" },
  { inputs: [], name: "ClaimWindowOpen", type: "error" },
  { inputs: [], name: "DailyPayoutCapExceeded", type: "error" },
  { inputs: [], name: "DirectClaimAlreadyUsed", type: "error" },
  { inputs: [], name: "DirectClaimExpired", type: "error" },
  { inputs: [], name: "DirectClaimLimitReached", type: "error" },
  { inputs: [], name: "DirectClaimSignerRequired", type: "error" },
  { inputs: [], name: "EntriesClosed", type: "error" },
  { inputs: [], name: "EntryFeeTooHigh", type: "error" },
  { inputs: [], name: "ExceedsMaxPayout", type: "error" },
  { inputs: [], name: "FeeNotConfigured", type: "error" },
  { inputs: [], name: "InsufficientTreasury", type: "error" },
  { inputs: [], name: "InsufficientWithdrawable", type: "error" },
  { inputs: [], name: "InvalidAuthorization", type: "error" },
  { inputs: [], name: "InvalidCampaign", type: "error" },
  { inputs: [], name: "InvalidClaimWindow", type: "error" },
  { inputs: [], name: "InvalidEntryFee", type: "error" },
  { inputs: [], name: "InvalidLimit", type: "error" },
  { inputs: [], name: "InvalidNonce", type: "error" },
  { inputs: [], name: "InvalidReward", type: "error" },
  { inputs: [], name: "InvalidSignature", type: "error" },
  { inputs: [], name: "NoCelo", type: "error" },
  { inputs: [], name: "NoPendingWin", type: "error" },
  { inputs: [], name: "NotOwner", type: "error" },
  { inputs: [], name: "NotPaused", type: "error" },
  { inputs: [], name: "NotPendingOwner", type: "error" },
  { inputs: [], name: "NothingToExpire", type: "error" },
  { inputs: [], name: "PausedError", type: "error" },
  { inputs: [], name: "ReentrancyGuardReentrantCall", type: "error" },
  { inputs: [], name: "ResultSignerRequired", type: "error" },
  { inputs: [], name: "ShuffleExpired", type: "error" },
  { inputs: [], name: "SignerIsOwner", type: "error" },
  { inputs: [], name: "TransferAmountMismatch", type: "error" },
  { inputs: [], name: "UnknownRewardMode", type: "error" },
  { inputs: [], name: "UseWithdrawUSDT", type: "error" },
  { inputs: [], name: "ZeroAddress", type: "error" },
  { inputs: [], name: "ZeroAmount", type: "error" },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "address", name: "player", type: "address" },
      { indexed: true, internalType: "uint256", name: "day", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "amount", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "timestamp", type: "uint256" },
    ],
    name: "EntryPaid",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "address", name: "player", type: "address" },
      { indexed: false, internalType: "uint256", name: "amount", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "timestamp", type: "uint256" },
    ],
    name: "RewardClaimed",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "address", name: "player", type: "address" },
      { indexed: true, internalType: "uint256", name: "day", type: "uint256" },
      { indexed: true, internalType: "uint256", name: "campaignId", type: "uint256" },
      { indexed: false, internalType: "uint8", name: "rewardMode", type: "uint8" },
      { indexed: false, internalType: "address", name: "rewardTarget", type: "address" },
      { indexed: false, internalType: "uint256", name: "rewardAmount", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "nonce", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "timestamp", type: "uint256" },
    ],
    name: "ShuffleResult",
    type: "event",
  },
  {
    inputs: [],
    name: "availableUSDT",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "campaignId",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "player", type: "address" }],
    name: "canEnter",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "claim",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "uint256", name: "signedCampaignId", type: "uint256" },
      { internalType: "uint8", name: "rewardMode", type: "uint8" },
      { internalType: "address", name: "rewardTarget", type: "address" },
      { internalType: "uint256", name: "rewardAmount", type: "uint256" },
      { internalType: "uint256", name: "nonce", type: "uint256" },
      { internalType: "uint256", name: "deadline", type: "uint256" },
      { internalType: "uint256", name: "maxEntryFee", type: "uint256" },
      { internalType: "bytes", name: "signature", type: "bytes" },
      { internalType: "uint256", name: "validAfter", type: "uint256" },
      { internalType: "uint256", name: "validBefore", type: "uint256" },
      { internalType: "bytes32", name: "authNonce", type: "bytes32" },
      { internalType: "uint8", name: "v", type: "uint8" },
      { internalType: "bytes32", name: "r", type: "bytes32" },
      { internalType: "bytes32", name: "s", type: "bytes32" },
    ],
    name: "enterAndShuffle",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "entriesOpen",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "entryFee",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "player", type: "address" }],
    name: "getPendingWin",
    outputs: [
      { internalType: "bool", name: "pending", type: "bool" },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "uint256", name: "expiresAt", type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "player", type: "address" }],
    name: "hasShuffledToday",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "resultSigner",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "player", type: "address" }],
    name: "shuffleNonce",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "shufflePayoutToday",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const satisfies Abi;
