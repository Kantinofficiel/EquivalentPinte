// Profil en dehors des soirées : mes chiffres, ceux de mes amis, les demandes d'amis.
// Le pseudo et la photo sont publiés d'office (les gens des soirées les voient déjà). Les chiffres partent au premier ami demandé ou accepté.
import { h, fill, sheet, toast, ask, avatar, icon, banner } from './ui.js';
import { fmt1, clean, fold, mark, unite } from './logic.js';
import { T, many, dn, nth } from './i18n.js';

const nb = (n, one, more) => `${n}\u00a0${many(n) ? more : one}`;
const pos = x => (Number.isFinite(x) && x > 0 ? x : 0);
const startOf = l => l.start || l.at;
const DM = new Intl.DateTimeFormat(T('fr-FR'), { day: 'numeric', month: 'numeric' }), FULL = new Intl.DateTimeFormat(T('fr-FR'), { weekday: 'short', day: 'numeric', month: 'long' });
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
  // Les autres identifiants de la même personne (ancien navigateur, ancien téléphone).
  out.ids = (Array.isArray(s.ids) ? s.ids : []).filter(x => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)).slice(0, 8);
  out.days = (Array.isArray(s.days) ? s.days : []).filter(d => Array.isArray(d) && pos(d[0]) && d[0] < 8e15 && Number.isFinite(d[1])).slice(-LAST).map(([t, e, g, p]) => [t, pos(e), ...(Number.isFinite(g) ? [pos(g), pos(p)] : [])]);
  return out;
}
const avgOf = s => (s?.n ? s.ep / s.n : 0);

export const tiles = s => h('div', { class: 'keys four-k' },
  [[s.n, many(s.n) ? T('soirées') : T('soirée')], [fmt1(avgOf(s)), T('EP/soirée')], [fmt1(s.ep), T('EP en tout')], [fmt1(s.best), T('EP, record')]]
    .map(([v, t]) => h('p', {}, h('b', {}, v), h('small', {}, t))));

const METRICS = [[1, 'EP', fmt1], [2, T('Verres'), String], [3, T('Pipis'), String]];
// Barres des dernières soirées. Toucher une barre donne le détail ; chez soi, on peut rouvrir la soirée.
function chart(s, parties, open) {
  let metric = 1, at = s.days.length - 1;
  const seg = h('div', { class: 'seg' }), bars = h('div', { class: 'bars tapbars' }), info = h('div', { class: 'picked' });
  const has = i => s.days.some(d => d[i] != null);
  const draw = () => {
    const [, unit, show] = METRICS.find(m => m[0] === metric), top = Math.max(...s.days.map(d => d[metric] || 0), 0.1);
    fill(seg, METRICS.filter(([i]) => has(i)).map(([i, t]) => h('button', { type: 'button', 'aria-pressed': String(i === metric), onclick: () => { metric = i; draw(); } }, t)));
    seg.hidden = seg.children.length < 2;
    fill(bars, s.days.map((d, i) => h('button', { type: 'button', class: i === at ? 'max' : null, 'aria-pressed': String(i === at), 'aria-label': T`${fullDay(d[0])} : ${d[metric] == null ? T('inconnu') : show(d[metric]) + ' ' + unit}`, onclick: () => { at = i; draw(); } },
      h('small', {}, d[metric] == null ? '–' : show(d[metric])), h('i', { style: { height: Math.max((d[metric] || 0) / top * 100, 2) + 'px' } }), h('small', { style: { visibility: s.days.length > 7 && (s.days.length - 1 - i) % 2 ? 'hidden' : 'visible' } }, dayMonth(d[0])))));
    const d = s.days[at], l = parties?.find(x => startOf(x) === d[0]);
    fill(info, h('p', { class: 'grow' }, h('b', {}, l ? l.name : fullDay(d[0])), h('small', {}, [l && fullDay(d[0]), `${fmt1(d[1])}\u00a0EP`, d[2] != null && nb(d[2], T('verre'), T('verres')), l?.d?.r && l.n > 1 && T`${nth(l.d.r)} sur ${l.n}`].filter(Boolean).join(' · '))),
      l && !l.gone && open && h('button', { class: 'btn ghost slim', onclick: () => open(l.code) }, T('Ouvrir')));
  };
  draw();
  return h('div', { class: 'card' }, h('h3', {}, s.n > s.days.length ? T`Les ${s.days.length} dernières soirées` : T('Soirée par soirée')), seg, bars, info);
}

function statsView(s, { self, parties, open, mine, name } = {}) {
  if (!s?.n) return h('p', { class: 'empty' }, self ? T('Tes chiffres arrivent après ta première soirée.') : T('Aucune soirée pour l’instant.'));
  const last = s.days.at(-1)?.[1] || 0, gap = last - avgOf(s);
  const fact = (i, v, t) => h('li', {}, h('span', { 'aria-hidden': 'true' }, i), h('b', {}, v), h('small', {}, t));
  const line = (t, a, b) => h('tr', {}, h('th', { scope: 'row' }, t), h('td', {}, a), h('td', {}, b));
  return h('div', { class: 'me-stats' }, tiles(s),
    self && s.n > 1 && h('p', { class: 'muted center' }, Math.abs(gap) < 0.1 ? T('Dernière soirée : pile dans ta moyenne.') : T`Dernière soirée : ${fmt1(Math.abs(gap))}\u00a0EP de ${gap > 0 ? T('plus') : T('moins')} que ta moyenne.`),
    mine?.n > 0 && h('div', { class: 'card' }, h('h3', {}, T('Vous deux')), h('table', { class: 'versus' },
      h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, T('Toi')), h('th', { scope: 'col' }, name))),
      h('tbody', {}, line(T('Soirées'), mine.n, s.n), line(T('EP par soirée'), fmt1(avgOf(mine)), fmt1(avgOf(s))), line(T('Record'), fmt1(mine.best), fmt1(s.best)),
        mine.k > 0 && s.k > 0 && [line(T('Verres'), mine.g, s.g), line(T('Pipis'), mine.p, s.p), line(T('Choppes'), mine.b, s.b), line(T('Défis gagnés'), mine.w, s.w)]))),
    s.days.length > 1 && chart(s, parties, open),
    s.k > 0 && h('div', { class: 'card' }, h('h3', {}, T('En détail')), h('ul', { class: 'facts' },
      fact('🍺', s.g, many(s.g) ? T('verres') : T('verre')), fact('🫗', fmt1(s.v / 100), 'litres'), fact('🚽', s.p, many(s.p) ? T('pipis') : T('pipi')),
      fact('💋', s.b, many(s.b) ? T('choppes') : T('choppe')), fact('⚔️', s.w, many(s.w) ? T('défis gagnés') : T('défi gagné')), fact('🥇', s.one, T('fois 1er'))),
      s.fav && h('p', {}, T('❤️ Boisson préférée : '), h('b', {}, dn(s.fav))),
      s.k < s.n && h('p', { class: 'muted' }, T`Compté sur ${nb(s.k, T('soirée'), T('soirées'))} sur ${s.n}.`)));
}

