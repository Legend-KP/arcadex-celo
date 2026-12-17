"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Game, gameHasLeaderboard, gameHasContestLive, gameIsLive, gameIsTest } from "@/types";
import ClaimConfetti from "@/components/ClaimConfetti";
import GameClient from "@/components/GameClient";
import GameMenu from "@/components/GameMenu";
import Leaderboard, { type LeaderboardMode } from "@/components/Leaderboard";
import LoadingScreen from "@/components/LoadingScreen";
import NoSparksModal from "@/components/NoSparksModal";
import { usePlayerProfile } from "@/components/PlayerProfileProvider";
import { useSparks } from "@/components/SparkProvider";
import {
  getGameTutorialSeenKey,
  loadGameTutorialImage,
  loadPrimaryGameMenuImage,
  preloadGameMenuAssets,
} from "@/lib/game-assets";
import {
  isArcadeXTxHubConfigured,
  playPurpose,
  signInOnChain,
} from "@/lib/arcadex-tx-hub";
import { formatChainError } from "@/lib/celo-public-client";
import { isGameOpenClaimEnabled } from "@/lib/feature-flags";
import { gameOpensWithTxHubOnly } from "@/lib/game-open-direct-claim";
import { formatGameOpenUsdt, GAME_OPEN_CLAIM_USDT } from "@/lib/game-open-claim";
import {
  claimGameOpenReward,
  claimPendingGameOpenReward,
  fetchGameOpenClaimStatus,
  fetchWonRewardPending,
} from "@/lib/game-open-claim-client";
import { ensureWalletSession } from "@/lib/walletAuth";
import { recordRecentPlayed } from "@/lib/recent-played";
import {
  isTestGameUnlocked,
  unlockTestGame,
  verifyTestGamePassword,
} from "@/lib/test-game-access";
import { hasValidWalletSession } from "@/lib/wallet-session-client";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";

