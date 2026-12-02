import { Game, TestGameSummary } from "@/types";

/** Reachable by id (test games stay password-gated in the UI). */
export function isGameVisible(game: Game): boolean {
  if (game.isTest === true) return true;
  return game.active !== false;
}

/**
 * Public home / arcade grid + shared KV snapshot.
 * Includes Coming Soon (`live === false`) while active; excludes hidden and test-only.
 */
export function isGameInPublicCatalog(game: Game): boolean {
  return game.active !== false && game.isTest !== true;
}

export function toTestGameSummary(game: Game): TestGameSummary {
  return {
    id: game.id,
    name: game.name,
    logo: game.logo,
    thumbnail: game.thumbnail,
    fallbackImage: game.fallbackImage,
  };
}

export function publicCatalogFromFull(games: Game[]): {
  games: Game[];
  testGames: TestGameSummary[];
  testGameId: string | null;
} {
  const testGames = games
    .filter((g) => g.isTest === true)
    .map(toTestGameSummary);
  return {
    games: games.filter(isGameInPublicCatalog),
    testGames,
    testGameId: testGames[0]?.id ?? null,
  };
}
