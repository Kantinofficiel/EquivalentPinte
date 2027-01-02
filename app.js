import { firebaseConfig } from './config.js';
import {
  DRINKS, RATIOS, TIERS, GAUGE_MAX, PURE_CL_PER_EP,
  ep, sumEp, tierOf, fmt, fmt1, num, validDrink, clean, readCode, ranking, when, LEVELS, SEXES, FOODS, sipTime, newId, alike, fold, hm, mark,
} from './logic.js';
import { CATS, CATALOG, search } from './catalog.js';
import { $, h, fill, icon, avatar, toast, banner, sheet, ask, shrink, pickPhoto } from './ui.js';
import { curves, bacNow, bacPeak, g2 } from './chart.js';
import { gamesPane } from './games.js';
import { duelUI, readDuels, verdict } from './duels.js';
import { mapUI, readGeo, stopsOf, stopRows, walked, km } from './map.js';
import { socialUI, details } from './social.js';
import { accountUI } from './account.js';
import qrcode from './vendor-qrcode.js';
import { T, many, dn, nth, lang, setLang } from './i18n.js';

// ?moi=2 : un deuxième profil dans le même navigateur, pour tester à plusieurs sur la vraie base.
const ALIAS = (new URLSearchParams(location.search).get('moi') || '').replace(/\W/g, '').slice(0, 8);
const PREFS = 'ep2_prefs' + (ALIAS && '_' + ALIAS);
const BASE = location.href.split(/[?#]/)[0];
let prefs = { pseudo: '', lobbies: [], recipes: null, seen: {}, me: null };
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS)) }; } catch {}
const savePrefs = () => {
  try { localStorage.setItem(PREFS, JSON.stringify(prefs)); }
  catch {
    // Stockage plein : on sacrifie les logos de l'historique, jamais le pseudo ni les recettes.
    prefs.lobbies = prefs.lobbies.map(({ logo, ...l }) => l);
    try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch {}
  }
};

// Les recettes de la V1 sont reprises une seule fois.
if (!prefs.recipes) {
  prefs.recipes = [];
  try {
    const old = JSON.parse(localStorage.getItem('ep_tracker_data'))?.customRecipes || [];
    for (const r of old) addRecipe({ name: clean(r.name, 60), vol: Number(r.vol), abv: Number(r.abv) });
  } catch {}
  savePrefs();
}
function addRecipe(r) {
  if (!validDrink(r)) return;
  const same = x => x.name.toLowerCase() === r.name.toLowerCase() && x.vol === r.vol && x.abv === r.abv;
  prefs.recipes = [r, ...prefs.recipes.filter(x => !same(x))].slice(0, 40);
}

function askName(title, label, value, yes, run) {
  const input = h('input', { id: 'ask-name', maxlength: 20, autocomplete: 'off', value });
  const d = sheet(title, h('form', {
    onsubmit: e => {
      e.preventDefault();
      const name = clean(input.value, 20);
      if (!name) return input.focus();
      if (run(name) !== false) d.close();
    },
  }, h('label', { for: 'ask-name' }, label), input, h('button', { class: 'btn' }, yes)));
  input.focus();
}

const OLD_RULES = T('Il faut publier les nouvelles règles dans Firebase (Firestore > Rules) pour activer cette partie.');
const explain = e => {
  const m = String(e?.code || e?.message || e);
  if (m.includes('not-found')) return T('Aucune soirée avec ce code. Vérifie-le avec la personne qui l’a créée.');
  if (m.includes('first-run-offline')) return T('Première ouverture sans réseau. Il en faut une fois pour créer ton profil ; ensuite l’appli marche hors connexion.');
  if (m.includes('unavailable') || m.includes('network')) return T('Pas de réseau. Réessaie dès que ça capte.');
  if (m.includes('permission-denied')) return data?.oldRules ? OLD_RULES : T('Action refusée par la base. Elle n’a pas été enregistrée.');
  if (m.includes('operation-not-allowed') || m.includes('configuration-not-found') || m.includes('admin-restricted'))
    return T('La connexion anonyme n’est pas activée dans Firebase.');
  if (m.includes('resource-exhausted')) return T('Le quota gratuit du jour est atteint. Ça repart demain.');
  if (m === 'full') return T('Le stockage de ce téléphone est plein.');
  return T('Ça n’a pas marché. Réessaie.');
};
// soft : l'écoute va reprendre seule, inutile d'alerter.
const onError = (e, soft) => { if (broken(e)) return revive(); if (soft) return console.warn(e); console.error(e); toast(explain(e)); };
// Stockage du navigateur coupé (iPhone, après un passage en arrière-plan) : seule une relance de la page le répare.
const broken = e => /INTERNAL ASSERTION|Indexed ?D(B|atabase)|database connection is clos/i.test(`${e?.name} ${e?.message || e}`) && !/quota/i.test(e?.message || '');
function revive() {
  let last = 0;
  try { last = Number(sessionStorage.getItem('ep2_revive')) || 0; } catch {}
  if (Date.now() - last < 60e3) return toast(T('La connexion a sauté. Ferme et rouvre l’appli.'));
  try { sessionStorage.setItem('ep2_revive', Date.now()); } catch {}
  location.reload();
}
addEventListener('unhandledrejection', e => { if (broken(e.reason)) revive(); });
addEventListener('error', e => { if (e.error && broken(e.error)) revive(); });
let hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  photosAgain();
  if (!code || !store?.ping || Date.now() - hiddenAt < 60e3) return;
  for (let i = 0; i < 2; i++) {
    try { await store.ping(code); return; } catch (e) { if (broken(e)) return revive(); if (!navigator.onLine || document.hidden || e.message !== 'slow') return; }
  }
  if (!document.querySelector('dialog[open]')) revive();
});

// ---------- état ----------

// Pipis et vomis sont rangés avec les repas, reconnus à leur icône : la base n'a pas besoin de nouvelles règles.
const PEE = '🚽', PUKE = '🤮';

let store;
let code = null, data = null, stopWatch = null, tab = 'drink', active = null, focus = null, span = null, only = [], metric = 'bac', peeLog = null, chatView = 'all';

const invite = () => (window.EP_PREVIEW || BASE) + '#' + code;
// push : entrer dans une soirée depuis l'accueil, pour que le retour du téléphone y ramène.
const setHash = (c, push) => { try { history[push ? 'pushState' : 'replaceState'](push ? { party: c } : null, '', location.href.split('#')[0] + (c ? '#' + c : '')); } catch {} };
// Évite de redessiner un écran dont les données n'ont pas bougé.
// Les photos de profil (16 000 caractères chacune) sont comparées par leur empreinte.
const brief = (k, v) => (typeof v === 'string' && v.length > 400 ? mark(v) : v);
const same = (el, ...parts) => { const k = JSON.stringify(parts, brief); if (el.memo === k) return true; el.memo = k; return false; };
// Réutilise la carte ou la bulle déjà affichée : les photos ne clignotent pas.
let nodes = {};
function keep(kind, id, sig, make) {
  const m = nodes[kind] ||= new Map(), k = JSON.stringify(sig), old = m.get(id);
  if (old?.k === k) return old.el;
  const el = make();
  m.set(id, { k, el });
  return el;
}
// Mon profil dans cette soirée : celui de ce téléphone, ou celui que j'ai repris.
const selfId = () => data?.self ?? store.uid;
const mine = () => data.members.filter(m => m.by === store.uid || m.id === selfId());
const who = id => data.members.find(m => m.id === id) || { name: T('Parti') };
const nameOf = id => data.members.find(m => m.id === id)?.name || T('Parti');
const isOwner = () => data.lobby.owner === store.uid;
// Soirée fermée par l'hôte : les compteurs sont figés, tout le reste se consulte.
const closed = () => !!data?.lobby.end;
const CLOSED = T('La soirée est close.');
const startOf = l => l.start || l.at;
// Le lendemain commence à 8 h : à 3 h du matin, la soirée continue. Un début avant 6 h compte pour la veille.
const nextDay = t => { const d = new Date(t - 6 * 3600e3); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d.getTime(); };
// À clore : j'en suis l'hôte, elle est encore ouverte, on est le lendemain. « Elle continue » repousse au matin suivant.
const toClose = l => !!l.own && !l.end && !l.gone && Date.now() >= Math.max(nextDay(startOf(l)), prefs.later?.[l.code] || 0);
const lasted = l => {
  const min = Math.floor(l.end / 60e3) - Math.floor(startOf(l) / 60e3);
  return min > 0 ? (min >= 60 ? `${Math.floor(min / 60)}\u00a0h${min % 60 ? '\u00a0' + String(min % 60).padStart(2, '0') : ''}` : `${min}\u00a0min`) : null;
};
// Date et heure locales, au format d'un champ datetime-local.
const local = t => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const DAY = new Intl.DateTimeFormat(T('fr-FR'), { weekday: 'short', day: 'numeric', month: 'long' });
const day = t => DAY.format(t), hour = hm;

const logo = (l, cls = '') => h('span', { class: 'cover ' + cls, 'aria-hidden': 'true' }, l.logo ? h('img', { src: l.logo, alt: '' }) : l.emoji || '🍻');
const mapUrl = l => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.lat != null ? `${l.lat},${l.lng}` : l.place);

// ---------- formulaire d'une soirée (création et modification) ----------

const EMOJIS = ['🍻', '🎉', '🎂', '🏠', '⛷️', '🏖️', '🎄', '⚽', '🎶', '🥳'];
function lobbyFields(l = {}) {
  let pic = l.logo || null, emoji = l.emoji || (pic ? null : '🍻'), geo = l.lat != null ? { lat: l.lat, lng: l.lng } : null;
  const name = h('input', { id: 'party', maxlength: 40, autocomplete: 'off', placeholder: T('ex : Nouvel An chez Alex'), value: l.name || '' });
  const start = h('input', { id: 'start', type: 'datetime-local', value: local(startOf(l) || Date.now()) });
  const place = h('input', { id: 'place', maxlength: 100, autocomplete: 'off', placeholder: T('Adresse ou nom du lieu'), value: l.place || '' });
  const show = h('div', {}), row = h('div', { class: 'emos' }), gps = h('p', { class: 'muted gps' });
  const draw = () => {
    fill(show, logo({ logo: pic, emoji }, 'big'));
    fill(row, h('button', { type: 'button', class: 'emo-b', 'aria-label': T('Choisir une photo'), 'aria-pressed': String(!!pic), onclick: () => pickPhoto(async f => {
      try { pic = await shrink(f, 192, 12000, true); emoji = null; draw(); } catch { toast(T('Cette image ne s’ouvre pas. Essaie une autre photo.')); }
    }) }, icon('photo')),
      EMOJIS.map(x => h('button', { type: 'button', class: 'emo-b', 'aria-pressed': String(x === emoji), onclick: () => { emoji = x; pic = null; draw(); } }, x)));
  };
  const drawGps = () => fill(gps, geo && [T('Position GPS jointe. '), h('button', { type: 'button', class: 'link', onclick: () => { geo = null; drawGps(); } }, T('Retirer'))]);
  draw();
  drawGps();
  const locate = h('button', { type: 'button', class: 'btn ghost', onclick: () => {
    if (!navigator.geolocation) return toast(T('La position n’est pas disponible ici.'));
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      geo = { lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 };
      locate.disabled = false;
      drawGps();
    }, () => { locate.disabled = false; toast(T('Position refusée ou introuvable. Tape l’adresse à la place.')); }, { timeout: 10000 });
  } }, icon('pin'), T('Joindre ma position'));
  const el = [
    h('div', { class: 'cover-row' }, show, h('div', { class: 'f grow' }, h('label', { for: 'party' }, T('Nom de la soirée')), name)),
    row,
    h('div', { class: 'f' }, h('label', { for: 'start' }, T('Heure de début')), start),
    h('div', { class: 'f' }, h('label', { for: 'place' }, T('Lieu')), place), locate, gps,
  ];
  const read = () => {
    const t = new Date(start.value).getTime();
    return {
      name: clean(name.value, 40) || T('Soirée'), start: Number.isFinite(t) ? t : null, place: clean(place.value, 100) || null,
      lat: geo?.lat ?? null, lng: geo?.lng ?? null, emoji: pic ? null : emoji, logo: pic,
    };
  };
  return { el, read };
}

// Dans la langue de destination : c'est elle que cherche la personne qui ne lit pas celle affichée.
const langButton = (cls = 'btn ghost', label = LABEL) => h('button', { type: 'button', class: cls, 'aria-label': LABEL, lang: lang === 'en' ? 'fr' : 'en', onclick: () => setLang(lang === 'en' ? 'fr' : 'en') }, label);
const LABEL = lang === 'en' ? 'Passer en français' : 'Switch to English';

// ---------- accueil ----------

function home(prefill = '') {
  settle();
  map.leave();
  stopWatch?.();
  stopWatch = null;
  code = data = null;
  setHash('');
  scrollTo(0, 0);

  // Le pseudo ne se saisit ici que la première fois : ensuite il se change dans « Mon profil ».
  const named = !!prefs.pseudo;
  const pseudo = named ? null : h('input', { id: 'pseudo', maxlength: 20, autocomplete: 'nickname', placeholder: T('ex : Tatis'), value: '',
    oninput: () => { prefs.pseudo = clean(pseudo.value, 20); savePrefs(); } });
  const needName = () => { if (pseudo) { toast(T('Choisis d’abord ton pseudo.')); pseudo.focus(); } else profileSheet(); };
  const codeIn = h('input', {
    id: 'code', class: 'code-in', maxlength: 7, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    'aria-label': T('Code de la soirée'), placeholder: 'ABC234', value: prefill,
  });

  const guard = async (btn, fn) => {
    if (pseudo) { prefs.pseudo = clean(pseudo.value, 20); savePrefs(); }
    if (!prefs.pseudo) { needName(); return; }
    btn.disabled = true;
    try { await fn(); } catch (e) { onError(e); btn.disabled = false; }
  };

  const create = h('button', { class: 'btn', id: 'new', onclick: () => {
      if (!(pseudo ? clean(pseudo.value, 20) : prefs.pseudo)) { needName(); return; }
      const f = lobbyFields();
      const d = sheet(T('Nouvelle soirée'), h('form', { onsubmit: e => {
        e.preventDefault();
        guard(e.target.querySelector('.btn:not(.ghost)'), async () => {
          const c = await store.createLobby(f.read(), prefs.pseudo);
          d.close();
          enter(c);
          welcome(c, () => store.live && code === c && shareSheet(c));
        });
      } }, f.el, h('button', { class: 'btn' }, T('Créer la soirée'))));
    } }, T('Nouvelle soirée'));

  const join = h('form', { class: 'f', onsubmit: e => {
    e.preventDefault();
    const c = readCode(codeIn.value);
    if (!c) { toast(T('Le code fait 6 lettres et chiffres.')); return codeIn.focus(); }
    guard(e.target.querySelector('.btn'), () => arrive(c));
  } }, prefill && h('label', { for: 'code' }, T('Tu es invité à cette soirée')),
    h('div', { class: 'join' }, codeIn, h('button', { class: 'btn' + (prefill ? '' : ' ghost') }, T('Rejoindre'))));

  document.title = 'EP Tracker';
  const socialBox = h('div', { id: 'social' });
  drawSocial(socialBox);
  const dueBox = h('div', { id: 'due' }), outBox = social.outBox(), nowBox = h('div', {}), pastBox = h('div', {});
  const lists = () => {
    const byDate = [...prefs.lobbies].sort((a, b) => startOf(b) - startOf(a));
    // Trois au plus en évidence : les plus anciennes attendent dans l'historique.
    const due = prefill ? [] : byDate.filter(toClose).slice(0, 3), rest = byDate.filter(l => !due.includes(l));
    const live = l => !l.gone && !l.end && startOf(l) > Date.now() - 18 * 3600e3;
    const now = rest.filter(live), past = rest.filter(l => !live(l));
    fill(dueBox, due.map(l => dueCard(l, lists)));
    fill(nowBox, now.length > 0 && !prefill && h('section', {}, h('h2', { class: 'sec' }, T('En cours et à venir')), h('ul', { class: 'list' }, now.map(partyRow))));
    fill(pastBox, past.length > 0 && h('section', {},
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, T('Historique')), h('span', { class: 'muted' }, past.length + (many(past.length) ? T(' soirées') : T(' soirée')))),
      h('ul', { class: 'list' }, past.map(partyRow))));
    for (const b of [dueBox, nowBox, pastBox]) b.hidden = !b.firstChild;
  };
  lists();
  checkStates(() => { if (!code && dueBox.isConnected) lists(); });
  social.sync();
  account.sync();

  fill($('app'),
    h('header', { class: 'hero' },
      h('img', { class: 'logo-app', src: 'icon-192.png', alt: '', width: '60', height: '60' }),
      h('div', {}, h('h1', {}, 'EP Tracker'), h('p', {}, T('L’Équivalent Pinte'))),
      langButton('ic lang', lang === 'en' ? 'FR' : 'EN'), h('button', { class: 'ic', 'aria-label': T('Comment ça marche'), onclick: infoSheet }, icon('info'))),
    h('main', {},
      !store.live && h('p', { class: 'note' }, T('Mode solo : la soirée reste sur ce téléphone. Le partage s’activera une fois la base branchée.')),
      dueBox, outBox, nowBox,
      h('section', { class: 'card' },
        named
          ? h('ul', { class: 'list' }, h('li', {}, h('button', { class: 'item', id: 'me-row', onclick: () => profileSheet() },
              avatar({ name: prefs.pseudo, pic: prefs.me?.pic }, 'big'),
              h('span', { class: 'grow' }, h('b', {}, prefs.pseudo),
                h('small', {}, prefs.me ? T('Mon profil') : T('Ajouter ma photo et mon profil'))), icon('chev'))))
          : [h('div', { class: 'cover-row' },
              h('button', { class: 'avatar-b', 'aria-label': T('Mon profil'), onclick: () => profileSheet() }, avatar({ name: '?', pic: prefs.me?.pic }, 'big')),
              h('div', { class: 'f grow' }, h('label', { for: 'pseudo' }, T('Ton pseudo')), pseudo)),
            h('button', { class: 'btn ghost', onclick: () => profileSheet() }, T('Ajouter ma photo et mon profil'))],
        socialBox),
      h('section', { class: 'card' }, prefill && h('h2', {}, T('Rejoindre une soirée')), prefill ? join : [create, join]),
      pastBox),
    foot());
}

// Mes chiffres et mes amis, en dehors des soirées.
const social = socialUI({
  store: () => store, prefs, savePrefs, url: () => window.EP_PREVIEW || BASE, qr: qrOf,
  account: () => account.view(), edit: () => profileSheet(), open: c => { closeAll(); enter(c); },
  // Une invitation mène à une soirée où on n'est pas encore : il faut s'y ajouter.
  join: c => { closeAll(); prefs.lobbies.some(l => l.code === c && !l.gone) ? enter(c) : (prefs.pseudo ? arrive(c).catch(onError) : home(c)); },
  oldRules: T('Les amis demandent de publier la nouvelle version des règles Firebase. Tes stats et tes soirées marchent sans.'),
  changed: () => { const el = $('social'); if (el) drawSocial(el); },
});
const account = accountUI({
  store: () => store, prefs, savePrefs, social, recover: () => recoverSheet(),
  // Jamais pendant une saisie ni sous un panneau ouvert.
  redraw: () => { if (!code && $('social') && !document.querySelector('dialog[open]') && document.activeElement?.tagName !== 'INPUT') home(); },
  // On change de personne : plus rien ne doit s'écrire sous l'ancienne.
  quit: () => { stopWatch?.(); stopWatch = null; forget(); data = null; },
  wipe: () => { try { localStorage.removeItem(PREFS); localStorage.removeItem('ep2_fav'); } catch {} },
});
function drawSocial(el) {
  const n = social.waiting(), sum = social.summary();
  fill(el, sum && h('button', { class: 'sum', 'aria-label': T('Ouvrir mes stats'), onclick: () => social.open('stats') }, sum),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', id: 'my-stats', onclick: () => social.open('stats') }, T('📊 Mes stats')),
      h('button', { class: 'btn ghost', id: 'my-friends', onclick: () => social.open('friends') }, T('👥 Amis'), n > 0 && h('span', { class: 'n-badge', 'aria-label': many(n) ? T`, ${n} demandes d’amis` : T(', 1 demande d’ami') }, n))),
    account.teaser());
}

