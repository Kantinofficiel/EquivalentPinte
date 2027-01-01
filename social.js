// Profil en dehors des soirées : mes chiffres, ceux de mes amis, les demandes d'amis.
// Le pseudo et la photo sont publiés d'office (les gens des soirées les voient déjà). Les chiffres partent au premier ami demandé ou accepté.
import { h, fill, sheet, toast, ask, avatar, icon, banner } from './ui.js';
import { fmt1, clean, fold, mark } from './logic.js';

const nb = (n, one, many) => `${n}\u00a0${n > 1 ? many : one}`;
const pos = x => (Number.isFinite(x) && x > 0 ? x : 0);
const startOf = l => l.start || l.at;
const DM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'numeric' }), FULL = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' });
const dayMonth = t => DM.format(t), fullDay = t => FULL.format(t);
const LAST = 10;

// Ce qu'on retient d'une soirée pour soi, au-delà du total d'EP.
export function details(me, drinks, pees, kisses, wins, totals) {
  const own = drinks.filter(d => d.m === me), f = {}, mineEp = totals.get(me) || 0;
  for (const d of own) { const k = d.name.replace(/ \([^)]*\)$/, '').slice(0, 40); f[k] = (f[k] || 0) + 1; }
  return {
    g: own.filter(d => d.abv > 0).length, v: Math.round(own.reduce((s, d) => s + d.vol, 0)), p: pees.filter(p => p.m === me).length, b: kisses, w: wins,
    r: 1 + [...totals.values()].filter(x => x > mineEp + 0.05).length, f,
  };
}

export function statsOf(parties, now = Date.now()) {
  const list = parties.filter(l => Number.isFinite(l.me) && startOf(l) <= now).sort((a, b) => startOf(a) - startOf(b));
  const best = list.reduce((b, l) => (l.me > (b?.me || 0) ? l : b), null), full = list.filter(l => l.d), fav = {};
  for (const l of full) for (const [k, n] of Object.entries(l.d.f || {})) fav[k] = (fav[k] || 0) + n;
  const sum = k => full.reduce((s, l) => s + pos(l.d[k]), 0), r1 = x => Math.round(x * 10) / 10;
  return {
    n: list.length, ep: r1(list.reduce((s, l) => s + l.me, 0)), best: r1(best?.me || 0), bestAt: best ? startOf(best) : 0,
    // Par soirée : date, EP, verres et pipis quand on les connaît.
    days: list.slice(-LAST).map(l => [startOf(l), r1(l.me), ...(l.d ? [pos(l.d.g), pos(l.d.p)] : [])]),
    k: full.length, g: sum('g'), v: sum('v'), p: sum('p'), b: sum('b'), w: sum('w'), one: full.filter(l => l.d.r === 1 && l.me > 0 && l.n > 1).length,
    fav: Object.entries(fav).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
  };
}
// Ce qui arrive d'un autre téléphone est relu champ par champ.
export function readStats(json) {
  let s;
  try { s = JSON.parse(json); } catch { return null; }
  if (!s || typeof s !== 'object' || s.n == null) return null;
  const out = Object.fromEntries(['n', 'ep', 'best', 'bestAt', 'k', 'g', 'v', 'p', 'b', 'w', 'one'].map(k => [k, pos(s[k])]));
  out.fav = clean(typeof s.fav === 'string' ? s.fav : '', 40);
  out.days = (Array.isArray(s.days) ? s.days : []).filter(d => Array.isArray(d) && pos(d[0]) && d[0] < 8e15 && Number.isFinite(d[1])).slice(-LAST).map(([t, e, g, p]) => [t, pos(e), ...(Number.isFinite(g) ? [pos(g), pos(p)] : [])]);
  return out;
}
const avgOf = s => (s?.n ? s.ep / s.n : 0);

export const tiles = s => h('div', { class: 'keys four-k' },
  [[s.n, s.n > 1 ? 'soirées' : 'soirée'], [fmt1(avgOf(s)), 'EP/soirée'], [fmt1(s.ep), 'EP en tout'], [fmt1(s.best), 'EP, record']]
    .map(([v, t]) => h('p', {}, h('b', {}, v), h('small', {}, t))));

