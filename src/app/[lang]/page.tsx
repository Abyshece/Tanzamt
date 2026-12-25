import { notFound } from "next/navigation";
import { DjApp } from "@/components/dj-app";
import { HeroMix } from "@/components/hero-mix";
import { getDictionary, isLang } from "@/i18n";
import { fmt } from "@/i18n/format";
import { genreCounts, SONGS, songById } from "@/lib/catalog";
import { toCue } from "@/lib/set-builder";

const HERO_SONGS = ["99-luftballons-nena", "atemlos-durch-die-nacht-helene-fischer", "shut-up-and-dance-walk-the-moon"];

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const dict = getDictionary(lang);
  const cues = HERO_SONGS.map(songById).filter((s) => !!s).slice(0, 3).map((s) => toCue(s, "medium"));
  const de = SONGS.filter((s) => s.lang === "de").length;

  return (
    <DjApp
      dict={dict}
      lang={lang}
      counts={genreCounts()}
      hero={
        <div>
          <h1 className="display text-5xl sm:text-6xl xl:text-7xl">{dict.hero.kicker}</h1>
          <p className="mt-5 max-w-[52ch] text-lg text-mute">{dict.hero.sub}</p>
          <div className="hidden lg:block">
            <HeroMix cues={cues} />
          </div>
          <p className="mt-6 text-mute">{fmt(dict.hero.stats, { songs: SONGS.length, de, en: SONGS.length - de })}</p>
        </div>
      }
    >
      <ul className="grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
        {dict.hero.how.map(([title, text]) => (
          <li key={title}>
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="mt-1 text-mute">{text}</p>
          </li>
        ))}
      </ul>
    </DjApp>
  );
}
