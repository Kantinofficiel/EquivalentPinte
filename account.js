// Connexion Google, facultative : le profil de ce téléphone y est rattaché, et l'historique est sauvegardé en ligne.
import { h, fill, sheet, toast, ask } from './ui.js';

const LISTS = 100, MAX = 600000, EVERY = 5 * 60e3, FAV = 'ep2_fav';
const same = (a, b) => a.name === b.name && a.vol === b.vol && a.abv === b.abv;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);

// Ce qui part en ligne : tout l'historique, sans les images des soirées.
export function snapshot(prefs, fav) {
  const { pseudo, me, meAt, recipes, social = {} } = prefs;
  const lobbies = prefs.lobbies.map(({ logo, ...l }) => l).sort((a, b) => (a.code < b.code ? -1 : 1));
  const make = list => JSON.stringify({ v: 1, pseudo, me, meAt, recipes: recipes || [], fav, social: { on: !social.off, off: !!social.off, sent: social.sent || {}, later: social.later || {}, at: social.at || 0 }, lobbies: list });
  const json = make(lobbies);
  return json.length <= MAX ? json : make(lobbies.map(({ mates, top, ...l }) => l));
}
// Réunit deux historiques. Une soirée close ou supprimée d'un côté l'est des deux ; le profil modifié en dernier gagne.
export function merge(prefs, r, theirs) {
  if (!isObj(r)) return;
  const by = new Map(prefs.lobbies.map(l => [l.code, l]));
  for (const l of Array.isArray(r.lobbies) ? r.lobbies : []) {
    if (!isObj(l) || !/^[A-Z0-9]{6}$/.test(l.code) || typeof l.name !== 'string') continue;
    const old = by.get(l.code);
    if (!old || (l.end && !old.end) || (l.gone && !old.gone)) by.set(l.code, { ...l, ...(old?.logo ? { logo: old.logo } : {}) });
  }
  prefs.lobbies = [...by.values()].sort((a, b) => (b.start || b.at) - (a.start || a.at)).slice(0, LISTS);
  const recipes = (Array.isArray(r.recipes) ? r.recipes : []).filter(x => isObj(x) && typeof x.name === 'string' && x.vol > 0 && x.abv >= 0);
  prefs.recipes = [...(prefs.recipes || []), ...recipes.filter(x => !(prefs.recipes || []).some(y => same(x, y)))].slice(0, 40);
  if (typeof r.pseudo === 'string' && r.pseudo && (theirs || !prefs.pseudo || (r.meAt || 0) > (prefs.meAt || 0))) prefs.pseudo = r.pseudo.slice(0, 20);
  if (isObj(r.me) && (theirs || !prefs.me || (r.meAt || 0) > (prefs.meAt || 0))) { prefs.me = r.me; prefs.meAt = r.meAt; }
  if (isObj(r.social) && (theirs || (r.social.at || 0) > (prefs.social?.at || 0))) prefs.social = { off: !!r.social.off, sent: isObj(r.social.sent) ? r.social.sent : {}, later: isObj(r.social.later) ? r.social.later : {}, at: r.social.at || 0 };
}

