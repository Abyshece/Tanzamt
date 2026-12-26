import { Inter } from "next/font/google";

// Apple devices use their own San Francisco (first in the list in globals.css) and never
// download this; everyone else gets Inter, which is close to it. Hence no preload.
export const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
