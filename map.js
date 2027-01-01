// Carte de la soirée : les étapes du groupe et, si on le veut, où chacun se trouve.
// Étapes et positions sont des messages « on: geo ». La carte ne se charge qu'à l'ouverture.
import { h, fill, toast, ask, avatar, icon } from './ui.js';
import { sumEp, fmt1, when, clean, mark } from './logic.js';
import { T, dn } from './i18n.js';

const KEEP = 3 * 3600e3;
const okPos = o => Number.isFinite(o?.lat) && Number.isFinite(o?.lng) && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180;
export function readGeo(msgs) {
  const out = [];
  for (const m of msgs) {
    let o;
    try { o = JSON.parse(m.text); } catch { continue; }
    if (okPos(o)) out.push({ id: m.id, by: m.by, msg: m, me: o.k === 'me', meet: o.k === 'meet', edited: !!o.e, live: Number.isFinite(o.l) ? o.l : 0, due: Number.isFinite(o.w) ? o.w : 0, name: String(o.n || T('Étape')).slice(0, 60), lat: o.lat, lng: o.lng, t: Number.isFinite(o.t) ? Math.min(o.t, m.at) : m.at });
  }
  return out;
}
// Un verre compte pour l'étape où en était le groupe à ce moment-là.
export function stopsOf(lobby, geo, drinks) {
  const start = lobby.start || lobby.at, list = geo.filter(g => !g.me && !g.meet).sort((a, b) => a.t - b.t).map(g => ({ ...g, drinks: [] }));
  if (lobby.place || lobby.lat != null) list.unshift({ id: null, name: lobby.place || T('Point de départ'), lat: lobby.lat, lng: lobby.lng, t: Math.min(start, list[0]?.t ?? start), drinks: [] });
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
    h('span', { class: 'grow' }, h('b', {}, s.name), h('small', {}, [when(s.t), s.drinks.length ? T`${s.drinks.length} verre${s.drinks.length > 1 ? 's' : ''}, ${fmt1(sumEp(s.drinks))}\u00a0EP` : T('aucun verre'), okPos(s) ? null : T('sans position')].filter(Boolean).join(' · ')))),
  del && s.id && del(s))));

let lib;
const load = () => lib ||= Promise.all([import('./vendor-leaflet.js'), new Promise((ok, ko) => {
  const l = h('link', { rel: 'stylesheet', href: 'vendor-leaflet.css', onload: ok, onerror: ko });
  document.head.append(l);
})]).then(([m]) => m, e => { lib = null; throw e; });

const locate = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error('gps'));
  navigator.geolocation.getCurrentPosition(p => ok({ lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 }), ko, { timeout: 12000, maximumAge: 15000, enableHighAccuracy: true });
});

