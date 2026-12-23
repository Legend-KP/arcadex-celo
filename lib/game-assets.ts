import { Game } from "@/types";
import { BUNDLED_PUBLIC_ASSETS } from "@/lib/bundled-public-assets";
import { injectImagePreload, preloadImage } from "@/lib/preload-image";

/** Folder names under public/games/ for each title. */
const LOCAL_GAME_FOLDERS = [
  "basedrop",
  "block-blast",
  "coin-sort",
  "dot-connect",
  "line-link",
  "math-run",
  "orbit-flow",
] as const;

/** Admin / display-name variants that should map onto a local asset folder. */
const LOCAL_GAME_FOLDER_ALIASES: Record<string, (typeof LOCAL_GAME_FOLDERS)[number]> = {
  coinspot: "coin-sort",
  "coin-spot": "coin-sort",
  coinsort: "coin-sort",
  "coin-sorts": "coin-sort",
  linelink: "line-link",
  "line-links": "line-link",
  basedrop: "basedrop",
  "base-drop": "basedrop",
  blockblast: "block-blast",
  "block-blasts": "block-blast",
  mathrun: "math-run",
  orbitflow: "orbit-flow",
  "dotconnect": "dot-connect",
};

/** Root-level logos under public/games/ for titles without a folder. */
const ROOT_GAME_LOGOS: Record<string, string> = {
  "jelly-jumble": "/games/jelly-logo.webp",
  jellyjumble: "/games/jelly-logo.webp",
  jelly: "/games/jelly-logo.webp",
  "line-link": "/games/line-logo.webp",
  linelink: "/games/line-logo.webp",
  "arrow-out": "/games/arrowout-logo.webp",
  arrowout: "/games/arrowout-logo.webp",
  burger: "/games/burger-logo.webp",
  "burger-game": "/games/burger-logo.webp",
  cake: "/games/cake-logo.webp",
  "cake-sort": "/games/cake-logo.webp",
  dunk: "/games/Dunk-logo.webp",
  "dunk-master": "/games/Dunk-logo.webp",
  sanddrop: "/games/sanddrop-logo.webp",
  "sand-drop": "/games/sanddrop-logo.webp",
  "free-fall": "/games/free-logo.webp",
  freefall: "/games/free-logo.webp",
  free: "/games/free-logo.webp",
  "2048": "/games/2048-logo.webp",
  "2048-bubbles": "/games/2048bubbles-logo.webp",
  "2048-bubble": "/games/2048bubbles-logo.webp",
  "2048bubbles": "/games/2048bubbles-logo.webp",
  "2048bubble": "/games/2048bubbles-logo.webp",
  zeno: "/games/zeno-logo.webp",
  retro: "/games/retro-logo.webp",
  "retro-blocks": "/games/retro-logo.webp",
  knockout: "/games/knock-logo.webp",
  "knock-out": "/games/knock-logo.webp",
  reflector: "/games/reflector-logo.webp",
  spiral: "/games/spiral-logo.webp",
  "infinite-spiral": "/games/spiral-logo.webp",
  goe: "/games/goe-logo.webp",
  "guardian-of-earth": "/games/goe-logo.webp",
  fruit: "/games/fruit-logo.webp",
  "fruit-swipe": "/games/fruit-logo.webp",
  hungry: "/games/hungry-logo.webp",
  "hungry-hole": "/games/hungry-logo.webp",
  knife: "/games/knife-logo.webp",
  "knife-throw": "/games/knife-logo.webp",
  tower: "/games/tower-logo.webp",
  "perfect-pile": "/games/pile-logo.webp",
  perfectpile: "/games/pile-logo.webp",
  pile: "/games/pile-logo.webp",
  "bee-brave": "/games/bee-logo.webp",
  beebrave: "/games/bee-logo.webp",
  bee: "/games/bee-logo.webp",
  water: "/games/water-logo.webp",
  "water-sort": "/games/water-logo.webp",
  watersort: "/games/water-logo.webp",
  "water-pour": "/games/water-logo.webp",
  waterpour: "/games/water-logo.webp",
  pinball: "/games/pinball-logo.webp",
  "pocket-pinball": "/games/pinball-logo.webp",
  pocketpinball: "/games/pinball-logo.webp",
  "poket-pinball": "/games/pinball-logo.webp",
  poketpinball: "/games/pinball-logo.webp",
  "7wecpanpjztb6pgjc4ca": "/games/pinball-logo.webp",
};

/**
 * Bundled catalog thumbnails for titles whose file name differs from the
 * name slug (e.g. "Pocket Pinball" → /thumbnails/pinball-game.webp).
 */
