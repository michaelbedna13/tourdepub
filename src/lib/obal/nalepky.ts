// Nálepky na obal. Tři druhy:
//  a:…  nálepky, jaké bývají na opravdových deskách (Parental Advisory,
//       180 g, cenovka z Bontonlandu…), kreslené rovnou na canvas;
//  k:…  kresby úkolů z appky (vystřihované siluety);
//  i:…  ikony appky.
// Každá se kreslí kolem bodu 0,0 v jednotkách plátna (1000 = šířka obalu).
import { VYCHOZI_UKOLY } from "../data";
import { IKONY, type JmenoIkony } from "../ikony";
import { KRESBY } from "../kresby";
import { UKOL_KRESBY } from "../ukol-kresby";

type Ctx = CanvasRenderingContext2D;

export interface Nalepka {
  co: string;
  nazev: string;
  /** Rozměry v jednotkách plátna při měřítku 1. */
  w: number;
  h: number;
  /** Jde přebarvit (jednobarevné nálepky a kresby). */
  barva?: string;
  kresli: (c: Ctx, barva: string) => void;
}

const HELV = `"Helvetica Neue", Helvetica, Arial, sans-serif`;
const pismo = (px: number, vaha = 800) => `${vaha} ${px}px ${HELV}`;

/** Napíše text na střed a natáhne ho nebo stáhne přesně na šířku. Tak
 *  nálepka vypadá stejně, ať telefon dosadí Helveticu, Arial nebo Roboto. */
function natahni(c: Ctx, text: string, x: number, y: number, sirka: number, px: number, vaha = 800) {
  c.save();
  c.font = pismo(px, vaha);
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = c.measureText(text).width || 1;
  c.translate(x, y);
  c.scale(sirka / w, 1);
  c.fillText(text, 0, 0);
  c.restore();
}

/** Text na střed, nanejvýš tak široký, jak se vejde. */
function napis(c: Ctx, text: string, x: number, y: number, px: number, maxSirka: number, vaha = 800) {
  c.save();
  c.font = pismo(px, vaha);
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = c.measureText(text).width || 1;
  c.translate(x, y);
  if (w > maxSirka) c.scale(maxSirka / w, 1);
  c.fillText(text, 0, 0);
  c.restore();
}

/** Text s mezerami mezi písmeny, zarovnaný na střed (nebo zleva od x). */
function proklad(c: Ctx, text: string, x: number, y: number, px: number, mezera: number, vaha = 800, zleva = false) {
  c.save();
  c.font = pismo(px, vaha);
  c.textAlign = "left";
  c.textBaseline = "middle";
  const sirky = [...text].map((z) => c.measureText(z).width);
  const celkem = sirky.reduce((a, b) => a + b, 0) + mezera * (sirky.length - 1);
  let px0 = zleva ? x : x - celkem / 2;
  [...text].forEach((z, i) => { c.fillText(z, px0, y); px0 += sirky[i] + mezera; });
  c.restore();
}

