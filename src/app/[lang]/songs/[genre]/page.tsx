import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Strip } from "@/components/strip";
import { getDictionary, isLang } from "@/i18n";
import { fmt } from "@/i18n/format";
import { listedGenres, songsIn } from "@/lib/catalog";
import { fmtTime, LANGS } from "@/lib/genres";
import { alternates } from "@/lib/seo";

export function generateStaticParams() {
  return LANGS.flatMap((l) => listedGenres(l)).map((genre) => ({ genre }));
}

function find(genre: string) {
  for (const l of LANGS) {
    const g = listedGenres(l).find((x) => x === genre);
    if (g) return { genre: g, songs: songsIn(l, g) };
  }
  return null;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/songs/[genre]">): Promise<Metadata> {
  const { lang, genre } = await params;
  const hit = find(genre);
  if (!isLang(lang) || !hit) return {};
  const dict = getDictionary(lang);
  const vars = { genre: dict.genres[hit.genre], n: hit.songs.length };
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
  const vars = { genre: dict.genres[hit.genre], n: hit.songs.length };
  return (
    <div className="py-10">
      <Link href={`/${lang}/songs`} className="text-mute underline underline-offset-4 hover:text-ink">
        {t.all}
      </Link>
      <h1 className="display mt-4 text-5xl">{fmt(t.genreTitle, vars)}</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-mute">{fmt(t.genreIntro, vars)}</p>
      <Link href={`/${lang}?g=${genre}`} className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-a px-6 font-bold text-ground hover:opacity-90">
        {t.cta}
      </Link>
      <table className="mt-10 w-full text-left">
        <thead className="text-sm text-mute">
          <tr className="border-b border-line">
            <th className="py-2 pr-4 font-normal">{t.colSong}</th>
            <th className="hidden py-2 pr-4 font-normal sm:table-cell">{t.colYear}</th>
            <th className="py-2 pr-4 text-right font-normal">{t.colIn}</th>
            <th className="hidden w-1/4 py-2 font-normal md:table-cell" aria-hidden="true" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {hit.songs.map((s) => (
            <tr key={s.id}>
              <td className="py-3 pr-4">
                <span className="font-semibold">{s.title}</span> <span className="text-mute">{s.artist}</span>
              </td>
              <td className="hidden py-3 pr-4 text-mute sm:table-cell">{s.year}</td>
              <td className="py-3 pr-4 text-right">{fmtTime(s.entry)}</td>
              <td className="hidden py-3 md:table-cell">
                <Strip entry={s.entry} end={s.exit} len={s.videoSec ?? s.trackSec} deck="A" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