export default function GamePageClient() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { walletAddress } = usePlayerProfile();
  const { sparks, spendForGame } = useSparks();
  const [game, setGame] = useState<Game | null>(null);
  const [menuImageSrc, setMenuImageSrc] = useState<string | null>(null);
  const [tutorialImageSrc, setTutorialImageSrc] = useState<string | null>(null);
  const [menuReady, setMenuReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [lbOpen, setLbOpen] = useState(false);
  const [lbMode, setLbMode] = useState<LeaderboardMode>("default");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [sparkError, setSparkError] = useState("");
  const [noSparksOpen, setNoSparksOpen] = useState(false);
  const [testUnlocked, setTestUnlocked] = useState(false);
  const [testPassword, setTestPassword] = useState("");
  const [testPwError, setTestPwError] = useState("");
  const [showTestPw, setShowTestPw] = useState(false);
  const [needsClaim, setNeedsClaim] = useState(false);
  const [pendingCampaignId, setPendingCampaignId] = useState<number | null>(
    null
  );
  const [claimAmountLabel, setClaimAmountLabel] = useState(
    `${formatGameOpenUsdt(GAME_OPEN_CLAIM_USDT)} USDT`
  );
  const [claimStatusLoaded, setClaimStatusLoaded] = useState(
    !isGameOpenClaimEnabled()
  );
  const [showConfetti, setShowConfetti] = useState(false);
  // Menu and the live iframe are position:fixed and cover the screen.
  // Password, coming soon, and the loading screen stay scrollable.
  const fixedPlayLayer =
    started ||
    Boolean(
      game && gameIsLive(game) && testUnlocked && menuReady && !loading
    );
  useBodyScrollLock(fixedPlayLayer);

  useEffect(() => {
    let cancelled = false;

    async function loadGame() {
      setLoading(true);
      setMenuReady(false);
      setMenuImageSrc(null);
      setTutorialImageSrc(null);
      setError("");
      setTestUnlocked(false);
      setTestPassword("");
      setTestPwError("");

      try {
        const res = await fetch(`/api/games/${id}`, { cache: "no-store" });
        const data = (await res.json()) as { game?: Game; error?: string };

        if (!res.ok) {
          throw new Error(data.error ?? "Game not found.");
        }

        const nextGame = data.game ?? null;
        if (cancelled) return;

        setGame(nextGame);

        if (nextGame && gameIsTest(nextGame)) {
          const unlocked = isTestGameUnlocked(nextGame.id);
          setTestUnlocked(unlocked);
          if (!unlocked) {
            setMenuReady(true);
            return;
          }
        } else {
          setTestUnlocked(true);
        }

        if (nextGame && gameIsLive(nextGame)) {
          recordRecentPlayed(nextGame.id);
          fetch(`/api/games/${id}/play`, { method: "POST" }).catch(() => {
            // Play tracking is best-effort
          });

          const tutorialUnseen =
            typeof window !== "undefined" &&
            window.localStorage.getItem(getGameTutorialSeenKey(nextGame)) !==
              "1";

          const primaryPromise = loadPrimaryGameMenuImage(nextGame);
          const tutorialPromise = loadGameTutorialImage(nextGame);

          if (tutorialUnseen) {
            const [primary, tutorial] = await Promise.all([
              primaryPromise,
              tutorialPromise,
            ]);
            if (cancelled) return;
            setMenuImageSrc(primary);
            setTutorialImageSrc(tutorial);
          } else {
            const primary = await primaryPromise;
            if (cancelled) return;
            setMenuImageSrc(primary);
            void tutorialPromise.then((tutorial) => {
              if (!cancelled) setTutorialImageSrc(tutorial);
            });
          }

          preloadGameMenuAssets(nextGame, { includeTutorial: true });
          setMenuReady(true);
        } else if (!cancelled) {
          setMenuReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Game not found.");
          setGame(null);
          setMenuReady(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadGame();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const finishTestUnlock = useCallback(async (unlockedGame: Game) => {
    setTestUnlocked(true);
    unlockTestGame(unlockedGame.id);
    setMenuReady(false);

    if (!gameIsLive(unlockedGame)) {
      setMenuReady(true);
      return;
    }

    recordRecentPlayed(unlockedGame.id);
    fetch(`/api/games/${unlockedGame.id}/play`, { method: "POST" }).catch(
      () => {
        // Play tracking is best-effort
      }
    );

    const tutorialUnseen =
      typeof window !== "undefined" &&
      window.localStorage.getItem(getGameTutorialSeenKey(unlockedGame)) !==
        "1";

    const primaryPromise = loadPrimaryGameMenuImage(unlockedGame);
    const tutorialPromise = loadGameTutorialImage(unlockedGame);

    if (tutorialUnseen) {
      const [primary, tutorial] = await Promise.all([
        primaryPromise,
        tutorialPromise,
      ]);
      setMenuImageSrc(primary);
      setTutorialImageSrc(tutorial);
    } else {
      const primary = await primaryPromise;
      setMenuImageSrc(primary);
      void tutorialPromise.then((tutorial) => {
        setTutorialImageSrc(tutorial);
      });
    }

    preloadGameMenuAssets(unlockedGame, { includeTutorial: true });
    setMenuReady(true);
  }, []);

  function handleTestPasswordSubmit() {
    if (!game) return;
    if (!verifyTestGamePassword(testPassword)) {
      setTestPwError("Wrong password.");
      setTestPassword("");
      return;
    }
    void finishTestUnlock(game);
  }

  useEffect(() => {
    if (
      !isGameOpenClaimEnabled() ||
      !walletAddress ||
      !game?.id ||
      gameOpensWithTxHubOnly(game.id, game.name)
    ) {
      setNeedsClaim(false);
      setPendingCampaignId(null);
      setClaimStatusLoaded(true);
      return;
    }

    let cancelled = false;
    setClaimStatusLoaded(false);

    async function loadClaimStatus() {
      try {
        const status = await fetchGameOpenClaimStatus(
          walletAddress,
          game!.id,
          game!.name
        );
        let pending = false;
        if (status.campaignId != null) {
          try {
            const won = await fetchWonRewardPending(
              walletAddress,
              status.campaignId
            );
            pending = won.pending;
            if (won.pending && won.rewardAmount > BigInt(0)) {
              const usdt = Number(won.rewardAmount) / 1_000_000;
              setClaimAmountLabel(`${formatGameOpenUsdt(usdt)} USDT`);
            }
          } catch {
            pending = false;
          }
        }
        if (!cancelled) {
          setPendingCampaignId(pending ? status.campaignId : null);
          if (
            typeof status.amountUsdt === "number" &&
            Number.isFinite(status.amountUsdt)
          ) {
            setClaimAmountLabel(
              `${formatGameOpenUsdt(status.amountUsdt)} USDT`
            );
          }
          // A saved spin must be claimed before Start Game. Status "claimed"
          // is true while won.pending, so don't hide the button in that case.
          const dayOpen = status.claimsOpen !== false;
          // Match out-of-funds / wallet-cap: Claim only when server canClaim is true
          // (or a pending on-chain reward must still be finished).
          setNeedsClaim(
            pending ||
              Boolean(dayOpen && !status.claimed && status.canClaim)
          );
          setClaimStatusLoaded(true);
        }
      } catch {
        // Default to claim CTA; claim POST will auth + pay.
        if (!cancelled) {
          setNeedsClaim(true);
          setClaimStatusLoaded(true);
        }
      }
    }

    void loadClaimStatus();
    return () => {
      cancelled = true;
    };
  }, [walletAddress, game?.id, game?.name]);

  const enterGame = useCallback(async () => {
    if (!game?.id) {
      throw new Error("Game not loaded.");
    }
    await spendForGame(game.id);
    setStarted(true);
  }, [game?.id, spendForGame]);

  const handleStart = useCallback(async () => {
    setSparkError("");

    if (!walletAddress) {
      setSparkError("Connect your wallet in MiniPay to play.");
      return;
    }

    if (!sparks.hasInfinite && sparks.available === 0) {
      setNoSparksOpen(true);
      return;
    }

    setStarting(true);
    try {
      if (!game?.id) {
        throw new Error("Game not loaded.");
      }

      const mustFinishPending = pendingCampaignId != null;
      const showConfettiBriefly = () => {
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 2000);
      };
      const txHubOnly = gameOpensWithTxHubOnly(game.id, game.name);

      if (txHubOnly) {
        if (!isArcadeXTxHubConfigured()) {
          throw new Error("ArcadeX transaction hub is not configured.");
        }
        await signInOnChain(playPurpose(game.id));
        await enterGame();
        return;
      }

      // Claim path only. Do not also send the transaction-hub sign-in.
      if (isGameOpenClaimEnabled() && mustFinishPending) {
        const result = await claimPendingGameOpenReward(pendingCampaignId);
        setPendingCampaignId(null);
        setNeedsClaim(false);
        if (result.txHash) showConfettiBriefly();
        window.dispatchEvent(
          new CustomEvent("arcadex:game-open-claimed", {
            detail: { gameId: game.id },
          })
        );
        await enterGame();
        return;
      }

      if (isGameOpenClaimEnabled() && needsClaim) {
        if (!hasValidWalletSession(walletAddress)) {
          await ensureWalletSession(walletAddress);
        }
        try {
          const result = await claimGameOpenReward(
            walletAddress,
            game.id,
            game.name
          );
          setNeedsClaim(false);
          if (result.claimed) {
            showConfettiBriefly();
            window.dispatchEvent(
              new CustomEvent("arcadex:game-open-claimed", {
                detail: { gameId: game.id },
              })
            );
          }
          await enterGame();
          return;
        } catch (claimErr) {
          const msg =
            claimErr instanceof Error ? claimErr.message.toLowerCase() : "";
          const claimUnavailable =
            msg.includes("already") ||
            msg.includes("claimed") ||
            msg.includes("too soon") ||
            msg.includes("in progress") ||
            msg.includes("prize pool") ||
            msg.includes("insufficienttreasury") ||
            msg.includes("per-wallet") ||
            msg.includes("claim limit");
          if (!claimUnavailable) throw claimErr;
          setNeedsClaim(false);
        }
      }

      // No claim today. Classic Start Game: one transaction-hub sign-in, then open.
      if (isArcadeXTxHubConfigured()) {
        await signInOnChain(playPurpose(game.id));
      }
      await enterGame();
    } catch (err) {
      setSparkError(
        formatChainError(err) ||
          (err instanceof Error ? err.message : "Could not start game.")
      );
    } finally {
      setStarting(false);
    }
  }, [
    walletAddress,
    sparks.hasInfinite,
    sparks.available,
    game?.id,
    game?.name,
    needsClaim,
    pendingCampaignId,
    enterGame,
  ]);

  if (
    loading ||
    (game && gameIsLive(game) && testUnlocked && !menuReady && !started)
  ) {
    return <LoadingScreen message="Loading game" />;
  }

  if (!game) {
    return (
      <div className="loading-screen">
        <p className="loading-screen__text">{error || "Game not found."}</p>
      </div>
    );
  }

  if (gameIsTest(game) && !testUnlocked) {
    return (
      <div className="test-access-screen">
        <div className="test-access-card">
          <h1 className="test-access-card__title">Test access</h1>
          <p className="test-access-card__subtitle">
            Enter the password to open {game.name}.
          </p>
          <div className="form-group">
            <label className="form-label" htmlFor="game-test-password">
              Password
            </label>
            <div className="pw-wrap">
              <input
                id="game-test-password"
                className={`form-input ${testPwError ? "input-error" : ""}`}
                type={showTestPw ? "text" : "password"}
                placeholder="Enter password"
                value={testPassword}
                autoFocus
                onChange={(e) => {
                  setTestPassword(e.target.value);
                  setTestPwError("");
                }}
                onKeyDown={(e) =>
                  e.key === "Enter" && handleTestPasswordSubmit()
                }
              />
              <button
                className="pw-toggle"
                onClick={() => setShowTestPw((v) => !v)}
                type="button"
                tabIndex={-1}
              >
                {showTestPw ? "🙈" : "👁"}
              </button>
            </div>
            {testPwError ? <p className="error-msg">{testPwError}</p> : null}
          </div>
          <div className="test-access-card__actions">
            <button
              type="button"
              className="game-menu-btn game-menu-btn--back"
              onClick={() => router.push("/")}
            >
              Back
            </button>
            <button
              type="button"
              className="test-access-popup__btn"
              onClick={handleTestPasswordSubmit}
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!gameIsLive(game)) {
    return (
      <div className="coming-soon-screen">
        <p className="coming-soon-screen__title">Coming Soon</p>
        <p className="coming-soon-screen__subtitle">
          {game.name} is not available yet.
        </p>
        <button
          type="button"
          className="game-menu-btn game-menu-btn--back"
          onClick={() => router.push("/")}
        >
          Back
        </button>
      </div>
    );
  }

  function handleGetSpark() {
    setNoSparksOpen(false);
    sessionStorage.setItem("openSparkPanel", "1");
    router.push("/");
  }

  function openLeaderboard(mode: LeaderboardMode) {
    setLbMode(mode);
    setLbOpen(true);
  }

  function closeLeaderboard() {
    setLbOpen(false);
    setLbMode("default");
  }

  return (
    <>
      {!started ? (
        <GameMenu
          game={game}
          primaryImageSrc={menuImageSrc}
          tutorialImageSrc={tutorialImageSrc}
          onStart={handleStart}
          onLeaderboard={() => openLeaderboard("default")}
          starting={starting || (isGameOpenClaimEnabled() && !claimStatusLoaded)}
          sparkError={sparkError}
          needsClaim={
            isGameOpenClaimEnabled() &&
            needsClaim &&
            !gameOpensWithTxHubOnly(game.id, game.name)
          }
          claimAmountLabel={claimAmountLabel}
        />
      ) : (
        <GameClient
          game={game}
          onScoreSubmitted={() => openLeaderboard("postSubmit")}
        />
      )}
      <ClaimConfetti active={showConfetti} />
      {gameHasLeaderboard(game) && (
        <Leaderboard
          gameId={game.id}
          gameName={game.name}
          contestLive={gameHasContestLive(game)}
          open={lbOpen}
          mode={lbMode}
          onClose={closeLeaderboard}
        />
      )}
      <NoSparksModal
        open={noSparksOpen}
        onClose={() => setNoSparksOpen(false)}
        onGetSpark={handleGetSpark}
      />
    </>
  );
}