function zaoblene(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function varovani(horni: string, stred: string, dolni: string) {
  return (c: Ctx) => {
    c.fillStyle = "#000";
    c.fillRect(-110, -66, 220, 132);
    c.strokeStyle = "#fff";
    c.lineWidth = 5;
    c.strokeRect(-103, -59, 206, 118);
    c.fillStyle = "#fff";
    c.fillRect(-97, -53, 194, 30);
    c.fillRect(-97, 25, 194, 28);
    c.fillStyle = "#000";
    natahni(c, horni, 0, -37.5, 176, 26, 900);
    natahni(c, dolni, 0, 39.5, 176, 22, 900);
    c.fillStyle = "#fff";
    natahni(c, stred, 0, 1, 184, 48, 900);
  };
}

function hvezdice(c: Ctx, cipy: number, vnejsi: number, vnitrni: number) {
  c.beginPath();
  for (let i = 0; i < cipy * 2; i++) {
    const r = i % 2 ? vnitrni : vnejsi;
    const u = (Math.PI * i) / cipy - Math.PI / 2;
    c.lineTo(Math.cos(u) * r, Math.sin(u) * r);
  }
  c.closePath();
}

// čárový kód: šířky pruhů a mezer, napevno, ať je pokaždé stejný
const KOD = [2, 1, 1, 2, 3, 1, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 1, 2, 1, 1, 3, 1, 2, 2, 1, 1, 1, 3, 2, 1, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 1, 2];

export const NALEPKY_ALB: Nalepka[] = [
  { co: "a:pa", nazev: "Parental Advisory", w: 220, h: 132,
    kresli: varovani("PARENTAL", "ADVISORY", "EXPLICIT CONTENT") },
  { co: "a:varovani", nazev: "Brněnský texty", w: 220, h: 132,
    kresli: varovani("VAROVÁNÍ", "BRNĚNSKÝ", "TEXTY") },
  { co: "a:180", nazev: "180 g", w: 170, h: 170,
    kresli: (c) => {
      c.fillStyle = "#111";
      c.beginPath(); c.arc(0, 0, 84, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#fff"; c.lineWidth = 5;
      c.beginPath(); c.arc(0, 0, 75, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#fff";
      napis(c, "180g", 0, -14, 58, 120, 900);
      natahni(c, "HEAVYWEIGHT", 0, 27, 100, 15, 800);
      natahni(c, "VINYL", 0, 45, 54, 15, 800);
    } },
  { co: "a:cena", nazev: "Cenovka", w: 180, h: 120,
    kresli: (c) => {
      c.rotate(-0.1);
      c.shadowColor = "rgba(0,0,0,.35)"; c.shadowOffsetY = 3; c.shadowBlur = 6;
      c.fillStyle = "#F9A204";
      zaoblene(c, -82, -48, 164, 96, 10); c.fill();
      c.shadowColor = "transparent";
      c.fillStyle = "#111";
      natahni(c, "BONTONLAND", 0, -26, 120, 16, 800);
      napis(c, "149,-", 0, 12, 60, 140, 900);
    } },
  { co: "a:kod", nazev: "Čárový kód", w: 200, h: 116,
    kresli: (c) => {
      c.fillStyle = "#fff";
      c.fillRect(-100, -58, 200, 116);
      c.fillStyle = "#000";
      const celkem = KOD.reduce((a, b) => a + b, 0);
      const k = 168 / celkem;
      let x = -84;
      KOD.forEach((s, i) => { if (i % 2 === 0) c.fillRect(x, -46, s * k, 66); x += s * k; });
      c.font = `500 17px ui-monospace, Menlo, monospace`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("8 594026 001", 0, 38);
    } },
  { co: "a:label", nazev: "Brnophon", w: 270, h: 64, barva: "#ffffff",
    kresli: (c, b) => {
      c.strokeStyle = b; c.fillStyle = b; c.lineWidth = 6;
      c.beginPath(); c.arc(-104, 0, 27, 0, Math.PI * 2); c.stroke();
      napis(c, "B", -104, 2, 32, 30, 900);
      c.save();
      c.font = pismo(28, 900);
      // nápis se vejde vedle kolečka, ať telefon dosadí jakékoli písmo
      const w = [...("BRNOPHON")].reduce((s, z) => s + c.measureText(z).width, 0) + 5 * 7;
      c.translate(-64, 0);
      c.scale(Math.min(1, 196 / w), 1);
      proklad(c, "BRNOPHON", 0, 2, 28, 5, 900, true);
      c.restore();
    } },
  { co: "a:novinka", nazev: "Novinka", w: 200, h: 200,
    kresli: (c) => {
      c.fillStyle = "#F9A204";
      hvezdice(c, 16, 98, 78); c.fill();
      c.rotate(-0.2);
      c.fillStyle = "#111";
      natahni(c, "NOVINKA!", 0, 2, 128, 34, 900);
    } },
  { co: "a:hit", nazev: "Obsahuje hit", w: 240, h: 116,
    kresli: (c) => {
      c.fillStyle = "#fff";
      zaoblene(c, -120, -58, 240, 116, 14); c.fill();
      c.fillStyle = "#E5331F";
      natahni(c, "OBSAHUJE HIT", 0, -30, 200, 24, 900);
      c.fillStyle = "#111";
      napis(c, "„Pivo u Ričího“ a další", 0, 4, 19, 204, 600);
      napis(c, "betelný kusy", 0, 30, 19, 204, 600);
    } },
  { co: "a:e", nazev: "E", w: 64, h: 64,
    kresli: (c) => {
      c.fillStyle = "#ddd";
      zaoblene(c, -32, -32, 64, 64, 8); c.fill();
      c.fillStyle = "#111";
      napis(c, "E", 0, 2, 48, 50, 900);
    } },
  { co: "a:stereo", nazev: "Stereo", w: 210, h: 54, barva: "#ffffff",
    kresli: (c, b) => {
      c.strokeStyle = b; c.fillStyle = b; c.lineWidth = 4;
      c.strokeRect(-103, -25, 206, 50);
      proklad(c, "STEREO", 0, 1, 28, 11, 900);
    } },
  { co: "a:limit", nazev: "Limitka", w: 236, h: 76,
    kresli: (c) => {
      c.fillStyle = "#C9A227";
      zaoblene(c, -118, -38, 236, 76, 4); c.fill();
      c.fillStyle = "#111";
      natahni(c, "LIMITED EDITION", 0, -14, 196, 21, 900);
      napis(c, "Nº 1 / 2", 0, 16, 22, 196, 900);
    } },
  { co: "a:remaster", nazev: "Remastered", w: 320, h: 56,
    kresli: (c) => {
      c.fillStyle = "#111";
      c.fillRect(-160, -28, 320, 56);
      c.fillStyle = "#C9A227";
      c.fillRect(-152, -21, 304, 2); c.fillRect(-152, 19, 304, 2);
      c.fillStyle = "#fff";
      natahni(c, "DIGITALLY REMASTERED", 0, 1, 280, 22, 800);
    } },
  { co: "a:33", nazev: "33⅓", w: 150, h: 150, barva: "#ffffff",
    kresli: (c, b) => {
      c.strokeStyle = b; c.fillStyle = b; c.lineWidth = 5;
      c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.stroke();
      napis(c, "33⅓", 0, -8, 50, 110, 900);
      natahni(c, "OT./MIN", 0, 32, 70, 15, 800);
    } },
];

// ---------- kresby a ikony ----------

const ZAJIMAVE_IKONY: JmenoIkony[] = ["piva", "koruna", "hvezda", "ohen", "trofej", "hospoda", "zamek", "sipka", "i-placka"];
const JMENA_IKON: Partial<Record<JmenoIkony, string>> = {
  piva: "půllitr", koruna: "koruna", hvezda: "hvězda", ohen: "oheň", trofej: "pohár", hospoda: "hospoda",
  zamek: "zámek", sipka: "šipka", "i-placka": "deska v obalu",
};
/** Jméno kresby pro čtečku obrazovky: název úkolu, ke kterému patří. */
const jmenoKresby = (id: string) => `kresba ${VYCHOZI_UKOLY.find((u) => u.id === id)?.nazev ?? id}`;

/** Kresba se kreslí maskou jako v appce: papír, výstřižky do něj díry.
 *  Na plátně to jde jen přes vlastní plátno (díra by jinak prořízla
 *  i fotku pod kresbou), tak se kresba nakreslí bokem a pak se otiskne. */
const otisky = new Map<string, HTMLCanvasElement>();
const OTISK = 640;

function otisk(klic: string, barva: string, kresli: (c: Ctx) => void) {
  const k = `${klic}|${barva}`;
  let o = otisky.get(k);
  if (!o) {
    o = document.createElement("canvas");
    o.width = o.height = OTISK;
    const c = o.getContext("2d")!;
    c.scale(OTISK / 100, OTISK / 100);
    c.fillStyle = barva;
    kresli(c);
    if (otisky.size > 40) otisky.delete(otisky.keys().next().value!);
    otisky.set(k, o);
  }
  return o;
}

function vrstvenaKresba(id: string, nazev: string, vrstvy: readonly (readonly [string, string])[]): Nalepka {
  return {
    co: id, nazev, w: 200, h: 200, barva: "#F2E7CF",
    kresli: (c, b) => {
      const o = otisk(id, b, (x) => {
        for (const [druh, d] of vrstvy) {
          x.globalCompositeOperation = druh === "i" ? "source-over" : "destination-out";
          x.fill(new Path2D(d));
        }
      });
      c.drawImage(o, -100, -100, 200, 200);
    },
  };
}

export const KRESBY_NALEPKY: Nalepka[] = [
  ...Object.entries(KRESBY).map(([id, d]): Nalepka => ({
    co: `k:${id}`, nazev: jmenoKresby(id), w: 200, h: 200, barva: "#F2E7CF",
    kresli: (c, b) => {
      const o = otisk(`k:${id}`, b, (x) => x.fill(new Path2D(d), "evenodd"));
      c.drawImage(o, -100, -100, 200, 200);
    },
  })),
  ...Object.entries(UKOL_KRESBY)
    .filter(([id]) => !KRESBY[id])
    .map(([id, v]) => vrstvenaKresba(`k:${id}`, jmenoKresby(id), v)),
  ...ZAJIMAVE_IKONY.map((id) => vrstvenaKresba(`i:${id}`, `ikona ${JMENA_IKON[id] ?? id}`, IKONY[id])),
];

const VSECHNY = new Map([...NALEPKY_ALB, ...KRESBY_NALEPKY].map((n) => [n.co, n]));
export const nalepka = (co: string) => VSECHNY.get(co);
