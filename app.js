import { firebaseConfig } from './config.js';
import {
  DRINKS, SPIRITS, RATIOS, TIERS, GAUGE_MAX, PURE_CL_PER_EP,
  ep, sumEp, tierOf, fmt, fmt1, num, validDrink, clean, readCode, ranking, when,
} from './logic.js';
import qrcode from './vendor-qrcode.js';

// ---------- petits outils ----------

// Tout texte passe par des nœuds texte : un pseudo ne peut jamais devenir du HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
const $ = id => document.getElementById(id);
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(x => x != null && x !== false));

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7h14v-7',
  info: 'M12 11v6M12 7.2v.1M12 21a9 9 0 100-18 9 9 0 000 18z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7',
  chev: 'M9 5l7 7-7 7',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', PATHS[name]);
  s.append(p);
  return s;
}

const PREFS = 'ep2_prefs';
let prefs = { pseudo: '', lobbies: [], recipes: null };
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS)) }; } catch {}
const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch {} };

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

let toastTimer;
function toast(text, action) {
  const el = $('toast');
  fill(el, h('span', {}, text), action && h('button', {
    onclick: () => { el.classList.remove('on'); action.run(); },
  }, action.label));
  // Repasse au premier plan, même au-dessus d'un panneau ouvert.
  try { el.hidePopover(); el.showPopover(); } catch {}
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), action ? 5000 : 3500);
}

function sheet(title, ...kids) {
  const d = h('dialog', { class: 'sheet', 'aria-label': title });
  d.append(h('div', { class: 'sheet-in' },
    h('div', { class: 'sheet-top' }, h('h2', {}, title),
      h('button', { class: 'ic', 'aria-label': 'Fermer', onclick: () => d.close() }, icon('close'))),
    ...kids.flat().filter(Boolean)));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

function ask(title, text, yes, run) {
  const d = sheet(title, h('p', { class: 'muted' }, text),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: () => d.close() }, 'Annuler'),
      h('button', { class: 'btn danger', onclick: () => { d.close(); run(); } }, yes)));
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

const explain = e => {
  const m = String(e?.code || e?.message || e);
  if (m.includes('not-found')) return 'Aucune soirée avec ce code. Vérifie-le avec la personne qui l’a créée.';
  if (m.includes('unavailable') || m.includes('network')) return 'Pas de réseau. Réessaie dès que ça capte.';
  if (m.includes('permission-denied')) return 'Action refusée par la base. Elle n’a pas été enregistrée.';
  if (m.includes('operation-not-allowed') || m.includes('configuration-not-found') || m.includes('admin-restricted'))
    return 'La connexion anonyme n’est pas activée dans Firebase.';
  if (m.includes('resource-exhausted')) return 'Le quota gratuit du jour est atteint. Ça repart demain.';
  return 'Ça n’a pas marché. Réessaie.';
};
const onError = e => { console.error(e); toast(explain(e)); };

// ---------- état ----------

let store;
let code = null, data = null, stopWatch = null, tab = 'drink', active = null;

const invite = () => (window.EP_PREVIEW || location.href.split('#')[0]) + '#' + code;
const setHash = c => { try { history.replaceState(null, '', location.href.split('#')[0] + (c ? '#' + c : '')); } catch {} };
const mine = () => data.members.filter(m => m.by === store.uid);
const nameOf = id => data.members.find(m => m.id === id)?.name || '?';

// ---------- accueil ----------

