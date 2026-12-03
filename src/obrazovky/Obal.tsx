import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { potvrdit } from "../components/Potvrzeni";
import { postrcStranku } from "../components/Uvod";
import {
  jePosuvna, novyDokument, noveId,
  type Dokument, type Efekty, type JmenoEfektu, type NalepkaVrstva, type Posuvna,
  type Stetec, type StylTextu, type TextVrstva,
} from "../lib/obal/dokument";
import { Kreslir, exportuj, nactiPapir, omezOrez, rozmerVrstvy, type Fotka } from "../lib/obal/kresleni";
import { KRESBY_NALEPKY, NALEPKY_ALB, type Nalepka } from "../lib/obal/nalepky";
import { PISMA, SKUPINY_PISEM, nactiPismo, pismo } from "../lib/obal/pisma";
import {
  nactiDokument, nactiFotku, nactiObrazek, ulozDokument, ulozFotku, zmensiFotku,
} from "../lib/obal/uloziste";
import "../styles/obal.css";

// Editor obalu placky k úkolu „Kapela na placku“: vlastní fotka, ořez na
// čtverec, úpravy, efekty, texty, nálepky a štětec. Žádné hotové styly,
// Mišák chtěl volnou ruku: každý si vymyslí svůj žánr a obal k němu.

type Nastroj = "orez" | "upravy" | "efekty" | "text" | "nalepky" | "stetec";

const NASTROJE: { id: Nastroj; popis: string; ikona: React.ReactNode }[] = [
  { id: "orez", popis: "Ořez", ikona: <path d="M6 2v16h16M2 6h16v16" /> },
  { id: "upravy", popis: "Úpravy", ikona: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></> },
  { id: "efekty", popis: "Efekty", ikona: <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></> },
  { id: "text", popis: "Text", ikona: <path d="M5 20 11 4h2l6 16M8 13h8" /> },
  { id: "nalepky", popis: "Nálepky", ikona: <><path d="M20 12V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6z" /><path d="M12 20c0-4 4-8 8-8" /></> },
  { id: "stetec", popis: "Štětec", ikona: <path d="M4 20c4 0 5-3 5-5l9-11 2 2-11 9c-2 0-5 1-5 5z" /> },
];

/** Jména barev pro čtečku obrazovky: „Barva #E5331F“ nikomu nic neřekne. */
const JMENA_BAREV: Record<string, string> = {
  "#F2E7CF": "krémová", "#FFFFFF": "bílá", "#111111": "černá", "#E5331F": "červená", "#F9A204": "žlutá",
  "#FF4FA0": "růžová", "#2F6BFF": "modrá", "#45B877": "zelená", "#1C1245": "půlnoční fialová",
  "#0B2E33": "tmavě petrolejová", "#3A0D0D": "tmavě vínová", "#0C2A5B": "námořnická modrá", "#2B2B23": "hospodská tma",
  "#F2552A": "oranžová", "#7FF0D0": "mátová", "#FF8A3C": "západ slunce", "#FF3D2E": "rudá", "#FFC94A": "medová",
  "#8A5CFF": "fialová",
};
const jmenoBarvy = (b: string) => JMENA_BAREV[b.toUpperCase()] ?? `vlastní ${b}`;

const PALETA = ["#F2E7CF", "#FFFFFF", "#111111", "#E5331F", "#F9A204", "#FF4FA0", "#2F6BFF", "#45B877"];
const STINY = ["#1C1245", "#0B2E33", "#111111", "#3A0D0D", "#0C2A5B", "#2B2B23"];
const SVETLA = ["#F2552A", "#F9A204", "#F2E7CF", "#FF4FA0", "#7FF0D0", "#E5331F"];
const UNIKY = ["#FF8A3C", "#FF3D2E", "#FF4FA0", "#FFC94A", "#8A5CFF"];
const POZADI = ["#E5331F", "#F9A204", "#111111", "#F2E7CF", "#1C1245", "#2F6BFF", "#45B877", "#FF4FA0"];

const EFEKTY: { id: JmenoEfektu; popis: string; nahled: string }[] = [
  { id: "duo", popis: "Duotone", nahled: "linear-gradient(135deg,#1c1245,#f2552a)" },
  { id: "rastr", popis: "Rastr", nahled: "radial-gradient(circle,#222 32%,transparent 36%) 0 0/8px 8px,#e9e2d2" },
  { id: "zrno", popis: "Zrno", nahled: "repeating-conic-gradient(#666 0 25%,#8a8a8a 0 50%) 0 0/3px 3px" },
  { id: "unik", popis: "Světlo", nahled: "radial-gradient(70% 60% at 85% 12%,#ffb36b,#ff5a2a 40%,#3a1a14 80%)" },
  { id: "glitch", popis: "Glitch", nahled: "linear-gradient(#0000 30%,#0ff3 30% 42%,#0000 42% 66%,#f0f4 66% 74%,#0000 74%),linear-gradient(90deg,#f0f 0 33%,#0ff 33% 66%,#ff0 66%)" },
  { id: "vhs", popis: "VHS", nahled: "repeating-linear-gradient(#0000 0 3px,#0004 3px 4px),linear-gradient(90deg,#3a5a8c,#b05a7a)" },
  { id: "opotrebeni", popis: "Opotřebení", nahled: "radial-gradient(circle at 50% 50%,#0000 54%,#f3ead855 56%,#0000 60%),radial-gradient(circle at 0 0,#f3ead8aa,#0000 30%),#6b4a3a" },
];

const NAPISY: { text: string; pismo: string; proklad?: number }[] = [
  { text: "LIVE", pismo: "bungee" },
  { text: "Vol. 2", pismo: "playfair" },
  { text: "DEMO", pismo: "special-elite", proklad: 20 },
  { text: "Best of", pismo: "pacifico" },
  { text: "feat. Ričí", pismo: "caveat" },
  { text: "SIDE A", pismo: "bebas", proklad: 30 },
  { text: "Bonus track", pismo: "lobster" },
  { text: "Brno 2026", pismo: "vt323" },
  { text: "Tour de Pub", pismo: "nadpisy" },
  { text: "℗ 2026 Brnophon", pismo: "outfit" },
];

const POPIS_EFEKTU: Record<JmenoEfektu, string> = Object.fromEntries(EFEKTY.map((e) => [e.id, e.popis])) as Record<JmenoEfektu, string>;

/** Bod v jednotkách plátna (1000 × 1000). */
interface Bod { x: number; y: number }

type Gesto =
  | { druh: "posun"; id: string; p0: Bod; v0: Bod; pohnul: boolean; bylVybrany: boolean }
  | { druh: "stipnuti"; id: string; d0: number; u0: number; s0: Bod; mer0: number; rot0: number; v0: Bod }
  | { druh: "uchyt"; id: string; d0: number; u0: number; mer0: number; rot0: number }
  | { druh: "orez"; p0: Bod; o0: Bod }
  | { druh: "orezStip"; d0: number; s0: Bod; zoom0: number; o0: Bod }
  | { druh: "kresba"; id: string }
  /** Prst dosedl mimo vrstvy. Výběr se zruší až po zvednutí: když mezitím
   *  přibude druhý prst, štípe se vybraná vrstva (malá nálepka se štípe
   *  prsty kolem ní, ne na ní). */
  | { druh: "vedle"; vybrana: string | null };

const vzdal = (a: Bod, b: Bod) => Math.hypot(a.x - b.x, a.y - b.y);
const uhel = (a: Bod, b: Bod) => Math.atan2(b.y - a.y, b.x - a.x);
const stred = (a: Bod, b: Bod) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Leží bod v (natočeném) rámečku vrstvy? Rezerva v jednotkách plátna. */
function zasah(v: Posuvna, b: Bod, rezerva: number) {
  const { w, h } = rozmerVrstvy(v);
  const u = (-v.rot * Math.PI) / 180;
  const dx = b.x - v.x, dy = b.y - v.y;
  const lx = (dx * Math.cos(u) - dy * Math.sin(u)) / v.mer;
  const ly = (dx * Math.sin(u) + dy * Math.cos(u)) / v.mer;
  return Math.abs(lx) <= w / 2 + rezerva / v.mer && Math.abs(ly) <= h / 2 + rezerva / v.mer;
}