// Le dernier rendez-vous encore d'actualité.
export const meetOf = geo => geo.filter(g => g.meet).sort((a, b) => a.msg.at - b.msg.at).filter(g => Date.now() < (g.due ? g.due + 2 * 3600e3 : g.msg.at + 12 * 3600e3)).at(-1);
const round = x => Math.round(x * 1e5) / 1e5;
const since = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60e3)); return m < 1 ? T('à l’instant') : m < 60 ? T`il y a ${m}\u00a0min` : T`il y a ${Math.floor(m / 60)}\u00a0h${m % 60 ? '\u00a0' + String(m % 60).padStart(2, '0') : ''}`; };
const route = p => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${p.lat},${p.lng}`;
const link = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener' }, ...kids);
const LIGHT = 'ep2_map_light';
const LIVE = 3600e3, EVERY = 120e3, MOVED = 0.05;

// c : lobby(), geo(), drinks(), me(), member(id), members(), name(id), closed(), inside(), local(ms), send(objet, message à remplacer),
//     remove(message), canDelete(message), mineMsg(message), askWhere()
export function mapUI(c) {
  let el, box, top, acts, list, L, map, layer, selfLayer, fitted, key, form = null, self = null, watch = null, pins = new Map(), want = null;
  const stops = () => stopsOf(c.lobby(), c.geo(), c.drinks());
  const people = () => (c.closed() ? [] : [...new Map(c.geo().filter(g => g.me && Date.now() - g.t < KEEP).sort((a, b) => a.t - b.t).map(g => [g.by, g])).values()]);
  const canAct = () => !c.closed() && c.inside();
  const myShare = () => people().find(p => p.by === c.me());
  const far = p => { const from = self || myShare(); return from && okPos(p) ? km(gap(from, p)) : null; };
  const visible = () => el?.isConnected && !el.hidden;
  let light = false;
  try { light = localStorage.getItem(LIGHT) === '1'; } catch {}

  // Un nouvel onglet à chaque soirée ouverte.
  function mount(node) {
    leave();
    el = node;
    box = h('div', { class: 'map' }, h('p', { class: 'boot' }, T('Chargement de la carte…')));
    top = h('div', { class: 'f' });
    acts = h('div', { class: 'f' });
    list = h('div', { class: 'f' });
    fill(el, top, h('div', { class: 'mapwrap' }, box, h('div', { class: 'mapctl' },
      ctl('＋', T('Zoomer'), () => map?.zoomIn()), ctl('−', T('Dézoomer'), () => map?.zoomOut()), ctl('◎', T('Me localiser sans partager'), e => findMe(e.currentTarget)), ctl('⤢', T('Tout voir'), fit)),
      h('div', { class: 'mapctl left' }, ctl('◐', T('Carte claire ou sombre'), () => { light = !light; box.classList.toggle('light', light); try { localStorage.setItem(LIGHT, light ? '1' : '0'); } catch {} }))), acts, list);
    box.classList.toggle('light', light);
  }
  const ctl = (t, label, run) => h('button', { type: 'button', 'aria-label': label, onclick: run }, t);
  function leave() {
    stopLive();
    map?.remove();
    map = L = layer = selfLayer = key = form = self = want = null;
    fitted = false;
    pins = new Map();
  }

  async function show() {
    redraw();
    if (map) { map.invalidateSize(); if (!fitted) fit(); return go(); }
    const here = el;
    try {
      const lib = await load();
      if (el !== here || map || !visible()) return;
      L = lib;
      fill(box);
      map = L.map(box, { zoomControl: false, tapHold: true }).setView([46.6, 2.4], 5);
      map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      layer = L.layerGroup().addTo(map);
      selfLayer = L.layerGroup().addTo(map);
      // Appui long : ajouter à cet endroit.
      map.on('contextmenu', e => { if (canAct() && !form) edit({ lat: e.latlng.lat, lng: e.latlng.lng }); });
      map.on('dragstart', () => { if (form) form.moved = true; });
      key = null;
      redraw();
      drawSelf();
      if (form) aim();
      else fit();
      go();
    } catch { if (el === here) fill(box, h('p', { class: 'boot' }, T('La carte ne se charge pas. Vérifie ta connexion, puis reviens sur cet onglet.'))); }
  }
  const spots = () => [...stops().filter(okPos), ...people(), ...(!c.closed() && meetOf(c.geo()) ? [meetOf(c.geo())] : [])];
  function fit() {
    if (!map || form) return;
    const pts = spots();
    if (self) pts.push(self);
    if (!pts.length) return;
    fitted = true;
    map.fitBounds(pts.map(p => [p.lat, p.lng]), { padding: [54, 54], maxZoom: 16 });
  }
  // Aller à un point précis, demandé depuis la liste, une notification ou le bilan.
  function focus(p) { want = p; if (visible()) go(); }
  function go() {
    if (!want || !map) return;
    const p = want;
    want = null;
    if (!okPos(p)) return;
    scrollTo({ top: 0, behavior: 'smooth' });
    fitted = true;
    map.setView([p.lat, p.lng], Math.max(16, map.getZoom()));
    pins.get(p.id || 'start')?.openPopup();
  }

  const locate1 = async btn => {
    if (btn) btn.disabled = true;
    try { self = await locate(); drawSelf(); return self; }
    catch { toast(T('Position refusée ou introuvable. Regarde les autorisations du navigateur.')); return null; }
    finally { if (btn) btn.disabled = false; }
  };
  const drawSelf = () => { if (!map) return; selfLayer.clearLayers(); if (self) L.marker([self.lat, self.lng], { title: T('Toi'), interactive: false, icon: L.divIcon({ className: 'pin-self', html: h('i'), iconSize: [20, 20] }) }).addTo(selfLayer); };
  async function findMe(btn) {
    const p = await locate1(btn);
    if (!p) return;
    fitted = true;
    map?.setView([p.lat, p.lng], 16);
    if (form) form.moved = true;
    redraw(true);
  }

  // ---------- partager sa position ----------
  const push = (p, until) => {
    const old = c.geo().filter(g => g.me && g.by === c.me() && c.mineMsg(g.msg)).at(-1);
    return c.send({ k: 'me', ...p, ...(until ? { l: until } : {}) }, old?.msg);
  };
  async function shareOnce(btn) {
    const p = await locate1(btn);
    if (!p) return;
    await push(p, watch?.until);
    fitted = true;
    map?.setView([p.lat, p.lng], 16);
    toast(T('Ta position est partagée avec la soirée.'));
  }
  async function startLive(btn) {
    const p = await locate1(btn);
    if (!p) return;
    const until = Date.now() + LIVE;
    await push(p, until);
    watch = { until, last: p, at: Date.now(), timer: setTimeout(() => { stopLive(); redraw(true); }, LIVE), id: navigator.geolocation.watchPosition(x => {
      const q = { lat: round(x.coords.latitude), lng: round(x.coords.longitude) };
      self = q;
      drawSelf();
      if (!watch || c.closed()) return stopLive();
      // Peu d'envois : la base gratuite a une limite par jour.
      if (Date.now() - watch.at < EVERY || gap(watch.last, q) < MOVED) return;
      watch.at = Date.now();
      watch.last = q;
      push(q, until);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 30000 }) };
    toast(T('En direct pendant 1 h, tant que l’appli reste ouverte.'));
    redraw(true);
  }
  function stopLive() {
    if (!watch) return;
    navigator.geolocation.clearWatch(watch.id);
    clearTimeout(watch.timer);
    watch = null;
  }
  const unshare = () => { stopLive(); c.geo().filter(g => g.me && g.by === c.me()).forEach(g => c.remove(g.msg)); };

  // ---------- étape ou rendez-vous : on place le repère en déplaçant la carte ----------
  function edit(at, old) {
    form = { kind: old?.meet ? 'meet' : 'stop', old, at, moved: !!at, ago: 0 };
    drawActs();
    scrollTo({ top: 0, behavior: 'smooth' });
    aim();
    if (!at) locate().then(p => { self = p; drawSelf(); if (!form || form.old) return; form.gps = p; if (!form.moved) { form.at = p; aim(); } }, () => { if (form) toast(T('Position introuvable : place le repère à la main.')); });
  }
  function aim() {
    box.classList.add('aiming');
    if (!map) return;
    map.invalidateSize();
    if (form.at) map.setView([form.at.lat, form.at.lng], Math.max(16, map.getZoom()), { animate: false });
  }
  function endForm() { form = null; box.classList.remove('aiming'); map?.invalidateSize(); redraw(true); }
  function drawForm() {
    const f = form, name = h('input', { id: 'stop', maxlength: 60, autocomplete: 'off', placeholder: T('ex : Le Comptoir'), value: f.old?.name || '' });
    const kinds = h('div', { class: 'seg' }), more = h('div', { class: 'f' });
    const time = h('input', { id: 'meet-at', type: 'time', value: f.old?.due ? c.local(f.old.due).slice(11) : '' }), stamp = h('input', { id: 'stop-at', type: 'datetime-local', max: c.local(Date.now()), value: f.old ? c.local(f.old.t) : '' });
    const draw = () => {
      if (!f.old) fill(kinds, [['stop', T('🍻 Étape')], ['meet', T('🚩 Rendez-vous')]].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(f.kind === v), onclick: () => { f.kind = v; draw(); } }, t)));
      fill(more, f.kind === 'meet' ? [h('label', { for: 'meet-at' }, T('À quelle heure ? (facultatif)')), time]
        : f.old ? [h('label', { for: 'stop-at' }, T('Arrivée')), stamp]
          : [h('span', { class: 'lab' }, T('Vous y êtes depuis')), h('div', { class: 'seg since' }, [[0, T('Maintenant')], [30, '30 min'], [60, '1 h'], [120, '2 h']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(f.ago === v), onclick: () => { f.ago = v; draw(); } }, t)))]);
      name.placeholder = f.kind === 'meet' ? T('ex : devant la gare') : T('ex : Le Comptoir');
    };
    fill(acts, h('form', { class: 'card', onsubmit: async e => {
      e.preventDefault();
      const n = clean(name.value, 60);
      if (!n) return name.focus();
      const p = map ? map.getCenter().wrap() : f.at;
      if (!p) return toast(T('Il manque la position. Attends que la carte se charge.'));
      if (map && map.getZoom() < 9) return toast(T('Zoome d’abord sur l’endroit exact.'));
      const o = { k: f.kind, n, lat: round(p.lat), lng: round(p.lng) };
      if (f.kind === 'meet') {
        o.t = Date.now();
        if (time.value) { const d = new Date(), [hh, mm] = time.value.split(':').map(Number); d.setHours(hh, mm, 0, 0); if (d < Date.now() - 3600e3) d.setDate(d.getDate() + 1); o.w = d.getTime(); }
      } else {
        const at = new Date(stamp.value).getTime();
        o.t = f.old ? (stamp.value === c.local(f.old.t) || !Number.isFinite(at) ? f.old.t : Math.min(at, Date.now())) : Date.now() - f.ago * 60e3;
      }
      if (f.old) o.e = 1;
      // Un seul rendez-vous à la fois pour qui le donne.
      const prev = f.old || (f.kind === 'meet' && c.geo().filter(g => g.meet && c.mineMsg(g.msg)).at(-1)) || null;
      endForm();
      fitted = true;
      if (await c.send(o, prev?.msg)) toast(f.old ? T`Modifié : ${n}.` : f.kind === 'meet' ? T('Rendez-vous donné, le groupe est prévenu.') : T`Étape ajoutée : ${n}.`);
    } }, h('p', { class: 'muted' }, T('Déplace la carte pour mettre le repère au bon endroit.')), !f.old && kinds,
      h('div', { class: 'f' }, h('label', { for: 'stop' }, T('Nom du lieu')), name), more,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn ghost', onclick: endForm }, T('Annuler')), h('button', { class: 'btn' }, f.old ? T('Enregistrer') : T('Ajouter')))));
    draw();
  }

  // ---------- dessin ----------
  const delBtn = x => h('button', { class: 'ic small', 'aria-label': T('Supprimer l’étape ') + x.name, onclick: () => ask(T('Supprimer l’étape ?'), T`« ${x.name} » disparaîtra de la carte. Les verres restent.`, T('Supprimer'), () => c.remove(x.msg)) }, icon('trash'));
  const canEdit = x => x.id && canAct() && c.mineMsg(x.msg);
  function drawPins() {
    layer.clearLayers();
    pins = new Map();
    const all = stops(), s = all.filter(okPos), meet = !c.closed() && meetOf(c.geo());
    const pin = (id, p, opt, ...body) => pins.set(id, L.marker([p.lat, p.lng], opt).bindPopup(h('div', {}, ...body, h('p', { class: 'pop-act' }, link(route(p), T('Y aller')),
      canEdit(p) && !p.me && h('button', { class: 'link', onclick: () => { map.closePopup(); edit(p, p); } }, T('Modifier'))))).addTo(layer));
    if (s.length > 1) L.polyline(s.map(x => [x.lat, x.lng]), { color: '#fbbf24', weight: 4, opacity: 0.85, dashArray: '2 9' }).addTo(layer);
    for (const x of s) {
      const n = new Map();
      x.drinks.forEach(d => { const t = d.name.replace(/ \([^)]*\)$/, ''); n.set(t, (n.get(t) || 0) + 1); });
      pin(x.id || 'start', x, { title: x.name, icon: L.divIcon({ className: 'pin-stop' + (x === s.at(-1) ? ' now' : ''), html: h('span', {}, all.indexOf(x) + 1), iconSize: [34, 34] }) },
        h('b', {}, x.name), h('p', {}, `${when(x.t)} · ${x.drinks.length ? T`${x.drinks.length} verre${x.drinks.length > 1 ? 's' : ''}, ${fmt1(sumEp(x.drinks))}\u00a0EP` : T('aucun verre')}`),
        n.size > 0 && h('p', {}, [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, k]) => `${k} × ${dn(t)}`).join(', ')));
    }
    if (meet) pin(meet.id, meet, { title: T('Rendez-vous'), zIndexOffset: 700, icon: L.divIcon({ className: 'pin-meet', html: h('span', {}, '🚩'), iconSize: [40, 40], iconAnchor: [12, 36] }) }, h('b', {}, meet.name), h('p', {}, T`Rendez-vous${meet.due ? T(' à ') + when(meet.due) : ''}, donné par ${c.name(meet.by)}`));
    for (const p of people()) pin(p.id, p, { title: c.name(p.by), zIndexOffset: 500, icon: L.divIcon({ className: 'pin-me' + (p.live > Date.now() ? ' live' : ''), html: h('div', {}, avatar(c.member(p.by)), h('em', {}, p.by === c.me() ? T('Toi') : c.name(p.by))), iconSize: [40, 40] }) },
      h('b', {}, c.name(p.by)), h('p', {}, (p.live > Date.now() ? T('En direct, vu ') : T('Vu ')) + since(p.t)));
  }
  function drawTop() {
    const m = !c.closed() && meetOf(c.geo());
    fill(top, m && !form && h('div', { class: 'card meet' }, h('button', { class: 'stop-go grow', onclick: () => focus(m) }, h('span', { class: 'emo', 'aria-hidden': 'true' }, '🚩'),
      h('span', { class: 'grow' }, h('b', {}, m.name), h('small', {}, [T`Rendez-vous${m.due ? T(' à ') + when(m.due) : ''}`, far(m) && T('à ') + far(m)].filter(Boolean).join(' · ')))),
      link(route(m), T('Y aller')), c.canDelete(m.msg) && h('button', { class: 'ic small', 'aria-label': T('Annuler le rendez-vous'), onclick: () => ask(T('Annuler le rendez-vous ?'), T`« ${m.name} » disparaîtra de la carte pour tout le monde.`, T('Annuler le rendez-vous'), () => c.remove(m.msg)) }, icon('trash'))));
  }
  function drawActs() {
    if (form) return drawForm();
    if (!canAct()) return fill(acts);
    const own = myShare(), others = people().filter(p => p.by !== c.me()).sort((a, b) => b.t - a.t);
    fill(acts, h('div', { class: 'grid' }, h('button', { class: 'btn', onclick: () => edit() }, T('Ajouter un lieu')), h('button', { class: 'btn ghost', onclick: e => shareOnce(e.currentTarget) }, own ? T('Actualiser') : T('Je suis là'))),
      own ? h('p', { class: 'muted share' }, watch ? T`Ta position est en direct jusqu’à ${when(watch.until)}. ` : T`Ta position est partagée, ${since(own.t)}. `,
        watch ? h('button', { class: 'link', onclick: () => { stopLive(); redraw(true); } }, T('Arrêter le direct')) : h('button', { class: 'link', onclick: e => startLive(e.currentTarget) }, T('En direct 1 h')), h('button', { class: 'link', onclick: unshare }, T('Me retirer')))
        : h('p', { class: 'muted' }, T('« Je suis là » montre ta position à la soirée, une seule fois. Elle s’efface après 3 h.')),
      others.length > 0 ? h('div', { class: 'people where' }, others.map(p => h('button', { class: 'chip', onclick: () => focus(p) }, avatar(c.member(p.by)), h('span', {}, h('b', {}, c.name(p.by)), h('small', {}, [p.live > Date.now() ? T('en direct') : since(p.t), far(p)].filter(Boolean).join(' · '))))))
        : c.members().length > 1 && h('button', { class: 'link left', onclick: c.askWhere }, T('Demander au groupe où il est')));
  }
  function drawList() {
    const s = stops(), d = walked(s);
    const near = q => () => { const p = map && map.getZoom() > 9 ? map.getCenter().wrap() : self || spots().at(-1); open(p ? `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${round(p.lat)},${round(p.lng)},16z` : `https://www.google.com/maps/search/${encodeURIComponent(q)}`, '_blank', 'noopener'); };
    fill(list, !c.closed() && h('section', { class: 'f' }, h('h2', { class: 'sec' }, T('Autour d’ici')), h('div', { class: 'people near' }, [['🍺', T('Bars'), 'bar'], ['🍕', T('Manger'), T('restaurant ouvert')], ['🚻', T('Toilettes'), T('toilettes publiques')], ['🚇', T('Transports'), T('station de métro ou bus')], ['🚕', T('Taxis'), T('station de taxi')], ['💊', T('Pharmacie'), T('pharmacie de garde')]].map(([e, t, q]) =>
      h('button', { class: 'chip', onclick: near(q) }, h('span', { 'aria-hidden': 'true' }, e), t)))),
      h('section', { class: 'f' }, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, T('Les étapes')), d > 0.05 && h('span', { class: 'muted' }, km(d) + T(' à vol d’oiseau'))),
        s.length ? stopRows(s, focus, x => [canEdit(x) && h('button', { class: 'ic small', 'aria-label': T('Modifier l’étape ') + x.name, onclick: () => edit(x, x) }, icon('pen')), c.canDelete(x.msg) && delBtn(x)])
          : h('p', { class: 'empty' }, T('Aucune étape pour l’instant. Ajoute le bar où vous êtes : les verres suivants seront comptés à cet endroit.'))));
  }
  function redraw(force) {
    if (!visible()) return;
    if (watch && c.closed()) stopLive();
    const k = JSON.stringify([c.lobby(), c.geo().map(g => [g.id, g.live > Date.now()]), c.drinks().map(d => [d.id, d.at, d.vol, d.abv, d.name]), c.members().map(m => [m.id, m.name, m.links, m.pic && mark(m.pic)]), c.closed(), c.inside(), c.me(), Math.floor(Date.now() / 60e3), !!map]);
    if (!force && k === key) return;
    key = k;
    if (map) drawPins();
    drawTop();
    // Un lieu en cours de saisie n'est pas effacé par l'arrivée d'un message.
    if (!form) drawActs();
    drawList();
  }
  return { mount, show, focus, redraw: () => redraw(), leave };
}
