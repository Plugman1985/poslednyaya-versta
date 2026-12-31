// Сохранения: сразу в память браузера, а внутри Claude ещё и в личную облачную запись. Плюс код, который можно скопировать.
const KEY = 'versta.save.v1', SET = 'versta.set.v1';
const read = k => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());

export const valid = s => !!(s && typeof s === 'object' && s.v === 1 && s.story && typeof s.story.ch === 'number' && s.stats && typeof s.time === 'number');
export async function encode(s) {
  const u = new TextEncoder().encode(JSON.stringify(s)); if (typeof CompressionStream === 'function') try { return 'V1.' + b64(await pipe(u, new CompressionStream('deflate-raw'))); } catch (e) { /* обойдёмся без сжатия */ } return 'V0.' + b64(u);
}
export async function decode(t) {
  try { const m = /^(V[01])\.([\w-]+)$/.exec(t.replace(/\s+/g, '')); if (!m) return null; let u = un64(m[2]); if (m[1] === 'V1') u = await pipe(u, new DecompressionStream('deflate-raw')); const s = JSON.parse(new TextDecoder().decode(u)); return valid(s) ? s : null; } catch (e) { return null; }
}

export class Store {
  // key — где лежит в браузере, doc — как называется облачная запись; у «Хоррора» своё место, обычную поездку он не трогает
  constructor(key = KEY, doc = 'save') { this.key = key; this.doc = doc; this.mem = null; this.cloud = null; this.busy = false; this.next = null; this.last = ''; this.onCloud = null; this.state = 'local'; }
  settings(def) { return { ...def, ...(read(SET) || {}) }; }
  saveSettings(s) { write(SET, s); }
  load() { const s = this.mem || read(this.key); return valid(s) ? s : null; }
  // облако подключаем в фоне: игра никогда его не ждёт
  async connect() {
    try {
      const c = globalThis.claude; if (!c || typeof c.use !== 'function') return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
      const ref = db.doc('data/users/' + id + '/' + this.doc); let snap = await ref.get(), far = null;
      // ответ из кэша может быть старее облака: ждём настоящий, иначе новая запись затрёт более свежую
      if (snap && snap.metadata && snap.metadata.fromCache) snap = await this.fresh(ref); if (!snap) return; if (snap.exists) { const d = snap.data(); if (d && typeof d.json === 'string') { try { far = JSON.parse(d.json); } catch (e) { far = null; } } }
      this.cloud = ref; this.state = 'cloud'; const near = this.load(); if (valid(far) && (!near || (far.saved || 0) > (near.saved || 0))) { this.mem = far; write(this.key, far); this.last = JSON.stringify({ ...far, saved: 0 }); if (this.onCloud) this.onCloud(far); }
    } catch (e) { this.cloud = null; this.state = 'local'; }
  }
  fresh(ref) { return new Promise(res => { let off = null, done = false; const end = v => { if (done) return; done = true; clearTimeout(t); setTimeout(() => off && off(), 0); res(v); }, t = setTimeout(() => end(null), 20000); off = ref.onSnapshot(q => { if (!(q.metadata && q.metadata.fromCache)) end(q); }, () => end(null)); }); }
  save(s) { // пишем, только когда что-то действительно изменилось
    const t = JSON.stringify({ ...s, saved: 0 }); if (t === this.last) return; this.last = t; s.saved = Date.now(); this.mem = JSON.parse(JSON.stringify(s)); write(this.key, this.mem); this.push();
  }
  async push() {
    if (!this.cloud || !this.mem) return; this.next = this.mem; if (this.busy) return; this.busy = true;
    try { while (this.next) { const s = this.next; this.next = null; const json = JSON.stringify(s); if (json.length > 200000) break; await this.cloud.set({ json, at: s.saved, title: s.mode === 'free' ? 'Доставок: ' + s.stats.done : 'Глава ' + s.story.ch }); await new Promise(r => setTimeout(r, 1500)); } } catch (e) { this.cloud = null; this.state = 'local'; } this.busy = false;
  }
  wipe() { this.mem = null; this.last = ''; try { localStorage.removeItem(this.key); } catch (e) { /* хранилище закрыто */ } }
}
