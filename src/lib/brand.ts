// On Vercel the production address is filled in automatically. Set NEXT_PUBLIC_SITE_URL to override it.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const BRAND = {
  name: "PAWRTY",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? (vercelHost ? `https://${vercelHost}` : "http://localhost:3000"),
} as const;
