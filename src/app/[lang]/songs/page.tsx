import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, isLang } from "@/i18n";
import { fmt } from "@/i18n/format";
import { listedGenres, songsIn } from "@/lib/catalog";
import { LANGS } from "@/lib/genres";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/songs">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const { songsPage } = getDictionary(lang);
  return { title: songsPage.title, description: songsPage.intro, alternates: alternates(lang, "/songs") };
}

export default async function Songs({ params }: PageProps<"/[lang]/songs">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const dict = getDictionary(lang);
  return (
    <div className="py-10">
      <h1 className="display text-5xl">{dict.songsPage.title}</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-mute">{dict.songsPage.intro}</p>
      {LANGS.map((l) => (
        <section key={l} className="mt-10">
          <h2 className="mb-2 text-lg font-bold">{dict.langs[l]}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {listedGenres(l).map((g) => {
              const songs = songsIn(l, g);
              return (
                <li key={g}>
                  <Link href={`/${lang}/songs/${g}`} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 py-4 hover:bg-panel">
                    <span className="display w-64 text-2xl">{dict.genres[g]}</span>
                    <span className="min-w-0 flex-1 basis-60 text-mute">
                      {songs.slice(0, 3).map((s) => s.title).join(", ")}
                    </span>
                    <span className="text-mute">{fmt(dict.songsPage.songsCount, { n: songs.length })}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