const dueCard = (l, redraw) => h('section', { class: 'card due' },
  h('div', { class: 'cover-row' }, logo(l), h('div', { class: 'grow' }, h('small', {}, T('Soirée à clore')), h('h2', {}, l.name),
    h('p', { class: 'muted' }, day(startOf(l)) + (l.n > 0 ? ` · ${l.n} ${many(l.n) ? T('personnes') : T('personne')}, ${fmt1(l.total)}\u00a0EP` : '')))),
  h('button', { class: 'btn', onclick: () => closeSheet(l.code) }, T('Clore la soirée')),
  h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => enter(l.code) }, T('Ouvrir')), h('button', { class: 'btn ghost', onclick: () => { snooze(l.code); redraw(); } }, T('Elle continue'))));
function snooze(c) {
  prefs.later = { ...prefs.later, [c]: nextDay(Date.now()) };
  savePrefs();
  toast(T('D’accord. Je te le redemande demain matin.'));
}

// L'historique de ce téléphone peut dater : l'hôte a pu clore ou supprimer entre-temps. Une vérification par ouverture de l'appli.
const checked = new Set();
async function checkStates(done) {
  const list = prefs.lobbies.filter(l => !l.end && !l.gone && !checked.has(l.code) && Date.now() >= nextDay(startOf(l))).slice(0, 12);
  if (!list.length) return;
  list.forEach(l => checked.add(l.code));
  const found = await Promise.all(list.map(l => store.state(l.code).then(x => [l.code, x], () => { checked.delete(l.code); return null; })));
  const by = new Map(found.filter(Boolean));
  if (!by.size) return;
  prefs.lobbies = prefs.lobbies.map(l => by.has(l.code) ? JSON.parse(JSON.stringify({ ...l, ...by.get(l.code) })) : l);
  savePrefs();
  done();
}

const partyRow = l => h('li', {}, h('button', { class: 'item', onclick: () => l.gone ? goneSheet(l) : enter(l.code) },
  logo(l),
  h('span', { class: 'grow' }, h('b', {}, l.name),
    h('small', {}, [day(startOf(l)) + T(' à ') + hour(startOf(l)), l.end && lasted(l), l.place].filter(Boolean).join(' · ')),
    l.n > 0 && h('small', {}, T`${l.n} ${many(l.n) ? T('personnes') : T('personne')} · ${fmt1(l.total)}\u00a0EP en tout, ${fmt1(l.me)} pour toi`)),
  icon('chev')));

function goneSheet(l) {
  const d = sheet(l.name, h('p', {}, T('Cette soirée a été supprimée. Il ne reste que ce résumé.')),
    l.top?.length > 0 && podium(l.top),
    h('p', { class: 'muted' }, T`${day(startOf(l))} · ${fmt1(l.total || 0)}\u00a0EP en tout, ${fmt1(l.me || 0)} pour toi`),
    h('button', { class: 'btn ghost', onclick: () => { d.close(); prefs.lobbies = prefs.lobbies.filter(x => x.code !== l.code); savePrefs(); home(); } }, T('Retirer de l’historique')));
}

const podium = top => h('ol', { class: 'list' }, top.map(([name, v], i) => h('li', { class: 'item' },
  h('span', { class: 'medal' }, ['🥇', '🥈', '🥉'][i] || i + 1), h('span', { class: 'grow' }, h('b', {}, name)), h('span', { class: 'val' }, h('b', {}, fmt1(v)), '\u00a0EP'))));

const foot = () => h('footer', {},
  h('p', {}, T('Une pinte de 50\u00a0cl à 10\u00a0% = 10\u00a0EP, soit 5\u00a0cl d’alcool pur.')),
  h('p', {}, T('⚠️ À consommer avec modération. Restez maître de vous-même.')));

// ---------- soirée ----------

// Par l'historique quand on vient de l'accueil ; directement si le navigateur ne réagit pas.
function goHome() {
  if (!history.state?.party) return home();
  const c = code;
  history.back();
  setTimeout(() => { if (code === c && !document.querySelector('.hero')) home(); }, 250);
}
function enter(c) {
  stopWatch?.();
  code = c;
  data = null;
  active = store.uid;
  tab = 'drink';
  focus = null;
  span = null;
  only = [];
  nodes = {};
  missed = [];
  chatCount = 0;
  chatMax = CHAT;
  for (const k in places) delete places[k];
  wholeLog = false;
  chatView = 'all';
  setHash(c, !readCode(location.hash.slice(1)) && !!document.querySelector('.hero'));
  scrollTo(0, 0);
  fill($('app'), h('p', { class: 'boot' }, T('Ouverture de la soirée…')),
    h('p', { class: 'boot' }, h('button', { class: 'btn ghost', onclick: () => home() }, T('Retour'))));
  stopWatch = store.watch(c, d => {
    if (code !== c) return;
    if (d.gone) {
      forget();
      prefs.lobbies = prefs.lobbies.map(l => l.code === c ? { ...l, gone: true } : l);
      savePrefs();
      home();
      toast(T('Cette soirée a été supprimée.'));
      return;
    }
    const first = !data, wasClosed = closed();
    data = { ...d, foods: d.foods.filter(f => f.icon !== PEE && f.icon !== PUKE), pees: d.foods.filter(f => f.icon === PEE), pukes: d.foods.filter(f => f.icon === PUKE), ...sortMessages(d.messages, d.members), ...withThefts(d.drinks, d.messages, d.members) };
    if (!mine().some(m => m.id === active)) active = (mine().find(m => m.id === selfId()) || mine()[0])?.id ?? null;
    // En rejoignant une première soirée, on a enfin un pseudo : la carte peut partir.
    if (first) { catchUp(); social.sync(); }
    if (first || !$('lobby')) shell();
    if (!first && wasClosed !== closed() && tab === 'drink') scrollTo(0, 0);
    remember();
    refresh();
    notify();
    notifyGames(first);
    if (!first && wasClosed !== closed() && !isOwner()) banner(logo(data.lobby), closed() ? T('Soirée close') : T('Soirée rouverte'), closed() ? T('Le bilan est prêt.') : T('On peut de nouveau noter ses verres.'), () => { document.querySelectorAll('dialog[open]').forEach(x => x.close()); openTab('drink'); });
  });
}

// Les défis, la carte et les retours passent aussi par les messages : on les met à part du chat.
const SIDE = ['duel', 'geo', 'home', 'steal', 'kiss'];
// Verres volés. La base ne laisse pas toucher au verre d'un autre : un vol est un message, et chaque téléphone refait le partage.
// raw : volume d'origine. lost : ce qu'on lui a pris. theft : verre qui vient d'un vol. empty : verres pris en entier.
function withThefts(list, msgs, members) {
  const canon = id => members.find(p => p.id === id || p.links?.includes(id));
  const all = new Map(list.map(d => [root(d.id), { ...d, raw: d.vol, lost: [] }]));
  for (const x of msgs.filter(m => m.on === 'steal').sort((a, b) => a.at - b.at)) {
    let o;
    try { o = JSON.parse(x.text); } catch { continue; }
    const thief = canon(o?.m), at = Number.isFinite(o?.t) ? Math.min(o.t, x.at) : x.at;
    if (!thief || !(thief.by === (x.from || x.by) || thief.id === x.by) || typeof o.n !== 'string') continue;
    const src = all.get(String(o.d)), vol = Math.round(Math.min(Number(o.v), src ? src.vol : Infinity) * 100) / 100;
    if (src?.m === thief.id || !validDrink({ name: o.n, vol, abv: Number(o.a) })) continue;
    if (src) { src.vol = Math.round((src.vol - vol) * 100) / 100; src.lost.push({ by: thief.id, vol }); }
    all.set(x.id, { id: x.id, m: thief.id, by: x.by, name: o.n, vol, raw: vol, abv: Number(o.a), at, lost: [], theft: { from: src?.m || canon(o.f)?.id, msg: x } });
  }
  const out = [...all.values()];
  return { drinks: out.filter(d => d.vol > 0), empty: out.filter(d => !(d.vol > 0)) };
}
// Qui est bien rentré. « m » : une personne sans l'appli, notée par qui l'a ajoutée.
function readHomes(list, members) {
  const out = new Map();
  for (const x of list) {
    let id = x.by;
    try { id = JSON.parse(x.text)?.m || id; } catch {}
    const m = members.find(p => p.id === id || p.links?.includes(id));
    if (m && (id === x.by || m.by === (x.from || x.by))) out.set(m.id, { at: x.at, msg: x });
  }
  return out;
}
// Choppes : m avec w (dans la soirée) ou n (un prénom), notée par n'importe qui. Les deux personnes citées peuvent la faire retirer pour tout le monde.
const KISSES = [['😗', T('Smack')], ['😘', T('Petit bisou')], ['💋', T('Vraie pelle')], ['🔥', T('Torride')], ['🎯', T('Pour un gage')], ['🥴', T('À oublier')]];
const CHARM = [['😍', T('Canon')], ['😏', T('Séduisant(e)')], ['😊', T('Mignon(ne)')], ['🤷', T('Pas mon genre')]];
function readKisses(list, members) {
  const canon = id => members.find(p => p.id === id || p.links?.includes(id)), out = [], off = [];
  for (const x of list) {
    let o;
    try { o = JSON.parse(x.text); } catch { continue; }
    if (!o || typeof o !== 'object') continue;
    if (typeof o.no === 'string') { off.push([o.no, x.by]); continue; }
    const m = canon(o.m), w = typeof o.w === 'string' ? canon(o.w) : null;
    if (!m || w?.id === m.id) continue;
    out.push({ id: x.id, m: m.id, w: w?.id || null, name: w ? w.name : clean(typeof o.n === 'string' ? o.n : '', 20) || T('quelqu’un'), kind: KISSES[o.k] || KISSES[0], charm: CHARM[o.s] || null, from: m.id !== x.by && m.by !== (x.from || x.by) ? x.by : null, note: clean(typeof o.t === 'string' ? o.t : '', 200), at: x.at, msg: x });
  }
  const kept = out.filter(k => !off.some(([id, by]) => id === k.id && (by === k.w || by === k.m)));
  // Les deux l'ont notée chacun de leur côté : une seule fois.
  return kept.filter((k, i) => !k.w || !kept.slice(0, i).some(p => [p.m, p.w].includes(k.m) && [p.m, p.w].includes(k.w) && k.at - p.at < 20 * 60e3));
}
const kissesOf = id => data.kisses.filter(k => k.m === id || k.w === id);

function sortMessages(list, members) {
  const all = [...list].sort((a, b) => a.at - b.at);
  return { messages: all.filter(m => !SIDE.includes(m.on)), kisses: readKisses(all.filter(m => m.on === 'kiss'), members), homes: readHomes(all.filter(m => m.on === 'home'), members), duels: readDuels(all.filter(m => m.on === 'duel'), members), geo: readGeo(all.filter(m => m.on === 'geo')) };
}
const extra = on => async (obj, old, photo) => {
  if (!data.members.some(m => m.id === selfId())) { toast(T('Rejoins d’abord la soirée.')); return null; }
  try { return await store.addMessage(code, { text: JSON.stringify(obj), on, drop: old?.id, photo }); } catch (e) { onError(e); return null; }
};
const shared = {
  me: () => selfId(), name: id => nameOf(id), member: id => who(id), members: () => data.members,
  mineMsg: m => (m.from || m.by) === store.uid,
};
const duels = duelUI({ ...shared, duels: () => data?.duels || [], send: extra('duel'), remove: list => list.filter(m => shared.mineMsg(m) || isOwner()).forEach(m => store.deleteMessage(code, m.id)) });
const tellHome = extra('home');
const homeAdd = m => tellHome(m.id === selfId() ? { k: 1 } : { m: m.id }).then(ok => ok && toast(m.id === selfId() ? T('C’est noté, le groupe est prévenu.') : T`${m.name} : bien rentré.`));
let homeDraw = null;
function homeSheet() {
  const box = h('div', { class: 'f' });
  homeDraw = () => {
    const me = data.members.find(m => m.id === selfId()), done = data.homes, left = data.members.filter(m => !done.has(m.id));
    const undo = m => { const x = done.get(m.id).msg; return shared.mineMsg(x) && h('button', { class: 'link', onclick: () => store.deleteMessage(code, x.id) }, T('Annuler')); };
    fill(box,
      me && !done.has(me.id) && h('button', { class: 'btn', onclick: () => homeAdd(me) }, T('Je suis bien rentré')),
      h('p', { class: 'muted', role: 'status' }, left.length ? T`${done.size} sur ${data.members.length} à la maison.` : T('Tout le monde est bien rentré. 🎉')),
      h('ul', { class: 'list' }, [...left, ...data.members.filter(m => done.has(m.id)).sort((a, b) => done.get(b.id).at - done.get(a.id).at)].map(m => h('li', { class: 'item' }, avatar(m),
        h('span', { class: 'grow' }, h('b', {}, m.name), h('small', {}, done.has(m.id) ? T`🏠 à ${when(done.get(m.id).at)}` : T('Pas encore'))),
        done.has(m.id) ? undo(m) : m.id !== me?.id && m.by === store.uid && h('button', { class: 'btn mini', onclick: () => homeAdd(m) }, T('Rentré'))))),
      me && left.some(m => m.id !== me.id) && h('button', { class: 'btn ghost', onclick: () => { store.addMessage(code, { text: T('🏠 Tout le monde est bien rentré ? Appuie sur « Rentré » dans l’appli.') }).then(() => toast(T('Message envoyé dans le chat.')), onError); } }, T('Demander dans le chat')));
  };
  sheet(T('Bien rentré ?'), box).addEventListener('close', () => { homeDraw = null; });
  homeDraw();
}
const map = mapUI({ ...shared, lobby: () => data.lobby, geo: () => data.geo, drinks: () => data.drinks.filter(boozy), closed: () => closed(), inside: () => data.members.some(m => m.id === selfId()), local: t => local(t), send: extra('geo'),
  askWhere: () => { store.addMessage(code, { text: T('📍 Vous êtes où ? Ouvrez l’onglet Carte et appuyez sur « Je suis là ».') }).then(() => toast(T('Message envoyé dans le chat.')), onError); },
  remove: m => store.deleteMessage(code, m.id), canDelete: m => shared.mineMsg(m) || isOwner() });

const standings = () => data.members.map(m => [m.name, totalOf(m.id)]).sort((a, b) => b[1] - a[1]);

// L'historique garde l'essentiel sur ce téléphone, même sans réseau.
let rememberLater, ownDrop = false;
const forget = () => { clearTimeout(rememberLater); rememberLater = null; };
// Quitter la soirée ou l'appli pendant l'attente : le total du moment est le bon.
const settle = () => { if (rememberLater && data) remember(true); };
addEventListener('pagehide', settle);
function remember(sure) {
  forget();
  // C'est moi qui viens de supprimer : pas besoin d'attendre.
  if (ownDrop) { sure = true; ownDrop = false; }
  if (!data) return;
  const l = data.lobby;
  const x = {
    code, name: l.name, at: l.at, start: l.start, end: l.end, place: l.place, emoji: l.emoji, logo: l.logo,
    own: isOwner(), self: selfId(), n: data.members.length, total: sumEp(data.drinks), me: sumEp(data.drinks.filter(d => d.m === selfId())),
    top: standings().slice(0, 20),
    d: details(selfId(), data.drinks, data.pees, kissesOf(selfId()).length, data.duels.filter(d => d.st.done && d.st.win.includes(selfId())).length, new Map(data.members.map(m => [m.id, totalOf(m.id)]))),
    mates: data.members.filter(m => m.by === m.id && m.id !== store.uid && m.id !== selfId()).slice(0, 30).map(m => (m.links?.length ? [m.id, m.name, m.links] : [m.id, m.name])),
  };
  const old = prefs.lobbies.find(p => p.code === code);
  if (old && JSON.stringify(old) === JSON.stringify({ ...x })) return;
  // Une soirée qu'on supprime se vide avant de disparaître : on attend avant de croire à une baisse.
  if (!sure && old && (x.total < old.total || x.n < old.n)) { rememberLater = setTimeout(() => remember(true), 8000); return; }
  prefs.lobbies = [x, ...prefs.lobbies.filter(p => p.code !== code)].slice(0, 100);
  savePrefs();
}

const TABS = [['drink', '🍺', T('Boire')], ['chat', '💬', T('Chat')], ['map', '🗺️', T('Carte')], ['curve', '📈', T('Courbes')], ['rank', '🏆', T('Scores')], ['game', '🎲', T('Jeux')]];

function shell() {
  fill($('app'),
    h('header', { class: 'bar', id: 'lobby' },
      h('button', { class: 'ic', 'aria-label': T('Retour à l’accueil'), onclick: goHome }, icon('back')),
      h('button', { class: 'title grow', id: 'title', onclick: partySheet }),
      h('button', { class: 'ic', 'aria-label': T('Réglages de la soirée'), onclick: settingsSheet }, icon('gear')),
      h('button', { class: 'ic hot', id: 'invite', 'aria-label': T('Inviter'), onclick: () => closed() ? shareRecap() : shareSheet(code) }, icon('share'))),
    h('main', {},
      h('div', { id: 'pane-drink' },
        h('div', { id: 'due-in', hidden: true }),
        h('section', { id: 'people', class: 'people', 'aria-label': T('Participants') }),
        h('section', { id: 'meter', class: 'card meter' }),
        // La discussion reste en place quand le bilan se redessine : on ne perd pas ce qu'on écrit.
        h('div', { id: 'recap', hidden: true }, h('div', { id: 'recap-top' }),
          h('section', { id: 'talk' }, h('div', { class: 'sec-row', id: 'talk-head' }),
            h('div', { class: 'card' }, h('div', { id: 'talk-list' }), composer({ id: 'talk', hint: T('Écris au groupe'), send: m => store.addMessage(code, m) }))),
          h('div', { id: 'recap-rest' })),
        h('div', { id: 'adding' }, drinkPane()), h('div', { id: 'mylog' })),
      h('div', { id: 'pane-chat', hidden: true },
        h('div', { class: 'seg', id: 'chat-view' }), h('div', { id: 'chat-list' }),
        composer({ id: 'chat', hint: T('Écris au groupe'), cls: 'stick', send: m => store.addMessage(code, m) })),
      h('div', { id: 'pane-map', hidden: true }),
      h('div', { id: 'pane-curve', hidden: true }),
      h('div', { id: 'pane-rank', hidden: true }),
      h('div', { id: 'pane-game', hidden: true }, h('section', { id: 'duels' }), gamesPane(() => data.members.map(m => m.name)))),
    foot(),
    h('nav', { class: 'tabs', 'aria-label': T('Écrans') }, TABS.map(([id, e, label]) =>
      h('button', { id: 'tab-' + id, onclick: () => openTab(id) }, h('span', { 'aria-hidden': 'true' }, e), label))));
  drawChatView();
  map.mount($('pane-map'));
  openTab(tab);
  recipes();
  new IntersectionObserver(dots).observe(document.querySelector('#talk .composer'));
}

