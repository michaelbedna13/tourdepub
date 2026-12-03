// Obal přežije zavření appky: výřez leží v localStorage, fotka (moc velká
// na localStorage) v IndexedDB.
import type { Orez } from "./vystupy";

const KLIC = "tourdepub-obal-orez";
const DB = "tourdepub-obal";

export function nactiOrez(): Orez | null {
  try {
    // dokument ze staršího editoru obalu už nikdo nepotřebuje
    localStorage.removeItem("tourdepub-obal");
    const o = JSON.parse(localStorage.getItem(KLIC) ?? "null") as Orez | null;
    return o && [o.x, o.y, o.zoom].every((n) => typeof n === "number" && isFinite(n)) ? o : null;
  } catch {
    return null;
  }
}

export function ulozOrez(o: Orez | null) {
  try {
    if (o) localStorage.setItem(KLIC, JSON.stringify(o));
    else localStorage.removeItem(KLIC);
  } catch {
    // plné nebo zakázané úložiště: výřez jen nepřežije zavření
  }
}

function otevri(): Promise<IDBDatabase> {
  return new Promise((ok, chyba) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fotky");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => chyba(r.error);
  });
}

async function transakce<T>(rezim: IDBTransactionMode, prace: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await otevri();
  try {
    return await new Promise<T>((ok, chyba) => {
      const r = prace(db.transaction("fotky", rezim).objectStore("fotky"));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => chyba(r.error);
    });
  } finally {
    db.close();
  }
}

export async function nactiFotku(): Promise<Blob | null> {
  try {
    return (await transakce<Blob | undefined>("readonly", (s) => s.get("fotka"))) ?? null;
  } catch {
    return null;
  }
}

export async function ulozFotku(b: Blob | null) {
  try {
    await transakce<unknown>("readwrite", (s) => (b ? s.put(b, "fotka") : s.delete("fotka")) as IDBRequest<unknown>);
  } catch {
    // viz ulozOrez
  }
}

/** Fotka z telefonu bývá 12 Mpx a víc. Na obal stačí 2048 px na kratší
 *  straně (výstupy mají 1600 px), a menší fotka se rychleji kreslí i ukládá. Orientaci z EXIFu prohlížeč u <img>
 *  použije sám. */
export async function zmensiFotku(soubor: Blob): Promise<Blob> {
  const url = URL.createObjectURL(soubor);
  try {
    const img = await nactiObrazek(url);
    const MAX = 2048;
    const k = Math.min(1, MAX / Math.min(img.naturalWidth, img.naturalHeight));
    if (k === 1 && soubor.type === "image/jpeg") return soubor;
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, chyba) =>
      c.toBlob((b) => (b ? ok(b) : chyba(new Error("toBlob"))), "image/jpeg", 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function nactiObrazek(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, chyba) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => chyba(new Error("Fotka nejde načíst"));
    img.src = url;
  });
}
