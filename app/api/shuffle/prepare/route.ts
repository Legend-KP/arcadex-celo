import { NextResponse } from "next/server";
import { getAddress, type Address, type Hex } from "viem";
import {
  REWARD_USDT,
  isShuffleVaultConfigured,
} from "@/lib/shuffle-vault";
import {
  readVaultAvailableUSDT,
  readVaultCanEnter,
  readVaultCampaignId,
  readVaultEntryFee,
  readVaultEntriesOpen,
  readVaultHasShuffledToday,
  readVaultPendingWin,
  readVaultResultSigner,
  readVaultShuffleNonce,
} from "@/lib/shuffle-vault-verify";
import { DEFAULT_SHUFFLE_CAMPAIGN_ID } from "@/lib/daily-play-mode";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import {
  bindShufflePendingDevice,
  getShufflePending,
  getShuffleUsdtBudgetRemainingMicro,
  reserveShuffleUsdtBudget,
  saveShufflePending,
  shuffleUsdtReservationKey,
  type ShufflePendingRecord,
} from "@/lib/player-backend";
import { ensureDeviceBinding, withDeviceCookie } from "@/lib/device-binding";
import {
  getShuffleTheaterCards,
  microToUsdt,
  outcomeToOnChainReward,
  pickShuffleOutcome,
  usdtToMicro,
} from "@/lib/shuffle-outcomes";
import { getSpinSignerAddress, signShuffleSpin } from "@/lib/shuffle-sign";
import { isWalletAddress, normalizeWalletAddress } from "@/lib/wallet-address";

export const dynamic = "force-dynamic";

