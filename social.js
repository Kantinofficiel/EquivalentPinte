// Profil en dehors des soirées : mes chiffres, ceux de mes amis, les demandes d'amis.
// Les chiffres viennent de l'historique de ce téléphone. Rien n'est publié tant que le profil n'est pas activé.
import { h, fill, sheet, toast, ask, avatar, icon, banner } from './ui.js';
import { fmt1, clean } from './logic.js';

const nb = (n, one, many) => `${n}\u00a0${n > 1 ? many : one}`;
const pos = x => (Number.isFinite(x) && x > 0 ? x : 0);
const startOf = l => l.start || l.at;
const dayMonth = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' });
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
    days: list.slice(-LAST).map(l => [startOf(l), r1(l.me)]),
    k: full.length, g: sum('g'), v: sum('v'), p: sum('p'), b: sum('b'), w: sum('w'), one: full.filter(l => l.d.r === 1 && l.me > 0 && l.n > 1).length,
    fav: Object.entries(fav).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
  };
}
// Ce qui arrive d'un autre téléphone est relu champ par champ.
export function readStats(json) {
  let s;
  try { s = JSON.parse(json); } catch { return null; }
  if (!s || typeof s !== 'object') return null;
  const out = Object.fromEntries(['n', 'ep', 'best', 'bestAt', 'k', 'g', 'v', 'p', 'b', 'w', 'one'].map(k => [k, pos(s[k])]));
  out.fav = clean(typeof s.fav === 'string' ? s.fav : '', 40);
  out.days = (Array.isArray(s.days) ? s.days : []).filter(d => Array.isArray(d) && pos(d[0]) && d[0] < 8e15 && Number.isFinite(d[1])).slice(-LAST).map(([t, e]) => [t, pos(e)]);
  return out;
}
const avgOf = s => (s?.n ? s.ep / s.n : 0);

export const tiles = s => h('div', { class: 'keys four-k' },
  [[s.n, s.n > 1 ? 'soirées' : 'soirée'], [fmt1(avgOf(s)), 'EP/soirée'], [fmt1(s.ep), 'EP en tout'], [fmt1(s.best), 'EP, record']]
    .map(([v, t]) => h('p', {}, h('b', {}, v), h('small', {}, t))));

function statsView(s, self) {
  if (!s?.n) return h('p', { class: 'empty' }, self ? 'Tes chiffres arrivent après ta première soirée.' : 'Aucune soirée pour l’instant.');
  const top = Math.max(...s.days.map(d => d[1]), 0.1);
  const line = (t, v) => h('li', {}, h('span', {}, t), h('b', {}, v));
  return h('div', { class: 'me-stats' }, tiles(s),
    s.days.length > 1 && h('div', { class: 'card' }, h('h3', {}, `${self ? 'Tes' : 'Ses'} EP ` + (s.n > s.days.length ? `sur les ${s.days.length} dernières soirées` : 'par soirée')),
      h('div', { class: 'bars', role: 'img', 'aria-label': 'EP par soirée : ' + s.days.map(([t, e]) => `${dayMonth(t)}, ${fmt1(e)}`).join(' ; ') },
        s.days.map(([t, e]) => h('div', { class: e === top ? 'max' : null }, h('small', {}, fmt1(e)), h('i', { style: { height: Math.max(e / top * 100, 1) + 'px' } }), h('small', {}, dayMonth(t)))))),
    s.k > 0 && h('div', { class: 'card' }, h('h3', {}, 'En détail'), h('ul', { class: 'facts' },
      line('Verres notés', s.g), line('Bu en tout', fmt1(s.v / 100) + '\u00a0L'), s.fav && line('Boisson préférée', s.fav),
      line('Pipis', s.p), line('Choppes', s.b), line('Défis gagnés', s.w), line('Fois en tête du classement', s.one)),
      s.k < s.n && h('p', { class: 'muted' }, `Compté sur ${nb(s.k, 'soirée', 'soirées')} sur ${s.n}.` + (self ? ' Ouvre les autres depuis l’historique pour les ajouter.' : ''))));
}

const SORTS = [
  ['avg', 'Moyenne', avgOf, v => fmt1(v) + '\u00a0EP'], ['n', 'Soirées', s => s.n, v => String(v)],
  ['ep', 'Total', s => s.ep, v => fmt1(v) + '\u00a0EP'], ['best', 'Record', s => s.best, v => fmt1(v) + '\u00a0EP'],
];

