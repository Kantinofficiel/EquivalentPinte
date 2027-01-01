// Charge l'anglais avant l'appli si c'est la langue choisie. Hors réseau et sans copie, l'appli démarre en français.
let want = null;
try { want = localStorage.getItem('ep2_lang'); } catch {}
(async () => {
  if (want === 'en') {
    try {
      globalThis.EP_EN = (await import('./en.js')).default;
      document.documentElement.lang = 'en';
      document.querySelector('.boot').textContent = '🍻 Loading…';
    } catch (e) { console.warn(e); }
  }
  await import('./app.js');
})();
