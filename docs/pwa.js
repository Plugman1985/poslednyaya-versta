// Только для сайта игры: установка на телефон, работа без интернета и кнопка «Назад» в установленном приложении.
(() => {
  // «?app» стоит в адресе запуска из манифеста; по display-mode: fullscreen судить нельзя, он включается и обычным полным экраном
  const standalone = new URLSearchParams(location.search).has('app') || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  let offer = null;
  const changed = () => dispatchEvent(new Event('verstainstall'));
  window.VERSTA_PWA = true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; changed(); });
  addEventListener('appinstalled', () => { offer = null; changed(); });
  window.VERSTA_INSTALL = standalone ? null : {
    can: () => !!offer || ios,
    // вернёт текст, если поставить можно только вручную
    run: async () => { if (!offer) return 'Нажмите «Поделиться» внизу Safari, затем «На экран „Домой“».'; const o = offer; offer = null; await o.prompt(); changed(); return null; }
  };
  if (standalone) {
    let armed = false; const arm = () => history.pushState({ versta: 1 }, '');
    addEventListener('pointerdown', () => { if (!armed) { armed = true; arm(); } }, true);
    addEventListener('popstate', () => { if (window.verstaBack && window.verstaBack()) arm(); else { armed = false; history.back(); } });
  }
})();