// Le chat reste collé au dernier message, même quand une photo finit de charger et prend de la place.
let stick = true;
const atEnd = () => innerHeight + scrollY > document.documentElement.scrollHeight - 160;
const toBottom = () => { stick = true; scrollTo(0, document.documentElement.scrollHeight); };
addEventListener('scroll', () => { if (tab === 'chat') stick = atEnd(); }, { passive: true });
document.addEventListener('load', e => { if (tab === 'chat' && stick && chatView === 'all' && e.target.tagName === 'IMG' && $('chat-list')?.contains(e.target)) toBottom(); }, true);
const places = {};
function openTab(id) {
  // Retoucher l'onglet du moment remonte en haut ; revenir sur un onglet retrouve sa place.
  const again = tab === id && !$('pane-' + id).hidden;
  if (!again) places[tab] = { y: scrollY, at: Date.now() };
  tab = id;
  for (const [t] of TABS) {
    $('pane-' + t).hidden = t !== id;
    t === id ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current');
  }
  document.querySelector('footer').hidden = id === 'chat';
  refresh();
  const p = places[id];
  if (id === 'chat') toBottom();
  else if (again) scrollTo({ top: 0, behavior: 'smooth' });
  else scrollTo(0, p && Date.now() - p.at < 180e3 ? p.y : 0);
  if (id === 'map') map.show();
}
const showMap = p => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (p) map.focus(p); openTab('map'); };

const totalOf = id => sumEp(data.drinks.filter(d => d.m === id));
const chatMsgs = () => data.messages.filter(m => !m.on);
// Un verre modifié est réécrit sous « identifiant~2 » : un vol y reste attaché.
const root = id => id?.split('~')[0];

function refresh() {
  if (!data || !$('lobby')) return;
  const l = data.lobby;
  document.title = l.name + ' · EP Tracker';
  if (!same($('title'), l)) fill($('title'), logo(l), h('span', { class: 'grow' }, h('b', {}, l.name),
    h('small', {}, `${l.end ? T('Terminée') : hour(startOf(l))}${l.place ? ' · ' + l.place : ''} · ${code}`)));

  $('tab-game').hidden = closed();
  $('invite').setAttribute('aria-label', closed() ? T('Partager le bilan') : T('Inviter'));
  if (closed() && tab === 'game' && !document.querySelector('dialog[open]')) return openTab('drink');
  if (!same($('tab-drink'), closed())) fill($('tab-drink'), h('span', { 'aria-hidden': 'true' }, closed() ? '🏁' : '🍺'), closed() ? T('Bilan') : T('Boire'));

  if (tab === 'drink') drawDrink();
  if (tab === 'chat') drawChat();
  if (tab === 'curve') drawCurves();
  if (tab === 'rank') drawRank();
  if (tab === 'game') drawDuels();
  duels.redraw();
  if (tab === 'map') map.redraw();
  homeDraw?.();
  peeLog?.();

  dots();
}
// Le dernier message du chat est sous les yeux, dans l'onglet ou dans le bilan.
function chatInView() {
  if (tab === 'chat') return chatView === 'all';
  if (tab !== 'drink' || !closed()) return false;
  const y = $('talk-list').getBoundingClientRect().bottom;
  return y > 60 && y < innerHeight - 60;
}
// Point sur l'onglet quand quelqu'un d'autre a écrit depuis la dernière visite.
function dots() {
  if (!data || !$('lobby')) return;
  $('tab-game').classList.toggle('new', tab !== 'game' && myTurns().length > 0);
  const seen = prefs.seen[code] ||= { chat: 0 };
  const last = Math.max(0, ...chatMsgs().filter(m => m.by !== selfId()).map(m => m.at));
  if ((tab === 'chat' || chatInView()) && last > seen.chat) { seen.chat = last; savePrefs(); }
  $('tab-chat').classList.toggle('new', last > seen.chat);
  const place = Math.max(0, ...data.geo.filter(g => !g.me && g.by !== selfId()).map(g => g.msg.at));
  if (tab === 'map' && place > (seen.map || 0)) { seen.map = place; savePrefs(); }
  $('tab-map').classList.toggle('new', !closed() && place > (seen.map || 0));
}

// ---------- notifications ----------

const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canPush = () => 'Notification' in window && 'serviceWorker' in navigator && !IOS && !window.EP_PREVIEW;

function goTo(m) {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (m.on?.startsWith('duel:')) { if (!closed()) { openTab('game'); duels.open(m.on.slice(5)); } return; }
  chatView = 'all';
  drawChatView();
  openTab('chat');
}

// Prévient pour chaque message du chat.
function notify() {
  if (!data.loaded) return;
  const me = data.members.find(m => m.id === selfId()), seen = prefs.seen[code];
  if (!me || !seen) return;
  const others = chatMsgs().filter(m => m.by !== selfId());
  // Première visite : on ne signale pas tout l'historique.
  // Mes messages comptent aussi : si je me détache d'un profil, ils ne reviennent pas en nouveautés.
  const from = seen.note, last = Math.max(0, ...data.messages.map(m => m.at));
  if (from == null || last > from) { seen.note = last; savePrefs(); }
  if (from == null) return;
  const fresh = others.filter(m => m.at > from);
  if (!fresh.length) return;
  const away = document.hidden;
  const list = fresh.filter(() => away || !chatInView());
  if (!list.length) return;

  const { m, title, text } = summary(list);
  navigator.vibrate?.(60);
  if (!away) { banner(avatar(who(m.by)), title, text, () => goTo(m)); return; }
  // En arrière-plan : le bandeau attend le retour, le téléphone prévient s'il en a le droit.
  missed.push(...list);
  navigator.setAppBadge?.(missed.length).catch(() => {});
  if (canPush() && Notification.permission === 'granted') navigator.serviceWorker.getRegistration().then(r => r?.showNotification(title, {
    body: text, icon: 'icon-192.png', tag: code + 'chat', renotify: true, data: { code, on: null },
  })).catch(() => {});
}
function summary(list) {
  const m = list.at(-1);
  return {
    m,
    title: list.length > 1 ? T`${list.length} nouveaux messages` : nameOf(m.by),
    text: (list.length > 1 ? nameOf(m.by) + T(' : ') : '') + (m.text || '📷 Photo'),
  };
}
const myTurns = () => (closed() ? [] : data.duels.filter(d => !d.st.done && !d.st.void && Date.now() - d.at < 6 * 3600e3 && d.st.todo.includes(selfId())));
function drawDuels() {
  if (!same($('duels'), data.duels.map(d => [d.id, d.st, d.hands.size]), data.members.map(m => [m.id, m.name, m.links, m.pic && mark(m.pic)]), Math.floor(Date.now() / 6e5))) duels.pane($('duels'));
}
// Défi reçu, tour de jouer, résultat, nouvelle étape : un bandeau, une fois par événement.
let told = new Set(), later = null;
function notifyGames(first) {
  if (first) { told = new Set(); later = null; }
  if (!data.loaded) return;
  const me = selfId(), news = [];
  const tell = (key, mute, make) => { if (told.has(key)) return; told.add(key); if (!mute) news.push(make()); };
  const base = first || !told.has('ready');
  told.add('ready');
  if (!closed()) for (const d of data.duels) {
    const there = duels.current() === d.id && !document.hidden, in1 = d.st.players.includes(me), last = [...d.hands].filter(([p]) => p !== me).sort((a, b) => b[1].msg.at - a[1].msg.at)[0]?.[0];
    const p = who(last || d.by), go = () => goTo({ on: 'duel:' + d.id });
    if (d.st.void) { if (d.by === me && d.st.refused) tell('no' + d.id, base || there, () => [avatar(who(d.st.refused)), T`${nameOf(d.st.refused)} refuse ton défi`, d.game.name, go]); continue; }
    if (d.st.done) { if (in1) tell('end' + d.id, base || there || !last || (d.hands.get(me)?.msg.at || 0) >= d.hands.get(last).msg.at, () => [avatar(p), T`${d.game.icon} ${d.game.name} : résultat`, verdict(d, shared), go]); continue; }
    if (!d.st.todo.includes(me)) continue;
    const mineSo = JSON.stringify(d.hands.get(me)?.v ?? null);
    tell('turn' + d.id + mineSo, base || there || (d.by === me && !d.hands.has(last)), () => (d.hands.has(me) || d.by === me ? [avatar(p), T('À toi de jouer'), T`${d.game.name} contre ${nameOf(p.id)}`, go] : [avatar(who(d.by)), d.st.players.length > 2 ? T`${nameOf(d.by)} défie tout le monde` : T`${nameOf(d.by)} te défie !`, `${d.game.icon} ${d.game.name}`, go]));
  }
  for (const g of data.geo) if (!g.me) tell('geo' + g.id, base || g.edited || shared.mineMsg(g.msg) || g.by === me || closed(), () => g.meet
    ? ['🚩', T`Rendez-vous : ${g.name}`, g.due ? T`À ${when(g.due)}, donné par ${nameOf(g.by)}` : T`Donné par ${nameOf(g.by)}`, () => showMap(g)]
    : ['📍', T`Nouvelle étape : ${g.name}`, T`Ajoutée par ${nameOf(g.by)}`, () => showMap(g)]);
  for (const d of [...data.drinks, ...data.empty]) if (d.theft) tell('steal' + d.id, base || shared.mineMsg(d.theft.msg) || !mine().some(m => m.id === d.theft.from), () => [avatar(who(d.m)), d.theft.from === me ? T`🥷 ${nameOf(d.m)} t’a volé ton verre` : T`🥷 ${nameOf(d.m)} a volé ${nameOf(d.theft.from)}`, T`${fmt(d.raw)}\u00a0cl de ${dn(plainName(d))}`, () => { document.querySelectorAll('dialog[open]').forEach(x => x.close()); drinkSheet(d); }]);
  for (const k of data.kisses) tell('kiss' + k.id, base || shared.mineMsg(k.msg) || closed(), () => [avatar(who(k.m)), k.m === me || k.w === me ? T`💋 ${nameOf(k.from || k.m)} a noté une choppe : toi et ${k.m === me ? k.name : nameOf(k.m)}` : T`💋 ${nameOf(k.m)} a choppé ${k.name}`, `${k.kind[0]} ${k.kind[1]}${k.note ? ' · ' + k.note : ''}`, () => { closeAll(); kissView(k.m); }]);
  for (const [id, x] of data.homes) if (Date.now() - x.at < 864e5) tell('home' + x.msg.id, base || shared.mineMsg(x.msg), () => [avatar(who(id)), T`${nameOf(id)} est à la maison`, T('🏠 Bien rentré'), () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); homeSheet(); }]);
  const n = news.at(-1);
  if (!n) return;
  navigator.vibrate?.(60);
  if (!document.hidden) { banner(...n); return; }
  later = n;
  if (canPush() && Notification.permission === 'granted') navigator.serviceWorker.getRegistration().then(r => r?.showNotification(n[1], { body: n[2], icon: 'icon-192.png', tag: code + 'jeu', renotify: true, data: { code } })).catch(() => {});
}
let missed = [];
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  navigator.clearAppBadge?.().catch(() => {});
  const list = missed;
  missed = [];
  if (later && data) { banner(...later); later = null; return; }
  if (!data || !list.length) return;
  const { m, title, text } = summary(list);
  if (tab !== 'chat' && !chatInView()) banner(avatar(who(m.by)), title, text, () => goTo(m));
});
navigator.serviceWorker?.addEventListener('message', e => {
  const d = e.data;
  if (d?.type === 'open' && data && d.code === code) goTo(d);
});

function askNotif() {
  Notification.requestPermission().then(p => {
    toast(p === 'granted' ? T('Notifications activées.') : T('Notifications refusées. Tu peux les réactiver dans les réglages du navigateur.'));
    if (data) { $('chat-list').memo = null; refresh(); }
  });
}

function notifSheet() {
  const p = canPush() ? Notification.permission : null;
  const d = sheet(T('Notifications'),
    h('p', {}, T('Un bandeau s’affiche dans l’appli à chaque message du groupe.')),
    IOS && h('p', { class: 'muted' }, T('Sur iPhone, tu ne peux pas être prévenu quand l’appli est en arrière-plan : un bandeau résume ce que tu as manqué quand tu y reviens.')),
    p && h('p', { class: 'muted' }, T('Ton téléphone peut aussi te prévenir quand l’appli reste ouverte en arrière-plan. Une fois fermée, elle ne reçoit plus rien.')),
    p === 'default' && h('button', { class: 'btn', onclick: () => { d.close(); askNotif(); } }, T('Activer sur ce téléphone')),
    p === 'granted' && h('p', { class: 'note' }, T('Activées sur ce téléphone.')),
    p === 'denied' && h('p', { class: 'note' }, T('Bloquées par le navigateur. Autorise-les dans les réglages du site.')));
}

// ---------- boire ----------

const dueNow = () => toClose({ ...data.lobby, code, own: isOwner() });
function drawDrink() {
  if (same($('pane-drink'), data.members, data.empty, data.drinks, data.foods, data.pees, data.pukes, data.kisses.map(k => [k.id, k.m, k.w]), [...data.homes.keys()], active, closed() && [data.lobby, data.messages, data.geo, data.duels.map(d => d.st)], dueNow())) return;
  for (const id of ['people', 'meter', 'adding', 'mylog']) $(id).hidden = closed();
  drawRecap();
  $('due-in').hidden = !dueNow();
  fill($('due-in'), dueNow() && h('section', { class: 'card due' }, h('h2', {}, T('La soirée est finie\u00a0?')),
    h('p', { class: 'muted' }, T('Clos-la pour figer les compteurs et voir le bilan.')),
    h('button', { class: 'btn', onclick: () => closeSheet(code) }, T('Clore la soirée')),
    h('button', { class: 'btn ghost', onclick: () => { snooze(code); refresh(); } }, T('Elle continue'))));
  if (closed()) return;
  fill($('pee-n'), peesOf(active));
  fill($('puke-n'), pukesOf(active).length);
  fill($('home-n'), data.homes.size);
  fill($('kiss-n'), kissesOf(active).length);
  fill($('water-n'), dryOf(active, true));
  fill($('soft-n'), dryOf(active, false));
  const me = mine();
  if (!me.length) {
    fill($('people'), h('p', { class: 'note grow' }, T('Tu ne fais plus partie de cette soirée.')),
      h('button', { class: 'btn', onclick: () => store.joinLobby(code, prefs.pseudo || T('Moi')).catch(onError) }, T('Revenir')));
    fill($('meter'));
    $('meter').hidden = true;
  } else {
    $('meter').hidden = false;
    const others = data.members.filter(m => !me.includes(m)).sort((a, b) => a.at - b.at);
    fill($('people'),
      me.map(m => h('button', {
        class: 'chip', 'aria-pressed': String(m.id === active),
        onclick: () => { active = m.id; refresh(); },
      }, avatar(m), h('span', {}, m.name, data.homes.has(m.id) && ' 🏠'), h('b', {}, fmt(totalOf(m.id))))),
      others.map(m => h('button', { class: 'chip other', 'aria-label': T`Voir la fiche de ${m.name}`, onclick: () => memberSheet(m.id) },
        avatar(m), h('span', {}, m.name, data.homes.has(m.id) && ' 🏠'), h('b', {}, fmt(totalOf(m.id))))),
      h('button', { class: 'chip add', onclick: guestSheet }, icon('plus'), T('Ajouter')));

    const v = totalOf(active), t = tierOf(v);
    fill($('meter'),
      h('div', { class: 'meter-top' },
        h('div', {}, h('h2', {}, nameOf(active)),
          h('span', { class: 'tier', style: { '--c': t.color } }, t.emoji + ' ' + t.title)),
        h('p', { class: 'big' }, h('b', {}, fmt1(v)), '\u00a0EP',
          h('small', {}, fmt1(v * PURE_CL_PER_EP) + T('\u00a0cl d’alcool pur')))),
      h('div', { class: 'gauge-t' }, h('span', {}, T('Progression soirée')), h('span', {}, T('Seuil : ') + GAUGE_MAX + '\u00a0EP')),
      h('div', { class: 'gauge' }, h('i', { style: { width: Math.min(v / GAUGE_MAX, 1) * 100 + '%' } })));
  }

  const own = data.drinks.filter(d => d.m === active && !d.theft).sort((a, b) => b.at - a.at);
  // Ses verres à lui : ceux déjà pris ce soir, puis ses recettes. Un appui en remet un.
  const seen = new Set(), soFar = [];
  for (const d of [...own.map(d => ({ name: d.name, vol: d.raw, abv: d.abv })), ...prefs.recipes]) {
    const k = `${d.name}|${d.vol}|${d.abv}`;
    if (seen.has(k) || !validDrink(d) || soFar.length >= 6) continue;
    seen.add(k);
    soFar.push(d);
  }
  $('again').hidden = !soFar.length;
  $('steal').hidden = !stealable().length;
  fill($('again'), h('h2', { class: 'sec' }, T('Tes verres')),
    h('div', { class: 'grid' }, soFar.map(d => h('button', { class: 'tile', onclick: () => drink(d) },
      h('span', { class: 'emo', 'aria-hidden': 'true' }, iconFor(d)),
      h('b', {}, dn(plainName(d))),
      h('small', {}, d.abv === 0 ? T`${fmt(d.vol)}\u00a0cl · sans alcool` : T`${fmt(d.vol)}\u00a0cl · ${fmt(ep(d.vol, d.abv))}\u00a0EP`)))));
  const log = journal(active), glasses = own.filter(boozy).length;
  fill($('mylog'), h('section', {},
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, active ? T('Journal de ') + nameOf(active) : T('Journal')),
      glasses > 0 && h('span', { class: 'muted' }, glasses + (many(glasses) ? T(' verres') : T(' verre')))),
    log.length === 0 ? h('p', { class: 'empty' }, T('Aucun verre pour l’instant. Santé\u00a0! 🥂')) :
      h('ul', { class: 'list' }, log.slice(0, wholeLog ? 999 : 8).map(d => row(d, true))),
    log.length > 8 && h('button', { class: 'btn ghost', onclick: () => { wholeLog = !wholeLog; $('pane-drink').memo = null; drawDrink(); } }, wholeLog ? T('Réduire le journal') : T`Voir tout le journal (${log.length})`)));
}

// ---------- soirée fermée ----------

const TITLES = { kiss: T('Le bourreau des cœurs'), water: T('Le mieux hydraté'), bac: T('Pic d’alcoolémie'), pee: T('Roi du pipi'), litre: T('La descente'), mix: T('L’explorateur'), strong: T('Le plus corsé'), steel: T('Vessie d’acier'), duel: T('Le champion des défis'), thief: T('Le pickpocket'), food: T('Le gourmand'), talk: T('Le bavard'), pics: T('Le paparazzi'), wise: T('Le sage') };
const plainName = d => d.name.replace(/ \([^)]*\)$/, '');
const DRINK_ICON = new Map([...CATALOG, ...DRINKS].map(d => [d.name, d.icon]));
const iconFor = d => d.icon || DRINK_ICON.get(d.name) || DRINK_ICON.get(plainName(d)) || (d.abv === 0 ? (isWater(d) ? '💧' : '🥤') : '🍹');

