import { Suspense, lazy, useEffect, useLayoutEffect, useState } from "react";
import { HashRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { PotvrzeniHost } from "./components/Potvrzeni";
import { Ramy } from "./components/Ramy";
import { FabMenu } from "./components/FabMenu";
import { Natoc } from "./components/Natoc";
import { Uvod, odklidZnacku, pockejNaZnacku, postrcStranku } from "./components/Uvod";
import { Brana } from "./components/Brana";
import { KATEGORIE } from "./lib/data";
import { useSvih } from "./lib/svih";
import { useUcet } from "./lib/prihlaseni";
import { spustSync, zastavSync } from "./lib/sync";
import { Hospody } from "./obrazovky/Hospody";
import { Hra } from "./obrazovky/Hra";
import { Kategorie } from "./obrazovky/Kategorie";
import { Pravidla } from "./obrazovky/Pravidla";
import { Tymy } from "./obrazovky/Tymy";
import { Ukoly } from "./obrazovky/Ukoly";

// Editor obalu placky je velký (canvas, efekty, 44 písem) a většina hráčů ho
// otevře jednou za večer, tak se stahuje až ve chvíli, kdy na něj někdo ťukne.
const Obal = lazy(() => import("./obrazovky/Obal"));

/** Úvod (pět plakátů s příběhem večera) je vypnutý: „stejně všichni víme,
 *  o co jde“ (Mišák). Kód i texty (components/Uvod.tsx, lib/pribeh.ts)
 *  zůstávají; zapne se tady. Bez úvodu odklidí značku z index.html appka
 *  sama, viz níž. */
const S_UVODEM = false;

// jako v nativní appce: prohlížeč si pozici posunu nepamatuje, každá obrazovka začíná nahoře
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

export function App() {
  // Úvod běží po každém spuštění a vždycky jde přeskočit – takhle to chtěl Mišák.
  // Appka se pod ním už kreslí a připojuje, takže po doběhnutí je hned hotová.
  // Kdo ještě nezadal heslo, má pořadí: značka, heslo, úvod. Úvod proto čeká,
  // dokud je venku, a značku mezitím odklidí brána.
  const [uvod, setUvod] = useState(true);

  // Živé pořadí jede až pod přihlášeným účtem; bez něj server do tabulky
  // nepustí. Bez nastaveného serveru běží appka jen z telefonu jako dřív.
  const ucet = useUcet();
  const venku = ucet === "venku";
  useEffect(() => {
    if (ucet === "hrac" || ucet === "spravce") spustSync();
    else zastavSync();
  }, [ucet]);

  // Bez úvodu: značka se dokreslí a odejde, appka se odkryje (html.uvodni ji
  // do té doby schovává). Odhlášenému značku odklidí brána s heslem a appka
  // se odkryje hned po přihlášení, ne až po další vteřině čekání.
  useEffect(() => {
    if (S_UVODEM || venku) return;
    let platne = true;
    const odkryj = () => {
      if (!platne) return;
      odklidZnacku();
      document.documentElement.classList.remove("uvodni");
      postrcStranku();
    };
    if (document.getElementById("uvod")) pockejNaZnacku().then(odkryj);
    else odkryj();
    return () => { platne = false; };
  }, [venku]);

  return (
    <HashRouter>
      <Natoc />
      {S_UVODEM && uvod && !venku && <Uvod hotovo={() => setUvod(false)} />}
      <PotvrzeniHost />
      {venku ? <Brana /> : <Routes>
        {/* Editor má vlastní lištu a celou obrazovku, bez rozcestníku. */}
        <Route path="obal" element={<Suspense fallback={null}><Obal /></Suspense>} />
        <Route element={<Kostra />}>
          <Route index element={<Hra />} />
          <Route path="ukoly" element={<Ukoly />} />
          <Route path="ukoly/:kat" element={<Kategorie />} />
          <Route path="tymy" element={<Tymy />} />
          <Route path="hospody" element={<Hospody />} />
          <Route path="pravidla" element={<Pravidla />} />
          {/* stará adresa z oblíbených nebo překlep – ať to nespadne na prázdnou stránku */}
          <Route path="*" element={<Hra />} />
        </Route>
      </Routes>}
    </HashRouter>
  );
}

// Pořadí pro švih do boku. Stejné jako v rozcestníku, ať se to nepere.
const HLAVNI = ["/", "/ukoly", "/tymy", "/hospody", "/pravidla"];
const KATEGORIE_CESTY = KATEGORIE.map((k) => `/ukoly/${k.id}`);

function Kostra() {
  const { pathname } = useLocation();
  // V kategorii se švihem chodí mezi kategoriemi, ne na jinou obrazovku –
  // tam člověk zrovna prochází úkoly a skok na Hospody by byl překvapení.
  const svih = useSvih(pathname.startsWith("/ukoly/") ? KATEGORIE_CESTY : HLAVNI);
  // ještě před vykreslením nové obrazovky, ať neproblikne na staré pozici
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="app" {...svih.obal}>
      <Ramy />
      {/* klíč podle adresy: každá obrazovka přijede, ne střih */}
      <main className={`obrazovka${svih.prichod ? ` z-${svih.prichod}` : ""}`}
        key={pathname} ref={svih.vrstva}>
        <Outlet />
      </main>
      <FabMenu />
    </div>
  );
}