export default function Obal() {
  const kam = useNavigate();
  const [dok, setDok] = useState<Dokument>(() => nactiDokument() ?? novyDokument());
  const dokRef = useRef(dok);
  dokRef.current = dok;
  const [fotka, setFotka] = useState<Fotka | null>(null);
  const [nastroj, setNastroj] = useState<Nastroj>(() => (dok.fotka || dok.vrstvy.length ? "efekty" : "orez"));
  const [vybrano, setVybrano] = useState<string | null>(null);
  const [efekt, setEfekt] = useState<JmenoEfektu>("duo");
  const [zalozka, setZalozka] = useState<"alba" | "kresby" | "napisy">("alba");
  const [pisu, setPisu] = useState<string | null>(null);
  const [stetec, setStetec] = useState<{ barva: string; sirka: number; druh: Stetec }>(
    { barva: "#F9A204", sirka: 14, druh: "fix" });
  const [hotovo, setHotovo] = useState<{ url: string; blob: Blob } | null>(null);
  const [pracuju, setPracuju] = useState<string | null>(null);
  const [prekresli, setPrekresli] = useState(0);
  const historie = useRef<string[]>([]);
  /** Vrácené kroky, které jde zase vrátit zpátky (znovu). */
  const budoucnost = useRef<string[]>([]);
  const [lzeVratit, setLzeVratit] = useState(false);
  const [lzeZnovu, setLzeZnovu] = useState(false);
  const vyberFotky = useRef<HTMLInputElement>(null);

  // ---------- změny a historie ----------

  /** Uloží stav před změnou, ať jde vrátit. Volá se na začátku gesta nebo
   *  před ťuknutím, ne při každém posunu prstu. */
  const zapamatuj = useCallback(() => {
    const s = JSON.stringify(dokRef.current);
    const h = historie.current;
    if (h[h.length - 1] !== s) {
      h.push(s);
      if (h.length > 60) h.shift();
      setLzeVratit(true);
    }
  }, []);

  const zmen = useCallback((uprav: (d: Dokument) => void) => {
    // nová změna zahodí vrácené kroky, jako v každém editoru
    if (budoucnost.current.length) {
      budoucnost.current = [];
      setLzeZnovu(false);
    }
    setDok((d) => {
      const n = klon(d);
      uprav(n);
      dokRef.current = n;
      return n;
    });
  }, []);

  const zmenVrstvu = useCallback(<T extends Posuvna>(id: string, uprav: (v: T) => void) => {
    zmen((d) => {
      const v = d.vrstvy.find((x) => x.id === id);
      if (v && jePosuvna(v)) uprav(v as T);
    });
  }, [zmen]);

  function nastavStav(s: string) {
    const d = JSON.parse(s) as Dokument;
    dokRef.current = d;
    setDok(d);
    if (vybrano && !d.vrstvy.some((v) => v.id === vybrano)) setVybrano(null);
  }

  function vratit() {
    const ted = JSON.stringify(dokRef.current);
    const h = historie.current;
    // ťuknutí bez změny (jen výběr vrstvy) uloží stejný stav: přeskočit,
    // jinak by šipka napoprvé „nic neudělala“
    while (h.length && h[h.length - 1] === ted) h.pop();
    const s = h.pop();
    setLzeVratit(h.length > 0);
    if (!s) return;
    budoucnost.current.push(ted);
    setLzeZnovu(true);
    nastavStav(s);
  }

  function znovu() {
    const s = budoucnost.current.pop();
    setLzeZnovu(budoucnost.current.length > 0);
    if (!s) return;
    historie.current.push(JSON.stringify(dokRef.current));
    setLzeVratit(true);
    nastavStav(s);
  }

  // rozdělaný obal přežije zavření appky
  useEffect(() => {
    const t = setTimeout(() => ulozDokument(dok), 400);
    return () => clearTimeout(t);
  }, [dok]);

  // ---------- fotka ----------

  async function pouzijFotku(blob: Blob, nova: boolean) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await nactiObrazek(url);
      setFotka({ img, klic: Date.now() });
      if (nova) {
        zapamatuj();
        zmen((d) => { d.fotka = true; d.orez = { x: 0, y: 0, zoom: 1, otoceni: 0, zrcadlo: false }; });
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  useEffect(() => {
    if (!dokRef.current.fotka) return;
    nactiFotku().then((b) => {
      if (b) return pouzijFotku(b, false);
      zmen((d) => { d.fotka = false; });
    }).catch(() => zmen((d) => { d.fotka = false; }));
    // jen při otevření editoru
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function vybranaFotka(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setPracuju("Načítám fotku…");
    try {
      const mala = await zmensiFotku(f);
      await ulozFotku(mala);
      await pouzijFotku(mala, true);
      setNastroj("orez");
    } catch {
      alert("Tuhle fotku se nepodařilo otevřít. Zkus jinou.");
    } finally {
      setPracuju(null);
      postrcStranku();
    }
  }

  // ---------- kreslení ----------

  const scena = useRef<HTMLDivElement>(null);
  const platno = useRef<HTMLCanvasElement>(null);
  const kreslir = useMemo(() => new Kreslir(), []);
  const [strana, setStrana] = useState(0);
  const rychle = useRef(false);

  useLayoutEffect(() => {
    const e = scena.current;
    if (!e) return;
    const ro = new ResizeObserver(() => setStrana(e.clientWidth));
    ro.observe(e);
    setStrana(e.clientWidth);
    return () => ro.disconnect();
  }, []);

  const S = Math.min(1200, Math.round(strana * Math.min(3, window.devicePixelRatio || 1)));

  useEffect(() => { nactiPapir().then(() => setPrekresli((n) => n + 1)); }, []);

  // písma textů na obalu se stahují, až jsou potřeba
  useEffect(() => {
    for (const v of dok.vrstvy)
      if (v.druh === "text") nactiPismo(v.pismo).then(() => setPrekresli((n) => n + 1));
  }, [dok.vrstvy]);

  useEffect(() => {
    if (!S || !platno.current) return;
    const id = requestAnimationFrame(() => {
      if (platno.current) kreslir.vykresli(platno.current, dok, fotka, S, { rychle: rychle.current });
    });
    return () => cancelAnimationFrame(id);
  }, [dok, fotka, S, prekresli, kreslir]);

  /** Konec tahání: fotka se dopočítá v plné velikosti. */
  const dorovnej = useCallback(() => {
    if (rychle.current) {
      rychle.current = false;
      setPrekresli((n) => n + 1);
    }
  }, []);

  // ---------- gesta na obalu ----------

  const prsty = useRef(new Map<number, Bod>());
  const gesto = useRef<Gesto | null>(null);

  // Když telefon prst „ztratí“ (odchod do sdílení, výběru fotky, příchozí
  // hovor), nepřijde zvednutí prstu. Bez úklidu by si editor myslel, že prst
  // pořád leží, a další dotyk by bral jako druhý prst štípnutí.
  useEffect(() => {
    const uklid = () => {
      prsty.current.clear();
      gesto.current = null;
      dorovnej();
    };
    // Appka z plochy na iPhonu po návratu ze sdílení, výběru fotky nebo
    // klávesnice nechá stránku posunutou o výšku stavového řádku: kreslí
    // se jinde, než kam míří dotyky, a tlačítka „nefungují“, dokud se
    // stránka nesrovná (viz postrcStranku). Postrčí se proto při každém
    // návratu, při otevření editoru i při odchodu z něj.
    const skryto = () => { if (document.hidden) uklid(); else postrcStranku(); };
    document.addEventListener("visibilitychange", skryto);
    window.addEventListener("pagehide", uklid);
    window.addEventListener("blur", uklid);
    window.addEventListener("focus", postrcStranku);
    postrcStranku();
    return () => {
      document.removeEventListener("visibilitychange", skryto);
      window.removeEventListener("pagehide", uklid);
      window.removeEventListener("blur", uklid);
      window.removeEventListener("focus", postrcStranku);
      postrcStranku();
    };
  }, [dorovnej]);

  function bod(e: React.PointerEvent): Bod {
    const r = scena.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 1000, y: ((e.clientY - r.top) / r.height) * 1000 };
  }

  const vybranaVrstva = dok.vrstvy.find((v) => v.id === vybrano);
  const vybranaPosuvna = vybranaVrstva && jePosuvna(vybranaVrstva) ? vybranaVrstva : null;

  function zacniPosun(id: string, p: Bod, bylVybrany: boolean) {
    const v = dokRef.current.vrstvy.find((x) => x.id === id);
    if (!v || !jePosuvna(v)) return;
    gesto.current = { druh: "posun", id, p0: p, v0: { x: v.x, y: v.y }, pohnul: false, bylVybrany };
  }

  function zacniOrez(p: Bod) {
    const o = dokRef.current.orez;
    gesto.current = { druh: "orez", p0: p, o0: { x: o.x, y: o.y } };
  }

  function dolu(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = bod(e);
    prsty.current.set(e.pointerId, p);
    const d = dokRef.current;

    if (prsty.current.size === 1) {
      if (nastroj === "stetec") {
        zapamatuj();
        const id = noveId();
        zmen((x) => { x.vrstvy.push({ druh: "tah", id, body: [p.x, p.y], barva: stetec.barva, sirka: stetec.sirka, stetec: stetec.druh }); });
        gesto.current = { druh: "kresba", id };
        return;
      }
      if (nastroj === "orez" && d.fotka && fotka) {
        zapamatuj();
        rychle.current = true;
        zacniOrez(p);
        return;
      }
      const zasazena = [...d.vrstvy].reverse().find((v) => jePosuvna(v) && zasah(v, p, 18)) as Posuvna | undefined;
      if (zasazena) {
        zapamatuj();
        setVybrano(zasazena.id);
        if (zasazena.druh === "text" && nastroj !== "text") setNastroj("text");
        if (zasazena.druh === "nalepka" && nastroj !== "nalepky") setNastroj("nalepky");
        zacniPosun(zasazena.id, p, zasazena.id === vybrano);
      } else {
        gesto.current = { druh: "vedle", vybrana: vybrano };
      }
      return;
    }

    if (prsty.current.size === 2) {
      const [a, b] = [...prsty.current.values()];
      const g = gesto.current;
      if (g?.druh === "kresba") return;
      if (g?.druh === "orez" || (nastroj === "orez" && d.fotka && fotka)) {
        rychle.current = true;
        gesto.current = { druh: "orezStip", d0: vzdal(a, b), s0: stred(a, b), zoom0: d.orez.zoom, o0: { x: d.orez.x, y: d.orez.y } };
        return;
      }
      const s = stred(a, b);
      const id = g && "id" in g ? g.id
        : g?.druh === "vedle" && g.vybrana ? g.vybrana
        : ([...d.vrstvy].reverse().find((v) => jePosuvna(v) && (zasah(v, s, 60) || zasah(v, a, 30) || zasah(v, b, 30)))?.id ?? null);
      const v = d.vrstvy.find((x) => x.id === id);
      if (v && jePosuvna(v)) {
        if (!g || g.druh === "vedle") zapamatuj();
        setVybrano(v.id);
        gesto.current = { druh: "stipnuti", id: v.id, d0: vzdal(a, b), u0: uhel(a, b), s0: stred(a, b), mer0: v.mer, rot0: v.rot, v0: { x: v.x, y: v.y } };
      }
    }
  }

  function pohyb(e: React.PointerEvent) {
    if (!prsty.current.has(e.pointerId)) return;
    const p = bod(e);
    prsty.current.set(e.pointerId, p);
    const g = gesto.current;
    if (!g) return;

    if (g.druh === "kresba") {
      zmen((d) => {
        const t = d.vrstvy.find((v) => v.id === g.id);
        if (t?.druh !== "tah") return;
        const n = t.body.length;
        if (Math.hypot(p.x - t.body[n - 2], p.y - t.body[n - 1]) > 2.5) t.body.push(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
      });
    } else if (g.druh === "posun") {
      const dx = p.x - g.p0.x, dy = p.y - g.p0.y;
      if (Math.hypot(dx, dy) > 6) g.pohnul = true;
      if (!g.pohnul) return;
      zmenVrstvu(g.id, (v) => {
        v.x = g.v0.x + dx;
        v.y = g.v0.y + dy;
        // přitáhne se na střed, ať jde nápis snadno vycentrovat
        if (Math.abs(v.x - 500) < 8) v.x = 500;
      });
    } else if (g.druh === "uchyt") {
      zmenVrstvu(g.id, (v) => {
        const c = { x: v.x, y: v.y };
        v.mer = Math.max(0.12, Math.min(10, (g.mer0 * vzdal(c, p)) / g.d0));
        v.rot = przichni(g.rot0 + ((uhel(c, p) - g.u0) * 180) / Math.PI);
      });
    } else if (g.druh === "stipnuti" && prsty.current.size >= 2) {
      const [a, b] = [...prsty.current.values()];
      const s = stred(a, b);
      zmenVrstvu(g.id, (v) => {
        v.mer = Math.max(0.12, Math.min(10, (g.mer0 * vzdal(a, b)) / g.d0));
        v.rot = przichni(g.rot0 + ((uhel(a, b) - g.u0) * 180) / Math.PI);
        v.x = g.v0.x + s.x - g.s0.x;
        v.y = g.v0.y + s.y - g.s0.y;
      });
    } else if (g.druh === "orez" && fotka) {
      zmen((d) => { d.orez = omezOrez(fotka.img, { ...d.orez, x: g.o0.x + p.x - g.p0.x, y: g.o0.y + p.y - g.p0.y }); });
    } else if (g.druh === "orezStip" && fotka && prsty.current.size >= 2) {
      const [a, b] = [...prsty.current.values()];
      const s = stred(a, b);
      zmen((d) => {
        const zoom = Math.max(1, Math.min(6, (g.zoom0 * vzdal(a, b)) / g.d0));
        const k = zoom / g.zoom0;
        // bod fotky pod prsty zůstane pod prsty
        d.orez = omezOrez(fotka.img, {
          ...d.orez, zoom,
          x: s.x - 500 - (g.s0.x - 500 - g.o0.x) * k,
          y: s.y - 500 - (g.s0.y - 500 - g.o0.y) * k,
        });
      });
    }
  }

  function nahoru(e: React.PointerEvent) {
    if (!prsty.current.delete(e.pointerId)) return;
    const g = gesto.current;
    if (prsty.current.size === 1) {
      // z dvou prstů zbyl jeden: pokračuje se posunem od jeho místa, ať nic neposkočí
      const zbyly = [...prsty.current.values()][0];
      if (g?.druh === "stipnuti") zacniPosun(g.id, zbyly, true);
      else if (g?.druh === "orezStip") zacniOrez(zbyly);
      return;
    }
    if (prsty.current.size > 0) return;
    if (g?.druh === "vedle") setVybrano(null);
    if (g?.druh === "posun" && !g.pohnul && g.bylVybrany) {
      const v = dokRef.current.vrstvy.find((x) => x.id === g.id);
      if (v?.druh === "text") setPisu(v.id);
    }
    gesto.current = null;
    dorovnej();
  }

  function chytUchyt(e: React.PointerEvent<HTMLElement>) {
    e.stopPropagation();
    if (!vybranaPosuvna) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = bod(e);
    prsty.current.clear();
    prsty.current.set(e.pointerId, p);
    zapamatuj();
    const c = { x: vybranaPosuvna.x, y: vybranaPosuvna.y };
    gesto.current = { druh: "uchyt", id: vybranaPosuvna.id, d0: Math.max(10, vzdal(c, p)), u0: uhel(c, p), mer0: vybranaPosuvna.mer, rot0: vybranaPosuvna.rot };
  }

  // ---------- vrstvy ----------

  function pridej(v: Posuvna) {
    zapamatuj();
    zmen((d) => { d.vrstvy.push(v); });
    setVybrano(v.id);
  }

  function pridejText(text = "", pismoKlic?: string, proklad = 0) {
    const posledni = [...dokRef.current.vrstvy].reverse().find((v) => v.druh === "text") as TextVrstva | undefined;
    const v: TextVrstva = {
      druh: "text", id: noveId(), x: 500, y: text ? 500 + (Math.random() - 0.5) * 200 : 500, rot: 0, mer: text ? 0.6 : 1.6,
      text, pismo: pismoKlic ?? posledni?.pismo ?? "bebas", barva: posledni?.barva ?? "#F2E7CF", barva2: "#111111",
      styl: "plne", zarovnani: "center", proklad, verzalky: false,
    };
    pridej(v);
    setNastroj("text");
    if (!text) setPisu(v.id);
  }

  function pridejNalepku(n: Nalepka) {
    pridej({
      druh: "nalepka", id: noveId(), co: n.co,
      x: 500 + (Math.random() - 0.5) * 240, y: 500 + (Math.random() - 0.5) * 240,
      rot: n.co.startsWith("a:") ? 0 : Math.round((Math.random() - 0.5) * 16), mer: 1,
    });
  }

  function smazVybranou() {
    if (!vybrano) return;
    zapamatuj();
    zmen((d) => { d.vrstvy = d.vrstvy.filter((v) => v.id !== vybrano); });
    setVybrano(null);
  }

  function kopie() {
    if (!vybranaPosuvna) return;
    const v = { ...klon(vybranaPosuvna), id: noveId(), x: vybranaPosuvna.x + 30, y: vybranaPosuvna.y + 30 };
    pridej(v);
  }

  function navrch() {
    if (!vybrano) return;
    zapamatuj();
    zmen((d) => {
      const i = d.vrstvy.findIndex((v) => v.id === vybrano);
      if (i >= 0) d.vrstvy.push(...d.vrstvy.splice(i, 1));
    });
  }

  function dopsano() {
    const id = pisu;
    setPisu(null);
    postrcStranku();
    const v = dokRef.current.vrstvy.find((x) => x.id === id);
    if (v?.druh === "text" && !v.text.trim()) {
      zmen((d) => { d.vrstvy = d.vrstvy.filter((x) => x.id !== id); });
      setVybrano(null);
    }
  }

  // ---------- hotovo ----------

  async function dokonci() {
    setVybrano(null);
    setPracuju("Lisuju placku…");
    try {
      const d = dokRef.current;
      await Promise.all(d.vrstvy.filter((v) => v.druh === "text").map((v) => nactiPismo((v as TextVrstva).pismo)));
      const blob = await exportuj(d, fotka);
      setHotovo({ url: URL.createObjectURL(blob), blob });
    } catch {
      alert("Obal se nepodařilo uložit. Zkus to znova.");
    } finally {
      setPracuju(null);
    }
  }

  function zavriHotovo() {
    if (hotovo) URL.revokeObjectURL(hotovo.url);
    setHotovo(null);
    postrcStranku();
  }

  async function sdilej() {
    if (!hotovo) return;
    const soubor = new File([hotovo.blob], "obal-placky.jpg", { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [soubor] })) {
      try {
        await navigator.share({ files: [soubor] });
      } catch {
        // zavřené sdílení není chyba
      }
      postrcStranku();
      return;
    }
    stahni();
  }

  function stahni() {
    if (!hotovo) return;
    const a = document.createElement("a");
    a.href = hotovo.url;
    a.download = "obal-placky.jpg";
    a.click();
  }

  async function novyObal() {
    if (!(await potvrdit("Začít nový obal?", "Tenhle se smaže, i s fotkou.", "Smazat"))) return;
    zavriHotovo();
    historie.current = [];
    budoucnost.current = [];
    setLzeVratit(false);
    setLzeZnovu(false);
    setVybrano(null);
    setFotka(null);
    await ulozFotku(null);
    const d = novyDokument();
    dokRef.current = d;
    setDok(d);
    setNastroj("orez");
  }

  function zpet() {
    if ((window.history.state as { idx?: number } | null)?.idx) kam(-1);
    else kam("/");
  }

  // ---------- vzhled ----------

  const prazdny = !dok.fotka && dok.vrstvy.length === 0;
  const psana = dok.vrstvy.find((v) => v.id === pisu) as TextVrstva | undefined;

  return (
    <div className="obal">
      <header className="obal-lista">
        {/* Nadpis tu není: kde člověk je, říká obal pod lištou. Uprostřed
            jsou kroky zpět a znovu, ať na ně dosáhne palec z obou stran. */}
        <button className="obal-ikona obal-odejit" onClick={zpet} aria-label="Zpět"><Ikona i="zpet" /></button>
        <div className="obal-kroky">
          <button className="obal-ikona" onClick={vratit} disabled={!lzeVratit} aria-label="Krok zpět">
            <svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
          </button>
          <button className="obal-ikona" onClick={znovu} disabled={!lzeZnovu} aria-label="Krok znovu">
            <svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></svg>
          </button>
        </div>
        <button className="obal-hotovo" onClick={dokonci} disabled={prazdny}>Hotovo</button>
      </header>

      <main className="obal-plocha">
        <div className={`obal-scena${nastroj === "stetec" ? " kresli" : ""}`} ref={scena}
          onPointerDown={dolu} onPointerMove={pohyb} onPointerUp={nahoru} onPointerCancel={nahoru} onLostPointerCapture={nahoru}>
          <canvas ref={platno} className="obal-platno" />
          {vybranaPosuvna && nastroj !== "stetec" && !pisu && <Vyber v={vybranaPosuvna} chyt={chytUchyt} smaz={smazVybranou} />}
          {prazdny && (
            <div className="obal-prazdny">
              <button className="obal-velke" onPointerDown={(e) => e.stopPropagation()} onClick={() => vyberFotky.current?.click()}>
                <Ikona i="fotka" />Vybrat fotku
              </button>
              <span>nebo začni textem na barvě</span>
            </div>
          )}
        </div>
      </main>

      <input ref={vyberFotky} type="file" accept="image/*" hidden onChange={vybranaFotka} />

      <section className="obal-panel" aria-label="Nastavení nástroje">
        {nastroj === "orez" && (
          <PanelOrez dok={dok} maFotku={!!(dok.fotka && fotka)} vyber={() => vyberFotky.current?.click()}
            zapamatuj={zapamatuj} zmen={zmen} fotka={fotka} rychle={rychle} dorovnej={dorovnej} />
        )}
        {nastroj === "upravy" && <PanelUpravy dok={dok} zapamatuj={zapamatuj} zmen={zmen} rychle={rychle} dorovnej={dorovnej} />}
        {nastroj === "efekty" && (
          <PanelEfekty dok={dok} efekt={efekt} setEfekt={setEfekt} zapamatuj={zapamatuj} zmen={zmen} rychle={rychle} dorovnej={dorovnej} />
        )}
        {nastroj === "text" && (
          <PanelText v={vybranaPosuvna?.druh === "text" ? vybranaPosuvna : null} pridej={() => pridejText()}
            pis={(id) => setPisu(id)} kopie={kopie} smaz={smazVybranou} zapamatuj={zapamatuj} zmenVrstvu={zmenVrstvu} />
        )}
        {nastroj === "nalepky" && (
          <PanelNalepky v={vybranaPosuvna?.druh === "nalepka" ? vybranaPosuvna : null} zalozka={zalozka} setZalozka={setZalozka}
            pridej={pridejNalepku} napis={(n) => pridejText(n.text, n.pismo, n.proklad)}
            kopie={kopie} navrch={navrch} smaz={smazVybranou} odznac={() => setVybrano(null)} zapamatuj={zapamatuj} zmenVrstvu={zmenVrstvu} />
        )}
        {nastroj === "stetec" && <PanelStetec stetec={stetec} setStetec={setStetec} />}
      </section>

      <nav className="obal-dok" aria-label="Nástroje">
        {NASTROJE.map((n) => (
          <button key={n.id} className={nastroj === n.id ? "ted" : ""} aria-pressed={nastroj === n.id}
            onClick={() => { setNastroj(n.id); if (n.id === "stetec" || n.id === "orez" || n.id === "upravy" || n.id === "efekty") setVybrano(null); }}>
            <svg viewBox="0 0 24 24">{n.ikona}</svg>
            {n.popis}
          </button>
        ))}
      </nav>

      {psana && (
        <div className="obal-psani" onClick={dopsano}>
          <div className="obal-psani-lista">
            <span />
            <button className="obal-hotovo" onClick={dopsano}>Hotovo</button>
          </div>
          <textarea autoFocus value={psana.text} placeholder="Název kapely"
            onClick={(e) => e.stopPropagation()}
            style={{ font: `${pismo(psana.pismo).styl} ${pismo(psana.pismo).vaha} 40px "${pismo(psana.pismo).rodina}", "Nadpisy", sans-serif`, color: psana.barva }}
            onChange={(e) => { const t = e.target.value; zmenVrstvu<TextVrstva>(psana.id, (v) => { v.text = t; }); }} />
          <p>Nový řádek dělá Enter. Velikost a natočení pak dvěma prsty na obalu.</p>
        </div>
      )}

      {pracuju && <div className="obal-pracuju"><span>{pracuju}</span></div>}

      {hotovo && (
        <div className="obal-vysledek">
          <div className="obal-lista">
            <button className="obal-tise" onClick={zavriHotovo}><Ikona i="zpet" />Upravit</button>
            <h1 className="obal-nadpis">Obal je hotový</h1>
            <span />
          </div>
          <img src={hotovo.url} alt="Hotový obal placky" className="obal-vysledek-obr" />
          <div className="obal-akce">
            <button className="hl" onClick={sdilej}>Uložit nebo sdílet</button>
            <button className="ve" onClick={stahni}>Stáhnout soubor</button>
          </div>
          <p className="obal-rada">Na iPhonu jde obrázek uložit i podržením prstu: Přidat do Fotek.</p>
          <button className="obal-tise obal-novy" onClick={novyObal}>Začít nový obal</button>
        </div>
      )}
    </div>
  );
}

/** Natočení se k násobkům 45° přichytí, ať jde text snadno vrátit rovně. */
function przichni(rot: number) {
  const r = ((rot % 360) + 540) % 360 - 180;
  const k = Math.round(r / 45) * 45;
  return Math.abs(r - k) < 3 ? k : r;
}

// ---------- výběr vrstvy ----------

function Vyber({ v, chyt, smaz }: { v: Posuvna; chyt: (e: React.PointerEvent<HTMLElement>) => void; smaz: () => void }) {
  const { w, h } = rozmerVrstvy(v);
  return (
    <div className="obal-vyber" style={{
      left: `${v.x / 10}%`, top: `${v.y / 10}%`,
      width: `${(w * v.mer) / 10}%`, height: `${(h * v.mer) / 10}%`,
      transform: `translate(-50%,-50%) rotate(${v.rot}deg)`,
    }}>
      <button className="obal-vyber-smaz" aria-label="Smazat" onPointerDown={(e) => e.stopPropagation()} onClick={smaz}>
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <span className="obal-vyber-uchyt" onPointerDown={chyt} aria-label="Zvětšit a natočit" role="button">
        <svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>
      </span>
    </div>
  );
}

// ---------- ovládací prvky ----------

type Zmen = (uprav: (d: Dokument) => void) => void;
type ZmenVrstvu = <T extends Posuvna>(id: string, uprav: (v: T) => void) => void;
interface Tahani { rychle: React.MutableRefObject<boolean>; dorovnej: () => void }

/** Tenké obrysové ikony 24×24, stejné jako v liště nástrojů. */
const IKONY = {
  zpet: <path d="M15 5l-7 7 7 7" />,
  fotka: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m21 15-4.5-4.5L8 19" /></>,
  otocit: <><path d="M20 12a8 8 0 1 1-2.35-5.65" /><path d="M20 4v4.5h-4.5" /></>,
  zrcadlit: <><path d="M12 3v18" /><path d="M8.5 7 3 17h5.5z" /><path d="M15.5 7 21 17h-5.5z" /></>,
  bezFotky: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M4 4l16 16" /></>,
  prepsat: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13 7 4 4" /></>,
  kopie: <><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" /><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" /></>,
  navrch: <><path d="m12 4 8.5 4.5L12 13 3.5 8.5z" /><path d="m3.5 13 8.5 4.5 8.5-4.5" /></>,
  smazat: <><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  nahodne: <><path d="M4 7h3c5 0 5 10 10 10h3" /><path d="M4 17h3c2 0 3-1.5 4-3.5M13 9.5c1-2 2-2.5 4-2.5h3" /><path d="m18 4 3 3-3 3M18 14l3 3-3 3" /></>,
};

function Ikona({ i }: { i: keyof typeof IKONY }) {
  return <svg viewBox="0 0 24 24" aria-hidden>{IKONY[i]}</svg>;
}

/** Panel nástroje: nahoře pevná hlavička (záložky nebo název a akce),
 *  pod ní obsah, který se posouvá. Panel má pořád stejnou výšku, takže
 *  obal při přepínání nástrojů neposkakuje. */
function Panel({ hlava, children, popis }: { hlava: React.ReactNode; children: React.ReactNode; popis: string }) {
  return (
    <>
      <div className="obal-panel-hlava">{hlava}</div>
      <div className="obal-panel-telo" role="region" aria-label={popis}>{children}</div>
    </>
  );
}

function Nazev({ children, zpet }: { children: React.ReactNode; zpet?: { popis: string; akce: () => void } }) {
  return (
    <div className="obal-nazev">
      {zpet && (
        <button className="obal-nazev-zpet" onClick={zpet.akce} aria-label={zpet.popis}><Ikona i="zpet" /></button>
      )}
      <h2>{children}</h2>
    </div>
  );
}

/** Ikonová tlačítka v hlavičce panelu. Popisek je vidět jako bublina
 *  u myši a čte ho čtečka obrazovky. */
function IkonyAkci({ polozky }: { polozky: [keyof typeof IKONY, string, () => void][] }) {
  return (
    <div className="obal-ikony-akci">
      {polozky.map(([i, popis, akce]) => (
        <button key={popis} onClick={akce} aria-label={popis} title={popis}><Ikona i={i} /></button>
      ))}
    </div>
  );
}

/** Velká tlačítka s ikonou a popiskem (Jiná fotka, Otočit…). */
function Nastroje({ polozky }: { polozky: [keyof typeof IKONY, string, () => void][] }) {
  return (
    <div className="obal-nastroje">
      {polozky.map(([i, popis, akce]) => (
        <button key={popis} onClick={akce}><Ikona i={i} /><span>{popis}</span></button>
      ))}
    </div>
  );
}

function Zalozky<T extends string>({ moznosti, hodnota, zmena, popis }: {
  moznosti: readonly (readonly [T, string])[]; hodnota: T; zmena: (t: T) => void; popis: string;
}) {
  return (
    <div className="obal-zalozky" role="tablist" aria-label={popis}>
      {moznosti.map(([id, text]) => (
        <button key={id} role="tab" aria-selected={hodnota === id} className={hodnota === id ? "ted" : ""} onClick={() => zmena(id)}>{text}</button>
      ))}
    </div>
  );
}

function Posuvnik({ popis, hodnota, min, max, vychozi, zmena, zacni, skonci, jednotka = "" }: {
  popis: string; hodnota: number; min: number; max: number; vychozi?: number;
  zmena: (n: number) => void; zacni: () => void; skonci?: () => void; jednotka?: string;
}) {
  const proc = ((hodnota - min) / (max - min)) * 100;
  const stred = vychozi !== undefined && min < 0;
  const nula = stred ? ((vychozi - min) / (max - min)) * 100 : 0;
  const n = Math.round(hodnota);
  const text = `${stred && n > 0 ? "+" : ""}${n}${jednotka}`;
  const zmeneno = vychozi !== undefined && n !== vychozi;
  const vynuluj = () => { if (vychozi !== undefined && zmeneno) { zacni(); zmena(vychozi); skonci?.(); } };
  return (
    <label className="obal-posuvnik" onDoubleClick={vynuluj}>
      <span className="obal-posuvnik-hlava">
        <span>{popis}</span>
        <output className={zmeneno ? "zmeneno" : ""}>{text}</output>
      </span>
      <input type="range" min={min} max={max} value={hodnota} aria-valuetext={text}
        style={{ "--od": `${Math.min(nula, proc)}%`, "--do": `${Math.max(nula, proc)}%` } as React.CSSProperties}
        onPointerDown={zacni} onKeyDown={zacni} onPointerUp={skonci} onKeyUp={skonci} onBlur={skonci}
        onChange={(e) => zmena(Number(e.target.value))} />
    </label>
  );
}

function Barvy({ popis, barvy, hodnota, zmena, zacni }: {
  popis?: string; barvy: string[]; hodnota: string; zmena: (b: string) => void; zacni: () => void;
}) {
  const vlastni = !barvy.some((b) => b.toLowerCase() === hodnota.toLowerCase());
  return (
    <div className="obal-skupina" role="group" aria-label={popis ?? "Barva"}>
      {popis && <span className="obal-nad">{popis}</span>}
      <div className="obal-barvy">
        {barvy.map((b) => {
          const ted = b.toLowerCase() === hodnota.toLowerCase();
          return (
            <button key={b} className={ted ? "ted" : ""} style={{ background: b }} aria-pressed={ted}
              aria-label={jmenoBarvy(b)} onClick={() => { zacni(); zmena(b); }} />
          );
        })}
        <label className={`obal-duha${vlastni ? " ted" : ""}`} aria-label="Vybrat vlastní barvu">
          {vlastni && <i style={{ background: hodnota }} />}
          <input type="color" value={hodnota.length === 7 ? hodnota : "#ffffff"}
            onFocus={zacni} onClick={zacni} onChange={(e) => zmena(e.target.value.toUpperCase())} />
        </label>
      </div>
    </div>
  );
}

function Prepinac({ popis, zap, zmena, skryty }: { popis: string; zap: boolean; zmena: (z: boolean) => void; skryty?: boolean }) {
  return (
    <button className={`obal-prepinac${zap ? " zap" : ""}`} role="switch" aria-checked={zap} aria-label={skryty ? popis : undefined}
      onClick={() => zmena(!zap)}>
      {!skryty && <span>{popis}</span>}<i />
    </button>
  );
}

/** Segmentový přepínač: jedna volba z několika (Fix / Sprej / Neon…). */
function Segmenty<T extends string>({ moznosti, hodnota, zmena, popis }: {
  moznosti: [T, string][]; hodnota: T; zmena: (t: T) => void; popis: string;
}) {
  return (
    <div className="obal-skupina" role="group" aria-label={popis}>
      <span className="obal-nad">{popis}</span>
      <div className="obal-segmenty">
        {moznosti.map(([id, text]) => (
          <button key={id} className={hodnota === id ? "ted" : ""} aria-pressed={hodnota === id} onClick={() => zmena(id)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// ---------- panely ----------

function PanelOrez({ dok, maFotku, vyber, zapamatuj, zmen, fotka, rychle, dorovnej }: {
  dok: Dokument; maFotku: boolean; vyber: () => void; zapamatuj: () => void; zmen: Zmen; fotka: Fotka | null;
} & Tahani) {
  const orez = (uprav: (o: Dokument["orez"]) => Dokument["orez"]) =>
    zmen((d) => { d.orez = fotka ? omezOrez(fotka.img, uprav(d.orez)) : uprav(d.orez); });
  if (!maFotku) {
    return (
      <Panel popis="Fotka" hlava={<Nazev>Fotka</Nazev>}>
        <button className="obal-velke obal-druhotne obal-pridat" onClick={vyber}><Ikona i="fotka" />Vybrat fotku</button>
        <Barvy popis="Nebo jen barevný podklad" barvy={POZADI} hodnota={dok.pozadi} zacni={zapamatuj} zmena={(b) => zmen((d) => { d.pozadi = b; })} />
      </Panel>
    );
  }
  return (
    <Panel popis="Ořez" hlava={<Nazev>Ořez</Nazev>}>
      <Nastroje polozky={[
        ["fotka", "Jiná fotka", vyber],
        ["otocit", "Otočit", () => { zapamatuj(); orez((o) => ({ ...o, x: -o.y, y: o.x, otoceni: ((o.otoceni + 1) % 4) as 0 | 1 | 2 | 3 })); }],
        ["zrcadlit", "Zrcadlit", () => { zapamatuj(); orez((o) => ({ ...o, x: -o.x, zrcadlo: !o.zrcadlo })); }],
        ["bezFotky", "Bez fotky", () => { zapamatuj(); zmen((d) => { d.fotka = false; }); }],
      ]} />
      <Posuvnik popis="Přiblížení" hodnota={dok.orez.zoom * 100} min={100} max={600} vychozi={100} jednotka=" %"
        zacni={() => { zapamatuj(); rychle.current = true; }} skonci={dorovnej}
        zmena={(n) => orez((o) => ({ ...o, zoom: n / 100 }))} />
      <p className="obal-rada">Fotku posouvej prstem, dvěma prsty přibližuj.</p>
    </Panel>
  );
}

const UPRAVY: { klic: keyof Dokument["upravy"]; popis: string; min: number }[] = [
  { klic: "jas", popis: "Jas", min: -100 },
  { klic: "kontrast", popis: "Kontrast", min: -100 },
  { klic: "sytost", popis: "Sytost", min: -100 },
  { klic: "teplota", popis: "Teplota", min: -100 },
  { klic: "vybledle", popis: "Vybledlost", min: 0 },
  { klic: "vinetace", popis: "Vinětace", min: 0 },
];

function PanelUpravy({ dok, zapamatuj, zmen, rychle, dorovnej }: { dok: Dokument; zapamatuj: () => void; zmen: Zmen } & Tahani) {
  const zmeneno = Object.values(dok.upravy).some((x) => x !== 0);
  return (
    <Panel popis="Úpravy" hlava={<>
      <Nazev>Úpravy</Nazev>
      <button className="obal-text-akce" disabled={!zmeneno}
        onClick={() => { zapamatuj(); zmen((d) => { for (const u of UPRAVY) d.upravy[u.klic] = 0; }); }}>Obnovit</button>
    </>}>
      {UPRAVY.map((u) => (
        <Posuvnik key={u.klic} popis={u.popis} hodnota={dok.upravy[u.klic]} min={u.min} max={100} vychozi={0}
          zacni={() => { zapamatuj(); rychle.current = true; }} skonci={dorovnej}
          zmena={(n) => zmen((d) => { d.upravy[u.klic] = n; })} />
      ))}
      <p className="obal-rada">Dvojklik na posuvník ho vrátí na nulu.</p>
    </Panel>
  );
}

function PanelEfekty({ dok, efekt, setEfekt, zapamatuj, zmen, rychle, dorovnej }: {
  dok: Dokument; efekt: JmenoEfektu; setEfekt: (e: JmenoEfektu) => void; zapamatuj: () => void; zmen: Zmen;
} & Tahani) {
  // přehled všech efektů, nebo nastavení jednoho
  const [detail, setDetail] = useState(false);
  const e = dok.efekty;
  const nastav = <K extends JmenoEfektu>(k: K, uprav: (x: Efekty[K]) => void) => zmen((d) => uprav(d.efekty[k]));
  const tahni = { zacni: () => { zapamatuj(); rychle.current = true; }, skonci: dorovnej };
  const zap = e[efekt].zap;
  const zapnutych = EFEKTY.filter((x) => e[x.id].zap).length;

  function otevri(k: JmenoEfektu) {
    setEfekt(k);
    setDetail(true);
    if (!e[k].zap) { zapamatuj(); nastav(k, (x) => { x.zap = true; }); }
  }

  if (!detail) {
    return (
      <Panel popis="Efekty" hlava={<>
        <Nazev>Efekty</Nazev>
        {zapnutych > 0 && <span className="obal-pocet">Zapnuto: {zapnutych}</span>}
      </>}>
        <div className="obal-efekty">
          {EFEKTY.map((x) => (
            <button key={x.id} className={e[x.id].zap ? "zap" : ""} onClick={() => otevri(x.id)}
              aria-label={`${x.popis}${e[x.id].zap ? ", zapnuto" : ""}`}>
              <i style={{ background: x.nahled }} />
              <span>{x.popis}</span>
            </button>
          ))}
        </div>
      </Panel>
    );
  }

  return (
    <Panel popis={POPIS_EFEKTU[efekt]} hlava={<>
      <Nazev zpet={{ popis: "Zpět na všechny efekty", akce: () => setDetail(false) }}>{POPIS_EFEKTU[efekt]}</Nazev>
      <Prepinac skryty popis={`${POPIS_EFEKTU[efekt]} zapnuto`} zap={zap} zmena={(z) => { zapamatuj(); nastav(efekt, (x) => { x.zap = z; }); }} />
    </>}>
      <div className={zap ? "" : "obal-vypnute"}>
        {efekt === "duo" && <>
          <Barvy popis="Stíny" barvy={STINY} hodnota={e.duo.stin} zacni={zapamatuj} zmena={(b) => nastav("duo", (x) => { x.stin = b; x.zap = true; })} />
          <Barvy popis="Světla" barvy={SVETLA} hodnota={e.duo.svetlo} zacni={zapamatuj} zmena={(b) => nastav("duo", (x) => { x.svetlo = b; x.zap = true; })} />
          <Posuvnik popis="Síla" hodnota={e.duo.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("duo", (x) => { x.sila = n; })} />
        </>}
        {efekt === "rastr" && <>
          <Posuvnik popis="Síla" hodnota={e.rastr.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("rastr", (x) => { x.sila = n; })} />
          <Posuvnik popis="Velikost teček" hodnota={e.rastr.velikost} min={5} max={40} {...tahni} zmena={(n) => nastav("rastr", (x) => { x.velikost = n; })} />
          <p className="obal-rada">S duotonem se tiskne v jeho dvou barvách.</p>
        </>}
        {efekt === "zrno" && (
          <Posuvnik popis="Síla" hodnota={e.zrno.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("zrno", (x) => { x.sila = n; })} />
        )}
        {efekt === "unik" && <>
          <Barvy popis="Barva" barvy={UNIKY} hodnota={e.unik.barva} zacni={zapamatuj} zmena={(b) => nastav("unik", (x) => { x.barva = b; x.zap = true; })} />
          <Posuvnik popis="Síla" hodnota={e.unik.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("unik", (x) => { x.sila = n; })} />
          <Posuvnik popis="Odkud svítí" hodnota={e.unik.uhel} min={0} max={360} jednotka="°" {...tahni} zmena={(n) => nastav("unik", (x) => { x.uhel = n; })} />
        </>}
        {efekt === "glitch" && <>
          <Posuvnik popis="Síla" hodnota={e.glitch.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("glitch", (x) => { x.sila = n; })} />
          <Nastroje polozky={[["nahodne", "Rozbít jinak", () => { zapamatuj(); nastav("glitch", (x) => { x.seminko = Math.floor(Math.random() * 1e6); x.zap = true; }); }]]} />
        </>}
        {efekt === "vhs" && (
          <Posuvnik popis="Síla" hodnota={e.vhs.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("vhs", (x) => { x.sila = n; })} />
        )}
        {efekt === "opotrebeni" && <>
          <Posuvnik popis="Síla" hodnota={e.opotrebeni.sila} min={0} max={100} {...tahni} zmena={(n) => nastav("opotrebeni", (x) => { x.sila = n; })} />
          <div className="obal-radek">
            <Prepinac popis="Kruh od desky" zap={e.opotrebeni.kruh} zmena={(z) => { zapamatuj(); nastav("opotrebeni", (x) => { x.kruh = z; x.zap = true; }); }} />
          </div>
          <Nastroje polozky={[["nahodne", "Odřít jinak", () => { zapamatuj(); nastav("opotrebeni", (x) => { x.seminko = Math.floor(Math.random() * 1e6); x.zap = true; }); }]]} />
        </>}
      </div>
    </Panel>
  );
}

const STYLY: [StylTextu, string][] = [["plne", "Plné"], ["obrys", "Obrys"], ["pozadi", "Pozadí"], ["stin", "Stín"]];

/** Velikost a natočení posuvníkem. Dvěma prsty to jde taky, ale ne jednou
 *  rukou se škopkem v druhé, a ne každému jdou gesta. */
function VelikostANatoceni({ v, zapamatuj, zmenVrstvu }: { v: Posuvna; zapamatuj: () => void; zmenVrstvu: ZmenVrstvu }) {
  return (
    <>
      <Posuvnik popis="Velikost" hodnota={Math.round(v.mer * 100)} min={15} max={500} vychozi={100} jednotka=" %" zacni={zapamatuj}
        zmena={(n) => zmenVrstvu(v.id, (x) => { x.mer = n / 100; })} />
      <Posuvnik popis="Natočení" hodnota={Math.round(v.rot)} min={-180} max={180} vychozi={0} jednotka="°" zacni={zapamatuj}
        zmena={(n) => zmenVrstvu(v.id, (x) => { x.rot = n; })} />
    </>
  );
}

type ZalozkaTextu = "pismo" | "barva" | "rozlozeni";

function PanelText({ v, pridej, pis, kopie, smaz, zapamatuj, zmenVrstvu }: {
  v: TextVrstva | null; pridej: () => void; pis: (id: string) => void; kopie: () => void; smaz: () => void;
  zapamatuj: () => void; zmenVrstvu: ZmenVrstvu;
}) {
  const [zalozka, setZalozka] = useState<ZalozkaTextu>("pismo");
  // ukázky písem se stahují, až je někdo chce vidět
  const [, setNacteno] = useState(0);
  useEffect(() => {
    let zije = true;
    for (const p of PISMA) nactiPismo(p.klic).then(() => { if (zije) setNacteno((n) => n + 1); });
    return () => { zije = false; };
  }, []);
  const vybrane = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (zalozka === "pismo") vybrane.current?.scrollIntoView({ block: "nearest" });
  }, [v?.id, zalozka]);

  if (!v) {
    return (
      <Panel popis="Text" hlava={<Nazev>Text</Nazev>}>
        <button className="obal-velke obal-pridat" onClick={pridej}><Ikona i="plus" />Přidat text</button>
        <p className="obal-rada">Na text na obalu ťukni a půjde upravit. Hotové nápisy (LIVE, Vol. 2, feat.…) najdeš v Nálepkách.</p>
      </Panel>
    );
  }
  const nastav = (uprav: (x: TextVrstva) => void) => zmenVrstvu<TextVrstva>(v.id, uprav);
  const ukazka = (v.verzalky ? v.text.toLocaleUpperCase("cs") : v.text).split("\n")[0].trim().slice(0, 12) || "Kapela";
  return (
    <Panel popis="Úpravy textu" hlava={<>
      <Zalozky popis="Úpravy textu" hodnota={zalozka} zmena={setZalozka}
        moznosti={[["pismo", "Písmo"], ["barva", "Barva"], ["rozlozeni", "Rozložení"]] as const} />
      <IkonyAkci polozky={[["prepsat", "Přepsat text", () => pis(v.id)], ["kopie", "Kopie textu", kopie], ["plus", "Další text", pridej], ["smazat", "Smazat text", smaz]]} />
    </>}>
      {zalozka === "pismo" && SKUPINY_PISEM.map(([skupina]) => (
        <section key={skupina} className="obal-pisma-skupina" aria-label={skupina}>
          <h3 className="obal-nad">{skupina}</h3>
          <div className="obal-pisma">
            {PISMA.filter((p) => p.skupina === skupina).map((p) => (
              <button key={p.klic} ref={p.klic === v.pismo ? vybrane : undefined} className={p.klic === v.pismo ? "ted" : ""}
                aria-pressed={p.klic === v.pismo} aria-label={`Písmo ${p.zanr}`}
                onClick={() => { zapamatuj(); nastav((x) => { x.pismo = p.klic; }); }}>
                <b style={{ fontFamily: `"${p.rodina}", "Nadpisy", sans-serif`, fontWeight: p.vaha, fontStyle: p.styl }} aria-hidden>{ukazka}</b>
                <small aria-hidden>{p.zanr}</small>
              </button>
            ))}
          </div>
        </section>
      ))}

      {zalozka === "barva" && <>
        <Barvy popis="Barva písma" barvy={PALETA} hodnota={v.barva} zacni={zapamatuj} zmena={(b) => nastav((x) => { x.barva = b; })} />
        <Segmenty popis="Styl" moznosti={STYLY} hodnota={v.styl} zmena={(s) => { zapamatuj(); nastav((x) => { x.styl = s; }); }} />
        {(v.styl === "pozadi" || v.styl === "stin") && (
          <Barvy popis={v.styl === "pozadi" ? "Barva pozadí" : "Barva stínu"} barvy={PALETA} hodnota={v.barva2} zacni={zapamatuj}
            zmena={(b) => nastav((x) => { x.barva2 = b; })} />
        )}
      </>}

      {zalozka === "rozlozeni" && <>
        <VelikostANatoceni v={v} zapamatuj={zapamatuj} zmenVrstvu={zmenVrstvu} />
        <Posuvnik popis="Proklad písmen" hodnota={v.proklad} min={-10} max={80} vychozi={0} zacni={zapamatuj} zmena={(n) => nastav((x) => { x.proklad = n; })} />
        <Segmenty popis="Zarovnání řádků" moznosti={[["left", "Vlevo"], ["center", "Na střed"], ["right", "Vpravo"]]} hodnota={v.zarovnani}
          zmena={(z) => { zapamatuj(); nastav((x) => { x.zarovnani = z; }); }} />
        <div className="obal-radek">
          <Prepinac popis="Všechno VELKÝMI písmeny" zap={v.verzalky} zmena={(z) => { zapamatuj(); nastav((x) => { x.verzalky = z; }); }} />
        </div>
      </>}
    </Panel>
  );
}

function NahledNalepky({ n }: { n: Nalepka }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = c.current;
    if (!e) return;
    const px = 88 * Math.min(3, window.devicePixelRatio || 1);
    e.width = e.height = px;
    const x = e.getContext("2d")!;
    const k = (px * 0.84) / Math.max(n.w, n.h);
    x.setTransform(k, 0, 0, k, px / 2, px / 2);
    n.kresli(x, n.barva ?? "#ffffff");
  }, [n]);
  return <canvas ref={c} aria-hidden />;
}

function PanelNalepky({ v, zalozka, setZalozka, pridej, napis, kopie, navrch, smaz, odznac, zapamatuj, zmenVrstvu }: {
  v: NalepkaVrstva | null; zalozka: "alba" | "kresby" | "napisy"; setZalozka: (z: "alba" | "kresby" | "napisy") => void;
  pridej: (n: Nalepka) => void; napis: (n: typeof NAPISY[number]) => void;
  kopie: () => void; navrch: () => void; smaz: () => void; odznac: () => void; zapamatuj: () => void; zmenVrstvu: ZmenVrstvu;
}) {
  useEffect(() => { for (const n of NAPISY) nactiPismo(n.pismo); }, []);
  const vzor = v && [...NALEPKY_ALB, ...KRESBY_NALEPKY].find((n) => n.co === v.co);

  if (v && vzor) {
    return (
      <Panel popis={`Vybraná nálepka ${vzor.nazev}`} hlava={<>
        <Nazev zpet={{ popis: "Zpět na všechny nálepky", akce: odznac }}>{vzor.nazev}</Nazev>
        <IkonyAkci polozky={[["kopie", "Kopie nálepky", kopie], ["navrch", "Dát navrch", navrch], ["smazat", "Smazat nálepku", smaz]]} />
      </>}>
        {vzor.barva && (
          <Barvy popis="Barva" barvy={PALETA} hodnota={v.barva ?? vzor.barva} zacni={zapamatuj}
            zmena={(b) => zmenVrstvu<NalepkaVrstva>(v.id, (x) => { x.barva = b; })} />
        )}
        <VelikostANatoceni v={v} zapamatuj={zapamatuj} zmenVrstvu={zmenVrstvu} />
      </Panel>
    );
  }

  return (
    <Panel popis="Nálepky" hlava={
      <Zalozky popis="Druh nálepek" hodnota={zalozka} zmena={setZalozka}
        moznosti={[["alba", "Nálepky alb"], ["kresby", "Kresby"], ["napisy", "Nápisy"]] as const} />
    }>
      {zalozka === "napisy" ? (
        <div className="obal-mriz obal-mriz-napisy">
          {NAPISY.map((n) => {
            const p = pismo(n.pismo);
            return (
              <button key={n.text} onClick={() => napis(n)} aria-label={`Přidat nápis ${n.text}`}>
                <b style={{ fontFamily: `"${p.rodina}", "Nadpisy", sans-serif`, fontWeight: p.vaha, fontStyle: p.styl, letterSpacing: `${(n.proklad ?? 0) / 100}em` }}>{n.text}</b>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="obal-mriz">
          {(zalozka === "alba" ? NALEPKY_ALB : KRESBY_NALEPKY).map((n) => (
            <button key={n.co} onClick={() => pridej(n)} aria-label={`Přidat: ${n.nazev}`} title={n.nazev}>
              <NahledNalepky n={n} />
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

function PanelStetec({ stetec, setStetec }: {
  stetec: { barva: string; sirka: number; druh: Stetec };
  setStetec: (s: { barva: string; sirka: number; druh: Stetec }) => void;
}) {
  return (
    <Panel popis="Štětec" hlava={<>
      <Zalozky popis="Druh štětce" hodnota={stetec.druh} zmena={(druh) => setStetec({ ...stetec, druh })}
        moznosti={[["fix", "Fix"], ["sprej", "Sprej"], ["neon", "Neon"]] as const} />
      <span className="obal-pocet">Kresli prstem na obal</span>
    </>}>
      <Barvy popis="Barva" barvy={PALETA} hodnota={stetec.barva} zacni={() => {}} zmena={(barva) => setStetec({ ...stetec, barva })} />
      <Posuvnik popis="Tloušťka" hodnota={stetec.sirka} min={3} max={80} zacni={() => {}} zmena={(sirka) => setStetec({ ...stetec, sirka })} />
    </Panel>
  );
}
