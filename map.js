// Carte de la soirée : les étapes du groupe et, si on le veut, où chacun se trouve.
// Étapes et positions sont des messages « on: geo ». La carte ne se charge qu'à l'ouverture.
import { h, fill, sheet, toast, ask, avatar, icon } from './ui.js';
import { sumEp, fmt1, when, clean } from './logic.js';

const KEEP = 3 * 3600e3;
const okPos = o => Number.isFinite(o?.lat) && Number.isFinite(o?.lng) && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180;
export function readGeo(msgs) {
  const out = [];
  for (const m of msgs) {
    let o;
    try { o = JSON.parse(m.text); } catch { continue; }
    if (okPos(o)) out.push({ id: m.id, by: m.by, msg: m, me: o.k === 'me', name: String(o.n || 'Étape').slice(0, 60), lat: o.lat, lng: o.lng, t: Number.isFinite(o.t) ? Math.min(o.t, m.at) : m.at });
  }
  return out;
}
// Un verre compte pour l'étape où en était le groupe à ce moment-là.
export function stopsOf(lobby, geo, drinks) {
  const start = lobby.start || lobby.at, list = geo.filter(g => !g.me).sort((a, b) => a.t - b.t).map(g => ({ ...g, drinks: [] }));
  if (lobby.place || lobby.lat != null) list.unshift({ id: null, name: lobby.place || 'Point de départ', lat: lobby.lat, lng: lobby.lng, t: Math.min(start, list[0]?.t ?? start), drinks: [] });
  if (list.length) for (const d of drinks) (list.filter(s => s.t <= d.at).at(-1) || list[0]).drinks.push(d);
  return list;
}
const rad = x => x * Math.PI / 180;
const gap = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2));
export function walked(stops) {
  const p = stops.filter(okPos);
  return p.slice(1).reduce((s, x, i) => s + gap(p[i], x), 0);
}
export const km = x => (x < 1 ? Math.round(x * 100) * 10 + '\u00a0m' : fmt1(x) + '\u00a0km');

export const stopRows = (stops, tap, del) => h('ol', { class: 'list' }, stops.map((s, i) => h('li', { class: 'item' },
  h('button', { class: 'stop-go grow', disabled: !tap || !okPos(s), onclick: () => tap(s) }, h('span', { class: 'medal' }, i + 1),
    h('span', { class: 'grow' }, h('b', {}, s.name), h('small', {}, [when(s.t), s.drinks.length ? `${s.drinks.length} verre${s.drinks.length > 1 ? 's' : ''}, ${fmt1(sumEp(s.drinks))}\u00a0EP` : 'aucun verre', okPos(s) ? null : 'sans position'].filter(Boolean).join(' · ')))),
  del && s.id && del(s))));

let lib;
const load = () => lib ||= Promise.all([import('./vendor-leaflet.js'), new Promise((ok, ko) => {
  const l = h('link', { rel: 'stylesheet', href: 'vendor-leaflet.css', onload: ok, onerror: ko });
  document.head.append(l);
})]).then(([m]) => m, e => { lib = null; throw e; });

const locate = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error('gps'));
  navigator.geolocation.getCurrentPosition(p => ok({ lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 }), ko, { timeout: 12000, maximumAge: 60000, enableHighAccuracy: true });
});