const ROOT_GAME_THUMBNAILS: Record<string, string> = {
  pinball: "/thumbnails/pinball-game.webp",
  "pocket-pinball": "/thumbnails/pinball-game.webp",
  pocketpinball: "/thumbnails/pinball-game.webp",
  "poket-pinball": "/thumbnails/pinball-game.webp",
  poketpinball: "/thumbnails/pinball-game.webp",
  "7wecpanpjztb6pgjc4ca": "/thumbnails/pinball-game.webp",
};

function resolveRootThumbnail(game: Game): string | null {
  const nameSlug = slugifyGameName(game.name);
  if (ROOT_GAME_THUMBNAILS[nameSlug]) return ROOT_GAME_THUMBNAILS[nameSlug];
  const id = game.id.trim().toLowerCase();
  if (id && ROOT_GAME_THUMBNAILS[id]) return ROOT_GAME_THUMBNAILS[id];
  if (nameSlug.includes("pinball") || nameSlug.includes("poket")) {
    return ROOT_GAME_THUMBNAILS.pinball;
  }
  return null;
}

/** Remote URLs stay. Local /games, /thumbnails, and /tutorials URLs must exist on disk. */
export function isBundledOrRemoteAsset(url: string): boolean {
  if (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    url.startsWith("data:")
  ) {
    return true;
  }
  const path = url.split("?")[0];
  if (
    path.startsWith("/games/") ||
    path.startsWith("/thumbnails/") ||
    path.startsWith("/tutorials/")
  ) {
    return BUNDLED_PUBLIC_ASSETS.has(path);
  }
  return true;
}

function resolveRootLogo(game: Game): string | null {
  const nameSlug = slugifyGameName(game.name);
  if (ROOT_GAME_LOGOS[nameSlug]) return ROOT_GAME_LOGOS[nameSlug];

  const id = game.id.trim().toLowerCase();
  if (id && ROOT_GAME_LOGOS[id]) return ROOT_GAME_LOGOS[id];

  const haystacks = [nameSlug, isFirestoreAutoId(id) ? "" : id].filter(Boolean);

  // Prefer longest key match so "2048-bubbles" wins over "2048".
  let bestKey = "";
  let bestUrl: string | null = null;
  for (const [key, url] of Object.entries(ROOT_GAME_LOGOS)) {
    if (
      haystacks.some((h) => h === key || h.startsWith(`${key}-`)) &&
      key.length > bestKey.length
    ) {
      bestKey = key;
      bestUrl = url;
    }
  }
  if (bestUrl) return bestUrl;

  if (nameSlug.includes("jelly") || (!isFirestoreAutoId(id) && id.includes("jelly"))) {
    return ROOT_GAME_LOGOS["jelly-jumble"];
  }

  if (
    (nameSlug.includes("free") && nameSlug.includes("fall")) ||
    (!isFirestoreAutoId(id) && id.includes("free") && id.includes("fall"))
  ) {
    return ROOT_GAME_LOGOS["free-fall"];
  }

  if (
    (nameSlug.includes("2048") && nameSlug.includes("bubble")) ||
    (!isFirestoreAutoId(id) && id.includes("2048") && id.includes("bubble"))
  ) {
    return ROOT_GAME_LOGOS["2048-bubbles"];
  }

  if (
    (nameSlug.includes("bee") && nameSlug.includes("brave")) ||
    nameSlug.includes("beebrave") ||
    (!isFirestoreAutoId(id) && id.includes("bee"))
  ) {
    return ROOT_GAME_LOGOS["bee-brave"];
  }

  if (
    (nameSlug.includes("perfect") && nameSlug.includes("pile")) ||
    nameSlug.includes("perfectpile") ||
    (!isFirestoreAutoId(id) && id.includes("pile"))
  ) {
    return ROOT_GAME_LOGOS["perfect-pile"];
  }

  if (
    nameSlug.includes("water") ||
    (!isFirestoreAutoId(id) && id.includes("water"))
  ) {
    return ROOT_GAME_LOGOS.water;
  }

  if (nameSlug.includes("pinball") || nameSlug.includes("poket")) {
    return ROOT_GAME_LOGOS.pinball;
  }

  return null;
}

export function slugifyGameName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Accept only real image paths/URLs. Rejects legacy emoji values (e.g. "🎮")
 * that were previously stored in Firestore as fallbackImage / emoji.
 */
export function normalizeImageAssetUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  // Paths and absolute URLs only — never emoji / plain text.
  if (trimmed.startsWith("/")) {
    // Admin entries are often pasted with Windows separators (/games\x.webp).
    return trimmed.replace(/\\/g, "/");
  }
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/")
  ) {
    return trimmed;
  }

  return "";
}

