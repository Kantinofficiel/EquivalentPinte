// Calculs et données fixes, sans affichage.
import { T } from './i18n.js';

// Une pinte de 50 cl à 10 % vaut 10 EP, donc 1 EP = 0,5 cl d'alcool pur.
export const PURE_CL_PER_EP = 0.5;
export const GAUGE_MAX = 100;

export const DRINKS = [
  { name: 'Bière blonde', abv: 5, icon: '🍺', formats: [['Galopin', 12.5], ['Demi', 25], ['Canette', 33], ['Pinte', 50], ['Pichet', 100]] },
  { name: 'Paix-Dieu', abv: 10, icon: '🌕', formats: [['Galopin', 12.5], ['Demi', 25], ['Bouteille', 33], ['Pinte', 50]] },
  { name: 'Bière forte / IPA', abv: 8, icon: '🍻', formats: [['Demi', 25], ['Canette', 33], ['Pinte', 50]] },
  { name: 'Vin', abv: 12, icon: '🍷', formats: [['Petit verre', 10], ['Verre', 12.5], ['Grand verre', 18], ['Pichet', 50]] },
  { name: 'Champagne / Prosecco', abv: 12.5, icon: '🥂', formats: [['Coupe / flûte', 12.5], ['Verre généreux', 15]] },
  { name: 'Shot', abv: 40, icon: '🥃', formats: [['Simple', 3], ['Double', 5]] },
];

export const RATIOS = [
  { text: '1:4', label: T('Léger'), factor: 1 / 5 },
  { text: '1:3', label: T('Moyen'), factor: 1 / 4 },
  { text: '1:2', label: T('Fort'), factor: 1 / 3 },
  { text: '1:1', label: T('Chargé'), factor: 1 / 2 },
];

// Paliers recalés après plusieurs soirées : une grosse soirée tourne autour de 30-45 EP, pas 20.
export const TIERS = [
  { max: 8, emoji: '🌱', title: T('Frais'), color: '#34d399' },
  { max: 18, emoji: '😏', title: T('Pompette'), color: '#60a5fa' },
  { max: 32, emoji: '🥳', title: T('Bien entamé(e)'), color: '#fbbf24' },
  { max: 45, emoji: '🤪', title: T('Complètement cuit(e)'), color: '#fb923c' },
  { max: 58, emoji: '🚨', title: T('Blackout imminent'), color: '#f87171' },
  { max: 72, emoji: '🧘', title: T('Philosophe du trottoir'), color: '#c084fc' },
  { max: 86, emoji: '👽', title: T('En comm. avec les aliens'), color: '#a5b4fc' },
  { max: 100, emoji: '👻', title: T('Légende urbaine / fantôme'), color: '#f472b6' },
  { max: Infinity, emoji: '📞', title: T('A appelé son ex à 4h du mat'), color: '#fda4af' },
];

export const ep = (vol, abv) => (vol * abv) / 50;
export const sumEp = drinks => drinks.reduce((s, d) => s + ep(d.vol, d.abv), 0);
export const tierOf = v => TIERS.find(t => v <= t.max + 1e-9);

const nf = new Intl.NumberFormat(T('fr-FR'), { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat(T('fr-FR'), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmt = n => nf.format(n);
export const fmt1 = n => nf1.format(Math.round(n * 1000) / 1000);

// Accepte la virgule française. Renvoie NaN si ce n'est pas un nombre.
export const num = s => {
  const t = String(s).trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};
export const validDrink = d =>
  d.name.length > 0 && d.name.length <= 60 && d.vol > 0 && d.vol <= 500 && d.abv >= 0 && d.abv <= 100;

export const clean = (s, max) => String(s).replace(/\s+/g, ' ').trim().slice(0, max);

// Sans 0/O, 1/I/L : on se dicte le code dans un bar bruyant.
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(6)), n => ALPHA[n % ALPHA.length]).join('');
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), n => n.toString(16).padStart(2, '0')).join('');
export const readCode = s => {
  const c = String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 && [...c].every(x => ALPHA.includes(x)) ? c : null;
};

export function ranking(members, drinks) {
  const by = new Map(members.map(m => [m.id, []]));
  for (const d of drinks) by.get(d.m)?.push(d);
  return members
    .map(m => ({ ...m, drinks: by.get(m.id), ep: sumEp(by.get(m.id)) }))
    .sort((a, b) => b.ep - a.ep || a.name.localeCompare(b.name, 'fr'));
}