const METRICS = [[1, 'EP', fmt1], [2, 'Verres', String], [3, 'Pipis', String]];
// Barres des dernières soirées. Toucher une barre donne le détail ; chez soi, on peut rouvrir la soirée.
function chart(s, parties, open) {
  let metric = 1, at = s.days.length - 1;
  const seg = h('div', { class: 'seg' }), bars = h('div', { class: 'bars tapbars' }), info = h('div', { class: 'picked' });
  const has = i => s.days.some(d => d[i] != null);
  const draw = () => {
    const [, unit, show] = METRICS.find(m => m[0] === metric), top = Math.max(...s.days.map(d => d[metric] || 0), 0.1);
    fill(seg, METRICS.filter(([i]) => has(i)).map(([i, t]) => h('button', { type: 'button', 'aria-pressed': String(i === metric), onclick: () => { metric = i; draw(); } }, t)));
    seg.hidden = seg.children.length < 2;
    fill(bars, s.days.map((d, i) => h('button', { type: 'button', class: i === at ? 'max' : null, 'aria-pressed': String(i === at), 'aria-label': `${fullDay(d[0])} : ${d[metric] == null ? 'inconnu' : show(d[metric]) + ' ' + unit}`, onclick: () => { at = i; draw(); } },
      h('small', {}, d[metric] == null ? '–' : show(d[metric])), h('i', { style: { height: Math.max((d[metric] || 0) / top * 100, 2) + 'px' } }), h('small', { style: { visibility: s.days.length > 7 && (s.days.length - 1 - i) % 2 ? 'hidden' : 'visible' } }, dayMonth(d[0])))));
    const d = s.days[at], l = parties?.find(x => startOf(x) === d[0]);
    fill(info, h('p', { class: 'grow' }, h('b', {}, l ? l.name : fullDay(d[0])), h('small', {}, [l && fullDay(d[0]), `${fmt1(d[1])}\u00a0EP`, d[2] != null && nb(d[2], 'verre', 'verres'), l?.d?.r && l.n > 1 && `${l.d.r === 1 ? '1er' : l.d.r + 'e'} sur ${l.n}`].filter(Boolean).join(' · '))),
      l && !l.gone && open && h('button', { class: 'btn ghost slim', onclick: () => open(l.code) }, 'Ouvrir'));
  };
  draw();
  return h('div', { class: 'card' }, h('h3', {}, s.n > s.days.length ? `Les ${s.days.length} dernières soirées` : 'Soirée par soirée'), seg, bars, info);
}

function statsView(s, { self, parties, open, mine, name } = {}) {
  if (!s?.n) return h('p', { class: 'empty' }, self ? 'Tes chiffres arrivent après ta première soirée.' : 'Aucune soirée pour l’instant.');
  const last = s.days.at(-1)?.[1] || 0, gap = last - avgOf(s);
  const fact = (i, v, t) => h('li', {}, h('span', { 'aria-hidden': 'true' }, i), h('b', {}, v), h('small', {}, t));
  const line = (t, a, b) => h('tr', {}, h('th', { scope: 'row' }, t), h('td', {}, a), h('td', {}, b));
  return h('div', { class: 'me-stats' }, tiles(s),
    self && s.n > 1 && h('p', { class: 'muted center' }, Math.abs(gap) < 0.1 ? 'Dernière soirée : pile dans ta moyenne.' : `Dernière soirée : ${fmt1(Math.abs(gap))}\u00a0EP de ${gap > 0 ? 'plus' : 'moins'} que ta moyenne.`),
    mine?.n > 0 && h('div', { class: 'card' }, h('h3', {}, 'Vous deux'), h('table', { class: 'versus' },
      h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Toi'), h('th', { scope: 'col' }, name))),
      h('tbody', {}, line('Soirées', mine.n, s.n), line('EP par soirée', fmt1(avgOf(mine)), fmt1(avgOf(s))), line('Record', fmt1(mine.best), fmt1(s.best)),
        mine.k > 0 && s.k > 0 && [line('Verres', mine.g, s.g), line('Pipis', mine.p, s.p), line('Choppes', mine.b, s.b), line('Défis gagnés', mine.w, s.w)]))),
    s.days.length > 1 && chart(s, parties, open),
    s.k > 0 && h('div', { class: 'card' }, h('h3', {}, 'En détail'), h('ul', { class: 'facts' },
      fact('🍺', s.g, s.g > 1 ? 'verres' : 'verre'), fact('🫗', fmt1(s.v / 100), 'litres'), fact('🚽', s.p, s.p > 1 ? 'pipis' : 'pipi'),
      fact('💋', s.b, s.b > 1 ? 'choppes' : 'choppe'), fact('⚔️', s.w, s.w > 1 ? 'défis gagnés' : 'défi gagné'), fact('🥇', s.one, 'fois 1er')),
      s.fav && h('p', {}, '❤️ Boisson préférée : ', h('b', {}, s.fav)),
      s.k < s.n && h('p', { class: 'muted' }, `Compté sur ${nb(s.k, 'soirée', 'soirées')} sur ${s.n}.`)));
}

