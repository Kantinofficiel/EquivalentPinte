// Calculs et données fixes, sans affichage.

// 1 EP = 1 pinte de 50 cl à 5 % = 2,5 cl d'alcool pur
export const PURE_CL_PER_EP = 2.5;
export const GAUGE_MAX = 14;

export const DRINKS = [
  { name: 'Bière blonde', abv: 5, icon: '🍺', formats: [['Galopin', 12.5], ['Demi', 25], ['Canette', 33], ['Pinte', 50], ['Pichet', 100]] },
  { name: 'Paix-Dieu', abv: 10, icon: '🌕', formats: [['Galopin', 12.5], ['Demi', 25], ['Bouteille', 33], ['Pinte', 50]] },
  { name: 'Bière forte / IPA', abv: 8, icon: '🍻', formats: [['Demi', 25], ['Canette', 33], ['Pinte', 50]] },
  { name: 'Vin', abv: 12, icon: '🍷', formats: [['Petit verre', 10], ['Verre', 12.5], ['Grand verre', 18], ['Pichet', 50]] },
  { name: 'Champagne / Prosecco', abv: 12.5, icon: '🥂', formats: [['Coupe / flûte', 12.5], ['Verre généreux', 15]] },
  { name: 'Shot', abv: 40, icon: '🥃', formats: [['Simple', 3], ['Double', 5]] },
];

export const SPIRITS = [['Ricard / anis', 45], ['Vodka', 40], ['Gin', 37.5], ['Whisky', 40], ['Rhum', 40]];

export const RATIOS = [
  { text: '1:4', label: 'Léger', factor: 1 / 5 },
  { text: '1:3', label: 'Moyen', factor: 1 / 4 },
  { text: '1:2', label: 'Fort', factor: 1 / 3 },
  { text: '1:1', label: 'Chargé', factor: 1 / 2 },
];

export const TIERS = [
  { max: 1, emoji: '🌱', title: 'Frais', color: '#34d399' },
  { max: 2, emoji: '😏', title: 'Pompette', color: '#60a5fa' },
  { max: 4, emoji: '🥳', title: 'Bien entamé(e)', color: '#fbbf24' },
  { max: 6, emoji: '🤪', title: 'Complètement cuit(e)', color: '#fb923c' },
  { max: 8, emoji: '🚨', title: 'Blackout imminent', color: '#f87171' },
  { max: 10, emoji: '🧘', title: 'Philosophe du trottoir', color: '#c084fc' },
  { max: 12, emoji: '👽', title: 'En comm. avec les aliens', color: '#a5b4fc' },
  { max: 14, emoji: '👻', title: 'Légende urbaine / fantôme', color: '#f472b6' },
  { max: Infinity, emoji: '📞', title: 'A appelé son ex à 4h du mat', color: '#fda4af' },
];

export const ep = (vol, abv) => (vol * abv) / 250;
export const sumEp = drinks => drinks.reduce((s, d) => s + ep(d.vol, d.abv), 0);
export const tierOf = v => TIERS.find(t => v <= t.max + 1e-9);

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmt = n => nf.format(n);
export const fmt1 = n => nf1.format(n);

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

export function when(at, now = Date.now()) {
  const d = new Date(at);
  const t = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return now - at < 20 * 3600e3 ? t : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + t;
}
