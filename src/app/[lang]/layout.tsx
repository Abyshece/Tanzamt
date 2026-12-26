import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LangSwitch } from "@/components/lang-switch";
import { Wallpaper } from "@/components/wallpaper";
import { getDictionary, isLang } from "@/i18n";
import { BRAND } from "@/lib/brand";
import { inter } from "@/lib/fonts";
import { LANGS } from "@/lib/genres";
import { alternates } from "@/lib/seo";
import "../globals.css";

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const { meta } = getDictionary(lang);
  return {
    metadataBase: new URL(BRAND.siteUrl),
    title: { default: meta.title, template: `%s | ${BRAND.name}` },
    description: meta.description,
    alternates: alternates(lang),
    openGraph: { title: meta.title, description: meta.description, locale: lang === "de" ? "de_DE" : "en_GB", type: "website" },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const dict = getDictionary(lang);
  return (
    <html lang={lang} className={inter.variable}>
      <body className="min-h-dvh">
        <Wallpaper />
        <div className="mx-auto flex min-h-dvh max-w-[80rem] flex-col px-4 sm:px-6">
          <header className="flex items-center justify-between gap-4 py-3">
            {/* a full page load on purpose: it always brings you back to a fresh start */}
            <a href={`/${lang}`} className="display text-2xl">
              {BRAND.name}
            </a>
            <nav className="flex items-center gap-6">
              <Link href={`/${lang}/songs`} className="py-2 text-mute hover:text-ink">
                {dict.nav.songs}
              </Link>
              <LangSwitch to={dict.nav.otherLang} label={dict.nav.other} />
            </nav>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="mt-8 flex flex-wrap justify-between gap-x-8 gap-y-3 py-6">
            <p className="max-w-[60ch]">{dict.footer.tagline}</p>
            <p className="flex gap-5">
              <Link href={`/${lang}/impressum`} className="hover:text-ink">
                {dict.footer.impressum}
              </Link>
              <Link href={`/${lang}/datenschutz`} className="hover:text-ink">
                {dict.footer.privacy}
              </Link>
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
