/** User images live in IndexedDB; nodes refer to them as `asset:<id>`. Built-in art uses plain URLs. */
const DB = 'binkli', V = 1;
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, V);
    r.onupgradeneeded = () => { r.result.createObjectStore('assets'); r.result.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
async function tx<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const d = await db();
    return await new Promise<T>((res, rej) => { const r = f(d.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  } catch { return undefined; }                 // private mode etc: the app still works, it just won't remember
}
export const kvGet = <T,>(k: string) => tx<T>('kv', 'readonly', (s) => s.get(k) as IDBRequest<T>);
export const kvSet = (k: string, v: unknown) => tx('kv', 'readwrite', (s) => s.put(v, k));

const blobs = new Map<string, Blob>();
export async function putAsset(b: Blob): Promise<string> {
  const id = crypto.randomUUID();
  blobs.set(id, b);
  await tx('assets', 'readwrite', (s) => s.put(b, id));
  return `asset:${id}`;
}
/** Drop stored images no page (or undo step) refers to any more. */
export async function sweepAssets(used: Set<string>) {
  const keys = (await tx<IDBValidKey[]>('assets', 'readonly', (s) => s.getAllKeys())) ?? [];
  for (const k of keys) if (!used.has(`asset:${String(k)}`)) await tx('assets', 'readwrite', (s) => s.delete(k) as IDBRequest<undefined>);
}

export interface Pic { img: ImageBitmap | HTMLImageElement; w: number; h: number; /** size of the file itself */ nw: number; nh: number }
const pics = new Map<string, Promise<Pic>>();
/** `src#s` is the small version (long side 1100): a line of forty phone photos at full size would not fit in memory. */
export const SMALL = '#s';
export const small = (src: string) => src + SMALL;
export function loadPic(key: string): Promise<Pic> {
  let p = pics.get(key);
  if (!p) {
    const lite = key.endsWith(SMALL), src = lite ? key.slice(0, -SMALL.length) : key;
    p = (async () => {
      let blob: Blob | undefined;
      if (src.startsWith('asset:')) {
        const id = src.slice(6);
        blob = blobs.get(id) ?? (await tx<Blob>('assets', 'readonly', (s) => s.get(id) as IDBRequest<Blob>));
        if (!blob) throw new Error('missing image');
      }
      const url = blob ? URL.createObjectURL(blob) : src;
      try {
        const i = new Image();
        i.src = url;
        await i.decode();
        const nw = i.naturalWidth || 800, nh = i.naturalHeight || 800;
        const cap = lite ? 1100 : 4096, k = Math.min(1, cap / Math.max(nw, nh));
        const c = await createImageBitmap(i, { resizeWidth: Math.round(nw * k), resizeHeight: Math.round(nh * k), resizeQuality: 'high' });
        return { img: c, w: c.width, h: c.height, nw, nh };
      } finally { if (blob) URL.revokeObjectURL(url); }
    })();
    p.catch(() => pics.delete(key));
    pics.set(key, p);
  }
  return p;
}
/** Let go of a decoded picture; it will simply be read again if anyone asks. */
export function dropPic(key: string) { const p = pics.get(key); if (!p) return; pics.delete(key); void p.then((q) => { if ('close' in q.img) q.img.close(); }).catch(() => null); }
export async function picCanvas(src: string, max: number): Promise<HTMLCanvasElement> {
  const key = max <= 1100 && !src.endsWith(SMALL) ? small(src) : src, p = await loadPic(key);
  const k = Math.min(1, max / Math.max(p.w, p.h));
  const c = document.createElement('canvas'); c.width = Math.round(p.w * k); c.height = Math.round(p.h * k);
  c.getContext('2d', { willReadFrequently: true })!.drawImage(p.img, 0, 0, c.width, c.height);
  return c;
}
