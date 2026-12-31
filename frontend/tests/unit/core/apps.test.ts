import { describe, expect, it } from "vitest";
import { APPS, appBrand, appName, isPackage } from "../../../src/core/apps.ts";
import { APP_LOGOS } from "../../../src/view/app-logos.ts";

describe("names of apps", () => {
  it.each([
    ["com.disney.disneyplus", "Disney+", null],
    ["Disney+", "Disney+", null],
    ["com.netflix.ninja", "Netflix", "netflix"],
    ["com.google.android.youtube.tv", "YouTube", "youtube"],
    ["com.google.android.youtube.tvmusic", "YouTube Music", "youtubemusic"],
    ["com.google.android.apps.youtube.music", "YouTube Music", "youtubemusic"],
    ["com.google.android.youtube.tvunplugged", "YouTube TV", "youtube"],
    ["com.google.android.youtube.tvkids", "YouTube Kids", "youtubekids"],
    ["com.amazon.amazonvideo.livingroom", "Prime Video", null],
    ["com.wbd.stream", "HBO Max", "hbomax"],
    ["com.plexapp.android", "Plex", "plex"],
    ["org.xbmc.kodi", "Kodi", "kodi"],
    ["com.spotify.tv.android", "Spotify", "spotify"],
    ["com.apple.atve.androidtv.appletv", "Apple TV", "appletv"],
    ["com.apple.TVMusic", "Apple Music", "applemusic"],
    ["tv.twitch.android.app", "Twitch", "twitch"],
    ["se.tv4.tv4playtab", "TV4 Play", "tv4play"],
    ["se.svt.android.svtplay", "SVT Play", null],
    ["com.google.android.apps.tv.launcherx", "Google TV", "googletv"],
  ])("%s is %s", (raw, name, logo) => {
    expect(appName(raw)).toBe(name);
    expect(appBrand(raw)).toMatchObject({ name, logo });
  });

  it("makes a readable name from the id of an app that nobody knows", () => {
    expect(appName("com.example.moviebox")).toBe("Moviebox");
    expect(appName("org.example.night_radio.android.tv")).toBe("Night radio");
    expect(appName("com.example.androidtv")).toBe("Example");
  });

  it("keeps the name that a player gives, and still knows its logo", () => {
    expect(appName("Netflix (kids)")).toBe("Netflix (kids)");
    expect(appBrand("Netflix (kids)")).toMatchObject({ logo: "netflix" });
    expect(appBrand("Amazon Music")).toBeNull();
    expect(appBrand(null)).toBeNull();
  });

  it("leaves everything else as it is", () => {
    for (const name of ["HDMI 1", "Radio 1.5", "example.com", "Demo films", "Cineplex", "TV"]) {
      expect(appName(name)).toBe(name);
      expect(appBrand(name)).toBeNull();
    }
    expect(isPackage("Movie.One")).toBe(false);
  });
});

it("has a drawing for every logo, and no others", () => {
  const used = new Set(APPS.map((app) => app.logo).filter((logo) => logo !== null));
  expect(new Set(Object.keys(APP_LOGOS))).toEqual(used);
  for (const [id, path] of Object.entries(APP_LOGOS)) {
    expect(id).toMatch(/^[a-z0-9]+$/);
    expect(path).toMatch(/^[Mm][\d\s.,a-zA-Z-]+$/);
  }
});
