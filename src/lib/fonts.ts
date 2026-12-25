import { Archivo } from "next/font/google";

// One family in two widths: condensed for headings (see the "display" utility), normal for text.
export const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
