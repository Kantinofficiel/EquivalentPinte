// Boîte à outils commune aux jeux : hasard, pénalités, cartes, dés, minuteur, choix des joueurs.
import { h, fill, sheet, toast } from './ui.js';
import { GAGES } from './games-words.js';
import { T, lang } from './i18n.js';

export const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const pick = a => a[rnd(a.length)];
export const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const buzz = p => navigator.vibrate?.(p);

// Pioche sans répétition tant que la liste n'est pas épuisée.
export const deck = list => { let left = []; return () => (left.length ? left : (left = shuffle(list))).pop(); };

export const gage = deck(GAGES);

export let sober = false;
try { sober = localStorage.getItem('ep2_sober') === '1'; } catch {}
export const sips = n => T`${n} gorgée${n > 1 ? 's' : ''}`;
export const fine = (who, n = 1 + rnd(3)) => sober ? T`${who} : ${gage()} !` : T`${who} boit ${sips(n)} !`;
export const lose = (n = 2) => sober ? T`gage : ${gage()}` : `${sips(n)}`;

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', ...(lang === 'en' ? 'JQKA' : 'VDRA')];
export const CARDS = RANKS.flatMap(r => ['♠', '♥', '♦', '♣'].map(s => ({ r, s })));
export const cardEl = c => h('div', { class: 'playcard' + (c && '♥♦'.includes(c.s) ? ' red' : '') }, c ? [h('b', {}, c.r), h('span', {}, c.s)] : '🍺');

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
export const die = n => h('div', { class: 'die', role: 'img', 'aria-label': T('dé : ') + n }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => h('i', { class: PIPS[n].includes(i) ? 'on' : null })));

export function prompts(title, intro, next, btn = T('Suivant')) {
  const out = h('div', { class: 'stage' });
  const go = () => fill(out, next());
  sheet(title, h('p', { class: 'muted' }, intro), out, h('button', { class: 'btn', onclick: go }, btn));
  go();
}

export const setSober = v => { sober = v; try { localStorage.setItem('ep2_sober', v ? '1' : '0'); } catch {} };

// Compte à rebours : s'arrête tout seul si le panneau est fermé ou si l'élément est remplacé.
export function countdown(secs, done) {
  const el = h('b', { class: 'count', role: 'timer' }, secs);
  let n = secs;
  const t = setInterval(() => {
    if (!el.isConnected) return clearInterval(t);
    fill(el, --n);
    if (n) return;
    clearInterval(t);
    buzz([150, 60, 150]);
    done();
  }, 1000);
  return el;
}

// Jeux préférés, gardés sur ce téléphone. Les défis en ligne ont une clé qui commence par « duel: ».
const FAV = 'ep2_fav';
export const favs = new Set();
try { for (const x of JSON.parse(localStorage.getItem(FAV)) || []) favs.add(String(x)); } catch {}
export function gameTile(g, key, run, changed) {
  const star = h('button', { class: 'star', type: 'button', onclick: () => {
    favs.has(key) ? favs.delete(key) : favs.add(key);
    try { localStorage.setItem(FAV, JSON.stringify([...favs])); } catch {}
    toast(favs.has(key) ? T`${g.name} : ajouté aux favoris.` : T`${g.name} : retiré des favoris.`);
    changed();
  } }), on = favs.has(key);
  star.setAttribute('aria-label', T`${g.name} en favori`);
  star.setAttribute('aria-pressed', String(on));
  star.textContent = on ? '★' : '☆';
  return h('div', { class: 'cell' }, h('button', { class: 'tile', type: 'button', onclick: run },
    h('span', { class: 'emo', 'aria-hidden': 'true' }, g.icon), h('b', {}, g.name), h('small', {}, g.sub)), star);
}

// Boutons d'une étape : [texte, action], le premier est mis en avant.
export const steps = (el, ...list) => fill(el, list.map(([t, f], i) => h('button', { class: 'btn' + (i ? ' ghost' : ''), onclick: f }, t)));

// Choix des joueurs des jeux de groupe : ceux de la soirée, plus ceux qui n'ont pas l'appli.
let extra = [];
const off = new Set();
export function crew(title, players, min, start) {
  const list = h('div', { class: 'crew' }), input = h('input', { id: 'crew-name', maxlength: 16, autocomplete: 'off', placeholder: T('Prénom, ou laisse vide'), 'aria-label': T('Prénom d’un joueur en plus') });
  const go = h('button', { class: 'btn', onclick: () => {
    const l = all().filter(p => !off.has(p));
    if (l.length < min) return toast(T`Il faut au moins ${min} joueurs.`);
    d.close();
    start(l);
  } });
  const all = () => [...new Set([...players, ...extra])];
  const draw = () => {
    const n = all().filter(p => !off.has(p)).length;
    fill(list, all().map(p => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!off.has(p)), onclick: () => { off.has(p) ? off.delete(p) : off.add(p); draw(); } }, p)));
    fill(go, n < min ? T`${n} joueur${n > 1 ? 's' : ''} sur ${min} minimum` : T`Commencer à ${n}`);
  };
  const add = e => {
    e.preventDefault();
    let name = input.value.trim(), i = 1;
    if (!name) { while (all().includes(T('Invité ') + i)) i++; name = T('Invité ') + i; }
    if (all().includes(name)) toast(T('Ce prénom est déjà dans la liste.'));
    else extra.push(name);
    off.delete(name);
    input.value = '';
    draw();
  };
  const d = sheet(title, h('p', { class: 'muted' }, T('Touche un prénom pour le retirer. Ajoute ceux qui n’ont pas l’appli.')), list,
    h('form', { class: 'row', onsubmit: add }, input, h('button', { class: 'btn ghost auto' }, T('Ajouter'))), go);
  draw();
}

// Fait passer le téléphone à chacun pour lui montrer quelque chose en secret.
export function pass(out, btns, names, secret, done) {
  const turn = i => {
    if (i === names.length) return done();
    fill(out, h('span', {}, T`Passe le téléphone à (${i + 1}/${names.length})`), h('b', {}, names[i]));
    steps(btns, [T('Voir mon secret'), () => { fill(out, h('span', {}, names[i]), secret(i)); steps(btns, [T('Cacher'), () => turn(i + 1)]); }]);
  };
  turn(0);
}