function home(prefill = '') {
  stopWatch?.();
  stopWatch = null;
  code = data = null;
  setHash('');
  scrollTo(0, 0);

  const pseudo = h('input', { id: 'pseudo', maxlength: 20, autocomplete: 'nickname', placeholder: 'ex : Tatis', value: prefs.pseudo });
  const party = h('input', { id: 'party', maxlength: 40, autocomplete: 'off', placeholder: 'ex : Nouvel An chez Alex' });
  const codeIn = h('input', {
    id: 'code', class: 'code-in', maxlength: 7, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    placeholder: 'ABC234', value: prefill,
  });

  const guard = async (btn, fn) => {
    prefs.pseudo = clean(pseudo.value, 20);
    savePrefs();
    if (!prefs.pseudo) { toast('Choisis d’abord ton pseudo.'); return pseudo.focus(); }
    btn.disabled = true;
    try { await fn(); } catch (e) { onError(e); btn.disabled = false; }
  };

  const create = h('form', { class: 'card', onsubmit: e => {
    e.preventDefault();
    guard(e.target.querySelector('.btn'), async () => {
      const c = await store.createLobby(clean(party.value, 40) || 'Soirée', prefs.pseudo);
      enter(c);
      if (store.live) shareSheet(c);
    });
  } }, h('h2', {}, 'Créer une soirée'),
    h('label', { for: 'party' }, 'Nom de la soirée'), party,
    h('button', { class: 'btn' }, 'Créer la soirée'));

  const join = h('form', { class: 'card', onsubmit: e => {
    e.preventDefault();
    const c = readCode(codeIn.value);
    if (!c) { toast('Le code fait 6 lettres et chiffres.'); return codeIn.focus(); }
    guard(e.target.querySelector('.btn'), async () => { await store.joinLobby(c, prefs.pseudo); enter(c); });
  } }, h('h2', {}, 'Rejoindre une soirée'),
    h('label', { for: 'code' }, 'Code de la soirée'), codeIn,
    h('button', { class: 'btn' + (prefill ? '' : ' ghost') }, 'Rejoindre'));

  fill($('app'),
    h('header', { class: 'hero' },
      h('div', { class: 'logo' }, '🍻'),
      h('div', {}, h('h1', {}, 'EP Tracker'), h('p', {}, 'L’Équivalent Pinte')),
      h('button', { class: 'ic', 'aria-label': 'Comment ça marche', onclick: infoSheet }, icon('info'))),
    h('main', {},
      !store.live && h('p', { class: 'note' }, 'Mode solo : la soirée reste sur ce téléphone. Le partage s’activera une fois la base branchée.'),
      h('section', { class: 'card' }, h('label', { for: 'pseudo' }, 'Ton pseudo'), pseudo),
      prefill ? [join, create] : [create, join],
      prefs.lobbies.length > 0 && h('section', {},
        h('h2', { class: 'sec' }, 'Mes soirées'),
        h('ul', { class: 'list' }, prefs.lobbies.map(l => h('li', {},
          h('button', { class: 'item', onclick: () => enter(l.code) },
            h('span', { class: 'grow' }, h('b', {}, l.name),
              h('small', {}, new Date(l.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' · ' + l.code)),
            icon('chev'))))))),
    foot());
}

const foot = () => h('footer', {},
  h('p', {}, '1 EP = une pinte de 50 cl à 5 %, soit 2,5 cl d’alcool pur.'),
  h('p', {}, '⚠️ À consommer avec modération. Restez maître de vous-même.'));

// ---------- soirée ----------

function enter(c) {
  stopWatch?.();
  code = c;
  data = null;
  active = store.uid;
  tab = 'drink';
  setHash(c);
  scrollTo(0, 0);
  fill($('app'), h('p', { class: 'boot' }, 'Ouverture de la soirée…'),
    h('p', { class: 'boot' }, h('button', { class: 'btn ghost', onclick: () => home() }, 'Retour')));
  stopWatch = store.watch(c, d => {
    if (code !== c) return;
    if (d.gone) {
      prefs.lobbies = prefs.lobbies.filter(l => l.code !== c);
      savePrefs();
      home();
      return toast('Cette soirée n’existe plus.');
    }
    const first = !data;
    data = d;
    if (!mine().some(m => m.id === active)) active = mine()[0]?.id ?? null;
    if (first || !$('lobby')) {
      prefs.lobbies = [{ code: c, name: d.lobby.name, at: d.lobby.at }, ...prefs.lobbies.filter(l => l.code !== c)].slice(0, 30);
      savePrefs();
      shell();
    }
    refresh();
  });
}

function shell() {
  fill($('app'),
    h('header', { class: 'bar', id: 'lobby' },
      h('button', { class: 'ic', 'aria-label': 'Retour à l’accueil', onclick: () => home() }, icon('back')),
      h('div', { class: 'grow' }, h('h1', {}, data.lobby.name), h('p', {}, code)),
      h('button', { class: 'ic', 'aria-label': 'Comment ça marche', onclick: infoSheet }, icon('info')),
      h('button', { class: 'ic', 'aria-label': 'Réglages de la soirée', onclick: settingsSheet }, icon('gear')),
      h('button', { class: 'ic hot', 'aria-label': 'Inviter', onclick: () => shareSheet(code) }, icon('share'))),
    h('main', {},
      h('section', { id: 'people', class: 'people', 'aria-label': 'Qui boit ?' }),
      h('section', { id: 'meter', class: 'card meter' }),
      h('div', { id: 'pane-drink' }, drinkGrid(), h('div', { id: 'mylog' })),
      h('div', { id: 'pane-mix', hidden: true }, mixForms(), h('div', { id: 'recipes' })),
      h('div', { id: 'pane-group', hidden: true })),
    foot(),
    h('nav', { class: 'tabs', 'aria-label': 'Écrans' },
      [['drink', '⚡', 'Express'], ['mix', '🍹', 'Sur-mesure'], ['group', '🏆', 'Classement']].map(([id, e, label]) =>
        h('button', { id: 'tab-' + id, onclick: () => { tab = id; scrollTo(0, 0); showTab(); } },
          h('span', { 'aria-hidden': 'true' }, e), label))));
  showTab();
  recipes();
}

function showTab() {
  for (const t of ['drink', 'mix', 'group']) {
    $('pane-' + t).hidden = t !== tab;
    t === tab ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current');
  }
  const solo = tab === 'group';
  $('people').hidden = solo;
  $('meter').hidden = solo;
}

function refresh() {
  const me = mine();
  const total = id => sumEp(data.drinks.filter(d => d.m === id));

  if (!me.length) {
    fill($('people'), h('p', { class: 'note grow' }, 'Tu ne fais plus partie de cette soirée.'),
      h('button', { class: 'btn', onclick: () => store.joinLobby(code, prefs.pseudo || 'Moi').catch(onError) }, 'Revenir'));
    fill($('meter'));
  } else {
    fill($('people'),
      me.map(m => h('button', {
        class: 'chip', 'aria-pressed': String(m.id === active),
        onclick: () => { active = m.id; refresh(); },
      }, h('span', {}, m.name), h('b', {}, fmt(total(m.id))))),
      h('button', { class: 'chip add', onclick: guestSheet }, icon('plus'), 'Ajouter'));

    const v = total(active), t = tierOf(v);
    fill($('meter'),
      h('div', { class: 'meter-top' },
        h('div', {}, h('h2', {}, nameOf(active)),
          h('span', { class: 'tier', style: { '--c': t.color } }, t.emoji + ' ' + t.title)),
        h('p', { class: 'big' }, h('b', {}, fmt1(v)), ' EP',
          h('small', {}, fmt1(v * PURE_CL_PER_EP) + ' cl d’alcool pur'))),
      h('div', { class: 'gauge-t' }, h('span', {}, 'Progression soirée'), h('span', {}, 'Seuil : ' + GAUGE_MAX + ' EP')),
      h('div', { class: 'gauge' }, h('i', { style: { width: Math.min(v / GAUGE_MAX, 1) * 100 + '%' } })));
  }

  const own = data.drinks.filter(d => d.m === active).sort((a, b) => b.at - a.at);
  fill($('mylog'), log(own, false, active ? 'Verres de ' + nameOf(active) : 'Verres', 'Aucun verre pour l’instant. Santé ! 🥂'));

  const rank = ranking(data.members, data.drinks);
  const medals = ['🥇', '🥈', '🥉'];
  fill($('pane-group'),
    h('section', {},
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Classement'),
        h('span', { class: 'muted' }, 'Total : ' + fmt1(sumEp(data.drinks)) + ' EP')),
      h('ol', { class: 'list' }, rank.map((m, i) => {
        const t = tierOf(m.ep);
        return h('li', {}, h('button', { class: 'item' + (m.id === store.uid ? ' me' : ''), onclick: () => memberSheet(m.id) },
          h('span', { class: 'medal' }, medals[i] || i + 1),
          h('span', { class: 'grow' }, h('b', {}, m.name, m.id === store.uid && h('em', {}, 'toi')),
            h('small', {}, t.emoji + ' ' + t.title)),
          h('span', { class: 'val' }, h('b', {}, fmt1(m.ep)), ' EP')));
      }))),
    log([...data.drinks].sort((a, b) => b.at - a.at).slice(0, 60), true, 'Fil de la soirée', 'Personne n’a encore bu. Santé ! 🥂'));
}