/**
 * Accept only real video paths/URLs. Same path rules as images, but
 * `data:video/` instead of `data:image/`.
 */
export function normalizeVideoAssetUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("/")) {
    return trimmed.replace(/\\/g, "/");
  }
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:video/")
  ) {
    return trimmed;
  }

  return "";
}

/**
 * Games that ship a short muted preview under `public/thumbnails/{slug}.webm`
 * (and optional `.mp4`). Keep this list in sync with files on disk so cards
 * without a clip never fire 404 requests.
 */
const LOCAL_PREVIEW_VIDEO_FOLDERS = new Set([
  "dot-connect",
  "jelly-jumble",
  "fruit-game",
  "hungry-hole",
  "coin-sort",
  "block-blast",
  "orbit-flow",
  "line-link",
  "basedrop",
  "free-fall",
  "burger-game",
  "goe",
  "infinite-spiral",
  "reflector",
  "knock-out",
  "retro-blocks",
  "zeno",
  "2048",
  "2048-bubbles",
  "knife-throw",
  "perfect-pile",
  "bee-brave",
  "quake-cannon",
  "water",
  "protect-plane",
  "pinball",
  "hoop-rush",
]);

/** Name/id aliases that map onto a preview-video folder slug. */
const PREVIEW_VIDEO_FOLDER_ALIASES: Record<string, string> = {
  jellyjumble: "jelly-jumble",
  jelly: "jelly-jumble",
  "dotconnect": "dot-connect",
  "fruit-swipe": "fruit-game",
  fruitswipe: "fruit-game",
  fruit: "fruit-game",
  hungryhole: "hungry-hole",
  hungry: "hungry-hole",
  coinsort: "coin-sort",
  coinspot: "coin-sort",
  "coin-spot": "coin-sort",
  blockblast: "block-blast",
  orbitflow: "orbit-flow",
  linelink: "line-link",
  "base-drop": "basedrop",
  freefall: "free-fall",
  burger: "burger-game",
  restaurant: "burger-game",
  resturant: "burger-game",
  "restaurant-game": "burger-game",
  "resturant-game": "burger-game",
  pizza: "burger-game",
  "guardian-of-earth": "goe",
  "guardian-of-eath": "goe",
  guardianofearth: "goe",
  guardian: "goe",
  infinitespiral: "infinite-spiral",
  spiral: "infinite-spiral",
  reflect: "reflector",
  knockout: "knock-out",
  "knock-out": "knock-out",
  retroblocks: "retro-blocks",
  "retro-block": "retro-blocks",
  retroblock: "retro-blocks",
  knife: "knife-throw",
  knifethrow: "knife-throw",
  "knife-throw-game": "knife-throw",
  "2048-bubble": "2048-bubbles",
  "2048bubble": "2048-bubbles",
  "2048bubbles": "2048-bubbles",
  perfectpile: "perfect-pile",
  pile: "perfect-pile",
  beebrave: "bee-brave",
  bee: "bee-brave",
  quakecannon: "quake-cannon",
  quake: "quake-cannon",
  cannon: "quake-cannon",
  "water-sort": "water",
  watersort: "water",
  "water-pour": "water",
  waterpour: "water",
  "protect-the-plane": "protect-plane",
  protecttheplane: "protect-plane",
  protectplane: "protect-plane",
  "protect-plan": "protect-plane",
  protectplan: "protect-plane",
  plane: "protect-plane",
  "pocket-pinball": "pinball",
  pocketpinball: "pinball",
  "poket-pinball": "pinball",
  poketpinball: "pinball",
  hooprush: "hoop-rush",
};

export type GameVideoSources = {
  webm: string;
  mp4: string;
};