// Formats gardés en mémoire : les recréer à chaque date ralentissait l'affichage.
const HM = new Intl.DateTimeFormat(T('fr-FR'), { hour: '2-digit', minute: '2-digit' }), DMON = new Intl.DateTimeFormat(T('fr-FR'), { day: 'numeric', month: 'short' });
// Empreinte courte d'une longue chaîne (photo), calculée une seule fois par photo.
const marks = new Map();
export function mark(s) {
  let k = marks.get(s);
  if (k) return k;
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  k = s.length + ':' + (x >>> 0).toString(36);
  if (marks.size > 300) marks.clear();
  marks.set(s, k);
  return k;
}
export const hm = t => HM.format(t);
export const when = (at, now = Date.now()) => (now - at < 20 * 3600e3 ? '' : DMON.format(at) + ' ') + HM.format(at);

// ---------- alcoolémie estimée ----------

// Formule de Widmark : grammes d'alcool / (coefficient × poids). k = coefficient × poids, en kg.
// Vitesse d'élimination, en g/L par heure. Moyenne mesurée : 0,15 ; l'essentiel des gens tient entre 0,10 et 0,25
// (Jones, des centaines d'essais contrôlés). Les gros buveurs éliminent plus vite (enzymes induites).
export const LEVELS = [
  { lvl: 1, emoji: '🐣', title: T('Petit joueur'), burn: 0.12 },
  { lvl: 2, emoji: '🙂', title: T('Occasionnel'), burn: 0.15 },
  { lvl: 3, emoji: '🍻', title: T('Bon vivant'), burn: 0.18 },
  { lvl: 4, emoji: '🏆', title: T('Alcoolo assumé'), burn: 0.21 },
];
// Fourchette de la projection « si tu t'arrêtes maintenant » : jamais plus optimiste que 0,10.
export const SLOW_BURN = 0.10, FAST_BURN = 0.15;
export const SEXES = { h: T('Homme'), f: T('Femme'), x: T('Autre') };

// Profil → paramètres du calcul. Ce qui manque prend une valeur moyenne.
export function bodyOf({ sex, age, kg, lvl } = {}) {
  const w = kg || 70;
  const r = sex === 'h' ? 0.7 : sex === 'f' ? 0.6 : 0.65;
  // L'eau du corps baisse avec l'âge chez l'homme (équation de Watson, taille moyenne de 1,75 m) ; pas d'effet net chez la femme.
  const water = a => 2.447 - 0.09516 * a + 0.1074 * 175 + 0.3362 * w;
  const old = age && sex !== 'f' ? water(age) / water(30) : 1;
  return { k: r * w * (sex === 'h' ? old : (1 + old) / 2), burn: (LEVELS.find(x => x.lvl === lvl) || LEVELS[1]).burn };
}
const ABSORB_H = 0.75;         // montée sur 45 min, entre à jeun (30) et après un repas (60)

export const FOODS = [
  ['🥜', 'Apéro, chips', 1], ['🧀', 'Planche', 1], ['🍟', 'Frites', 1], ['🥗', 'Salade', 1], ['🍰', 'Dessert', 1], ['🥪', 'Sandwich', 2],
  ['🍕', 'Pizza', 2], ['🍔', 'Burger', 2], ['🥙', 'Kebab', 2], ['🍝', 'Pâtes', 2], ['🫕', 'Raclette, fondue', 2], ['🍽️', 'Repas complet', 2],
];
// Manger dans les 3 h avant un verre (ou juste après) étale son absorption. Ça n'élimine rien.
const meal = (at, foods) => Math.max(0, ...foods.filter(f => f.at > at - 3 * 3600e3 && f.at < at + 30 * 60e3).map(f => f.size));
const absorb = (at, foods) => { const size = meal(at, foods); return size === 2 ? 1 : size === 1 ? 0.85 : ABSORB_H; };
export const STEP = 5 * 60e3;
// Une part de l'alcool bu n'arrive jamais dans le sang (premier passage par l'estomac et le foie) : 10 %
// l'estomac vide, 20 % après un vrai repas. Sans ça, le calcul surestime nettement les grosses soirées.
const KEEP = { 0: 0.90, 1: 0.85, 2: 0.80 };
export const grams = (d, foods = []) => d.vol * 10 * (d.abv / 100) * 0.8 * KEEP[meal(d.at, foods)];