const canDelete = d => d.by === store.uid || data.lobby.owner === store.uid;

function log(rows, who, title, empty) {
  return h('section', {},
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, title),
      rows.length > 0 && h('span', { class: 'muted' }, rows.length + (rows.length > 1 ? ' verres' : ' verre'))),
    rows.length === 0 ? h('p', { class: 'empty' }, empty) :
      h('ul', { class: 'list' }, rows.map(d => h('li', { class: 'item' },
        h('time', {}, when(d.at)),
        h('span', { class: 'grow' }, h('b', {}, who ? nameOf(d.m) : d.name),
          h('small', {}, (who ? d.name + ' · ' : '') + fmt(d.vol) + ' cl à ' + fmt(d.abv) + ' %')),
        h('span', { class: 'val' }, h('b', {}, fmt(ep(d.vol, d.abv))), ' EP'),
        canDelete(d) && h('button', { class: 'ic small', 'aria-label': 'Supprimer ' + d.name, onclick: () => {
          store.deleteDrink(code, d.id);
          toast('Verre supprimé.');
        } }, icon('trash'))))));
}

function drink(d) {
  if (!active) return toast('Rejoins d’abord la soirée.');
  if (!validDrink(d)) return toast('Vérifie le volume et le degré.');
  const c = code, who = nameOf(active);
  const id = store.addDrink(c, active, { name: d.name, vol: d.vol, abv: d.abv });
  navigator.vibrate?.(50);
  toast(`${who} : +${fmt(ep(d.vol, d.abv))} EP`, { label: 'Annuler', run: () => store.deleteDrink(c, id) });
}

