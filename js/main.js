// Запуск: загрузка с полосой, главный цикл, спящая вкладка и потеря видеокарты.
import { UI } from './ui/ui.js';
import { Input } from './ui/input.js';
import { setDefaults } from './ui/panels.js';
import { Store } from './store.js';
import { Game } from './game/game.js';

const $ = id => document.getElementById(id);

async function start(hot) {
  const boot = $('boot'), bar = $('bootBar'), msg = $('bootMsg'), canvas = $('view'), fail = t => { boot.classList.remove('gone'); bar.style.width = '0'; msg.textContent = t; };
  try { const t = document.createElement('canvas').getContext('webgl2'); if (!t) return fail('Нужен браузер с WebGL 2. Обновите его или включите аппаратное ускорение.'); const x = t.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { return fail('Браузер не дал доступ к трёхмерной графике.'); }
  const store = new Store(), hstore = new Store('versta.horror.v1', 'horror'), fstore = new Store('versta.free.v1', 'free'), set = store.settings(setDefaults()); let G = null;
  try {
    const input = new Input(canvas, set), ui = new UI($('ui'), set); G = new Game(canvas, ui, input, set, store); G.hstore = hstore; G.fstore = fstore; hstore.connect(); if (location.hash === '#dev') window.G = G;
    await G.load((k, t) => { bar.style.width = Math.round(Math.min(1, k) * 100) + '%'; if (t && msg.textContent !== t) msg.textContent = t; });
  } catch (e) { console.error(e); return fail('Не получилось собрать игру: ' + (e && e.message ? e.message : e)); }
  // звук браузер разрешает только после нажатия
  const wake = () => G.audio.start(); addEventListener('click', wake); addEventListener('keydown', wake); addEventListener('touchend', wake, { passive: true });
  addEventListener('resize', () => G.resize()); addEventListener('orientationchange', () => setTimeout(() => G.resize(), 200));
  const away = (hid = document.hidden) => { G.audio.pause(hid); if (hid) { if (!G.title && !G.credits) { G.autosave(); if (!G.busy && !G.dialog && !G.ui.modal) G.ui.pauseMenu(); } } else G.last = 0; }; document.addEventListener('visibilitychange', () => away());
  // в приложении на телефоне: свернули или нажали «Назад»
  if (globalThis.VERSTA_APP || globalThis.VERSTA_PWA) { globalThis.verstaAway = away; globalThis.verstaBack = () => { if (G.title && !G.ui.modal) return false; if (!G.ui.key('esc') && !G.title) G.input.p.esc = true; return true; }; } addEventListener('pagehide', () => { if (!G.title && !G.busy) G.autosave(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.lost = true; if (!G.title && !G.busy) G.autosave(); fail('Видеокарта отвлеклась. Перезагрузите страницу: поездка сохранена.'); if (globalThis.VERSTA_APP) setTimeout(() => location.reload(), 2500); });
  store.onCloud = () => { if (G.title && !G.going) { G.showTitle(); if (!hot || !hot.playing) G.toast('Нашлось сохранение из облака', 'pass'); } }; fstore.onCloud = store.onCloud; fstore.connect().then(() => { if (G.title && !G.going && fstore.state === 'cloud') G.showTitle(); }); store.connect().then(() => { if (G.title && !G.going && store.state === 'cloud') G.showTitle(); });
  addEventListener('verstainstall', () => { if (G.title && !G.going && !G.ui.modal) G.showTitle(); });
  const c = globalThis.claude; if (c && c.hot && typeof c.hot.snapshot === 'function') c.hot.snapshot(() => ({ playing: !G.title && !G.credits, save: G.title || G.busy ? null : G.snapshot() }));
  if (hot && hot.playing && hot.save) { (hot.save.mode === 'horror' ? hstore : hot.save.mode === 'free' ? fstore : store).save(hot.save); G.showTitle(); G.begin(hot.save, false); } else { G.showTitle(); G.fade(0, 1.8); }
  boot.classList.add('gone'); setTimeout(() => { boot.style.display = 'none'; }, 900);
  let errs = 0; const loop = ms => { requestAnimationFrame(loop); if (document.hidden || G.lost) return; try { G.frame(ms); } catch (e) { if (errs++ < 5) console.error(e); if (errs === 60) fail('Что-то сломалось: ' + e.message + '. Перезагрузите страницу.'); } }; requestAnimationFrame(loop);
}

const hot = globalThis.claude && globalThis.claude.hot; if (hot && typeof hot.ready === 'function') hot.ready(start); else start((hot && hot.data) || {});
