// Petits outils d'affichage partagés par app.js, chart.js et games.js.
import { T } from './i18n.js';

// Tout texte passe par des nœuds texte : un pseudo ne peut jamais devenir du HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...flat(kids));
  return el;
}
const flat = kids => kids.flat(3).filter(x => x != null && x !== false);
export const $ = id => document.getElementById(id);
export const fill = (el, ...kids) => el.replaceChildren(...flat(kids));

export const svg = (tag, props = {}, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (v != null) el.setAttribute(k, v);
  el.append(...flat(kids));
  return el;
};

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7h14v-7',
  info: 'M12 11v6M12 7.2v.1M12 21a9 9 0 100-18 9 9 0 000 18z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7',
  chev: 'M9 5l7 7-7 7',
  pen: 'M5 19l1-4L16.5 4.5l3 3L9 18zM14 7l3 3',
  photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z',
  send: 'M5 12h13M12.5 6l6 6-6 6',
  pin: 'M12 21s6.5-6 6.5-11a6.5 6.5 0 00-13 0c0 5 6.5 11 6.5 11zM12 12.2a2.3 2.3 0 100-4.6 2.3 2.3 0 000 4.6z',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.5 4.5',
  chat: 'M4.5 5.5h15v10.5H11l-4 3.5V16H4.5z',
};
export const icon = name => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));

export const avatar = (m, cls = '') => h('span', { class: 'avatar ' + cls, 'aria-hidden': 'true' },
  m?.pic ? h('img', { src: m.pic, alt: '', onerror: e => e.target.replaceWith(initial(m)) }) : initial(m));
const initial = m => [...(m?.name || '?')][0].toUpperCase();

let toastTimer;
export function toast(text, action) {
  const el = $('toast');
  fill(el, h('span', {}, text), action && h('button', {
    onclick: () => { el.classList.remove('on'); action.run(); },
  }, action.label));
  // Dans le panneau ouvert, s'il y en a un : dehors, « Annuler » ne serait pas cliquable.
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  if (el.parentNode !== top) top.append(el);
  try { el.hidePopover(); el.showPopover(); } catch {}
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), action ? 5000 : 3500);
}

export function sheet(title, ...kids) {
  const d = h('dialog', { class: 'sheet', 'aria-label': title });
  d.append(h('div', { class: 'sheet-in' },
    h('div', { class: 'sheet-top' }, h('h2', {}, title),
      h('button', { class: 'ic', type: 'button', 'aria-label': T('Fermer'), onclick: () => d.close() }, icon('close'))),
    ...flat(kids)));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => {
    // Le bandeau a pu être placé dans ce panneau : il doit lui survivre.
    if (bannerEl && d.contains(bannerEl)) document.body.append(bannerEl);
    const t = $('toast');
    if (d.contains(t)) { document.body.append(t); try { t.showPopover(); } catch {} }
    d.remove();
  });
  swipe(d);
  document.body.append(d);
  d.showModal();
  return d;
}

// Tirer le haut du panneau vers le bas le ferme, comme dans une appli du téléphone.
function swipe(d) {
  const top = d.querySelector('.sheet-top');
  let y0 = null, t0 = 0, y = 0;
  top.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.target.closest('button')) return; y0 = e.clientY; t0 = e.timeStamp; y = 0; top.setPointerCapture(e.pointerId); d.style.transition = 'none'; });
  top.addEventListener('pointermove', e => { if (y0 == null) return; y = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${y}px)`; });
  const end = e => {
    if (y0 == null) return;
    const fast = y / Math.max(1, e.timeStamp - t0) > 0.6;
    y0 = null;
    if (e.type === 'pointerup' && (y > 110 || (fast && y > 30))) return d.close();
    d.style.transition = 'transform .18s ease-out';
    d.style.transform = '';
  };
  top.addEventListener('pointerup', end);
  top.addEventListener('pointercancel', end);
}

// safe : action réversible, bouton normal au lieu du rouge.
export function ask(title, text, yes, run, safe) {
  const d = sheet(title, h('p', { class: 'muted' }, text),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: () => d.close() }, T('Annuler')),
      h('button', { class: 'btn' + (safe ? '' : ' danger'), onclick: () => { d.close(); run(); } }, yes)));
}

// Réduit une photo en JPEG. Redessiner l'image retire aussi ses données GPS.
export async function shrink(file, side, maxBytes, square = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let w = img.naturalWidth, hh = img.naturalHeight;
    const cut = square ? Math.min(w, hh) : 0;
    const sx = square ? (w - cut) / 2 : 0, sy = square ? (hh - cut) / 2 : 0;
    if (square) w = hh = cut;
    for (let s = Math.min(1, side / Math.max(w, hh)), q = 0.8; ; q -= 0.12) {
      if (q < 0.4) { s *= 0.75; q = 0.7; }
      const c = h('canvas', { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(hh * s)) });
      c.getContext('2d').drawImage(img, sx, sy, w, hh, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', q);
      if (out.length * 0.75 <= maxBytes) return out;
    }
  } finally { URL.revokeObjectURL(url); }
}

export function pickPhoto(run) {
  const i = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (i.files[0]) run(i.files[0]); i.remove(); } });
  // Dans le panneau ouvert : le reste de la page est inerte pendant ce temps.
  (document.querySelector('dialog[open]') || document.body).append(i);
  i.click();
}

// Bandeau en haut de l'écran pour un nouveau message. Le toucher ouvre la conversation.
let bannerTimer, bannerEl;
export function banner(pic, title, text, run) {
  const el = bannerEl ||= $('banner');
  // Un panneau ouvert rend le reste de la page inerte : on se met dedans pour rester cliquable.
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(el);
  const hide = () => { el.classList.remove('on'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { try { el.hidePopover(); } catch {} }, 250); };
  fill(el, h('button', { class: 'banner-in', onclick: () => { hide(); run(); } }, pic,
    h('span', { class: 'grow' }, h('b', {}, title), h('small', {}, text))),
    h('button', { class: 'ic', 'aria-label': T('Fermer la notification'), onclick: hide }, icon('close')));
  try { el.hidePopover(); el.showPopover(); } catch {}
  requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hide, 6000);
}
