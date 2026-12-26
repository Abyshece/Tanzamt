import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Blank, Legal } from "@/components/legal";
import { WithdrawConsent } from "@/components/withdraw-consent";
import { getDictionary, isLang } from "@/i18n";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/datenschutz">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  // TODO: remove "robots" once the blanks are filled in
  return { title: getDictionary(lang).footer.privacy, alternates: alternates(lang, "/datenschutz"), robots: { index: false } };
}

const GOOGLE = "https://policies.google.com/privacy";
const link = "text-ink underline underline-offset-4";

export default async function Privacy({ params }: PageProps<"/[lang]/datenschutz">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (lang === "de")
    return (
      <Legal
        title="Datenschutz"
        draft="Entwurf: beschreibt, was der Prototyp heute technisch tut. Die blau markierten Angaben fehlen noch. Vor dem Start rechtlich prüfen lassen."
        sections={[
          ["Verantwortlich", <p key="a"><Blank>Name, Anschrift, E-Mail</Blank></p>],
          ["Aufruf der Website", <p key="b">Beim Aufruf verarbeitet der Hosting-Anbieter technisch nötige Daten wie IP-Adresse, Zeitpunkt und aufgerufene Seite, um die Website auszuliefern und abzusichern (Art. 6 Abs. 1 lit. f DSGVO). Anbieter: <Blank>Hosting-Anbieter, Sitz, Speicherdauer, Vertrag zur Auftragsverarbeitung</Blank></p>],
          ["YouTube", <div key="c" className="grid gap-3"><p>Die Musik läuft über den eingebetteten YouTube-Player von Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Der Player wird erst geladen, wenn du beim ersten Abspielen zustimmst (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Dann erhält Google unter anderem deine IP-Adresse und die Information, welche Videos laufen, und kann Daten auf deinem Gerät speichern. Eine Übermittlung in die USA ist möglich. Mehr dazu in der <a className={link} href={GOOGLE}>Datenschutzerklärung von Google</a>.</p><WithdrawConsent label="YouTube-Einwilligung widerrufen" done="Widerrufen. Beim nächsten Abspielen wirst du wieder gefragt." /></div>],
          ["Speicher in deinem Browser", <p key="d">PAWRTY merkt sich auf deinem Gerät (localStorage) deine YouTube-Einwilligung, übersprungene Songs, deine Änderungen an den Ausschnitten und die Sets, die du speicherst. Du kannst das jederzeit über die Browser-Einstellungen löschen.</p>],
          ["Nutzungsdaten", <p key="e">Die App meldet an unseren Server, welche Songs gespielt, übersprungen, gewünscht, entfernt oder angepasst wurden, ohne Kennung und ohne Konto. Diese Meldungen werden derzeit nicht gespeichert. Wenn du einen Song suchst, geht dein Suchtext an unseren Server. Fügst du einen YouTube-Link ein, fragt unser Server den Titel bei YouTube ab; deine IP-Adresse erhält YouTube dabei nicht.</p>],
          ["Deine Rechte", <p key="f">Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Eine Einwilligung kannst du jederzeit für die Zukunft widerrufen. Beschweren kannst du dich bei einer Datenschutz-Aufsichtsbehörde, zum Beispiel <Blank>zuständige Landesbehörde</Blank></p>],
        ]}
      />
    );
  return (
    <Legal
      title="Privacy"
      draft="Draft: describes what the prototype technically does today. The details marked in blue are still missing. Have it checked by a lawyer before launch."
      sections={[
        ["Controller", <p key="a"><Blank>name, address, email</Blank></p>],
        ["Visiting the site", <p key="b">When you visit, the hosting provider processes technically necessary data such as your IP address, the time and the page requested, to deliver and secure the site (Art. 6(1)(f) GDPR). Provider: <Blank>hosting provider, location, retention period, data processing agreement</Blank></p>],
        ["YouTube", <div key="c" className="grid gap-3"><p>Music plays in the embedded YouTube player from Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland. The player only loads once you agree the first time you press Play (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Google then receives data including your IP address and which videos are playing, and may store data on your device. Data may be transferred to the USA. See <a className={link} href={GOOGLE}>Google&apos;s privacy policy</a>.</p><WithdrawConsent label="Withdraw YouTube consent" done="Withdrawn. You'll be asked again the next time you press Play." /></div>],
        ["Storage in your browser", <p key="d">PAWRTY remembers your YouTube consent, skipped songs, your changes to the clips and the sets you save on your device (localStorage). You can delete this at any time in your browser settings.</p>],
        ["Usage data", <p key="e">The app tells our server which songs were played, skipped, requested, removed or adjusted, without an identifier or account. These reports are not stored at the moment. When you search for a song, your search text goes to our server. When you paste a YouTube link, our server asks YouTube for the title; YouTube does not receive your IP address for that.</p>],
        ["Your rights", <p key="f">You have the right to access, rectification, erasure, restriction, data portability and objection. You can withdraw consent at any time for the future. You can complain to a data protection authority, for example <Blank>responsible authority</Blank></p>],
      ]}
    />
  );
}
