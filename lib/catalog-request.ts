import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  fetchAllGamesFromServer,
  fetchPublicCatalogFromServer,
} from "@/lib/firestore-server";
import { withFirestoreReadCounter } from "@/lib/firestore-read-counter";
<<<<<<< Updated upstream
=======
import { publicCatalogFromFull, toTestGameSummary } from "@/lib/game-visibility";
>>>>>>> Stashed changes
import { fetchGamePlayCountsForIds } from "@/lib/player-backend";
import { Game, TestGameSummary } from "@/types";

export type CatalogListPayload = {
  games: Game[];
  playCounts: Record<string, number>;
  /** Games marked Live for testing — not included in public `games`. */
  testGames: TestGameSummary[];
  /** Legacy first test game id, if any. */
  testGameId: string | null;
  firestoreReads: number;
  cacheHit: boolean;
};

export async function loadCatalogListForRequest(
  request: Request
): Promise<CatalogListPayload> {
  const isAdmin = await verifyAdminRequest(request);
<<<<<<< Updated upstream
=======
  const adminTestGames = isAdmin
    ? games.filter((g) => g.isTest === true).map(toTestGameSummary)
    : [];
  const catalog = isAdmin
    ? {
        games,
        testGames: adminTestGames,
        testGameId: adminTestGames[0]?.id ?? null,
      }
    : publicCatalogFromFull(games);
  const visible = catalog.games;
>>>>>>> Stashed changes

  if (isAdmin) {
    const { result: games, firestoreReads } = await withFirestoreReadCounter(() =>
      fetchAllGamesFromServer()
    );
    const testGameId = games.find((g) => g.isTest === true)?.id ?? null;
    const visibleIds = games.map((g) => g.id);
    const allCounts = await fetchGamePlayCountsForIds(visibleIds).catch(
      () => ({}) as Record<string, number>
    );
    const playCounts = Object.fromEntries(
      visibleIds.map((id) => [
        id,
        typeof allCounts[id] === "number" ? allCounts[id] : 0,
      ])
    );

    return {
      games,
      playCounts,
      testGameId,
      firestoreReads,
      cacheHit: firestoreReads === 0,
    };
  }

  const { result: catalog, firestoreReads } = await withFirestoreReadCounter(() =>
    fetchPublicCatalogFromServer()
  );
  const visibleIds = catalog.games.map((g) => g.id);
  const allCounts = await fetchGamePlayCountsForIds(visibleIds).catch(
    () => ({}) as Record<string, number>
  );
  const playCounts = Object.fromEntries(
    visibleIds.map((id) => [
      id,
      typeof allCounts[id] === "number" ? allCounts[id] : 0,
    ])
  );

  return {
    games: catalog.games,
    playCounts,
    testGames: catalog.testGames,
    testGameId: catalog.testGameId,
    firestoreReads,
    cacheHit: firestoreReads === 0,
  };
}
