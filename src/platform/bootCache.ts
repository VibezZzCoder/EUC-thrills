/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * One replaceable city per game on this origin. Completely separate from the
 * player's saves. Start reading during the module download, while the cover is
 * visible. Native structured clone keeps the graph's shared references, Maps,
 * typed buffers, undefined fields and negative zeros intact.
 */
export interface BootCache {
  readonly read: Promise<unknown>;
  save(value: unknown): void;
}

const STORE = 'city';
const WAIT_MS = 1200;
// Work budget in logical bytes, before the browser's encoding/compression.
// Count object keys and visits as well as the raw GPU upload arrays.
const MAX_BYTES = 96 * 1024 * 1024;

/** Corruption check, not authentication. Walk each object once and include
 * aliases in the check. A plain JSON round trip would lose numerical and
 * ownership information. Limit the work on oversized or unexpected values. */
export function bootChecksum(value: unknown): number {
  const seen = new Map<object, number>();
  const number = new Float64Array(1), bits = new Uint32Array(number.buffer);
  let sum = 0x811c9dc5, remaining = MAX_BYTES;
  const add = (word: number) => { sum = Math.imul(sum ^ word, 0x01000193); };
  const string = (s: string) => {
    remaining -= s.length * 2;
    if (remaining < 0) throw new RangeError('City exceeds boot cache budget');
    add(s.length);
    for (let i = 0; i < s.length; i++) add(s.charCodeAt(i));
  };
  const visit = (v: unknown): void => {
    remaining -= 4;
    if (remaining < 0) throw new RangeError('City exceeds boot cache budget');
    if (typeof v === 'number') {
      number[0] = v;
      add(1); add(bits[0]); add(bits[1]);
    } else if (typeof v === 'string') { add(2); string(v); }
    else if (v === undefined) add(3);
    else if (v === null) add(4);
    else if (typeof v === 'boolean') add(v ? 5 : 6);
    else if (typeof v === 'object') {
      const ref = seen.get(v);
      if (ref !== undefined) { add(7); add(ref); return; }
      seen.set(v, seen.size);
      if (Array.isArray(v)) {
        if (v.length > remaining / 4) throw new RangeError('City exceeds boot cache budget');
        add(8); add(v.length);
        for (let i = 0; i < v.length; i++) {
          if (v[i] !== undefined || i in v) visit(v[i]);
          else { remaining -= 4; add(9); }
        }
      } else if (v instanceof Map) {
        add(10); add(v.size);
        for (const [key, entry] of v) { visit(key); visit(entry); }
      } else if (ArrayBuffer.isView(v)) {
        add(11); string(v.constructor.name); add(v.byteLength);
        remaining -= v.byteLength;
        if (remaining < 0 || v.byteOffset !== 0 || v.byteLength !== v.buffer.byteLength) throw new RangeError('Unexpected city buffer');
        const words = new Uint32Array(v.buffer, 0, v.byteLength >>> 2);
        let partial = sum;
        for (let i = 0; i < words.length; i++) partial = Math.imul(partial ^ words[i], 0x01000193);
        sum = partial;
        for (const byte of new Uint8Array(v.buffer, words.byteLength)) add(byte);
      } else {
        if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) {
          throw new TypeError('City cache requires plain records');
        }
        const keys = Object.keys(v);
        add(12); add(keys.length);
        for (const key of keys) { string(key); visit((v as Record<string, unknown>)[key]); }
      }
    } else throw new TypeError('Unsupported boot value');
  };
  visit(value);
  if (remaining < 0) throw new RangeError('City exceeds boot cache budget');
  return sum;
}

interface Entry { data: unknown; check: number }

/** A stuck open or blocked upgrade must never strand the loading cover.
 * The clear and put share one transaction, so quota refusal keeps the old
 * entry. A late open closes without starting work. */
function access(name: string, key: string, write?: Entry): Promise<Entry | null | undefined> {
  return new Promise(resolve => {
    let pending = true;
    const finish = (entry: Entry | null | undefined = undefined) => {
      pending = false;
      clearTimeout(timer);
      resolve(entry);
    };
    const timer = setTimeout(() => finish(), WAIT_MS);
    try {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = open.onblocked = () => finish();
      open.onsuccess = () => {
        const db = open.result;
        try {
          if (!pending) return;
          const tx = db.transaction(STORE, write ? 'readwrite' : 'readonly');
          tx.onabort = () => finish();
          const store = tx.objectStore(STORE);
          if (write) {
            tx.oncomplete = () => finish();
            store.clear();
            try { store.put(write, key); } catch { tx.abort(); }
          } else {
            const request = store.get(key);
            tx.oncomplete = () => {
              if (!pending) return;
              try { finish(request.result ?? null); } catch { finish(); }
            };
          }
        } catch { finish(); }
        finally { db.close(); }
      };
    } catch { finish(); }
  });
}

export function openBootCache(): BootCache | null {
  const params = new URLSearchParams(location.search);
  const build = document.querySelector<HTMLMetaElement>('meta[name="euc-city-build"]')?.content;
  // Do not cache diagnostics. In particular, the wheel preset, probe cadence
  // and forced presentation can each change the inputs to preparation.
  if (!build || (params.get('level') ?? 'generated') !== 'generated'
    || [...params.keys()].some(k => k !== 'level' && k !== 'seed')) return null;
  // One slot per project, even for local file releases with changing names.
  // Only canonical seeds are used as lookup hints. The app independently
  // checks the fully resolved seed and installed world before accepting.
  const seed = params.get('seed') ?? '';
  if (seed && !/^[a-z0-9-]{1,24}$/.test(seed)) return null;
  const name = 'euc-thrills-boot-' + build.split('.')[0];
  const key = build + '/' + seed;
  let writable = false;
  return {
    read: access(name, key).then(entry => {
      writable = entry !== undefined; // unavailable/blocked store vs an ordinary miss
      if (!entry || entry.check !== bootChecksum(entry.data)) return null;
      return entry.data;
    }).catch(() => null),
    save(data) {
      if (!writable) return;
      try {
        const check = bootChecksum(data);
        void access(name, key, { check, data });
      } catch { /* The optional cache cannot prevent the ride. */ }
    },
  };
}