const SIGNATURE_TTL_SEC = 10 * 60;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`shuffle-prepare:${ip}`, 30, 60_000))) {
    return rateLimitResponse();
  }

  try {
    if (!isShuffleVaultConfigured()) {
      return NextResponse.json(
        { error: "ShuffleVault is not configured.", code: "NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      walletAddress?: string;
      campaignId?: number;
    };

    const rawWallet = body.walletAddress?.trim() ?? "";
    const requestedCampaignId =
      typeof body.campaignId === "number" && Number.isFinite(body.campaignId)
        ? body.campaignId
        : DEFAULT_SHUFFLE_CAMPAIGN_ID;

    if (!rawWallet || !isWalletAddress(rawWallet)) {
      return NextResponse.json(
        { error: "walletAddress is required.", code: "NO_WALLET" },
        { status: 400 }
      );
    }

    const wallet = normalizeWalletAddress(rawWallet);
    if (!(await checkRateLimit(`shuffle-prepare-wallet:${wallet}`, 12, 60_000))) {
      return rateLimitResponse();
    }

    const { deviceHash, setCookie } = await ensureDeviceBinding(
      request,
      wallet
    );

    const [onChainCampaignId, entriesOpen, resultSigner, entryFee, canEnter, shuffledToday] =
      await Promise.all([
        readVaultCampaignId(),
        readVaultEntriesOpen(),
        readVaultResultSigner(),
        readVaultEntryFee(),
        readVaultCanEnter(wallet),
        readVaultHasShuffledToday(wallet),
      ]);

    const campaignId = Number(onChainCampaignId);
    if (requestedCampaignId !== campaignId) {
      return NextResponse.json(
        {
          error: `Active vault campaign is ${campaignId}.`,
          code: "WRONG_CAMPAIGN",
          campaignId,
        },
        { status: 400 }
      );
    }

    if (!entriesOpen || entryFee === BigInt(0)) {
      return NextResponse.json(
        {
          error: "Shuffle entries are not open yet.",
          code: "ENTRIES_CLOSED",
        },
        { status: 503 }
      );
    }

    let serverSigner: Address;
    try {
      serverSigner = getSpinSignerAddress();
    } catch {
      return NextResponse.json(
        {
          error:
            "Shuffle signing key is not configured. Set SHUFFLE_VAULT_RESULT_PRIVATE_KEY to the vault resultSigner key.",
          code: "SIGNER_MISSING",
          resultSigner,
        },
        { status: 503 }
      );
    }

    if (
      resultSigner === "0x0000000000000000000000000000000000000000" ||
      resultSigner.toLowerCase() !== serverSigner.toLowerCase()
    ) {
      return NextResponse.json(
        {
          error:
            "Server signing key does not match vault resultSigner. Set SHUFFLE_VAULT_RESULT_PRIVATE_KEY to the key for the on-chain resultSigner (or call setResultSigner).",
          code: "SIGNER_MISMATCH",
          resultSigner,
          serverSigner,
        },
        { status: 503 }
      );
    }

    // On-chain canEnter already enforces maxEntriesPerUtcDay + pending-win rules.
    // Do not also require !hasShuffledToday (that is true after the first entry).
    if (!canEnter) {
      return NextResponse.json(
        {
          error: shuffledToday
            ? "Daily shuffle limit reached for this wallet. Come back after 00:00 UTC."
            : "Cannot enter shuffle right now (claim pending win or entries closed).",
          code: "TOO_SOON",
        },
        { status: 409 }
      );
    }

    const pendingWin = await readVaultPendingWin(wallet);
    const nonceBig = await readVaultShuffleNonce(wallet);
    const nonce = Number(nonceBig);

    const existing = await getShufflePending(wallet, campaignId, nonce);
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      existing &&
      !existing.consumedAt &&
      existing.deadline > nowSec + 30 &&
      existing.signature
    ) {
      if (existing.deviceHash !== deviceHash) {
        await bindShufflePendingDevice(wallet, campaignId, nonce, deviceHash);
      }
      return withDeviceCookie(
        NextResponse.json(
          formatPrepareResponse(existing, entryFee.toString())
        ),
        setCookie
      );
    }

    const remainingMicro = await getShuffleUsdtBudgetRemainingMicro();
    const availableOnChain = await readVaultAvailableUSDT();
    const remainingUsdt = Math.min(
      microToUsdt(remainingMicro),
      Number(availableOnChain) / 1e6
    );

    let outcome = pickShuffleOutcome({ remainingUsdt });

    // Never sign a second USDT win while one is still claimable.
    if (pendingWin.pending && outcome.type === "usdt") {
      outcome = pickShuffleOutcome({ remainingUsdt: 0 });
    }

    const reservationKey = shuffleUsdtReservationKey(wallet, campaignId, nonce);
    const deadline = BigInt(nowSec + SIGNATURE_TTL_SEC);

    if (outcome.type === "usdt" && outcome.amount != null) {
      const amountMicro = usdtToMicro(outcome.amount);
      if (BigInt(amountMicro) > availableOnChain) {
        outcome = pickShuffleOutcome({ remainingUsdt: 0 });
      } else {
        const reserved = await reserveShuffleUsdtBudget({
          amountMicro,
          reservationKey,
          expiresAtMs: Number(deadline) * 1000,
        });

        if (!reserved.ok) {
          outcome = pickShuffleOutcome({ remainingUsdt: 0 });
        }
      }
    }

    const onChain = outcomeToOnChainReward(outcome);
    if (onChain.rewardMode === REWARD_USDT && pendingWin.pending) {
      outcome = pickShuffleOutcome({ remainingUsdt: 0 });
      Object.assign(onChain, outcomeToOnChainReward(outcome));
    }

    const player = getAddress(wallet) as Address;

    const signature = await signShuffleSpin({
      player,
      campaignId,
      rewardMode: onChain.rewardMode,
      rewardTarget: onChain.rewardTarget,
      rewardAmount: onChain.rewardAmount,
      nonce: nonceBig,
      deadline,
    });

    const record: ShufflePendingRecord = {
      wallet,
      campaignId,
      nonce,
      outcomeId: outcome.id,
      outcomeType: outcome.type,
      displayAmount: outcome.amount,
      rewardMode: onChain.rewardMode,
      rewardTarget: onChain.rewardTarget,
      rewardAmount: onChain.rewardAmount.toString(),
      deadline: Number(deadline),
      signature,
      createdAt: Date.now(),
      deviceHash,
    };

    await saveShufflePending(record);

    return withDeviceCookie(
      NextResponse.json(formatPrepareResponse(record, entryFee.toString())),
      setCookie
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to prepare shuffle.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function formatPrepareResponse(record: ShufflePendingRecord, entryFee: string) {
  return {
    ok: true,
    campaignId: record.campaignId,
    nonce: record.nonce,
    deadline: record.deadline,
    signature: record.signature as Hex,
    rewardMode: record.rewardMode,
    rewardTarget: record.rewardTarget,
    rewardAmount: record.rewardAmount,
    entryFee,
    outcome: {
      id: record.outcomeId,
      type: record.outcomeType,
      amount: record.displayAmount,
    },
    theater: getShuffleTheaterCards(),
  };
}
