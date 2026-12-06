import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { potvrdit } from "../components/Potvrzeni";
import { postrcStranku } from "../components/Uvod";
import { nactiFotku, nactiObrazek, nactiOrez, ulozFotku, ulozOrez, zmensiFotku } from "../lib/obal/uloziste";
import {
  VYCHOZI_OREZ, jeCtverec, kresliNalepku, kresliObal, kresliVinyl, kresliVyrez, naSoubor, omezOrez, type Orez,
} from "../lib/obal/vystupy";
import "../styles/obal.css";

// Obal placky k úkolu „Kapela na placku“. Fotku si lidé upraví, kde chtějí;
// tady se jen ořízne na čtverec, dostane nálepku Parental Advisory a vyjdou
// z ní dva obrázky: deska v obalu a samotný obal.

interface Vystup { url: string; blob: Blob; soubor: string; nazev: string }

const IKONY = {
  zpet: <path d="M15 5l-7 7 7 7" />,
  sdilet: <><path d="M12 15V3" /><path d="m7.5 7.5 4.5-4.5 4.5 4.5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  fotka: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m21 15-4.5-4.5L8 19" /></>,
  vyrez: <><path d="M6 2v16h16" /><path d="M2 6h16v16" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  smazat: <><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>,
};
const Ikona = ({ i }: { i: keyof typeof IKONY }) => <svg viewBox="0 0 24 24" aria-hidden>{IKONY[i]}</svg>;