function drawRecap() {
  $('recap').hidden = !closed();
  if (!closed()) return ['recap-top', 'talk-head', 'talk-list', 'recap-rest'].forEach(id => fill($(id)));
  const l = data.lobby, n = data.drinks.filter(boozy).length, people = stats(), byEp = ranked(people, RANKS[0]);
  const place = v => byEp.findIndex(x => x.n === v), me = people.find(p => p.id === selfId());
  const stops = stopsOf(l, data.geo, data.drinks.filter(boozy));
  const sick = me ? pukesOf(me.id) : [];
  const go = (id, by) => () => { if (by) rankBy = by; openTab(id); };
  const head = (title, label, run) => h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, title), label && h('button', { class: 'link', onclick: run }, label));
  const key = (v, label) => h('p', {}, h('b', {}, v), h('small', {}, label));

  // Podium : le premier au milieu. Ex æquo, même marche.
  const top = byEp.filter(x => x.n > 0).slice(0, 3);
  const step = x => x && h('button', { class: 'step p' + (place(x.n) + 1), onclick: () => memberSheet(x.p.id) },
    avatar(x.p, 'mid'), h('b', {}, x.p.name), h('span', { class: 'block' }, h('i', { 'aria-hidden': 'true' }, ['🥇', '🥈', '🥉'][place(x.n)]), h('span', {}, fmt1(x.n) + '\u00a0EP')));

  // Titres : un gagnant par catégorie, seulement s'il y en a un vrai.
  const titles = RANKS.filter(r => TITLES[r.id]).map(r => {
    const rows = ranked(people, r), best = rows[0], ties = rows.filter(x => x.n === best?.n);
    if (!best || !rows.some(x => x.n > 0) || ties.length > 2 || (r.low && people.length < 3)) return null;
    return h('button', { class: 'tile', onclick: go('rank', r.id) }, h('span', { class: 'emo', 'aria-hidden': 'true' }, r.icon),
      h('small', {}, TITLES[r.id]), h('b', {}, ties.map(x => x.p.name).join(T(' et '))), h('small', { class: 'v' }, r.show(best.n)));
  }).filter(Boolean);

  // Verres par heure, regroupés si la soirée est très longue.
  const hours = data.drinks.filter(boozy).map(d => Math.floor(d.at / 3600e3)), h0 = Math.min(...hours), wide = Math.ceil((Math.max(...hours) - h0 + 1) / 12);
  const bins = n ? Array.from({ length: Math.floor((Math.max(...hours) - h0) / wide) + 1 }, (_, i) => ({ t: (h0 + i * wide) * 3600e3, n: hours.filter(x => Math.floor((x - h0) / wide) === i).length })) : [];
  const most = Math.max(...bins.map(b => b.n)), rush = bins.find(b => b.n === most), hh = t => new Date(t).getHours() + T('\u00a0h');

  // Les boissons les plus servies, toutes tailles confondues.
  const count = new Map();
  data.drinks.forEach(d => count.set(plainName(d), (count.get(plainName(d)) || 0) + 1));
  const menu = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).slice(0, 5);
  const pics = data.messages.filter(m => m.photo).reverse();
  const mineTop = me?.drinks.length > 0 && [...me.drinks.reduce((m, d) => m.set(plainName(d), (m.get(plainName(d)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];

  fill($('recap-top'),
    h('section', { class: 'card finale' }, logo(l, 'big'), h('h2', {}, l.name),
      h('p', { class: 'muted' }, lasted(l) ? T`${day(startOf(l))}, de ${hour(startOf(l))} à ${hour(l.end)}` : T`${day(startOf(l))} à ${hour(startOf(l))}`, l.place && h('span', {}, l.place)),
      h('div', { class: 'keys' }, lasted(l) ? key(lasted(l), T('de soirée')) : key(data.members.length, many(data.members.length) ? T('personnes') : T('personne')), key(n, many(n) ? T('verres') : T('verre')), key(fmt1(sumEp(data.drinks)), T('EP en tout'))),
      h('div', { class: 'faces' }, people.map(p => h('button', { 'aria-label': T`Voir la fiche de ${p.name}`, onclick: () => memberSheet(p.id) }, avatar(p)))),
      h('button', { class: 'btn', onclick: shareRecap }, icon('share'), T('Partager le bilan'))),
    !me && h('div', { class: 'note' }, T('Tu consultes cette soirée. '), h('button', { class: 'link', onclick: pickSheet }, T('J’y étais'))),

    top.length > 0 ? h('section', {}, head(T('Le podium'), people.length > 3 && T('Classement complet'), go('rank', 'ep')), h('div', { class: 'podium' }, step(top[1]), step(top[0]), step(top[2])))
      : h('p', { class: 'empty' }, T('Une soirée sans un seul verre. Respect. 😇')),

    me && h('section', {}, head(T('Ta soirée'), me.drinks.length + me.foods + me.pees + sick.length > 0 && T('Le détail'), () => memberSheet(me.id)), h('div', { class: 'card' },
      h('p', {}, me.ep > 0 ? [h('b', {}, T`${nth(place(me.ep) + 1)} sur ${people.length}`), `, ${tierOf(me.ep).emoji} ${tierOf(me.ep).title}`] : T('Pas un verre de la soirée. 😇')),
      h('div', { class: 'keys four-k' }, key(fmt1(me.ep), 'EP'), key(me.glasses, many(me.glasses) ? T('verres') : T('verre')), key(g2(me.bac), T('g/L au pic')), key(me.pees, many(me.pees) ? T('pipis') : T('pipi'))),
      mineTop && h('p', { class: 'muted' }, T`Ta boisson : ${dn(mineTop[0])}${mineTop[1] > 1 ? T`, ${mineTop[1]} fois` : ''}.`),
      sick.length > 0 && h('p', { class: 'muted' }, T`${sick.length}\u00a0${many(sick.length) ? T('vomis') : T('vomi')} : ${PUKES.map(([n, , k]) => [dn(k).toLowerCase(), sick.filter(x => x.name === n).length]).filter(x => x[1]).map(([k, x]) => (sick.length > 1 ? x + '\u00a0' : '') + k + (lang === 'fr' && x > 1 && !k.endsWith('s') ? 's' : '')).join(', ')}.`))));

  const back = data.homes.size, mineBack = me && data.homes.has(me.id);
  $('recap-top').append(h('section', {}, head(T('Bien rentrés ?'), T('Voir qui'), homeSheet), h('div', { class: 'card' },
    h('p', {}, back === people.length ? T('Tout le monde est à la maison. 🎉') : [h('b', {}, T`${back} sur ${people.length}`), T(' à la maison.')]),
    me && !mineBack && h('button', { class: 'btn ghost', onclick: () => homeAdd(me) }, T('🏠 Je suis bien rentré')))));

  // Les derniers messages du chat, avec de quoi répondre sans quitter le bilan.
  const msgs = chatMsgs();
  document.querySelector('#talk .composer').hidden = !me;
  fill($('talk-head'), h('h2', { class: 'sec' }, T('La discussion')), msgs.length > 0 && h('button', { class: 'link', onclick: () => { chatView = 'all'; drawChatView(); openTab('chat'); } }, msgs.length > 5 ? T`Les ${msgs.length} messages` : T('Ouvrir le chat')));
  fill($('talk-list'), rulesNote(), msgs.length ? h('ul', { class: 'msgs' }, msgs.slice(-5).map(bubble('talk'))) : h('p', { class: 'muted' }, me ? T('Raconte ta soirée, ou envoie les photos que tu as gardées.') : T('Aucun message.')));

  fill($('recap-rest'),
    titles.length > 0 && h('section', {}, head(T('Les titres')), h('div', { class: 'grid awards' }, titles)),

    bins.length > 1 && h('section', {}, head(T('Le rythme'), T('Les courbes'), go('curve')), h('div', { class: 'card' },
      h('p', {}, T('Heure de pointe : '), h('b', {}, hh(rush.t)), T`, ${most} verre${most > 1 ? 's' : ''}.`),
      h('div', { class: 'bars', role: 'img', 'aria-label': T('Verres par heure : ') + bins.map(b => `${hh(b.t)}, ${b.n}`).join(' ; ') },
        bins.map((b, i) => h('div', { class: b === rush ? 'max' : null }, h('small', {}, b.n || ''), h('i', { style: { height: Math.max(b.n / most * 100, b.n ? 4 : 1) + 'px' } }), h('small', {}, bins.length > 8 && i % 2 ? '\u00a0' : hh(b.t))))))),

    menu.length > 0 && h('section', {}, head(T('Au bar')), h('ul', { class: 'card menu' }, menu.map(([name, k]) =>
      h('li', {}, h('span', {}, dn(name)), h('b', {}, k), h('i', { style: { width: k / menu[0][1] * 100 + '%' } }))))),

    data.kisses.length > 0 && h('section', {}, head(T('Les choppes')), h('ul', { class: 'list' }, data.kisses.slice().reverse().slice(0, 30).map(k => kissRow(k)))),

    stops.length > 0 && (stops.length > 1 || stops[0].lat != null) && h('section', {}, head(T('Le parcours'), T('Voir la carte'), () => showMap()),
      walked(stops) > 0.05 && h('p', { class: 'muted' }, T`${stops.length} étapes, ${km(walked(stops))} à vol d’oiseau.`), stopRows(stops, showMap)),

    pics.length > 0 && h('section', {}, head(T('Les photos'), T('Tout voir'), () => { chatView = 'photos'; drawChatView(); openTab('chat'); }),
      h('div', { class: 'photos' }, pics.slice(0, 6).map(photo))),

    isOwner() && h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => closeSheet(code) }, T('Modifier l’heure de fin')), h('button', { class: 'btn ghost', onclick: reopen }, T('Rouvrir la soirée'))));
}

// Le bilan en texte, pour un groupe de discussion. Sans lien : il ouvrirait toute la soirée.
function shareRecap() {
  const l = data.lobby, people = stats(), n = data.drinks.filter(boozy).length, rows = ranked(people, RANKS[0]).filter(x => x.n > 0);
  const best = id => { const r = RANKS.find(x => x.id === id), x = ranked(people, r)[0]; return x?.n > 0 && T`${r.icon} ${TITLES[id]} : ${x.p.name}, ${r.show(x.n)}`; };
  const text = [`🏁 ${l.name}, ${day(startOf(l))}`,
    [lasted(l), `${people.length} ${many(people.length) ? T('personnes') : T('personne')}`, `${n} ${many(n) ? T('verres') : T('verre')}`, fmt1(sumEp(data.drinks)) + ' EP'].filter(Boolean).join(' · '), '',
    ...rows.slice(0, 3).map(x => `${['🥇', '🥈', '🥉'][rows.findIndex(y => y.n === x.n)]} ${x.p.name}, ${fmt1(x.n)} EP`),
    ...['pee', 'mix', 'talk'].map(best).filter(Boolean)].join('\n').replace(/\u00a0/g, ' ');
  const copy = () => navigator.clipboard.writeText(text).then(() => toast(T('Bilan copié. Colle-le dans ton groupe.')), () => toast(T('Copie impossible sur ce navigateur.')));
  navigator.share ? navigator.share({ text }).catch(e => { if (e.name !== 'AbortError') copy(); }) : copy();
}
// Clore, ou corriger l'heure de fin d'une soirée déjà close.
function closeSheet(c) {
  const l = code === c ? data.lobby : prefs.lobbies.find(x => x.code === c), fix = !!l.end, here = code === c, from = startOf(l);
  const box = h('div', { class: 'me-box' }), d = sheet(fix ? T('Heure de fin') : T`Clore « ${l.name} »\u00a0?`, box);
  const show = last => {
    // Close le lendemain : la fin proposée est la dernière chose notée, pas l'heure du réveil.
    const now = Date.now(), old = now >= nextDay(from), guess = last ? (now - last > 2 * 3600e3 ? last : now) : old ? Math.min(now, from) : now;
    let end = fix ? l.end : guess;
    const t = h('input', { id: 'end', type: 'datetime-local', value: local(end), max: local(now), ...(from < now ? { min: local(from) } : {}) });
    const note = h('p', { class: 'muted', role: 'status' }), picks = h('div', { class: 'grid' });
    const bad = () => (!Number.isFinite(end) ? T('Choisis une date et une heure.') : end > Date.now() + 60e3 ? T('Cette heure n’est pas encore passée.') : from <= now && Math.floor(end / 60e3) < Math.floor(from / 60e3) ? T`C’est avant le début (${when(from)}).` : null);
    const late = () => (here ? data.drinks.filter(x => boozy(x) && Math.floor(x.at / 60e3) > Math.floor(end / 60e3)).length : 0);
    const draw = () => {
      const n = bad() ? 0 : late();
      fill(note, bad() || [lasted({ ...l, end }) && T`Durée : ${lasted({ ...l, end })}.`, n > 0 && T` ${many(n) ? T`${n} verres notés` : T('Un verre noté')} après cette heure ${many(n) ? T('restent comptés') : T('reste compté')}.`]);
      fill(picks, [[now, T('Maintenant')], last && now - last > 5 * 60e3 && [last, T`Dernier ajout, ${hour(last)}`]].filter(Boolean).map(([x, label]) =>
        h('button', { type: 'button', class: 'btn ghost', 'aria-pressed': String(Math.floor(x / 60e3) === Math.floor(end / 60e3)), onclick: () => { end = x; t.value = local(x); draw(); } }, label)));
    };
    t.addEventListener('input', () => { end = new Date(t.value).getTime(); draw(); });
    draw();
    fill(box, !fix && h('p', { class: 'muted' }, T('Plus personne ne pourra ajouter de verre, de repas, de pipi ni de vomi. Tout reste dans l’historique : scores, courbes, chat et photos. Tu pourras la rouvrir.')),
      h('form', { class: 'me-box', onsubmit: e => {
        e.preventDefault();
        if (bad()) { toast(bad()); return t.focus(); }
        store.setEnd(c, Math.min(end, Date.now())).catch(onLink);
        setTimeout(() => social.beacon(), 1200);
        d.close();
        if (code !== c) enter(c); else if (!fix) openTab('drink');
        toast(fix ? T('Heure de fin corrigée.') : T('Soirée close, voici le bilan.'));
      } }, h('div', { class: 'f' }, h('label', { for: 'end' }, T('Heure de fin')), t), picks, note,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => d.close() }, T('Annuler')), h('button', { class: 'btn' }, fix ? T('Enregistrer') : T('Clore')))));
  };
  if (here) return show(Math.max(0, ...[data.drinks, data.foods, data.pees, data.pukes, data.messages].flat().map(x => x.at)));
  fill(box, h('p', { class: 'muted' }, T('Je cherche l’heure du dernier verre…')));
  store.lastAt(c).then(show).catch(e => { d.close(); onLink(e); });
}
function reopen() { store.setEnd(code, null).catch(onLink); setTimeout(() => social.beacon(), 1200); toast(T('Soirée rouverte.')); }

// Verres, repas, pipis et vomis mélangés, du plus récent au plus ancien. Un repas a une taille, un verre a un volume.
const both = () => [...data.drinks, ...data.empty, ...data.foods, ...data.pees, ...data.pukes].sort((a, b) => b.at - a.at);
// Eau et softs : notés dans le journal, mais pas comptés comme des verres d'alcool.
const boozy = d => d.abv > 0;
let wholeLog = false;
const isWater = d => d.abv === 0 && /^eau\b/.test(fold(d.name));
const dryOf = (id, water) => data.drinks.filter(d => d.m === id && d.abv === 0 && isWater(d) === water).length;
const journal = id => both().filter(x => x.m === id);
const peesOf = id => data.pees.filter(p => p.m === id).length;
const pukesOf = id => data.pukes.filter(p => p.m === id);
const isFood = x => x.size != null;
const SIZE = { 1: T('Grignotage'), 2: T('Repas') };

const canEdit = d => d.by === store.uid || d.m === selfId();
const canDelete = d => !(d.m && closed()) && (isOwner() || (d.m ? canEdit(d) : (d.from || d.by) === store.uid));
// Ce qui précise un ajout : volume et degré d'un verre, taille d'un repas, rien pour un pipi ou un vomi.
const detail = d => (!isFood(d) ? spec(d) : d.icon === PEE || d.icon === PUKE ? null : SIZE[d.size]);
const spec = d => (d.theft ? T`🥷 ${fmt(d.vol)}\u00a0cl à ${fmt(d.abv)}\u00a0%, volés à ${nameOf(d.theft.from)}` : d.lost?.length ? T`${d.vol > 0 ? T`Reste ${fmt(d.vol)}\u00a0cl sur ${fmt(d.raw)}` : T('Verre volé en entier')}, à ${fmt(d.abv)}\u00a0%. ${d.lost.map(x => T`${nameOf(x.by)} en a pris ${fmt(x.vol)}\u00a0cl`).join(', ')}` : T`${fmt(d.vol)}\u00a0cl à ${fmt(d.abv)}\u00a0%`);
function removeDrink(d) {
  const c = code;
  ownDrop = true;
  if (d.theft) {
    const { msg } = d.theft;
    store.deleteMessage(c, msg.id);
    toast(T('Vol annulé, le verre est rendu.'), shared.mineMsg(msg) && { label: T('Annuler'), run: () => store.addMessage(c, { text: msg.text, on: 'steal' }).catch(onError) });
    return;
  }
  store.deleteDrink(c, d.id);
  toast(T('Verre supprimé.'), canEdit(d) && { label: T('Annuler'), run: () => store.addDrink(c, d.m, { ...d, vol: d.raw }, d) });
}
function removeFood(f) {
  const c = code;
  store.deleteFood(c, f.id);
  toast(f.icon === PEE ? T('Pipi supprimé.') : f.icon === PUKE ? T('Vomi supprimé.') : T('Repas supprimé.'), canEdit(f) && { label: T('Annuler'), run: () => store.addFood(c, f.m, f, f) });
}
const remove = x => isFood(x) ? removeFood(x) : removeDrink(x);
const row = (d, del) => h('li', { class: 'item' },
  del && canEdit(d) && !closed() ? h('button', { class: 'time', 'aria-label': T`Changer la date et l’heure, ${when(d.at)}`, onclick: () => timeSheet(d) }, when(d.at)) : h('time', {}, when(d.at)),
  del && canChange(d) ? h('button', { class: 'grow edit', 'aria-label': T('Modifier ') + dn(d.name), onclick: () => editDrink(d) }, h('b', {}, dn(d.name)), h('small', {}, detail(d), icon('pen')))
    : !del && drinkActs(d).length ? h('button', { class: 'grow edit', 'aria-label': T`${dn(d.name)}, options`, onclick: () => drinkSheet(d) }, h('b', {}, dn(d.name)), h('small', {}, detail(d), icon('chev')))
    : h('span', { class: 'grow' }, h('b', {}, dn(d.name)), detail(d) && h('small', {}, detail(d))),
  isFood(d) ? h('span', { class: 'emo', 'aria-hidden': 'true' }, d.icon) : d.abv === 0 ? h('span', { class: 'emo', 'aria-hidden': 'true' }, isWater(d) ? '💧' : '🥤')
    : h('span', { class: 'val' }, h('b', {}, fmt(ep(d.vol, d.abv))), '\u00a0EP'),
  del && canDelete(d) && h('button', { class: 'ic small', 'aria-label': T('Supprimer ') + dn(d.name), onclick: () => remove(d) }, icon('trash')));

const canChange = d => !isFood(d) && !d.theft && canEdit(d) && !closed();

