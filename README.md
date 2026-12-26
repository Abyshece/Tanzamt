# PAWRTY

A party DJ for German and English hits. Pick what you are celebrating and press start: PAWRTY builds a set, starts each
song at the chorus and crossfades between two YouTube players. The queue refills itself.

While it plays you can reorder, remove and add songs (from the library or with a YouTube link), jump inside a song, play
one in full, adjust where a song comes in and goes out, change the mood from the next song on, and save the set. Two quick
skips of the same kind of music and there is less of it from then on.

## Run it

    npm install
    npm run dev          # http://localhost:3000

On Vercel no settings are needed: the site address for canonical links and the sitemap is filled in automatically. Elsewhere,
set `NEXT_PUBLIC_SITE_URL`.

## Where things are

| What | Where |
|---|---|
| Product name | `src/lib/brand.ts` (also spelled out in the texts in `src/i18n/`) |
| German / English texts | `src/i18n/de.ts`, `src/i18n/en.ts` |
| How sets are picked | `src/lib/set-builder.ts` |
| Two-deck player, crossfade, recovery, queue | `src/lib/player-engine.ts` |
| Start screen / player screen | `src/components/setup.tsx`, `src/components/player.tsx` |
| Occasions, parts of a wedding, kinds of Christmas | `src/lib/occasions.ts` |
| Wallpaper colours | `src/lib/looks.ts` |
| Glass | `src/lib/glass/`, `src/components/glass/` |
| Song list you edit | `data/seed.tsv` |
| YouTube IDs added by hand | `data/youtube-overrides.json` |
| Generated library, don't edit | `src/data/songs.json` |

## Glass

The glass is a port of [Backdrop](https://github.com/Kyant0/AndroidLiquidGlass), an Android library. Chromium browsers bend
the live page with an SVG displacement map. Safari and Firefox can't do that, so there WebGL draws the bent rim from our own
wallpaper and the middle is a normal blur. Add `?glass` to the address to see that version in Chromium.

A pane of glass inside another one only sees its parent, so buttons on sheets are flat, and glass buttons sit directly on the
page. The wallpaper has clear edges on purpose: without them there is nothing to bend.

## Adding songs

1. Add a line at the end of `data/seed.tsv` (tab separated).
2. If Wikidata has no video for it, add the ID to `data/youtube-overrides.json`. The key is title plus first artist in
   lower case with dashes; `data/.cache/missing.tsv` lists the exact keys after a build. For many songs at once,
   `scripts/find-videos.mjs` looks through the artists' official channels and checks what it finds. Look over the
   result: studio versions and official videos belong first, live recordings and remixes don't.
3. Optional: how well known the song is, from 0 to 100, in `data/popularity.json` (same key). It is the song's place
   among songs of its language and decade, taken from Deezer. Sets prefer well-known songs; without a value a song
   counts as average.
4. `npm run catalog`. IDs whose YouTube title doesn't match the song are rejected, and videos from Wikidata must also
   name the artist (it lists covers too).

Cut points come from time-stamped lyrics (LRCLIB): the lines that repeat are the chorus. Several versions of each song
are kept, and the player picks the one whose length matches the video. Lyrics themselves are not stored.

## Tests

`npm run build && npx next start -p 3210`, then `npm run test:engine` (needs Playwright). It drives the real page with a
simulated YouTube player: crossfades, skipping, broken videos, stalls, network loss, iPhone mode, every way to change the
queue, saved sets, and that nothing ever covers the players. Name scenarios to run only those: `node tests/engine.mjs queue`.

## Not done yet

- No database and no accounts: saved sets, skips and adjusted clips stay in the browser, `/api/events` counts events and
  drops them.
- The glass was checked in Chromium only, including the version for Safari and Firefox.
- `impressum` and `datenschutz` are drafts with marked blanks and are set to noindex.
- Check YouTube's terms with a lawyer before launch. Commercial use, playing only parts of songs, and public events
  (GEMA) are the open questions.

## Licenses

Work by others is listed in `licenses/`.
