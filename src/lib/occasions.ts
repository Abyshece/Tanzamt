import type { GenreKey, Lang } from "./genres";

export type Moment = "warmup" | "peak" | "bangers" | "winddown";
export type Crowd = "small" | "medium" | "large";
export type OccasionKey =
  | "party" | "hochzeit" | "geburtstag" | "oktoberfest" | "karneval" | "apres-ski"
  | "weihnachtsfeier" | "silvester" | "abiball" | "jga";

export type Occasion = {
  key: OccasionKey;
  langs: Lang[];
  genres: GenreKey[];
  moment: Moment;
  /** songs carrying this tag get a boost */
  tag?: string;
};

export const OCCASIONS: Occasion[] = [
  { key: "party", langs: ["de", "en"], genres: [], moment: "peak" },
  { key: "hochzeit", langs: ["de", "en"], genres: ["deutschpop", "pop", "throwback", "love", "schlager"], moment: "warmup", tag: "hochzeit" },
  { key: "geburtstag", langs: ["de", "en"], genres: ["deutschpop", "pop", "throwback", "hiphop"], moment: "peak" },
  { key: "oktoberfest", langs: ["de", "en"], genres: ["oktoberfest", "ballermann", "schlager", "rock"], moment: "bangers", tag: "oktoberfest" },
  { key: "karneval", langs: ["de", "en"], genres: ["karneval", "ballermann", "schlager", "ndw", "throwback"], moment: "bangers", tag: "karneval" },
  { key: "apres-ski", langs: ["de", "en"], genres: ["apres-ski", "ballermann", "schlager", "throwback"], moment: "bangers", tag: "apres-ski" },
  { key: "weihnachtsfeier", langs: ["de", "en"], genres: ["deutschpop", "ndw", "pop", "throwback", "rock"], moment: "warmup" },
  { key: "silvester", langs: ["de", "en"], genres: ["deutschpop", "ballermann", "pop", "edm", "throwback"], moment: "peak" },
  { key: "abiball", langs: ["de", "en"], genres: ["deutschrap", "deutschpop", "pop", "hiphop", "edm"], moment: "peak" },
  { key: "jga", langs: ["de", "en"], genres: ["ballermann", "schlager", "deutschpop", "pop", "throwback"], moment: "bangers", tag: "ballermann" },
];

export const MOMENTS: Moment[] = ["warmup", "peak", "bangers", "winddown"];
export const CROWDS: Crowd[] = ["small", "medium", "large"];
