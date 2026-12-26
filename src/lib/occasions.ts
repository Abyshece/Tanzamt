import type { GenreKey, Lang } from "./genres";
import type { LookName } from "./looks";

export type Moment = "background" | "warmup" | "peak" | "bangers" | "winddown";
export type Crowd = "small" | "medium" | "large";
export type OccasionKey =
  | "party" | "hochzeit" | "geburtstag" | "oktoberfest" | "karneval" | "apres-ski"
  | "weihnachtsfeier" | "silvester" | "abiball" | "jga";
export type KindKey =
  | "empfang" | "dinner" | "tanz" | "feier" | "mitternacht" | "afterparty"
  | "xmas-party" | "xmas-eve" | "wichteln" | "xmas-all";

type Preset = { genres: GenreKey[]; moment: Moment; look: LookName };

/** A part of the occasion with its own music, mood and colours. */
export type Kind = Preset & {
  key: KindKey;
  /** how much of the set should be Christmas songs, 0–1 */
  christmas?: number;
};

export type Occasion = Preset & {
  key: OccasionKey;
  langs: Lang[];
  crowd: Crowd;
  /** songs carrying this tag get a boost */
  tag?: string;
  kinds?: Kind[];
};

const BOTH: Lang[] = ["de", "en"];

export const OCCASIONS: Occasion[] = [
  { key: "party", langs: BOTH, genres: [], moment: "peak", crowd: "medium", look: "day" },
  {
    key: "hochzeit", langs: BOTH, genres: ["deutschpop", "pop", "throwback", "love", "schlager"], moment: "peak", crowd: "large", tag: "hochzeit", look: "hochzeit",
    kinds: [
      { key: "empfang", genres: ["love", "pop", "deutschpop"], moment: "background", look: "empfang" },
      { key: "dinner", genres: ["love", "deutschpop", "throwback"], moment: "background", look: "dinner" },
      { key: "tanz", genres: ["love"], moment: "winddown", look: "tanz" },
      { key: "feier", genres: ["deutschpop", "pop", "throwback", "schlager"], moment: "peak", look: "feier" },
      { key: "mitternacht", genres: ["throwback", "rock", "schlager", "ballermann", "deutschrock"], moment: "bangers", look: "mitternacht" },
      { key: "afterparty", genres: ["edm", "hiphop", "deutschrap"], moment: "bangers", look: "afterparty" },
    ],
  },
  { key: "geburtstag", langs: BOTH, genres: ["deutschpop", "pop", "throwback", "hiphop"], moment: "peak", crowd: "medium", look: "geburtstag" },
  { key: "oktoberfest", langs: BOTH, genres: ["oktoberfest", "ballermann", "schlager", "rock"], moment: "bangers", crowd: "large", tag: "oktoberfest", look: "oktoberfest" },
  { key: "karneval", langs: BOTH, genres: ["karneval", "ballermann", "schlager", "ndw", "throwback"], moment: "bangers", crowd: "large", tag: "karneval", look: "karneval" },
  { key: "apres-ski", langs: BOTH, genres: ["apres-ski", "ballermann", "schlager", "throwback"], moment: "bangers", crowd: "large", tag: "apres-ski", look: "apres-ski" },
  {
    key: "weihnachtsfeier", langs: BOTH, genres: ["christmas", "deutschpop", "pop", "throwback"], moment: "warmup", crowd: "medium", look: "weihnachtsfeier",
    kinds: [
      { key: "xmas-party", genres: ["christmas", "deutschpop", "pop", "throwback"], moment: "peak", look: "xmas-party", christmas: 0.4 },
      { key: "xmas-eve", genres: ["christmas", "love"], moment: "background", look: "xmas-eve", christmas: 0.7 },
      { key: "wichteln", genres: ["christmas", "pop", "deutschpop", "ndw"], moment: "warmup", look: "wichteln", christmas: 0.5 },
      { key: "xmas-all", genres: ["christmas"], moment: "warmup", look: "xmas-all", christmas: 1 },
    ],
  },
  { key: "silvester", langs: BOTH, genres: ["deutschpop", "ballermann", "pop", "edm", "throwback"], moment: "peak", crowd: "medium", tag: "silvester", look: "silvester" },
  { key: "abiball", langs: BOTH, genres: ["deutschrap", "deutschpop", "pop", "hiphop", "edm"], moment: "peak", crowd: "large", look: "abiball" },
  { key: "jga", langs: BOTH, genres: ["ballermann", "schlager", "deutschpop", "pop", "throwback"], moment: "bangers", crowd: "small", tag: "ballermann", look: "jga" },
];

export const MOMENTS: Moment[] = ["background", "warmup", "peak", "bangers", "winddown"];
export const CROWDS: Crowd[] = ["small", "medium", "large"];

export const occasionOf = (key: OccasionKey) => OCCASIONS.find((o) => o.key === key)!;
export function kindOf(occasion: OccasionKey, kind?: KindKey) {
  return occasionOf(occasion).kinds?.find((k) => k.key === kind);
}
export const lookOf = (occasion: OccasionKey, kind?: KindKey) => kindOf(occasion, kind)?.look ?? occasionOf(occasion).look;
