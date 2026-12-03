// Vykreslení obalu do canvasu. Jde to ve třech patrech:
//  1. fotka s ořezem, úpravami a efekty (počítá se po pixelech, je to
//     nejdražší, tak se drží v mezipaměti a přepočítá, jen když se změní);
//  2. vrstvy: texty, nálepky, tahy štětcem (kreslí se pokaždé, tahání
//     nálepky prstem tak nepřepočítává fotku);
//  3. opotřebení navrch přes všechno, jako by obal léta ležel v bedně.
//
// Úpravy se nepočítají přes ctx.filter: Safari ho na canvasu neumí.
import type { Dokument, Efekty, NalepkaVrstva, Orez, Posuvna, TahVrstva, TextVrstva, Vrstva } from "./dokument";
import { nalepka } from "./nalepky";
import { pismoCss } from "./pisma";
import papirUrl from "../../assets/papir-zmuchlany.png";

type Ctx = CanvasRenderingContext2D;
export const JEDNOTKY = 1000;

// ---------- barvy, náhoda ----------

export function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${Math.max(0, Math.min(1, a))})`;

/** Náhoda se semínkem: zrno, glitch i oděrky musí být při každém
 *  překreslení stejné, jinak by obal při každém posunutí nálepky zablikal. */
function nahoda(seminko: number) {
  let s = seminko * 2654435761 >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 0xffff;
}

// ---------- fotka a ořez ----------

export interface Fotka { img: HTMLImageElement; klic: number }

/** Rozměry fotky po otočení. */
export function rozmerFotky(img: HTMLImageElement, o: Orez) {
  const w = img.naturalWidth, h = img.naturalHeight;
  return o.otoceni % 2 ? { w: h, h: w } : { w, h };
}

export const meritkoFotky = (img: HTMLImageElement, o: Orez) => {
  const r = rozmerFotky(img, o);
  return (JEDNOTKY / Math.min(r.w, r.h)) * o.zoom;
};

/** Ořez, při kterém fotka pořád zakrývá celý čtverec. */
export function omezOrez(img: HTMLImageElement, o: Orez): Orez {
  const zoom = Math.max(1, Math.min(6, o.zoom));
  const r = rozmerFotky(img, o);
  const s = (JEDNOTKY / Math.min(r.w, r.h)) * zoom;
  const mx = Math.max(0, (r.w * s - JEDNOTKY) / 2);
  const my = Math.max(0, (r.h * s - JEDNOTKY) / 2);
  return { ...o, zoom, x: Math.max(-mx, Math.min(mx, o.x)), y: Math.max(-my, Math.min(my, o.y)) };
}

function kresliFotku(c: Ctx, img: HTMLImageElement, o: Orez) {
  const s = meritkoFotky(img, o);
  c.save();
  c.translate(JEDNOTKY / 2 + o.x, JEDNOTKY / 2 + o.y);
  if (o.zrcadlo) c.scale(-1, 1);
  c.rotate((o.otoceni * Math.PI) / 2);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  c.imageSmoothingQuality = "high";
  c.drawImage(img, -w / 2, -h / 2, w, h);
  c.restore();
}

// ---------- po pixelech ----------

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

function upravyAZaklad(px: Uint8ClampedArray, d: Dokument) {
  const u = d.upravy, duo = d.efekty.duo;
  const g = Math.pow(2, -u.jas / 100 * 1.1);
  const k = u.kontrast >= 0 ? 1 + (u.kontrast / 100) * 1.4 : 1 + (u.kontrast / 100) * 0.75;
  const t = u.teplota / 100;
  const zved = (u.vybledle / 100) * 0.24, srazit = (u.vybledle / 100) * 0.08;
  const posun = [t * 0.09, t * 0.015, -t * 0.1];
  const lut = [0, 1, 2].map((kanal) => {
    const l = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      let x = Math.pow(i / 255, g);
      x = (x - 0.5) * k + 0.5 + posun[kanal];
      x = Math.max(0, Math.min(1, x));
      l[i] = Math.round((zved + x * (1 - zved - srazit)) * 255);
    }
    return l;
  });
  const sat = 1 + u.sytost / 100;
  const [sr, sg, sb] = rgb(duo.stin), [lr, lg, lb] = rgb(duo.svetlo);
  const da = duo.zap ? duo.sila / 100 : 0;
  const [L0, L1, L2] = lut;
  // histogram jasu pro duotone: tóny fotky se roztáhnou od stínové barvy
  // po světlou, jinak by z tmavé fotky vyšla jen stínová barva
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    let r = L0[px[i]], gg = L1[px[i + 1]], b = L2[px[i + 2]];
    if (sat !== 1) {
      const l = lum(r, gg, b);
      r = l + (r - l) * sat; gg = l + (gg - l) * sat; b = l + (b - l) * sat;
    }
    px[i] = r; px[i + 1] = gg; px[i + 2] = b;
    if (da > 0) hist[lum(px[i], px[i + 1], px[i + 2]) | 0]++;
  }
  if (da <= 0) return;
  const pocet = px.length / 4;
  let dole = 0, nahore = 255, soucet = 0;
  for (let i = 0; i < 256; i++) { soucet += hist[i]; if (soucet >= pocet * 0.02) { dole = i; break; } }
  soucet = 0;
  for (let i = 255; i >= 0; i--) { soucet += hist[i]; if (soucet >= pocet * 0.02) { nahore = i; break; } }
  const rozsah = Math.max(40, nahore - dole);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], gg = px[i + 1], b = px[i + 2];
    const l = Math.max(0, Math.min(1, (lum(r, gg, b) - dole) / rozsah));
    px[i] = r + (sr + (lr - sr) * l - r) * da;
    px[i + 1] = gg + (sg + (lg - sg) * l - gg) * da;
    px[i + 2] = b + (sb + (lb - sb) * l - b) * da;
  }
}

function rastr(px: Uint8ClampedArray, S: number, e: Efekty) {
  const bunka = Math.max(2, (e.rastr.velikost * S) / JEDNOTKY);
  const a = e.rastr.sila / 100;
  const zdroj = px.slice();
  const K = Math.SQRT1_2;
  const duo = e.duo.zap;
  const ink = rgb(e.duo.stin), papir = rgb(e.duo.svetlo);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // mřížka natočená o 45°, jako u tiskového rastru
      const u = (x + y) * K, v = (y - x) * K;
      const cu = (Math.floor(u / bunka) + 0.5) * bunka, cv = (Math.floor(v / bunka) + 0.5) * bunka;
      const sx = Math.max(0, Math.min(S - 1, Math.round((cu - cv) * K)));
      const sy = Math.max(0, Math.min(S - 1, Math.round((cu + cv) * K)));
      const si = (sy * S + sx) * 4, i = (y * S + x) * 4;
      const r0 = zdroj[si], g0 = zdroj[si + 1], b0 = zdroj[si + 2];
      const l = lum(r0, g0, b0) / 255;
      // plocha tečky = kolik má místo tmy, jako u opravdového tisku
      const pol = bunka * Math.sqrt((1 - l) / Math.PI) * 1.08;
      const pokryti = Math.max(0, Math.min(1, pol - Math.hypot(u - cu, v - cv) + 0.5));
      let ir, ig, ib, pr, pg, pb;
      if (duo) {
        [ir, ig, ib] = ink; [pr, pg, pb] = papir;
      } else {
        // novinový tisk: tečky v tmavé barvě místa na světlém papíře
        ir = r0 * 0.28; ig = g0 * 0.28; ib = b0 * 0.28;
        pr = 244 + (r0 - 244) * 0.32; pg = 238 + (g0 - 238) * 0.32; pb = 226 + (b0 - 226) * 0.32;
      }
      const rr = pr + (ir - pr) * pokryti, rg = pg + (ig - pg) * pokryti, rb = pb + (ib - pb) * pokryti;
      px[i] = zdroj[i] + (rr - zdroj[i]) * a;
      px[i + 1] = zdroj[i + 1] + (rg - zdroj[i + 1]) * a;
      px[i + 2] = zdroj[i + 2] + (rb - zdroj[i + 2]) * a;
    }
  }
}

function glitch(px: Uint8ClampedArray, S: number, e: Efekty) {
  const a = e.glitch.sila / 100;
  const n = nahoda(e.glitch.seminko);
  const zdroj = px.slice();
  const rozpad = Math.round(a * 0.022 * S) + 1;
  const radek = new Float32Array(S);
  const prohod = new Uint8Array(S);
  const pruhu = 3 + Math.floor(a * 12);
  for (let j = 0; j < pruhu; j++) {
    const y0 = Math.floor(n() * S), h = Math.floor((0.008 + n() * 0.07) * S);
    const posun = (n() - 0.5) * 2 * a * 0.16 * S;
    const swap = n() < 0.35 ? 1 : 0;
    for (let y = y0; y < Math.min(S, y0 + h); y++) { radek[y] = posun; prohod[y] = swap; }
  }
  const vezmi = (x: number, y: number, k: number) => {
    const xx = ((Math.round(x) % S) + S) % S;
    return zdroj[(y * S + xx) * 4 + k];
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const sx = x - radek[y];
      const i = (y * S + x) * 4;
      let r = vezmi(sx - rozpad, y, 0), g = vezmi(sx, y, 1), b = vezmi(sx + rozpad, y, 2);
      if (prohod[y]) { const t = r; r = b; b = t; }
      px[i] = r; px[i + 1] = g; px[i + 2] = b;
    }
  }
}

function vhs(px: Uint8ClampedArray, S: number, e: Efekty) {
  const a = e.vhs.sila / 100;
  const n = nahoda(11);
  const zdroj = px.slice();
  const roztek = Math.round(0.007 * S * a) + 1;
  const krok = S / JEDNOTKY;
  const posun = new Float32Array(S);
  const sum = new Float32Array(S);
  // pruh rozladěné stopy kousek nad spodní hranou
  const pas0 = S * 0.84, pas1 = S * (0.84 + 0.035 + a * 0.02);
  for (let y = 0; y < S; y++) {
    posun[y] = (n() - 0.5) * a * 0.003 * S;
    if (y > pas0 && y < pas1) {
      const t = (y - pas0) / (pas1 - pas0);
      posun[y] += Math.sin(t * Math.PI) * a * 0.03 * S * (0.5 + n());
      sum[y] = a * (0.4 + n() * 0.6);
    } else if (n() < 0.004 * a) sum[y] = a * 0.5;
  }
  const vezmi = (x: number, y: number, k: number) =>
    zdroj[(y * S + Math.max(0, Math.min(S - 1, Math.round(x)))) * 4 + k];
  for (let y = 0; y < S; y++) {
    const rada = Math.floor(y / krok / 2.5) % 2 ? 1 - 0.2 * a : 1;
    for (let x = 0; x < S; x++) {
      const sx = x - posun[y];
      const i = (y * S + x) * 4;
      // barva se rozteče do stran, jas zůstane: barvonosná složka u VHS
      // je mnohem rozmazanější než jasová
      let r = (vezmi(sx + roztek, y, 0) * 2 + vezmi(sx + roztek * 2, y, 0) + vezmi(sx, y, 0)) / 4;
      let g = (vezmi(sx - 1, y, 1) + vezmi(sx, y, 1) * 2 + vezmi(sx + 1, y, 1)) / 4;
      let b = (vezmi(sx - roztek, y, 2) * 2 + vezmi(sx - roztek * 2, y, 2) + vezmi(sx, y, 2)) / 4;
      const l = lum(r, g, b);
      r = (l + (r - l) * (1 - 0.2 * a) + 10 * a) * rada;
      g = (l + (g - l) * (1 - 0.2 * a) + 4 * a) * rada;
      b = (l + (b - l) * (1 - 0.2 * a) - 6 * a) * rada;
      const z = (hash(x, y, 5) - 0.5) * 36 * a;
      let s = 0;
      if (sum[y] > 0 && hash(Math.floor(x / (krok * 6)), y, 9) > 0.55) s = 200 * sum[y] * hash(x, y, 3);
      px[i] = r + z + s; px[i + 1] = g + z + s; px[i + 2] = b + z + s;
    }
  }
}

function zrno(px: Uint8ClampedArray, S: number, e: Efekty) {
  const a = e.zrno.sila / 100;
  const krok = JEDNOTKY / S;
  for (let y = 0; y < S; y++) {
    const gy = Math.floor(y * krok);
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const gx = Math.floor(x * krok);
      const l = lum(px[i], px[i + 1], px[i + 2]) / 255;
      // nejvíc je zrno vidět ve středních tónech, jako u filmu
      const v = ((hash(gx, gy, 1) + hash(gx + 1, gy, 1) * 0.5) / 1.5 - 0.5) * 120 * a * (1 - Math.abs(2 * l - 1) * 0.55);
      px[i] += v; px[i + 1] += v; px[i + 2] += v;
    }
  }
}

// ---------- přes celou fotku ----------

function vinetace(c: Ctx, v: number) {
  if (v <= 0) return;
  const g = c.createRadialGradient(500, 500, 260, 500, 500, 760);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${(v / 100) * 0.92})`);
  c.fillStyle = g;
  c.fillRect(0, 0, JEDNOTKY, JEDNOTKY);
}

