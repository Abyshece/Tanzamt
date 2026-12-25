import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { archivo } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = { title: `404 | ${BRAND.name}` };

// Shown for URLs that match no route, so the language isn't known here.
export default function GlobalNotFound() {
  return (
    <html lang="de" className={archivo.variable}>
      <body className="grid min-h-dvh place-content-center gap-4 px-6">
        <h1 className="display text-4xl">Diese Seite gibt es nicht.</h1>
        <p lang="en" className="text-mute">
          This page doesn&apos;t exist.
        </p>
        <p className="flex gap-6">
          <Link href="/de" className="underline underline-offset-4">Zur Startseite</Link>
          <Link href="/en" lang="en" className="underline underline-offset-4">Go to the start page</Link>
        </p>
      </body>
    </html>
  );
}
