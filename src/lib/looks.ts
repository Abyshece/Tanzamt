// The wallpaper behind the glass. Each occasion has its own colours; the shapes stay the same.
// They have clear edges on purpose: glass only looks like glass when there is something to bend.

export type Look = { sky: string; sun: string; hill: string; ring: string };

const day: Look = { sky: "#b9e0ff", sun: "#ffb7a3", hill: "#83c6ff", ring: "#ffd9a8" };

export const LOOKS = {
  day,
  hochzeit: { sky: "#ffd9e4", sun: "#ffe3bd", hill: "#f7b3c8", ring: "#ffd3b0" },
  geburtstag: { sky: "#ffd9a6", sun: "#ffb0c8", hill: "#9ad4ff", ring: "#fff0b8" },
  oktoberfest: { sky: "#a9d2ff", sun: "#ffe0a0", hill: "#6fb2f7", ring: "#ffd98a" },
  karneval: { sky: "#ffc0b8", sun: "#ffe08a", hill: "#a5b9ff", ring: "#b9f0cf" },
  "apres-ski": { sky: "#c9ecff", sun: "#ffd2b0", hill: "#a3d8f2", ring: "#ffd9b8" },
  weihnachtsfeier: { sky: "#cdeed6", sun: "#ffc2ba", hill: "#94d3aa", ring: "#fff0c4" },
  silvester: { sky: "#d6d3ff", sun: "#ffe2a4", hill: "#a9b4ff", ring: "#ffd0ec" },
  abiball: { sky: "#cfd6ff", sun: "#ffd3b8", hill: "#a8b6ff", ring: "#c6f0ff" },
  jga: { sky: "#ffcdea", sun: "#ffd3a8", hill: "#e3b4ff", ring: "#fff3bd" },
  // a wedding from the first glass to the last song
  empfang: { sky: "#fff0c9", sun: "#ffd9e4", hill: "#f3dca0", ring: "#ffcfdb" },
  dinner: { sky: "#e6e0ff", sun: "#ffdcc2", hill: "#cdbff2", ring: "#fff4d6" },
  tanz: { sky: "#ffd9e4", sun: "#ffe3bd", hill: "#f7b3c8", ring: "#ffd3b0" },
  feier: { sky: "#ffc7d8", sun: "#ffcf9e", hill: "#ff9fb8", ring: "#ffe6a8" },
  mitternacht: { sky: "#c7ccff", sun: "#ffc4e0", hill: "#99a2f5", ring: "#ffe9a8" },
  afterparty: { sky: "#b8f0ff", sun: "#e6b8ff", hill: "#7fd4f5", ring: "#ffc4e0" },
  // Christmas
  "xmas-party": { sky: "#cdeed6", sun: "#ffb8ae", hill: "#86cc9f", ring: "#fff0c4" },
  "xmas-eve": { sky: "#d5e3ff", sun: "#ffe7b5", hill: "#a7bff0", ring: "#ffe3a8" },
  wichteln: { sky: "#ffd0ca", sun: "#d2f0d2", hill: "#f59b92", ring: "#fff0c4" },
  "xmas-all": { sky: "#d9f1ff", sun: "#ffd4cd", hill: "#b3dcf0", ring: "#ffcdc5" },
} satisfies Record<string, Look>;

export type LookName = keyof typeof LOOKS;
