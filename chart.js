// Courbes d'alcoolémie estimée, une par personne.
import { h, fill, svg, avatar } from './ui.js';
import { bacCurve, bodyOf, STEP, ZONES, zoneOf, fmt, fmt1, ep, TIERS, tierOf, DRINKS, hm, SLOW_BURN, FAST_BURN } from './logic.js';
import { CATALOG } from './catalog.js';
import { T, dn, comma } from './i18n.js';

// Une couleur par personne, dans un ordre fixe. À partir de 12, deux couleurs peuvent se ressembler :
// les prénoms au bout des courbes, la lecture au doigt et le filtre font la différence.
const COLORS = ['#4c9bff', '#ff7a33', '#1fc58a', '#f0b400', '#ff5fa2', '#35c435', '#a78bfa', '#ff5c5c', '#16c5d9', '#c6e03a', '#e07bff', '#ffa98a',
  '#7dd3fc', '#d9a066', '#86efac', '#fde68a', '#fbb6ce', '#5b8c5a', '#c4b5fd', '#b45309'];
const REST = '#8492a8';
// Bandes de fond, du vert au violet.
const TINT = ['#22c55e', '#84cc16', '#facc15', '#fb923c', '#f97316', '#ef4444', '#db2777', '#a855f7'];
const bands = {
  bac: ZONES.map((z, i) => ({ ...z, color: TINT[i] })),
  ep: TIERS.map((t, i) => ({ from: i ? TIERS[i - 1].max : 0, emoji: t.emoji, name: t.title, color: t.color })),
};
export const g2 = n => comma(n.toFixed(2));

const ICONS = new Map([...CATALOG, ...DRINKS].map(d => [d.name, d.icon]));
const iconOf = x => x.icon || ICONS.get(x.name) || ICONS.get(x.name.replace(/ \([^)]*\)$/, '')) || '🍹';

// Valeur d'une courbe à l'instant t, entre deux points.
export function valueAt(pts, t) {
  let i = pts.findIndex(p => p[0] >= t);
  if (i < 0) return pts[pts.length - 1][1];
  if (!i) return pts[0][1];
  const [a, b] = [pts[i - 1], pts[i]];
  return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1);
}

// EP cumulés : une marche à chaque verre.
function epCurve(drinks, from, to) {
  let v = 0;
  const pts = [[from, 0]];
  for (const d of [...drinks].sort((a, b) => a.at - b.at)) {
    if (d.at > to) break;
    if (d.at > from) pts.push([d.at, v]);
    v += ep(d.vol, d.abv);
    if (d.at > from) pts.push([d.at, v]); else pts[0][1] = v;
  }
  pts.push([to, v]);
  return pts;
}

// Taux actuel d'une personne, pour sa fiche.
export function bacNow(m, drinks, foods) {
  if (!drinks.length) return 0;
  const now = Date.now();
  return bacCurve(drinks, bodyOf(m), Math.min(now, ...drinks.map(d => d.at)), now, foods).at(-1)[1];
}

// Taux le plus haut de la soirée.
export function bacPeak(m, drinks, foods) {
  if (!drinks.length) return 0;
  const at = drinks.map(d => d.at);
  return Math.max(...bacCurve(drinks, bodyOf(m), Math.min(...at), Math.max(...at) + 3 * 3600e3, foods).map(p => p[1]));
}

// L'explication reste ouverte quand le graphique se redessine, chaque minute.
let helpOpen = false;
// Pas de redessin pendant que le doigt lit la courbe : on le garde pour après.
let reading = false, later = null;

