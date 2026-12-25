import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Blank, Legal } from "@/components/legal";
import { getDictionary, isLang } from "@/i18n";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/impressum">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  // TODO: remove "robots" once the blanks are filled in
  return { title: getDictionary(lang).footer.impressum, alternates: alternates(lang, "/impressum"), robots: { index: false } };
}

export default async function Impressum({ params }: PageProps<"/[lang]/impressum">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (lang === "de")
    return (
      <Legal
        title="Impressum"
        draft="Entwurf: Die blau markierten Angaben fehlen noch. Vor dem Start ausfüllen und rechtlich prüfen lassen."
        sections={[
          ["Angaben gemäß § 5 DDG", <p key="a"><Blank>Vor- und Nachname oder Firma mit Rechtsform</Blank><br /><Blank>Straße und Hausnummer</Blank><br /><Blank>PLZ und Ort</Blank></p>],
          ["Kontakt", <p key="b">E-Mail: <Blank>E-Mail-Adresse</Blank><br />Telefon: <Blank>Telefonnummer</Blank></p>],
          ["Register und Umsatzsteuer", <p key="c">Falls vorhanden: <Blank>Handelsregister und Nummer</Blank>, <Blank>USt-IdNr.</Blank></p>],
          ["Verantwortlich für den Inhalt", <p key="d"><Blank>Name und Anschrift, falls § 18 Abs. 2 MStV gilt</Blank></p>],
        ]}
      />
    );
  return (
    <Legal
      title="Legal notice"
      draft="Draft: the details marked in blue are still missing. Fill them in and have them checked by a lawyer before launch."
      sections={[
        ["Information under § 5 DDG (Germany)", <p key="a"><Blank>full name, or company with legal form</Blank><br /><Blank>street and number</Blank><br /><Blank>postcode and city</Blank></p>],
        ["Contact", <p key="b">Email: <Blank>email address</Blank><br />Phone: <Blank>phone number</Blank></p>],
        ["Register and VAT", <p key="c">If applicable: <Blank>commercial register and number</Blank>, <Blank>VAT ID</Blank></p>],
        ["Responsible for content", <p key="d"><Blank>name and address, if § 18 (2) MStV applies</Blank></p>],
      ]}
    />
  );
}
