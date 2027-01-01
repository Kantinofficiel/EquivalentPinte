// Les deux langues. Le français est écrit dans le code ; boot.js charge en.js avant tout le reste si l'anglais est choisi.
// Un texte à traduire s'écrit T('…') ou T`… ${x}`, et sa traduction va dans en.js, sous la clé « … {0} ». Sans traduction, le français s'affiche.
const EN = globalThis.EP_EN || null;
export const LANG = 'ep2_lang';
export const lang = EN ? 'en' : 'fr';

// {0} : la première valeur. {0|drink|drinks} : au singulier ou au pluriel selon elle.
const put = (t, v) => t.replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i, one, many) => (one === undefined ? String(v[i]) : String(v[i]) === '1' ? one : many));
export function T(s, ...v) {
  if (!s.raw) return EN?.ui[s] ?? (s.includes('|') ? s.split('|')[0] : s);
  const t = EN?.ui[s.reduce((k, x, i) => k + `{${i - 1}}` + x)];
  return t === undefined ? s.reduce((k, x, i) => k + String(v[i - 1]) + x) : put(t, v);
}
// Une liste de questions ou de mots : celle de la langue choisie.
export const W = (name, list) => EN?.words[name] || list;
// Le pluriel commence à 2 en français. En anglais, tout sauf 1.
export const many = n => (EN ? n !== 1 : n > 1);
// 1er, 2e… ou 1st, 2nd, 3rd.
export const nth = n => (EN ? n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th') : n === 1 ? '1er' : n + 'e');
export const comma = s => (EN ? s : s.replace('.', ','));

// Boissons, tailles et plats sont enregistrés en français, pour que les deux langues cohabitent dans une soirée. Ils se traduisent à l'affichage.
export function dn(name) {
  if (!EN || !name) return name;
  const m = /^(.*) \(([^()]*)\)$/.exec(name);
  return EN.names[name] || (m ? `${EN.names[m[1]] || m[1]} (${EN.names[m[2]] || m[2]})` : name);
}
// Le nom français d'un texte traduit : les favoris des jeux restent les mêmes dans les deux langues.
let back = null;
export const fr = s => (EN ? (back ||= new Map(Object.entries(EN.ui).map(([k, v]) => [v, k]))).get(s) ?? s : s);

export function setLang(l) {
  try { localStorage.setItem(LANG, l); } catch { return; }
  location.reload();
}
