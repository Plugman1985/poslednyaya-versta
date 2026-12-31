// Интерфейс: экран поездки, подсказки, диалоги, уведомления, касания. Крупные панели — в panels.js.
import { h, ic, wipe } from './dom.js';
import { iconURL } from './icons.js';
import { Px } from '../gfx/px.js';
import { paint, hasTex } from '../gfx/textures.js';
import { eachTextPixel, textWidth } from '../font.js';
import { clamp, wrapAngle, fmt, damp } from '../util.js';
import { nameOf, LOOK, VOICE } from '../game/people.js';
import { CATS, catPortrait, doorPortrait } from '../gfx/cats.js';
import { ITEMS } from '../game/eco.js';
import { WEATHER } from '../world/env.js';
import { panels } from './panels.js';
import { minis } from './mini.js';
import { Nav, NW, NH } from './nav.js';
import { phone } from './phone.js';

const pad2 = n => String(n).padStart(2, '0');
const PADK = { E: 'A', Q: 'B', V: 'Y', R: 'X', T: 'LB', F: 'RB', H: 'L3', C: 'R3', Tab: '⧉' };

export class UI {
  constructor(root, set) {
    this.root = root; this.set = set; this.G = null; this.stack = []; this.dlg = null; this.quietPause = false; this.sel = null; this.u = 2; this.last = {}; this.faces = {}; this.toasts = []; this.hideHud = true; this.subT = 0; this.hintT = 0; this.radT = 0; this.wasLock = false;
    const E = this.E = {}; const mk = (k, e) => (E[k] = e);
    root.append(mk('scan', h('div', { id: 'scan', className: 'off' })), h('div.lb.a'), h('div.lb.b'),
      mk('hud', h('div', { id: 'hud', className: 'hide' },
        h('div.sh', { id: 'tl' }, h('div.clk', null, mk('time', h('span.t', null, '08:30')), h('div.d', null, mk('date', h('span', null, '')), h('small', null, mk('wic', h('img.ic', { alt: '' })), mk('temp', h('span'))))), mk('goal', h('div', { id: 'goal' }))),
        mk('comp', h('canvas', { id: 'comp', width: 196, height: 30 })),
        h('div.sh', { id: 'tr' }, mk('radio', h('div', { id: 'radio' }, ic('radio'), mk('radt', h('div')))), mk('toasts', h('div', { css: 'display:flex;flex-direction:column;align-items:flex-end;gap:.3rem;max-width:100%' }))),
        mk('nav', h('div', { id: 'nav', className: 'off' }, mk('navc', h('canvas', { width: NW, height: NH })))),
        h('div', { id: 'needs' }, mk('warm', this.bar('mitten', '#b3aaa4')), mk('energy', this.bar('cup', '#8c908c'))),
        h('div', { id: 'br' }, mk('held', h('div.cut', { id: 'held', className: 'cut off' })), mk('slots', h('div', { id: 'slots' })), mk('drive', h('div.sh', { id: 'drive', className: 'sh off' }, h('div.sp', null, mk('spd', h('span', null, '0')), h('small', null, 'км/ч')), h('div.bars', null, mk('fuel', this.bar('fuel', '#b3aaa4')), mk('cond', this.bar('wrench', '#8f9295')))))),
        mk('cross', h('div', { id: 'cross', className: 'off' })), mk('prompt', h('div', { id: 'prompt' })), mk('hint', h('div.cut2', { id: 'hint' })))),
      mk('sub', h('div.sh', { id: 'sub' })), mk('touch', h('div', { id: 'touch' }, mk('stick', h('div', { id: 'stick' }, h('i'))))), mk('chap', h('div', { css: 'display:contents' })), mk('cards', h('div.sh', { id: 'cards' })), mk('wrap', h('div', { id: 'wrap' })), mk('dlgw', h('div', { css: 'display:contents' })));
    this.cx = E.comp.getContext('2d'); this.layout(); addEventListener('resize', () => this.layout());
    document.addEventListener('pointerdown', e => { if (this.dlg && this.dlg.ch && this.G.input.lock) { e.preventDefault(); if (this.sel) this.sel.click(); return; } if (this.dlg && !this.modal && this.dlg.adv && !(e.target.closest && e.target.closest('.ch button'))) { e.preventDefault(); this.dlg.adv(); } });
    Object.assign(this, minis(this), panels(this), phone(this)); this.nav = new Nav(this, E.navc);
  }
  bar(icon, c) { const i = h('i'), e = h('div.bar', null, ic(icon), h('div.b', null, i)); e.fill = i; i.style.setProperty('--c', c); return e; }
  layout() { const dpr = window.devicePixelRatio || 1, w = innerWidth, H = innerHeight, k = this.set.ui || 1; let u = Math.min(w / 640, H / 360) * k; const min = w < 480 ? 1.2 : 1.33; u = Math.max(min, Math.round(u * dpr) / dpr); u = Math.max(1, Math.round(u * dpr)) / dpr; if (u < min) u = w < 480 ? 1.25 : 1.5; this.u = u; document.documentElement.style.fontSize = u * 10 + 'px'; this.E.scan.classList.toggle('off', !this.set.scan); this.map2 = null; }
  /* ---------- режим интерфейса ---------- */
  get modal() { return this.stack.length > 0; }
  sync() { const G = this.G; if (!G) return; const on = this.modal || !!this.dlg || G.title || !!this.block; const I = G.input; if (on !== I.ui) { if (on) { this.wasLock = I.lock; I.setUI(true, !!this.dlg && !this.modal); } else { I.setUI(false); if (this.wasLock && !I.lock) I.request(); this.wasLock = false; } } else if (on && this.modal && I.lock) { this.wasLock = true; I.release(); } G.paused = this.stack.some(p => p.pause); this.quietPause = !this.stack.some(p => p.mute); this.E.wrap.classList.toggle('on', this.modal); this.E.wrap.classList.toggle('dim', this.stack.some(p => p.dim)); this.E.wrap.classList.toggle('right', this.stack.some(p => p.right)); this.hudVis(); }
  hudVis() { const G = this.G, top = this.stack[this.stack.length - 1]; this.E.hud.classList.toggle('hide', !!(this.hideHud || !G || G.title || G.credits || (top && !top.hud))); document.body.classList.toggle('boxed', !!(G && G.boxed)); this.E.touch.style.visibility = this.modal || this.dlg || !G || G.title || G.credits || G.busy ? 'hidden' : 'visible'; }
  // открыть панель; возвращает обещание, которое выполняется при закрытии
  open(el, o = {}) {
    return new Promise(res => {
      const p = { el, pause: true, dim: true, close: true, at: performance.now(), ...o, res }; el.tabIndex = -1; if (p.close) el.append(h('button.x', { 'aria-label': 'Закрыть', f: () => this.close(p) }, '×')); for (const q of this.stack) q.el.style.display = 'none'; this.stack.push(p); this.E.wrap.append(el); this.sync(); const f = el.querySelector('[data-f0]') || el.querySelector('[data-f]:not(.x)'); this.focus(f || null, true); if (!o.silent && this.G) this.G.sfx.paper(); if (p.init) p.init(p);
    });
  }
  close(p = this.stack[this.stack.length - 1], val) { const i = this.stack.indexOf(p); if (i < 0) return; this.stack.splice(i, 1); p.el.remove(); if (p.onClose) p.onClose(); const t = this.stack[this.stack.length - 1]; if (t) { t.el.style.display = ''; this.focus(t.el.querySelector('[data-f]:not(.x)'), true); } this.sync(); p.res(val); }
  closeAll() { while (this.stack.length) this.close(); }
  focus(e, quiet) { if (this.sel === e) return; if (this.sel) this.sel.classList.remove('sel'); this.sel = e; if (e) { e.classList.add('sel'); if (!quiet) { if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); this.G && this.G.sfx.tick(); } } }
  scope() { const t = this.stack[this.stack.length - 1]; return t ? t.el : this.dlg && this.dlg.ch ? this.dlg.ch : this.titleEl || null; }
  move(dx, dy) {
    const s = this.scope(); if (!s) return; const L = [...s.querySelectorAll('[data-f]')].filter(e => e.offsetParent !== null); if (!L.length) return; if (!this.sel || !L.includes(this.sel)) return this.focus(L[0]); const a = this.sel.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let b = null, bd = 1e9;
    for (const e of L) { if (e === this.sel) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, f = x * dx + y * dy; if (f < 4) continue; const over = dy ? Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)) : Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom)), edge = dy ? (dy > 0 ? r.top - a.bottom : a.top - r.bottom) : (dx > 0 ? r.left - a.right : a.left - r.right), d = Math.max(0, edge) + over * 3 + Math.abs(dy ? x : y) * .2; if (d < bd) { bd = d; b = e; } } if (b) this.focus(b);
  }
  key(k, e) {
    const G = this.G, top = this.stack[this.stack.length - 1]; if (this.block && this.block.key) return this.block.key(k, e); if (top && top.key && top.key(k, e)) return true;
    if (this.dlg) { const d = this.dlg; if (d.ch) { if (k === 'up' || k === 'down') { this.move(0, k === 'up' ? -1 : 1); return true; } const n = /^i([1-5])$/.exec(k); if (n && d.pick) { d.pick(+n[1] - 1); return true; } if (['use', 'ok', 'space', 'useH'].includes(k)) { if (this.sel && !(e && e.repeat)) this.sel.click(); return true; } return true; } if (['use', 'ok', 'space', 'esc', 'useH'].includes(k)) { if (!(e && e.repeat)) d.adv(); return true; } return true; }
    if (top) { const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k]; if (dir) { if (dir[0] && this.sel && this.sel.adj) { this.sel.adj(dir[0]); return true; } this.move(...dir); return true; } if (['use', 'ok', 'space'].includes(k)) { if (this.sel && !(e && e.repeat)) this.sel.click(); return true; } if (k === 'esc' || (k === 'tab' && top.id === 'clip') || ({ map: 'map', journal: 'journal', bag: 'bag' }[k] && top.id === 'clip')) { if (top.close && !(e && e.repeat) && performance.now() - top.at > 220) this.close(top); return true; } return k !== undefined && !/^F\d|^Key[LUOPN]/.test(k); }
    if (G && G.title) { if (k === 'up' || k === 'down') { this.move(0, k === 'up' ? -1 : 1); return true; } if (['use', 'ok', 'space'].includes(k)) { if (this.sel && !(e && e.repeat)) this.sel.click(); return true; } }
    return false;
  }
  hover(e) { const t = e.target.closest && e.target.closest('[data-f]'); if (t && this.scope() && this.scope().contains(t)) this.focus(t, true); }
  attach(G) { this.G = G; G.input.onUI = (k, e) => this.key(k, e); this.root.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') this.hover(e); }); this.root.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-f]')) G.sfx.click(); }, true); G.input.onTouch = () => { if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); this.touchMode = null; } }; G.input.onStick = (x, y, dx, dy, end) => { const s = this.E.stick; if (end) { s.style.display = 'none'; return; } s.style.display = 'block'; s.style.left = x + 'px'; s.style.top = y + 'px'; s.firstChild.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }; G.input.onUnlock = () => { if (!this.modal && !this.dlg && !G.title && !G.busy && !G.credits) this.pauseMenu(); }; }

  /* ---------- уведомления ---------- */
  toast(text, icon) { const old = this.toasts.find(t => t.text === text); if (old) { old.t = 0; return; } const e = h('div.toast.cut', null, icon && ic(icon), h('span', null, text)); this.E.toasts.append(e); this.toasts.push({ e, t: 0, text }); while (this.toasts.length > 5) this.toasts.shift().e.remove(); }
  hint(text, key) { const k = key && this.keyFor(key); wipe(this.E.hint).append(k ? h('kbd', { css: 'font:inherit;background:var(--paper);color:var(--pen);padding:0 .4rem;margin-right:.5rem' }, k) : '', text); this.E.hint.classList.add('on'); this.hintT = 3 + text.length * .06; }
  keyFor(n) { const K = { use: 'E', drop: 'Q', horn: 'H', journal: 'Tab', map: 'M', light: 'F', radio: 'R', cam: 'V', call: 'C', tune: 'T', phone: 'G', nav: 'N', space: 'Пробел' }[n]; if (!K) return null; const l = this.G.input.last; return l === 'touch' ? null : l === 'pad' ? PADK[K] || K : K; }
  goal(text, fresh) { const g = this.E.goal; if (this.last.goal === text && !fresh) return; this.last.goal = text; wipe(g); if (!text) return; g.append(ic('flag'), h('span', null, text)); if (fresh) { g.classList.remove('new'); void g.offsetWidth; g.classList.add('new'); } }
  radioInfo(label, song) { wipe(this.E.radt).append(label, song ? h('small', null, '♪ ' + song) : ''); this.E.radio.classList.add('on'); this.radT = 5; }
  radioSub(text, dur, id) { wipe(this.E.sub).append(h('b', null, id === 'radio' ? '88.4 ' : id === 'x48' ? '48.0 ' : ''), text); this.E.sub.classList.add('on'); this.subT = dur; }
  subtitle(text, dur = 3) { wipe(this.E.sub).append(text); this.E.sub.classList.add('on'); this.subT = dur; }
  // список действий: [{k:'use', n, hold, p, sec}]
  prompt(list) { const key = list.map(p => p.k + p.n + (p.sec || '')).join('|') + this.G.input.last; if (key !== this.last.prompt) { this.last.prompt = key; wipe(this.E.prompt); this.prs = list.map(p => { const e = h('div.pr.cut' + (p.sec ? '.sec' : ''), { on: { pointerdown: ev => { if (ev.pointerType === 'touch') { ev.preventDefault(); ev.stopPropagation(); this.G.input.button(p.k, true); } }, pointerup: () => this.G.input.button(p.k, false), pointercancel: () => this.G.input.button(p.k, false) } }, h('kbd', null, this.keyFor(p.k) || ''), h('span', null, p.n), p.hold ? h('i') : null); this.E.prompt.append(e); return e; }); } list.forEach((p, i) => { if (p.hold) { const b = this.prs[i].querySelector('i'); if (b) b.style.width = clamp((p.p || 0) * 100, 0, 100) + '%'; } }); }

  /* ---------- каждый кадр ---------- */
  update(dt) {
    const G = this.G; for (const t of [...this.toasts]) { t.t += dt; if (t.t > 4.4 && !t.out) { t.out = 1; t.e.classList.add('out'); } if (t.t > 4.8) { t.e.remove(); this.toasts.splice(this.toasts.indexOf(t), 1); } } if (this.subT > 0 && (this.subT -= dt) <= 0) this.E.sub.classList.remove('on'); if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.E.hint.classList.remove('on'); if (this.radT > 0 && (this.radT -= dt) <= 0) this.E.radio.classList.remove('on');
    if (this.dlg && this.dlg.tick) this.dlg.tick(dt); const top = this.stack[this.stack.length - 1]; if (top && top.tick) top.tick(dt); if (this.block && this.block.tick) this.block.tick(dt); if (this.onTick) this.onTick(dt); if (this.hideHud || G.title || G.credits) return;
    const L = this.last, s = G.st, min = G.now(), hh = Math.floor(min / 60) % 24, mm = Math.floor(min) % 60, T = G.summer && !G.sumClock ? '23:48' : pad2(hh) + ':' + pad2(mm), blink = T; if (L.time !== blink) { L.time = blink; this.E.time.textContent = blink; } const D = G.dateText(); if (L.date !== D) { L.date = D; this.E.date.textContent = D; }
    const tp = G.summer ? Math.round(22 - G.env.sumNight * 34) : G.player.mode === 'room' ? 21 : G.env.temp, W = G.summer ? (G.env.sumNight > .5 ? 'moon' : 'w_sun') : G.env.sunUp > .3 && G.env.weather === 'clear' ? 'w_sun' : 'w_' + G.env.weather, wt = (tp > 0 ? '+' : tp < 0 ? '−' : '') + Math.abs(tp) + '° ' + (G.player.mode === 'room' && !G.summer ? 'в тепле' : G.summer ? (G.env.sumNight > .5 ? 'снег' : 'ясно') : W === 'w_sun' ? 'ясно' : WEATHER[G.env.weather].name); if (L.wt !== wt) { L.wt = wt; this.E.temp.textContent = wt; } if (L.w !== W) { L.w = W; this.E.wic.src = iconURL(W); }
    this.setBar('warm', s.warm / 100, s.warm < 25); this.setBar('energy', s.energy / 100, s.energy < 18); const drv = G.player.mode === 'drive'; if (L.drv !== drv) { L.drv = drv; this.E.drive.classList.toggle('off', !drv); this.touchMode = null; }
    if (drv) { const v = Math.round(Math.abs(G.truck.speed) * 3.6); if (L.v !== v) { L.v = v; this.E.spd.textContent = v; } this.setBar('fuel', G.truck.fuel / G.truck.tank, G.truck.fuel < 6); this.setBar('cond', G.truck.cond / 100, G.truck.cond < 25); }
    const p = G.player.held, hk = p ? p.id + Math.round(p.cond) + (p.K.hot ? Math.round(p.heat / 5) : '') : ''; if (L.held !== hk) { L.held = hk; const e = wipe(this.E.held); e.classList.toggle('off', !p); if (p) { const o = G.orderOf(p); e.append(ic(p.K.ic, 1), h('div', null, p.name || p.K.n, h('small', null, '→ ' + G.addrName(p.to)), h('small', null, 'цело ' + Math.round(p.cond) + '%' + (p.K.hot ? ' · тепло ' + Math.round(p.heat) + '%' : '')))); } }
    const it = G.quick(), ik = it.map(i => i + s.items[i]).join(); if (L.slots !== ik) { L.slots = ik; const e = wipe(this.E.slots); it.forEach((id, i) => e.append(h('div.s.sh', null, ic(ITEMS[id].ic), h('u', null, i + 1), s.items[id] > 1 ? h('em', null, s.items[id]) : null))); }
    const cr = G.player.firstPerson && !this.dlg && !this.modal; if (L.cr !== cr) { L.cr = cr; this.E.cross.classList.toggle('off', !cr); } this.compass(dt); this.nav.update(dt); if (document.body.classList.contains('touch')) this.touchUI();
  }
  setBar(k, v, low) { v = Math.round(clamp(v, 0, 1) * 62) / 10; const L = this.last, id = 'b' + k; if (L[id] !== v) { L[id] = v; const w = this.E[k].fill.parentNode; this.E[k].fill.style.width = 'calc((100% - .2rem) * ' + (v / 6.2).toFixed(3) + ')'; } if (L[id + 'l'] !== low) { L[id + 'l'] = low; this.E[k].classList.toggle('low', !!low); } }
  compass(dt) {
    const G = this.G, g = this.cx, W = 196, H = 30; g.clearRect(0, 0, W, H); const room = G.player.mode === 'room', marks = room ? G.rmarks : G.marks; if (room && !marks.length) return; const yaw = G.cam.rotation.y, hd = Math.atan2(-Math.sin(yaw), -Math.cos(yaw)), k = 62, X = b => Math.round(W / 2 - wrapAngle(b - hd) * k), px = (x, y, w, h2, c) => { g.fillStyle = c; g.fillRect(x, y, w, h2); }, txt = (s, x, y, c) => { x = Math.round(x - textWidth(s) / 2); for (const [ox, oy, cc] of [[1, 1, '#0e1014'], [0, 1, '#0e1014'], [1, 0, '#0e1014'], [0, 0, c]]) { g.fillStyle = cc; eachTextPixel(s, x + ox, y + oy, (a, b) => { if (a >= 0 && a < W) g.fillRect(a, b, 1, 1); }); } };
    for (let i = 0; i < 24; i++) { const b = i * Math.PI / 12, x = X(b); if (Math.abs(wrapAngle(b - hd)) > 1.72) continue; const f = 1 - Math.abs(x - W / 2) / (W / 2 + 4), big = i % 6 === 0; if (f <= 0) continue; if (big) continue; px(x, 5, 1, i % 3 ? 3 : 5, 'rgba(207,223,242,' + (f * .8).toFixed(2) + ')'); }
    for (const [s, b] of [['С', Math.PI], ['В', Math.PI / 2], ['Ю', 0], ['З', -Math.PI / 2]]) { const x = X(b); if (x > 4 && x < W - 4) txt(s, x, 0, '#e8ddce'); }
    px(W / 2 - 1, 0, 2, 2, '#d9b490'); const c = room ? G.player.pos : G.camPos(); let shown = 0; for (const m of marks) { const dx = m.x - c.x, dz = m.z - c.z, d = Math.hypot(dx, dz); if (d < (m.min || 4)) continue; let x = X(Math.atan2(dx, dz)); const edge = x < 7 ? -1 : x > W - 7 ? 1 : 0; if (edge) x = edge < 0 ? 7 : W - 7; const im = this.icImg(m.ic || 'target'); if (im) g.drawImage(im, x - 6, 11); if (m.main && !shown) { shown = 1; const D = m.len || d; if (!room) txt(D > 950 ? (D / 1000).toFixed(1).replace('.', ',') + ' км' : (D < 30 ? Math.round(D) : Math.round(D / 10) * 10) + ' м', clamp(x, 18, W - 18), 21, m.c || '#f3f4f3'); } }
    if (G.routeDir !== null && G.player.mode === 'drive' && this.set.route !== 0) { const x = clamp(X(G.routeDir), 5, W - 5); for (let i = 0; i < 4; i++) px(x - 3 + i, 11 - i, 7 - i * 2, 1, '#e6d1af'); }
  }
  icImg(id) { const c = this.ics || (this.ics = {}); if (!c[id]) { const i = new Image(); i.src = iconURL(id); c[id] = i; } return c[id].complete ? c[id] : null; }

  /* ---------- диалоги ---------- */
  face(id) { if (id in this.faces) return this.faces[id]; let out = null; if (CATS[id] && id !== 'semyon') out = [0, 1, 2, 3].map(k => catPortrait(id, k).url()); else if (id === 'dog') { const p = paint('dog_face'), n = p.w / 2; out = [0, 1, 2, 3].map(k => { const q = new Px(n, n), ox = (k & 1) * n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) q.set(x, y, p.get(ox + x, (k >> 1) * n + y), 255); return q.url(); }); } else if (VOICE[id]) out = [0, 1, 0, 0].map(k => doorPortrait(k).url()); return this.faces[id] = out; }
  say(id, text, o = {}) {
    return new Promise(res => {
      const G = this.G, nar = !id, F = nar ? null : this.face(id), nm = o.name || (id ? nameOf(id) : ''), tx = h('span'), rest = h('span', { css: 'visibility:hidden' }, text), face = F && !(o.phone && !o.pic) ? h('img.face', { src: F[0], alt: '' }) : id ? h('div.face', { css: 'display:flex;align-items:center;justify-content:center' }, ic(o.phone || id === 'radio' || id === 'tape' || id === 'voice' ? (id === 'tape' ? 'tape' : 'radio') : 'letter', 1)) : null;
      const el = h('div' + (nar ? '.nar' : ''), { id: 'dlg' }, h('div.box.cut2', null, face, h('div.tx', null, nar ? null : h('span.nm', null, nm), tx, rest), h('span.more.off', null, '▼'))); wipe(this.E.dlgw).append(el); let i = 0, acc = 0, done = false, fr = 0; const more = el.querySelector('.more'), sp = this.set.text === undefined ? 1 : this.set.text, cps = [18, 34, 60, 9999][sp] || 34, person = o.person, vid = o.v || id; const full = () => { i = text.length; tx.textContent = text; rest.textContent = ''; done = true; more.classList.remove('off'); if (F && face) face.src = F[0]; };
      const d = this.dlg = { t: 0, adv: () => { if (d.t < .12) return; if (!done) { full(); return; } this.dlg = null; el.remove(); G.sfx.tick(); this.sync(); res(); }, tick: dt => {
        d.t += dt; if (o.auto && done && (d.end = (d.end || 0) + dt) > o.auto) return d.adv(); if (done) return; acc += dt * cps; let n = 0; while (acc >= 1 && i < text.length) { const c = text[i++]; n++; acc -= /[.!?…]/.test(c) ? 7 : /[,:;—]/.test(c) ? 4 : 1; if (vid && !/\s/.test(c) && n === 1) G.voices.letter(vid, c, undefined, o.phone ? G.audio.phoneBus && G.audio.phoneBus() : undefined, o.phone ? .8 : 1, /\?\s*$/.test(text) && i > text.length - 9 ? 1 : 0); if (person) person.talk = .22; } if (n) { tx.textContent = text.slice(0, i); rest.textContent = text.slice(i); if (F && face) { fr += dt; face.src = F[Math.floor(d.t * 11) & 1 ? 1 : 0]; } } if (i >= text.length) full(); } }; if (sp === 3) full(); this.sync();
    });
  }
  choice(list, o = {}) {
    return new Promise(res => { const ch = h('div.ch'), el = h('div', { id: 'dlg' }, ch); const pick = i => { if (i < 0 || i >= list.length || !this.dlg) return; this.dlg = null; el.remove(); this.sel = null; this.sync(); res(i); }; list.forEach((t, i) => ch.append(h('button.cut', { f: () => pick(i) }, h('u', null, i + 1), t))); wipe(this.E.dlgw).append(el); this.dlg = { ch, pick, adv: () => {} }; this.sel = null; this.focus(ch.firstChild, true); this.sync(); });
  }
  /* ---------- титры и карточки ---------- */
  async chapter(small, title, sub, hold = 3.2) { const e = h('div', { id: 'chap', className: 'sh' }, h('small', null, small), h('h2', null, title), sub && h('p', null, sub)); wipe(this.E.chap).append(e); await this.G.rwait(hold); e.classList.add('out'); await this.G.rwait(.7); e.remove(); }
  async cards(lines, o = {}) { for (const l of lines) { const e = this.E.cards; e.textContent = l; void e.offsetWidth; e.classList.add('on'); await this.G.rwait((o.hold || 1.6) + l.length * .055, o.skip !== false); e.classList.remove('on'); await this.G.rwait(.7); } this.E.cards.textContent = ''; }

  /* ---------- касания ---------- */
  touchUI() {
    const G = this.G, mode = G.player.mode; const key = mode + G.player.fixed; if (this.touchMode === key) return; this.touchMode = key; const T = this.E.touch; for (const b of [...T.querySelectorAll('.tb')]) b.remove(); const B = (n, label, css, icon) => { const e = h('div.tb.cut2', { css, on: { pointerdown: ev => { ev.preventDefault(); ev.stopPropagation(); e.classList.add('dn'); try { e.setPointerCapture(ev.pointerId); } catch (x) { /* указатель уже отпущен */ } G.input.last = 'touch'; if (n === 'esc') return this.pauseMenu(); if (n === 'tab') return this.clipboard(); if (n === 'phone') return this.phone(); G.input.button(n, true); }, pointerup: () => { e.classList.remove('dn'); G.input.button(n, false); }, pointercancel: () => { e.classList.remove('dn'); G.input.button(n, false); } } }, icon ? ic(icon, 1) : null, label ? h('span', null, label) : null); T.append(e); };
    const R = 'right:calc(', D = 'px + var(--sr));bottom:calc(', E = 'px + var(--sb));'; const p = (x, y, w, hh) => R + x + D + y + E + 'width:' + w + 'px;height:' + hh + 'px'; B('tab', '', 'left:calc(12px + var(--sl));bottom:calc(150px + var(--sb));width:48px;height:48px', 'map'); B('esc', '≡', 'left:calc(66px + var(--sl));bottom:calc(150px + var(--sb));width:48px;height:48px'); B('phone', '', 'left:calc(120px + var(--sl));bottom:calc(150px + var(--sb));width:48px;height:48px', 'phone');
    if (mode === 'drive') { B('gas', 'Газ', p(12, 18, 78, 108)); B('brake', 'Тормоз', p(98, 18, 78, 76)); B('hand', 'Ручник', p(98, 102, 78, 48)); B('use', 'Выйти', p(12, 134, 78, 48)); B('light', '', p(184, 18, 48, 48), 'moon'); B('radio', '', p(184, 72, 48, 48), 'radio'); B('horn', 'Гудок', p(98, 156, 78, 46)); if (!G.player.fixed) B('cam', '', p(184, 126, 48, 48), 'camera'); if (G.st.up.winch) B('call', 'Лебёдка', p(12, 188, 78, 44)); } else { B('use', 'Действие', p(12, 18, 92, 92)); B('drop', 'Бросить', p(112, 18, 72, 52)); if (mode === 'foot') { B('run', 'Бег', p(112, 76, 72, 52)); B('jump', 'Прыжок', p(12, 116, 92, 46)); if (!G.player.fixed) B('cam', '', p(192, 18, 48, 48), 'camera'); } }
  }
}
