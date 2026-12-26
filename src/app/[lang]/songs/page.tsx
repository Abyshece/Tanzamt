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
    <div className="mx-auto max-w-5xl py-8">
      <h1 className="display text-5xl sm:text-6xl">{dict.songsPage.title}</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-mute">{dict.songsPage.intro}</p>
      {LANGS.map((l) => (
        <section key={l} className="card mt-8 p-3.5">
          <h2 className="mb-2 px-3 text-xl font-bold">{dict.langs[l]}</h2>
          <ul className="rows">
            {listedGenres(l).map((g) => {
              const songs = songsIn(l, g);
              return (
                <li key={g}>
                  <Link href={`/${lang}/songs/${g}`} className="row flex-wrap gap-x-5 gap-y-0 hover:bg-raised">
                    <b className="w-52 text-xl tracking-tight">{dict.genres[g]}</b>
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
