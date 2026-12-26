import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { Strip } from "@/components/strip";
import { getDictionary, isLang } from "@/i18n";
import { fmt } from "@/i18n/format";
import { listedGenres, songsIn } from "@/lib/catalog";
import { fmtTime, LANGS, SEASONAL, type GenreKey } from "@/lib/genres";
import { alternates } from "@/lib/seo";

const LISTED = 200; // the biggest genres have over a thousand songs

export function generateStaticParams() {
  return [...new Set(LANGS.flatMap((l) => listedGenres(l)))].map((genre) => ({ genre }));
}

function find(genre: string) {
  // Christmas exists in both languages, everything else in one
  const listed = LANGS.filter((l) => (listedGenres(l) as string[]).includes(genre));
  const langs = genre === SEASONAL ? LANGS : listed;
  return listed.length ? { genre: genre as GenreKey, songs: langs.flatMap((l) => songsIn(l, genre as GenreKey)) } : null;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/songs/[genre]">): Promise<Metadata> {
  const { lang, genre } = await params;
  const hit = find(genre);
  if (!isLang(lang) || !hit) return {};
  const dict = getDictionary(lang);
  const vars = { genre: hit.genre === "christmas" ? dict.songsPage.christmas : dict.genres[hit.genre], n: hit.songs.length };
  return {
    title: fmt(dict.songsPage.genreTitle, vars),
    description: fmt(dict.songsPage.genreIntro, vars),
    alternates: alternates(lang, `/songs/${genre}`),
  };
}

export default async function GenreSongs({ params }: PageProps<"/[lang]/songs/[genre]">) {
  const { lang, genre } = await params;
  const hit = find(genre);
  if (!isLang(lang) || !hit) notFound();
  const dict = getDictionary(lang);
  const t = dict.songsPage;
  const vars = { genre: hit.genre === "christmas" ? dict.songsPage.christmas : dict.genres[hit.genre], n: hit.songs.length };
  return (
    <div className="mx-auto max-w-5xl py-8">
      <Link href={`/${lang}/songs`} className="inline-block py-2 text-mute underline underline-offset-4 hover:text-ink">
        {t.all}
      </Link>
      <h1 className="display mt-4 text-5xl sm:text-6xl">{fmt(t.genreTitle, vars)}</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-mute">{fmt(t.genreIntro, vars)}</p>
      <Link href={`/${lang}?g=${genre}&play=1`} className="liquid mt-6" data-look="flat-tint">
        <Icon name="play" />
        {t.cta}
      </Link>
      <div className="card mt-8 p-3.5">
      <table className="w-full text-left">
        <thead className="text-mute">
          <tr className="border-b border-line">
            <th className="py-2 pr-4 pl-3 font-normal">{t.colSong}</th>
            <th className="hidden py-2 pr-4 font-normal sm:table-cell">{t.colYear}</th>
            <th className="py-2 pr-4 text-right font-normal">{t.colIn}</th>
            <th className="hidden w-1/4 py-2 font-normal md:table-cell" aria-hidden="true" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {hit.songs.slice(0, LISTED).map((s) => (
            <tr key={s.id}>
              <td className="py-3 pr-4 pl-3">
                <span className="font-semibold">{s.title}</span> <span className="text-mute">{s.artist}</span>
              </td>
              <td className="hidden py-3 pr-4 text-mute sm:table-cell">{s.year}</td>
              <td className="py-3 pr-4 text-right">{fmtTime(s.entry)}</td>
              <td className="hidden py-3 md:table-cell">
                <Strip entry={s.entry} end={s.exit} len={s.videoSec ?? s.trackSec} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {hit.songs.length > LISTED && <p className="px-3 pt-4 pb-2 text-mute">{fmt(t.rest, { n: hit.songs.length - LISTED })}</p>}
      </div>
    </div>
  );
}
