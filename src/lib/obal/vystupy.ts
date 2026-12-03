// Obal placky: z fotky se udělají dva obrázky.
//  1. deska v obalu: obal s vysunutou vinylovou deskou na tmavém pozadí,
//  2. samotný obal: fotka oříznutá na čtverec s nálepkou Parental Advisory.
// Fotku si lidé upraví jinde; tady se jen ořízne a olepí.

type Ctx = CanvasRenderingContext2D;

/** Výřez čtverce z fotky. x, y je posun středu fotky v tisícinách strany
 *  čtverce, zoom 1 znamená, že kratší strana fotky přesně vyplní čtverec. */
export interface Orez { x: number; y: number; zoom: number }

export const VYCHOZI_OREZ: Orez = { x: 0, y: 0, zoom: 1 };

/** Měřítko fotky vůči čtverci se stranou 1000. */
const meritko = (img: HTMLImageElement, zoom: number) => (1000 / Math.min(img.naturalWidth, img.naturalHeight)) * zoom;

/** Výřez, při kterém fotka pořád zakrývá celý čtverec. */
export function omezOrez(img: HTMLImageElement, o: Orez): Orez {
  const zoom = Math.max(1, Math.min(5, o.zoom));
  const s = meritko(img, zoom);
  const mx = Math.max(0, (img.naturalWidth * s - 1000) / 2);
  const my = Math.max(0, (img.naturalHeight * s - 1000) / 2);
  return { zoom, x: Math.max(-mx, Math.min(mx, o.x)), y: Math.max(-my, Math.min(my, o.y)) };
}

/** Fotka už je čtverec (s tolerancí na pár pixelů), takže není co ořezávat. */
export const jeCtverec = (img: HTMLImageElement) =>
  Math.abs(img.naturalWidth - img.naturalHeight) <= Math.max(img.naturalWidth, img.naturalHeight) * 0.01;