function unik(c: Ctx, e: Efekty["unik"]) {
  const a = e.sila / 100;
  const u = (e.uhel * Math.PI) / 180;
  const kolo = (uhel: number, vzd: number, r: number, barva: string, sila: number) => {
    const x = 500 + Math.cos(uhel) * vzd, y = 500 + Math.sin(uhel) * vzd;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(barva, sila));
    g.addColorStop(0.45, rgba(barva, sila * 0.45));
    g.addColorStop(1, rgba(barva, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, JEDNOTKY, JEDNOTKY);
  };
  c.save();
  c.globalCompositeOperation = "screen";
  kolo(u, 470, 700, e.barva, Math.min(1, a * 1.25));
  kolo(u + 0.2, 560, 340, "#FFF2D0", a * 0.9);
  kolo(u + Math.PI + 0.7, 560, 520, e.barva, a * 0.4);
  c.restore();
}

// ---------- vrstvy ----------

const merak = () => {
  const c = document.createElement("canvas").getContext("2d")!;
  return c;
};
let mer: Ctx | null = null;

const VELIKOST = 100;
const RADEK = 1.12;

function textVrstvy(v: TextVrstva) {
  const t = v.text || " ";
  return (v.verzalky ? t.toLocaleUpperCase("cs") : t).split("\n");
}

