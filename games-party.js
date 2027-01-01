// Troisième série : plateau, dessin, quiz, réflexes et jeux de rôle.
import { h, fill, sheet, toast } from './ui.js';
import { MOTS, QCM, PROVERBES, DEVINETTES, PAYS, LIEUX, CHINOIS, DEBATS, PARANO, POUVOIRS, RENCONTRES, BINGO, REGLES } from './games-words.js';
import { rnd, pick, shuffle, buzz, deck, gage, sober, sips, lose, RANKS, CARDS, die, prompts, countdown, steps, crew, pass } from './games-kit.js';
import { T, many, comma } from './i18n.js';

const BIG = T('Grand groupe');
const give = n => sober ? T('choisis qui fait un gage') : T`distribue ${sips(n)}`;
const result = text => h('p', { class: 'result', 'aria-live': 'polite' }, text);

// Classement des essais : le dernier perd. better(a, b) < 0 si a est meilleur.
function board(better, show) {
  const list = h('ol', { class: 'tiers' }), all = [];
  return { el: list, add(x) {
    all.push(x);
    fill(list, all.map((v, i) => [v, i]).sort((a, b) => better(a[0], b[0])).map(([v, i], k, a) =>
      h('li', {}, h('b', {}, show(v)), T`essai ${i + 1}`, a.length > 1 && k === a.length - 1 && T(' · dernier, ') + (sober ? T('un gage') : sips(2)))));
  } };
}

// Question puis réponse, à enchaîner.
function riddles(title, intro, next, after) {
  const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
  const go = () => {
    const [q, a] = next();
    fill(out, q);
    steps(btns, [T('Voir la réponse'), () => { fill(out, q.cloneNode(true), h('b', {}, a), h('p', { class: 'muted' }, after())); steps(btns, [T('Suivant'), go]); }]);
  };
  sheet(title, h('p', { class: 'muted' }, intro), out, btns);
  go();
}
const winner = () => sober ? T('Le premier qui a trouvé donne un gage.') : T('Le premier qui a trouvé distribue une gorgée.');