const SORTS = [
  ['avg', 'Moyenne', avgOf, v => fmt1(v) + '\u00a0EP'], ['n', 'Soirées', s => s.n, v => String(v)],
  ['ep', 'Total', s => s.ep, v => fmt1(v) + '\u00a0EP'], ['best', 'Record', s => s.best, v => fmt1(v) + '\u00a0EP'],
];
const denied = e => /permission-denied/.test(String(e?.code || e?.message || e));

// c : store(), prefs, savePrefs(), changed() (une demande arrive ou part), edit(), open(code), url(), qr(url), account(), oldRules
export function socialUI(c) {
  const me = () => c.prefs.social ||= {}, api = () => c.store().social, uid = () => c.store().uid;
  // « at » sans « on » : profil supprimé exprès avec une ancienne version.
  const on = () => !(me().off ?? (!!me().at && !me().on)) && !!c.prefs.pseudo;
  let asks = [], stop = null, off = false, sortBy = 'avg', painters = [], tab = 'stats', typed = '';
  const faces = new Map(), numbers = new Map();
  const own = () => statsOf(c.prefs.lobbies);
  const save = () => c.savePrefs();
  const sent = () => (me().sent ||= {}), later = () => (me().later ||= {});
  const why = e => {
    console.warn(e);
    if (denied(e)) { if (!off) { off = true; paint(); } return c.oldRules; }
    return /unavailable|network|offline/.test(String(e?.code || e?.message || e)) ? 'Pas de réseau. Réessaie dès que ça capte.' : 'Ça n’a pas marché. Réessaie.';
  };
  const paint = () => { painters = painters.filter(([el]) => el.isConnected); painters.forEach(([, f]) => f()); c.changed(); };
  const live = (el, f) => { painters.push([el, f]); f(); return el; };

  // friend : chacun a dit oui. in : cette personne me demande. out : j'attends sa réponse. later : elle n'a pas encore de profil, ça partira tout seul.
  const state = u => { const i = asks.some(a => a.id === u), o = u in sent(); return i && o ? 'friend' : i ? 'in' : o ? 'out' : u in later() ? 'later' : 'none'; };
  const friends = () => asks.filter(a => state(a.id) === 'friend');
  const waiting = () => asks.filter(a => state(a.id) === 'in');

  // Pseudo et photo de quelqu'un : sa carte, sinon sa fiche dans une soirée commune. Gardés cinq minutes.
  function face(u, code) {
    const k = faces.get(u);
    if (k && Date.now() - k.t < 300e3) return k.p;
    const p = (async () => {
      const card = await api().card(u).catch(e => { if (!denied(e)) throw e; return null; });
      if (card) return { name: clean(card.name, 20), pic: card.pic, real: true };
      const where = code || c.prefs.lobbies.find(l => !l.gone && l.mates?.some(m => m[0] === u))?.code;
      const m = where && await c.store().member(where, u).catch(() => null);
      return m ? { name: clean(m.name, 20), pic: m.pic, real: false } : null;
    })();
    faces.set(u, { t: Date.now(), p });
    p.then(x => { if (!x?.real) faces.delete(u); }, () => faces.delete(u));
    return p;
  }
  // L'initiale tout de suite, la photo dès qu'elle arrive.
  function pic(u, m, cls) {
    const el = h('span', { class: 'face' }, avatar(m, cls));
    if (!m?.pic) face(u).then(x => { if (x?.pic) fill(el, avatar({ ...m, pic: x.pic }, cls)); }, () => {});
    return el;
  }
  // Après un passage à Google, la personne a un nouvel identifiant : on essaie ceux qui la suivent.
  async function find(u, links = []) {
    const all = [u, ...links, ...c.prefs.lobbies.flatMap(l => l.mates || []).filter(m => m[0] === u).flatMap(m => m[2] || [])];
    for (const x of new Set(all)) { const f = await face(x); if (f?.real) return { id: x, ...f }; }
    return null;
  }
  const figures = u => {
    const k = numbers.get(u);
    if (k && Date.now() - k.t < 120e3) return k.p;
    const p = api().stats(u).then(readStats, () => null);
    numbers.set(u, { t: Date.now(), p });
    p.then(s => { if (!s) numbers.delete(u); });
    return p;
  };

  function listen() {
    if (!on() || stop || off) return;
    stop = api().watch(list => {
      asks = list.filter(a => a.id !== uid());
      const told = me().seen ||= [], fresh = asks.filter(a => !told.includes(a.id));
      for (const a of fresh) {
        const yes = state(a.id) === 'friend';
        banner(pic(a.id, a), yes ? 'Demande acceptée' : 'Demande d’ami', yes ? `${a.name} est dans tes amis.` : `${a.name} veut t’ajouter.`, () => { document.querySelectorAll('dialog[open]').forEach(x => x.close()); person(a.id, a); });
      }
      const ids = asks.map(a => a.id);
      if (fresh.length || ids.length !== told.length) { me().seen = ids; save(); }
      // L'autre a demandé entre-temps : ma demande en attente devient un oui.
      for (const a of asks) if (a.id in later()) send(a.id, a.name).catch(() => {});
      paint();
    }, e => { stop = null; why(e); });
  }
  // Publie seulement ce qui a changé. Les chiffres restent ici tant qu'on n'a demandé ni accepté personne.
  async function sync() {
    if (!on() || off) return;
    const share = Object.keys(sent()).length > 0;
    const card = { name: c.prefs.pseudo, pic: c.prefs.me?.pic || null }, json = share ? JSON.stringify(own()) : '{}';
    const key = JSON.stringify([card.name, card.pic ? mark(card.pic) : '', json]);
    if (me().pub === key) return;
    await api().save(card, json);
    me().pub = key;
    save();
  }
  async function send(u, name) {
    // Mes chiffres d'abord : l'autre les trouve dès qu'il devient mon ami.
    const had = u in sent();
    sent()[u] = name;
    try { await sync(); await api().ask(u, c.prefs.pseudo); } catch (e) { if (!had) delete sent()[u]; throw e; }
    delete later()[u];
    numbers.delete(u);
    save();
    paint();
  }
  // Demandes faites à quelqu'un qui n'avait pas encore de profil.
  async function retry() {
    for (const [u, name] of Object.entries(later()).slice(0, 15)) {
      const x = await find(u).catch(() => null);
      if (x) { if (x.id !== u) delete later()[u]; await send(x.id, x.name || name).catch(() => {}); }
    }
  }
  const quiet = () => { try { listen(); } catch (e) { why(e); } return sync().catch(why); };
  const start = () => quiet().then(() => { if (on() && !off) retry(); });

  async function ready() {
    if (on()) { if (!me().pub) await sync(); return true; }
    if (!c.prefs.pseudo) { toast('Choisis d’abord ton pseudo.'); c.edit(); return false; }
    Object.assign(me(), { off: false, at: Date.now() });
    delete me().pub;
    await sync();
    listen();
    return true;
  }
  async function add(u, name, links) {
    const was = state(u);
    try {
      if (!await ready()) return;
      const x = was === 'in' ? { id: u, name } : await find(u, links);
      if (!x) {
        later()[u] = name;
        save();
        paint();
        return toast(`C’est noté. Ta demande partira dès que ${name} rouvrira l’appli.`);
      }
      await send(x.id, x.name);
      toast(was === 'in' ? `${x.name} est dans tes amis.` : `Demande envoyée à ${x.name}.`);
    } catch (e) { toast(denied(e) && !off ? 'Ça n’a pas marché. Réessaie.' : why(e)); }
  }
  async function drop(u, text) {
    const wait = state(u) === 'later';
    try { if (!wait) await api().drop(u); } catch (e) { return toast(why(e)); }
    delete sent()[u];
    delete later()[u];
    numbers.delete(u);
    save();
    paint();
    toast(text);
  }
  // Une demande refusée disparaît chez l'autre : on cesse alors de l'attendre.
  async function check() {
    const gone = (await Promise.all(Object.keys(sent()).slice(0, 60).map(u => api().asked(u).then(x => (x ? null : u), () => null)))).filter(Boolean);
    if (!gone.length) return;
    gone.forEach(u => { delete sent()[u]; numbers.delete(u); });
    save();
    paint();
  }
  // Soirées d'avant le détail : on relit seulement ses propres verres, une fois par soirée.
  let filling = false;
  async function complete(done) {
    if (filling) return;
    filling = true;
    for (const l of c.prefs.lobbies.filter(l => !l.gone && !l.looked && (!l.d || !l.mates)).slice(0, 12)) {
      try {
        const self = l.self || uid(), x = await c.store().mine(l.code, self);
        l.looked = 1;
        if (!x.members.length) continue;
        l.mates ||= x.members.filter(m => m.by === m.id && !m.of && m.id !== uid() && m.id !== self).slice(0, 30).map(m => { const k = x.members.filter(y => y.of === m.id).map(y => y.id); return k.length ? [m.id, m.name, k] : [m.id, m.name]; });
        l.d ||= details(self, x.drinks, x.foods.filter(f => f.icon === '🚽'), 0, 0, new Map((l.top || []).map(([, e], i) => [i, e]).concat([[self, l.me]])));
      } catch (e) { console.warn(e); break; }
    }
    filling = false;
    save();
    done();
  }

  // Petit bouton au bout d'une ligne : agit tout de suite, sans ouvrir la fiche.
  function quick(u, m, links) {
    const st = state(u);
    return h('span', { class: 'quick' }, st === 'none' ? h('button', { class: 'btn slim', onclick: e => { e.currentTarget.disabled = true; add(u, m.name, links).finally(paint); } }, 'Demander') : st === 'in' ? h('button', { class: 'btn slim', onclick: () => add(u, m.name) }, 'Accepter') : h('small', { class: 'muted' }, st === 'friend' ? 'Ami ✓' : 'Demandé ✓'));
  }

  const buttons = (u, name, links) => {
    const st = state(u);
    return st === 'friend' ? h('button', { class: 'link', onclick: () => ask(`Retirer ${name} de tes amis\u00a0?`, 'Vous ne verrez plus vos chiffres. Vous pourrez vous redemander en ami.', 'Retirer', () => drop(u, `${name} n’est plus dans tes amis.`)) }, 'Retirer de mes amis')
      : st === 'in' ? h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => drop(u, 'Demande refusée.') }, 'Refuser'), h('button', { class: 'btn', onclick: () => add(u, name) }, 'Accepter'))
      : st === 'out' || st === 'later' ? h('button', { class: 'btn ghost', onclick: () => drop(u, 'Demande annulée.') }, 'Annuler ma demande')
      : h('button', { class: 'btn', onclick: () => add(u, name, links) }, 'Demander en ami');
  };
  const together = u => c.prefs.lobbies.filter(l => l.mates?.some(m => m[0] === u || m[2]?.includes(u))).length;

  function person(u, m = {}) {
    if (u === uid()) return open();
    const box = h('div', { class: 'me-box' }), d = sheet(m.name || 'Profil', box);
    let id = u, known = null;
    const draw = async () => {
      const st = off ? 'off' : state(id);
      if (box.st === st) return;
      box.st = st;
      if (off) return fill(box, blocked());
      if (!known) fill(box, h('div', { class: 'cover-row' }, avatar(m, 'big'), h('p', { class: 'muted grow' }, 'Ouverture du profil…')));
      let s = null;
      try {
        known ||= await find(u, m.links) || await face(u) || { name: m.name, pic: m.pic };
        if (known.id && known.id !== id) { id = known.id; box.st = state(id); }
        if (state(id) === 'friend') s = await figures(id);
      } catch (e) { const t = why(e); if (off) return; box.st = null; return fill(box, h('p', { class: 'note' }, t)); }
      if (box.st !== state(id)) return draw();
      const name = known.name || m.name || 'Cette personne', now = state(id), t = together(u);
      d.querySelector('h2').textContent = name;
      fill(box,
        h('div', { class: 'cover-row' }, avatar({ name, pic: known.pic || m.pic }, 'big'), h('p', { class: 'grow' },
          { friend: 'Vous êtes amis.', in: `${name} te demande en ami.`, out: 'Demande envoyée, en attente de sa réponse.', later: `Ta demande partira dès que ${name} rouvrira l’appli.`, none: 'Vous n’êtes pas encore amis.' }[now],
          h('small', {}, [t > 0 && nb(t, 'soirée ensemble', 'soirées ensemble'), now !== 'friend' && 'Entre amis, vous voyez vos stats'].filter(Boolean).join(' · ')))),
        now !== 'friend' && buttons(id, name, m.links),
        now === 'friend' && (s ? statsView(s, { mine: own(), name }) : h('p', { class: 'empty' }, `Les stats de ${name} arrivent quand son appli s’ouvre.`)),
        now === 'friend' && buttons(id, name));
    };
    live(box, draw);
  }

  const url = () => c.url() + '#ami=' + uid();
  const invite = async () => {
    try { if (!await ready()) return; } catch (e) { return toast(why(e)); }
    sheet('Ajouter un ami',
      h('p', { class: 'muted' }, 'Fais scanner ou envoie ce lien : il ouvre ton profil avec le bouton pour te demander en ami.'), c.qr(url()),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: () => navigator.clipboard.writeText(url()).then(() => toast('Lien copié.'), () => toast('Copie impossible. Fais scanner le code.')) }, 'Copier le lien'),
        navigator.share && h('button', { class: 'btn', onclick: () => navigator.share({ title: 'EP Tracker', text: `Ajoute ${c.prefs.pseudo || 'moi'} en ami`, url: url() }).catch(() => {}) }, 'Envoyer')));
  };
  // Règles publiées trop anciennes : seule cette partie s'arrête.
  const blocked = () => [h('p', { class: 'note' }, c.oldRules), h('a', { class: 'btn ghost', href: 'regles.html', target: '_blank', rel: 'noopener' }, 'Voir les règles à publier'),
    h('button', { class: 'btn ghost', onclick: () => { off = false; faces.clear(); paint(); start(); } }, 'C’est fait, réessayer')];

  const line = (u, m, small, right) => h('li', {}, h('div', { class: 'item duo' }, h('button', { onclick: () => person(u, m) }, pic(u, m), h('span', { class: 'grow' }, h('b', {}, m.name), small && h('small', {}, small))), right));

  function friendsView(box) {
    const list = friends(), wait = waiting(), rank = h('div', { class: 'me-box' }), got = new Map();
    const drawRank = () => {
      const [, , of, show] = SORTS.find(s => s[0] === sortBy);
      const all = [{ me: true, name: c.prefs.pseudo || 'Toi', pic: c.prefs.me?.pic, s: own() }, ...list.map(a => ({ u: a.id, name: a.name, ...got.get(a.id) }))];
      all.sort((a, b) => (b.s ? of(b.s) : -1) - (a.s ? of(a.s) : -1) || a.name.localeCompare(b.name, 'fr'));
      fill(rank,
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Classer mes amis par' }, SORTS.map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(id === sortBy), onclick: () => { sortBy = id; drawRank(); } }, t))),
        h('ol', { class: 'list' }, all.map(p => {
          const i = p.s ? all.findIndex(q => q.s && of(q.s) === of(p.s)) : -1;
          return h('li', {}, h('button', { class: 'item' + (p.me ? ' me' : ''), onclick: () => (p.me ? show_('stats') : person(p.u, p)) },
            h('span', { class: 'medal' }, i < 0 ? '–' : of(p.s) > 0 && ['🥇', '🥈', '🥉'][i] || i + 1), p.me ? avatar(p) : pic(p.u, p),
            h('span', { class: 'grow' }, h('b', {}, p.name, p.me && h('em', {}, 'toi')), h('small', {}, p.s ? nb(p.s.n, 'soirée', 'soirées') : p.none ? 'Stats pas encore reçues' : 'Chargement…')),
            p.s && h('span', { class: 'val' }, h('b', {}, show(of(p.s))))));
        })));
    };
    const show_ = t => box.closest('dialog')?.show_?.(t);
    if (list.length) {
      drawRank();
      for (const a of list) Promise.all([face(a.id).catch(() => null), figures(a.id)]).then(([x, s]) => { got.set(a.id, { name: x?.name || a.name, pic: x?.pic, s, none: !s }); if (rank.isConnected) drawRank(); });
    }

    // Les gens croisés en soirée, du plus au moins souvent. Ceux déjà amis sont au-dessus.
    const met = new Map();
    for (const l of c.prefs.lobbies) for (const [u, name, links] of l.mates || []) if (u !== uid()) { const k = met.get(u) || { name, links, n: 0 }; k.n++; met.set(u, k); }
    for (const [u, name] of Object.entries({ ...sent(), ...later() })) if (!met.has(u) && state(u) !== 'friend') met.set(u, { name, n: 0 });
    const people = [...met].filter(([u]) => !['friend', 'in'].includes(state(u))).sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name, 'fr'));
    const q = h('input', { type: 'search', id: 'mate-q', autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Chercher un prénom', 'aria-label': 'Chercher parmi les gens croisés', value: typed }), out = h('ul', { class: 'list' });
    const drawPeople = () => {
      const w = fold(q.value), hits = people.filter(([, m]) => !w || (' ' + fold(m.name)).includes(' ' + w));
      fill(out, hits.slice(0, 40).map(([u, m]) => { return line(u, m, m.n > 0 && nb(m.n, 'soirée ensemble', 'soirées ensemble'), quick(u, m, m.links)); }),
        !hits.length && h('li', { class: 'muted center' }, `Personne pour « ${q.value.trim()} ».`));
    };
    q.addEventListener('input', () => { typed = q.value; drawPeople(); });
    if (people.length) drawPeople();

    fill(box,
      wait.length > 0 && h('section', { class: 'card asks' }, h('h3', {}, wait.length > 1 ? 'Demandes reçues' : 'Demande reçue'),
        wait.map(a => h('div', { class: 'ask' }, h('button', { class: 'item', onclick: () => person(a.id, a) }, pic(a.id, a), h('span', { class: 'grow' }, h('b', {}, a.name), together(a.id) > 0 && h('small', {}, nb(together(a.id), 'soirée ensemble', 'soirées ensemble'))), icon('chev')), buttons(a.id, a.name)))),
      list.length > 0 && rank,
      !list.length && !wait.length && h('p', { class: 'muted' }, 'Entre amis, vous comparez vos stats. Demande quelqu’un ci-dessous, ou fais scanner ton code.'),
      h('button', { class: 'btn' + (people.length ? ' ghost' : ''), onclick: invite }, 'Ajouter par QR code ou lien'),
      people.length > 0 && h('section', {}, h('h3', {}, 'Croisés en soirée'), people.length > 6 && h('div', { class: 'searchbox' }, icon('search'), q), out));
  }

  // pause : on reviendra (changement de compte), ce n'est pas une suppression voulue.
  async function wipe(pause) {
    await api().wipe(Object.keys(sent()));
    stop?.();
    stop = null;
    asks = [];
    numbers.clear();
    c.prefs.social = pause ? {} : { off: true, at: Date.now() };
    save();
  }

  function accountView(box) {
    fill(box, h('button', { class: 'btn ghost', onclick: () => c.edit() }, 'Modifier mon pseudo et ma photo'), c.account(),
      h('div', { class: 'card' }, h('h3', {}, 'Qui voit quoi'), h('ul', { class: 'plain' },
        h('li', {}, h('b', {}, 'Les gens de tes soirées'), ' : ton pseudo et ta photo.'),
        h('li', {}, h('b', {}, 'Tes amis'), ' : tes soirées, EP, verres, pipis, choppes et défis, sans aucun nom.'),
        h('li', {}, h('b', {}, 'Personne'), ' : ton âge, ton poids, tes lieux et le nom de tes soirées ne sont pas dans ce profil.'))),
      on() ? h('button', { class: 'link', onclick: () => ask('Supprimer mon profil\u00a0?', 'Ton profil, tes chiffres publiés et tes amis seront effacés. Tes soirées et tes stats restent sur ce téléphone.', 'Supprimer', async () => {
        try { await wipe(); } catch (e) { return toast(why(e)); }
        paint();
        toast('Profil supprimé.');
      }) }, 'Supprimer mon profil')
        : h('button', { class: 'btn ghost', onclick: async () => { try { if (await ready()) { paint(); toast('Ton profil est de nouveau visible.'); } } catch (e) { toast(why(e)); } } }, 'Réactiver mon profil'));
  }

  function open(first) {
    typed = '';
    tab = first || (waiting().length ? 'friends' : 'stats');
    const seg = h('div', { class: 'seg' }), face_ = h('div', {}), box = h('div', { class: 'me-box' });
    const d = sheet('Mon profil', face_, seg, box);
    d.classList.add('tall');
    const draw = () => {
      const n = off ? 0 : waiting().length;
      fill(face_, h('button', { class: 'cover-row wide', 'aria-label': 'Modifier mon pseudo et ma photo', onclick: () => c.edit() }, avatar({ name: c.prefs.pseudo || '?', pic: c.prefs.me?.pic }, 'mid'), h('b', { class: 'grow' }, c.prefs.pseudo || 'Sans pseudo'), icon('pen')));
      fill(seg, [['stats', 'Stats'], ['friends', 'Amis'], ['account', 'Compte']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(id === tab), onclick: () => d.show_(id) }, t, id === 'friends' && n > 0 && h('span', { class: 'n-badge' }, n))));
      if (tab === 'friends') off ? fill(box, blocked()) : on() || !c.prefs.pseudo ? friendsView(box) : fill(box, h('p', {}, 'Ton profil est supprimé. Réactive-le pour retrouver des amis.'), h('button', { class: 'btn', onclick: () => ready().then(paint, e => toast(why(e))) }, 'Réactiver mon profil'));
      else if (tab === 'account') accountView(box);
      else if (box.sig !== (box.sig = JSON.stringify(own())) || box.tab !== tab) fill(box, statsView(own(), { self: true, parties: c.prefs.lobbies, open: c.open }));
      box.tab = tab;
    };
    d.show_ = id => { tab = id; draw(); d.scrollTo(0, 0); };
    live(box, draw);
    complete(() => { paint(); sync().catch(() => {}); });
    if (on() && !off) { quiet(); check(); }
  }

  // Dans la fiche d'une soirée : demander sans changer d'écran.
  function inParty(u, m) {
    const el = h('div', { class: 'me-box' });
    return live(el, () => {
      const st = state(u);
      fill(el, st === 'none' && !off ? h('button', { class: 'btn ghost', onclick: e => { e.currentTarget.disabled = true; add(u, m.name, m.links).finally(paint); } }, 'Demander en ami')
        : st === 'in' ? h('button', { class: 'btn', onclick: () => add(u, m.name) }, 'Accepter sa demande d’ami')
        : h('button', { class: 'btn ghost', onclick: () => person(u, m) }, st === 'friend' ? 'Ami ✓ Voir ses stats' : 'Demande d’ami envoyée ✓'));
    });
  }

  return {
    start, sync: quiet, repaint: paint, open, person, wipe, inParty, active: () => on() && asks.length + Object.keys(sent()).length > 0,
    waiting: () => (off ? 0 : waiting().length), friends: () => friends().length,
    summary: () => { const s = own(); return s.n > 0 && tiles(s); },
  };
}