export default function Obal() {
  const kam = useNavigate();
  const [fotka, setFotka] = useState<HTMLImageElement | null>(null);
  const [orez, setOrez] = useState<Orez>(VYCHOZI_OREZ);
  const [vystupy, setVystupy] = useState<Vystup[] | null>(null);
  const [pracuju, setPracuju] = useState<string | null>(null);
  const [nacteno, setNacteno] = useState(false);
  const [vyrez, setVyrez] = useState(false);
  const vyberFotky = useRef<HTMLInputElement>(null);
  const urlFotky = useRef<string | null>(null);

  const vylisuj = useCallback(async (img: HTMLImageElement, o: Orez) => {
    setPracuju("Lisuju desku…");
    // ať se nápis stihne ukázat, než se na chvíli zaměstná procesor
    await new Promise((ok) => setTimeout(ok, 30));
    try {
      const obal = kresliObal(img, o);
      const [b1, b2] = await Promise.all([naSoubor(kresliVinyl(obal)), naSoubor(obal)]);
      setVystupy((stare) => {
        stare?.forEach((v) => URL.revokeObjectURL(v.url));
        return [
          { url: URL.createObjectURL(b1), blob: b1, soubor: "obal-placky-vinyl.jpg", nazev: "Deska v obalu" },
          { url: URL.createObjectURL(b2), blob: b2, soubor: "obal-placky.jpg", nazev: "Obal s nálepkou" },
        ];
      });
    } catch {
      alert("Obal se nepodařilo vyrobit. Zkus to znova.");
    } finally {
      setPracuju(null);
    }
  }, []);

  async function pouzij(blob: Blob, o: Orez | null) {
    if (urlFotky.current) URL.revokeObjectURL(urlFotky.current);
    const url = URL.createObjectURL(blob);
    urlFotky.current = url;
    const img = await nactiObrazek(url);
    const ok = omezOrez(img, o ?? VYCHOZI_OREZ);
    setFotka(img);
    setOrez(ok);
    await vylisuj(img, ok);
  }

  // rozdělaný obal z minula
  useEffect(() => {
    let zije = true;
    (async () => {
      const blob = await nactiFotku();
      if (zije && blob) await pouzij(blob, nactiOrez()).catch(() => undefined);
      if (zije) setNacteno(true);
    })();
    return () => {
      zije = false;
      if (urlFotky.current) URL.revokeObjectURL(urlFotky.current);
    };
    // jen při otevření
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Appka z plochy na iPhonu po návratu ze sdílení nebo výběru fotky nechá
  // stránku posunutou o výšku stavového řádku a tlačítka „nefungují“, dokud
  // se stránka nesrovná (viz postrcStranku).
  useEffect(() => {
    const vratil = () => { if (!document.hidden) postrcStranku(); };
    document.addEventListener("visibilitychange", vratil);
    window.addEventListener("focus", postrcStranku);
    postrcStranku();
    return () => {
      document.removeEventListener("visibilitychange", vratil);
      window.removeEventListener("focus", postrcStranku);
      postrcStranku();
    };
  }, []);

  async function vybranaFotka(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setPracuju("Načítám fotku…");
    try {
      const mala = await zmensiFotku(f);
      await ulozFotku(mala);
      ulozOrez(null);
      await pouzij(mala, null);
    } catch {
      alert("Tuhle fotku se nepodařilo otevřít. Zkus jinou.");
    } finally {
      setPracuju(null);
      postrcStranku();
    }
  }

  function novyVyrez(o: Orez) {
    setVyrez(false);
    postrcStranku();
    if (!fotka) return;
    setOrez(o);
    ulozOrez(o);
    vylisuj(fotka, o);
  }

  async function sdilej(co: Vystup[]) {
    const soubory = co.map((v) => new File([v.blob], v.soubor, { type: "image/jpeg" }));
    if (navigator.canShare?.({ files: soubory })) {
      try {
        await navigator.share({ files: soubory });
      } catch {
        // zavřené sdílení není chyba
      }
      postrcStranku();
      return;
    }
    for (const v of co) {
      const a = document.createElement("a");
      a.href = v.url;
      a.download = v.soubor;
      a.click();
    }
  }

  async function odeber() {
    if (!(await potvrdit("Odebrat fotku?", "Oba obrázky zmizí z appky. Ty, co už máš uložené v telefonu, zůstanou.", "Odebrat"))) return;
    postrcStranku();
    await ulozFotku(null);
    ulozOrez(null);
    if (urlFotky.current) URL.revokeObjectURL(urlFotky.current);
    urlFotky.current = null;
    vystupy?.forEach((v) => URL.revokeObjectURL(v.url));
    setVystupy(null);
    setFotka(null);
    setOrez(VYCHOZI_OREZ);
  }

  function zpet() {
    if ((window.history.state as { idx?: number } | null)?.idx) kam(-1);
    else kam("/");
  }

  return (
    <div className="obal">
      <header className="obal-lista">
        <button className="obal-ikona" onClick={zpet} aria-label="Zpět"><Ikona i="zpet" /></button>
        <h1 className="obal-nadpis">Obal placky</h1>
        {fotka ? (
          <button className="obal-ikona" onClick={odeber} aria-label="Odebrat fotku" title="Odebrat fotku"><Ikona i="smazat" /></button>
        ) : <span className="obal-ikona" aria-hidden />}
      </header>

      <input ref={vyberFotky} type="file" accept="image/*" hidden onChange={vybranaFotka} />

      {nacteno && !fotka && (
        <main className="obal-uvod">
          {/* prázdný obal s vykukující deskou: ukazuje, co z fotky vznikne,
              a dá se na něj ťuknout stejně jako na tlačítko */}
          <div className="obal-uvod-scena">
            <i className="obal-uvod-deska" aria-hidden />
            <button className="obal-uvod-obal" onClick={() => vyberFotky.current?.click()} aria-label="Nahrát fotku">
              <span className="obal-uvod-plus" aria-hidden><Ikona i="plus" /></span>
              <span className="obal-uvod-text" aria-hidden>Tvoje fotka</span>
              <NalepkaNahled />
            </button>
          </div>
          <div className="obal-uvod-dole">
            <button className="obal-hlavni" onClick={() => vyberFotky.current?.click()}><Ikona i="fotka" />Nahrát fotku</button>
          </div>
        </main>
      )}

      {fotka && vystupy && (
        <main className="obal-hotovo">
          <div className="obal-vystupy">
            {vystupy.map((v) => (
              <figure key={v.soubor} className="obal-vystup">
                <img src={v.url} alt={v.nazev} />
                <figcaption>
                  <span>{v.nazev}</span>
                  <button onClick={() => sdilej([v])} aria-label={`Uložit nebo sdílet: ${v.nazev}`}><Ikona i="sdilet" /></button>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="obal-akce">
            <button className="obal-hlavni" onClick={() => sdilej(vystupy)}><Ikona i="sdilet" />Uložit oba obrázky</button>
            <div className="obal-akce-radek">
              {!jeCtverec(fotka) && <button onClick={() => setVyrez(true)}><Ikona i="vyrez" />Posunout výřez</button>}
              <button onClick={() => vyberFotky.current?.click()}><Ikona i="fotka" />Jiná fotka</button>
            </div>
            <p className="obal-rada">Na iPhonu jde obrázek uložit i podržením prstu: Přidat do Fotek.</p>
          </div>
        </main>
      )}

      {vyrez && fotka && <Vyrez img={fotka} orez={orez} hotovo={novyVyrez} zrusit={() => { setVyrez(false); postrcStranku(); }} />}

      {pracuju && <div className="obal-pracuju" role="status"><span>{pracuju}</span></div>}
    </div>
  );
}

/** Nálepka v rohu prázdného obalu, nakreslená stejně jako na výstupu. */
function NalepkaNahled() {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = c.current;
    if (!e) return;
    e.width = e.height = 600;
    kresliNalepku(e.getContext("2d")!, 0, 0, 600);
  }, []);
  return <canvas ref={c} className="obal-uvod-nalepka" aria-hidden />;
}

// ---------- posunutí výřezu ----------

interface Bod { x: number; y: number }

function Vyrez({ img, orez, hotovo, zrusit }: {
  img: HTMLImageElement; orez: Orez; hotovo: (o: Orez) => void; zrusit: () => void;
}) {
  const [o, setO] = useState(orez);
  const plocha = useRef<HTMLDivElement>(null);
  const platno = useRef<HTMLCanvasElement>(null);
  const [rozmer, setRozmer] = useState({ w: 0, h: 0 });
  const prsty = useRef(new Map<number, Bod>());
  const zacatek = useRef<{ o: Orez; stred: Bod; vzdal: number } | null>(null);

  useLayoutEffect(() => {
    const e = plocha.current!;
    const ro = new ResizeObserver(() => setRozmer({ w: e.clientWidth, h: e.clientHeight }));
    ro.observe(e);
    return () => ro.disconnect();
  }, []);

  // strana čtverce výřezu na obrazovce
  const F = Math.max(0, Math.min(rozmer.w, rozmer.h) - 40);

  useEffect(() => {
    const cv = platno.current;
    if (!cv || !F) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(rozmer.w * dpr);
    cv.height = Math.round(rozmer.h * dpr);
    const c = cv.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, rozmer.w, rozmer.h);
    const fx = (rozmer.w - F) / 2, fy = (rozmer.h - F) / 2;
    kresliVyrez(c, img, o, fx, fy, F);
    // co bude mimo obal, je ztmavené
    c.fillStyle = "rgba(20,20,16,.72)";
    c.beginPath();
    c.rect(0, 0, rozmer.w, rozmer.h);
    c.rect(fx, fy, F, F);
    c.fill("evenodd");
    kresliNalepku(c, fx, fy, F);
    c.strokeStyle = "rgba(255,255,255,.3)";
    c.lineWidth = 1;
    c.beginPath();
    for (const t of [1 / 3, 2 / 3]) {
      c.moveTo(fx + F * t, fy); c.lineTo(fx + F * t, fy + F);
      c.moveTo(fx, fy + F * t); c.lineTo(fx + F, fy + F * t);
    }
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.strokeRect(fx, fy, F, F);
  }, [img, o, F, rozmer]);

  function souhrn() {
    const b = [...prsty.current.values()];
    const stred = { x: b.reduce((s, p) => s + p.x, 0) / b.length, y: b.reduce((s, p) => s + p.y, 0) / b.length };
    const vzdal = b.length > 1 ? Math.hypot(b[0].x - b[1].x, b[0].y - b[1].y) : 0;
    return { stred, vzdal };
  }

  function dolu(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    prsty.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    zacatek.current = { o, ...souhrn() };
  }
  function pohyb(e: React.PointerEvent) {
    if (!prsty.current.has(e.pointerId) || !zacatek.current || !F) return;
    prsty.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const z = zacatek.current, ted = souhrn();
    const zoom = z.vzdal && ted.vzdal ? z.o.zoom * (ted.vzdal / z.vzdal) : z.o.zoom;
    const k = zoom / z.o.zoom;
    setO(omezOrez(img, {
      zoom,
      x: z.o.x * k + ((ted.stred.x - z.stred.x) * 1000) / F,
      y: z.o.y * k + ((ted.stred.y - z.stred.y) * 1000) / F,
    }));
  }
  function nahoru(e: React.PointerEvent) {
    prsty.current.delete(e.pointerId);
    zacatek.current = prsty.current.size ? { o, ...souhrn() } : null;
  }

  return (
    <div className="obal-vyrez" role="dialog" aria-label="Posunout výřez">
      <header className="obal-lista">
        <button className="obal-tise" onClick={zrusit}>Zrušit</button>
        <h2 className="obal-nadpis">Výřez</h2>
        <button className="obal-potvrdit" onClick={() => hotovo(o)}>Hotovo</button>
      </header>
      <div className="obal-vyrez-plocha" ref={plocha}
        onPointerDown={dolu} onPointerMove={pohyb} onPointerUp={nahoru} onPointerCancel={nahoru} onLostPointerCapture={nahoru}>
        <canvas ref={platno} />
      </div>
      <div className="obal-vyrez-dole">
        <label className="obal-posuvnik">
          <span>Přiblížení</span>
          <input type="range" min={100} max={500} value={Math.round(o.zoom * 100)} aria-valuetext={`${Math.round(o.zoom * 100)} %`}
            onChange={(e) => setO(omezOrez(img, { ...o, zoom: Number(e.target.value) / 100 }))} />
        </label>
        <p className="obal-rada">Fotku posouvej prstem, dvěma prsty přibližuj.</p>
        <button className="obal-tise obal-na-stred" onClick={() => setO(omezOrez(img, VYCHOZI_OREZ))}>Vrátit na střed</button>
      </div>
    </div>
  );
}