/** Nakreslí fotku do čtverce [x, y, strana] podle výřezu. */
export function kresliVyrez(c: Ctx, img: HTMLImageElement, o: Orez, x: number, y: number, strana: number) {
  const s = meritko(img, o.zoom) * (strana / 1000);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  const cx = x + strana / 2 + (o.x * strana) / 1000;
  const cy = y + strana / 2 + (o.y * strana) / 1000;
  c.imageSmoothingQuality = "high";
  c.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

// ---------- nálepka Parental Advisory ----------

const HELV = `"Helvetica Neue", Helvetica, Arial, sans-serif`;

/** Napíše text na střed a natáhne ho přesně na šířku. Nálepka tak vypadá
 *  stejně, ať telefon dosadí Helveticu, Arial nebo Roboto. */
function natahni(c: Ctx, text: string, x: number, y: number, sirka: number, px: number) {
  c.save();
  c.font = `900 ${px}px ${HELV}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = c.measureText(text).width || 1;
  c.translate(x, y);
  c.scale(sirka / w, 1);
  c.fillText(text, 0, 0);
  c.restore();
}

/** Nálepka v jednotkách 220 × 132, kolem bodu 0,0. */
function parentalAdvisory(c: Ctx) {
  c.fillStyle = "#000";
  c.fillRect(-110, -66, 220, 132);
  c.strokeStyle = "#fff";
  c.lineWidth = 5;
  c.strokeRect(-103, -59, 206, 118);
  c.fillStyle = "#fff";
  c.fillRect(-97, -53, 194, 30);
  c.fillRect(-97, 25, 194, 28);
  c.fillStyle = "#000";
  natahni(c, "PARENTAL", 0, -37.5, 176, 26);
  natahni(c, "EXPLICIT CONTENT", 0, 39.5, 176, 22);
  c.fillStyle = "#fff";
  natahni(c, "ADVISORY", 0, 1, 184, 48);
}

// ---------- výstupy ----------

/** Strana obou výstupů v pixelech. */
export const STRANA = 1600;

/** Samotný obal: výřez fotky a nálepka vpravo dole, jako na deskách. */
export function kresliObal(img: HTMLImageElement, o: Orez, S = STRANA): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#111";
  c.fillRect(0, 0, S, S);
  kresliVyrez(c, img, o, 0, 0, S);
  kresliNalepku(c, 0, 0, S);
  return cv;
}

/** Nálepka vpravo dole na čtverci [x, y, strana]: zabírá asi čtvrtinu
 *  šířky, s okrajem jako u opravdových desek. */
export function kresliNalepku(c: Ctx, x: number, y: number, strana: number) {
  const k = (strana * 0.24) / 220;
  const okraj = strana * 0.035;
  c.save();
  c.translate(x + strana - okraj - 110 * k, y + strana - okraj - 66 * k);
  c.scale(k, k);
  parentalAdvisory(c);
  c.restore();
}

/** Průměrná barva fotky jako odstín, sytost a jas (0–1). */
function barvaFotky(obal: HTMLCanvasElement): [number, number, number] {
  const m = document.createElement("canvas");
  m.width = m.height = 24;
  const c = m.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(obal, 0, 0, 24, 24);
  const px = c.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, b = 0, vaha = 0;
  for (let i = 0; i < px.length; i += 4) {
    // sytější pixely víc rozhodují o barvě, šedé skoro vůbec
    const mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]);
    const v = 0.15 + (mx - mn) / 255;
    r += px[i] * v; g += px[i + 1] * v; b += px[i + 2] * v; vaha += v;
  }
  r /= vaha * 255; g /= vaha * 255; b /= vaha * 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-4) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

const hsl = (h: number, s: number, l: number, a = 1) =>
  `hsla(${h.toFixed(1)},${(Math.max(0, Math.min(1, s)) * 100).toFixed(1)}%,${(Math.max(0, Math.min(1, l)) * 100).toFixed(1)}%,${a})`;

/** Opakovatelná náhoda, ať je deska pokaždé stejná. */
function nahoda(seminko: number) {
  let s = seminko >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deska v obalu: obal zepředu, z pravé strany z něj vyjíždí vinyl. */
export function kresliVinyl(obal: HTMLCanvasElement, S = STRANA): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const c = cv.getContext("2d")!;
  const k = S / 1000;
  const [h, s] = barvaFotky(obal);

  // pozadí: tmavé, v barvě fotky, se světlem zleva shora
  const poz = c.createRadialGradient(S * 0.3, S * 0.22, 0, S * 0.45, S * 0.45, S * 0.95);
  poz.addColorStop(0, hsl(h, s * 0.45, 0.25));
  poz.addColorStop(1, hsl(h, s * 0.4, 0.07));
  c.fillStyle = poz;
  c.fillRect(0, 0, S, S);

  // rozvržení v tisícinách: obal 640 vlevo, deska z něj vyjíždí asi o třetinu
  const C = 640 * k, L = 70 * k, T = 180 * k;
  const R = C * 0.485, cx = L + C / 2 + 232 * k, cy = T + C / 2;

  // stín desky
  c.save();
  c.shadowColor = "rgba(0,0,0,.55)";
  c.shadowBlur = 46 * k;
  c.shadowOffsetY = 20 * k;
  c.fillStyle = "#000";
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
  c.restore();

  // deska
  const tm = c.createRadialGradient(cx, cy, 0, cx, cy, R);
  tm.addColorStop(0, "#151515");
  tm.addColorStop(0.7, "#0d0d0d");
  tm.addColorStop(1, "#080808");
  c.fillStyle = tm;
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();

  // drážky: hustá soustředná kolečka s trochu jiným jasem
  const rnd = nahoda(1977);
  c.lineWidth = Math.max(0.6, 0.55 * k);
  for (let r = R * 0.37; r < R * 0.965; r += 1.35 * k) {
    c.strokeStyle = `rgba(255,255,255,${(0.018 + rnd() * 0.035).toFixed(3)})`;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  }
  // mezery mezi skladbami
  for (const r of [0.52, 0.66, 0.8]) {
    c.strokeStyle = "rgba(0,0,0,.55)";
    c.lineWidth = 2.2 * k;
    c.beginPath(); c.arc(cx, cy, R * r, 0, Math.PI * 2); c.stroke();
  }
  // okraj desky
  c.strokeStyle = "rgba(255,255,255,.09)";
  c.lineWidth = 2 * k;
  c.beginPath(); c.arc(cx, cy, R - 1.5 * k, 0, Math.PI * 2); c.stroke();

  // odlesk: dvě protilehlé světlé výseče, jako když na desku svítí lampa
  if ("createConicGradient" in c) {
    const les = c.createConicGradient(-Math.PI / 3, cx, cy);
    const sv = "rgba(255,255,255,.16)", tma = "rgba(255,255,255,0)";
    les.addColorStop(0, tma); les.addColorStop(0.06, sv); les.addColorStop(0.14, tma);
    les.addColorStop(0.5, tma); les.addColorStop(0.56, sv); les.addColorStop(0.64, tma);
    les.addColorStop(1, tma);
    c.save();
    c.globalCompositeOperation = "screen";
    c.fillStyle = les;
    c.beginPath(); c.arc(cx, cy, R * 0.97, 0, Math.PI * 2); c.arc(cx, cy, R * 0.36, 0, Math.PI * 2, true); c.fill("evenodd");
    c.restore();
  }

  // štítek uprostřed v barvě fotky
  const rs = R * 0.33;
  const st = c.createRadialGradient(cx - rs * 0.3, cy - rs * 0.3, 0, cx, cy, rs);
  st.addColorStop(0, hsl(h, Math.max(0.45, s), 0.58));
  st.addColorStop(1, hsl(h, Math.max(0.45, s), 0.44));
  c.fillStyle = st;
  c.beginPath(); c.arc(cx, cy, rs, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "rgba(0,0,0,.18)";
  c.lineWidth = 1.5 * k;
  c.beginPath(); c.arc(cx, cy, rs * 0.86, 0, Math.PI * 2); c.stroke();
  c.fillStyle = "rgba(0,0,0,.55)";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `800 ${(11 * k).toFixed(1)}px ${HELV}`;
  c.fillText("TOUR DE PUB", cx, cy - rs * 0.5);
  c.font = `700 ${(9 * k).toFixed(1)}px ${HELV}`;
  c.fillText("STRANA A · 33⅓", cx, cy + rs * 0.52);
  // dírka
  c.fillStyle = "#0a0a0a";
  c.beginPath(); c.arc(cx, cy, 6 * k, 0, Math.PI * 2); c.fill();

  // stín obalu dopadá na pozadí i na desku
  c.save();
  c.shadowColor = "rgba(0,0,0,.6)";
  c.shadowBlur = 50 * k;
  c.shadowOffsetX = 6 * k;
  c.shadowOffsetY = 24 * k;
  c.fillStyle = "#000";
  c.fillRect(L, T, C, C);
  c.restore();

  // obal
  c.drawImage(obal, L, T, C, C);

  // světlo na kartonu: shora zleva lehce zesvětlené, dole vpravo ztmavlé
  const sv = c.createLinearGradient(L, T, L + C, T + C);
  sv.addColorStop(0, "rgba(255,255,255,.10)");
  sv.addColorStop(0.45, "rgba(255,255,255,0)");
  sv.addColorStop(1, "rgba(0,0,0,.16)");
  c.fillStyle = sv;
  c.fillRect(L, T, C, C);
  // hrany kartonu: světlá nahoře a vlevo, tmavý otvor vpravo
  c.fillStyle = "rgba(255,255,255,.16)";
  c.fillRect(L, T, C, 1.6 * k);
  c.fillRect(L, T, 1.6 * k, C);
  c.fillStyle = "rgba(0,0,0,.45)";
  c.fillRect(L + C - 2.2 * k, T, 2.2 * k, C);

  // jemné zrno přes celý obrázek, ať to nepůsobí jako čistá grafika
  const zr = document.createElement("canvas");
  zr.width = zr.height = 160;
  const zc = zr.getContext("2d")!;
  const zd = zc.createImageData(160, 160);
  for (let i = 0; i < zd.data.length; i += 4) {
    const v = rnd() * 255;
    zd.data[i] = zd.data[i + 1] = zd.data[i + 2] = v;
    zd.data[i + 3] = 255;
  }
  zc.putImageData(zd, 0, 0);
  c.save();
  c.globalAlpha = 0.035;
  c.globalCompositeOperation = "overlay";
  c.fillStyle = c.createPattern(zr, "repeat")!;
  c.fillRect(0, 0, S, S);
  c.restore();

  return cv;
}

export const naSoubor = (cv: HTMLCanvasElement): Promise<Blob> =>
  new Promise((ok, chyba) => cv.toBlob((b) => (b ? ok(b) : chyba(new Error("toBlob"))), "image/jpeg", 0.92));