const drinkGrid = () => h('div', { class: 'grid' }, DRINKS.map(k =>
  h('button', { class: 'tile', onclick: () => {
    const d = sheet(k.icon + ' ' + k.name, h('p', { class: 'muted' }, fmt(k.abv) + ' % · choisis le format'),
      h('ul', { class: 'list' }, k.formats.map(([f, vol]) => h('li', {},
        h('button', { class: 'item', onclick: () => { d.close(); drink({ name: `${k.name} (${f})`, vol, abv: k.abv }); } },
          h('span', { class: 'grow' }, h('b', {}, f), h('small', {}, fmt(vol) + ' cl')),
          h('span', { class: 'val' }, h('b', {}, fmt(ep(vol, k.abv))), ' EP'))))));
  } },
    h('span', { class: 'emo', 'aria-hidden': 'true' }, k.icon),
    h('b', {}, k.name), h('small', {}, fmt(k.abv) + ' %'))));

// ---------- sur-mesure ----------

function mixForms() {
  const field = (id, label, props) => h('div', { class: 'f' }, h('label', { for: id }, label), h('input', { id, autocomplete: 'off', ...props }));
  const dec = { inputmode: 'decimal' };

  // Cocktail
  const spirit = h('select', { id: 'spirit' }, SPIRITS.map(([n, a], i) => h('option', { value: i }, `${n} (${fmt(a)} %)`)),
    h('option', { value: 'x' }, 'Autre'));
  const cName = field('c-name', 'Nom (facultatif)', { maxlength: 50, placeholder: 'ex : Mojito' });
  const cAbv = field('c-abv', 'Degré de l’alcool (%)', { ...dec, value: '45' });
  const cVol = field('c-vol', 'Volume du verre (cl)', { ...dec, value: '25' });
  const range = h('input', { id: 'ratio', type: 'range', min: 0, max: 3, step: 1, value: '1' });
  const cOut = h('p', { class: 'out', 'aria-live': 'polite' });
  const val = f => f.querySelector('input').value;

  const cocktail = () => {
    const r = RATIOS[range.value];
    const s = SPIRITS[spirit.value];
    const base = clean(val(cName), 50) || s?.[0] || 'Cocktail';
    return { r, d: { name: `${base} (${r.text})`, vol: num(val(cVol)), abv: Math.round(num(val(cAbv)) * r.factor * 10) / 10 } };
  };
  const drawC = () => {
    const { r, d } = cocktail();
    range.setAttribute('aria-valuetext', r.text + ', ' + r.label);
    fill(cOut, h('span', {}, `${r.text} · ${r.label}`),
      validDrink(d) ? h('span', {}, fmt(d.abv) + ' % · ', h('b', {}, fmt(ep(d.vol, d.abv)) + ' EP')) : h('span', {}, 'Volume ou degré à vérifier'));
  };
  spirit.addEventListener('change', () => {
    const s = SPIRITS[spirit.value];
    if (s) cAbv.querySelector('input').value = fmt(s[1]);
    drawC();
  });
  cAbv.addEventListener('input', () => { spirit.value = 'x'; });

  const add = d => {
    if (!validDrink(d)) return toast('Vérifie le volume et le degré.');
    drink(d);
    addRecipe(d);
    savePrefs();
    recipes();
    return true;
  };

  const f1 = h('form', { class: 'card', oninput: drawC, onsubmit: e => {
    e.preventDefault();
    if (add(cocktail().d)) { cName.querySelector('input').value = ''; drawC(); }
  } }, h('h2', {}, 'Cocktail'), cName,
    h('div', { class: 'two' }, h('div', { class: 'f' }, h('label', { for: 'spirit' }, 'Base'), spirit), cAbv),
    h('label', { for: 'ratio' }, 'Proportion alcool / soft'), range, cOut, cVol,
    h('button', { class: 'btn' }, 'Consommer ce cocktail'));

  // Boisson libre
  const lName = field('l-name', 'Nom', { maxlength: 60, placeholder: 'ex : IPA artisanale' });
  const lVol = field('l-vol', 'Volume (cl)', { ...dec, placeholder: 'ex : 50' });
  const lAbv = field('l-abv', 'Degré (%)', { ...dec, placeholder: 'ex : 8,5' });
  const lOut = h('p', { class: 'out', 'aria-live': 'polite' });
  const free = () => ({ name: clean(val(lName), 60) || 'Boisson perso', vol: num(val(lVol)), abv: num(val(lAbv)) });
  const drawL = () => { const d = free(); fill(lOut, h('span', {}, 'Calcul'), h('b', {}, (validDrink(d) ? fmt(ep(d.vol, d.abv)) : '0') + ' EP')); };
  const f2 = h('form', { class: 'card', oninput: drawL, onsubmit: e => {
    e.preventDefault();
    if (add(free())) { e.target.reset(); drawL(); }
  } }, h('h2', {}, 'Boisson libre'), lName, h('div', { class: 'two' }, lVol, lAbv), lOut,
    h('button', { class: 'btn' }, 'Consommer'));

  drawC();
  drawL();
  return [f1, f2];
}

