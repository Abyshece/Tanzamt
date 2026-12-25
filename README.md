# PAWRTY

A party DJ for German and English hits. Pick occasion, languages, genres, moment and crowd size; PAWRTY builds a
30-song set, starts each song at the chorus and crossfades between two YouTube players. The queue refills itself.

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
| Two-deck player, crossfade, recovery | `src/lib/player-engine.ts` |
| Song list you edit | `data/seed.tsv` |
| YouTube IDs added by hand | `data/youtube-overrides.json` |
| Generated library, don't edit | `src/data/songs.json` |

## Adding songs

1. Add a line to `data/seed.tsv` (tab separated).
2. If Wikidata has no video for it, add the ID to `data/youtube-overrides.json`. The key is title plus first artist in
   lower case with dashes; `data/.cache/missing.tsv` lists the exact keys after a build.
3. `npm run catalog`. IDs whose YouTube title doesn't match the song are rejected.

Cut points come from time-stamped lyrics (LRCLIB): the lines that repeat are the chorus. Several versions of each song
are kept, and the player picks the one whose length matches the video. Lyrics themselves are not stored.

## Tests

`npm run build && npx next start -p 3210`, then `npm run test:engine` (needs Playwright). It drives the real page with a
simulated YouTube player: crossfades, skipping, broken videos, stalls, network loss, iPhone mode.

## Not done yet

- No database: skips and cut corrections stay in the browser, `/api/events` counts events and drops them.
- No accounts, saved sets or song requests.
- `impressum` and `datenschutz` are drafts with marked blanks and are set to noindex.
- Check YouTube's terms with a lawyer before launch. Commercial use, playing only parts of songs, and public events
  (GEMA) are the open questions.