// Voler un verre : tout ou partie passe de l'autre à moi, avec les EP.
const canSteal = d => !isFood(d) && d.vol > 0 && !closed() && !!active && d.m !== active && data.members.some(m => m.id === d.m);
const stealable = () => (closed() ? [] : data.drinks.filter(canSteal).sort((a, b) => b.at - a.at));
function stealList() {
  // Sans recherche, les verres récents. Avec, toute la soirée : par boisson, prénom ou heure.
  const q = h('input', { type: 'search', id: 'steal-q', autocomplete: 'off', enterkeyhint: 'search', placeholder: T('Boisson, prénom ou heure'), 'aria-label': T('Chercher un verre à voler') });
  const out = h('div', { class: 'f' });
  const line = d => h('li', {}, h('button', { class: 'item', onclick: () => { s.close(); stealSheet(d); } }, avatar(who(d.m)),
    h('span', { class: 'grow' }, h('b', {}, dn(d.name)), h('small', {}, `${nameOf(d.m)} · ${when(d.at)}`)),
    h('span', { class: 'val vol' }, h('b', {}, fmt(d.vol), '\u00a0cl'), d.abv !== 0 && h('small', {}, fmt(ep(d.vol, d.abv)) + '\u00a0EP'))));
  const draw = () => {
    const words = fold(q.value).split(' ').filter(Boolean), all = stealable(), recent = all.filter(d => Date.now() - d.at < 6 * 3600e3);
    const list = words.length ? all.filter(d => { const t = ' ' + fold(`${d.name} ${dn(d.name)} ${nameOf(d.m)} ${when(d.at)}`); return words.every(w => t.includes(' ' + w)); }) : recent.length ? recent : all;
    fill(out, list.length ? h('ul', { class: 'list' }, list.slice(0, 40).map(line)) : h('p', { class: 'empty' }, words.length ? T`Aucun verre pour « ${q.value.trim()} ».` : T('Aucun verre à voler pour l’instant.')),
      list.length > 40 && h('p', { class: 'muted center' }, T`${list.length - 40} autres : précise ta recherche.`));
  };
  q.addEventListener('input', draw);
  const s = sheet(T('Voler un verre'), h('p', { class: 'muted' }, T('Tu lui as pris son verre en vrai ? Choisis lequel.')), h('div', { class: 'searchbox' }, icon('search'), q), out);
  s.classList.add('tall');
  draw();
}
function stealSheet(d) {
  const c = code, mineAll = mine().filter(p => p.id !== d.m), sipVol = Math.min(4, d.vol), cut = x => Math.round(x * 100) / 100;
  let m = mineAll.some(p => p.id === active) ? active : mineAll[0].id, part = cut(d.vol / 2);
  const seg = h('div', { class: 'seg' }), crew = h('div', { class: 'crew' }), sum = h('p', { class: 'result', role: 'status' });
  const vol = h('input', { id: 's-vol', inputmode: 'decimal', autocomplete: 'off', value: fmt(part) });
  const draw = () => {
    fill(seg, [[T('Gorgée'), sipVol], [T('Un quart'), cut(d.vol / 4)], [T('La moitié'), cut(d.vol / 2)], [T('Tout'), d.vol]].map(([t, v]) => h('button', { type: 'button', 'aria-pressed': String(part === v), onclick: () => { part = v; vol.value = fmt(v); draw(); } }, t)));
    fill(crew, mineAll.map(p => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(p.id === m), onclick: () => { m = p.id; draw(); } }, avatar(p), h('span', {}, p.name))));
    fill(sum, part > 0 && part <= d.vol ? T`Tu prends ${fmt(ep(part, d.abv))}\u00a0EP. ${part < d.vol ? T`Il reste ${fmt(cut(d.vol - part))}\u00a0cl à ${nameOf(d.m)}.` : T`${nameOf(d.m)} n’a plus rien.`}` : T`Entre 0 et ${fmt(d.vol)}\u00a0cl.`);
  };
  vol.addEventListener('input', () => { part = num(vol.value); draw(); });
  const s = sheet(T('🥷 Voler ce verre'), h('p', {}, T`${dn(d.name)}, ${fmt(d.vol)}\u00a0cl, à ${nameOf(d.m)}`), h('form', { onsubmit: async e => {
    e.preventDefault();
    if (!(part > 0 && part <= d.vol)) return toast(T`Choisis entre 0 et ${fmt(d.vol)}\u00a0cl.`);
    s.close();
    const id = await extra('steal')({ d: root(d.id), m, f: d.m, n: d.name, v: part, a: d.abv, t: Date.now() });
    if (!id) return;
    navigator.vibrate?.([40, 30, 40]);
    toast(T`Volé à ${nameOf(d.m)} : +${fmt(ep(part, d.abv))}\u00a0EP`, { label: T('Annuler'), run: () => { ownDrop = true; store.deleteMessage(c, id); } });
  } }, seg, h('div', { class: 'f' }, h('label', { for: 's-vol' }, T('Ou combien de cl exactement')), vol), mineAll.length > 1 && h('span', { class: 'lab' }, T('Le voleur')), mineAll.length > 1 && crew, sum, h('button', { class: 'btn' }, T('Voler'))));
  draw();
}

function editDrink(d) {
  const c = code, field = (id, label, value, props) => { const input = h('input', { id, value, autocomplete: 'off', ...props }); return [input, h('div', { class: 'f' }, h('label', { for: id }, label), input)]; };
  const [name, nameF] = field('e-name', T('Boisson'), dn(d.name), { maxlength: 60 });
  const [vol, volF] = field('e-vol', d.lost.length ? T('Volume au départ (cl)') : T('Volume (cl)'), fmt(d.raw), { inputmode: 'decimal' });
  const [abv, abvF] = field('e-abv', T('Degré (%)'), fmt(d.abv), { inputmode: 'decimal' });
  const [at, atF] = field('e-at', T('Date et heure'), local(d.at), { type: 'datetime-local', max: local(Date.now()) });
  const sum = h('p', { class: 'result', role: 'status' }), crew = h('div', { class: 'crew' }), list = mine();
  let m = d.m;
  const read = () => {
    const v = num(vol.value), t = clean(name.value, 60), n = t === dn(d.name) ? d.name : t;
    // « Bière (Pinte) » passée à 25 cl n'est plus une pinte.
    return { name: n === d.name && v !== d.raw ? plainName(d) : n, vol: v, abv: num(abv.value) };
  };
  const draw = () => {
    const x = read();
    fill(sum, x.vol > 0 && x.abv >= 0 ? `${fmt(ep(x.vol, x.abv))}\u00a0EP` : '');
    fill(crew, list.map(p => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(p.id === m), onclick: () => { m = p.id; draw(); } }, avatar(p), h('span', {}, p.name))));
  };
  vol.addEventListener('input', draw);
  abv.addEventListener('input', draw);
  const s = sheet(T('Modifier le verre'), h('form', { onsubmit: e => {
    e.preventDefault();
    const x = read(), t = at.value === local(d.at) ? d.at : new Date(at.value).getTime();
    if (!validDrink(x)) return toast(T('Vérifie le nom, le volume et le degré.'));
    if (!Number.isFinite(t)) return at.focus();
    if (t > Date.now() + 60e3) return toast(T('Cette date est dans le futur.'));
    s.close();
    if (x.name === d.name && x.vol === d.raw && x.abv === d.abv && m === d.m) { if (t !== d.at) store.setDrink(c, d.id, { at: t }); }
    else {
      const [base, n] = d.id.split('~');
      ownDrop = true;
      store.replaceDrink(c, d.id, m, x, { id: `${base}~${(Number(n) || 1) + 1}`, at: t });
    }
    toast(T('Verre modifié.'));
  } }, nameF, h('div', { class: 'grid' }, volF, abvF), atF, list.length > 1 && h('span', { class: 'lab' }, T('Bu par')), list.length > 1 && crew, sum, h('button', { class: 'btn' }, T('Enregistrer'))),
    canDelete(d) && h('button', { class: 'btn ghost', onclick: () => { s.close(); remove(d); } }, T('Supprimer ce verre')));
  draw();
}

// Un verre noté en retard fausse la courbe : on peut corriger son heure.
function timeSheet(d) {
  const c = code;
  const set = at => { isFood(d) ? store.setFood(c, d.id, { at }) : store.setDrink(c, d.id, { at }); s.close(); toast(T('Corrigé : ') + when(at) + '.'); };
  const t = h('input', { id: 'at', type: 'datetime-local', value: local(d.at), max: local(Date.now()) });
  const s = sheet(T('C’était quand\u00a0?'), h('p', { class: 'muted' }, isFood(d) ? dn(d.name) : dn(d.name) + T(' : le moment où tu l’as commencé.')),
    h('div', { class: 'grid' }, [[15, T('15 min plus tôt')], [30, T('30 min plus tôt')], [60, T('1 h plus tôt')], [120, T('2 h plus tôt')]].map(([m, l]) =>
      h('button', { class: 'btn ghost', onclick: () => set(d.at - m * 60e3) }, l))),
    h('form', { onsubmit: e => {
      e.preventDefault();
      const at = new Date(t.value).getTime();
      if (!Number.isFinite(at)) return t.focus();
      if (at > Date.now() + 60e3) return toast(T('Cette date est dans le futur.'));
      set(at);
    } }, h('label', { for: 'at' }, T('Date et heure exactes')), h('div', { class: 'row' }, t, h('button', { class: 'btn auto' }, T('Valider')))));
}

// ago : part du verre déjà bue (0 = je commence, 0.5 = en cours, 1 = fini à l'instant).
function drink(d, ago = 0) {
  if (closed()) { toast(CLOSED); return false; }
  if (!active) { toast(T('Rejoins d’abord la soirée.')); return false; }
  if (!validDrink(d)) { toast(T('Vérifie le volume et le degré.')); return false; }
  const c = code, name = nameOf(active);
  const id = store.addDrink(c, active, { name: d.name, vol: d.vol, abv: d.abv },
    ago ? { id: newId(), at: Date.now() - ago * sipTime(d) * 3600e3 } : undefined);
  navigator.vibrate?.(50);
  toast(d.abv === 0 ? T`${name} : ${dn(plainName(d))} ${isWater(d) ? '💧' : '🥤'}` : T`${name} : +${fmt(ep(d.vol, d.abv))}\u00a0EP`, { label: T('Annuler'), run: () => store.deleteDrink(c, id) });
  return true;
}

function eat(name, icon, size) {
  if (closed()) { toast(CLOSED); return; }
  if (!active) { toast(T('Rejoins d’abord la soirée.')); return; }
  if (data.oldRules) { toast(OLD_RULES); return; }
  const c = code, id = store.addFood(c, active, { name, icon, size });
  toast(T`${nameOf(active)} : ${dn(name)} ${icon}`, { label: T('Annuler'), run: () => store.deleteFood(c, id) });
}
const PEES = [['Petit pipi', '💧', 'Petit'], ['Pipi moyen', '💦', 'Moyen'], ['Gros pipi', '🌊', 'Gros']];
const PUKES = [['Vomi technique', '🎯', 'Technique'], ['Vomi maîtrisé', '😎', 'Maîtrisé'], ['Vomi subi', '🌪️', 'Subi']];
const pee = () => tally(T('Pipi'), PEES, PEE, () => data.pees);
const puke = () => tally(T('Vomi'), PUKES, PUKE, () => data.pukes,
  h('p', { class: 'note' }, T('De l’eau par petites gorgées, et on ne laisse pas la personne seule. Elle ne répond plus ou respire mal\u00a0? Allonge-la sur le côté et appelle le '), h('a', { href: 'tel:112' }, '112'), '.'),
  h('p', { class: 'muted' }, T('Vomir ne fait pas redescendre l’alcoolémie : ce qui est passé dans le sang y reste. La courbe ne change pas.')));
// Un choix, noté d'un geste, et la liste de ce qui est déjà noté.
function tally(title, kinds, ico, rows, ...notes) {
  if (!active) { toast(T('Rejoins d’abord la soirée.')); return; }
  const id = active, log = h('div', { class: 'f' });
  const draw = () => {
    const list = rows().filter(p => p.m === id).sort((a, b) => b.at - a.at);
    fill(log, list.length > 0 && [h('span', { class: 'lab' }, T`Déjà ${list.length} ce soir`), h('ul', { class: 'list' }, list.map(p => row(p, true)))]);
  };
  const d = sheet(T`${title} de ${nameOf(id)}`, h('div', { class: 'pees' }, kinds.map(([name, emo, label]) =>
    h('button', { class: 'btn ghost', onclick: () => { d.close(); eat(name, ico, 1); } }, h('span', { 'aria-hidden': 'true' }, emo), dn(label)))), notes, log);
  peeLog = draw;
  d.addEventListener('close', () => { peeLog = null; });
  draw();
}
const WATER = [['Verre', 25], ['Grand verre', 33], ['Pinte ou gourde', 50], ['Grande bouteille', 150]];
function waterSheet() {
  const d = sheet(T('💧 Un verre d’eau'), vols(WATER, 0, (f, v) => { if (drink({ name: `Eau (${f})`, vol: v, abv: 0 })) d.close(); }),
    h('p', { class: 'muted' }, T('Boire de l’eau aide à se sentir mieux, mais ne fait pas baisser l’alcoolémie.')));
}
const SOFTS = [['🥤', 'Coca'], ['🥤', 'Coca zéro'], ['🍋', 'Limonade'], ['🍊', 'Orangina'], ['🍑', 'Thé glacé'], ['🧃', 'Jus de fruits'], ['🍓', 'Sirop à l’eau'], ['🫧', 'Eau gazeuse'], ['🌿', 'Tonic'], ['⚡', 'Boisson énergisante'], ['🍹', 'Mocktail'], ['☕', 'Café']];
const CUPS = [['Verre', 25], ['Canette', 33], ['Pinte', 50]];
function softSheet() {
  let cup = 0;
  const name = h('input', { id: 'soft-name', maxlength: 40, autocomplete: 'off', placeholder: T('ex : jus de cranberry') }), seg = h('div', { class: 'seg' });
  const draw = () => fill(seg, CUPS.map(([t, v], i) => h('button', { type: 'button', 'aria-pressed': String(cup === i), onclick: () => { cup = i; draw(); } }, `${dn(t)} ${v}\u00a0cl`)));
  const go = n => { if (drink({ name: `${n} (${CUPS[cup][0]})`, vol: CUPS[cup][1], abv: 0 })) d.close(); };
  draw();
  const d = sheet(T('🥤 Un soft'), seg,
    h('div', { class: 'grid' }, SOFTS.map(([i, n]) => h('button', { class: 'level', onclick: () => go(n) }, h('span', { 'aria-hidden': 'true' }, i), dn(n)))),
    h('form', { onsubmit: e => { e.preventDefault(); const n = clean(name.value, 40); n ? go(n) : name.focus(); } },
      h('label', { for: 'soft-name' }, T('Autre chose')), name, h('button', { class: 'btn' }, T('Ajouter'))));
}

function foodSheet() {
  let size = 2;
  const name = h('input', { id: 'food', maxlength: 40, autocomplete: 'off', placeholder: T('ex : tacos trois viandes') });
  const seg = h('div', { class: 'seg' });
  const draw = () => fill(seg, [1, 2].map(v => h('button', { type: 'button', 'aria-pressed': String(size === v), onclick: () => { size = v; draw(); } }, SIZE[v])));
  draw();
  const d = sheet(T('Qu’as-tu mangé\u00a0?'),
    h('div', { class: 'grid' }, FOODS.map(([i, n, s]) => h('button', { class: 'level', onclick: () => { d.close(); eat(n, i, s); } }, h('span', { 'aria-hidden': 'true' }, i), dn(n)))),
    h('form', { onsubmit: e => {
      e.preventDefault();
      const n = clean(name.value, 40);
      if (!n) return name.focus();
      d.close();
      eat(n, '🍴', size);
    } }, h('label', { for: 'food' }, T('Autre chose')), name, seg, h('button', { class: 'btn' }, T('Ajouter'))),
    h('p', { class: 'muted' }, T('Manger ralentit la montée de l’alcool dans la courbe. Ça ne l’élimine pas plus vite.')));
}

const vols = (list, abv, run) => h('ul', { class: 'list' }, list.map(([f, vol]) => h('li', {},
  h('button', { type: 'button', class: 'item', onclick: () => run(f, vol) },
    h('span', { class: 'grow' }, h('b', {}, dn(f))),
    h('span', { class: 'val vol' }, h('b', {}, fmt(vol), '\u00a0cl'), abv !== 0 && h('small', {}, fmt(ep(vol, abv)) + '\u00a0EP'))))));

const drinkGrid = () => h('div', { class: 'grid', id: 'all-drinks' }, DRINKS.map(k =>
  h('button', { class: 'tile', onclick: () => pickDrink({ ...k, vols: k.formats }) },
    h('span', { class: 'emo', 'aria-hidden': 'true' }, k.icon),
    h('b', {}, dn(k.name)), h('small', {}, fmt(k.abv) + '\u00a0%'))));

// Liste de résultats du catalogue, tronquée pour rester fluide.
const results = (rows, run) => h('ul', { class: 'list' }, rows.slice(0, 40).map(d => h('li', {},
  h('button', { type: 'button', class: 'item', onclick: () => run(d) },
    h('span', { class: 'emo', 'aria-hidden': 'true' }, d.icon),
    h('span', { class: 'grow' }, h('b', {}, dn(d.name)), h('small', {}, CATS[d.cat].label)),
    h('span', { class: 'val' }, h('b', {}, fmt(d.abv)), '\u00a0%')))));

function drinkPane() {
  let cat = null;
  const q = h('input', { id: 'q', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: T`Chercher parmi ${CATALOG.length} boissons`, 'aria-label': T('Chercher une boisson') });
  const out = h('div', { id: 'found' }), cats = h('div', { class: 'people cats' });
  const quick = h('div', { id: 'quick' },
    h('section', { id: 'again', class: 'sect', hidden: true }),
    h('section', { class: 'sect' }, h('h2', { class: 'sec' }, T('Les classiques')), drinkGrid()),
    h('section', { class: 'sect' },
      h('button', { class: 'btn ghost', id: 'custom', onclick: mixSheet }, T('🍹 Cocktail ou verre sur-mesure')),
      h('button', { class: 'btn ghost', id: 'steal', hidden: true, onclick: stealList }, T('🥷 Voler un verre'))));

  const draw = () => {
    const on = q.value.trim() || cat;
    fill(cats, Object.entries(CATS).map(([id, c]) => h('button', { class: 'chip', 'aria-pressed': String(cat === id), onclick: () => { cat = cat === id ? null : id; draw(); } }, c.icon + ' ' + c.label)));
    cats.hidden = !on && document.activeElement !== q;
    quick.hidden = !!on;
    if (!on) return fill(out);
    const rows = search(q.value, { cat });
    const typed = clean(q.value, 50);
    fill(out, rows.length > 0 && results(rows, pickDrink),
      rows.length > 40 && h('p', { class: 'muted center' }, T`${rows.length - 40} autres : précise ta recherche.`),
      typed && h('button', { class: 'btn ghost', onclick: () => pickDrink({ name: typed, abv: null, icon: '🍶', vols: [['Shot', 3], ['Verre', 12.5], ['Demi', 25], ['Pinte', 50]] }) },
        rows.length ? T`Pas dans la liste ? Ajouter « ${typed} »` : T`« ${typed} » n’est pas dans la liste. L’ajouter`));
  };
  q.addEventListener('input', draw);
  q.addEventListener('focus', () => { cats.hidden = false; });
  draw();
  // Sous les boissons, juste avant le journal.
  const quickActs = h('section', { class: 'sect' }, h('h2', { class: 'sec' }, T('Autre à noter')), h('div', { class: 'grid acts' },
    [['water', '💧', T('Eau'), waterSheet, true], ['soft', '🥤', T('Soft'), softSheet, true], ['pee', PEE, T('Pipi'), pee, true], ['puke', PUKE, T('Vomi'), puke, true], ['ate', '🍽️', T('Mangé'), foodSheet], ['kiss', '💋', T('Choppe'), kissSheet, true], ['home', '🏠', T('Rentré'), homeSheet, true]].map(([id, e, label, run, n]) =>
      h('button', { class: 'item eat', id, onclick: run }, h('span', { class: 'emo', 'aria-hidden': 'true' }, e), h('b', {}, label), n && h('span', { class: 'n', id: id + '-n' }, '0')))));
  return [h('div', { class: 'searchbox' }, icon('search'), q), cats, out, quick, quickActs];
}