function recipes() {
  if (!$('recipes')) return;
  fill($('recipes'), h('section', {}, h('h2', { class: 'sec' }, 'Mes recettes'),
    prefs.recipes.length === 0 ? h('p', { class: 'empty' }, 'Tes mélanges s’enregistrent ici tout seuls.') :
      h('ul', { class: 'list' }, prefs.recipes.map(r => h('li', { class: 'item' },
        h('span', { class: 'grow' }, h('b', {}, r.name), h('small', {}, `${fmt(r.vol)} cl à ${fmt(r.abv)} % · ${fmt(ep(r.vol, r.abv))} EP`)),
        h('button', { class: 'btn mini', onclick: () => drink(r) }, 'Boire'),
        h('button', { class: 'ic small', 'aria-label': 'Supprimer la recette ' + r.name, onclick: () => {
          prefs.recipes = prefs.recipes.filter(x => x !== r);
          savePrefs();
          recipes();
        } }, icon('trash')))))));
}

// ---------- panneaux ----------

const taken = name => data.members.some(m => m.name.toLowerCase() === name.toLowerCase());

function guestSheet() {
  askName('Ajouter quelqu’un', 'Pour une personne sans l’appli : tu notes ses verres depuis ton téléphone.', '', 'Ajouter à la fête', name => {
    if (taken(name)) { toast('Ce prénom est déjà pris.'); return false; }
    active = store.addGuest(code, name);
    refresh();
  });
}

function memberSheet(id) {
  const m = data.members.find(x => x.id === id);
  if (!m) return;
  const rows = data.drinks.filter(d => d.m === id).sort((a, b) => b.at - a.at);
  const guest = m.by === store.uid && m.id !== store.uid;
  const d = sheet(m.name,
    rows.length === 0 ? h('p', { class: 'empty' }, 'Aucun verre pour l’instant.') :
      h('ul', { class: 'list' }, rows.map(x => h('li', { class: 'item' }, h('time', {}, when(x.at)),
        h('span', { class: 'grow' }, h('b', {}, x.name), h('small', {}, `${fmt(x.vol)} cl à ${fmt(x.abv)} %`)),
        h('span', { class: 'val' }, h('b', {}, fmt(ep(x.vol, x.abv))), ' EP')))),
    m.id !== store.uid && (guest || data.lobby.owner === store.uid) && h('button', { class: 'btn ghost', onclick: () => {
      d.close();
      ask(`Retirer ${m.name} ?`, 'Ses verres seront supprimés de la soirée.', 'Retirer', () => store.removeMember(code, id));
    } }, 'Retirer de la soirée'));
}

