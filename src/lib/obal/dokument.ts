// Obal placky: co na obalu je. Fotka s ořezem, úpravy, efekty a vrstvy
// (texty, nálepky, tahy štětcem).
//
// Všechno se měří v jednotkách plátna 1000 × 1000, ne v pixelech. Náhled
// na telefonu má ~1000 px, uložený obrázek 1440 px, a obal musí v obou
// vypadat stejně: text stejně velký, zrno stejně hrubé, rastr stejně hustý.

export type Barva = string;

export interface Orez {
  /** Posun středu fotky od středu plátna, v jednotkách plátna. */
  x: number;
  y: number;
  /** 1 = fotka právě pokryje čtverec, víc = přiblížení. */
  zoom: number;
  /** Otočení po 90°. */
  otoceni: 0 | 1 | 2 | 3;
  zrcadlo: boolean;
}

export interface Upravy {
  jas: number;       // -100..100
  kontrast: number;  // -100..100
  sytost: number;    // -100..100
  teplota: number;   // -100..100
  vybledle: number;  // 0..100
  vinetace: number;  // 0..100
}

export interface Efekty {
  duo: { zap: boolean; stin: Barva; svetlo: Barva; sila: number };
  rastr: { zap: boolean; sila: number; velikost: number };
  zrno: { zap: boolean; sila: number };
  unik: { zap: boolean; sila: number; barva: Barva; uhel: number };
  glitch: { zap: boolean; sila: number; seminko: number };
  vhs: { zap: boolean; sila: number };
  opotrebeni: { zap: boolean; sila: number; kruh: boolean; seminko: number };
}
export type JmenoEfektu = keyof Efekty;

export type StylTextu = "plne" | "obrys" | "pozadi" | "stin";

interface Umisteni {
  id: string;
  /** Střed vrstvy v jednotkách plátna. */
  x: number;
  y: number;
  /** Natočení ve stupních. */
  rot: number;
  /** Zvětšení: 1 = výchozí velikost. */
  mer: number;
}

export interface TextVrstva extends Umisteni {
  druh: "text";
  text: string;
  /** Klíč písma (soubor z pisma-seznam.ts, nebo „nadpisy“ / „outfit“). */
  pismo: string;
  barva: Barva;
  /** Barva pozadí nebo stínu. */
  barva2: Barva;
  styl: StylTextu;
  zarovnani: "left" | "center" | "right";
  /** Proklad v setinách velikosti písma. */
  proklad: number;
  verzalky: boolean;
}

export interface NalepkaVrstva extends Umisteni {
  druh: "nalepka";
  /** „a:…“ nálepka alba, „k:…“ kresba úkolu, „i:…“ ikona appky. */
  co: string;
  barva?: Barva;
}

export type Stetec = "fix" | "sprej" | "neon";

export interface TahVrstva {
  druh: "tah";
  id: string;
  /** Body tahu za sebou: x, y, x, y… v jednotkách plátna. */
  body: number[];
  barva: Barva;
  sirka: number;
  stetec: Stetec;
}

export type Vrstva = TextVrstva | NalepkaVrstva | TahVrstva;
export type Posuvna = TextVrstva | NalepkaVrstva;

export interface Dokument {
  v: 1;
  /** Je k dokumentu fotka (leží zvlášť v IndexedDB, viz uloziste.ts). */
  fotka: boolean;
  /** Barva podkladu, když fotka není. */
  pozadi: Barva;
  orez: Orez;
  upravy: Upravy;
  efekty: Efekty;
  vrstvy: Vrstva[];
}

export const novyDokument = (): Dokument => ({
  v: 1,
  fotka: false,
  pozadi: "#E5331F",
  orez: { x: 0, y: 0, zoom: 1, otoceni: 0, zrcadlo: false },
  upravy: { jas: 0, kontrast: 0, sytost: 0, teplota: 0, vybledle: 0, vinetace: 0 },
  efekty: {
    duo: { zap: false, stin: "#1C1245", svetlo: "#F2552A", sila: 100 },
    rastr: { zap: false, sila: 70, velikost: 14 },
    zrno: { zap: false, sila: 45 },
    unik: { zap: false, sila: 70, barva: "#FF8A3C", uhel: 315 },
    glitch: { zap: false, sila: 40, seminko: 7 },
    vhs: { zap: false, sila: 60 },
    opotrebeni: { zap: false, sila: 60, kruh: true, seminko: 3 },
  },
  vrstvy: [],
});

export const noveId = () => Math.random().toString(36).slice(2, 10);

export const jePosuvna = (v: Vrstva): v is Posuvna => v.druh !== "tah";

/** Dokument z úložiště. Co chybí nebo nesedí, doplní výchozí hodnotou —
 *  starší rozpracovaný obal se tak otevře i po přidání nového efektu. */
export function opravDokument(x: unknown): Dokument {
  const z = novyDokument();
  if (!x || typeof x !== "object" || (x as Dokument).v !== 1) return z;
  const d = x as Partial<Dokument>;
  const efekty = { ...z.efekty };
  for (const k of Object.keys(efekty) as JmenoEfektu[])
    (efekty as Record<string, unknown>)[k] = { ...z.efekty[k], ...(d.efekty?.[k] ?? {}) };
  return {
    v: 1,
    fotka: !!d.fotka,
    pozadi: typeof d.pozadi === "string" ? d.pozadi : z.pozadi,
    orez: { ...z.orez, ...(d.orez ?? {}) },
    upravy: { ...z.upravy, ...(d.upravy ?? {}) },
    efekty,
    vrstvy: Array.isArray(d.vrstvy) ? d.vrstvy.filter((v) => v && typeof v === "object" && "druh" in v) : [],
  };
}