// Cocktails, boisson libre et recettes : un panneau, plutôt qu'un deuxième onglet.
function mixSheet() {
  const s = sheet(T('Cocktail ou verre sur-mesure'), h('div', { id: 'recipes' }), ...mixForms());
  s.classList.add('tall');
  recipes();
}

function pickDrink(k) {
  const abv = h('input', { id: 'p-abv', inputmode: 'decimal', autocomplete: 'off', value: k.abv == null ? '' : fmt(k.abv), placeholder: T('ex : 12') });
  const vol = h('input', { id: 'p-vol', inputmode: 'decimal', autocomplete: 'off', placeholder: T('ex : 33') });
  const list = h('div', {}), state = h('div', { class: 'seg' });
  let ago = 0;
  const drawState = () => fill(state, [[T('Je commence'), 0], [T('En cours'), 0.5], [T('Déjà bu'), 1]].map(([t, v]) =>
    h('button', { type: 'button', 'aria-pressed': String(ago === v), onclick: () => { ago = v; drawState(); } }, t)));
  drawState();
  const go = (f, v) => {
    const a = num(abv.value);
    if (!(a >= 0 && a <= 100)) { toast(T('Indique le degré.')); abv.focus(); return; }
    const x = { name: clean(f ? `${k.name} (${f})` : k.name, 60), vol: v, abv: a };
    if (!drink(x, ago)) return;
    // Ce qui sort du catalogue est gardé dans les recettes pour la prochaine fois.
    if (k.abv !== a || !f) { addRecipe(x); savePrefs(); recipes(); }
    d.close();
  };
  const draw = () => fill(list, vols(k.vols, num(abv.value) || 0, go));
  abv.addEventListener('input', draw);
  const step = (by, sign, label) => h('button', { type: 'button', class: 'btn ghost step', 'aria-label': label, onclick: () => {
    abv.value = fmt(Math.min(100, Math.max(0, (num(abv.value) || 0) + by)));
    draw();
  } }, sign);
  draw();
  const d = sheet(k.icon + ' ' + dn(k.name),
    h('div', { class: 'f' }, h('label', { for: 'p-abv' }, T('Degré (%), à corriger si besoin')),
      h('div', { class: 'row' }, step(-0.5, '−', T('Baisser le degré')), abv, step(0.5, '+', T('Augmenter le degré')))),
    state, list,
    h('form', { onsubmit: e => { e.preventDefault(); go(null, num(vol.value)); } },
      h('label', { for: 'p-vol' }, T('Autre volume (cl)')), h('div', { class: 'row' }, vol, h('button', { class: 'btn auto' }, T('Ajouter')))));
  if (k.abv == null) abv.focus();
}

function mixForms() {
  const field = (id, label, props) => h('div', { class: 'f' }, h('label', { for: id }, label), h('input', { id, autocomplete: 'off', ...props }));
  const dec = { inputmode: 'decimal' };
  const val = f => f.querySelector('input').value;

  // Cocktail
  let base = CATALOG.find(d => d.name === 'Ricard');
  const baseBtn = h('button', { type: 'button', class: 'pick', id: 'base', onclick: () => baseSheet(d => { base = d; cAbv.querySelector('input').value = fmt(d.abv); drawC(); }) });
  const cName = field('c-name', T('Nom (facultatif)'), { maxlength: 50, placeholder: T('ex : Mojito maison') });
  const cAbv = field('c-abv', T('Degré de l’alcool (%)'), { ...dec, value: '45' });
  const cVol = field('c-vol', T('Volume du verre (cl)'), { ...dec, value: '25' });
  const range = h('input', { id: 'ratio', type: 'range', min: 0, max: 3, step: 1, value: '1' });
  const cOut = h('p', { class: 'out', 'aria-live': 'polite' });

  const cocktail = () => {
    const r = RATIOS[range.value];
    return { r, d: { name: `${clean(val(cName), 50) || clean(base.name, 50)} (${r.text})`, vol: num(val(cVol)), abv: Math.round(num(val(cAbv)) * r.factor * 10) / 10 } };
  };
  const drawC = () => {
    const { r, d } = cocktail();
    fill(baseBtn, h('span', {}, dn(base.name)), icon('chev'));
    range.setAttribute('aria-valuetext', r.text + ', ' + r.label);
    fill(cOut, h('span', {}, `${r.text} · ${r.label}`),
      validDrink(d) ? h('span', {}, fmt(d.abv) + '\u00a0% · ', h('b', {}, fmt(ep(d.vol, d.abv)) + '\u00a0EP')) : h('span', {}, T('Volume ou degré à vérifier')));
  };
  const add = d => {
    if (!drink(d)) return false;
    addRecipe(d);
    savePrefs();
    recipes();
    return true;
  };
  const f1 = h('form', { class: 'card', oninput: drawC, onsubmit: e => {
    e.preventDefault();
    if (add(cocktail().d)) { cName.querySelector('input').value = ''; drawC(); }
  } }, h('h2', {}, T('Cocktail')), cName,
    h('div', { class: 'two' }, h('div', { class: 'f' }, h('label', { for: 'base' }, T('Base')), baseBtn), cAbv),
    h('label', { for: 'ratio' }, T('Proportion alcool / soft')), range, cOut, cVol,
    h('button', { class: 'btn' }, T('Consommer ce cocktail')));

  // Boisson libre
  const lName = field('l-name', T('Nom'), { maxlength: 60, placeholder: T('ex : IPA artisanale') });
  const lVol = field('l-vol', T('Volume (cl)'), { ...dec, placeholder: T('ex : 50') });
  const lAbv = field('l-abv', T('Degré (%)'), { ...dec, placeholder: T('ex : 8,5') });
  const lOut = h('p', { class: 'out', 'aria-live': 'polite' });
  const free = () => ({ name: clean(val(lName), 60) || 'Boisson perso', vol: num(val(lVol)), abv: num(val(lAbv)) });
  const drawL = () => { const d = free(); fill(lOut, h('span', {}, T('Calcul')), h('b', {}, (validDrink(d) ? fmt(ep(d.vol, d.abv)) : '0') + '\u00a0EP')); };
  const f2 = h('form', { class: 'card', oninput: drawL, onsubmit: e => {
    e.preventDefault();
    if (add(free())) { e.target.reset(); drawL(); }
  } }, h('h2', {}, T('Boisson libre')), lName, h('div', { class: 'two' }, lVol, lAbv), lOut,
    h('button', { class: 'btn' }, T('Consommer')));

  drawC();
  drawL();
  return [f1, f2];
}

function baseSheet(run) {
  const only = ['spirit', 'anise', 'liqueur', 'aperitif', 'wine', 'bubbly', 'beer'];
  const q = h('input', { id: 'bq', type: 'search', autocomplete: 'off', placeholder: T('ex : vodka, rhum, Get 27'), 'aria-label': T('Chercher une base') });
  const out = h('div', {});
  const draw = () => {
    const rows = search(q.value, { only });
    if (!q.value.trim()) rows.sort((a, b) => only.indexOf(a.cat) - only.indexOf(b.cat));
    fill(out, rows.length ? results(rows, d => { s.close(); run(d); }) : h('p', { class: 'empty' }, T('Rien trouvé. Garde une base proche et corrige le degré.')));
  };
  q.addEventListener('input', draw);
  draw();
  const s = sheet(T('Choisir la base'), h('div', { class: 'searchbox' }, icon('search'), q), out);
  s.classList.add('tall');
}

function recipes() {
  if (!$('recipes')) return;
  fill($('recipes'), prefs.recipes.length > 0 && h('section', {}, h('h2', { class: 'sec' }, T('Mes recettes')),
    h('ul', { class: 'list scroll-y' }, prefs.recipes.map(r => h('li', { class: 'item' },
      h('span', { class: 'grow' }, h('b', {}, dn(r.name)), h('small', {}, `${spec(r)} · ${fmt(ep(r.vol, r.abv))}\u00a0EP`)),
      h('button', { class: 'btn mini', onclick: () => drink(r) }, T('Boire')),
      h('button', { class: 'ic small', 'aria-label': T('Supprimer la recette ') + dn(r.name), onclick: () => {
        prefs.recipes = prefs.recipes.filter(x => x !== r);
        savePrefs();
        recipes();
      } }, icon('trash')))))));
}

// ---------- photos et messages ----------

const urls = new Map(), tries = new Map();
const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); loadPhoto(e.target); } }), { rootMargin: '300px' });
// Une photo qui n'arrive pas est redemandée : réseau absent, base pas encore prête, ou image oubliée par le téléphone.
function loadPhoto(img) {
  const { c, id } = img.dataset, n = tries.get(id) || 0;
  const again = alt => {
    img.alt = alt;
    if (n >= 6) return;
    tries.set(id, n + 1);
    setTimeout(() => { if (img.isConnected && !urls.has(id)) loadPhoto(img); }, Math.min(1000 * 2 ** n, 20000));
  };
  store.photo(c, id).then(u => {
    if (!u) return again(T('Photo introuvable'));
    urls.set(id, u);
    document.querySelectorAll(`img[data-id="${id}"]`).forEach(i => { i.src = u; });
    img.src = u;
  }, () => again(T('Photo en attente du réseau')));
}
function lostPhoto(img) {
  const { id } = img.dataset;
  if (!img.src || (tries.get(id) || 0) >= 6) return;
  if (urls.get(id) === img.src) urls.delete(id);
  tries.set(id, (tries.get(id) || 0) + 1);
  img.removeAttribute('src');
  loadPhoto(img);
}
// Au retour dans l'appli ou du réseau : on répare tout ce qui manque à l'écran.
function photosAgain() {
  tries.clear();
  for (const img of document.querySelectorAll('.shot img[data-id]')) if (!img.src || (img.complete && !img.naturalWidth)) { if (img.src) urls.delete(img.dataset.id); img.removeAttribute('src'); eye.unobserve(img); eye.observe(img); }
}
addEventListener('online', () => photosAgain());

function photo(m) {
  const img = h('img', { alt: T('Photo de ') + nameOf(m.by), src: urls.get(m.id), 'data-c': code, 'data-id': m.id, onerror: () => lostPhoto(img) });
  if (!urls.has(m.id)) eye.observe(img);
  return h('button', { class: 'shot', onclick: () => {
    if (!urls.has(m.id)) { tries.delete(m.id); return loadPhoto(img); }
    const d = sheet(nameOf(m.by) + ', ' + when(m.at), h('img', { class: 'full', src: urls.get(m.id), alt: T('Photo de ') + nameOf(m.by) }),
      m.text && h('p', {}, m.text),
      canDelete(m) && h('button', { class: 'btn ghost', onclick: () => { d.close(); dropMessage(m); } }, T('Supprimer la photo')));
  } }, img);
}
const dropMessage = m => ask(T('Supprimer ?'), m.photo ? T('La photo disparaîtra pour tout le monde.') : T('Le message disparaîtra pour tout le monde.'), T('Supprimer'), () => store.deleteMessage(code, m.id, m.photo));

const face = id => { const p = who(id).pic; return p && mark(p); };
// Messages qui se suivent : un seul en-tête. Toucher un message montre l'heure et permet de le supprimer.
const bubble = kind => (m, i, all) => { const on = all[i - 1]?.by === m.by && m.at - all[i - 1].at < 5 * 60e3 && !m.wait; return keep(kind, m.id, [nameOf(m.by), face(m.by), m.text, m.photo, m.wait, on, canDelete(m)], () => h('li', { class: 'msg' + (m.by === selfId() ? ' me' : '') + (on ? ' next' : '') },
  !on && h('div', { class: 'meta' }, avatar(who(m.by), 'mini'), h('small', {}, `${nameOf(m.by)} · ${m.wait ? T('envoi…') : when(m.at)}`)),
  m.photo && photo(m),
  m.text && h(canDelete(m) ? 'button' : 'p', { class: 'bub', ...(canDelete(m) ? { onclick: () => { const d = sheet(nameOf(m.by), h('p', { class: 'muted' }, when(m.at)), h('p', {}, m.text), h('button', { class: 'btn ghost', onclick: () => { d.close(); dropMessage(m); } }, T('Supprimer ce message'))); } } : {}) }, m.text))); };

function composer({ id, hint, cls = '', send }) {
  let pic = null;
  // Le texte en cours survit à un rechargement de la page.
  const DRAFT = `ep2_draft_${code}_${id}`;
  const draft = t => { try { t ? sessionStorage.setItem(DRAFT, t) : sessionStorage.removeItem(DRAFT); } catch {} };
  let kept = '';
  try { kept = sessionStorage.getItem(DRAFT) || ''; } catch {}
  const input = h('input', { id: id + '-text', value: kept, oninput: () => draft(input.value), maxlength: 1000, autocomplete: 'off', enterkeyhint: 'send', placeholder: hint, 'aria-label': hint });
  const thumb = h('div', { class: 'thumb' });
  const draw = () => fill(thumb, pic && [h('img', { src: pic, alt: T('Photo à envoyer') }), h('button', { type: 'button', class: 'link', onclick: () => { pic = null; draw(); } }, T('Retirer'))]);
  const form = h('form', { class: 'composer ' + cls, onsubmit: async e => {
    e.preventDefault();
    const text = input.value.trim().slice(0, 1000);
    if (!text && !pic) return;
    if (data.oldRules) return toast(OLD_RULES);
    if (!data.members.some(m => m.id === selfId())) return closed() ? pickSheet() : toast(T('Rejoins d’abord la soirée.'));
    const msg = { text, photo: pic };
    input.value = '';
    pic = null;
    draw();
    try { await send(msg); draft(''); } catch (err) { input.value = text; pic = msg.photo; draw(); onError(err); }
  } }, thumb, h('div', { class: 'row' },
    h('button', { type: 'button', class: 'ic', 'aria-label': T('Ajouter une photo'), onclick: () => pickPhoto(async f => {
      try { pic = await shrink(f, 1280, 330000); draw(); } catch { toast(T('Cette image ne s’ouvre pas. Essaie une autre photo.')); }
    }) }, icon('photo')),
    input, h('button', { class: 'ic hot', 'aria-label': T('Envoyer') }, icon('send'))));
  return form;
}

const rulesNote = () => data.oldRules && h('p', { class: 'note' }, OLD_RULES);

function drawChatView() {
  fill($('chat-view'), [['all', T('Discussion')], ['photos', T('Photos')]].map(([id, t]) =>
    h('button', { 'aria-pressed': String(chatView === id), onclick: () => { chatView = id; drawChatView(); drawChat(); if (id === 'all') toBottom(); } }, t)));
}
let chatCount = 0;
// Seuls les derniers messages sont affichés : une longue soirée s'ouvre aussi vite qu'une courte.
const CHAT = 60;
let chatMax = CHAT;
function moreChat() {
  const end = document.documentElement.scrollHeight - scrollY;
  chatMax += CHAT;
  stick = false;
  drawChat();
  scrollTo(0, document.documentElement.scrollHeight - end);
}
function drawChat() {
  if (same($('chat-list'), chatView, chatMax, data.messages, data.members, data.oldRules)) return;
  if (chatView === 'photos') {
    const pics = data.messages.filter(m => m.photo).reverse();
    return fill($('chat-list'), rulesNote(), pics.length ? h('div', { class: 'photos' }, pics.map(photo)) : h('p', { class: 'empty' }, T('Aucune photo pour l’instant.')));
  }
  const near = stick || atEnd();
  const rows = chatMsgs();
  fill($('chat-list'), rulesNote(),
    canPush() && Notification.permission === 'default' && h('button', { class: 'btn ghost', onclick: askNotif }, T('🔔 Me prévenir des nouveaux messages')),
    rows.length > chatMax && h('button', { class: 'btn ghost', onclick: moreChat }, T`Voir les ${Math.min(CHAT, rows.length - chatMax)} messages d’avant`),
    rows.length ? h('ul', { class: 'msgs' }, rows.slice(-chatMax).map(bubble('chat'))) : h('p', { class: 'empty' }, T('Lance la discussion ou envoie la première photo.')));
  if (rows.length > chatCount && (near || rows.at(-1).by === selfId())) toBottom();
  chatCount = rows.length;
}

// ---------- un verre, vu depuis la fiche de quelqu'un ----------

const drinkActs = d => [canSteal(d) && [T('🥷 Voler'), stealSheet], canChange(d) && [T('Modifier'), editDrink], canDelete(d) && [T('Supprimer'), remove]].filter(Boolean);
function drinkSheet(d) {
  const acts = drinkActs(d);
  sheet(nameOf(d.m), h('p', {}, dn(d.name), h('small', {}, [detail(d), when(d.at)].filter(Boolean).join(' · '))),
    acts.length > 0 && h('div', { class: 'row' }, acts.map(([text, run]) => h('button', { class: 'btn ghost', onclick: () => { closeAll(); run(d); } }, text))));
}

// ---------- courbes ----------

function drawCurves() {
  if (same($('pane-curve'), data.members, data.drinks, data.foods, data.pees, data.pukes, data.lobby.start, focus, span, only, metric, innerWidth, Math.floor(Date.now() / 60e3))) return;
  curves($('pane-curve'), {
    members: data.members, drinks: data.drinks.filter(d => data.members.some(m => m.id === d.m)), foods: data.foods, pees: [...data.pees, ...data.pukes], start: data.lobby.start,
    metric, onMetric: v => { metric = v; if (span === 'next') span = null; drawCurves(); },
    only, onOnly: v => { only = v.length === data.members.length ? [] : v; const x = document.querySelector('.names')?.scrollLeft; drawCurves(); const n = document.querySelector('.names'); if (n) n.scrollLeft = x; },
    me: selfId(), focus, onFocus: id => { focus = id; drawCurves(); }, span, onSpan: v => { span = v; drawCurves(); }, onProfile: () => profileSheet(),
  });
}
setInterval(() => { if (data && tab === 'curve' && !document.hidden) drawCurves(); }, 60e3);
addEventListener('resize', () => { if (data && tab === 'curve') drawCurves(); });

// ---------- profil ----------

const infos = m => [m.sex && m.sex !== 'x' && SEXES[m.sex], m.age && m.age + T(' ans'), m.kg && fmt(m.kg) + '\u00a0kg'].filter(Boolean).join(' · ');
const levelOf = m => LEVELS.find(l => l.lvl === m.lvl);

// ---------- reprendre son profil depuis un autre téléphone ----------