function sirkaRadku(c: Ctx, r: string, mezera: number) {
  if (!mezera) return c.measureText(r).width;
  const znaky = [...r];
  return znaky.reduce((s, z) => s + c.measureText(z).width, 0) + mezera * Math.max(0, znaky.length - 1);
}

function vypis(c: Ctx, r: string, x: number, y: number, mezera: number, obrys: boolean) {
  if (!mezera) {
    if (obrys) c.strokeText(r, x, y); else c.fillText(r, x, y);
    return;
  }
  for (const z of r) {
    if (obrys) c.strokeText(z, x, y); else c.fillText(z, x, y);
    x += c.measureText(z).width + mezera;
  }
}

/** Rozvržení textu: řádky, jejich šířky a velikost rámečku. */
function rozvrzeni(c: Ctx, v: TextVrstva) {
  c.font = pismoCss(v.pismo, VELIKOST);
  const radky = textVrstvy(v);
  const mezera = (v.proklad / 100) * VELIKOST;
  const sirky = radky.map((r) => sirkaRadku(c, r, mezera));
  const W = Math.max(20, ...sirky);
  const lh = VELIKOST * RADEK;
  const H = radky.length * lh;
  const okraj = v.styl === "pozadi" ? VELIKOST * 0.28 : VELIKOST * 0.06;
  return { radky, sirky, W, H, lh, mezera, okraj };
}

