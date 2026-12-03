// Stáhne písma pro editor obalu placky (src/obrazovky/Obal.tsx) do
// src/assets/fonts/obal/ a zapíše jejich seznam do src/lib/obal/pisma-seznam.ts.
//
// Každý si vymyslí vlastní žánr, tak je tu písmo skoro na každý: od dechovky
// po black metal. Bere se latin + latin-ext (bez ext by chybělo ř, ě, ů).
// Háčky ale neumí všechna: Mišák je chtěl i tak (Rye, Metal Mania, Permanent
// Marker…), chybějící písmeno pak telefon dokreslí náhradním písmem. Stahuje se jednou
// při vývoji; do telefonu se písmo dostane, až když ho editor potřebuje.
// Spuštění: node scripts/stahni-pisma-obalu.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

// [žánr, rodina na Google Fonts, osy (nebo ""), jméno souboru]
const PISMA = [
  ["Indie", "Bebas Neue", "", "bebas"],
  ["Rock", "Anton", "", "anton"],
  ["Hip hop", "Rubik Mono One", "", "rubik-mono"],
  ["Street", "Bungee", "", "bungee"],
  ["Disco", "Monoton", "", "monoton"],
  ["Black metal", "Pirata One", "", "pirata"],
  ["Heavy metal", "Metal Mania", "", "metal-mania"],
  ["Folk metal", "Grenze Gotisch", "wght@900", "grenze"],
  ["Arena rock", "Bungee Shade", "", "bungee-shade"],
  ["Hard rock", "New Rocker", "", "new-rocker"],
  ["Splatter", "Nosifer", "", "nosifer"],
  ["Hardcore", "Black Ops One", "", "black-ops"],
  ["Punk", "Permanent Marker", "", "marker"],
  ["Horror", "Creepster", "", "creepster"],
  ["Horror punk", "Rubik Wet Paint", "", "rubik-wet"],
  ["Ska", "Bangers", "", "bangers"],
  ["Techno", "Rubik Glitch", "", "rubik-glitch"],
  ["Synthwave", "Audiowide", "", "audiowide"],
  ["Drum & bass", "Faster One", "", "faster"],
  ["Industrial", "Big Shoulders Stencil", "wght@900", "big-shoulders"],
  ["Minimal", "Major Mono Display", "", "major-mono"],
  ["Chiptune", "Press Start 2P", "", "press-start"],
  ["Lo-fi", "VT323", "", "vt323"],
  ["Rap", "Sedgwick Ave Display", "", "sedgwick"],
  ["Funk", "Shrikhand", "", "shrikhand"],
  ["Soul", "Abril Fatface", "", "abril"],
  ["Jazz", "Playfair Display", "ital,wght@1,900", "playfair"],
  ["Kabaret", "Limelight", "", "limelight"],
  ["Glam", "Codystar", "", "codystar"],
  ["Sedmdesátky", "Righteous", "", "righteous"],
  ["Bubblegum", "Bagel Fat One", "", "bagel"],
  ["Pop punk", "Titan One", "", "titan"],
  ["Ambient", "Poiret One", "", "poiret"],
  ["Blues", "Alfa Slab One", "", "alfa-slab"],
  ["Psychedelie", "Kablammo", "", "kablammo"],
  ["Surf", "Pacifico", "", "pacifico"],
  ["Šlágr", "Yellowtail", "", "yellowtail"],
  ["Country", "Rye", "", "rye"],
  ["Western", "Sancreek", "", "sancreek"],
  ["Dechovka", "Lobster", "", "lobster"],
  ["Folk", "Caveat", "wght@700", "caveat"],
  ["Písničkář", "Special Elite", "", "special-elite"],
  ["Epos", "Cinzel Decorative", "wght@900", "cinzel"],
  ["Avantgarda", "Syne", "wght@800", "syne"],
];

const slozka = new URL("../src/assets/fonts/obal/", import.meta.url);
mkdirSync(slozka, { recursive: true });

const seznam = [];
for (const [zanr, rodina, osy, zaklad] of PISMA) {
  const css = await (await fetch(
    `https://fonts.googleapis.com/css2?family=${rodina.replace(/ /g, "+")}${osy ? ":" + osy : ""}&display=swap`,
    { headers: { "User-Agent": UA } })).text();
  let vaha = "400", styl = "normal";
  const mam = [];
  for (const blok of css.split("@font-face").slice(1)) {
    const url = blok.match(/url\((https:[^)]+)\)/)?.[1];
    const rozsah = blok.match(/unicode-range:\s*([^;]+);/)?.[1] || "";
    vaha = blok.match(/font-weight:\s*(\d+)/)?.[1] || vaha;
    styl = blok.match(/font-style:\s*(\w+)/)?.[1] || styl;
    const druh = rozsah.includes("U+0000-00FF") ? "lat" : rozsah.includes("U+0100-02BA") ? "ext" : null;
    if (!url || !druh) continue;
    const data = Buffer.from(await (await fetch(url, { headers: { "User-Agent": UA } })).arrayBuffer());
    writeFileSync(new URL(`${zaklad}-${druh}.woff2`, slozka), data);
    mam.push(druh);
    console.log(`${zaklad}-${druh}.woff2`.padEnd(28), String(data.length).padStart(6), "B");
  }
  if (!mam.includes("lat")) throw new Error(`${rodina}: chybí latin`);
  seznam.push({ zanr, rodina, soubor: zaklad, vaha, styl, ext: mam.includes("ext") });
}

writeFileSync(new URL("../src/lib/obal/pisma-seznam.ts", import.meta.url),
  `// Generuje scripts/stahni-pisma-obalu.mjs – needitovat ručně.\n` +
  `export interface PismoObalu { zanr: string; rodina: string; soubor: string; vaha: string; styl: string; ext: boolean }\n` +
  `export const PISMA_OBALU: PismoObalu[] = [\n` +
  seznam.map((p) => `  ${JSON.stringify(p)},`).join("\n") + `\n];\n`);
console.log(seznam.length, "písem");