export function curves(box, props) {
  if (reading) { later = () => curves(box, props); return; }
  const { members, drinks, foods, pees, start, me, focus, span, metric = 'bac', onMetric, only = [], onOnly, onFocus, onSpan, onProfile } = props;
  const now = Date.now(), isEp = metric === 'ep', unit = isEp ? 'EP' : 'g/L', show = isEp ? fmt1 : g2, BANDS = bands[metric];
  const bandOf = v => (isEp ? BANDS[TIERS.indexOf(tierOf(v))] : zoneOf(v));
  const pick = h('div', { class: 'seg', role: 'group', 'aria-label': T('Que montrer') }, [['bac', T('Alcoolémie')], ['ep', T('EP cumulés')]].map(([v, t]) => h('button', { 'aria-pressed': String(metric === v), onclick: () => onMetric(v) }, t)));
  if (!drinks.length) {
    fill(box, h('p', { class: 'empty' }, T('Les courbes apparaîtront au premier verre.')));
    return;
  }

  // ---------- période affichée ----------
  const first = Math.min(...drinks.map(d => d.at)), last = Math.max(...drinks.map(d => d.at));
  // Une heure de début très éloignée du premier verre écraserait les courbes.
  const begin = start && start < first && first - start < 3 * 3600e3 ? start : first;
  // La couleur suit la personne, même quand on filtre.
  const crew = [...members].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)).map((m, i) => ({ m, color: COLORS[i] || REST }));
  const kept = only.filter(id => crew.some(c => c.m.id === id));
  const people = kept.length ? crew.filter(c => kept.includes(c.m.id)) : crew;
  const own = (list, m) => list.filter(x => x.m === m.id);
  const run = (from, to) => people.map(({ m, color }) => ({
    m, color, mine: m.id === me,
    pts: isEp ? epCurve(own(drinks, m), from, to) : bacCurve(own(drinks, m), bodyOf(m), from, to, own(foods, m)),
  }));
  // stop : fin des courbes. L'axe, lui, couvre au moins 30 min, sans rien prédire.
  let stop = Math.max(now, begin);
  if (isEp) {
    // Les EP ne redescendent pas : 4 h sans rien boire, et on s'arrête peu après le dernier verre.
    if (now - last > 4 * 3600e3) stop = Math.min(stop, last + 30 * 60e3);
  } else if (now - last > 3600e3) {
    // Soirée passée : on s'arrête quand tout le monde est revenu à zéro.
    let end = last;
    for (const s of run(begin, Math.min(now, last + 40 * 3600e3))) for (const [t, v] of s.pts) if (v > 0 && t > end) end = t;
    stop = Math.min(stop, end + 2 * STEP);
  }
  const past = stop < now - 10 * 60e3;
  const spans = [1, 3].filter(x => stop - begin > x * 3600e3 * 1.2);
  const ahead = !isEp && span === 'next' && !past;
  const zoom = spans.includes(span) ? span : null;
  const from = zoom ? stop - zoom * 3600e3 : ahead ? Math.max(begin, stop - 1.5 * 3600e3) : begin;
  const series = run(from, stop);
  const strong = focus && people.some(c => c.m.id === focus) ? focus : null;
  // La personne détaillée en haut et sur la frise : celle choisie, sinon moi, sinon la plus haute.
  const star = series.find(s => s.m.id === strong) || series.find(s => s.mine) || [...series].sort((a, b) => valueAt(b.pts, stop) - valueAt(a.pts, stop))[0];

  // ---------- projection : si personne ne boit plus rien ----------
  // Élimination la plus rapide et la plus lente pour encadrer la personne détaillée : sa propre vitesse,
  // élargie si besoin, et jamais plus optimiste que 0,10 g/L par heure.
  const LIMIT = 16 * 3600e3;
  const future = (m, until, burn) => bacCurve(own(drinks, m), bodyOf(m), stop, until, own(foods, m), burn && { at: stop, burn });
  const zeroAt = pts => { const i = pts.findLastIndex(p => p[1] > 0); return i < 0 ? stop : pts[Math.min(i + 1, pts.length - 1)][0]; };
  let to = Math.max(stop, from + 30 * 60e3), next = null;
  if (ahead) {
    const rate = bodyOf(star.m).burn, hi = Math.max(rate, FAST_BURN), lo = Math.min(rate, SLOW_BURN);
    const far = stop + 60 * 3600e3, fast = zeroAt(future(star.m, far, hi)), slow = zeroAt(future(star.m, far, lo));
    to = Math.min(stop + LIMIT, Math.max(slow + 30 * 60e3, stop + 2 * 3600e3));
    series.forEach(s => { s.next = future(s.m, to); });
    next = { fast, slow, lo: future(star.m, to, hi), hi: future(star.m, to, lo), peak: star.next.reduce((a, p) => (p[1] > a[1] ? p : a)) };
  }
  const at = (s, t) => (s.next && t > stop ? valueAt(s.next, t) : valueAt(s.pts, t));
  const half = t => hm(Math.ceil(t / 18e5) * 18e5);

  // ---------- résumé ----------
  const cur = at(star, stop), zone = bandOf(cur);
  const mineDrinks = own(drinks, star.m), lastOwn = Math.max(...mineDrinks.map(d => d.at));
  const soon = past || isEp ? cur : bacCurve(own(drinks, star.m), bodyOf(star.m), stop, stop + 15 * 60e3, own(foods, star.m)).at(-1)[1];
  const trend = isEp ? (mineDrinks.length ? T`${mineDrinks.length} verre${mineDrinks.length > 1 ? 's' : ''}, le dernier à ${hm(lastOwn)}` : T('Pas encore un verre')) : past ? T('Soirée terminée') : soon > cur + 0.01 ? T('↗ Ça monte encore') : cur > 0.01 ? T('↘ Ça redescend') : T('Rien dans le sang');
  const hero = h('section', { class: 'card now' },
    avatar(star.m, 'mid'),
    h('div', { class: 'grow' }, h('h2', {}, star.m.name, star.mine && h('em', {}, T('toi'))),
      h('p', {}, `${zone.emoji} ${zone.name}`), h('small', {}, trend)),
    h('p', { class: 'now-v' }, h('b', {}, show(cur)), h('small', {}, unit)));

  // ---------- graphique ----------
  const names = !ahead && series.length > 1 && series.length <= 8;
  const W = Math.max(280, box.clientWidth - 20), H = 360, L = 34, R = names ? 58 : 10, TOP = 12, B = 58;
  const top = Math.max(isEp ? 6 : 1, ...series.flatMap(s => [...s.pts, ...(s.next || [])].map(p => p[1])), ...(next ? next.hi.map(p => p[1]) : []));
  const stepY = isEp ? [1, 2, 5, 10, 20, 50, 100].find(s => top / s <= 7) || 200 : [0.25, 0.5, 1, 2].find(s => top / s <= 6) || 2;
  const maxY = Math.ceil(top / stepY - 1e-9) * stepY;
  const X = t => L + (t - from) / (to - from) * (W - L - R);
  const Y = v => H - B - v / maxY * (H - TOP - B);

  const el = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': T`${isEp ? T('EP cumulés') : T('Alcoolémie estimée')} de chaque personne au fil de la soirée, valeurs dans la liste en dessous` });
  // Bandes de repère : plus c'est haut, plus c'est rouge. Le nom s'affiche si la bande est assez haute.
  BANDS.forEach((z, i) => {
    if (z.from >= maxY) return;
    const y2 = Y(z.from), y1 = Y(Math.min(maxY, BANDS[i + 1]?.from ?? maxY));
    el.append(svg('rect', { x: L, width: W - L - R, y: y1, height: y2 - y1, class: 'zone', style: `fill:${z.color}` }));
    if (i) el.append(svg('line', { x1: L, x2: W - R, y1: y2, y2, class: 'mark' }));
    if (i && y2 - y1 >= 16) el.append(svg('text', { x: ahead ? W - R - 6 : L + 6, 'text-anchor': ahead ? 'end' : 'start', y: (y1 + y2) / 2 + 4, class: 'zone-t' }, `${z.emoji} ${z.name}`));
  });
  for (let v = 0; v <= maxY + 1e-9; v += stepY)
    el.append(svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
  el.append(svg('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), class: 'axis' }));

  const spanH = (to - from) / 3600e3;
  const every = [0.25, 0.5, 1, 2, 3, 4, 6, 12].find(s => spanH / s <= (W < 420 ? 4 : 7)) || 12;
  const d0 = new Date(from); d0.setHours(0, 0, 0, 0);
  for (let t = d0.getTime(); t <= to; t += every * 3600e3)
    if (t >= from && X(t) > L + 8 && X(t) < W - 18)
      el.append(svg('line', { x1: X(t), x2: X(t), y1: TOP, y2: H - B, class: 'grid-l' }), svg('text', { x: X(t), y: H - 6, 'text-anchor': 'middle' }, hm(t)));

  // Frise : ce que la personne détaillée a bu, mangé et… évacué.
  const events = [...own(drinks, star.m), ...own(foods, star.m), ...own(pees, star.m)].filter(x => x.at >= from && x.at <= stop).sort((a, b) => a.at - b.at);
  const groups = [];
  for (const x of events) {
    const g = groups[groups.length - 1], px = Math.min(W - R - 6, Math.max(L + 8, X(x.at)));
    if (g && px - g.px < 24) g.list.push(x); else groups.push({ px, list: [x] });
  }
  for (const g of groups) el.append(svg('text', { x: g.px, y: H - B + 24, 'text-anchor': 'middle', class: 'meal' }, iconOf(g.list[0]),
    g.list.length > 1 && svg('tspan', { class: 'more', dx: 1, dy: 4 }, '+' + (g.list.length - 1))));

  const path = pts => pts.map(([t, v], i) => (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  if (next) {
    el.append(svg('path', { d: path(next.hi) + path([...next.lo].reverse()).replace('M', 'L') + 'Z', class: 'fan', fill: star.color }),
      svg('line', { x1: X(stop), x2: X(stop), y1: TOP, y2: H - B, class: 'cross' }),
      svg('text', { x: X(stop) + 5, y: TOP + 11, class: 'peak-t' }, T('maintenant')));
  }

  // Surface colorée sous la courbe de la personne détaillée.
  const base = [[star.pts[0][0], 0], ...star.pts, [star.pts.at(-1)[0], 0]];
  el.append(svg('defs', {}, svg('linearGradient', { id: 'under', x1: 0, x2: 0, y1: 0, y2: 1 }, svg('stop', { offset: 0, 'stop-color': star.color, 'stop-opacity': 0.5 }), svg('stop', { offset: 1, 'stop-color': star.color, 'stop-opacity': 0.04 }))),
    svg('path', { d: path(base) + 'Z', class: 'fan', style: 'fill:url(#under);fill-opacity:1' }));

  // Courbes : la personne choisie ressort, sinon la mienne est un peu plus épaisse.
  for (const s of [...series].sort((a, b) => (a === star) - (b === star))) {
    el.append(svg('path', {
      d: path(s.pts), class: 'line', stroke: s.color, 'stroke-width': s === star ? 4 : 2.5, opacity: strong && s !== star ? 0.28 : 1,
    }));
    if (s.next) el.append(svg('path', {
      d: path(s.next), class: 'line dash', stroke: s.color, 'stroke-width': s === star ? 3 : 1.5, opacity: s === star ? 1 : strong ? 0.2 : 0.55,
    }));
  }
  // Pic de la personne détaillée, s'il est déjà passé.
  const peakOf = s => s.pts.reduce((a, p) => (p[1] > a[1] ? p : a), [from, 0]);
  const pk = peakOf(star);
  if (!isEp && !ahead && pk[1] > 0.05 && stop - pk[0] > 2 * STEP) el.append(svg('circle', { cx: X(pk[0]), cy: Y(pk[1]), r: 5, class: 'peak', stroke: star.color }),
    svg('text', { x: Math.min(W - R - 24, Math.max(L + 26, X(pk[0]))), y: Math.max(TOP + 10, Y(pk[1]) - 10), 'text-anchor': 'middle', class: 'peak-t' }, 'pic ' + g2(pk[1])));
  // Prénoms au bout des lignes, écartés pour ne pas se chevaucher.
  if (names) {
    const tags = series.map(s => ({ s, y: Y(at(s, stop)) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + 15);
    for (let i = tags.length - 1, max = Y(0) + 2; i >= 0; i--) { tags[i].y = Math.min(tags[i].y, max); max = tags[i].y - 15; }
    const x = Math.min(X(stop), W - R);
    for (const { s, y } of tags) {
      const n = [...s.m.name], dim = strong && s !== star ? 0.45 : 1;
      el.append(svg('line', { x1: x + 2, x2: x + 9, y1: Y(at(s, stop)), y2: y, stroke: s.color, class: 'tie', opacity: dim }),
        svg('text', { x: x + 12, y: y + 4, class: 'tag' + (s === star ? ' on' : ''), opacity: dim }, n.length > 7 ? n.slice(0, 5).join('') + '…' : s.m.name));
    }
  }

  // ---------- lecture au doigt ----------
  const cross = svg('line', { y1: TOP, y2: H - B, class: 'cross', visibility: 'hidden' });
  const dots = series.map(s => svg('circle', { r: 4.5, fill: s.color, class: 'pt', visibility: 'hidden' }));
  el.append(cross, ...dots);
  const tip = h('div', { class: 'tip', hidden: true });
  const read = t => {
    tip.hidden = t == null;
    cross.setAttribute('visibility', t == null ? 'hidden' : 'visible');
    dots.forEach(d => d.setAttribute('visibility', t == null ? 'hidden' : 'visible'));
    if (t == null) return;
    cross.setAttribute('x1', X(t)); cross.setAttribute('x2', X(t));
    const rows = series.map((s, i) => {
      const v = at(s, t);
      dots[i].setAttribute('cx', X(t)); dots[i].setAttribute('cy', Y(v));
      return { s, v };
    }).sort((a, b) => b.v - a.v);
    const near = groups.filter(g => Math.abs(g.px - X(t)) < 13).flatMap(g => g.list);
    fill(tip, h('b', {}, hm(t) + (t > stop + 60e3 ? T(' · projection') : '')),
      rows.slice(0, 6).map(({ s, v }) => h('p', { class: s === star ? 'on' : null }, h('i', { class: 'key', style: { background: s.color } }), h('span', { class: 'grow' }, s.m.name), show(v))),
      rows.length > 6 && h('small', {}, T`et ${rows.length - 6} autres`),
      h('small', {}, T`${star.m.name} : ${bandOf(at(star, t)).name}`),
      near.slice(0, 3).map(x => h('small', {}, `${iconOf(x)} ${dn(x.name)}`)));
    // Du côté opposé au doigt, pour ne pas être caché.
    const left = X(t) > L + (W - L - R) / 2;
    tip.style.left = left ? '12px' : 'auto';
    tip.style.right = left ? 'auto' : '12px';
  };
  const move = e => {
    const r = el.getBoundingClientRect();
    const t = from + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (to - from);
    read(Math.min(ahead ? to : stop, Math.max(from, t)));
  };
  const done = () => { reading = false; read(null); const f = later; later = null; f?.(); };
  el.addEventListener('pointerdown', e => { reading = true; move(e); });
  el.addEventListener('pointermove', e => { if (reading || e.pointerType === 'mouse') move(e); });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, done);

  // ---------- liste ----------
  const list = [...series].sort((a, b) => at(b, stop) - at(a, stop) || a.m.name.localeCompare(b.m.name, 'fr')).map(s => {
    const v = at(s, stop), z = bandOf(v), k = own(drinks, s.m).length;
    return h('li', {}, h('button', { class: 'item', 'aria-pressed': String(s.m.id === strong), onclick: () => onFocus(s.m.id === strong ? null : s.m.id) },
      h('i', { class: 'key', style: { background: s.color } }), avatar(s.m),
      h('span', { class: 'grow' }, h('b', {}, s.m.name, s.mine && h('em', {}, T('toi'))),
        h('small', {}, `${z.emoji} ${z.name}`), h('small', {}, isEp ? T`${k} verre${k > 1 ? 's' : ''}` : T`Pic : ${g2(peakOf(s)[1])}${s.m.kg ? '' : T(' · poids non indiqué')}`)),
      h('span', { class: 'val' }, h('b', {}, show(v)), ' ' + unit)));
  });

  fill(box, pick, hero,
    !past && (!isEp || spans.length > 0) && h('div', { class: 'seg' }, [[null, T('Soirée')], ...spans.reverse().map(x => [x, x + T('\u00a0h')]), ...(isEp ? [] : [['next', T('Projection')]])].map(([v, t]) =>
      h('button', { 'aria-pressed': String(v === (ahead ? 'next' : zoom)), onclick: () => onSpan(v) }, t))),
    crew.length > 1 && h('div', { class: 'crew names', role: 'group', 'aria-label': T('Filtrer par personne') },
      h('button', { class: 'chip', 'aria-pressed': String(!kept.length), onclick: () => onOnly([]) }, T('Tous')),
      crew.map(({ m, color }) => h('button', { class: 'chip', 'aria-pressed': String(kept.includes(m.id)), onclick: () => onOnly(kept.includes(m.id) ? kept.filter(x => x !== m.id) : [...kept, m.id]) }, h('i', { class: 'key', style: { background: color } }), h('span', {}, m.name)))),
    h('div', { class: 'card chartcard' }, el, tip,
      h('p', { class: 'hint' }, T('Glisse le doigt pour lire une heure précise.'))),
    next && h('section', { class: 'card' }, h('h2', {}, star.mine ? T('Si tu t’arrêtes maintenant') : T`Si ${star.m.name} s’arrête maintenant`),
      cur < 0.01 && next.peak[1] < 0.01 ? h('p', {}, T('Rien à éliminer pour l’instant.')) : [
        h('p', {}, next.peak[0] > stop + 2 * STEP ? T`↗ Pic d’environ ${g2(next.peak[1])}\u00a0g/L vers ${hm(next.peak[0])}.` : T('↘ Le pic est passé.')),
        h('p', {}, T('Retour à zéro '), h('b', {}, T`entre ${half(next.fast)} et ${half(next.slow)}`), next.slow - stop > 20 * 3600e3 ? T(', le lendemain ou plus tard.') : '.')],
      h('p', { class: 'muted' }, T('Un verre de plus repousse tout. Cette fourchette ne dit pas quand tu peux reprendre le volant.'))),
    !isEp && h('p', { class: 'note' }, T('Estimation très approximative. Ne t’en sers jamais pour savoir si tu peux conduire. Si quelqu’un ne se réveille pas ou respire mal : 15 ou 112.')),
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, past ? T`Fin de soirée, ${hm(stop)}` : T`Maintenant, ${hm(stop)}`),
      strong || kept.length ? h('button', { class: 'link', onclick: () => { onOnly([]); onFocus(null); } }, T('Tout afficher')) : series.length > 1 && h('span', { class: 'muted' }, T('Touche un nom'))),
    h('ul', { class: 'list' }, list),
    !isEp && h('details', { class: 'card', open: helpOpen, ontoggle: e => { helpOpen = e.target.open; } }, h('summary', {}, T('À quoi correspondent les repères\u00a0?')),
      h('ul', { class: 'zones' }, ZONES.map((z, i) => h('li', {}, h('i', { class: 'key', style: { background: TINT[i] } }), h('b', {}, ZONES[i + 1] ? T`${fmt(z.from)} à ${fmt(ZONES[i + 1].from)}` : T`${fmt(z.from)} et +`),
        h('span', {}, T`${z.emoji} ${z.name} : ${z.text}`)))),
      h('p', { class: 'muted' }, T('En g/L, d’après le Manuel MSD et un cours de médecine légale. Chacun réagit différemment : fiez-vous à l’état de la personne, pas au chiffre.'))),
    h('button', { class: 'btn ghost', onclick: onProfile }, members.find(m => m.id === me)?.kg ? T('Modifier mon profil') : T('Compléter mon profil')));
}