export const PARTY = [
  // ---------- hasard ----------
  { cat: T('Hasard'), icon: '🪿', name: T('Jeu de l’oie'), sub: T('Un plateau, un pion chacun'), min: 2, run(players) {
    const KINDS = [['⭐', T('Case tranquille')], ['🍺', () => sober ? T('Gage : ') + gage() + '.' : T('Tu bois une gorgée.')], ['🎁', () => T('Tu ') + (sober ? T('choisis qui fait un gage.') : T('distribues 2 gorgées.'))], ['⏩', T('Avance de 3')], ['⏪', T('Recule de 3')], ['🎭', () => T('Gage : ') + gage() + '.'], ['💧', T('Un grand verre d’eau pour toi')],
      ['👯', () => sober ? T('Tes deux voisins échangent leur place.') : T('Tes deux voisins boivent une gorgée.')], ['😴', T('Tu passes ton prochain tour')], ['🎉', () => sober ? T('Gage collectif : tout le monde danse 10 secondes.') : T('Tout le monde trinque.')]];
    const grid = h('div', { class: 'goose' }), line = result(''), cube = h('div', { class: 'stage dice' }), btn = h('button', { class: 'btn', onclick: () => play() }, T('Lancer le dé'));
    let cells, pos, skip, turn, over;
    const draw = () => fill(grid, cells.map((k, i) => {
      const row = Math.floor(i / 6), col = row % 2 ? 5 - i % 6 : i % 6;
      return h('div', { class: i === 35 ? 'end' : null, style: { 'grid-row': row + 1, 'grid-column': col + 1 } }, h('span', { 'aria-hidden': 'true' }, i === 0 ? '🚩' : i === 35 ? '🏁' : KINDS[k][0]),
        h('small', {}, players.filter((_, p) => pos[p] === i).map(n => h('i', { class: n === players[turn] ? 'now' : null }, [...n].slice(0, 2).join('')))));
    }));
    const start = () => { cells = Array.from({ length: 36 }, () => rnd(KINDS.length)); pos = players.map(() => 0); skip = new Set(); turn = rnd(players.length); over = false; fill(cube, die(6)); fill(line, T`${players[turn]} commence. Premier arrivé, premier servi.`); fill(btn, T('Lancer le dé')); draw(); };
    const play = () => {
      if (over) return start();
      const who = turn, n = 1 + rnd(6);
      fill(cube, die(n));
      buzz(40);
      pos[who] = Math.min(35, pos[who] + n);
      let text;
      if (pos[who] < 35) {
        const [ic, t] = KINDS[cells[pos[who]]];
        text = typeof t === 'function' ? t() : t + '.';
        if (ic === '⏩') pos[who] = Math.min(35, pos[who] + 3);
        if (ic === '⏪') pos[who] = Math.max(0, pos[who] - 3);
        if (ic === '😴') skip.add(who);
      }
      if (pos[who] === 35) { over = true; draw(); buzz([60, 40, 120]); fill(line, T`${players[who]} gagne ! Les autres : ${sober ? T('un gage collectif') : sips(2)}.`); fill(btn, T('Nouvelle partie')); return; }
      do turn = (turn + 1) % players.length; while (skip.delete(turn));
      draw();
      fill(line, T`${players[who]} fait ${n}. ${text}`, h('span', { class: 'q' }, T`À ${players[turn]}`));
    };
    sheet(T('Jeu de l’oie'), grid, line, cube, btn);
    start();
  } },
  { cat: T('Hasard'), icon: '🥢', name: T('La courte paille'), sub: T('Chacun tire, une seule courte'), min: 2, run(players) {
    const out = h('div', { class: 'straws' }), line = result(''), again = h('button', { class: 'btn', onclick: () => start() }, T('Rejouer'));
    const start = () => {
      const n = Math.min(players.length, 20), bad = rnd(n);
      let left = n;
      again.hidden = true;
      fill(line, T('Une paille chacun.'));
      fill(out, Array.from({ length: n }, (_, i) => {
        const b = h('button', { 'aria-label': T('Paille ') + (i + 1), onclick: () => {
          b.disabled = true;
          b.classList.add(i === bad ? 'short' : 'long');
          left--;
          if (i !== bad) { fill(line, left === 1 ? T('Longue… la dernière est donc la courte !') : T('Longue, sauvé.')); return; }
          out.querySelectorAll('button').forEach(x => { x.disabled = true; });
          buzz([120, 60, 200]);
          fill(line, T`La courte ! ${lose(2)}`);
          again.hidden = false;
        } });
        return b;
      }));
    };
    sheet(T('La courte paille'), out, line, again);
    start();
  } },
  { cat: T('Hasard'), icon: '🎰', name: T('Machine à sous'), sub: T('Trois rouleaux'), run() {
    const S = ['🍺', '🍒', '🍋', '💎', '🔔', '🍀'], out = h('div', { class: 'stage slots', 'aria-live': 'polite' }), line = result(T('Tire le levier.'));
    fill(out, S.slice(0, 3).map(x => h('span', {}, x)));
    let t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.disabled = true;
      fill(line);
      let i = 0;
      const end = [pick(S), pick(S), pick(S)];
      // Un petit coup de pouce : un tirage sur six donne trois pareils.
      if (!rnd(6)) end.fill(end[0]);
      t = setInterval(() => {
        i++;
        fill(out, end.map((x, k) => h('span', {}, i > 8 + k * 5 ? x : pick(S))));
        if (i < 20) return;
        clearInterval(t);
        btn.disabled = false;
        const n = new Set(end).size;
        buzz(n === 1 ? [60, 40, 60, 40, 200] : 40);
        fill(line, n === 1 ? (end[0] === '🍺' ? T`Jackpot de bières : ${sober ? T('gage collectif') : T('tout le monde trinque')} !` : T`Jackpot : ${give(5)} !`) : n === 2 ? T`Une paire : ${give(1)}.` : T`Rien : ${lose(1)}.`);
      }, 70);
    } }, T('Tirer'));
    sheet(T('Machine à sous'), out, line, btn).addEventListener('close', () => clearInterval(t));
  } },
  { cat: T('Hasard'), icon: '🎁', name: T('Boîtes mystère'), sub: T('Neuf boîtes, trois pièges'), run() {
    const out = h('div', { class: 'boxes' }), line = result(''), again = h('button', { class: 'btn ghost', onclick: () => start() }, T('Nouvelles boîtes'));
    const start = () => {
      const inside = shuffle([['💣', () => T`Piège : ${lose(3)}`], ['💣', () => T`Piège : ${lose(2)}`], ['💣', () => T`Piège : ${lose(1)}`], ['🎁', () => T`Cadeau : ${give(3)}.`], ['🎁', () => T`Cadeau : ${give(1)}.`], ['💧', () => T('Un grand verre d’eau.')], ['🎭', () => T`Gage : ${gage()}.`], ['🛡️', () => T('Immunité : tu refuses la prochaine pénalité.')], ['🔁', () => T('Ouvre encore une boîte.')]]);
      fill(line, T('Chacun son tour, choisis une boîte.'));
      fill(out, inside.map(([ic, f], i) => { const b = h('button', { 'aria-label': T('Boîte ') + (i + 1), onclick: () => { b.disabled = true; fill(b, ic); buzz(ic === '💣' ? 150 : 30); fill(line, f()); } }, '📦'); return b; }));
    };
    sheet(T('Boîtes mystère'), out, line, again);
    start();
  } },
  { cat: T('Hasard'), icon: '🎳', name: T('Le 421'), sub: T('Trois dés, trois lancers'), run() {
    let v, keep, left;
    const score = d => {
      const s = [...d].sort((a, b) => b - a), k = s.join('');
      if (k === '421') return [1000, T('421 !')];
      if (s[0] === s[2]) return [500 + (s[0] === 1 ? 7 : s[0]), T('Brelan de ') + s[0]];
      if (s[0] - s[1] === 1 && s[1] - s[2] === 1) return [300 + s[0], T('Suite ') + s.join('-')];
      return [Number(k) / 10, s.join('-')];
    };
    const out = h('div', { class: 'stage dice keep' }), line = result(''), btn = h('button', { class: 'btn', onclick: () => roll() }), stop = h('button', { class: 'btn ghost', onclick: () => done() }, T('Je m’arrête là'));
    const b = board((x, y) => y[0] - x[0], x => x[1]);
    b.el.classList.add('wide');
    const draw = () => fill(out, v.map((n, i) => h('button', { 'aria-pressed': String(keep[i]), 'aria-label': T`Dé ${n}, ${keep[i] ? T('gardé') : T('à relancer')}`, onclick: () => { if (left && left < 3) { keep[i] = !keep[i]; draw(); } } }, die(n))));
    const start = () => { v = [4, 2, 1]; keep = [false, false, false]; left = 3; draw(); fill(line, T('Le meilleur : 4-2-1, puis brelan, suite, plus gros total.')); fill(btn, T('Lancer')); stop.hidden = true; };
    const done = () => { b.add(score(v)); left = 0; fill(line, score(v)[1]); fill(btn, T('Joueur suivant')); stop.hidden = true; };
    const roll = () => {
      if (!left) return start();
      v = v.map((n, i) => (keep[i] ? n : 1 + rnd(6)));
      left--;
      buzz(40);
      draw();
      if (!left || score(v)[0] === 1000) return done();
      fill(line, T`${score(v)[1]}. Touche les dés à garder.`);
      fill(btn, T`Relancer (${left})`);
      stop.hidden = false;
    };
    sheet(T('Le 421'), out, line, btn, stop, b.el);
    start();
  } },
  { cat: T('Hasard'), icon: '🅾️', name: T('Bingo de la soirée'), sub: T('À cocher toute la nuit'), run() {
    const KEY = 'ep2_bingo', load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
    let s = load();
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
    const LINES = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]];
    const out = h('div', { class: 'bingo' }), line = result('');
    const full = () => LINES.filter(l => l.every(i => s.on.includes(i))).length;
    const draw = () => {
      fill(out, s.cells.map((c, i) => h('button', { 'aria-pressed': String(s.on.includes(i)), onclick: () => {
        const was = full();
        s.on = s.on.includes(i) ? s.on.filter(x => x !== i) : [...s.on, i];
        save();
        draw();
        if (full() > was) { buzz([60, 40, 60, 40, 200]); toast(T`Bingo ! ${sober ? T('Gage collectif.') : T('Tout le monde trinque.')}`); }
      } }, c)));
      fill(line, full() ? T`${full()} ligne${full() > 1 ? 's' : ''} complète${full() > 1 ? 's' : ''}` : T('Touche une case quand ça arrive. Une ligne : bingo.'));
    };
    const start = () => { s = { cells: shuffle(BINGO).slice(0, 16), on: [] }; save(); draw(); };
    sheet(T('Bingo de la soirée'), line, out, h('button', { class: 'btn ghost', onclick: start }, T('Nouvelle grille')));
    s?.cells?.length === 16 ? draw() : start();
  } },
  // ---------- cartes ----------
  { cat: T('Cartes'), icon: '🂡', name: T('Poker express'), sub: T('Cinq cartes, la pire main perd'), min: 2, run(players) {
    const val = c => RANKS.indexOf(c.r) + 2, NAMES = [T('Carte haute'), T('Paire'), T('Double paire'), T('Brelan'), T('Suite'), T('Couleur'), T('Full'), T('Carré'), T('Quinte flush')];
    const rank = cs => {
      const n = {};
      cs.forEach(c => { n[val(c)] = (n[val(c)] || 0) + 1; });
      const g = Object.entries(n).map(([v, k]) => [k, Number(v)]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), v = g.map(x => x[1]), flush = cs.every(c => c.s === cs[0].s);
      const wheel = v.join() === '14,5,4,3,2', run = g.length === 5 && (v[0] - v[4] === 4 || wheel);
      const t = run && flush ? 8 : g[0][0] === 4 ? 7 : g[0][0] === 3 && g[1][0] === 2 ? 6 : flush ? 5 : run ? 4 : g[0][0] === 3 ? 3 : g[0][0] === 2 && g[1][0] === 2 ? 2 : g[0][0] === 2 ? 1 : 0;
      return [t, ...(wheel && run ? [5] : v)];
    };
    const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (b[i] || 0) - (a[i] || 0); return 0; };
    const out = h('ul', { class: 'hands poker' }), line = result('');
    const go = () => {
      const d = shuffle(CARDS), all = players.slice(0, 10).map(p => { const cs = d.splice(0, 5).sort((a, b) => val(b) - val(a)); return { p, cs, k: rank(cs) }; }).sort((a, b) => cmp(a.k, b.k));
      fill(out, all.map((x, i) => h('li', { class: i ? (i === all.length - 1 ? 'lost' : null) : 'won' }, h('span', {}, x.p, h('small', {}, NAMES[x.k[0]])), x.cs.map(c => h('span', { class: 'mini-card' + ('♥♦'.includes(c.s) ? ' red' : '') }, c.r + c.s)))));
      fill(line, T`${all[0].p} : ${give(2)}. ${all.at(-1).p} : ${lose(2)}`);
      buzz(60);
    };
    sheet(T('Poker express'), line, h('button', { class: 'btn', onclick: go }, T('Redistribuer')), out);
    go();
  } },
  { cat: T('Cartes'), icon: '🧩', name: T('Paires'), sub: T('Retrouve les cartes jumelles'), run() {
    const S = ['🍺', '🍷', '🍕', '🎸', '🦄', '🌵', '🚀', '🐸', '🎩', '🍉'], out = h('div', { class: 'boxes four-col' }), line = result(''), again = h('button', { class: 'btn ghost', onclick: () => start() }, T('Mélanger'));
    let t;
    const start = () => {
      clearTimeout(t);
      const cards = shuffle(shuffle(S).slice(0, 8).flatMap(x => [x, x]));
      let open = [], found = 0, miss = 0;
      fill(line, T('Raté : tu passes la main. Paire : tu rejoues.'));
      const bs = cards.map((c, i) => h('button', { 'aria-label': T('Carte ') + (i + 1), onclick: () => {
        if (open.length === 2 || open.includes(i) || bs[i].classList.contains('ok')) return;
        fill(bs[i], c); bs[i].classList.add('up'); open.push(i);
        if (open.length < 2) return;
        const [a, b] = open;
        if (cards[a] === cards[b]) {
          bs[a].classList.add('ok'); bs[b].classList.add('ok'); open = [];
          fill(line, ++found === 8 ? T`Fini, avec ${miss} raté${miss > 1 ? 's' : ''} !` : T`Paire : ${give(1)}. Rejoue.`);
          buzz(40);
        } else {
          miss++;
          fill(line, miss % 3 ? T('Raté, au suivant.') : T`Troisième raté : ${lose(1)}`);
          t = setTimeout(() => { open.forEach(k => { fill(bs[k]); bs[k].classList.remove('up'); }); open = []; }, 1000);
        }
      } }));
      fill(out, bs);
    };
    sheet(T('Paires'), out, line, again).addEventListener('close', () => clearTimeout(t));
    start();
  } },
  // ---------- défis ----------
  { cat: T('Défis'), icon: '✏️', name: T('Dessine !'), sub: T('Du doigt, ils devinent'), run() {
    const next = deck(MOTS), COL = ['#f8fafc', '#fbbf24', '#f87171', '#60a5fa', '#34d399'];
    const cv = h('canvas', { class: 'draw', 'aria-label': T('Zone de dessin') }), out = h('div', { class: 'stage' }, T('Regarde ton mot en secret, puis dessine-le. 60 secondes, sans lettres ni chiffres.')), btns = h('div', { class: 'row' }), tools = h('div', { class: 'inks' });
    let ink = COL[0], last = null, on = false;
    const g = cv.getContext('2d');
    const clear = () => { const r = cv.getBoundingClientRect(), k = devicePixelRatio || 1; cv.width = r.width * k; cv.height = r.height * k; g.scale(k, k); g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; };
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { if (!on) return; last = at(e); try { cv.setPointerCapture(e.pointerId); } catch {} g.strokeStyle = ink; g.beginPath(); g.moveTo(...last); g.lineTo(last[0] + 0.1, last[1]); g.stroke(); });
    cv.addEventListener('pointermove', e => { if (!last) return; const p = at(e); g.strokeStyle = ink; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; });
    for (const x of ['pointerup', 'pointercancel']) cv.addEventListener(x, () => { last = null; });
    const inks = () => fill(tools, COL.map((c, i) => h('button', { 'aria-pressed': String(c === ink), 'aria-label': [T('Blanc'), T('Jaune'), T('Rouge'), T('Bleu'), T('Vert')][i], style: { '--c': c }, onclick: () => { ink = c; inks(); } })), h('button', { class: 'link', onclick: clear }, T('Effacer')));
    const start = () => {
      const w = next();
      on = false; cv.hidden = tools.hidden = true;
      fill(out, h('span', {}, T('Ton mot')), h('b', {}, w));
      steps(btns, [T('Je dessine'), () => {
        cv.hidden = tools.hidden = false; on = true;
        clear(); inks();
        const end = ok => { on = false; tools.hidden = true; fill(out, h('span', {}, T('C’était')), h('b', {}, w), h('p', {}, ok ? T`Trouvé ! Dessinateur et devin : ${give(1)}.` : T`Raté : ${lose(2)}`)); steps(btns, [T('Dessinateur suivant'), start]); };
        fill(out, countdown(60, () => end(false)));
        steps(btns, [T('Trouvé !'), () => end(true)]);
      }], [T('Autre mot'), start]);
    };
    cv.hidden = tools.hidden = true;
    steps(btns, [T('Voir mon mot'), start]);
    sheet(T('Dessine !'), out, cv, tools, btns);
  } },
  { cat: T('Défis'), icon: '🪢', name: T('Le pendu'), sub: T('Sept erreurs maximum'), run() {
    const next = deck(MOTS.filter(w => w.length >= 5 && w.length <= 14)), plain = c => c.normalize('NFD')[0].toLowerCase();
    const word = h('div', { class: 'gallows' }), line = result(''), keys = h('div', { class: 'keys' }), again = h('button', { class: 'btn', onclick: () => start() }, T('Mot suivant'));
    const start = () => {
      const w = [...next()];
      let miss = 0;
      const seen = new Set();
      again.hidden = true;
      const show = end => fill(word, w.map(c => h('span', { class: /\p{L}/u.test(c) ? null : 'gap' }, !/\p{L}/u.test(c) ? c : end || seen.has(plain(c)) ? c.toUpperCase() : '')));
      const over = text => { show(true); fill(line, text); keys.querySelectorAll('button').forEach(b => { b.disabled = true; }); again.hidden = false; };
      show();
      fill(line, '❤️'.repeat(7));
      fill(keys, [...'abcdefghijklmnopqrstuvwxyz'].map(l => { const b = h('button', { onclick: () => {
        b.disabled = true; seen.add(l);
        const hit = w.some(c => plain(c) === l);
        b.classList.add(hit ? 'hit' : 'miss');
        if (!hit) { miss++; buzz(80); }
        if (miss === 7) return over(T`Pendu ! Toute l’équipe : ${sober ? T('un gage collectif') : sips(1)}.`);
        show();
        if (w.every(c => !/\p{L}/u.test(c) || seen.has(plain(c)))) return over(T`Trouvé ! Celui qui a donné la dernière lettre : ${give(2)}.`);
        fill(line, '❤️'.repeat(7 - miss) + '🖤'.repeat(miss));
      } }, l.toUpperCase()); return b; }));
    };
    sheet(T('Le pendu'), word, line, keys, again);
    start();
  } },
  { cat: T('Défis'), icon: '⭕', name: T('Morpion'), sub: T('À deux, vite fait'), run() {
    const W = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], out = h('div', { class: 'boxes' }), line = result('');
    let g, who, over;
    const draw = () => fill(out, g.map((x, i) => h('button', { 'aria-label': T`Case ${i + 1}${x ? ', ' + x : ''}`, class: x === '❌' ? 'up' : null, onclick: () => {
      if (over || g[i]) return;
      g[i] = who;
      const win = W.some(l => l.every(k => g[k] === who)), tie = !win && g.every(Boolean);
      over = win || tie;
      const other = who === '❌' ? '⭕' : '❌';
      fill(line, win ? T`${who} gagne ! ${other} : ${lose(1)}` : tie ? T('Match nul : on trinque.') : T`À ${other}`);
      who = other;
      draw();
    } }, x || '')));
    const start = () => { g = Array(9).fill(''); who = pick(['❌', '⭕']); over = false; fill(line, T`${who} commence`); draw(); };
    sheet(T('Morpion'), line, out, h('button', { class: 'btn ghost', onclick: start }, T('Recommencer')));
    start();
  } },
  { cat: T('Défis'), icon: '🐹', name: T('Tape la taupe'), sub: T('20 secondes de réflexes'), run() {
    const out = h('div', { class: 'boxes' }), line = result(T('Tape les taupes, évite les bombes.')), b = board((x, y) => y - x, x => x), clock = h('div', { class: 'center' });
    let t, n;
    const start = () => {
      n = 0; btn.hidden = true;
      const cells = Array.from({ length: 9 }, (_, i) => h('button', { 'aria-label': T('Trou ') + (i + 1) }));
      cells.forEach(c => c.addEventListener('pointerdown', () => { if (!c.dataset.on) return; n += c.dataset.on === 'x' ? -2 : 1; buzz(c.dataset.on === 'x' ? 120 : 15); delete c.dataset.on; fill(c); fill(line, n); }));
      fill(out, cells);
      fill(line, 0);
      let prev = -1;
      const pop = () => {
        if (!out.isConnected) return;
        cells.forEach(c => { delete c.dataset.on; fill(c); });
        let i; do i = rnd(9); while (i === prev);
        prev = i;
        const bad = !rnd(5);
        cells[i].dataset.on = bad ? 'x' : 'o';
        fill(cells[i], bad ? '💣' : '🐹');
        t = setTimeout(pop, 620);
      };
      pop();
      fill(clock, countdown(20, () => { clearTimeout(t); cells.forEach(c => { delete c.dataset.on; fill(c); }); b.add(n); fill(line, T`Score : ${n}`); fill(clock); fill(btn, T('Joueur suivant')); btn.hidden = false; }));
    };
    const btn = h('button', { class: 'btn', onclick: () => start() }, T('Commencer'));
    sheet(T('Tape la taupe'), line, out, clock, btn, b.el).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Défis'), icon: '➗', name: T('Calcul mental'), sub: T('30 secondes, tant que tu peux'), run() {
    const out = h('div', { class: 'stage' }, T('Choisis la bonne réponse. Une erreur retire un point.')), btns = h('div', { class: 'row wrap' }), b = board((x, y) => y - x, x => x);
    const start = () => {
      let n = 0;
      const q = h('b', { class: 'xl' });
      const ask = () => {
        const op = rnd(3), x = op === 2 ? 2 + rnd(8) : 5 + rnd(40), y = op === 2 ? 2 + rnd(8) : 3 + rnd(25), r = op === 0 ? x + y : op === 1 ? x - y : x * y;
        fill(q, `${x} ${'+−×'[op]} ${y}`.replace('-', '−'));
        const opts = new Set([r]);
        while (opts.size < 4) opts.add(r + (1 + rnd(9)) * (rnd(2) ? 1 : -1));
        fill(btns, shuffle([...opts]).map(v => h('button', { class: 'btn ghost', onclick: () => { if (v === r) n++; else { n--; buzz(80); } ask(); } }, String(v).replace('-', '−'))));
      };
      fill(out, q, countdown(30, () => { b.add(n); fill(out, h('span', {}, T('Score')), h('b', {}, n)); steps(btns, [T('Joueur suivant'), start]); }));
      ask();
    };
    steps(btns, [T('Commencer'), start]);
    sheet(T('Calcul mental'), out, btns, b.el);
  } },
  { cat: T('Défis'), icon: '🔍', name: T('Trouve l’intrus'), sub: T('Un emoji différent, vite'), run() {
    const P = [['😀', '😃'], ['🐶', '🐺'], ['🍎', '🍅'], ['🌕', '🌝'], ['🐱', '🦁'], ['🍺', '🍻'], ['🌲', '🎄'], ['🚗', '🚕'], ['🐸', '🐢'], ['🍊', '🍑'], ['⚽', '🏐'], ['🐭', '🐹'], ['🦊', '🐻'], ['🎂', '🍰'], ['🌹', '🌷'], ['🧀', '🌽'], ['😎', '🤓'], ['🍩', '🍪']];
    const next = deck(P), out = h('div', { class: 'odd' }), line = result(T('Dix grilles, le plus vite possible.')), b = board((x, y) => x - y, x => comma((x / 1000).toFixed(1)) + ' s');
    const start = () => {
      let k = 0, plus = 0;
      const t0 = performance.now();
      btn.hidden = true;
      const grid = () => {
        const [a, z] = shuffle(next()), odd = rnd(36);
        fill(line, T`Grille ${k + 1} sur 10`);
        fill(out, Array.from({ length: 36 }, (_, i) => h('button', { 'aria-label': i === odd ? z : a, onclick: () => {
          if (i !== odd) { plus += 2000; buzz(120); fill(line, T`Raté, +2 s (${k + 1} sur 10)`); return; }
          if (++k < 10) return grid();
          const s = performance.now() - t0 + plus;
          b.add(s);
          fill(out);
          fill(line, T`Terminé en ${comma((s / 1000).toFixed(1))} s`);
          fill(btn, T('Joueur suivant'));
          btn.hidden = false;
        } }, i === odd ? z : a)));
      };
      grid();
    };
    const btn = h('button', { class: 'btn', onclick: start }, T('Commencer'));
    sheet(T('Trouve l’intrus'), line, out, btn, b.el);
  } },
  { cat: T('Défis'), icon: '🎯', name: T('Pile au centre'), sub: T('Arrête la barre dans le vert'), run() {
    const bar = h('i'), way = h('div', { class: 'aim' }, h('b'), bar), line = result(T('Trois essais, on additionne les écarts.')), b = board((x, y) => x - y, x => x);
    let x = 0, run = false, tries = 0, sum = 0, raf, t0;
    const loop = now => {
      if (!run || !bar.isConnected) return;
      const p = ((now - t0) / (900 - tries * 180)) % 2;
      x = p < 1 ? p : 2 - p;
      bar.style.left = x * 100 + '%';
      raf = requestAnimationFrame(loop);
    };
    const btn = h('button', { class: 'btn', onclick: () => {
      if (!run) { if (tries === 3) { tries = 0; sum = 0; } run = true; t0 = performance.now(); raf = requestAnimationFrame(loop); fill(btn, T('Stop !')); return; }
      run = false;
      cancelAnimationFrame(raf);
      const off = Math.round(Math.abs(x - 0.5) * 200);
      sum += off; tries++;
      buzz(off < 8 ? [40, 40, 40] : 40);
      fill(line, T`${off < 8 ? T('En plein dedans') : off < 25 ? T('Presque') : T('Loupé')} : écart ${off}. Total ${sum}.`);
      if (tries === 3) { b.add(sum); fill(btn, T('Joueur suivant')); } else fill(btn, T`Essai ${tries + 1}, plus vite`);
    } }, T('Partir'));
    sheet(T('Pile au centre'), way, line, btn, b.el).addEventListener('close', () => { run = false; cancelAnimationFrame(raf); });
  } },
  { cat: T('Défis'), icon: '🔢', name: T('Mémoire des chiffres'), sub: T('Un chiffre de plus à chaque fois'), run() {
    let n, num, t;
    const out = h('div', { class: 'stage huge' }, '1234'), line = result(T('Retiens le nombre, puis tape-le.')), input = h('input', { id: 'digits', inputmode: 'numeric', autocomplete: 'off', 'aria-label': T('Le nombre à retrouver') });
    const form = h('form', { class: 'row', hidden: true, onsubmit: e => {
      e.preventDefault();
      if (!input.value.trim()) return;
      form.hidden = true;
      if (input.value.trim() === num) { n++; fill(line, T('Bien joué, on monte.')); t = setTimeout(show, 700); }
      else { buzz(200); fill(out, num); fill(line, T`Perdu à ${n} chiffres. ${n < 7 ? lose(2) : give(2)}`); fill(btn, T('Joueur suivant')); btn.hidden = false; }
    } }, input, h('button', { class: 'btn auto' }, T('Valider')));
    const show = () => {
      num = String(1 + rnd(9)) + Array.from({ length: n - 1 }, () => rnd(10)).join('');
      fill(out, num);
      t = setTimeout(() => { fill(out, '?'); input.value = ''; form.hidden = false; input.focus(); }, 900 + n * 350);
    };
    const btn = h('button', { class: 'btn', onclick: () => { btn.hidden = true; n = 4; fill(line, T('Regarde bien…')); show(); } }, T('Commencer'));
    sheet(T('Mémoire des chiffres'), out, line, form, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Défis'), icon: '🥁', name: T('Garde le tempo'), sub: T('Continue sans le repère'), run() {
    const pad = h('button', { class: 'tap' }, T('Touche pour lancer')), line = result(T('Quatre battements à l’écran, puis tape les huit suivants au même rythme. Le tempo est le même pour tout le monde.'));
    // Un seul tempo par partie : les scores ne se comparent que comme ça.
    let state = 'idle', gap = 450 + rnd(400), taps, t, b = board((x, y) => x - y, x => x + ' ms');
    const scores = h('div', { class: 'f' }, b.el);
    pad.addEventListener('pointerdown', () => {
      if (state === 'show' || state === 'end') return;
      if (state === 'idle') {
        state = 'show'; taps = [];
        let i = 0;
        const t0 = performance.now();
        const beat = () => {
          if (i++ < 4) { pad.classList.add('beat'); buzz(30); fill(pad, h('b', {}, i)); setTimeout(() => pad.classList.remove('beat'), 120); t = setTimeout(beat, Math.max(0, t0 + i * gap - performance.now())); }
          else { state = 'go'; fill(pad, h('b', {}, T('À toi'))); }
        };
        return beat();
      }
      taps.push(performance.now());
      fill(pad, h('b', {}, taps.length));
      if (taps.length < 8) return;
      state = 'end';
      const err = Math.round(taps.slice(1).reduce((s, x, i) => s + Math.abs(x - taps[i] - gap), 0) / 7);
      b.add(err);
      fill(pad, T`${err} ms d’écart moyen`, h('small', {}, err < 40 ? T('Un vrai métronome') : err < 90 ? T('Pas mal') : T('Le batteur a trop bu')));
      t = setTimeout(() => { state = 'idle'; fill(pad, T('Joueur suivant : touche pour lancer')); }, 2500);
    });
    const change = h('button', { class: 'btn ghost', onclick: () => {
      const old = gap;
      while (Math.abs(gap - old) < 60) gap = 450 + rnd(400);
      clearTimeout(t);
      state = 'idle';
      pad.classList.remove('beat');
      fill(pad, T('Nouveau tempo : touche pour lancer'));
      b = board((x, y) => x - y, x => x + ' ms');
      fill(scores, b.el);
    } }, T('Changer de tempo'));
    sheet(T('Garde le tempo'), line, pad, scores, change).addEventListener('close', () => clearTimeout(t));
  } },
  // ---------- ambiance ----------
  { cat: T('Ambiance'), icon: '🎓', name: T('Culture G'), sub: T('Quatre réponses, une bonne'), run() {
    const next = deck(QCM), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row wrap' }), foot = h('div', { class: 'row' });
    let streak = 0;
    const go = () => {
      const [q, ok, ...no] = next();
      fill(out, h('b', {}, q));
      fill(foot);
      const bs = shuffle([ok, ...no]).map(x => h('button', { class: 'btn ghost', onclick: () => {
        bs.forEach(b => { b.disabled = true; if (b.textContent === ok) b.classList.add('good'); });
        const win = x === ok;
        if (!win) buzz(120);
        streak = win ? streak + 1 : 0;
        out.append(h('p', {}, win ? T`Bonne réponse : ${give(streak > 2 ? 2 : 1)}.${streak > 1 ? T` Série de ${streak}.` : ''}` : T`Raté : ${lose(1)}`));
        steps(foot, [T('Question suivante'), go]);
      } }, x));
      fill(btns, bs);
    };
    sheet(T('Culture G'), out, btns, foot);
    go();
  } },
  { cat: T('Ambiance'), icon: '🗺️', name: T('Drapeaux'), sub: T('Quel pays ?'), run() {
    const next = deck(PAYS);
    riddles(T('Drapeaux'), T('Le premier qui dit le pays gagne.'), () => { const [p, f] = next(); return [h('div', { class: 'flag' }, f), p]; }, winner);
  } },
  { cat: T('Ambiance'), icon: '🏛️', name: T('Capitales'), sub: T('Un pays, une ville'), run() {
    const next = deck(PAYS);
    riddles(T('Capitales'), T('Chacun son tour. Raté : ') + (sober ? T('un gage.') : T('une gorgée.')), () => { const [p, , c] = next(); return [h('b', {}, p), c]; }, () => T('Au suivant.'));
  } },
  { cat: T('Ambiance'), icon: '📜', name: T('Finis le proverbe'), sub: T('Le vrai, ou le tien'), run() {
    const next = deck(PROVERBES);
    riddles(T('Finis le proverbe'), T('Trouve la vraie fin, ou invente la plus drôle.'), () => { const [a, z] = next(); return [h('p', {}, a + '…'), '… ' + z]; }, () => sober ? T('La fin inventée la plus drôle donne un gage.') : T('La fin inventée la plus drôle distribue deux gorgées.'));
  } },
  { cat: T('Ambiance'), icon: '❓', name: T('Devinettes'), sub: T('Et blagues de comptoir'), run() {
    const next = deck(DEVINETTES);
    riddles(T('Devinettes'), T('Lis à voix haute, le groupe cherche.'), () => { const [q, a] = next(); return [h('p', {}, q), a]; }, winner);
  } },
  { cat: T('Ambiance'), icon: '🤫', name: T('Paranoïa'), sub: T('Une question secrète, un prénom'), run() {
    const next = deck(PARANO), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const q = next();
      fill(out, h('p', {}, T('Lis la question en secret, puis dis à voix haute le prénom de la personne qui y répond le mieux.')));
      steps(btns, [T('Lire la question'), () => {
        fill(out, h('b', {}, q));
        steps(btns, [T('C’est dit, je cache'), () => {
          fill(out, h('b', {}, T('Pile : la question est révélée')), h('p', {}, T('Face : personne ne saura jamais.')));
          steps(btns, [T('Lancer la pièce'), () => {
            const pile = rnd(2);
            buzz(60);
            fill(out, h('span', {}, pile ? T('Pile !') : T('Face !')), pile ? h('b', {}, q) : h('b', {}, T('Le secret est gardé')), h('p', {}, pile ? '' : T`La personne citée : ${lose(1)} pour la frustration.`));
            steps(btns, [T('Joueur suivant'), go]);
          }]);
        }]);
      }]);
    };
    sheet(T('Paranoïa'), out, btns);
    go();
  } },
  { cat: T('Ambiance'), icon: '🏮', name: T('Portrait chinois'), sub: T('Si c’était un animal…'), min: 2, run(players) {
    const next = deck(CHINOIS), who = deck(players);
    prompts(T('Portrait chinois'), T('Tout le monde répond en même temps, à trois. La personne choisit la meilleure réponse, la pire ') + (sober ? T('fait un gage.') : T('prend une gorgée.')), () => [h('span', {}, T('Si')), h('b', {}, who()), h('p', {}, T`était ${next()}, ce serait…`)]);
  } },
  { cat: T('Ambiance'), icon: '🗯️', name: T('Débat absurde'), sub: T('Défends l’indéfendable'), min: 2, run(players) {
    const next = deck(DEBATS), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [a, b] = shuffle(players), t = next();
      fill(out, h('span', {}, T`${a} contre ${b}`), h('b', {}, t), h('p', {}, T`${a} est pour, ${b} est contre. 30 secondes chacun.`));
      const speak = (who, side, then) => { fill(out, h('span', {}, t), h('b', {}, `${who}, ${side}`), countdown(30, then)); steps(btns, [T('J’ai fini'), then]); };
      const vote = () => { fill(out, h('span', {}, t), h('b', {}, T('Au vote !')), h('p', {}, T`Le perdant : ${lose(2)}`)); steps(btns, [T('Nouveau débat'), go]); };
      steps(btns, [T`${a} commence`, () => speak(a, T('pour'), () => speak(b, T('contre'), vote))], [T('Autre sujet'), go]);
    };
    sheet(T('Débat absurde'), out, btns);
    go();
  } },
  { cat: T('Ambiance'), icon: '📖', name: T('L’histoire sans fin'), sub: T('Une phrase chacun, un mot imposé'), run() {
    const next = deck(MOTS);
    let n = 0;
    prompts(T('L’histoire sans fin'), T('Continue l’histoire d’une phrase, avec le mot affiché. Blocage de plus de 10 secondes : ') + (sober ? T('un gage.') : T('une gorgée.')), () => [h('span', {}, n++ ? T`Phrase ${n}` : T('Il était une fois…')), h('b', {}, next())], T('Joueur suivant'));
  } },
  // ---------- grand groupe ----------
  { cat: BIG, icon: '🕶️', name: T('Le lieu secret'), sub: T('Un espion parmi vous'), run(players) {
    crew(T('Le lieu secret'), players, 4, list => {
      const next = deck(LIEUX), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const start = () => {
        const place = next(), count = list.length >= 12 ? 2 : 1, spies = shuffle(list).slice(0, count), order = shuffle(list);
        pass(out, btns, order, i => spies.includes(order[i]) ? [h('b', {}, T('Tu es l’espion')), h('p', {}, T('Tu ne connais pas le lieu. Fais semblant, et devine-le.'))] : [h('p', {}, T('Le lieu')), h('b', {}, place)], () => {
          fill(out, h('b', {}, T`${order[0]} pose la première question`), h('p', {}, T('Posez-vous des questions sur le lieu, à tour de rôle, sans être trop précis. Puis votez.')), countdown(300, () => { fill(out, h('b', {}, T('Temps écoulé, votez !'))); }));
          steps(btns, [T('Révéler'), () => {
            fill(out, h('span', {}, place), h('b', {}, T`${many(count) ? T('Espions') : T('Espion')} : ${spies.join(T(' et '))}`), h('p', {}, T`Démasqué : ${lose(3)}. Sinon, ou s’il devine le lieu : ${sober ? T('un gage pour tous les autres') : T('les autres boivent')}.`));
            steps(btns, [T('Nouvelle partie'), start]);
          }]);
        });
      };
      sheet(T('Le lieu secret'), out, btns);
      start();
    });
  } },
  { cat: BIG, icon: '😉', name: T('Le clin d’œil'), sub: T('Un tueur, sans un mot'), run(players) {
    crew(T('Le clin d’œil'), players, 6, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const start = () => {
        const order = shuffle(list), [killer, cop] = shuffle(list);
        pass(out, btns, order, i => order[i] === killer ? [h('b', {}, T('Tu es le tueur')), h('p', {}, T('Fais un clin d’œil discret pour éliminer quelqu’un.'))] : order[i] === cop ? [h('b', {}, T('Tu es l’inspecteur')), h('p', {}, T('Trouve le tueur. Tu as deux accusations.'))] : [h('b', {}, T('Tu es un invité')), h('p', {}, T('Si on te fait un clin d’œil, compte jusqu’à cinq et meurs de façon théâtrale.'))], () => {
          fill(out, h('b', {}, T`${cop} est l’inspecteur`), h('p', {}, T('Installez-vous en cercle et discutez normalement, en vous regardant dans les yeux.')));
          steps(btns, [T('Révéler le tueur'), () => { fill(out, h('span', {}, T('Le tueur était')), h('b', {}, killer), h('p', {}, T`Démasqué : ${lose(3)}. Sinon, l’inspecteur : ${sober ? T('un gage') : sips(2)}.`)); steps(btns, [T('Nouvelle partie'), start]); }]);
        });
      };
      sheet(T('Le clin d’œil'), out, btns);
      start();
    });
  } },
  { cat: BIG, icon: '🔔', name: T('Buzzers'), sub: T('Le téléphone au milieu, 2 à 4 équipes'), run() {
    const COL = ['#1d4ed8', '#be185d', '#047857', '#b45309'], NAMES = [T('Bleus'), T('Roses'), T('Verts'), T('Orange')], next = deck([...QCM.map(q => [q[0], q[1]]), ...PAYS.map(p => [T`Quelle est la capitale de ce pays : ${p[0]} ?`, p[2]])]);
    const q = h('div', { class: 'stage' }), pads = h('div', { class: 'buzz' }), btns = h('div', { class: 'row' }), count = h('div', { class: 'seg' });
    let n = 2, pts = [0, 0, 0, 0], locked = true, cur, out;
    const draw = on => fill(pads, NAMES.slice(0, n).map((t, i) => { const b = h('button', { style: { '--c': COL[i] }, class: on === i ? 'on' : out?.has(i) ? 'out' : null }, h('b', {}, t), h('span', {}, pts[i])); b.addEventListener('pointerdown', () => hit(i)); return b; }));
    const hit = i => {
      if (locked || out.has(i)) return;
      locked = true;
      buzz([80, 40, 80]);
      draw(i);
      fill(q, h('span', {}, cur[0]), h('b', {}, T`Aux ${NAMES[i]} !`));
      steps(btns, [T('Voir la réponse'), () => {
        fill(q, h('span', {}, cur[0]), h('b', {}, cur[1]));
        steps(btns, [T('Juste'), () => { pts[i]++; if (pts[i] === 5) { draw(); fill(q, h('b', {}, T`Les ${NAMES[i]} gagnent !`), h('p', {}, T`Les autres : ${sober ? T('un gage collectif') : sips(2)}.`)); return steps(btns, [T('Nouvelle partie'), start]); } ask(); }], [T('Faux'), () => { pts[i] = Math.max(0, pts[i] - 1); ask(); }]);
      }]);
    };
    const ask = () => { cur = next(); locked = false; out = new Set(); fill(q, h('b', {}, cur[0]), h('p', { class: 'muted' }, T('Le premier qui touche sa couleur répond.'))); draw(); steps(btns, [T('Personne ne sait'), () => { locked = true; fill(q, h('span', {}, cur[0]), h('b', {}, cur[1])); steps(btns, [T('Question suivante'), ask]); }]); };
    const start = () => { pts = [0, 0, 0, 0]; locked = true; out = new Set(); count.hidden = false; seg(); draw(); fill(q, h('p', {}, T('Une couleur par équipe. Quelqu’un lit la question, premier à 5 points.'))); steps(btns, [T('Commencer'), () => { count.hidden = true; ask(); }]); };
    const seg = () => fill(count, [2, 3, 4].map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; seg(); draw(); } }, x + T(' équipes'))));
    sheet(T('Buzzers'), count, q, pads, btns);
    start();
  } },
  { cat: BIG, icon: '💬', name: T('Rencontres express'), sub: T('Une minute, puis on tourne'), run(players) {
    crew(T('Rencontres express'), players, 4, list => {
      const next = deck(RENCONTRES), out = h('div', { class: 'stage' }), pairs = h('div', { class: 'teams' }), btns = h('div', { class: 'row' });
      // Rotation classique : le premier reste, les autres tournent. Tout le monde se croise une fois.
      let ring = shuffle(list), r = 0;
      if (ring.length % 2) ring.push(null);
      const rounds = ring.length - 1;
      const show = () => {
        const n = ring.length;
        fill(pairs, Array.from({ length: n / 2 }, (_, i) => [ring[i], ring[n - 1 - i]]).map(([a, b]) => h('div', { class: 'card' }, h('p', {}, a && b ? `${a} + ${b}` : T`${a || b} se ressert de l’eau`))));
      };
      const ready = () => {
        show();
        fill(out, h('span', {}, T`Tour ${r + 1} sur ${rounds}`), h('b', {}, T('Rejoins ton binôme')));
        steps(btns, [T('Lancer la minute'), () => {
          const end = () => { if (++r === rounds) { fill(pairs); fill(out, h('b', {}, T('Tout le monde s’est parlé !')), h('p', {}, sober ? T('Applaudissez-vous.') : T('On trinque.'))); return steps(btns, [T('Recommencer'), () => { ring = [...shuffle(list), ...(list.length % 2 ? [null] : [])]; r = 0; ready(); }]); } ring = [ring[0], ring.at(-1), ...ring.slice(1, -1)]; ready(); };
          fill(out, h('span', {}, T('Question du tour')), h('b', {}, next()), countdown(60, end));
          steps(btns, [T('Tour suivant'), end]);
        }]);
      };
      sheet(T('Rencontres express'), out, btns, pairs);
      ready();
    });
  } },
  { cat: BIG, icon: '🪄', name: T('Pouvoirs secrets'), sub: T('Un pouvoir chacun, à garder'), run(players) {
    crew(T('Pouvoirs secrets'), players, 3, list => {
      const next = deck(POUVOIRS), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), who = shuffle(list);
      sheet(T('Pouvoirs secrets'), h('p', { class: 'muted' }, T('Retiens ton pouvoir. Il sert une seule fois, quand tu veux ce soir.')), out, btns);
      pass(out, btns, who, () => h('b', {}, next()), () => { fill(out, h('b', {}, T('Tout le monde a un pouvoir')), h('p', {}, T('Annonce-le à voix haute au moment de l’utiliser.'))); fill(btns); });
    });
  } },
  { cat: BIG, icon: '🏓', name: T('Règles express'), sub: T('Beer-pong, flip cup, palmier…'), run() {
    const d = sheet(T('Règles express'), h('p', { class: 'muted' }, T('Des classiques qui se jouent sans téléphone. Avec ou sans alcool : une pénalité peut être un verre d’eau ou un gage.')),
      h('ul', { class: 'list' }, REGLES.map(([ic, name, need, text]) => h('li', {}, h('button', { class: 'item', onclick: () => sheet(name, h('p', { class: 'muted' }, need), text.map(t => h('p', {}, t))) }, h('span', { class: 'emo', 'aria-hidden': 'true' }, ic), h('span', { class: 'grow' }, h('b', {}, name), h('small', {}, need)))))));
    return d;
  } },
];