function kresliText(c: Ctx, v: TextVrstva) {
  const { radky, sirky, W, H, lh, mezera, okraj } = rozvrzeni(c, v);
  c.textBaseline = "middle";
  c.textAlign = "left";
  if (v.styl === "pozadi") {
    c.fillStyle = v.barva2;
    c.beginPath();
    c.roundRect(-W / 2 - okraj, -H / 2 - okraj * 0.55, W + okraj * 2, H + okraj * 1.1, VELIKOST * 0.08);
    c.fill();
  }
  c.lineJoin = "round";
  radky.forEach((r, i) => {
    const y = -H / 2 + lh * (i + 0.5);
    const x = v.zarovnani === "left" ? -W / 2 : v.zarovnani === "right" ? W / 2 - sirky[i] : -sirky[i] / 2;
    if (v.styl === "stin") {
      c.fillStyle = v.barva2;
      vypis(c, r, x + VELIKOST * 0.07, y + VELIKOST * 0.07, mezera, false);
    }
    if (v.styl === "obrys") {
      c.strokeStyle = v.barva;
      c.lineWidth = VELIKOST * 0.045;
      vypis(c, r, x, y, mezera, true);
    } else {
      c.fillStyle = v.barva;
      vypis(c, r, x, y, mezera, false);
    }
  });
}

