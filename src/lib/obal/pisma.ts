// Písma pro texty na obalu. Soubory (src/assets/fonts/obal/) se stahují až
// ve chvíli, kdy je editor potřebuje, ne se zbytkem appky.
import { PISMA_OBALU } from "./pisma-seznam";

export interface Pismo {
  klic: string;
  zanr: string;
  skupina: string;
  /** Jméno rodiny, pod kterým je písmo v document.fonts. */
  rodina: string;
  vaha: string;
  styl: string;
}

const SOUBORY = import.meta.glob("../../assets/fonts/obal/*.woff2", {
  query: "?url", import: "default", eager: true,
}) as Record<string, string>;

// stejné rozsahy jako v pisma.css: bez nich by prohlížeč nevěděl, který
// soubor má na „Č“ nebo „ř“ sáhnout
const LAT = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212,U+FEFF,U+FFFD";
const EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

/** Skupiny ve výběru písma: 46 písem v jedné řadě do boku se nedalo projít, po
 *  žánrových skupinách se dá rovnou sjet tam, kam kapela patří. */
export const SKUPINY_PISEM: [string, string[]][] = [
  ["Rock a metal", ["anton", "new-rocker", "bungee-shade", "metal-mania", "grenze", "pirata", "nosifer"]],
  ["Punk", ["marker", "bangers", "titan", "black-ops", "rubik-wet", "creepster"]],
  ["Elektronika", ["audiowide", "rubik-glitch", "faster", "big-shoulders", "major-mono", "press-start", "vt323", "poiret"]],
  ["Rap a street", ["rubik-mono", "sedgwick", "bungee"]],
  ["Pop a disco", ["monoton", "codystar", "shrikhand", "righteous", "bagel", "kablammo", "pacifico"]],
  ["Jazz, soul a blues", ["abril", "playfair", "limelight", "alfa-slab"]],
  ["Folk a lidovky", ["caveat", "special-elite", "rye", "sancreek", "lobster", "yellowtail"]],
  ["Ostatní", ["bebas", "syne", "cinzel", "nadpisy", "outfit"]],
];
const SKUPINA = new Map(SKUPINY_PISEM.flatMap(([s, k]) => k.map((x) => [x, s] as const)));

export const PISMA: Pismo[] = [
  // písma appky jsou v ní už načtená
  { klic: "nadpisy", zanr: "Tour de Pub", rodina: "Nadpisy", vaha: "700", styl: "normal" },
  ...PISMA_OBALU.map((p) => ({ klic: p.soubor, zanr: p.zanr, rodina: `obal-${p.soubor}`, vaha: p.vaha, styl: p.styl })),
  { klic: "outfit", zanr: "Drobný písmo", rodina: "Outfit", vaha: "700", styl: "normal" },
].map((p) => ({ ...p, skupina: SKUPINA.get(p.klic) ?? "Ostatní" }));

const PODLE_KLICE = new Map(PISMA.map((p) => [p.klic, p]));
export const pismo = (klic: string) => PODLE_KLICE.get(klic) ?? PISMA[0];

/** CSS zápis písma pro canvas i pro styl prvku. Náhradní písmo dokreslí
 *  znaky, které vybrané písmo nemá (některá neumí háčky). */
export const pismoCss = (klic: string, px: number) => {
  const p = pismo(klic);
  return `${p.styl} ${p.vaha} ${px}px "${p.rodina}", "Nadpisy", "Outfit", sans-serif`;
};

const nacitani = new Map<string, Promise<void>>();

/** Zaregistruje a stáhne písmo. Slib se splní i při chybě (bez signálu
 *  se text nakreslí náhradním písmem, ale editor nespadne). */
export function nactiPismo(klic: string): Promise<void> {
  const hotovo = nacitani.get(klic);
  if (hotovo) return hotovo;
  const p = pismo(klic);
  const zdroj = PISMA_OBALU.find((x) => x.soubor === klic);
  let slib: Promise<void>;
  if (!zdroj) {
    slib = document.fonts.load(pismoCss(klic, 40), "AÁČŘ").then(() => undefined, () => undefined);
  } else {
    const tvary: FontFace[] = [];
    for (const [druh, rozsah] of [["lat", LAT], ["ext", EXT]] as const) {
      const url = SOUBORY[`../../assets/fonts/obal/${zdroj.soubor}-${druh}.woff2`];
      if (!url) continue;
      const f = new FontFace(p.rodina, `url(${url}) format("woff2")`,
        { weight: p.vaha, style: p.styl, unicodeRange: rozsah });
      document.fonts.add(f);
      tvary.push(f);
    }
    slib = Promise.all(tvary.map((f) => f.load())).then(() => undefined, () => undefined);
  }
  nacitani.set(klic, slib);
  return slib;
}

export const jeNactene = (klic: string) => nacitani.has(klic);