function settingsSheet() {
  const owner = data.lobby.owner === store.uid;
  const inside = data.members.some(m => m.id === store.uid);
  const c = code;
  const leave = () => { prefs.lobbies = prefs.lobbies.filter(l => l.code !== c); savePrefs(); home(); };
  const d = sheet('Réglages',
    inside && h('button', { class: 'btn ghost', onclick: () => {
      d.close();
      askName('Changer de pseudo', 'Ton pseudo', nameOf(store.uid), 'Enregistrer', name => {
        store.rename(c, store.uid, name);
        prefs.pseudo = name;
        savePrefs();
      });
    } }, 'Changer mon pseudo'),
    inside && !owner && h('button', { class: 'btn ghost', onclick: () => {
      d.close();
      ask('Quitter la soirée ?', 'Tes verres et ceux des personnes que tu as ajoutées seront supprimés.', 'Quitter', () => {
        mine().forEach(m => store.removeMember(c, m.id));
        leave();
      });
    } }, 'Quitter la soirée'),
    owner && h('button', { class: 'btn danger', onclick: () => {
      d.close();
      ask('Supprimer la soirée ?', 'Tous les verres seront effacés pour tout le monde. C’est définitif.', 'Supprimer', async () => {
        stopWatch?.();
        stopWatch = null;
        try { await store.deleteLobby(c); leave(); toast('Soirée supprimée.'); }
        catch (e) { onError(e); enter(c); }
      });
    } }, 'Supprimer la soirée'));
}

function shareSheet(c) {
  const url = invite();
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  const n = q.getModuleCount();
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  const svg = icon('plus');
  svg.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`);
  svg.setAttribute('class', 'qr');
  svg.firstChild.setAttribute('d', path);

  const copy = () => navigator.clipboard.writeText(url).then(() => toast('Lien copié.'), () => toast('Copie impossible : dicte le code.'));
  sheet('Inviter',
    !store.live && h('p', { class: 'note' }, 'Mode solo : les autres ne pourront rejoindre qu’une fois la base branchée.'),
    h('p', { class: 'muted' }, 'Fais scanner, envoie le lien ou dicte le code.'),
    svg, h('p', { class: 'code' }, c),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: copy }, 'Copier le lien'),
      navigator.share && h('button', { class: 'btn', onclick: () =>
        navigator.share({ title: 'EP Tracker', text: `Rejoins la soirée, code ${c}`, url }).catch(() => {}) }, 'Envoyer')));
}

function infoSheet() {
  let from = 0;
  sheet('C’est quoi un EP ?',
    h('p', {}, 'L’Équivalent Pinte met tous les verres à la même échelle : 1 EP, c’est l’alcool d’une pinte de 50 cl à 5 %.'),
    h('p', { class: 'formula' }, 'EP = volume (cl) × degré (%) ÷ 250'),
    h('p', { class: 'muted' }, 'Une pinte à 10 % vaut donc 2 EP, et 1 EP contient 2 verres standard.'),
    h('h3', {}, 'Le drunkomètre'),
    h('ul', { class: 'tiers' }, TIERS.map(t => {
      const label = t.max === Infinity ? `> ${from}` : `${from} à ${t.max}`;
      from = t.max;
      return h('li', {}, h('b', { style: { color: t.color } }, label), `${t.emoji} ${t.title}`);
    })));
}

// ---------- démarrage ----------

async function start() {
  try {
    store = firebaseConfig
      ? await (await import('./store-firebase.js')).open(firebaseConfig, onError)
      : await (await import('./store-local.js')).open();
  } catch (e) {
    console.error(e);
    fill($('app'), h('p', { class: 'boot' }, explain(e)),
      h('p', { class: 'boot' }, h('button', { class: 'btn', onclick: () => location.reload() }, 'Réessayer')));
    return;
  }
  route();
  addEventListener('hashchange', route);
}

function route() {
  const c = readCode(location.hash.slice(1));
  if (!c || c === code) return code ? undefined : home();
  prefs.lobbies.some(l => l.code === c) ? enter(c) : home(c);
}

if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.EP_PREVIEW)
  navigator.serviceWorker.register('sw.js').catch(() => {});
start();