// c : store(), prefs, savePrefs(), changed() (une demande arrive ou part), url(), qr(url), account(), oldRules
export function socialUI(c) {
  const me = () => c.prefs.social ||= {}, on = () => !!me().on, api = () => c.store().social, uid = () => c.store().uid;
  let asks = [], stop = null, off = false, sortBy = 'avg', known = new Map(), seen = new Map(), painters = [];
  const own = () => statsOf(c.prefs.lobbies);
  const why = e => {
    console.warn(e);
    const m = String(e?.code || e?.message || e);
    if (m.includes('permission-denied')) { if (!off) { off = true; paint(); } return c.oldRules; }
    return m.includes('unavailable') || m.includes('network') || m.includes('offline') ? 'Pas de réseau. Réessaie dès que ça capte.' : 'Ça n’a pas marché. Réessaie.';
  };
  const paint = () => { painters = painters.filter(([el]) => el.isConnected); painters.forEach(([, f]) => f()); c.changed(); };
  const live = (el, f) => { painters.push([el, f]); f(); };
  const save = () => c.savePrefs();
  const sent = () => (me().sent ||= {});
  // friend : chacun a dit oui. in : cette personne me demande. out : j'attends sa réponse.
  const state = u => { const i = asks.some(a => a.id === u), o = u in sent(); return i && o ? 'friend' : i ? 'in' : o ? 'out' : 'none'; };
  const friends = () => asks.filter(a => state(a.id) === 'friend');
  const waiting = () => asks.filter(a => state(a.id) === 'in');

  function listen() {
    if (!on() || stop) return;
    stop = api().watch(list => {
      asks = list.filter(a => a.id !== uid());
      const told = me().seen ||= [], fresh = asks.filter(a => !told.includes(a.id));
      for (const a of fresh) {
        const yes = state(a.id) === 'friend';
        banner(avatar(a), yes ? 'Demande acceptée' : 'Demande d’ami', yes ? `${a.name} est dans tes amis.` : `${a.name} veut t’ajouter.`, () => { document.querySelectorAll('dialog[open]').forEach(x => x.close()); person(a.id, a); });
      }
      const ids = asks.map(a => a.id);
      if (fresh.length || ids.length !== told.length) { me().seen = ids; save(); }
      paint();
    }, e => { stop = null; why(e); });
  }
  // Publie seulement ce qui a changé.
  async function sync() {
    if (!on() || off) return;
    const card = { name: c.prefs.pseudo || 'Anonyme', pic: c.prefs.me?.pic || null }, json = JSON.stringify(own());
    const key = JSON.stringify([card.name, card.pic?.length || 0, card.pic?.slice(-24) || '', json]);
    if (me().pub === key) return;
    await api().save(card, json);
    me().pub = key;
    save();
  }
  const quiet = () => { listen(); sync().catch(why); };

  function activate(then) {
    const name = h('input', { id: 'so-name', maxlength: 20, autocomplete: 'nickname', value: c.prefs.pseudo || '' }), go = h('button', { class: 'btn' }, 'Activer mon profil');
    const d = sheet('Activer mon profil', h('form', { onsubmit: async e => {
      e.preventDefault();
      const n = clean(name.value, 20);
      if (!n) { toast('Choisis d’abord ton pseudo.'); return name.focus(); }
      go.disabled = true;
      c.prefs.pseudo = n;
      me().on = true;
      me().at = Date.now();
      delete me().pub;
      try { await sync(); } catch (err) { me().on = false; save(); toast(why(err)); go.disabled = false; return; }
      save();
      d.close();
      listen();
      paint();
      toast('Ton profil est activé.');
      then?.();
    } },
      h('p', {}, 'Les gens de tes soirées pourront voir ton pseudo et ta photo, et te demander en ami.'),
      h('p', {}, 'Seuls tes amis verront tes chiffres : soirées, EP, verres, pipis, choppes, défis.'),
      h('p', { class: 'muted' }, 'Ton âge, ton poids, tes lieux et le nom de tes soirées ne sont pas dans ce profil.'),
      h('div', { class: 'f' }, h('label', { for: 'so-name' }, 'Pseudo'), name), go));
  }

  async function add(u, name) {
    if (!on()) return activate(() => add(u, name));
    const was = state(u);
    try { await api().ask(u, c.prefs.pseudo || 'Anonyme'); } catch (e) { return toast(why(e)); }
    sent()[u] = name;
    known.delete(u);
    save();
    paint();
    toast(was === 'in' ? `${name} est dans tes amis.` : 'Demande envoyée.');
  }
  async function drop(u, text) {
    try { await api().drop(u); } catch (e) { return toast(why(e)); }
    delete sent()[u];
    known.delete(u);
    save();
    paint();
    toast(text);
  }
  // Une demande refusée disparaît chez l'autre : on cesse alors de l'attendre.
  async function check() {
    const gone = (await Promise.all(Object.keys(sent()).slice(0, 60).map(u => api().asked(u).then(x => (x ? null : u), () => null)))).filter(Boolean);
    if (!gone.length) return;
    gone.forEach(u => { delete sent()[u]; known.delete(u); });
    save();
    paint();
  }
  // Carte et chiffres d'un ami, gardés deux minutes pour ne pas relire la base sans arrêt.
  function look(u) {
    const k = known.get(u);
    if (k && Date.now() - k.t < 120e3) return k.p;
    // Sans être amis, la base refuserait les chiffres : on ne les demande pas, et on ne garde pas cette réponse.
    const yes = state(u) === 'friend';
    const p = Promise.all([api().card(u), yes ? api().stats(u).then(readStats, () => null) : null]).then(([card, stats]) => { if (!stats) known.delete(u); return { card, stats }; });
    if (yes) known.set(u, { t: Date.now(), p });
    p.catch(() => known.delete(u));
    return p;
  }

  const buttons = (u, name, st = state(u)) => st === 'friend' ? h('button', { class: 'btn ghost', onclick: () => ask(`Retirer ${name} de tes amis\u00a0?`, 'Vous ne verrez plus vos chiffres. Vous pourrez vous redemander en ami.', 'Retirer', () => drop(u, `${name} n’est plus dans tes amis.`)) }, 'Retirer de mes amis')
    : st === 'in' ? h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => drop(u, 'Demande refusée.') }, 'Refuser'), h('button', { class: 'btn', onclick: () => add(u, name) }, 'Accepter'))
    : st === 'out' ? h('button', { class: 'btn ghost', onclick: () => drop(u, 'Demande annulée.') }, 'Annuler ma demande')
    : h('button', { class: 'btn', onclick: () => add(u, name) }, 'Demander en ami');

  function person(u, m = {}) {
    if (u === uid()) return open();
    const box = h('div', { class: 'me-box' });
    const d = sheet(m.name || 'Profil', box);
    const draw = async () => {
      const st = off ? 'off' : state(u);
      if (box.st === st) return;
      box.st = st;
      if (off) return fill(box, blocked());
      fill(box, h('p', { class: 'muted' }, 'Ouverture du profil…'));
      let x;
      try { x = await look(u); } catch (e) { const t = why(e); if (off) return; box.st = null; return fill(box, h('p', { class: 'note' }, t)); }
      if (box.st !== st) return;
      const name = x.card ? clean(x.card.name, 20) : m.name || 'Cette personne';
      d.querySelector('h2').textContent = name;
      fill(box,
        h('div', { class: 'cover-row' }, avatar(x.card || m, 'big'), h('p', { class: 'grow' }, !x.card ? `${name} n’a pas encore activé son profil. Ça se fait depuis l’accueil, dans « Mes stats et amis ».`
          : st === 'friend' ? 'Vous êtes amis.' : st === 'in' ? `${name} te demande en ami. Accepter vous montre vos chiffres à tous les deux.` : st === 'out' ? 'Demande envoyée. Tu verras ses chiffres quand elle sera acceptée.' : 'Ses chiffres sont visibles par ses amis.')),
        st === 'friend' && (x.stats ? statsView(x.stats, false) : h('p', { class: 'empty' }, 'Ses chiffres ne sont pas disponibles pour l’instant.')),
        (x.card || st !== 'none') && buttons(u, name, st));
    };
    live(box, draw);
  }

  const url = () => c.url() + '#ami=' + uid();
  const invite = () => sheet('Ajouter un ami',
    h('p', { class: 'muted' }, 'Fais scanner ou envoie ce lien : il ouvre ton profil avec le bouton pour te demander en ami.'), c.qr(url()),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: () => navigator.clipboard.writeText(url()).then(() => toast('Lien copié.'), () => toast('Copie impossible. Fais scanner le code.')) }, 'Copier le lien'),
      navigator.share && h('button', { class: 'btn', onclick: () => navigator.share({ title: 'EP Tracker', text: `Ajoute ${c.prefs.pseudo || 'moi'} en ami`, url: url() }).catch(() => {}) }, 'Envoyer')));
  // Règles publiées trop anciennes : seule cette partie s'arrête.
  const blocked = () => [h('p', { class: 'note' }, c.oldRules), h('a', { class: 'btn ghost', href: 'regles.html', target: '_blank', rel: 'noopener' }, 'Voir les règles à publier'),
    h('button', { class: 'btn ghost', onclick: () => { off = false; known.clear(); paint(); if (on()) quiet(); } }, 'C’est fait, réessayer')];

  const row = (u, m, small, right) => h('li', {}, h('button', { class: 'item', onclick: () => person(u, m) }, avatar(m), h('span', { class: 'grow' }, h('b', {}, m.name), small && h('small', {}, small)), right || icon('chev')));

  function friendsView(box) {
    const list = friends(), wait = waiting(), out = Object.keys(sent()).filter(u => state(u) === 'out');
    const met = new Map();
    for (const l of c.prefs.lobbies) for (const [u, n] of l.mates || []) if (!met.has(u) && u !== uid() && state(u) === 'none') met.set(u, n);
    const rank = h('div', { class: 'me-box' });
    const drawRank = () => {
      const [, , of, show] = SORTS.find(s => s[0] === sortBy);
      const all = [{ me: true, name: c.prefs.pseudo || 'Toi', pic: c.prefs.me?.pic, s: own() }, ...list.map(a => ({ u: a.id, name: a.name, ...seen.get(a.id) }))];
      all.sort((a, b) => (b.s ? of(b.s) : -1) - (a.s ? of(a.s) : -1) || a.name.localeCompare(b.name, 'fr'));
      fill(rank,
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Classer mes amis par' }, SORTS.map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(id === sortBy), onclick: () => { sortBy = id; drawRank(); } }, t))),
        h('ol', { class: 'list' }, all.map(p => {
          const i = p.s ? all.findIndex(q => q.s && of(q.s) === of(p.s)) : -1;
          return h('li', {}, h('button', { class: 'item' + (p.me ? ' me' : ''), onclick: () => p.me ? box.closest('dialog').scrollTo({ top: 0, behavior: 'smooth' }) : person(p.u, p) },
            h('span', { class: 'medal' }, i < 0 ? '–' : of(p.s) > 0 && ['🥇', '🥈', '🥉'][i] || i + 1), avatar(p),
            h('span', { class: 'grow' }, h('b', {}, p.name, p.me && h('em', {}, 'toi')), h('small', {}, p.s ? nb(p.s.n, 'soirée', 'soirées') : 'Chargement…')),
            p.s && h('span', { class: 'val' }, h('b', {}, show(of(p.s))))));
        })));
    };
    if (list.length) {
      drawRank();
      for (const a of list) look(a.id).then(x => { seen.set(a.id, { name: clean(x.card?.name || a.name, 20), pic: x.card?.pic, s: x.stats || readStats('{}') }); if (rank.isConnected) drawRank(); }, () => {});
    }
    fill(box,
      wait.length > 0 && h('section', { class: 'card asks' }, h('h3', {}, wait.length > 1 ? 'Demandes reçues' : 'Demande reçue'),
        wait.map(a => h('div', { class: 'ask' }, h('button', { class: 'item', onclick: () => person(a.id, a) }, avatar(a), h('span', { class: 'grow' }, h('b', {}, a.name)), icon('chev')), buttons(a.id, a.name, 'in')))),
      list.length ? rank : h('p', { class: 'empty' }, 'Aucun ami pour l’instant. Fais scanner ton code, ou demande quelqu’un croisé en soirée.'),
      h('button', { class: 'btn', onclick: invite }, 'Ajouter un ami'),
      out.length > 0 && h('section', {}, h('h3', {}, 'En attente de réponse'), h('ul', { class: 'list' }, out.map(u => row(u, { name: sent()[u] })))),
      met.size > 0 && h('section', {}, h('h3', {}, 'Croisés en soirée'), h('ul', { class: 'list' }, [...met].slice(0, 30).map(([u, name]) => row(u, { name })))),
      h('button', { class: 'link', onclick: () => ask('Supprimer mon profil\u00a0?', 'Ton profil, tes chiffres publiés et tes amis seront effacés. Tes soirées et tes stats restent sur ce téléphone.', 'Supprimer', async () => {
        try { await wipe(); } catch (e) { return toast(why(e)); }
        paint();
        toast('Profil supprimé.');
      }) }, 'Supprimer mon profil'));
  }

  async function wipe() {
    await api().wipe(Object.keys(sent()));
    stop?.();
    stop = null;
    asks = [];
    known.clear();
    c.prefs.social = { at: Date.now() };
    save();
  }

  function open() {
    const stats = h('div', { class: 'me-box' }), box = h('div', { class: 'me-box' });
    sheet('Mes stats et amis',
      h('div', { class: 'cover-row' }, avatar({ name: c.prefs.pseudo || '?', pic: c.prefs.me?.pic }, 'big'), h('h3', { class: 'grow' }, c.prefs.pseudo || 'Sans pseudo')),
      stats, h('h2', { class: 'sec' }, 'Mes amis'), box,
      h('h2', { class: 'sec' }, 'Mon compte'), c.account());
    fill(stats, statsView(own(), true));
    live(box, () => off ? fill(box, blocked())
      : on() ? friendsView(box)
      : fill(box, h('p', {}, 'Active ton profil pour comparer vos chiffres et vous demander en ami. Seuls tes amis les verront.'), h('button', { class: 'btn', onclick: () => activate() }, 'Activer mon profil')));
    if (on() && !off) { quiet(); check(); }
  }

  return {
    start: quiet, sync: quiet, open, person, wipe,
    waiting: () => (off ? 0 : waiting().length),
    summary: () => { const s = own(); return s.n > 0 && tiles(s); },
  };
}
