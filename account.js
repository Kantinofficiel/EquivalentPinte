// Connexion Google, facultative : le profil de ce téléphone y est rattaché, et l'historique est sauvegardé en ligne.
import { h, fill, sheet, toast, ask } from './ui.js';
import { clean } from './logic.js';
import { T, many } from './i18n.js';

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

// ---- passer d'un appareil à l'autre sans compte : un texte à copier puis à coller ----
const TAG = 'EP1.', IDS = /^[\w-]{1,128}$/;
export function pack(prefs, uid, fav, friends) {
  const { pseudo, me, meAt, recipes } = prefs;
  const lobbies = prefs.lobbies.filter(l => !l.gone).map(({ logo, top, mates, looked, ...l }) => l);
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, uid, was: prefs.social?.was || [], pseudo, me, meAt, recipes: recipes || [], fav, friends, lobbies }));
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return TAG + btoa(s);
}
export function unpack(text) {
  const m = /EP1\.([A-Za-z0-9+/=\s]+)/.exec(text || '');
  if (!m) return null;
  try {
    const r = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\s/g, '')), x => x.charCodeAt(0))));
    return isObj(r) && IDS.test(r.uid) && Array.isArray(r.lobbies) ? r : null;
  } catch { return null; }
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
    if (/operation-not-allowed|configuration-not-found|unauthorized-domain/.test(m)) return T('La connexion Google n’est pas encore activée pour cette appli.');
    if (/popup-blocked|operation-not-supported|web-storage/.test(m)) return T('La fenêtre Google n’a pas pu s’ouvrir. Autorise les pop-ups, ou ouvre l’appli dans Safari ou Chrome.');
    if (m.includes('permission-denied')) return T('La sauvegarde demande de publier la nouvelle version des règles Firebase.');
    if (/unavailable|network|offline/.test(m)) return T('Pas de réseau. Réessaie dès que ça capte.');
    return T('La connexion n’a pas marché. Réessaie.');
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
    const todo = (c.prefs.adopt || []).filter(x => x.to !== uid);
    let done = 0;
    for (let i = 0; i < todo.length; i += 5) await Promise.all(todo.slice(i, i + 5).map(async x => {
      try { await c.store().link(x.code, x.to, x.name); done++; } catch (e) { if (!/not-found|permission-denied/.test(String(e?.code || e?.message || e))) left.push(x); }
    }));
    if (left.length) c.prefs.adopt = left; else delete c.prefs.adopt;
    c.savePrefs();
    return { done, left: left.length };
  }
  async function start() {
    if (!user()) {
      // Connexion Google interrompue : rien à reprendre. Transfert coupé par le réseau : on termine.
      if (c.prefs.fresh) { delete c.prefs.adopt; delete c.prefs.fresh; c.savePrefs(); } else if (c.prefs.adopt) await adopt();
      return;
    }
    const fresh = !!c.prefs.fresh;
    try {
      await sync();
    } catch (e) { if (fresh) say(e); else console.warn(e); }
    if (c.prefs.adopt) await adopt();
    if (fresh && !c.prefs.fresh) toast(c.prefs.lobbies.length ? T('Te revoilà. Ton historique est là.') : T('Te voilà connecté.'));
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
        try { await sync(); toast(T('Connecté. Ton historique est sauvegardé.')); } catch (err) { say(err); }
      } else await other();
    } catch (err) { say(err); }
    b.disabled = false;
  }
  // Ce compte Google a déjà un profil, fait sur un autre téléphone.
  async function other() {
    const mine = c.prefs.lobbies.filter(l => !l.gone), host = mine.find(l => l.own && !l.end);
    if (host) return void sheet(T('Clos d’abord ta soirée'), h('p', {}, T`Ce compte Google a déjà un profil. En l’ouvrant ici, tu ne serais plus l’hôte de « ${host.name} », encore ouverte. Clos-la, puis reconnecte-toi.`));
    if (!mine.length && !c.social.active()) return change([]);
    ask(T('Ouvrir ton profil Google\u00a0?'), T`Ce compte a déjà un profil. ${many(mine.length) ? T`Les ${mine.length} soirées de ce téléphone s’y ajoutent.` : mine.length ? T('La soirée de ce téléphone s’y ajoute.') : ''}`
      + (mine.some(l => l.own) ? T(' Tu ne pourras plus rouvrir ni supprimer celles que tu as créées ici.') : '') + (c.social.active() ? T(' Les amis ajoutés depuis ce téléphone seront à redemander.') : ''), T('Ouvrir'), () => change(mine).catch(say), true);
  }
  async function change(mine) {
    const old = c.store().uid;
    await c.social.wipe(true);
    c.prefs.adopt = mine.map(l => ({ code: l.code, to: l.self || old, name: c.prefs.pseudo || T('Anonyme') }));
    c.prefs.fresh = true;
    c.savePrefs();
    try { await api().change(); } catch (e) { delete c.prefs.adopt; delete c.prefs.fresh; c.savePrefs(); throw e; }
    c.quit();
    c.prefs.lobbies = c.prefs.lobbies.map(l => ({ ...l, own: false, self: l.self || old }));
    c.savePrefs();
    location.reload();
  }
  const leave = () => ask(T('Se déconnecter\u00a0?'), T('Ton historique reste dans ton compte Google. Ce téléphone repart de zéro, et tu retrouves tout en te reconnectant.'), T('Se déconnecter'), async () => {
    try { await sync(); await api().leave(); } catch (e) { return say(e); }
    c.quit();
    c.wipe();
    location.reload();
  }, true);
  const forget = () => ask(T('Supprimer la sauvegarde\u00a0?'), T('La copie en ligne est effacée et Google est détaché. Ton historique reste sur ce téléphone seulement.'), T('Supprimer'), async () => {
    try { await api().forget(); } catch (e) { return say(e); }
    last = '';
    paint();
    c.redraw();
    toast(T('Sauvegarde supprimée.'));
  });

  // Reprend ici ce qui a été copié ailleurs. Rend le nombre de soirées, ou null si le texte n'est pas bon.
  async function bring(text) {
    const r = unpack(text), uid = c.store().uid;
    if (!r) return null;
    if (r.uid === uid) { toast(T('C’est déjà le profil de cet appareil.')); return null; }
    const before = new Map(c.prefs.lobbies.map(l => [l.code, l])), name = clean(typeof r.pseudo === 'string' ? r.pseudo : '', 20) || c.prefs.pseudo || T('Anonyme');
    merge(c.prefs, { ...r, social: null }, !c.prefs.pseudo || !before.size);
    const list = [];
    for (const l of r.lobbies) {
      const here = c.prefs.lobbies.find(x => x.code === l?.code);
      if (!here) continue;
      const to = IDS.test(l.self || '') ? l.self : r.uid, was = before.get(l.code);
      if (to === uid) continue;
      here.self = to;
      here.own = !!was?.own;
      if (was && l.me > was.me) Object.assign(here, { me: l.me, d: l.d || was.d });
      list.push({ code: l.code, to, name });
    }
    if (Array.isArray(r.fav)) try { localStorage.setItem(FAV, JSON.stringify([...new Set([...fav(), ...r.fav.filter(x => typeof x === 'string')])])); } catch {}
    const friends = Object.fromEntries(Object.entries(isObj(r.friends) ? r.friends : {}).filter(([k, v]) => IDS.test(k) && typeof v === 'string').slice(0, 60).map(([k, v]) => [k, clean(v, 20)]));
    c.social.rejoin(friends, [r.uid, ...(Array.isArray(r.was) ? r.was : [])].filter(x => IDS.test(x)));
    c.prefs.adopt = [...(c.prefs.adopt || []), ...list];
    c.savePrefs();
    const { left } = await adopt();
    return { n: list.length, left, friends: Object.keys(friends).length };
  }
  function copySheet() {
    const text = pack(c.prefs, c.store().uid, fav(), c.social.circle()), host = c.prefs.lobbies.filter(l => l.own && !l.end && !l.gone);
    const box = h('textarea', { class: 'copybox', readonly: true, rows: 3, 'aria-label': T('Profil à copier'), value: text });
    sheet(T('Passer sur un autre appareil'),
      h('p', {}, T('Pour l’appli installée, un autre navigateur ou un nouveau téléphone.')),
      h('ol', { class: 'steps' }, h('li', {}, T('Copie ton profil ici.')), h('li', {}, T('Ouvre l’appli là-bas, puis « J’ai déjà un profil » sur l’accueil.')), h('li', {}, T('Colle.'))),
      h('button', { class: 'btn', onclick: () => navigator.clipboard.writeText(text).then(() => toast(T('Profil copié. Colle-le dans l’autre appli.')), () => { box.hidden = false; box.focus(); box.select(); toast(T('Sélectionne le texte et copie-le.')); }) }, T('Copier mon profil')),
      navigator.share && h('button', { class: 'btn ghost', onclick: () => navigator.share({ text }).catch(() => {}) }, T('Me l’envoyer')), box,
      host.length > 0 && h('p', { class: 'note' }, T`« ${host[0].name} » est encore ouverte : clos-la depuis ici, car le rôle d’hôte reste sur cet appareil.`),
      h('p', { class: 'muted' }, T('Ne l’envoie qu’à toi : avec ce texte, on peut reprendre ton profil.')));
  }

  const button = () => h('button', { class: 'btn ghost google', onclick: connect }, T('Continuer avec Google'));
  function draw(box) {
    const u = user();
    fill(box, u ? [h('p', {}, T('Connecté'), u.email && T` avec ${u.email}`, T('. Ton historique est sauvegardé.')),
      h('button', { class: 'btn ghost', onclick: copySheet }, T('Passer sur un autre appareil')), h('button', { class: 'btn ghost', onclick: c.recover }, T('Récupérer un ancien profil')),
      h('div', { class: 'row' }, h('button', { class: 'link', onclick: leave }, T('Se déconnecter')), h('button', { class: 'link', onclick: forget }, T('Supprimer la sauvegarde')))]
      : [h('p', {}, api() ? T('Connecte-toi pour garder ton historique et le retrouver sur un autre téléphone. Ton adresse Google n’est montrée à personne.') : T('Ton historique reste dans ce navigateur.')), api() && button(),
        h('button', { class: 'btn ghost', onclick: copySheet }, T('Passer sur un autre appareil')), h('button', { class: 'btn ghost', onclick: c.recover }, T('Récupérer un ancien profil'))]);
  }
  return {
    start, sync: quiet, user,
    view: () => { const b = h('div', { class: 'me-box' }); boxes.push(b); draw(b); return b; },
    // Sur l'accueil, seulement tant qu'on n'est pas connecté.
    bring, button: () => api() && !user() && button(),
    teaser: () => !c.prefs.lobbies.length ? h('button', { class: 'btn ghost', onclick: c.recover }, T('J’ai déjà un profil')) : api() && !user() && h('button', { class: 'link google', onclick: connect }, T('Sauvegarder mon historique avec Google')),
  };
}