// c : lobby(), geo(), drinks(), me(), member(id), name(id), closed(), inside(), send(objet, message à remplacer), remove(message), canDelete(message), mineMsg(message)
export function mapUI(c) {
  let live = null;
  function open() {
    const box = h('div', { class: 'map' }, h('p', { class: 'boot' }, 'Chargement de la carte…')), acts = h('div', { class: 'f' }), list = h('div', { class: 'f' });
    const dialog = sheet('La carte', box, acts, list);
    dialog.classList.add('tall');
    let L, map, layer, fitted = 0, adding = false;
    const stops = () => stopsOf(c.lobby(), c.geo(), c.drinks());
    const people = () => (c.closed() ? [] : [...new Map(c.geo().filter(g => g.me && Date.now() - g.t < KEEP).sort((a, b) => a.t - b.t).map(g => [g.by, g])).values()]);
    const drawMap = () => {
      if (!map) return;
      layer.clearLayers();
      const all = stops(), s = all.filter(okPos), pts = s.map(x => [x.lat, x.lng]);
      if (pts.length > 1) L.polyline(pts, { color: '#fbbf24', weight: 4, opacity: 0.8, dashArray: '2 9' }).addTo(layer);
      for (const x of s) L.marker([x.lat, x.lng], { title: x.name, icon: L.divIcon({ className: 'pin-stop', html: h('span', {}, all.indexOf(x) + 1), iconSize: [34, 34] }) })
        .bindPopup(h('div', {}, h('b', {}, x.name), h('p', {}, `${when(x.t)} · ${x.drinks.length} verre${x.drinks.length > 1 ? 's' : ''}`),
          h('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}`, target: '_blank', rel: 'noopener' }, 'Y aller'))).addTo(layer);
      for (const p of people()) L.marker([p.lat, p.lng], { title: c.name(p.by), zIndexOffset: 500, icon: L.divIcon({ className: 'pin-me', html: avatar(c.member(p.by)), iconSize: [40, 40] }) })
        .bindPopup(h('div', {}, h('b', {}, c.name(p.by)), h('p', {}, `Ici à ${when(p.t)}`), h('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, target: '_blank', rel: 'noopener' }, 'Y aller'))).addTo(layer);
      const every = [...pts, ...people().map(p => [p.lat, p.lng])];
      if (every.length !== fitted && !adding) { fitted = every.length; if (every.length) map.fitBounds(every, { padding: [44, 44], maxZoom: 16 }); }
    };
    const here = async (btn, run) => {
      btn.disabled = true;
      try { run(await locate()); } catch { toast('Position refusée ou introuvable. Regarde les autorisations du navigateur.'); }
      btn.disabled = false;
    };
    const mineNow = () => people().find(p => p.by === c.me());
    const drawActs = () => {
      if (adding) return;
      if (c.closed() || !c.inside()) return fill(acts);
      const own = mineNow();
      fill(acts, h('div', { class: 'grid' }, h('button', { class: 'btn', onclick: form }, 'Ajouter une étape'),
        h('button', { class: 'btn ghost', onclick: e => here(e.currentTarget, p => { const old = c.geo().find(g => g.me && g.by === c.me() && c.mineMsg(g.msg)); c.send({ k: 'me', ...p }, old?.msg); fitted = 0; toast('Ta position est partagée avec la soirée.'); }) }, own ? 'Me mettre à jour' : 'Je suis là')),
        own ? h('p', { class: 'muted' }, `Tu es sur la carte depuis ${when(own.t)}. `, h('button', { class: 'link', onclick: () => c.geo().filter(g => g.me && g.by === c.me()).forEach(g => c.remove(g.msg)) }, 'Me retirer'))
          : h('p', { class: 'muted' }, '« Je suis là » partage ta position du moment, une seule fois, avec la soirée. Elle s’efface de la carte après 3 h.'));
    };
    const form = () => {
      adding = true;
      let mode = 'gps', ago = 0;
      const name = h('input', { id: 'stop', maxlength: 60, autocomplete: 'off', placeholder: 'ex : Le Comptoir' }), how = h('div', { class: 'seg' }), since = h('div', { class: 'seg since' }), tip = h('p', { class: 'muted' });
      const draw = () => {
        fill(how, [['gps', 'Ma position'], ['map', 'Centre de la carte']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(mode === v), onclick: () => { mode = v; draw(); } }, t)));
        fill(since, [[0, 'Maintenant'], [30, '30 min'], [60, '1 h'], [120, '2 h']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(ago === v), onclick: () => { ago = v; draw(); } }, t)));
        fill(tip, mode === 'map' ? 'Déplace la carte pour mettre le repère au bon endroit.' : 'Ton téléphone te demandera l’autorisation.');
        box.classList.toggle('aiming', mode === 'map');
      };
      const end = () => { adding = false; box.classList.remove('aiming'); fitted = 0; drawActs(); drawMap(); };
      const go = h('button', { class: 'btn' }, 'Ajouter');
      fill(acts, h('form', { class: 'f', onsubmit: e => {
        e.preventDefault();
        const n = clean(name.value, 60);
        if (!n) return name.focus();
        const add = p => { c.send({ k: 'stop', n, ...p, t: Date.now() - ago * 60e3 }); end(); toast(`Étape ajoutée : ${n}.`); };
        if (mode === 'gps') return here(go, add);
        if (!map) return toast('La carte n’est pas chargée.');
        const p = map.getCenter().wrap();
        add({ lat: Math.round(p.lat * 1e5) / 1e5, lng: Math.round(p.lng * 1e5) / 1e5 });
      } }, h('label', { for: 'stop' }, 'Où êtes-vous ?'), name, h('span', { class: 'lab' }, 'Position'), how, tip, h('span', { class: 'lab' }, 'Depuis'), since, go,
        h('button', { type: 'button', class: 'btn ghost', onclick: end }, 'Annuler')));
      draw();
    };
    const drawList = () => {
      const s = stops(), d = walked(s);
      fill(list, s.length ? [h('div', { class: 'sec-row' }, h('h3', { class: 'sec' }, 'Les étapes'), d > 0.05 && h('span', { class: 'muted' }, km(d) + ' à vol d’oiseau')),
        stopRows(s, x => { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); map?.setView([x.lat, x.lng], 17); },
          x => c.canDelete(x.msg) && h('button', { class: 'ic small', 'aria-label': 'Supprimer l’étape ' + x.name, onclick: () => ask('Supprimer l’étape ?', `« ${x.name} » disparaîtra de la carte. Les verres restent.`, 'Supprimer', () => c.remove(x.msg)) }, icon('trash')))]
        : h('p', { class: 'empty' }, 'Aucune étape pour l’instant. Ajoute le bar où vous êtes : les verres suivants seront comptés à cet endroit.'));
    };
    const draw = () => { drawMap(); drawActs(); drawList(); };
    live = { draw };
    dialog.addEventListener('close', () => { live = null; map?.remove(); map = null; });
    draw();
    load().then(m => {
      if (!box.isConnected) return;
      L = m;
      fill(box);
      map = L.map(box, { zoomControl: false, attributionControl: true }).setView([46.6, 2.4], 5);
      map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      layer = L.layerGroup().addTo(map);
      drawMap();
      // Le panneau s'ouvre en glissant : la carte reprend ses mesures ensuite.
      setTimeout(() => { if (map) { map.invalidateSize(); fitted = 0; drawMap(); } }, 350);
    }).catch(() => fill(box, h('p', { class: 'boot' }, 'La carte ne se charge pas. Vérifie ta connexion.')));
  }
  return { open, redraw: () => live?.draw() };
}