/** Rozměry vrstvy v jejích jednotkách před zvětšením (mer). Podle nich se
 *  chytá prstem a kreslí výběr. */
export function rozmerVrstvy(v: Posuvna): { w: number; h: number } {
  if (v.druh === "text") {
    mer ??= merak();
    const r = rozvrzeni(mer, v);
    return { w: r.W + r.okraj * 2, h: r.H + (v.styl === "pozadi" ? r.okraj * 1.1 : 0) };
  }
  const n = nalepka(v.co);
  return n ? { w: n.w, h: n.h } : { w: 100, h: 100 };
}

function kresliNalepku(c: Ctx, v: NalepkaVrstva) {
  const n = nalepka(v.co);
  if (!n) return;
  c.save();
  n.kresli(c, v.barva ?? n.barva ?? "#ffffff");
  c.restore();
}

function cestaTahu(c: Ctx, b: number[]) {
  c.beginPath();
  c.moveTo(b[0], b[1]);
  if (b.length === 2) { c.lineTo(b[0] + 0.01, b[1]); return; }
  for (let i = 2; i < b.length - 2; i += 2) {
    c.quadraticCurveTo(b[i], b[i + 1], (b[i] + b[i + 2]) / 2, (b[i + 1] + b[i + 3]) / 2);
  }
  c.lineTo(b[b.length - 2], b[b.length - 1]);
}

function kresliTah(c: Ctx, t: TahVrstva, k: number) {
  const b = t.body;
  if (b.length < 2) return;
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  cestaTahu(c, b);
  if (t.stetec === "fix") {
    c.strokeStyle = t.barva;
    c.lineWidth = t.sirka;
    c.stroke();
  } else if (t.stetec === "neon") {
    c.shadowColor = t.barva;
    c.shadowBlur = t.sirka * 2.2 * k;
    c.strokeStyle = t.barva;
    c.lineWidth = t.sirka;
    c.stroke();
    c.stroke();
    c.shadowBlur = t.sirka * 0.6 * k;
    c.strokeStyle = "rgba(255,255,255,.92)";
    c.lineWidth = t.sirka * 0.34;
    c.stroke();
  } else {
    // sprej: měkké jádro a kolem něj kapičky
    c.shadowColor = t.barva;
    c.shadowBlur = t.sirka * 0.9 * k;
    c.strokeStyle = rgba(t.barva, 0.75);
    c.lineWidth = t.sirka * 0.55;
    c.stroke();
    c.shadowColor = "transparent";
    c.fillStyle = t.barva;
    const n = nahoda(b.length + Math.round(b[0]));
    for (let i = 0; i < b.length - 2; i += 2) {
      const d = Math.hypot(b[i + 2] - b[i], b[i + 3] - b[i + 1]);
      const kolik = Math.ceil((d / t.sirka) * 14);
      for (let j = 0; j < kolik; j++) {
        const f = n(), u = n() * Math.PI * 2, r = t.sirka * 0.95 * Math.sqrt(n());
        const x = b[i] + (b[i + 2] - b[i]) * f + Math.cos(u) * r;
        const y = b[i + 1] + (b[i + 3] - b[i + 1]) * f + Math.sin(u) * r;
        c.fillRect(x, y, 1.6, 1.6);
      }
    }
  }
  c.restore();
}

export function kresliVrstvu(c: Ctx, v: Vrstva, k: number) {
  if (v.druh === "tah") return kresliTah(c, v, k);
  c.save();
  c.translate(v.x, v.y);
  c.rotate((v.rot * Math.PI) / 180);
  c.scale(v.mer, v.mer);
  if (v.druh === "text") kresliText(c, v);
  else kresliNalepku(c, v);
  c.restore();
}

// ---------- opotřebení ----------

let papir: HTMLImageElement | null = null;
let papirSlib: Promise<void> | null = null;
export function nactiPapir(): Promise<void> {
  papirSlib ??= new Promise((ok) => {
    const i = new Image();
    i.onload = () => { papir = i; ok(); };
    i.onerror = () => ok();
    i.src = papirUrl;
  });
  return papirSlib;
}