// Avant d'entrer : quelqu'un porte déjà un nom proche ? C'est peut-être moi.
async function arrive(c) {
  const { inside, members, closed: over } = await store.peek(c);
  const join = async () => { await store.joinLobby(c, prefs.pseudo); enter(c); welcome(c); };
  if (over) {
    if (inside) return enter(c);
    const me = members.filter(m => alike(m.name, prefs.pseudo));
    const btn = document.querySelector('form .btn:disabled');
    const d = sheet(T('Soirée terminée'), h('p', {}, T('On ne peut plus s’y ajouter. Si tu y étais, reprends ton profil pour la garder dans ton historique.')),
      people([...me, ...members.filter(m => !me.includes(m))], m => take(c, m).then(() => d.close()).catch(onLink)),
      h('button', { class: 'btn ghost', onclick: () => { d.close(); enter(c); } }, T('Juste regarder')));
    d.addEventListener('close', () => { if (btn) btn.disabled = false; });
    return;
  }
  const near = inside ? [] : members.filter(m => alike(m.name, prefs.pseudo));
  if (!near.length) return join();
  const btn = document.querySelector('form .btn:disabled');
  const d = sheet(T('C’est toi\u00a0?'), h('p', {}, many(near.length) ? T('Ces noms ressemblent au tien. Si l’un d’eux est toi, reprends son profil : ses verres et ses messages continuent ici.')
    : T`${near[0].name} est déjà dans la soirée. Si c’est toi, reprends ce profil : ses verres et ses messages continuent ici.`),
    people(near, m => take(c, m).then(() => d.close()).catch(onLink)),
    h('button', { class: 'btn ghost', onclick: e => { e.target.disabled = true; join().then(() => d.close()).catch(err => { e.target.disabled = false; onError(err); }); } }, T('Non, je suis quelqu’un d’autre')));
  d.addEventListener('close', () => { if (btn) btn.disabled = false; });
}
const people = (list, run) => h('ul', { class: 'list' }, list.map(m => h('li', {}, h('button', { class: 'item', onclick: () => run(m) },
  avatar(m), h('span', { class: 'grow' }, h('b', {}, m.name), h('small', {}, infos(m) || T('Oui, c’est moi'))), icon('chev')))));
const onLink = e => { if (String(e?.code || e).includes('permission-denied')) { console.warn(e); toast(OLD_RULES); } else onError(e); };

async function take(c, m) {
  await store.link(c, m.id, m.name);
  const known = ['sex', 'age', 'kg', 'lvl', 'pic'], filled = known.some(k => m[k] != null);
  // Le profil repris complète celui de ce téléphone, ou l'inverse s'il était vide.
  if (filled) {
    prefs.me = Object.fromEntries(known.map(k => [k, m[k] ?? prefs.me?.[k] ?? null]));
    prefs.sentMe = { ...prefs.sentMe, [c]: prefs.meAt || 1 };
  }
  prefs.pseudo = m.name;
  savePrefs();
  if (code !== c) enter(c);
  active = m.id;
  if (data) refresh();
  if (!filled && prefs.me) store.setMember(c, m.id, prefs.me);
  toast(T`Te revoilà, ${m.name}.`);
}
const takeSheet = m => ask(T`Reprendre le profil de ${m.name}\u00a0?`, T('Tes verres et tes messages de ce soir rejoignent les siens. Tu pourras te détacher depuis sa fiche.'), T('Oui, c’est moi'), () => take(code, m).catch(onLink));
function pickSheet() {
  const d = sheet(T('Reprendre un profil'), h('p', {}, T('Choisis-toi dans la liste. Tes verres et tes messages rejoindront ce profil.')),
    people(data.members.filter(m => !mine().includes(m)), m => { d.close(); takeSheet(m); }));
}

// À l'entrée d'une soirée : profil connu, on l'envoie ; sinon on le demande une fois.
function welcome(c, then) {
  if (prefs.me) {
    try { store.setMember(c, selfId(), prefs.me); } catch (e) { onError(e); }
    then?.();
  } else profileSheet({ first: true, then });
}

// ---------- choppes ----------

function kissRow(k, done) {
  const drop = canDelete(k.msg) && !closed() ? [T('Supprimer'), () => ask(T('Supprimer cette choppe\u00a0?'), T('Elle disparaît pour tout le monde.'), T('Supprimer'), () => { store.deleteMessage(code, k.id, k.msg.photo); done?.(); })]
    : k.w === selfId() || k.m === selfId() ? [T('Retirer'), () => ask(T('Retirer cette choppe\u00a0?'), T`${nameOf(k.from || k.m)} t’a cité. Elle disparaît pour tout le monde.`, T('Retirer'), async () => { await tellKiss({ no: k.id }); done?.(); })] : null;
  return h('li', { class: 'card kiss' },
    h('div', { class: 'cover-row' }, avatar(who(k.m)), h('p', { class: 'grow' }, h('b', {}, T`${nameOf(k.m)} et ${k.name}`), h('small', {}, `${when(k.at)} · ${k.kind[0]} ${k.kind[1]}${k.from ? T` · noté par ${nameOf(k.from)}` : ''}`)),
      drop && h('button', { class: 'link', onclick: drop[1] }, drop[0])),
    k.charm && h('p', {}, `${k.charm[0]} ${k.charm[1]}`), k.note && h('p', {}, k.note), k.msg.photo && photo({ ...k.msg, text: k.note }));
}
const tellKiss = extra('kiss');
function kissView(id) {
  const list = h('ul', { class: 'list' });
  // La base répond un instant après : on laisse la liste se mettre à jour.
  const draw = () => fill(list, kissesOf(id).slice().reverse().map(k => kissRow(k, () => setTimeout(draw, 400))));
  sheet(`💋 ${nameOf(id)}`, list);
  draw();
}
function kissSheet() {
  if (!active) return toast(T('Rejoins d’abord la soirée.'));
  let m = active, w = null, kind = 2, charm = null, pic = null;
  const crew = h('div', { class: 'crew' }), whose = h('div', { class: 'crew' }), title = h('span', { class: 'lab' }), seen = h('div', {}), kinds = h('div', { class: 'grid' }), rate = h('div', { class: 'grid' }), shot = h('div', { class: 'thumb' });
  const name = h('input', { id: 'kiss-name', maxlength: 20, autocomplete: 'off', placeholder: T('Prénom, facultatif'), oninput: () => { if (name.value && w) { w = null; draw(); } } });
  const note = h('input', { id: 'kiss-note', maxlength: 200, autocomplete: 'off', placeholder: T('ex : sur la piste, à minuit pile') });
  const ok = h('input', { type: 'checkbox', id: 'kiss-ok' });
  const draw = () => {
    const others = data.members.filter(p => p.id !== m), had = kissesOf(m).length;
    fill(whose, [...data.members].sort((a, b) => (b.id === selfId()) - (a.id === selfId())).map(p => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(m === p.id), onclick: () => { m = p.id; if (w === m) w = null; draw(); } }, avatar(p), h('span', {}, p.id === selfId() ? T('Moi') : p.name))));
    fill(title, m === selfId() ? T('Tu as choppé') : T`${nameOf(m)} a choppé`);
    fill(seen, had > 0 && h('button', { type: 'button', class: 'btn ghost', onclick: () => { d.close(); kissView(m); } }, T`Voir ${many(had) ? T`les ${had}` : T('la')} de ce soir`));
    fill(crew, others.map(p => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(w === p.id), onclick: () => { w = w === p.id ? null : p.id; if (w) name.value = ''; draw(); } }, avatar(p), h('span', {}, p.name))));
    fill(kinds, KISSES.map(([i, t], n) => h('button', { type: 'button', class: 'level', 'aria-pressed': String(kind === n), onclick: () => { kind = n; draw(); } }, h('span', { 'aria-hidden': 'true' }, i), t)));
    fill(rate, CHARM.map(([i, t], n) => h('button', { type: 'button', class: 'level', 'aria-pressed': String(charm === n), onclick: () => { charm = charm === n ? null : n; draw(); } }, h('span', { 'aria-hidden': 'true' }, i), t)));
    fill(shot, pic ? [h('img', { src: pic, alt: T('Photo à envoyer') }), h('button', { type: 'button', class: 'link', onclick: () => { pic = null; ok.checked = false; draw(); } }, T('Retirer')),
      h('label', { class: 'check', for: 'kiss-ok' }, ok, T('Tout le monde sur la photo est d’accord'))]
      : h('button', { type: 'button', class: 'btn ghost', onclick: () => pickPhoto(async f => { try { pic = await shrink(f, 1280, 330000); draw(); } catch { toast(T('Cette image ne s’ouvre pas. Essaie une autre photo.')); } }) }, icon('photo'), T('Ajouter une photo')));
  };
  draw();
  const d = sheet(T('💋 Une choppe'), data.members.length > 1 && [h('span', { class: 'lab' }, T('Qui')), whose], seen,
    h('form', { onsubmit: async e => {
      e.preventDefault();
      if (closed()) return toast(CLOSED);
      if (pic && !ok.checked) return toast(T('Coche la case pour envoyer la photo, ou retire-la.'));
      const go = e.target.querySelector('.btn:last-child');
      go.disabled = true;
      const n = clean(name.value, 20), t = clean(note.value, 200);
      if (await tellKiss({ m, k: kind, ...(w ? { w } : n ? { n } : {}), ...(charm != null ? { s: charm } : {}), ...(t ? { t } : {}) }, null, pic)) { d.close(); toast(T('💋 C’est noté.')); } else go.disabled = false;
    } },
      title, crew,
      h('div', { class: 'f' }, h('label', { for: 'kiss-name' }, T('Ou quelqu’un hors de la soirée')), name),
      h('span', { class: 'lab' }, T('Quel genre')), kinds, h('span', { class: 'lab' }, T('Séduisant(e)\u00a0? Facultatif')), rate,
      h('div', { class: 'f' }, h('label', { for: 'kiss-note' }, T('Détails')), note), shot,
      h('p', { class: 'muted' }, T('Toute la soirée le voit. Les personnes citées sont prévenues et peuvent faire retirer la choppe.')),
      h('button', { class: 'btn' }, T('Noter'))));
}

// Un profil fait sur un autre téléphone : le code d'une de ses soirées suffit pour la reprendre.
function recoverSheet() {
  const inp = h('input', { id: 're-code', class: 'code-in', maxlength: 7, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABC234' });
  const list = h('div', { class: 'me-box' }), go = h('button', { class: 'btn ghost' }, T('Chercher'));
  const paste = h('textarea', { id: 're-paste', class: 'copybox', rows: 2, autocomplete: 'off', spellcheck: 'false', placeholder: T('Ou colle-le ici'), 'aria-label': T('Profil copié') });
  const bring = async text => {
    if (!text.includes('EP1.')) return toast(T('Ce n’est pas un profil copié. Refais « Copier mon profil » sur l’autre appareil.'));
    b.disabled = true;
    b.textContent = T('Récupération…');
    try {
      const x = await account.bring(text);
      if (x) {
        closeAll();
        code ? refresh() : home();
        await social.start();
        toast(T`${x.n} soirée${x.n > 1 ? 's' : ''} récupérée${x.n > 1 ? 's' : ''}` + (x.friends ? T`, et ${many(x.friends) ? x.friends + T(' amis redemandés') : T('ton ami redemandé')}.` : '.') + (x.left ? T(' La suite arrive avec le réseau.') : ''));
      } else if (!document.querySelector('#toast.on')) toast(T('Ce profil ne se lit pas en entier. Recopie-le.'));
    } catch (e) { onError(e); }
    b.disabled = false;
    b.textContent = T('Coller mon profil');
  };
  const b = h('button', { type: 'button', class: 'btn', onclick: () => (navigator.clipboard?.readText ? navigator.clipboard.readText().then(bring, () => { toast(T('Colle-le dans le champ juste en dessous.')); paste.focus(); }) : paste.focus()) }, T('Coller mon profil'));
  paste.addEventListener('input', () => { if (/EP1\..{40}/.test(paste.value)) bring(paste.value); });
  const google = account.button();
  sheet(T('J’ai déjà un profil'),
    h('section', { class: 'card' }, h('h3', {}, T('Depuis le navigateur ou ton ancien téléphone')),
      h('p', { class: 'muted' }, T('Là-bas : Mes stats, Compte, « Passer sur un autre appareil », Copier. Puis reviens ici.')), b, paste),
    google && h('section', { class: 'card' }, h('h3', {}, T('Avec Google')), h('p', { class: 'muted' }, T('Si tu t’étais connecté avec Google sur l’autre appareil.')), google),
    h('form', { class: 'card', onsubmit: async e => {
      e.preventDefault();
      const c = readCode(inp.value);
      if (!c) { toast(T('Le code fait 6 lettres et chiffres.')); return inp.focus(); }
      go.disabled = true;
      try {
        const { members, inside } = await store.peek(c);
        fill(list, inside ? [h('p', { class: 'note' }, T('Cette soirée est déjà dans ton profil.')), h('button', { type: 'button', class: 'btn ghost', onclick: () => { closeAll(); enter(c); } }, T('L’ouvrir'))]
          : [h('h3', {}, T('Qui es-tu\u00a0?')), people(members, m => take(c, m).then(closeAll).catch(onLink))]);
      } catch (err) { fill(list); onError(err); }
      go.disabled = false;
    } }, h('h3', {}, T('Je n’ai plus l’autre appareil')), h('label', { for: 're-code' }, T('Code d’une soirée où tu étais, soirée par soirée')), h('div', { class: 'join' }, inp, go), list));
}
const closeAll = () => document.querySelectorAll('dialog[open]').forEach(x => x.close());

// Un profil modifié part dans toutes mes soirées encore ouvertes, pas seulement celle à l'écran.
function spread(change, here) {
  prefs.sentMe = here ? { [here]: prefs.meAt } : {};
  for (const l of prefs.lobbies.filter(l => !l.end && !l.gone && l.code !== here).slice(0, 8)) {
    store.pushMember(l.code, l.self || store.uid, change);
    prefs.sentMe[l.code] = prefs.meAt;
  }
  savePrefs();
}
// En ouvrant une soirée : rattrape un changement de profil qui n'y est jamais arrivé.
function catchUp() {
  const at = prefs.meAt || 1, m = data.members.find(x => x.id === selfId());
  if (!prefs.me || !m || closed() || prefs.sentMe?.[code] === at) return;
  prefs.sentMe = { ...prefs.sentMe, [code]: at };
  savePrefs();
  // Profil repris d'un autre téléphone : sans date de modification ici, c'est l'autre qui a raison.
  if (at === 1 && m.id !== store.uid) return;
  const change = Object.fromEntries(Object.entries(prefs.me).filter(([k, v]) => (v ?? null) !== (m[k] ?? null) && (v != null || at > 1)));
  if (Object.keys(change).length) store.pushMember(code, m.id, change);
}

// Sans m : mon profil. Avec m : une personne que j'ai ajoutée.
function profileSheet({ m, first, then } = {}) {
  const c = code, self = !m || m.id === selfId();
  const p = self ? { name: (c && data?.members.find(x => x.id === selfId())?.name) || prefs.pseudo, ...prefs.me } : m;
  let { pic = null, sex = null, lvl = null } = p;
  const name = h('input', { id: 'pr-name', maxlength: 20, autocomplete: 'off', value: p.name || '' });
  const age = h('input', { id: 'pr-age', inputmode: 'numeric', autocomplete: 'off', placeholder: T('ex : 28'), value: p.age || '' });
  const kg = h('input', { id: 'pr-kg', inputmode: 'decimal', autocomplete: 'off', placeholder: T('ex : 70'), value: p.kg ? fmt(p.kg) : '' });
  const face = h('button', { type: 'button', class: 'avatar-b', 'aria-label': T('Choisir une photo'), onclick: () => pickPhoto(async f => {
    try { pic = await shrink(f, 192, 12000, true); draw(); } catch { toast(T('Cette image ne s’ouvre pas. Essaie une autre photo.')); }
  }) });
  const drop = h('p', { class: 'gps' }), seg = h('div', { class: 'seg' }), lv = h('div', { class: 'levels' });
  const draw = () => {
    fill(face, avatar({ name: name.value, pic }, 'big'), h('span', { class: 'badge' }, icon('photo')));
    fill(drop, pic && h('button', { type: 'button', class: 'link', onclick: () => { pic = null; draw(); } }, T('Retirer la photo')));
    fill(seg, Object.entries(SEXES).map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(sex === v), onclick: () => { sex = sex === v ? null : v; draw(); } }, t)));
    fill(lv, LEVELS.map(l => h('button', { type: 'button', class: 'level', 'aria-pressed': String(lvl === l.lvl), onclick: () => { lvl = lvl === l.lvl ? null : l.lvl; draw(); } },
      h('span', { 'aria-hidden': 'true' }, l.emoji), l.title)));
  };
  draw();
  const d = sheet(self ? T('Mon profil') : T('Profil de ') + m.name, h('form', { onsubmit: e => {
    e.preventDefault();
    const n = clean(name.value, 20), a = age.value.trim() ? num(age.value) : null, w = kg.value.trim() ? num(kg.value) : null;
    if (!n) { toast(T('Il faut un pseudo.')); return name.focus(); }
    if (a != null && a < 18) { toast(T('L’appli est réservée aux majeurs.')); return age.focus(); }
    if (a != null && !(Number.isInteger(a) && a <= 120)) { toast(T('Vérifie l’âge.')); return age.focus(); }
    if (w != null && !(w >= 35 && w <= 250)) { toast(T('Indique un poids entre 35 et 250\u00a0kg.')); return kg.focus(); }
    const x = { sex, age: a, kg: w, lvl, pic };
    if (self) { const renamed = n !== p.name; prefs.me = x; prefs.pseudo = n; prefs.meAt = Date.now(); savePrefs(); spread(renamed ? { name: n, ...x } : x, c); }
    try { if (c && (!self || !data || data.members.some(y => y.id === selfId()))) store.setMember(c, self ? selfId() : m.id, { name: n, ...x }); } catch (err) { onError(err); }
    d.close();
    if (!c) home();
    else social.sync();
    social.repaint();
    if (!first) toast(T('Profil enregistré.'));
  } },
    h('div', { class: 'cover-row' }, face, h('div', { class: 'f grow' }, h('label', { for: 'pr-name' }, T('Pseudo')), name)), drop,
    h('span', { class: 'lab' }, T('Sexe (pour le calcul de la courbe)')), seg,
    h('div', { class: 'two' }, h('div', { class: 'f' }, h('label', { for: 'pr-age' }, T('Âge')), age), h('div', { class: 'f' }, h('label', { for: 'pr-kg' }, T('Poids (kg)')), kg)),
    h('span', { class: 'lab' }, T('Niveau')), lv,
    h('p', { class: 'muted' }, T('Tout est facultatif, et visible par toute la soirée.')),
    h('button', { class: 'btn' }, T('Enregistrer')),
    first && h('button', { type: 'button', class: 'btn ghost', onclick: () => d.close() }, T('Plus tard'))));
  if (then) d.addEventListener('close', then);
}

// ---------- classement ----------

