// Courbes d'alcoolémie estimée, une par personne.
import { h, fill, svg, avatar } from './ui.js';
import { bacCurve, bodyOf, STEP, ZONES, zoneOf, fmt } from './logic.js';

// Ordre fixe, vérifié pour le daltonisme sur le fond des cartes. Au-delà de 8 personnes : gris.
const COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];
const REST = '#8492a8';
export const g2 = n => n.toFixed(2).replace('.', ',');
const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Taux actuel d'une personne, pour sa fiche.
export function bacNow(m, drinks, foods) {
  if (!drinks.length) return 0;
  const now = Date.now();
  return bacCurve(drinks, bodyOf(m), Math.min(now, ...drinks.map(d => d.at)), now, foods).at(-1)[1];
}

// L'explication reste ouverte quand le graphique se redessine, chaque minute.
let helpOpen = false;

export function curves(box, { members, drinks, foods, start, me, focus, onFocus, onProfile }) {
  const now = Date.now();
  if (!drinks.length) {
    fill(box, h('p', { class: 'empty' }, 'Les courbes apparaîtront au premier verre.'));
    return;
  }
  const first = Math.min(...drinks.map(d => d.at)), last = Math.max(...drinks.map(d => d.at));
  // Une heure de début très éloignée du premier verre écraserait les courbes.
  const from = start && start < first && first - start < 3 * 3600e3 ? start : first;
  const people = [...members].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const run = to => people.map((m, i) => ({
    m, color: COLORS[i] || REST, mine: m.id === me,
    pts: bacCurve(drinks.filter(d => d.m === m.id), bodyOf(m), from, to, foods.filter(f => f.m === m.id)),
  }));
  // stop : fin des courbes. L'axe, lui, couvre au moins 30 min, sans rien prédire.
  let stop = Math.max(now, from);
  let series;
  if (now - last > 3600e3) {
    // Soirée passée : on s'arrête quand tout le monde est revenu à zéro.
    series = run(Math.min(now, last + 40 * 3600e3));
    let end = last;
    for (const s of series) for (const [t, v] of s.pts) if (v > 0 && t > end) end = t;
    stop = Math.min(stop, end + 2 * STEP);
  }
  series = run(stop);
  const past = stop < now - 10 * 60e3;
  const to = Math.max(stop, from + 30 * 60e3);

  const W = Math.max(280, box.clientWidth - 24), H = 270, L = 38, R = 10, T = 14, B = 28;
  const top = Math.max(1, ...series.flatMap(s => s.pts.map(p => p[1])));
  const stepY = [0.1, 0.25, 0.5, 1, 2].find(s => top / s <= 5) || 2;
  const maxY = Math.ceil(top / stepY - 1e-9) * stepY;
  const X = t => L + (t - from) / (to - from) * (W - L - R);
  const Y = v => H - B - v / maxY * (H - T - B);

  const el = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Alcoolémie estimée de chaque personne au fil de la soirée, valeurs dans la liste en dessous' });
  // Bandes de repère : plus c'est haut, plus c'est rouge. Le nom s'affiche si la bande est assez haute.
  ZONES.forEach((z, i) => {
    if (z.from >= maxY || !i) return;
    const y2 = Y(z.from), y1 = Y(Math.min(maxY, ZONES[i + 1]?.from ?? maxY));
    el.append(svg('rect', { x: L, width: W - L - R, y: y1, height: y2 - y1, class: 'zone', 'fill-opacity': [0, 0.03, 0.07, 0.12, 0.18, 0.27, 0.38][i] }),
      svg('line', { x1: L, x2: W - R, y1: y2, y2, class: 'mark' }));
    if (y2 - y1 >= 17) el.append(svg('text', { x: L + 7, y: y2 - 5, class: 'zone-t' }, z.name));
  });
  for (let v = 0; v <= maxY + 1e-9; v += stepY) {
    el.append(svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v ? 'grid-l' : 'axis' }),
      svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, stepY < 0.5 && stepY !== 0.1 ? g2(v) : v.toFixed(1).replace('.', ',')));
  }
  const spanH = (to - from) / 3600e3;
  const every = [0.25, 0.5, 1, 2, 3, 4, 6, 12].find(s => spanH / s <= (W < 420 ? 4 : 7)) || 12;
  const d0 = new Date(from); d0.setHours(0, 0, 0, 0);
  for (let t = d0.getTime(); t <= to; t += every * 3600e3)
    if (t >= from && X(t) > L + 8 && X(t) < W - 18) el.append(svg('text', { x: X(t), y: H - 8, 'text-anchor': 'middle' }, hm(t)));

  const strong = focus && people.some(m => m.id === focus) ? focus : null;
  const order = [...series].sort((a, b) => (a.m.id === strong) - (b.m.id === strong));
  for (const s of order) {
    const off = strong && s.m.id !== strong;
    el.append(svg('path', {
      d: s.pts.map(([t, v], i) => (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1)).join(''),
      class: 'line', stroke: s.color, 'stroke-width': s.m.id === strong ? 3.5 : 2, opacity: off ? 0.3 : 1,
    }));
  }
  // Repas de la personne choisie (ou les miens), en haut du graphique.
  for (const f of foods.filter(f => f.m === (strong || me) && f.at >= from && f.at <= stop))
    el.append(svg('text', { x: Math.min(W - 14, Math.max(L + 10, X(f.at))), y: T + 6, 'text-anchor': 'middle', class: 'meal' }, f.icon));
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
  const dots = series.map(s => svg('circle', { r: 4.5, fill: s.color, class: 'pt', visibility: 'hidden' }));
  el.append(cross, ...dots);

  const head = h('p', { class: 'muted', 'aria-live': 'off' });
  const list = h('ul', { class: 'list' });
  const show = t => {
    const at = t ?? stop;
    const val = s => { const p = s.pts; return p[Math.min(p.length - 1, Math.max(0, at >= stop ? p.length - 1 : Math.round((at - from) / STEP)))] || p[p.length - 1]; };
    fill(head, t == null ? (past ? `Fin de soirée, ${hm(stop)}` : `Maintenant, ${hm(stop)}`) : `À ${hm(at)}`);
    cross.setAttribute('visibility', t == null ? 'hidden' : 'visible');
    cross.setAttribute('x1', X(at)); cross.setAttribute('x2', X(at));
    series.forEach((s, i) => {
      const v = val(s);
      dots[i].setAttribute('visibility', t == null ? 'hidden' : 'visible');
      dots[i].setAttribute('cx', X(at)); dots[i].setAttribute('cy', Y(v[1]));
    });
    fill(list, series.map(s => {
      const peak = Math.max(0, ...s.pts.map(p => p[1])), z = zoneOf(val(s)[1]);
      return h('li', {}, h('button', { class: 'item', 'aria-pressed': String(s.m.id === strong), onclick: () => onFocus(s.m.id === strong ? null : s.m.id) },
        h('i', { class: 'key', style: { background: s.color } }), avatar(s.m),
        h('span', { class: 'grow' }, h('b', {}, s.m.name, s.mine && h('em', {}, 'toi')),
          h('small', {}, `${z.emoji} ${z.name}`), h('small', {}, `Pic : ${g2(peak)}${s.m.kg ? '' : ' · poids non indiqué'}`)),
        h('span', { class: 'val' }, h('b', {}, g2(val(s)[1])), ' g/L')));
    }));
  };
  const move = e => {
    const r = el.getBoundingClientRect();
    const t = from + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (to - from);
    show(Math.min(stop, Math.max(from, t)));
  };
  el.addEventListener('pointerdown', move);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', () => show(null));
  show(null);

  fill(box,
    h('div', { class: 'card chartcard' }, h('div', { class: 'sec-row' }, h('h2', {}, 'Alcoolémie estimée'), h('span', { class: 'muted' }, 'g/L')), el),
    h('p', { class: 'note' }, 'Estimation très approximative. Ne t’en sers jamais pour savoir si tu peux conduire. Si quelqu’un ne se réveille pas ou respire mal : 15 ou 112.'),
    head, list,
    h('details', { class: 'card', open: helpOpen, ontoggle: e => { helpOpen = e.target.open; } }, h('summary', {}, 'À quoi correspondent les repères\u00a0?'),
      h('ul', { class: 'zones' }, ZONES.map((z, i) => h('li', {}, h('b', {}, ZONES[i + 1] ? `${fmt(z.from)} à ${fmt(ZONES[i + 1].from)}` : `${fmt(z.from)} et +`),
        h('span', {}, `${z.emoji} ${z.name} : ${z.text}`)))),
      h('p', { class: 'muted' }, 'En g/L, d’après le Manuel MSD. Chacun réagit différemment : fiez-vous à l’état de la personne, pas au chiffre.')),
    h('button', { class: 'btn ghost', onclick: onProfile }, members.find(m => m.id === me)?.kg ? 'Modifier mon profil' : 'Compléter mon profil'));
}
