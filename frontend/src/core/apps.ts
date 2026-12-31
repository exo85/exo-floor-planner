/** Apps on TVs and speakers: a readable name instead of an id, their colour and their logo. */

export interface AppBrand {
  readonly name: string;
  /** The key of its drawing in `view/app-logos.ts`. */
  readonly logo: string | null;
  /** Dark enough for white letters. */
  readonly color: string;
}

interface App extends AppBrand {
  /** Fits its id, and also the name that a player gives. */
  readonly fits: RegExp;
}

const app = (name: string, logo: string | null, color: string, fits: RegExp): App => ({
  name,
  logo,
  color,
  fits,
});

/** The first one that fits is right. */
export const APPS: readonly App[] = [
  app("Netflix", "netflix", "#b1060f", /netflix/i),
  app("YouTube Kids", "youtubekids", "#d9252a", /youtube.*kids/i),
  app("YouTube Music", "youtubemusic", "#d9252a", /youtube.*music/i),
  app("YouTube TV", "youtube", "#d9252a", /youtube.*unplugged|^youtube tv$/i),
  app("YouTube", "youtube", "#d9252a", /youtube|smarttube/i),
  app("Spotify", "spotify", "#1a9c4b", /spotify/i),
  app("Disney+", null, "#14318a", /disney/i),
  app("Prime Video", null, "#1577b8", /prime ?video|amazonvideo|amazon\.avod/i),
  app("Plex", "plex", "#c98a12", /plexapp|\bplex(amp)?\b/i),
  app("HBO Max", "hbomax", "#4a2fb0", /hbo|^max$|\.wbd\.stream/i),
  app("Twitch", "twitch", "#7a3fe0", /twitch/i),
  app("Kodi", "kodi", "#1b86b5", /\bkodi\b|\bxbmc\b/i),
  app("Jellyfin", "jellyfin", "#7d57b8", /jellyfin/i),
  app("Emby", "emby", "#3f9a41", /\bemby\b|mb\.android/i),
  app("Apple Music", "applemusic", "#d62f45", /apple[ .]?music|apple\.(tv)?music/i),
  app("Apple TV", "appletv", "#3f434b", /apple ?tv|com\.apple\.(atve|tv)/i),
  app("Deezer", "deezer", "#8a35d6", /deezer/i),
  app("TIDAL", "tidal", "#26343f", /\btidal\b|aspiro/i),
  app("DAZN", "dazn", "#4d5a18", /\bdazn\b/i),
  app("SkyShowtime", null, "#4b2a8c", /skyshowtime/i),
  app("Paramount+", "paramountplus", "#1450c8", /paramount|\.cbs\.(app|ott)/i),
  app("SoundCloud", "soundcloud", "#c94a08", /soundcloud/i),
  app("VLC", "vlcmediaplayer", "#c96a00", /\bvlc\b/i),
  app("Crunchyroll", "crunchyroll", "#c95a0c", /crunchyroll/i),
  app("Tubi", "tubi", "#6a1fc2", /\btubi(tv)?\b/i),
  app("Pandora", "pandora", "#1f58c9", /\bpandora\b/i),
  app("Viaplay", "viaplay", "#c7224f", /viaplay/i),
  app("TV4 Play", "tv4play", "#c2281d", /tv4 ?play|\.tv4\./i),
  app("SVT Play", null, "#1f7a3a", /svt ?play/i),
  app("TVP VOD", null, "#b3202c", /tvp ?vod|\.tvp\./i),
  app("Player", null, "#a3285c", /^pl\.tvn\.player/i),
  app("Polsat Box Go", null, "#b5651d", /polsat ?box|polsatboxgo/i),
  app("MUBI", "mubi", "#1c3f94", /\bmubi\b/i),
  app("Stremio", "stremio", "#5b3fc4", /stremio/i),
  app("Audible", "audible", "#b86a05", /\baudible\b/i),
  app("ZDF", "zdf", "#c25a10", /\bzdf/i),
  app("Vimeo", "vimeo", "#0f7fb0", /\bvimeo\b/i),
  app("TED", "ted", "#c4210f", /^ted( talks)?$|\.ted\.android/i),
  app("Bandcamp", "bandcamp", "#2f7f92", /bandcamp/i),
  app("Steam Link", "steam", "#1b3a5c", /steam ?link/i),
  app("PlayStation", "playstation", "#0b4fa5", /playstation/i),
  app("Roku", "roku", "#662d91", /\broku\b/i),
  app("Google TV", "googletv", "#3a6fd0", /google ?tv|android\.(apps\.)?tv\.?launcher/i),
];

/** Ids start with the end of an internet address. Titles with dots in them do not. */
const PACKAGE =
  /^(com|org|net|tv|io|eu|app|dev|me|co|uk|de|se|pl|no|dk|fi|fr|it|es|nl|be|at|ch|cz|us|ca|au|in|br|jp|kr|ru)\.[\w-]+(\.[\w-]+)*$/;
/** Parts of an id that do not say which app it is. */
const EMPTY =
  /^(android|androidtv|androidtvapp|tv|app|apps|mobile|main|client|player|prod|release|firetv|leanback|google|livingroom)$/i;

/** Such as `com.disney.disneyplus`. */
export const isPackage = (text: string): boolean => PACKAGE.test(text);

export function appBrand(raw: string | null): AppBrand | null {
  const found = raw === null ? undefined : APPS.find(({ fits }) => fits.test(raw));
  return found ? { name: found.name, logo: found.logo, color: found.color } : null;
}

/** A name for people. Names that a player gives stay as they are. */
export function appName(raw: string): string {
  if (!isPackage(raw)) return raw;
  const brand = appBrand(raw);
  if (brand) return brand.name;
  const parts = raw.split(".").slice(1);
  const last = parts.reduce((found, part) => (EMPTY.test(part) ? found : part), parts[0]!);
  const words = last.replace(/[_-]+/g, " ").trim() || last;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