// c : store(), prefs, savePrefs(), social, redraw(), recover(), quit(), wipe()
export function accountUI(c) {
  const api = () => c.store()?.account, user = () => api()?.user() || null;
  let last = '', at = 0, busy = null, boxes = [];
  const fav = () => { try { return JSON.parse(localStorage.getItem(FAV)) || []; } catch { return []; } };
  const snap = () => snapshot(c.prefs, fav());
  const why = e => {
    console.warn(e);
    const m = String(e?.code || e?.message || e);
    if (/closed-by-user|cancelled-popup|user-cancelled/.test(m)) return null;
    if (/operation-not-allowed|configuration-not-found|unauthorized-domain/.test(m)) return 'La connexion Google n’est pas encore activée pour cette appli.';
    if (/popup-blocked|operation-not-supported|web-storage/.test(m)) return 'La fenêtre Google n’a pas pu s’ouvrir. Autorise les pop-ups, ou ouvre l’appli dans Safari ou Chrome.';
    if (m.includes('permission-denied')) return 'La sauvegarde demande de publier la nouvelle version des règles Firebase.';
    if (/unavailable|network|offline/.test(m)) return 'Pas de réseau. Réessaie dès que ça capte.';
    return 'La connexion n’a pas marché. Réessaie.';
  };
  const say = e => { const t = why(e); if (t) toast(t); };
  const paint = () => { boxes = boxes.filter(b => b.isConnected); boxes.forEach(draw); };

  // Relit la sauvegarde avant de l'écrire : un autre téléphone a pu la compléter.
  function sync() {
    if (!user()) return Promise.resolve();
    return busy ||= (async () => {
      // Première ouverture sous ce compte : c'est son pseudo et son profil qui comptent.
      const theirs = !!c.prefs.fresh, raw = await api().load();
      let r = null;
      try { r = JSON.parse(raw); } catch {}
      const before = snap();
      merge(c.prefs, r, theirs);
      if (Array.isArray(r?.fav)) { const f = fav(), add = r.fav.filter(x => typeof x === 'string' && !f.includes(x)); if (add.length && !f.length) try { localStorage.setItem(FAV, JSON.stringify(add)); } catch {} }
      delete c.prefs.fresh;
      c.savePrefs();
      const now = snap();
      if (now !== raw) await api().save(now);
      last = now;
      at = Date.now();
      if (now !== before) c.redraw();
    })().finally(() => { busy = null; });
  }
  const quiet = () => { if (user() && snap() !== last) sync().catch(e => console.warn(e)); };
  const later = () => { if (Date.now() - at > EVERY) quiet(); };
  setInterval(later, 60e3);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') later(); });

  // Après un changement d'identité : les soirées faites ici suivent la même personne.
  async function adopt() {
    const uid = c.store().uid, left = [];
    for (const x of c.prefs.adopt || []) {
      if (x.to === uid) continue;
      try { await c.store().link(x.code, x.to, x.name); } catch (e) { if (!/not-found|permission-denied/.test(String(e?.code || e?.message || e))) left.push(x); }
    }
    if (left.length) c.prefs.adopt = left; else delete c.prefs.adopt;
    c.savePrefs();
  }
  async function start() {
    if (!user()) { if (c.prefs.adopt) { delete c.prefs.adopt; delete c.prefs.fresh; c.savePrefs(); } return; }
    const fresh = !!c.prefs.fresh;
    try {
      await sync();
    } catch (e) { if (fresh) say(e); else console.warn(e); }
    if (c.prefs.adopt) await adopt();
    if (fresh && !c.prefs.fresh) toast(c.prefs.lobbies.length ? 'Te revoilà. Ton historique est là.' : 'Te voilà connecté.');
  }

  async function connect(e) {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      // La fenêtre Google doit s'ouvrir dans le même geste : rien d'autre avant.
      const r = await api().connect();
      if (r === 'linked') {
        paint();
        c.redraw();
        try { await sync(); toast('Connecté. Ton historique est sauvegardé.'); } catch (err) { say(err); }
      } else await other();
    } catch (err) { say(err); }
    b.disabled = false;
  }
  // Ce compte Google a déjà un profil, fait sur un autre téléphone.
  async function other() {
    const mine = c.prefs.lobbies.filter(l => !l.gone), host = mine.find(l => l.own && !l.end);
    if (host) return void sheet('Clos d’abord ta soirée', h('p', {}, `Ce compte Google a déjà un profil. En l’ouvrant ici, tu ne serais plus l’hôte de « ${host.name} », encore ouverte. Clos-la, puis reconnecte-toi.`));
    if (!mine.length && !c.social.active()) return change([]);
    ask('Ouvrir ton profil Google\u00a0?', `Ce compte a déjà un profil. ${mine.length > 1 ? `Les ${mine.length} soirées de ce téléphone s’y ajoutent.` : mine.length ? 'La soirée de ce téléphone s’y ajoute.' : ''}`
      + (mine.some(l => l.own) ? ' Tu ne pourras plus rouvrir ni supprimer celles que tu as créées ici.' : '') + (c.social.active() ? ' Les amis ajoutés depuis ce téléphone seront à redemander.' : ''), 'Ouvrir', () => change(mine).catch(say), true);
  }
  async function change(mine) {
    const old = c.store().uid;
    await c.social.wipe(true);
    c.prefs.adopt = mine.map(l => ({ code: l.code, to: l.self || old, name: c.prefs.pseudo || 'Anonyme' }));
    c.prefs.fresh = true;
    c.savePrefs();
    try { await api().change(); } catch (e) { delete c.prefs.adopt; delete c.prefs.fresh; c.savePrefs(); throw e; }
    c.quit();
    c.prefs.lobbies = c.prefs.lobbies.map(l => ({ ...l, own: false, self: l.self || old }));
    c.savePrefs();
    location.reload();
  }
  const leave = () => ask('Se déconnecter\u00a0?', 'Ton historique reste dans ton compte Google. Ce téléphone repart de zéro, et tu retrouves tout en te reconnectant.', 'Se déconnecter', async () => {
    try { await sync(); await api().leave(); } catch (e) { return say(e); }
    c.quit();
    c.wipe();
    location.reload();
  }, true);
  const forget = () => ask('Supprimer la sauvegarde\u00a0?', 'La copie en ligne est effacée et Google est détaché. Ton historique reste sur ce téléphone seulement.', 'Supprimer', async () => {
    try { await api().forget(); } catch (e) { return say(e); }
    last = '';
    paint();
    c.redraw();
    toast('Sauvegarde supprimée.');
  });

  const button = () => h('button', { class: 'btn ghost google', onclick: connect }, 'Continuer avec Google');
  function draw(box) {
    const u = user();
    fill(box, u ? [h('p', {}, 'Connecté', u.email && ` avec ${u.email}`, '. Ton historique est sauvegardé.'),
      h('button', { class: 'btn ghost', onclick: c.recover }, 'Récupérer un ancien profil'),
      h('div', { class: 'row' }, h('button', { class: 'link', onclick: leave }, 'Se déconnecter'), h('button', { class: 'link', onclick: forget }, 'Supprimer la sauvegarde'))]
      : [h('p', {}, api() ? 'Connecte-toi pour garder ton historique et le retrouver sur un autre téléphone. Ton adresse Google n’est montrée à personne.' : 'Ton historique reste dans ce navigateur.'), api() && button(),
        h('button', { class: 'btn ghost', onclick: c.recover }, 'Récupérer un ancien profil')]);
  }
  return {
    start, sync: quiet, user,
    view: () => { const b = h('div', { class: 'me-box' }); boxes.push(b); draw(b); return b; },
    // Sur l'accueil, seulement tant qu'on n'est pas connecté.
    teaser: () => api() && !user() && h('button', { class: 'link google', onclick: connect }, c.prefs.lobbies.length ? 'Sauvegarder mon historique avec Google' : 'Retrouver mon historique avec Google'),
  };
}