const SORTS = [
  ['avg', T('Moyenne'), avgOf, v => fmt1(v) + '\u00a0EP'], ['n', T('Soirées'), s => s.n, v => String(v)],
  ['ep', T('Total'), s => s.ep, v => fmt1(v) + '\u00a0EP'], ['best', T('Record'), s => s.best, v => fmt1(v) + '\u00a0EP'],
];
const denied = e => /permission-denied/.test(String(e?.code || e?.message || e));

// c : store(), prefs, savePrefs(), changed() (une demande arrive ou part), edit(), open(code), url(), qr(url), account(), oldRules
export function socialUI(c) {
  const me = () => c.prefs.social ||= {}, api = () => c.store().social, uid = () => c.store().uid;
  // « at » sans « on » : profil supprimé exprès avec une ancienne version.
  const on = () => !(me().off ?? (!!me().at && !me().on)) && !!c.prefs.pseudo;
  let asks = [], stop = null, stopInv = null, off = false, sortBy = 'avg', painters = [], tab = 'stats', typed = '', book = null;
  let invites = [], outs = null, outAt = 0, outSig = null, outRun = null;
  const faces = new Map(), numbers = new Map(), crews = new Map();
  // Une soirée compte comme « en cours » le temps qu'elle dure vraiment.
  const LIVE_H = 18 * 3600e3;
  const save = () => { book = null; c.savePrefs(); };
  const sent = () => (me().sent ||= {}), later = () => (me().later ||= {});
  const why = e => {
    console.warn(e);
    if (denied(e)) { if (!off) { off = true; paint(); } return c.oldRules; }
    return /unavailable|network|offline/.test(String(e?.code || e?.message || e)) ? T('Pas de réseau. Réessaie dès que ça capte.') : T('Ça n’a pas marché. Réessaie.');
  };
  // Règles pas encore republiées : seules les invitations et « en soirée » s'arrêtent, pas le reste des amis.
  const soft = e => {
    console.warn(e);
    return denied(e) ? c.oldRules : /unavailable|network|offline/.test(String(e?.code || e?.message || e)) ? T('Pas de réseau. Réessaie dès que ça capte.') : T('Ça n’a pas marché. Réessaie.');
  };
  const paint = () => { book = null; painters = painters.filter(([el]) => el.isConnected); painters.forEach(([, f]) => f()); c.changed(); };
  const live = (el, f) => { painters.push([el, f]); f(); return el; };

  // ---- une personne, plusieurs identifiants ----
  // Passer du navigateur à l'appli, ou changer de téléphone, donne un nouvel identifiant. La soirée garde l'ancien et y rattache le nouveau.
  // On retient donc des groupes : demander quelqu'un s'adresse à tout son groupe, et son état est celui du groupe.
  function groups() {
    if (book) return book;
    const g = new Map();
    const join = list => { const all = new Set(list); for (const i of list) g.get(i)?.forEach(x => all.add(x)); all.forEach(i => g.set(i, all)); };
    for (const l of c.prefs.lobbies) for (const m of l.mates || []) if (m[2]?.length) join([m[0], ...m[2]]);
    for (const list of Object.values(me().kin || {})) join(list);
    return (book = g);
  }
  const mineIds = () => new Set([uid(), ...(me().was || []), ...c.prefs.lobbies.map(l => l.self).filter(Boolean)]);
  const ids = u => [u, ...(groups().get(u) || [])].filter((x, i, a) => a.indexOf(x) === i);
  const same = (a, b) => a === b || !!groups().get(a)?.has(b);
  function learn(list) {
    const all = [...new Set(list)].filter(x => typeof x === 'string').slice(0, 12), mine = mineIds();
    if (all.length < 2 || all.some(x => mine.has(x)) || all.every(x => same(x, all[0]))) return;
    (me().kin ||= {})[all[0]] = [...new Set([...(me().kin[all[0]] || []), ...all])].slice(0, 12);
    save();
  }
  // Relit les participants d'une soirée : quelqu'un a pu changer de téléphone depuis.
  async function crew(l) {
    if (l.gone || Date.now() - (crews.get(l.code) || 0) < 600e3) return;
    crews.set(l.code, Date.now());
    try {
      const members = await c.store().crew(l.code);
      if (!members.length) return;
      const z = unite({ members, drinks: [], foods: [], messages: [] }, uid());
      if (members.some(m => m.id === uid())) l.self = z.self;
      l.mates = z.members.filter(m => m.by === m.id && m.id !== uid() && m.id !== (l.self || uid())).slice(0, 30).map(m => (m.links ? [m.id, m.name, m.links] : [m.id, m.name]));
      save();
    } catch (e) { crews.delete(l.code); console.warn(e); }
  }
  const recent = () => Promise.all(c.prefs.lobbies.filter(l => !l.gone && l.mates).slice(0, 4).map(crew));
  const shared = u => c.prefs.lobbies.filter(l => !l.gone && l.mates?.some(m => same(m[0], u)));

  const own = () => ({ ...statsOf(c.prefs.lobbies), ids: [...mineIds()].slice(0, 8) });

  // friend : chacun a dit oui. in : cette personne me demande. out : j'attends sa réponse. later : aucun de ses appareils n'a encore de profil.
  const inbox = u => asks.some(a => a.id === u);
  function state(u) {
    const all = ids(u);
    return all.some(x => inbox(x) && x in sent()) ? 'friend' : all.some(inbox) ? 'in' : all.some(x => x in sent()) ? 'out' : all.some(x => x in later()) ? 'later' : 'none';
  }
  const once = list => list.filter((a, i) => list.findIndex(b => same(a.id, b.id)) === i);
  const friends = () => once(asks.filter(a => a.id in sent()));
  // Un ami qui a changé de téléphone redemande avec son nouvel identifiant : ça reste une demande à accepter.
  const waiting = () => once(asks.filter(a => !(a.id in sent())));

  // Pseudo et photo d'un identifiant : sa carte, sinon sa fiche dans une soirée commune. Gardés cinq minutes.
  function face(u) {
    const k = faces.get(u);
    if (k && Date.now() - k.t < 300e3) return k.p;
    const p = (async () => {
      const card = await api().card(u).catch(e => { if (!denied(e)) throw e; return null; });
      if (card) return { id: u, name: clean(card.name, 20), pic: card.pic, real: true };
      const where = c.prefs.lobbies.find(l => !l.gone && l.mates?.some(m => m[0] === u || m[2]?.includes(u)))?.code;
      const m = where && await c.store().member(where, u).catch(() => null);
      return m ? { id: u, name: clean(m.name, 20), pic: m.pic, real: false } : null;
    })();
    faces.set(u, { t: Date.now(), p });
    p.then(x => { if (!x?.real) faces.delete(u); }, () => faces.delete(u));
    return p;
  }
  const facesOf = u => Promise.all(ids(u).filter(x => !mineIds().has(x)).map(x => face(x).then(f => f || { id: x })));
  // Le visage d'une personne : n'importe lequel de ses appareils qui a une photo.
  async function look(u) {
    const all = await facesOf(u), best = all.filter(f => f.name);
    return best.find(f => f.real && f.pic) || best.find(f => f.pic) || best.find(f => f.real) || best[0] || null;
  }
  // L'initiale tout de suite, la photo dès qu'elle arrive.
  function pic(u, m, cls) {
    const el = h('span', { class: 'face' }, avatar(m, cls));
    if (!m?.pic) look(u).then(x => { if (x?.pic) fill(el, avatar({ ...m, pic: x.pic }, cls)); }, () => {});
    return el;
  }
  // Où envoyer une demande : tous ses appareils connus qui ont un profil (real), et ceux qui n'en ont pas encore (miss).
  async function targets(u) {
    await Promise.all(shared(u).slice(0, 3).map(crew));
    const all = await facesOf(u);
    return { real: all.filter(f => f.real), miss: all.filter(f => !f.real).map(f => f.id) };
  }
  // Ses chiffres, depuis celui de ses appareils qui a servi en dernier.
  const figures = u => {
    const from = ids(u).filter(x => inbox(x) && x in sent()), key = from.join();
    const k = numbers.get(key);
    if (k && Date.now() - k.t < 120e3) return k.p;
    const last = s => s.days.at(-1)?.[0] || 0;
    const p = Promise.all(from.map(x => api().stats(x).then(readStats, () => null).then(s => { if (s?.ids.includes(x)) learn(s.ids.filter(y => y === x || !(y in sent()) || fold(sent()[y]) === fold(sent()[x]))); return s; })))
      .then(all => all.filter(Boolean).sort((a, b) => last(b) - last(a) || b.n - a.n)[0] || null);
    numbers.set(key, { t: Date.now(), p });
    p.then(s => { if (!s) numbers.delete(key); });
    return p;
  };

  // Invitations reçues d'un ami : elles s'affichent sur l'accueil.
  function hear() {
    if (!on() || stopInv || off || !api().watchInvites) return;
    stopInv = api().watchInvites(list => {
      const fresh = list.filter(x => !invites.some(o => o.id === x.id && o.code === x.code) && alive(x) && !joined(x.code));
      invites = list;
      // Soirée rejointe ou trop vieille : l'invitation n'a plus lieu d'être.
      for (const x of list) if (joined(x.code) || !alive(x)) api().unInvite(x.id, false).catch(() => {});
      for (const x of fresh) banner(pic(x.id, x), T('Invitation'), T`${x.name} t’invite à ${x.party}.`, () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); c.join(x.code); });
      paint();
    }, e => { stopInv = null; soft(e); if (!denied(e)) setTimeout(hear, 20000); });
  }
  const alive = x => Date.now() - x.at < LIVE_H;
  const joined = code => c.prefs.lobbies.some(l => l.code === code && !l.gone);
  // Une invitation par personne, même si elle a plusieurs appareils.
  const party = () => once(invites.filter(x => alive(x) && !joined(x.code) && !mineIds().has(x.id)));

  function listen() {
    if (!on() || stop || off) return;
    stop = api().watch(list => {
      asks = list.filter(a => !mineIds().has(a.id));
      const told = me().seen ||= [], fresh = asks.filter(a => !told.includes(a.id));
      for (const a of fresh) {
        const yes = a.id in sent();
        banner(pic(a.id, a), yes ? T('Demande acceptée') : T('Demande d’ami'), yes ? T`${a.name} est dans tes amis.` : T`${a.name} veut t’ajouter.`, () => { document.querySelectorAll('dialog[open]').forEach(x => x.close()); yes ? person(a.id, a) : open('friends'); });
      }
      const now = asks.map(a => a.id);
      if (fresh.length || now.length !== told.length) { me().seen = now; save(); }
      // Deux demandes peuvent venir de la même personne : les soirées récentes disent quels appareils vont ensemble.
      if (fresh.length) recent().then(paint);
      // L'autre a demandé entre-temps : ma demande en attente devient un oui.
      for (const a of asks) if (!(a.id in sent()) && ids(a.id).some(x => x in later())) send(a.id, a.name).then(() => forgetLater(a.id)).catch(() => {});
      paint();
    }, e => { stop = null; why(e); if (!denied(e)) setTimeout(listen, 15000); });
  }
  // Publie seulement ce qui a changé. Les chiffres restent ici tant qu'on n'a demandé ni accepté personne.
  async function sync() {
    if (!on() || off) return;
    const share = Object.keys(sent()).length > 0;
    const card = { name: c.prefs.pseudo, pic: c.prefs.me?.pic || null }, json = share ? JSON.stringify(own()) : '{}';
    const key = JSON.stringify([uid(), card.name, card.pic ? mark(card.pic) : '', json]);
    if (me().pub === key) return;
    await api().save(card, json);
    me().pub = key;
    save();
  }
  // Ma soirée en cours, celle que mes amis peuvent rejoindre. Rien si j'ai coupé le partage.
  function hereNow() {
    if (me().hideLive) return null;
    const l = c.prefs.lobbies.filter(x => !x.gone && !x.end && Date.now() - startOf(x) < LIVE_H).sort((a, b) => startOf(b) - startOf(a))[0];
    return l ? { code: l.code, party: l.name.slice(0, 40), at: startOf(l) } : null;
  }
  // Écrit seulement quand ça change, pour ne pas dépenser le quota à chaque ouverture.
  async function beacon() {
    if (!on() || off || !api().setLive) return;
    const x = hereNow(), key = x ? `${x.code}|${x.party}|${x.at}` : '';
    if (me().live === key) return;
    await api().setLive(x);
    me().live = key;
    save();
  }
  // Mes amis actuellement en soirée. Relu au plus toutes les trois minutes.
  function outNow() {
    if (!on() || off || !api().liveOf) return Promise.resolve([]);
    const people = friends().slice(0, 12), sig = people.map(a => a.id).join();
    // La liste d'amis arrive après l'écran : on refait la lecture dès qu'elle change.
    if (outRun && outSig === sig) return outRun;
    if (outs && outSig === sig && Date.now() - outAt < 180e3) return Promise.resolve(outs);
    outSig = sig;
    outRun = Promise.all(people.map(async a => {
      for (const x of ids(a.id).filter(i => i in sent()).slice(0, 2)) {
        const l = await api().liveOf(x).catch(() => null);
        if (l && Date.now() - l.at < LIVE_H && !joined(l.code)) return { id: a.id, name: a.name, ...l };
      }
      return null;
    })).then(found => {
      const seen = new Set();
      outs = found.filter(x => x && !seen.has(x.code + x.id) && seen.add(x.code + x.id));
      outAt = Date.now();
      outRun = null;
      for (const x of outs) look(x.id).then(f => { if (f?.name) x.name = f.name; }, () => {});
      return outs;
    }, e => { outRun = null; outSig = null; throw e; });
    return outRun;
  }
  function forgetLater(u) { for (const x of ids(u)) delete later()[x]; save(); }
  async function send(u, name) {
    // Mes chiffres d'abord : l'autre les trouve dès qu'il devient mon ami.
    const had = u in sent();
    sent()[u] = name;
    try {
      await sync();
      try { await api().ask(u, c.prefs.pseudo); } catch (e) {
        // Ma carte a pu disparaître de la base : on la remet, puis on retente une fois.
        if (!denied(e)) throw e;
        delete me().pub;
        await sync();
        await api().ask(u, c.prefs.pseudo);
      }
    } catch (e) { if (!had) delete sent()[u]; throw e; }
    delete later()[u];
    numbers.clear();
    save();
    paint();
  }
  // Envoie à tous ses appareils. Ceux sans profil sont gardés pour plus tard. Rend le nombre d'envois.
  async function reach(u, name) {
    const t = await targets(u);
    for (const f of t.real) if (!(f.id in sent())) await send(f.id, f.name || name);
    for (const x of ids(u)) delete later()[x];
    for (const x of t.miss) if (x !== u || !t.real.length) later()[x] = name;
    save();
    paint();
    return t.real.length;
  }
  // À l'ouverture : demandes gardées, et demandes sans réponse à quelqu'un qui a changé d'appareil entre-temps.
  async function retry() {
    const todo = once(Object.entries({ ...sent(), ...later() }).map(([id, name]) => ({ id, name })).filter(x => ['out', 'later'].includes(state(x.id))));
    for (const x of todo.slice(0, 15)) await reach(x.id, x.name).catch(e => console.warn(e));
  }
  const quiet = () => { try { listen(); hear(); } catch (e) { why(e); } return sync().catch(why).then(() => beacon().catch(soft)); };
  // L'identifiant a changé (navigateur nettoyé) : les demandes faites sous l'ancien sont à refaire.
  function moved() {
    if (me().uid && me().uid !== uid()) {
      me().was = [...new Set([...(me().was || []), me().uid])].slice(-6);
      me().later = { ...sent(), ...later() };
      me().sent = {};
      me().seen = [];
      delete me().pub;
      me().uid = uid();
      save();
    } else me().uid = uid();
  }
  const start = () => { moved(); return quiet().then(() => { if (on() && !off) return check().then(retry); }).then(paint); };

  async function ready() {
    if (on()) { await sync(); return true; }
    if (!c.prefs.pseudo) { toast(T('Choisis d’abord ton pseudo.')); c.edit(); return false; }
    Object.assign(me(), { off: false, at: Date.now() });
    delete me().pub;
    await sync();
    listen();
    return true;
  }
  async function add(u, name, links = []) {
    learn([u, ...links]);
    try {
      if (!await ready()) return;
      const asking = ids(u).filter(x => inbox(x) && !(x in sent()));
      if (asking.length) {
        for (const x of asking) await send(x, name);
        forgetLater(u);
        return toast(T`${name} est dans tes amis.`);
      }
      if (await reach(u, name)) toast(T`Demande envoyée à ${name}.`);
      else toast(T`Demande gardée : ${name} n’a pas encore ouvert la nouvelle version.`);
    } catch (e) { toast(denied(e) && !off ? T('Ça n’a pas marché. Réessaie.') : why(e)); }
  }
  async function drop(u, text) {
    try { for (const x of ids(u)) if (x in sent() || inbox(x)) await api().drop(x); } catch (e) { return toast(why(e)); }
    for (const x of ids(u)) { delete sent()[x]; delete later()[x]; }
    numbers.clear();
    save();
    paint();
    toast(text);
  }
  // Une demande refusée disparaît chez l'autre : on cesse alors de l'attendre.
  async function check() {
    const gone = (await Promise.all(Object.keys(sent()).slice(0, 60).map(u => api().asked(u).then(x => (x ? null : u), () => null)))).filter(Boolean);
    if (!gone.length) return;
    // Refusé ou retiré sur un de ses appareils : ça vaut pour tous, sinon la demande repartirait seule.
    for (const u of gone) for (const x of ids(u)) {
      if (x in sent() && !gone.includes(x)) await api().drop(x).catch(e => console.warn(e));
      delete sent()[x];
      delete later()[x];
    }
    numbers.clear();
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
        l.mates ||= unite({ members: x.members, drinks: [], foods: [], messages: [] }, uid()).members.filter(m => m.by === m.id && m.id !== uid() && m.id !== self).slice(0, 30).map(m => (m.links ? [m.id, m.name, m.links] : [m.id, m.name]));
        l.d ||= details(self, x.drinks, x.foods.filter(f => f.icon === '🚽'), 0, 0, new Map((l.top || []).map(([, e], i) => [i, e]).concat([[self, l.me]])));
      } catch (e) { console.warn(e); break; }
    }
    filling = false;
    save();
    done();
  }

  // Petit bouton au bout d'une ligne : agit tout de suite, sans ouvrir la fiche.
  const press = run => e => { const b = e.currentTarget; b.disabled = true; b.textContent = '…'; run().finally(paint); };
  const quick = (u, m) => h('button', { class: 'btn slim quick', onclick: press(() => add(u, m.name)) }, state(u) === 'in' ? T('Accepter') : T('Demander'));

  const buttons = (u, name, st = state(u)) => st === 'friend' ? h('button', { class: 'link', onclick: () => ask(T`Retirer ${name} de tes amis\u00a0?`, T('Vous ne verrez plus vos chiffres. Vous pourrez vous redemander en ami.'), T('Retirer'), () => drop(u, T`${name} n’est plus dans tes amis.`)) }, T('Retirer de mes amis'))
    : st === 'in' ? h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => drop(u, T('Demande refusée.')) }, T('Refuser')), h('button', { class: 'btn', onclick: press(() => add(u, name)) }, T('Accepter')))
    : st === 'none' ? h('button', { class: 'btn', onclick: press(() => add(u, name)) }, T('Demander en ami'))
    : [st === 'later' && h('button', { class: 'btn', onclick: invite }, T('Lui envoyer mon lien')), h('button', { class: 'btn ghost', onclick: () => drop(u, T('Demande annulée.')) }, T('Annuler ma demande'))];
  const together = u => c.prefs.lobbies.filter(l => l.mates?.some(m => same(m[0], u))).length;
  const met = u => { const n = together(u); return n > 0 && nb(n, T('soirée ensemble'), T('soirées ensemble')); };

  // Sur iPhone, un lien s'ouvre dans Safari et non dans l'appli installée : la demande partirait du mauvais profil.
  const astray = u => /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone && h('div', { class: 'card' }, h('p', {}, T('Tu as l’appli sur ton écran d’accueil\u00a0? Fais la demande depuis là-bas : copie ce lien, puis Amis, « Ajouter par QR code ou lien », Coller.')),
    h('button', { class: 'btn ghost', onclick: () => copy(c.url() + '#ami=' + u) }, T('Copier le lien pour l’appli')));
  const copy = t => navigator.clipboard.writeText(t).then(() => toast(T('Lien copié.')), () => toast(T('Copie impossible. Fais scanner le code.')));
  function person(u, m = {}, byLink) {
    if (mineIds().has(u)) return open();
    learn([u, ...(m.links || [])]);
    const box = h('div', { class: 'me-box' }), d = sheet(m.name || T('Profil'), box);
    let known = null;
    const draw = async () => {
      const st = off ? 'off' : state(u);
      if (box.st === st) return;
      box.st = st;
      if (off) return fill(box, blocked());
      if (!known) fill(box, h('div', { class: 'cover-row' }, avatar(m, 'big'), h('p', { class: 'muted grow' }, T('Ouverture du profil…'))));
      let s = null;
      try {
        if (!known) { await targets(u); known = await look(u) || {}; }
        if (state(u) === 'friend') s = await figures(u);
      } catch (e) { const t = why(e); if (off) return; box.st = null; return fill(box, h('p', { class: 'note' }, t)); }
      const now = state(u), name = known.name || m.name || T('Cette personne');
      if (now !== st) { box.st = null; return draw(); }
      d.querySelector('h2').textContent = name;
      fill(box,
        h('div', { class: 'cover-row' }, avatar({ name, pic: known.pic || m.pic }, 'big'), h('p', { class: 'grow' },
          { friend: T('Vous êtes amis.'), in: T`${name} te demande en ami.`, out: T('Demande envoyée. Dès que c’est accepté, ses stats s’affichent ici.'), later: T`${name} n’a pas encore ouvert la nouvelle version. Ta demande partira quand ce sera fait.`, none: T('Vous n’êtes pas encore amis.') }[now],
          h('small', {}, [met(u), now === 'none' && T('Entre amis, vous voyez vos stats')].filter(Boolean).join(' · ')))),
        now !== 'friend' && [byLink && now === 'none' && astray(u), buttons(u, name, now)],
        now === 'friend' && (s ? statsView(s, { mine: own(), name }) : h('p', { class: 'empty' }, T`Les stats de ${name} arrivent quand son appli s’ouvre.`)),
        now === 'friend' && buttons(u, name, now));
    };
    live(box, draw);
  }

  // Inviter ses amis à une soirée : l'invitation s'affiche sur leur accueil.
  function pickFriends(code, name) {
    const box = h('div', { class: 'me-box' }), party = String(name || '').slice(0, 40);
    const d = sheet(T('Inviter mes amis'), box);
    const draw = () => {
      const list = friends();
      if (off) return fill(box, blocked());
      if (!on()) return fill(box, h('p', { class: 'empty' }, T('Réactive ton profil pour inviter tes amis.')));
      if (!list.length) return fill(box, h('p', { class: 'empty' }, T('Tu n’as pas encore d’amis dans l’appli. Ajoute-les par QR code ou lien, puis invite-les d’ici.')),
        h('button', { class: 'btn', onclick: () => { d.close(); invite(); } }, T('Ajouter un ami')));
      fill(box, h('p', { class: 'muted' }, T('Ils verront l’invitation sur leur accueil, avec un bouton pour rejoindre.')),
        h('ul', { class: 'list' }, list.map(a => {
          const done = (me().gave ||= {})[a.id] === code;
          const b = h('button', { class: 'btn slim quick' + (done ? ' ghost' : ''), disabled: done, onclick: async () => {
            b.disabled = true;
            b.textContent = '…';
            try {
              for (const x of ids(a.id).filter(i => i in sent()).slice(0, 3)) await api().invite(x, { name: c.prefs.pseudo, code, party });
              me().gave[a.id] = code;
              save();
              toast(T`${a.name} est invité.`);
            } catch (e) { toast(soft(e)); }
            draw();
          } }, done ? T('Invité ✓') : T('Inviter'));
          return line(a.id, a, met(a.id) || undefined, b);
        })));
    };
    live(box, draw);
  }
  // L'invitation disparaît dès qu'on a rejoint, ou qu'on l'écarte.
  async function forget(u, code) {
    invites = invites.filter(x => !(x.id === u && x.code === code));
    paint();
    try { await api().unInvite(u, false); } catch (e) { console.warn(e); }
  }
  // Ce que l'accueil montre : les invitations reçues, et les amis déjà en soirée.
  function outBox() {
    const el = h('div', {});
    const draw = () => {
      const inv = party();
      const go = (code, joinIt) => () => (joinIt ? c.join(code) : c.open(code));
      const rows = [
        ...inv.map(x => h('li', {}, h('div', { class: 'item duo invited' },
          h('button', { onclick: go(x.code, true) }, pic(x.id, x),
            h('span', { class: 'grow' }, h('b', {}, x.party), h('small', {}, T`${x.name} t’invite`))),
          h('div', { class: 'row' },
            h('button', { class: 'btn slim ghost', 'aria-label': T`Écarter l’invitation de ${x.name}`, onclick: () => forget(x.id, x.code) }, T('Non')),
            h('button', { class: 'btn slim', onclick: go(x.code, true) }, T('Rejoindre')))))),
        ...(outs || []).filter(x => !inv.some(i => i.code === x.code)).map(x => h('li', {}, h('div', { class: 'item duo' },
          h('button', { onclick: go(x.code, true) }, pic(x.id, x),
            h('span', { class: 'grow' }, h('b', {}, x.party), h('small', {}, T`${x.name} y est en ce moment`))),
          h('button', { class: 'btn slim quick ghost', onclick: go(x.code, true) }, T('Rejoindre'))))),
      ];
      const title = inv.length ? (many(inv.length) ? T('On t’invite') : T('Tu es invité')) : T('Tes amis sortent');
      fill(el, rows.length > 0 && h('section', {}, h('h2', { class: 'sec' }, title), h('ul', { class: 'list' }, rows)));
      el.hidden = !rows.length;
    };
    // Relu à chaque repeinte : les amis, puis leurs soirées, arrivent l'un après l'autre.
    const look_ = () => outNow().then(() => { if (el.isConnected) draw(); }, () => {});
    draw();
    // L'écran pose cet élément après l'avoir demandé : on s'inscrit une fois qu'il y est.
    queueMicrotask(() => live(el, () => { look_(); draw(); }));
    return el;
  }

  const url = () => c.url() + '#ami=' + uid();
  async function invite() {
    try { if (!await ready()) return; } catch (e) { return toast(why(e)); }
    const inp = h('input', { id: 'ami-url', autocomplete: 'off', spellcheck: 'false', placeholder: T('Colle son lien ici'), 'aria-label': T('Lien reçu') });
    const take = t => { const u = /#ami=([\w-]{1,128})/.exec(t)?.[1]; if (!u) return false; d.close(); person(u); return true; };
    inp.addEventListener('input', () => take(inp.value));
    const d = sheet(T('Ajouter un ami'),
      h('p', { class: 'muted' }, T('Fais scanner ou envoie ce lien : il ouvre ton profil avec le bouton pour te demander en ami.')), c.qr(url()),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: () => copy(url()) }, T('Copier le lien')),
        navigator.share && h('button', { class: 'btn', onclick: () => navigator.share({ title: 'EP Tracker', text: T`Ajoute ${c.prefs.pseudo || 'moi'} en ami`, url: url() }).catch(() => {}) }, T('Envoyer'))),
      h('h3', {}, T('On t’a envoyé un lien\u00a0?')), h('div', { class: 'join' }, inp, h('button', { class: 'btn ghost', onclick: () => (navigator.clipboard?.readText ? navigator.clipboard.readText().then(t => take(t) || toast(T('Ce n’est pas un lien d’ami.')), () => inp.focus()) : inp.focus()) }, T('Coller'))));
  }
  // Règles publiées trop anciennes : seule cette partie s'arrête.
  const blocked = () => [h('p', { class: 'note' }, c.oldRules), h('a', { class: 'btn ghost', href: 'regles.html', target: '_blank', rel: 'noopener' }, T('Voir les règles à publier')),
    h('button', { class: 'btn ghost', onclick: () => { off = false; faces.clear(); paint(); start(); } }, T('C’est fait, réessayer'))];

  const line = (u, m, small, right) => h('li', {}, h('div', { class: 'item duo' }, h('button', { onclick: () => person(u, m) }, pic(u, m), h('span', { class: 'grow' }, h('b', {}, m.name), small && h('small', {}, small)), !right && icon('chev')), right));

  function friendsView(box) {
    const list = friends(), wait = waiting(), rank = h('div', { class: 'me-box' }), got = new Map();
    const drawRank = () => {
      const [, , of, show] = SORTS.find(s => s[0] === sortBy);
      const all = [{ me: true, name: c.prefs.pseudo || T('Toi'), pic: c.prefs.me?.pic, s: own() }, ...list.map(a => ({ u: a.id, name: a.name, ...got.get(a.id) }))];
      all.sort((a, b) => (b.s ? of(b.s) : -1) - (a.s ? of(a.s) : -1) || a.name.localeCompare(b.name, 'fr'));
      fill(rank,
        h('div', { class: 'seg', role: 'group', 'aria-label': T('Classer mes amis par') }, SORTS.map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(id === sortBy), onclick: () => { sortBy = id; drawRank(); } }, t))),
        h('ol', { class: 'list' }, all.map(p => {
          const i = p.s ? all.findIndex(q => q.s && of(q.s) === of(p.s)) : -1;
          return h('li', {}, h('button', { class: 'item' + (p.me ? ' me' : ''), onclick: () => (p.me ? show_('stats') : person(p.u, p)) },
            h('span', { class: 'medal' }, i < 0 ? '–' : of(p.s) > 0 && ['🥇', '🥈', '🥉'][i] || i + 1), p.me ? avatar(p) : pic(p.u, p),
            h('span', { class: 'grow' }, h('b', {}, p.name, p.me && h('em', {}, T('toi'))), h('small', {}, p.s ? nb(p.s.n, T('soirée'), T('soirées')) : p.none ? T('Stats pas encore reçues') : T('Chargement…'))),
            p.s && h('span', { class: 'val' }, h('b', {}, show(of(p.s))))));
        })));
    };
    const show_ = t => box.closest('dialog')?.show_?.(t);
    if (list.length) {
      drawRank();
      for (const a of list) Promise.all([look(a.id).catch(() => null), figures(a.id)]).then(([x, s]) => { got.set(a.id, { name: x?.name || a.name, pic: x?.pic, s, none: !s }); if (rank.isConnected) drawRank(); });
    }

    // Demandes sans réponse : une ligne chacune, avec où ça en est.
    const mine = mineIds(), out = once(Object.entries({ ...sent(), ...later() }).map(([id, name]) => ({ id, name })).filter(x => ['out', 'later'].includes(state(x.id))));
    // Les gens croisés en soirée, du plus au moins souvent, une seule fois même s'ils ont changé d'appareil.
    const people = [];
    for (const l of c.prefs.lobbies) for (const [id, name] of l.mates || []) if (!ids(id).some(x => mine.has(x)) && state(id) === 'none' && !people.some(p => same(p.id, id))) people.push({ id, name, n: together(id) });
    people.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr'));
    const q = h('input', { type: 'search', id: 'mate-q', autocomplete: 'off', enterkeyhint: 'search', placeholder: T('Chercher un prénom'), 'aria-label': T('Chercher parmi les gens croisés'), value: typed }), found = h('ul', { class: 'list' });
    const drawPeople = () => {
      const w = fold(q.value), hits = people.filter(p => !w || (' ' + fold(p.name)).includes(' ' + w));
      fill(found, hits.slice(0, 40).map(p => line(p.id, p, met(p.id), quick(p.id, p))), !hits.length && h('li', { class: 'muted center' }, T`Personne pour « ${q.value.trim()} ».`));
    };
    q.addEventListener('input', () => { typed = q.value; drawPeople(); });
    if (people.length) drawPeople();

    fill(box,
      wait.length > 0 && h('section', { class: 'card asks' }, h('h3', {}, many(wait.length) ? T`${wait.length} demandes reçues` : T('Demande reçue')),
        wait.map(a => h('div', { class: 'ask' }, h('div', { class: 'cover-row' }, pic(a.id, a), h('p', { class: 'grow' }, h('b', {}, a.name), h('small', {}, state(a.id) === 'friend' ? T('Déjà ton ami, sur un nouvel appareil') : met(a.id) || T('Par ton lien')))), buttons(a.id, a.name, 'in')))),
      list.length > 0 && rank,
      people.length > 0 && h('section', {}, h('h3', {}, T('Croisés en soirée')), !list.length && !wait.length && h('p', { class: 'muted' }, T('Entre amis, vous comparez vos stats.')), people.length > 6 && h('div', { class: 'searchbox' }, icon('search'), q), found),
      out.length > 0 && h('section', {}, h('h3', {}, T('En attente')), h('ul', { class: 'list' }, out.map(p => line(p.id, p, state(p.id) === 'later' ? T('Pas encore sur la nouvelle version') : T('N’a pas encore répondu'))))),
      !list.length && !wait.length && !people.length && !out.length && h('p', { class: 'empty' }, T('Les gens de tes soirées apparaîtront ici. En attendant, envoie ton lien à un ami.')),
      h('button', { class: 'btn' + (people.length || list.length ? ' ghost' : ''), onclick: invite }, T('Ajouter par QR code ou lien')));
  }

  // pause : on reviendra (changement de compte), ce n'est pas une suppression voulue.
  async function wipe(pause) {
    await api().wipe(Object.keys(sent()));
    await api().setLive?.(null).catch(() => {});
    stop?.();
    stopInv?.();
    stop = stopInv = null;
    asks = [];
    invites = [];
    outs = null;
    delete me().live;
    numbers.clear();
    c.prefs.social = pause ? {} : { off: true, at: Date.now() };
    save();
  }

  function accountView(box) {
    const seen = !me().hideLive;
    fill(box, h('button', { class: 'btn ghost', onclick: () => c.edit() }, T('Modifier mon pseudo et ma photo')), c.account(),
      on() && h('div', { class: 'card' }, h('h3', {}, T('Quand je suis en soirée')),
        h('p', { class: 'muted' }, seen ? T('Tes amis voient que tu es en soirée et peuvent la rejoindre.') : T('Personne ne voit que tu es en soirée. Tu peux toujours inviter qui tu veux.')),
        h('button', { class: 'btn ghost', onclick: async () => { me().hideLive = seen; save(); let bad = null; try { await beacon(); } catch (e) { bad = soft(e); } paint(); toast(bad || (seen ? T('Tes soirées ne sont plus visibles.') : T('Tes amis verront tes soirées en cours.'))); } },
          seen ? T('Ne plus le montrer') : T('Le montrer à mes amis'))),
      h('div', { class: 'card' }, h('h3', {}, T('Qui voit quoi')), h('ul', { class: 'plain' },
        h('li', {}, h('b', {}, T('Les gens de tes soirées')), T(' : ton pseudo et ta photo.')),
        h('li', {}, h('b', {}, T('Tes amis')), T(' : tes soirées, EP, verres, pipis, choppes et défis, sans aucun nom.')),
        h('li', {}, h('b', {}, T('Tes amis, pendant une soirée en cours')), T(' : son nom et son code, pour qu’ils puissent te rejoindre.')),
        h('li', {}, h('b', {}, T('Personne')), T(' : ton âge, ton poids, tes lieux et le nom de tes soirées ne sont pas dans ce profil.')))),
      on() ? h('button', { class: 'link', onclick: () => ask(T('Supprimer mon profil\u00a0?'), T('Ton profil, tes chiffres publiés et tes amis seront effacés. Tes soirées et tes stats restent sur ce téléphone.'), T('Supprimer'), async () => {
        try { await wipe(); } catch (e) { return toast(why(e)); }
        paint();
        toast(T('Profil supprimé.'));
      }) }, T('Supprimer mon profil'))
        : h('button', { class: 'btn ghost', onclick: async () => { try { if (await ready()) { paint(); toast(T('Ton profil est de nouveau visible.')); } } catch (e) { toast(why(e)); } } }, T('Réactiver mon profil')));
  }

  function open(first) {
    typed = '';
    tab = first || (waiting().length ? 'friends' : 'stats');
    const seg = h('div', { class: 'seg' }), face_ = h('div', {}), box = h('div', { class: 'me-box' });
    const d = sheet(T('Mon profil'), face_, seg, box);
    d.classList.add('tall');
    const draw = () => {
      const n = off ? 0 : waiting().length;
      fill(face_, h('button', { class: 'cover-row wide', 'aria-label': T('Modifier mon pseudo et ma photo'), onclick: () => c.edit() }, avatar({ name: c.prefs.pseudo || '?', pic: c.prefs.me?.pic }, 'mid'), h('b', { class: 'grow' }, c.prefs.pseudo || T('Sans pseudo')), icon('pen')));
      fill(seg, [['stats', T('Stats')], ['friends', T('Amis')], ['account', T('Compte')]].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(id === tab), onclick: () => d.show_(id) }, t, id === 'friends' && n > 0 && h('span', { class: 'n-badge' }, n))));
      if (tab === 'friends') off ? fill(box, blocked()) : on() || !c.prefs.pseudo ? friendsView(box) : fill(box, h('p', {}, T('Ton profil est supprimé. Réactive-le pour retrouver des amis.')), h('button', { class: 'btn', onclick: () => ready().then(paint, e => toast(why(e))) }, T('Réactiver mon profil')));
      else if (tab === 'account') accountView(box);
      else if (box.sig !== (box.sig = JSON.stringify(own())) || box.tab !== tab) fill(box, statsView(own(), { self: true, parties: c.prefs.lobbies, open: c.open }));
      box.tab = tab;
    };
    d.show_ = id => { tab = id; draw(); d.scrollTo(0, 0); };
    live(box, draw);
    complete(() => { paint(); sync().catch(() => {}); });
    if (on() && !off) recent().then(() => { paint(); return start(); });
  }

  // Dans la fiche d'une soirée : demander sans changer d'écran.
  function inParty(u, m) {
    learn([u, ...(m.links || [])]);
    const el = h('div', { class: 'me-box' });
    return live(el, () => {
      const st = state(u);
      fill(el, st === 'none' && !off ? h('button', { class: 'btn ghost', onclick: press(() => add(u, m.name)) }, T('Demander en ami'))
        : st === 'in' ? h('button', { class: 'btn', onclick: press(() => add(u, m.name)) }, T('Accepter sa demande d’ami'))
        : h('button', { class: 'btn ghost', onclick: () => person(u, m) }, st === 'friend' ? T('Ami ✓ Voir ses stats') : st === 'later' ? T('Demande d’ami gardée ✓') : T('Demande d’ami envoyée ✓')));
    });
  }

  return {
    start, sync: quiet, repaint: paint, open, person, wipe, inParty, active: () => on() && asks.length + Object.keys(sent()).length > 0,
    // Inviter ses amis, et voir ceux qui sont déjà sortis.
    pickFriends, outBox, beacon: () => beacon().catch(e => console.warn(e)),
    // Transfert vers un autre appareil : qui redemander là-bas.
    circle: () => ({ ...later(), ...sent() }),
    rejoin(list, was) { me().was = [...new Set([...(me().was || []), ...was])].filter(x => x !== uid()).slice(-6); for (const [u, n] of Object.entries(list)) if (!(u in sent()) && !mineIds().has(u)) later()[u] = n; save(); },
    waiting: () => (off ? 0 : waiting().length), friends: () => friends().length,
    summary: () => { const s = own(); return s.n > 0 && tiles(s); },
  };
}