function opotrebeni(S: number, e: Efekty["opotrebeni"]) {
  const o = document.createElement("canvas");
  o.width = o.height = S;
  const c = o.getContext("2d")!;
  c.scale(S / JEDNOTKY, S / JEDNOTKY);
  const a = e.sila / 100;
  const n = nahoda(e.seminko);
  const KREM = "243,234,216";

  // ošoupané hrany: hustě u kraje, dovnitř řidčeji
  for (let i = 0; i < 900 * a; i++) {
    const strana = Math.floor(n() * 4);
    const podel = n() * JEDNOTKY;
    const dovnitr = Math.pow(n(), 3) * 34;
    const [x, y] = strana === 0 ? [podel, dovnitr] : strana === 1 ? [podel, JEDNOTKY - dovnitr]
      : strana === 2 ? [dovnitr, podel] : [JEDNOTKY - dovnitr, podel];
    c.fillStyle = `rgba(${KREM},${(0.15 + n() * 0.55) * a})`;
    c.beginPath();
    c.ellipse(x, y, 1 + n() * 6, 0.6 + n() * 2.5, n() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  // odřené rohy
  for (const [x, y] of [[0, 0], [JEDNOTKY, 0], [0, JEDNOTKY], [JEDNOTKY, JEDNOTKY]]) {
    const r = 50 + n() * 90;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${KREM},${0.55 * a})`);
    g.addColorStop(1, `rgba(${KREM},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // kruh od desky, co se léta otírala zevnitř o obal
  if (e.kruh) {
    c.lineCap = "round";
    for (let i = 0; i < 700; i++) {
      const u = n() * Math.PI * 2;
      const r = 438 + (n() + n() - 1) * 9;
      c.strokeStyle = `rgba(${KREM},${(0.04 + n() * 0.2) * a})`;
      c.lineWidth = 1.5 + n() * 6;
      c.beginPath();
      c.arc(500, 500, r, u, u + 0.02 + n() * 0.1);
      c.stroke();
    }
    for (let i = 0; i < 160; i++) {
      const u = n() * Math.PI * 2;
      c.strokeStyle = `rgba(${KREM},${(0.03 + n() * 0.1) * a})`;
      c.lineWidth = 1 + n() * 4;
      c.beginPath();
      c.arc(500, 500, 150 + (n() - 0.5) * 6, u, u + 0.05 + n() * 0.15);
      c.stroke();
    }
  }
  // přehyby
  for (let i = 0; i < 2; i++) {
    const x0 = n() * JEDNOTKY, x1 = n() * JEDNOTKY;
    const svisle = n() < 0.5;
    const cara = (dx: number, barva: string) => {
      c.strokeStyle = barva;
      c.lineWidth = 2.2;
      c.beginPath();
      if (svisle) { c.moveTo(x0 + dx, 0); c.lineTo(x1 + dx, JEDNOTKY); }
      else { c.moveTo(0, x0 + dx); c.lineTo(JEDNOTKY, x1 + dx); }
      c.stroke();
    };
    cara(0, `rgba(${KREM},${0.3 * a})`);
    cara(2.4, `rgba(0,0,0,${0.18 * a})`);
  }
  // škrábance a prach
  c.lineCap = "round";
  for (let i = 0; i < 40 * a; i++) {
    const x = n() * JEDNOTKY, y = n() * JEDNOTKY, d = 20 + n() * 120, u = n() * Math.PI;
    c.strokeStyle = `rgba(${KREM},${(0.1 + n() * 0.3) * a})`;
    c.lineWidth = 0.8 + n() * 1.2;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(u) * d * 0.5 + (n() - 0.5) * 20, y + Math.sin(u) * d * 0.5, x + Math.cos(u) * d, y + Math.sin(u) * d);
    c.stroke();
  }
  for (let i = 0; i < 500 * a; i++) {
    c.fillStyle = n() < 0.5 ? `rgba(0,0,0,${0.35 * a})` : `rgba(${KREM},${0.5 * a})`;
    c.fillRect(n() * JEDNOTKY, n() * JEDNOTKY, 0.8 + n() * 2, 0.8 + n() * 2);
  }
  return o;
}

// ---------- celé vykreslení ----------

export interface Volby {
  /** Fotku s efekty spočítat v poloviční velikosti. Při tahání ořezu
   *  a posuvníků: plná velikost by se na starším telefonu nestíhala. */
  rychle?: boolean;
}

export class Kreslir {
  private fx = document.createElement("canvas");
  private fxKlic = "";
  private opot: HTMLCanvasElement | null = null;
  private opotKlic = "";

  vykresli(cil: HTMLCanvasElement, d: Dokument, fotka: Fotka | null, S: number, volby: Volby = {}) {
    if (cil.width !== S) cil.width = S;
    if (cil.height !== S) cil.height = S;
    const F = volby.rychle ? Math.round(S / 2) : S;
    const { opotrebeni: _o, ...efektyFotky } = d.efekty;
    const klic = JSON.stringify([F, d.fotka && fotka ? fotka.klic : 0, d.orez, d.pozadi, d.upravy, efektyFotky]);
    if (klic !== this.fxKlic) {
      this.fotkaSEfekty(d, fotka, F);
      this.fxKlic = klic;
    }
    const c = cil.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.imageSmoothingQuality = "high";
    c.drawImage(this.fx, 0, 0, S, S);
    const k = S / JEDNOTKY;
    c.setTransform(k, 0, 0, k, 0, 0);
    for (const v of d.vrstvy) kresliVrstvu(c, v, k);
    const op = d.efekty.opotrebeni;
    if (op.zap && op.sila > 0) {
      const ok = JSON.stringify([S, op]);
      if (ok !== this.opotKlic || !this.opot) { this.opot = opotrebeni(S, op); this.opotKlic = ok; }
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (papir) {
        c.save();
        c.globalAlpha = (op.sila / 100) * 0.55;
        c.globalCompositeOperation = "overlay";
        // zmuchlaný papír je na výšku, tak dvakrát vedle sebe
        c.drawImage(papir, 0, 0, S / 2, S);
        c.translate(S, 0);
        c.scale(-1, 1);
        c.drawImage(papir, 0, 0, S / 2, S);
        c.restore();
      }
      c.drawImage(this.opot, 0, 0);
    }
  }

  private fotkaSEfekty(d: Dokument, fotka: Fotka | null, S: number) {
    const fx = this.fx;
    if (fx.width !== S) fx.width = S;
    if (fx.height !== S) fx.height = S;
    const c = fx.getContext("2d", { willReadFrequently: true })!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = d.pozadi;
    c.fillRect(0, 0, S, S);
    const k = S / JEDNOTKY;
    c.setTransform(k, 0, 0, k, 0, 0);
    if (d.fotka && fotka) kresliFotku(c, fotka.img, d.orez);
    c.setTransform(1, 0, 0, 1, 0, 0);

    const e = d.efekty, u = d.upravy;
    const poPixelech = e.duo.zap || e.rastr.zap || e.glitch.zap || e.vhs.zap || e.zrno.zap
      || u.jas || u.kontrast || u.sytost || u.teplota || u.vybledle;
    if (poPixelech) {
      const data = c.getImageData(0, 0, S, S);
      const px = data.data;
      upravyAZaklad(px, d);
      if (e.rastr.zap && e.rastr.sila > 0) rastr(px, S, e);
      if (e.glitch.zap && e.glitch.sila > 0) glitch(px, S, e);
      if (e.vhs.zap && e.vhs.sila > 0) vhs(px, S, e);
      if (e.zrno.zap && e.zrno.sila > 0) zrno(px, S, e);
      c.putImageData(data, 0, 0);
    }
    c.setTransform(k, 0, 0, k, 0, 0);
    vinetace(c, u.vinetace);
    if (e.unik.zap && e.unik.sila > 0) unik(c, e.unik);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
}

/** Obal v plné velikosti jako JPEG. */
export async function exportuj(d: Dokument, fotka: Fotka | null, S = 1440): Promise<Blob> {
  await nactiPapir();
  const c = document.createElement("canvas");
  new Kreslir().vykresli(c, d, fotka, S);
  return new Promise((ok, chyba) =>
    c.toBlob((b) => (b ? ok(b) : chyba(new Error("Obrázek nejde uložit"))), "image/jpeg", 0.92));
}
