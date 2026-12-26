import { notFound } from "next/navigation";
import { DjApp } from "@/components/dj-app";
import { getDictionary, isLang } from "@/i18n";
import { fmt } from "@/i18n/format";
import { artists, SONGS } from "@/lib/catalog";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const dict = getDictionary(lang);
  const de = SONGS.filter((s) => s.lang === "de").length;
  return <DjApp dict={dict} lang={lang} artists={artists()} about={fmt(dict.setup.about, { songs: SONGS.length, de })} />;
}