function resolvePreviewVideoFolder(game: Game): string | null {
  const candidates = [
    resolveLocalGameFolder(game),
    slugifyGameName(game.name),
    game.id && !isFirestoreAutoId(game.id) ? game.id.trim().toLowerCase() : "",
  ].filter(Boolean) as string[];

  for (const raw of candidates) {
    const mapped = PREVIEW_VIDEO_FOLDER_ALIASES[raw] ?? raw;
    if (LOCAL_PREVIEW_VIDEO_FOLDERS.has(mapped)) return mapped;
    if (raw.includes("jelly") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("jelly-jumble")) {
      return "jelly-jumble";
    }
    if (raw.includes("fruit") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("fruit-game")) {
      return "fruit-game";
    }
    if (raw.includes("hungry") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("hungry-hole")) {
      return "hungry-hole";
    }
    if (
      (raw.includes("coin-sort") || raw.includes("coinsort") || raw.includes("coin-spot")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("coin-sort")
    ) {
      return "coin-sort";
    }
    if (
      (raw.includes("block-blast") || raw.includes("blockblast")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("block-blast")
    ) {
      return "block-blast";
    }
    if (
      (raw.includes("orbit-flow") || raw.includes("orbitflow")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("orbit-flow")
    ) {
      return "orbit-flow";
    }
    if (
      (raw.includes("line-link") || raw.includes("linelink")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("line-link")
    ) {
      return "line-link";
    }
    if (
      (raw.includes("basedrop") || raw.includes("base-drop")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("basedrop")
    ) {
      return "basedrop";
    }
    if (
      (raw.includes("free-fall") ||
        raw.includes("freefall") ||
        (raw.includes("free") && raw.includes("fall"))) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("free-fall")
    ) {
      return "free-fall";
    }
    if (
      (raw.includes("burger") ||
        raw.includes("restaurant") ||
        raw.includes("resturant") ||
        raw.includes("pizza")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("burger-game")
    ) {
      return "burger-game";
    }
    if (
      (raw === "goe" ||
        raw.includes("guardian") ||
        (raw.includes("earth") && raw.includes("guard"))) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("goe")
    ) {
      return "goe";
    }
    if (
      (raw.includes("infinite-spiral") ||
        raw.includes("infinitespiral") ||
        (raw.includes("infinite") && raw.includes("spiral")) ||
        raw.includes("spiral")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("infinite-spiral")
    ) {
      return "infinite-spiral";
    }
    if (raw.includes("reflect") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("reflector")) {
      return "reflector";
    }
    if (
      (raw.includes("knock-out") || raw.includes("knockout") || raw.includes("knock")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("knock-out")
    ) {
      return "knock-out";
    }
    if (
      (raw.includes("retro-block") || raw.includes("retroblock") || (raw.includes("retro") && raw.includes("block"))) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("retro-blocks")
    ) {
      return "retro-blocks";
    }
    if (raw.includes("zeno") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("zeno")) {
      return "zeno";
    }
    if (
      (raw.includes("2048-bubble") ||
        raw.includes("2048bubble") ||
        (raw.includes("2048") && raw.includes("bubble"))) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("2048-bubbles")
    ) {
      return "2048-bubbles";
    }
    if (raw.includes("2048") && LOCAL_PREVIEW_VIDEO_FOLDERS.has("2048")) {
      return "2048";
    }
    if (
      (raw.includes("knife-throw") || raw.includes("knifethrow") || raw.includes("knife")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("knife-throw")
    ) {
      return "knife-throw";
    }
    if (
      (raw.includes("perfect-pile") ||
        raw.includes("perfectpile") ||
        (raw.includes("perfect") && raw.includes("pile")) ||
        raw === "pile") &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("perfect-pile")
    ) {
      return "perfect-pile";
    }
    if (
      (raw.includes("bee-brave") ||
        raw.includes("beebrave") ||
        (raw.includes("bee") && raw.includes("brave")) ||
        raw === "bee") &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("bee-brave")
    ) {
      return "bee-brave";
    }
    if (
      (raw.includes("quake-cannon") ||
        raw.includes("quakecannon") ||
        (raw.includes("quake") && raw.includes("cannon")) ||
        raw === "quake" ||
        raw === "cannon") &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("quake-cannon")
    ) {
      return "quake-cannon";
    }
    if (
      (raw.includes("water") ||
        raw.includes("water-sort") ||
        raw.includes("watersort") ||
        raw.includes("water-pour") ||
        raw.includes("waterpour")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("water")
    ) {
      return "water";
    }
    if (
      (raw.includes("protect-plane") ||
        raw.includes("protectplane") ||
        raw.includes("protect-the-plane") ||
        raw.includes("protecttheplane") ||
        raw.includes("protect-plan") ||
        raw.includes("protectplan") ||
        (raw.includes("protect") && raw.includes("plane")) ||
        raw === "plane") &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("protect-plane")
    ) {
      return "protect-plane";
    }
    if (
      (raw.includes("pinball") || raw.includes("pocket") || raw.includes("poket")) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("pinball")
    ) {
      return "pinball";
    }
    if (
      (raw.includes("hoop-rush") || raw.includes("hooprush") || (raw.includes("hoop") && raw.includes("rush"))) &&
      LOCAL_PREVIEW_VIDEO_FOLDERS.has("hoop-rush")
    ) {
      return "hoop-rush";
    }
  }

  return null;
}

/**
 * Local preview-video URLs for a game card, or null when none are shipped.
 * Prefer WebM; MP4 is the Safari / broader fallback.
 */
export function gameVideoSources(game: Game): GameVideoSources | null {
  const folder = resolvePreviewVideoFolder(game);
  if (!folder) return null;

  const webm = normalizeVideoAssetUrl(`/thumbnails/${folder}.webm`);
  const mp4 = normalizeVideoAssetUrl(`/thumbnails/${folder}.mp4`);
  if (!webm || !mp4) return null;

  return { webm, mp4 };
}

function isFirestoreAutoId(id: string): boolean {
  return /^[a-zA-Z0-9]{15,}$/.test(id) && !id.includes("-");
}

function resolveLocalGameFolder(game: Game): string | null {
  const nameSlug = slugifyGameName(game.name);
  if (LOCAL_GAME_FOLDERS.includes(nameSlug as (typeof LOCAL_GAME_FOLDERS)[number])) {
    return nameSlug;
  }
  if (LOCAL_GAME_FOLDER_ALIASES[nameSlug]) {
    return LOCAL_GAME_FOLDER_ALIASES[nameSlug];
  }

  const id = game.id.trim().toLowerCase();
  if (id && !isFirestoreAutoId(id)) {
    if (LOCAL_GAME_FOLDERS.includes(id as (typeof LOCAL_GAME_FOLDERS)[number])) {
      return id;
    }
    if (LOCAL_GAME_FOLDER_ALIASES[id]) {
      return LOCAL_GAME_FOLDER_ALIASES[id];
    }
  }

  return null;
}

function pushLocalGameAssets(
  push: (url?: string) => void,
  folder: string,
  kind: "logo" | "thumbnail"
) {
  const prefix = folder.split("-")[0];

  if (kind === "thumbnail") {
    push(`/thumbnails/${folder}.webp`);
  }

  // Real on-disk logos for some titles are `{prefix}-logo.webp` (coin-logo, line-logo).
  push(`/games/${folder}/${prefix}-logo.webp`);
  // Prefer webp; only fall through to png when webp is absent (e.g. block-blast).
  push(`/games/${folder}/logo.webp`);
  push(`/games/${folder}/logo.png`);
  if (kind === "thumbnail") {
    push(`/games/${folder}/thumbnail.webp`);
    push(`/games/${folder}/thumbnail.png`);
  }
}

/** Local / remote asset URLs to try, in priority order. */
export function gameAssetCandidates(
  game: Game,
  kind: "logo" | "thumbnail"
): string[] {
  const field = kind === "logo" ? game.logo : game.thumbnail;
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url?: string) => {
    const normalized = normalizeImageAssetUrl(url);
    if (!normalized || !isBundledOrRemoteAsset(normalized) || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  const localFolder = resolveLocalGameFolder(game);

  // Prefer bundled assets so they show even when remote URLs fail.
  if (kind === "logo") {
    push(resolveRootLogo(game) ?? undefined);
  } else {
    push(resolveRootThumbnail(game) ?? undefined);
  }

  if (localFolder) {
    pushLocalGameAssets(push, localFolder, kind);
  }

  push(field);

  if (kind === "logo" && game.thumbnail?.trim()) {
    push(game.thumbnail);
  }

  if (localFolder) {
    return out;
  }

  const nameSlug = slugifyGameName(game.name);
  if (nameSlug) {
    pushLocalGameAssets(push, nameSlug, kind);
    push(ROOT_GAME_LOGOS[nameSlug]);
  }

  const id = game.id.trim().toLowerCase();
  if (id && !isFirestoreAutoId(id)) {
    pushLocalGameAssets(push, id, kind);
    push(ROOT_GAME_LOGOS[id]);
  }

  return out;
}

/**
 * Menu / card fallback URLs — prefer known-good files first to avoid
 * multi-step 404 cascades before the image appears.
 */
function pushLocalMenuAssets(push: (url?: string) => void, folder: string) {
  const prefix = folder.split("-")[0];
  // Real assets on disk today: coin-logo / line-logo, else logo.webp|.png
  push(`/games/${folder}/${prefix}-logo.webp`);
  push(`/games/${folder}/logo.webp`);
  push(`/games/${folder}/logo.png`);
  push(`/games/${folder}/fallback.webp`);
}

/** Fallback image URLs when thumbnail and logo are unavailable. */
export function gameFallbackCandidates(game: Game): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url?: string) => {
    const normalized = normalizeImageAssetUrl(url);
    if (!normalized || !isBundledOrRemoteAsset(normalized) || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  push(resolveRootLogo(game) ?? undefined);

  // Admin-configured fallback is the fastest path when set.
  push(game.fallbackImage);

  const localFolder = resolveLocalGameFolder(game);
  if (localFolder) {
    pushLocalMenuAssets(push, localFolder);
  }

  const nameSlug = slugifyGameName(game.name);
  if (nameSlug && nameSlug !== localFolder) {
    pushLocalMenuAssets(push, nameSlug);
    push(ROOT_GAME_LOGOS[nameSlug]);
  }

  const id = game.id.trim().toLowerCase();
  if (id && !isFirestoreAutoId(id) && id !== localFolder && id !== nameSlug) {
    push(ROOT_GAME_LOGOS[id]);
  }

  return out;
}

/** Menu screen image URLs — fallback first, then logo, then thumbnail. */
export function gameMenuImageCandidates(game: Game): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url?: string) => {
    const normalized = normalizeImageAssetUrl(url);
    if (!normalized || !isBundledOrRemoteAsset(normalized) || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  for (const url of gameFallbackCandidates(game)) push(url);
  for (const url of gameAssetCandidates(game, "logo")) push(url);
  for (const url of gameAssetCandidates(game, "thumbnail")) push(url);

  return out;
}

/** Blurred menu background — fallback first so it appears immediately. */
export function gameMenuBackgroundCandidates(game: Game): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url?: string) => {
    const normalized = normalizeImageAssetUrl(url);
    if (!normalized || !isBundledOrRemoteAsset(normalized) || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  for (const url of gameFallbackCandidates(game)) push(url);
  for (const url of gameAssetCandidates(game, "thumbnail")) push(url);
  for (const url of gameAssetCandidates(game, "logo")) push(url);

  return out;
}

/** Primary menu hero image — load this before revealing the game menu. */
export function getPrimaryGameMenuImage(game: Game): string | null {
  return gameMenuImageCandidates(game)[0] ?? null;
}

/**
 * Square 1:1 art for promo popups / badges — logo first, then thumbnail/fallback.
 * Prefer this over a single URL so callers can advance on load errors.
 */
export function gameSquareImageCandidates(game: Game): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (url?: string) => {
    const normalized = normalizeImageAssetUrl(url);
    if (!normalized || !isBundledOrRemoteAsset(normalized) || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  for (const url of gameAssetCandidates(game, "logo")) push(url);
  for (const url of gameAssetCandidates(game, "thumbnail")) push(url);
  for (const url of gameFallbackCandidates(game)) push(url);

  return out;
}

export function getPrimaryGameSquareImage(game: Game): string | null {
  return gameSquareImageCandidates(game)[0] ?? null;
}

/**
 * Decode the primary fallback/menu image. Resolves once the bytes are ready
 * (or after a short timeout / error) so the menu can paint with art first.
 */
export function loadPrimaryGameMenuImage(game: Game): Promise<string | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(getPrimaryGameMenuImage(game));
  }

  const urls = gameMenuImageCandidates(game);
  if (urls.length === 0) return Promise.resolve(null);

  return new Promise((resolve) => {
    let cancelled = false;
    let idx = 0;
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        resolve(urls[0] ?? null);
      }
    }, 2500);

    const tryNext = () => {
      if (cancelled) return;
      const url = urls[idx];
      if (!url) {
        window.clearTimeout(timeout);
        cancelled = true;
        resolve(null);
        return;
      }

      const img = new Image();
      img.decoding = "async";
      img.fetchPriority = "high";
      img.onload = () => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        cancelled = true;
        resolve(url);
      };
      img.onerror = () => {
        if (cancelled) return;
        idx += 1;
        tryNext();
      };
      img.src = url;
    };

    tryNext();
  });
}

/**
 * Warm the primary menu image. Optionally warm the tutorial too —
 * use high priority when the player has not seen it yet.
 */
export function preloadGameMenuAssets(
  game: Game,
  opts?: { includeTutorial?: boolean }
): void {
  if (typeof window === "undefined") return;

  const primary = getPrimaryGameMenuImage(game);
  if (primary) {
    injectImagePreload(primary, "high");
    void preloadImage(primary, "high");
  }

  if (opts?.includeTutorial) {
    const tutorialUrl = getGameTutorialUrl(game);
    if (tutorialUrl && tutorialUrl !== primary) {
      const unseen =
        window.localStorage.getItem(getGameTutorialSeenKey(game)) !== "1";
      const priority = unseen ? "high" : "low";
      injectImagePreload(tutorialUrl, priority);
      void preloadImage(tutorialUrl, priority);
    }
  }
}

/** Local tutorial images under public/tutorials/, keyed by game folder slug. */
const GAME_TUTORIAL_BY_FOLDER: Record<string, string> = {
  basedrop: "/tutorials/BASE-DROP.webp",
  "base-drop": "/tutorials/BASE-DROP.webp",
  "block-blast": "/tutorials/BLOCK-BLAST.webp",
  "coin-sort": "/tutorials/COIN-SORT.webp",
  coinsort: "/tutorials/COIN-SORT.webp",
  "dot-connect": "/tutorials/DOT-CONNECT.webp",
  "jelly-jumble": "/tutorials/JELLY-JUMBLE.webp",
  jellyjumble: "/tutorials/JELLY-JUMBLE.webp",
  jelly: "/tutorials/JELLY-JUMBLE.webp",
  "line-link": "/tutorials/LINE-LINK.webp",
  "math-run": "/tutorials/MATH-RUN.webp",
  "orbit-flow": "/tutorials/ORBIT-FLOW.webp",
  "hungry-hole": "/tutorials/hungry-hole.webp",
  hungryhole: "/tutorials/hungry-hole.webp",
  hungry: "/tutorials/hungry-hole.webp",
  "fruit-swipe": "/tutorials/fruite-swipe.webp",
  fruitswipe: "/tutorials/fruite-swipe.webp",
  "fruit-game": "/tutorials/fruite-swipe.webp",
  "fruite-swipe": "/tutorials/fruite-swipe.webp",
  fruit: "/tutorials/fruite-swipe.webp",
  "free-fall": "/tutorials/free-fall.webp",
  freefall: "/tutorials/free-fall.webp",
  goe: "/tutorials/GOE.webp",
  "guardian-of-earth": "/tutorials/GOE.webp",
  "guardian-of-eath": "/tutorials/GOE.webp",
  guardianofearth: "/tutorials/GOE.webp",
  guardian: "/tutorials/GOE.webp",
  "infinite-spiral": "/tutorials/INFINITE-SPIRAL.webp",
  infinitespiral: "/tutorials/INFINITE-SPIRAL.webp",
  infinite: "/tutorials/INFINITE-SPIRAL.webp",
  reflector: "/tutorials/REFLECTOR.webp",
  reflect: "/tutorials/REFLECTOR.webp",
  knockout: "/tutorials/KNOCKOUT.webp",
  "knock-out": "/tutorials/KNOCKOUT.webp",
  "retro-blocks": "/tutorials/RETRO-BLOCKS.webp",
  retroblocks: "/tutorials/RETRO-BLOCKS.webp",
  "retro-block": "/tutorials/RETRO-BLOCKS.webp",
  retroblock: "/tutorials/RETRO-BLOCKS.webp",
  zeno: "/tutorials/ZENO.webp",
  "knife-throw": "/tutorials/KNIFE-THROW.webp",
  knifethrow: "/tutorials/KNIFE-THROW.webp",
  knife: "/tutorials/KNIFE-THROW.webp",
  "knife-throw-game": "/tutorials/KNIFE-THROW.webp",
};

function resolveTutorialKey(game: Game): string {
  return resolveLocalGameFolder(game) ?? (slugifyGameName(game.name) || game.id);
}

/** Tutorial URLs to try, in priority order (hyphenated name, then spaced filename). */
export function getGameTutorialCandidates(game: Game): string[] {
  const key = resolveTutorialKey(game);
  const nameSlug = slugifyGameName(game.name);
  const id = game.id.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (url?: string) => {
    if (!url || !isBundledOrRemoteAsset(url) || seen.has(url)) return;
    seen.add(url);
    out.push(url);
  };

  push(GAME_TUTORIAL_BY_FOLDER[key]);
  push(GAME_TUTORIAL_BY_FOLDER[nameSlug]);
  if (nameSlug.includes("jelly") || (!isFirestoreAutoId(id) && id.includes("jelly"))) {
    push(GAME_TUTORIAL_BY_FOLDER["jelly-jumble"]);
  }
  if (nameSlug.includes("hungry") || (!isFirestoreAutoId(id) && id.includes("hungry"))) {
    push(GAME_TUTORIAL_BY_FOLDER["hungry-hole"]);
  }
  if (
    nameSlug.includes("fruit") ||
    (!isFirestoreAutoId(id) && id.includes("fruit"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER["fruit-swipe"]);
  }
  if (
    nameSlug.includes("free-fall") ||
    nameSlug.includes("freefall") ||
    (nameSlug.includes("free") && nameSlug.includes("fall")) ||
    (!isFirestoreAutoId(id) && id.includes("free") && id.includes("fall"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER["free-fall"]);
  }
  if (
    nameSlug === "goe" ||
    nameSlug.includes("guardian") ||
    (nameSlug.includes("earth") && nameSlug.includes("guard")) ||
    id === "goe" ||
    (!isFirestoreAutoId(id) && id.includes("guardian"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER.goe);
  }
  if (
    nameSlug.includes("infinite-spiral") ||
    nameSlug.includes("infinitespiral") ||
    (nameSlug.includes("infinite") && nameSlug.includes("spiral")) ||
    (!isFirestoreAutoId(id) && id.includes("infinite") && id.includes("spiral"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER["infinite-spiral"]);
  }
  if (nameSlug.includes("reflect") || (!isFirestoreAutoId(id) && id.includes("reflect"))) {
    push(GAME_TUTORIAL_BY_FOLDER.reflector);
  }
  if (
    nameSlug.includes("knock") ||
    (!isFirestoreAutoId(id) && id.includes("knock"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER.knockout);
  }
  if (
    nameSlug.includes("retro") ||
    (!isFirestoreAutoId(id) && id.includes("retro"))
  ) {
    push(GAME_TUTORIAL_BY_FOLDER["retro-blocks"]);
  }
  if (nameSlug.includes("zeno") || (!isFirestoreAutoId(id) && id.includes("zeno"))) {
    push(GAME_TUTORIAL_BY_FOLDER.zeno);
  }
  if (nameSlug.includes("knife") || (!isFirestoreAutoId(id) && id.includes("knife"))) {
    push(GAME_TUTORIAL_BY_FOLDER["knife-throw"]);
  }
  const hyphen = key.toUpperCase();
  const spaced = key.replace(/-/g, " ").toUpperCase();
  push(`/tutorials/${hyphen}.webp`);
  push(`/tutorials/${spaced}.webp`);
  if (nameSlug.includes("fruit") || key.includes("fruit")) {
    push("/tutorials/fruite-swipe.webp");
    push("/tutorials/fruit-swipe.webp");
    push("/tutorials/fruit-game.webp");
  }
  if (nameSlug.includes("hungry") || key.includes("hungry")) {
    push("/tutorials/hungry-hole.webp");
  }
  if (
    nameSlug.includes("free-fall") ||
    nameSlug.includes("freefall") ||
    key.includes("free-fall") ||
    (nameSlug.includes("free") && nameSlug.includes("fall"))
  ) {
    push("/tutorials/free-fall.webp");
    push("/tutorials/free fall.webp");
  }
  if (
    nameSlug === "goe" ||
    key === "goe" ||
    nameSlug.includes("guardian") ||
    key.includes("guardian")
  ) {
    push("/tutorials/GOE.webp");
  }
  if (
    nameSlug.includes("infinite-spiral") ||
    nameSlug.includes("infinitespiral") ||
    key.includes("infinite-spiral") ||
    (nameSlug.includes("infinite") && nameSlug.includes("spiral"))
  ) {
    push("/tutorials/INFINITE-SPIRAL.webp");
  }
  if (nameSlug.includes("reflect") || key.includes("reflect")) {
    push("/tutorials/REFLECTOR.webp");
  }
  if (nameSlug.includes("knock") || key.includes("knock")) {
    push("/tutorials/KNOCKOUT.webp");
  }
  if (nameSlug.includes("retro") || key.includes("retro")) {
    push("/tutorials/RETRO-BLOCKS.webp");
  }
  if (nameSlug.includes("zeno") || key.includes("zeno")) {
    push("/tutorials/ZENO.webp");
  }
  if (nameSlug.includes("knife") || key.includes("knife")) {
    push("/tutorials/KNIFE-THROW.webp");
  }

  return out;
}

/** Tutorial image URL for a game, or null when none is prepared yet. */
export function getGameTutorialUrl(game: Game): string | null {
  return getGameTutorialCandidates(game)[0] ?? null;
}

/** Decode the first tutorial image that exists. */
export function loadGameTutorialImage(game: Game): Promise<string | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(getGameTutorialUrl(game));
  }

  const urls = getGameTutorialCandidates(game);
  if (urls.length === 0) return Promise.resolve(null);

  return new Promise((resolve) => {
    let cancelled = false;
    let idx = 0;
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        resolve(urls[0] ?? null);
      }
    }, 2000);

    const tryNext = () => {
      if (cancelled) return;
      const url = urls[idx];
      if (!url) {
        window.clearTimeout(timeout);
        cancelled = true;
        resolve(null);
        return;
      }

      const img = new Image();
      img.decoding = "async";
      img.fetchPriority = "high";
      img.onload = () => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        cancelled = true;
        resolve(url);
      };
      img.onerror = () => {
        if (cancelled) return;
        idx += 1;
        tryNext();
      };
      img.src = url;
    };

    tryNext();
  });
}

/** localStorage key for per-game first-time tutorial seen state. */
export function getGameTutorialSeenKey(game: Game): string {
  return `arcadex_tutorial_seen:${resolveTutorialKey(game)}`;
}