// Chaque classement : une valeur par personne, son affichage. low : le plus petit gagne.
const cl = x => fmt1(x / 100) + '\u00a0L';
const count = (one, more) => n => `${n}\u00a0${many(n) ? more : one}`;
const RANKS = [
  { id: 'ep', icon: '🏆', name: 'EP', of: p => p.ep, show: n => fmt1(n) + '\u00a0EP' },
  { id: 'pee', icon: '🚽', name: T('Pipis'), of: p => p.pees, show: count(T('pipi'), T('pipis')) },
  { id: 'bac', icon: '📈', name: T('Alcoolémie'), of: p => p.bac, show: n => g2(n) + '\u00a0g/L' },
  { id: 'glass', icon: '🍺', name: T('Verres'), of: p => p.glasses, show: count(T('verre'), T('verres')) },
  { id: 'water', icon: '💧', name: T('Hydratation'), of: p => p.drinks.filter(d => d.abv === 0).length, show: count(T('verre sans alcool'), T('verres sans alcool')) },
  { id: 'litre', icon: '🌊', name: T('Litres bus'), of: p => p.vol, show: cl },
  { id: 'mix', icon: '🎨', name: T('Variété'), of: p => new Set(p.drinks.map(d => d.name.replace(/ \([^)]*\)$/, ''))).size, show: count(T('boisson'), T('boissons')) },
  { id: 'strong', icon: '🌶️', name: T('Le plus corsé'), of: p => Math.max(0, ...p.drinks.map(d => d.abv)), show: n => fmt(n) + '\u00a0%' },
  { id: 'steel', icon: '🐪', name: T('Vessie d’acier'), of: p => (p.vol ? p.vol / (p.pees + 1) : 0), show: n => cl(n) + T(' par pause') },
  { id: 'kiss', icon: '💋', name: T('Choppes'), of: p => p.kisses, show: count(T('choppe'), T('choppes')) },
  { id: 'duel', icon: '⚔️', name: T('Défis gagnés'), of: p => p.wins, show: count(T('victoire'), T('victoires')) },
  { id: 'thief', icon: '🥷', name: T('Voleurs de verres'), of: p => p.drinks.filter(d => d.theft).length, show: count(T('vol'), T('vols')) },
  { id: 'food', icon: '🍕', name: T('Gourmands'), of: p => p.foods, show: count(T('repas'), T('repas|pluriel')) },
  { id: 'talk', icon: '💬', name: T('Bavards'), of: p => p.msgs.length, show: count('message', 'messages') },
  { id: 'pics', icon: '📸', name: T('Paparazzi'), of: p => p.msgs.filter(m => m.photo).length, show: count('photo', 'photos') },
  { id: 'wise', icon: '😇', name: T('Les sages'), of: p => p.ep, show: n => fmt1(n) + '\u00a0EP', low: true },
];
let rankBy = 'ep';
const stats = () => ranking(data.members, data.drinks).map(m => {
  const foods = data.foods.filter(f => f.m === m.id);
  // Soirée fermée : le taux du moment n'a plus de sens, on garde le plus haut.
  return { ...m, kisses: kissesOf(m.id).length, glasses: m.drinks.filter(boozy).length, foods: foods.length, pees: peesOf(m.id), wins: data.duels.filter(d => d.st.done && d.st.win.includes(m.id)).length, vol: m.drinks.reduce((s, d) => s + d.vol, 0), msgs: data.messages.filter(x => x.by === m.id), bac: (closed() ? bacPeak : bacNow)(m, m.drinks, foods) };
});
const ranked = (people, r) => people.map(p => ({ p, n: r.of(p) })).sort((a, b) => (r.low ? a.n - b.n : b.n - a.n) || a.p.name.localeCompare(b.p.name, 'fr'));

function drawRank() {
  if (same($('pane-rank'), rankBy, data.members, data.drinks, data.pees, data.foods, data.messages, data.kisses.map(k => k.id), data.duels.map(d => d.st.win), data.lobby.end || Math.floor(Date.now() / 60e3))) return;
  const people = stats(), sorted = r => ranked(people, r);
  const r = RANKS.find(x => x.id === rankBy), rows = sorted(r), medals = ['🥇', '🥈', '🥉'];
  // Ex æquo : même place, même médaille.
  const place = n => rows.findIndex(x => x.n === n);
  const none = rows => !rows.some(x => x.n > 0);

  fill($('pane-rank'),
    h('section', {},
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec', id: 'rank-title' }, `${r.icon} ${r.name}`),
        r.id === 'ep' && h('span', { class: 'muted' }, T('Total : ') + fmt1(sumEp(data.drinks)) + '\u00a0EP'),
        r.id === 'pee' && h('span', { class: 'muted' }, T('Total : ') + data.pees.length)),
      h('ol', { class: 'list', id: 'rank-list' }, rows.map(({ p, n }) => {
        const t = tierOf(p.ep), i = place(n), win = r.low ? !none(rows) : n > 0;
        return h('li', {}, h('button', { class: 'item' + (p.id === selfId() ? ' me' : ''), onclick: () => memberSheet(p.id) },
          h('span', { class: 'medal' }, (win && medals[i]) || i + 1), avatar(p),
          h('span', { class: 'grow' }, h('b', {}, p.name, p.id === selfId() && h('em', {}, T('toi'))),
            (r.id === 'ep' || r.id === 'wise') && h('small', {}, t.emoji + ' ' + t.title)),
          h('span', { class: 'val' }, h('b', {}, r.show(n)))));
      }))),
    h('section', {}, h('h2', { class: 'sec' }, T('Palmarès')),
      h('div', { class: 'grid titles' }, RANKS.map(x => {
        const top = sorted(x), best = top[0], ties = top.filter(y => y.n === best?.n).length;
        return h('button', { class: 'tile', 'aria-pressed': String(x.id === rankBy), onclick: () => { rankBy = x.id; drawRank(); scrollTo({ top: 0, behavior: 'smooth' }); } },
          h('span', { class: 'emo', 'aria-hidden': 'true' }, x.icon), h('b', {}, x.name),
          h('small', {}, none(top) ? T('Personne') : ties > 1 ? T`${ties} ex æquo` : best.p.name));
      }))));
}

// ---------- panneaux ----------

const taken = name => data.members.some(m => m.name.toLowerCase() === name.toLowerCase());

function guestSheet() {
  askName(T('Ajouter quelqu’un'), T('Pour une personne sans l’appli : tu notes ses verres depuis ton téléphone.'), '', T('Ajouter à la fête'), name => {
    if (taken(name)) { toast(T('Ce prénom est déjà pris.')); return false; }
    active = store.addGuest(code, name);
    refresh();
  });
}

function memberSheet(id) {
  const m = data.members.find(x => x.id === id);
  if (!m) return;
  const rows = data.drinks.filter(d => d.m === id).sort((a, b) => b.at - a.at);
  const t = tierOf(totalOf(id)), l = levelOf(m), about = infos(m);
  const own = mine().includes(m), self = id === selfId(), guest = own && !self;
  const linked = self && id !== store.uid, others = (m.links || []).filter(x => x !== store.uid);
  const d = sheet(m.name,
    h('div', { class: 'cover-row' }, avatar(m, 'big'), h('div', { class: 'grow' },
      h('p', {}, h('b', {}, about || T('Profil non rempli'))), l && h('p', {}, l.emoji + ' ' + l.title))),
    h('div', { class: 'stats' },
      h('p', {}, h('b', {}, fmt1(totalOf(id))), h('small', {}, 'EP')),
      h('p', {}, h('b', {}, g2((closed() ? bacPeak : bacNow)(m, rows, data.foods.filter(f => f.m === id)))), h('small', {}, closed() ? T('g/L au pic, estimé') : T('g/L estimés'))),
      h('p', {}, h('b', {}, rows.filter(boozy).length), h('small', {}, many(rows.filter(boozy).length) ? T('verres') : T('verre'))),
      h('p', {}, h('b', {}, peesOf(id)), h('small', {}, many(peesOf(id)) ? T('pipis') : T('pipi')))),
    h('p', { class: 'center' }, t.emoji + ' ' + t.title),
    own && h('button', { class: 'btn ghost', onclick: () => { d.close(); profileSheet({ m }); } }, T('Modifier le profil')),
    self ? h('button', { class: 'btn ghost', onclick: () => { d.close(); social.open('stats'); } }, T('Mes stats de toutes les soirées'))
      : m.by === m.id && social.inParty(id, m),
    !own && h('button', { class: 'btn ghost', onclick: () => { d.close(); takeSheet(m); } }, T('C’est moi, reprendre ce profil')),
    m.links && h('p', { class: 'muted' }, T`Profil suivi sur ${m.links.length + 1} téléphones.`),
    linked && h('button', { class: 'btn ghost', onclick: () => { d.close(); store.unlink(code, store.uid); toast(T`Ce téléphone ne suit plus ${m.name}.`); } }, T('Détacher ce téléphone')),
    !linked && others.length > 0 && (own || isOwner()) && h('button', { class: 'btn ghost', onclick: () => { d.close(); others.forEach(x => store.unlink(code, x)); toast(T('Profil détaché des autres téléphones.')); } }, T('Détacher les autres téléphones')),
    kissesOf(id).length > 0 && h('button', { class: 'btn ghost', onclick: () => kissView(id) }, `💋 ${count(T('choppe'), T('choppes'))(kissesOf(id).length)}`),
    journal(id).length === 0 ? h('p', { class: 'empty' }, closed() ? T('Aucun verre noté.') : T('Aucun verre pour l’instant.')) :
      h('ul', { class: 'list' }, journal(id).map(x => row(x, false))),
    !self && !closed() && (guest || isOwner()) && h('button', { class: 'btn ghost', onclick: () => {
      d.close();
      ask(T`Retirer ${m.name}\u00a0?`, T('Ses verres et ses messages seront supprimés de la soirée.'), T('Retirer'), () => store.removeMember(code, id));
    } }, T('Retirer de la soirée')));
}

function partySheet() {
  const l = data.lobby;
  const d = sheet(l.name,
    h('div', { class: 'cover-row' }, logo(l, 'big'),
      h('p', {}, day(startOf(l)) + T(' à ') + hour(startOf(l)), h('small', {}, `${data.members.length} ${many(data.members.length) ? T('personnes') : T('personne')} · code ${code}`))),
    (l.place || l.lat != null) && h('a', { class: 'btn ghost', href: mapUrl(l), target: '_blank', rel: 'noopener' }, icon('pin'), l.place || T('Voir la position')),
    h('button', { class: 'btn ghost', onclick: () => showMap() }, T('🗺️ La carte de la soirée')),
    l.end && h('p', { class: 'note' }, T`Terminée. ${lasted(l) ? T('Elle a duré ') + lasted(l) + '.' : ''}`),
    l.end && h('button', { class: 'btn ghost', onclick: () => { d.close(); shareSheet(code); } }, T('Lien pour la revoir')),
    isOwner() ? [h('button', { class: 'btn', onclick: () => { d.close(); editSheet(); } }, T('Modifier la soirée')),
      l.end && h('button', { class: 'btn ghost', onclick: () => { d.close(); closeSheet(code); } }, T('Modifier l’heure de fin')),
      h('button', { class: 'btn ghost', onclick: () => { d.close(); l.end ? reopen() : closeSheet(code); } }, l.end ? T('Rouvrir la soirée') : T('Clore la soirée'))]
      : h('p', { class: 'muted' }, T('Seule la personne qui a créé la soirée peut la modifier.')));
}

function editSheet() {
  const f = lobbyFields(data.lobby), c = code;
  const d = sheet(T('Modifier la soirée'), h('form', { onsubmit: e => {
    e.preventDefault();
    try { store.updateLobby(c, f.read()); d.close(); } catch (err) { onError(err); }
  } }, f.el, h('button', { class: 'btn' }, T('Enregistrer'))));
}

function settingsSheet() {
  const owner = isOwner();
  const inside = data.members.some(m => m.id === selfId()), linked = selfId() !== store.uid;
  const c = code;
  const leave = () => { prefs.lobbies = prefs.lobbies.filter(l => l.code !== c); savePrefs(); social.beacon(); home(); };
  const quit = () => {
    d.close();
    ask(T('Quitter la soirée\u00a0?'), linked ? T`Ce que tu as ajouté depuis ce téléphone sera supprimé. Le profil de ${nameOf(selfId())} reste dans la soirée.` : T('Tes verres, tes messages et les personnes que tu as ajoutées seront supprimés.'), T('Quitter'), () => {
      // Un profil repris n'est pas à moi seul : je n'emporte que ce téléphone.
      [store.uid, ...mine().filter(m => m.id !== selfId()).map(m => m.id)].forEach(id => store.removeMember(c, id));
      leave();
    });
  };
  const wipe = () => {
    d.close();
    ask(T('Supprimer la soirée\u00a0?'), T('Verres, messages et photos seront effacés pour tout le monde. C’est définitif. Seul un résumé, avec le classement, restera dans l’historique de chacun.') + (closed() ? '' : T(' Pour tout garder, choisis plutôt « Clore la soirée ».')), T('Supprimer'), async () => {
      stopWatch?.();
      stopWatch = null;
      forget();
      try { await store.deleteLobby(c); prefs.lobbies = prefs.lobbies.map(l => l.code === c ? { ...l, gone: true } : l); savePrefs(); home(); toast(T('Soirée supprimée.')); }
      catch (e) { onError(e); enter(c); }
    });
  };
  // Une ligne par réglage : ce que ça fait est écrit sous le titre, plutôt qu'une pile de boutons identiques.
  const row = (emoji, title, note, run, cls = '') => h('li', {}, h('button', { class: 'item' + cls, onclick: run },
    h('span', { class: 'emo', 'aria-hidden': 'true' }, emoji),
    h('span', { class: 'grow' }, h('b', {}, title), h('small', {}, note)), icon('chev')));
  const group = (title, ...rows) => rows.filter(Boolean).length > 0 && h('section', { class: 'sect' },
    h('h2', { class: 'sec' }, title), h('ul', { class: 'list' }, rows));
  const go = run => () => { d.close(); run(); };

  const d = sheet(T('Réglages de la soirée'),
    group(T('La soirée'),
      owner && row('✏️', T('Modifier la soirée'), T('Nom, lieu, heure de début, logo'), go(editSheet)),
      owner && (closed()
        ? row('🔓', T('Rouvrir la soirée'), T('On peut de nouveau y ajouter des verres'), go(reopen))
        : row('🏁', T('Clore la soirée'), T('Fige le bilan et le classement. Réversible.'), go(() => closeSheet(code))))),
    group(T('Moi dans cette soirée'),
      inside && row('🙂', T('Mon profil'), T('Photo, poids, sexe, niveau : ça affine mes courbes'), go(() => profileSheet())),
      !linked && data.members.some(m => !mine().includes(m)) && row('🔗', T('Reprendre un profil existant'), T('Si tu étais déjà là sous un autre téléphone'), go(pickSheet))),
    group(T('L’appli'),
      row('🔔', T('Notifications'), T('Être prévenu des défis et des messages'), go(notifSheet)),
      row('🌍', T('Langue'), lang === 'en' ? T('Passer en français') : T('Passer en anglais'), () => setLang(lang === 'en' ? 'fr' : 'en')),
      row('❓', T('Comment ça marche'), T('L’Équivalent Pinte et le drunkomètre'), go(infoSheet))),
    (owner || (inside && !owner)) && h('section', { class: 'sect' },
      h('h2', { class: 'sec' }, T('Attention')),
      h('ul', { class: 'list' },
        inside && !owner && row('🚪', T('Quitter la soirée'), T('Tes verres et tes messages sont supprimés'), quit, ' warn'),
        owner && row('🗑️', T('Supprimer la soirée'), T('Tout est effacé pour tout le monde, définitivement'), wipe, ' warn'))));
  d.classList.add('tall');
}

function qrOf(url) {
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  const n = q.getModuleCount();
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  const qr = icon('plus');
  qr.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`);
  qr.setAttribute('class', 'qr');
  qr.firstChild.setAttribute('d', path);
  return qr;
}
function shareSheet(c) {
  const url = invite();
  const qr = qrOf(url);
  const copy = () => navigator.clipboard.writeText(url).then(() => toast(T('Lien copié.')), () => toast(T('Copie impossible : dicte le code.')));
  const d = sheet(closed() ? T('Revoir la soirée') : T('Inviter'),
    !store.live && h('p', { class: 'note' }, T('Mode solo : les autres ne pourront rejoindre qu’une fois la base branchée.')),
    h('p', { class: 'muted' }, closed() ? T('La soirée est terminée : ce lien sert à la consulter.') : T('Fais scanner, envoie le lien ou dicte le code.')),
    qr, h('p', { class: 'code' }, c),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: copy }, T('Copier le lien')),
      navigator.share && h('button', { class: 'btn', onclick: () =>
        navigator.share({ title: 'EP Tracker', text: closed() ? T`Revois la soirée, code ${c}` : T`Rejoins la soirée, code ${c}`, url }).catch(() => {}) }, T('Envoyer'))),
    !closed() && social.friends() > 0 && h('button', { class: 'btn ghost', id: 'ask-friends', onclick: () => { d.close(); social.pickFriends(c, data.lobby?.name || ''); } }, T('👥 Inviter mes amis')));
}

function infoSheet() {
  let from = 0;
  sheet(T('C’est quoi un EP\u00a0?'),
    h('p', {}, T('L’Équivalent Pinte met tous les verres à la même échelle. Le repère : une pinte de 50\u00a0cl à 10\u00a0% vaut 10\u00a0EP.')),
    h('p', { class: 'formula' }, T('EP = volume (cl) × degré (%) ÷ 50')),
    h('p', { class: 'muted' }, T('Une pinte à 5\u00a0% vaut donc 5\u00a0EP, soit environ 2 verres standard.')),
    h('h3', {}, T('Le drunkomètre')),
    h('ul', { class: 'tiers' }, TIERS.map(t => {
      const label = t.max === Infinity ? `> ${from}` : T`${from} à ${t.max}`;
      from = t.max;
      return h('li', {}, h('b', { style: { color: t.color } }, label), `${t.emoji} ${t.title}`);
    })));
}

// ---------- démarrage ----------

// Bandeau hors connexion : ce qui marche quand même, et ce qui attend d'être envoyé.
const net = () => {
  const out = !navigator.onLine && !!store?.live, n = store?.waiting?.() || 0, bar = $('netbar');
  document.body.classList.toggle('offline', out);
  if (!bar) return;
  bar.hidden = !out;
  if (!out) return;
  fill(bar, h('b', {}, T('Hors connexion')),
    h('span', {}, n > 0 ? T`${n} ${many(n) ? T('ajouts attendent') : T('ajout attend')} le réseau. Continue, tout partira au retour.`
      : T('Note tes verres normalement, tout partira au retour du réseau.')));
};
addEventListener('online', net);
addEventListener('offline', net);

async function start() {
  try {
    store = firebaseConfig
      ? await (await import('./store-firebase.js')).open(firebaseConfig, onError, null, ALIAS)
      : await (await import('./store-local.js')).open();
  } catch (e) {
    console.error(e);
    fill($('app'), h('p', { class: 'boot' }, explain(e)),
      h('p', { class: 'boot' }, h('button', { class: 'btn', onclick: () => location.reload() }, T('Réessayer'))));
    return;
  }
  store.onWaiting?.(net);
  net();
  navigator.storage?.persist?.().catch(() => {});
  route();
  account.start().finally(() => social.start());
  addEventListener('hashchange', route);
}

function route() {
  // Lien d'un ami : son profil s'ouvre par-dessus l'écran du moment.
  const friend = /^#ami=([\w-]{1,128})$/.exec(location.hash)?.[1];
  if (friend) {
    setHash(code || '');
    if (!code) home();
    return social.person(friend, {}, true);
  }
  const c = readCode(location.hash.slice(1));
  if (c && c === code) return;
  if (!c) { closeAll(); return home(); }
  prefs.lobbies.some(l => l.code === c) ? enter(c) : home(c);
}

// L'appli s'ouvre depuis le téléphone, sans attendre le réseau. Une nouvelle version s'installe derrière, puis s'affiche.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.EP_PREVIEW) {
  const sw = navigator.serviceWorker;
  let known = !!sw.controller, seenAt = Date.now();
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - seenAt < 10 * 60e3) return;
    seenAt = Date.now();
    r.update().catch(() => {});
  })).catch(() => {});
  sw.addEventListener('controllerchange', () => {
    if (!known) { known = true; return; }
    const busy = document.querySelector('dialog[open]') || document.activeElement?.tagName === 'INPUT';
    !busy && (!code || performance.now() < 8000) ? location.reload() : toast(T('Nouvelle version prête.'), { label: T('Recharger'), run: () => location.reload() });
  });
}
start();