// Repères d'état, en g/L, d'après le Manuel MSD, et un cours de médecine légale (Sétif) pour le palier 2. Ils varient beaucoup d'une personne à l'autre.
export const ZONES = [
  { from: 0, emoji: '🌱', name: T('Sobre ou presque'), text: T('peu d’effets ressentis') },
  { from: 0.2, emoji: '😌', name: T('Détendu, moins vif'), text: T('légère somnolence, conduite déjà perturbée') },
  { from: 0.5, emoji: '🥴', name: T('Jugement altéré'), text: T('gestes nettement moins précis') },
  { from: 1, emoji: '🤪', name: T('Ça titube'), text: T('paroles confuses, plus d’inhibition, trous de mémoire') },
  { from: 1.5, emoji: '😵', name: T('Confusion'), text: T('réactions lentes, amorphe : gardez un œil dessus') },
  { from: 2, emoji: '🤢', name: T('Nausées'), text: T('désorienté, vomissements possibles : ne le laissez pas seul') },
  { from: 3, emoji: '🚑', name: T('Perte de conscience'), text: T('fréquente à ce niveau : appelez le 15 ou le 112') },
  { from: 4, emoji: '☠️', name: T('Danger de mort'), text: T('appelez le 15 ou le 112 tout de suite') },
];
export const zoneOf = v => ZONES.findLast ? ZONES.findLast(z => v >= z.from) : [...ZONES].reverse().find(z => v >= z.from);

// Temps pour boire un verre, en heures : un shot d'un coup, sinon 6 min par EP, entre 5 et 45 min.
export const sipTime = d => (d.vol <= 6 ? 1 : Math.min(45, Math.max(5, ep(d.vol, d.abv) * 6))) / 60;

// turn : { at, burn } change la vitesse d'élimination à partir de cet instant (projections).
// Points [temps, g/L] toutes les 5 min entre from et to. L'heure d'un verre est celle où on le commence.
export function bacCurve(drinks, { k, burn }, from, to, foods = [], turn = null) {
  const dt = STEP / 3600e3;
  const list = drinks.map(d => { const h = absorb(d.at, foods) + sipTime(d); return { at: d.at, end: d.at + h * 3600e3, rate: grams(d, foods) / h }; }).filter(d => d.rate > 0);
  const t0 = Math.min(from, ...list.map(d => d.at));
  let c = 0, before = 0;
  const out = [];
  for (let t = t0; ; t += STEP) {
    // Le dernier point tombe entre deux pas : on interpole.
    if (t >= to) { out.push([to, t === to ? c : before + (c - before) * (to - (t - STEP)) / STEP]); return out; }
    // De même pour le premier, quand la vue commence en cours de soirée.
    if (t > from && !out.length) out.push([from, before + (c - before) * (from - (t - STEP)) / STEP]);
    if (t >= from) out.push([t, c]);
    before = c;
    let g = 0;
    for (const d of list) {
      const a = Math.max(t, d.at), b = Math.min(t + STEP, d.end);
      if (b > a) g += d.rate * (b - a) / 3600e3;
    }
    c = Math.max(0, c + g / k - (turn && t >= turn.at ? turn.burn : burn) * dt);
  }
}

// Sans accents ni majuscules, pour la recherche.
export const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9.]+/g, ' ').trim();

// ---------- une personne, plusieurs téléphones ----------
// « of » sur un participant dit : ce téléphone suit le profil d'un autre participant. Ses verres et messages comptent pour lui.
export function unite(raw, uid) {
  const byId = new Map(raw.members.map(m => [m.id, m]));
  const root = id => {
    const seen = new Set();
    let cur = id;
    while (byId.has(byId.get(cur)?.of)) {
      if (seen.has(cur)) return id;
      seen.add(cur);
      cur = byId.get(cur).of;
    }
    return cur;
  };
  const move = x => { const m = root(x.m); return m === x.m ? x : { ...x, m }; };
  return {
    ...raw,
    self: root(uid),
    members: raw.members.filter(m => root(m.id) === m.id).map(m => {
      const links = raw.members.filter(x => x.id !== m.id && root(x.id) === m.id).map(x => x.id);
      return links.length ? { ...m, links } : m;
    }),
    drinks: raw.drinks.map(move),
    foods: raw.foods.map(move),
    messages: raw.messages.map(x => { const by = root(x.by); return by === x.by ? x : { ...x, by, from: x.by }; }),
  };
}

// Deux prénoms qui se ressemblent assez pour demander « c'est toi ? ».
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function alike(a, b) {
  const x = plain(a), y = plain(b);
  // Prénoms sans lettre latine (emoji, autre alphabet) : égalité stricte.
  if (!x || !y) return a.trim() === b.trim();
  if (x === y) return true;
  const n = Math.min(x.length, y.length);
  if (n >= 3 && (x.startsWith(y) || y.startsWith(x))) return true;
  if (n < 4) return false;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] !== y[j - 1]));
    row = next;
  }
  return row[y.length] <= (n >= 7 ? 2 : 1);
}
