// Défis en ligne : chacun joue sur son téléphone.
// Un défi et les coups de chaque joueur sont des messages « on: duel », donc aucune règle de base à ajouter.
// Un joueur n'a qu'un message par défi, qui contient tous ses coups : le nouveau remplace l'ancien.
import { h, fill, sheet, toast, avatar, icon } from './ui.js';
import { rnd, buzz, sips, sober, die, favs, gameTile } from './games-kit.js';
import { VF, QCM, POURRAIT, PREFERES, GAGES } from './games-words.js';
import { T, lang, comma } from './i18n.js';

// Hasard à graine : tous les joueurs d'un défi ont les mêmes questions.
const dice = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draws = (list, n, r) => { const b = [...list], out = []; while (out.length < n && b.length) out.push(b.splice(Math.floor(r() * b.length), 1)[0]); return out; };
const mix = (list, r) => draws(list, list.length, r);
const dec = (x, d = 1) => comma(x.toFixed(d));
const alive = (el, f) => () => { if (el.isConnected) f(); };
const press = (props, ...kids) => { const { run, ...p } = props; return h('button', { type: 'button', ...p, onpointerdown: e => { e.preventDefault(); run(e); }, onkeydown: e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); run(e); } } }, ...kids); };

// ---------- épreuves : chacun fait son score ----------

function quiz(el, qs, done) {
  const t0 = Date.now();
  let i = 0, right = 0;
  const show = () => {
    if (i === qs.length) return done(right * 1000 - Math.min(999, Math.round((Date.now() - t0) / 1000)));
    const [q, answers, good] = qs[i];
    fill(el, h('p', { class: 'muted center' }, T`${i + 1} sur ${qs.length}`), h('div', { class: 'stage' }, q),
      h('div', { class: 'row wrap' }, answers.map(a => h('button', { class: 'btn ghost', onclick: () => { if (a === good) right++; i++; show(); } }, a))));
  };
  show();
}
const quizScore = total => v => { const n = Math.max(0, Math.ceil(v / 1000)); return T`${n} sur ${total}, en ${n * 1000 - v}\u00a0s`; };

const SOLO = [
  { id: 'reflex', icon: '⚡', name: T('Réflexes'), sub: T('Le plus rapide gagne'), rule: T('Touche l’écran dès qu’il devient vert. Trois essais, on garde la moyenne. Trop tôt : 700 ms de pénalité.'), low: true, show: v => v + '\u00a0ms',
    play(el, r, done) {
      const got = [];
      let t0 = 0, timer;
      const pad = press({ class: 'bigpad', run: () => {
        if (pad.dataset.s === 'wait') { clearTimeout(timer); got.push(700); next(T('Trop tôt !')); }
        else if (pad.dataset.s === 'go') { const ms = Math.round(performance.now() - t0); got.push(Math.min(ms, 2000)); buzz(30); next(ms + '\u00a0ms'); }
      } });
      const next = msg => {
        pad.dataset.s = 'pause';
        fill(pad, msg);
        if (got.length === 3) { setTimeout(alive(el, () => done(Math.round(got.reduce((a, b) => a + b) / 3))), 900); return; }
        setTimeout(alive(el, () => {
          pad.dataset.s = 'wait';
          fill(pad, T('Attends le vert…'));
          timer = setTimeout(alive(el, () => { pad.dataset.s = 'go'; fill(pad, T('Maintenant !')); t0 = performance.now(); }), 1200 + rnd(2600));
        }), msg ? 900 : 0);
      };
      fill(el, pad);
      next('');
    } },
  { id: 'tap', icon: '👊', name: T('Frappe'), sub: T('Le plus de coups en 8 s'), rule: T('Tape le plus vite possible pendant 8 secondes. Le chrono part au premier coup.'), show: v => T`${v} coups`,
    play(el, r, done) {
      let n = 0, on = false, end = false;
      const left = h('p', { class: 'muted center' }, T('Le chrono part au premier coup.'));
      const pad = press({ class: 'bigpad', 'data-s': 'go', run: () => {
        if (end) return;
        if (!on) {
          on = true;
          const stop = performance.now() + 8000;
          const t = setInterval(() => {
            if (!el.isConnected) return clearInterval(t);
            const s = stop - performance.now();
            fill(left, s > 0 ? dec(s / 1000) + '\u00a0s' : T('Fini !'));
            if (s > 0) return;
            clearInterval(t);
            end = true;
            pad.dataset.s = 'pause';
            buzz(120);
            setTimeout(alive(el, () => done(n)), 700);
          }, 50);
        }
        fill(pad, ++n);
      } }, T('Tape !'));
      fill(el, left, pad);
    } },
  { id: 'chrono', icon: '⏱️', name: T('10 secondes pile'), sub: T('Au plus près, à l’aveugle'), rule: T('Arrête le chrono à 10 secondes pile. Il disparaît au bout de 3 secondes.'), low: true, show: v => T`à ${dec(v / 1000, 2)}\u00a0s près`,
    play(el, r, done) {
      const t0 = performance.now();
      const face = h('div', { class: 'stage huge' }, '0,0');
      const t = setInterval(() => { if (!el.isConnected) return clearInterval(t); const s = (performance.now() - t0) / 1000; fill(face, s < 3 ? dec(s) : '?'); }, 60);
      fill(el, face, press({ class: 'btn', run: () => { clearInterval(t); const ms = performance.now() - t0; fill(face, dec(ms / 1000, 2) + '\u00a0s'); fill(el, face); setTimeout(alive(el, () => done(Math.round(Math.abs(ms - 10000)))), 1300); } }, T('Stop')));
    } },
  { id: 'calc', icon: '🧮', name: T('Calcul mental'), sub: T('25 secondes'), rule: T('Le plus de bonnes réponses en 25 secondes. Une erreur retire un point.'), show: v => T`${v} point${v > 1 ? 's' : ''}`,
    play(el, r, done) {
      let n = 0, end = false;
      const stop = Date.now() + 25000, left = h('p', { class: 'muted center' }, '25 s'), box = h('div', { class: 'f' });
      const t = setInterval(() => {
        if (!el.isConnected) return clearInterval(t);
        const s = Math.ceil((stop - Date.now()) / 1000);
        fill(left, T`${Math.max(0, s)}\u00a0s · ${n} point${n > 1 ? 's' : ''}`);
        if (s > 0) return;
        clearInterval(t);
        end = true;
        done(n);
      }, 200);
      const next = () => {
        const k = Math.floor(r() * 3), a = 3 + Math.floor(r() * (k === 2 ? 9 : 40)), b = 3 + Math.floor(r() * (k === 2 ? 9 : 30));
        const good = k === 0 ? a + b : k === 1 ? a : a * b, q = k === 0 ? `${a} + ${b}` : k === 1 ? `${a + b} − ${b}` : `${a} × ${b}`;
        const near = draws([-10, -3, -2, -1, 1, 2, 3, 10].filter(d => good + d >= 0), 3, r).map(d => good + d);
        fill(box, h('div', { class: 'stage huge' }, q), h('div', { class: 'row wrap' }, mix([good, ...near], r).map(x => h('button', { class: 'btn ghost', onclick: () => { if (end) return; n = Math.max(0, n + (x === good ? 1 : -1)); next(); } }, x))));
      };
      fill(el, left, box);
      next();
    } },
  { id: 'vf', icon: '🤔', name: T('Vrai ou faux'), sub: T('8 questions, les mêmes pour tous'), rule: T('8 affirmations, les mêmes pour tout le monde. À égalité, le plus rapide gagne.'), show: quizScore(8),
    play: (el, r, done) => quiz(el, draws(VF, 8, r).map(([q, ok]) => [q, [T('Vrai'), T('Faux')], ok ? T('Vrai') : T('Faux')]), done) },
  { id: 'qcm', icon: '🧠', name: T('Culture générale'), sub: T('6 questions à choix'), rule: T('6 questions, les mêmes pour tout le monde. À égalité, le plus rapide gagne.'), show: quizScore(6),
    play: (el, r, done) => quiz(el, draws(QCM, 6, r).map(([q, good, ...bad]) => [q, mix([good, ...bad], r), good]), done) },
  { id: 'simon', icon: '🎨', name: T('Mémoire'), sub: T('La suite la plus longue'), rule: T('Refais la suite de couleurs. Elle s’allonge à chaque tour, et s’arrête à la première erreur.'), show: v => T`${v} couleur${v > 1 ? 's' : ''}`,
    play(el, r, done) {
      const seq = [], line = h('p', { class: 'result', 'aria-live': 'polite' });
      let at = 0, busy = true;
      const keys = [['#ef4444', T('rouge')], ['#3b82f6', T('bleu')], ['#22c55e', T('vert')], ['#eab308', T('jaune')]].map(([c, n], i) => press({ class: 'simon', style: { '--c': c }, 'aria-label': n, run: () => {
        if (busy) return;
        lit(i, 160);
        if (i !== seq[at]) { busy = true; buzz([80, 40, 80]); fill(line, T('Raté !')); setTimeout(alive(el, () => done(seq.length - 1)), 900); return; }
        if (++at === seq.length) { busy = true; setTimeout(alive(el, round), 650); }
      } }));
      const lit = (i, ms) => { keys[i].classList.add('lit'); setTimeout(() => keys[i].classList.remove('lit'), ms); };
      const round = () => {
        seq.push(Math.floor(r() * 4));
        at = 0;
        fill(line, T('Regarde…'));
        const step = Math.max(300, 620 - seq.length * 25);
        seq.forEach((c, i) => setTimeout(alive(el, () => lit(c, step * 0.6)), 300 + i * step));
        setTimeout(alive(el, () => { busy = false; fill(line, T('À toi !')); }), 300 + seq.length * step);
      };
      fill(el, line, h('div', { class: 'simons' }, keys));
      round();
    } },
  { id: 'des', icon: '🎲', name: T('Trois dés'), sub: T('Garde les meilleurs'), rule: T('Trois dés, trois lancers. Touche ceux que tu veux garder entre deux lancers. Le plus gros total gagne.'), show: v => T`${v} points`,
    play(el, r, done) {
      let vals = [0, 0, 0], kept = new Set(), n = 0;
      const roll = () => {
        vals = vals.map((v, i) => (kept.has(i) ? v : 1 + rnd(6)));
        n++;
        buzz(40);
        draw();
      };
      const draw = () => fill(el, h('div', { class: 'stage dice' }, vals.map((v, i) => h('button', { type: 'button', class: 'hold', 'aria-pressed': String(kept.has(i)), 'aria-label': T`dé ${v}${kept.has(i) ? T(', gardé') : ''}`, onclick: () => { if (n === 3) return; kept.has(i) ? kept.delete(i) : kept.add(i); draw(); } }, die(v)))),
        h('p', { class: 'result' }, T`Total : ${vals.reduce((a, b) => a + b)}`),
        n < 3 && h('button', { class: 'btn', onclick: roll }, T`Relancer (encore ${3 - n})`),
        h('button', { class: 'btn' + (n < 3 ? ' ghost' : ''), onclick: () => done(vals.reduce((a, b) => a + b)) }, T('Garder ce total')));
      roll();
    } },
  { id: 'cible', icon: '🎯', name: T('La cible'), sub: T('Arrête la barre au centre'), rule: T('Arrête le curseur au centre, trois fois. Il accélère à chaque essai. Le plus précis gagne.'), low: true, show: v => (v === 0 ? T('parfait') : T`${v} d’écart`),
    play(el, r, done) {
      let n = 0, sum = 0, pos = 0, stopped = false, t0 = performance.now();
      const dot = h('i', {}), line = h('p', { class: 'result' }, T('Essai 1 sur 3'));
      const tick = () => {
        if (!el.isConnected || n === 3) return;
        if (!stopped) { const p = ((performance.now() - t0) / (1250 - n * 300)) % 2; pos = (p < 1 ? p : 2 - p) * 100; dot.style.left = pos + '%'; }
        requestAnimationFrame(tick);
      };
      fill(el, h('div', { class: 'aim' }, dot), line, press({ class: 'btn', run: () => {
        if (stopped) return;
        stopped = true;
        const gap = Math.round(Math.abs(pos - 50));
        sum += gap;
        buzz(30);
        fill(line, gap ? T`${gap} d’écart` : T('En plein centre !'));
        setTimeout(alive(el, () => { n++; if (n === 3) return done(sum); stopped = false; t0 = performance.now(); fill(line, T`Essai ${n + 1} sur 3`); }), 900);
      } }, T('Stop')));
      tick();
    } },
  { id: 'nombre', icon: '🔢', name: T('Plus ou moins'), sub: T('Trouve le nombre caché'), rule: T('Un nombre entre 1 et 100, le même pour tout le monde. Trouve-le en un minimum d’essais.'), low: true, show: v => T`${v} essai${v > 1 ? 's' : ''}`,
    play(el, r, done) {
      const good = 1 + Math.floor(r() * 100);
      let n = 0, lo = 1, hi = 100;
      const line = h('p', { class: 'stage' }, T('Entre 1 et 100')), input = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 100, 'aria-label': T('Ta proposition') });
      fill(el, line, h('form', { class: 'row', onsubmit: e => {
        e.preventDefault();
        const x = Math.round(Number(input.value));
        input.value = '';
        if (!(x >= 1 && x <= 100)) return;
        n++;
        if (x === good) { fill(line, T`Trouvé : ${good} !`); fill(el, line); buzz(80); setTimeout(alive(el, () => done(n)), 900); return; }
        if (x < good) lo = Math.max(lo, x + 1); else hi = Math.min(hi, x - 1);
        fill(line, h('span', {}, x < good ? T`Plus que ${x}` : T`Moins que ${x}`), h('b', {}, T`Entre ${lo} et ${hi}`));
        input.focus();
      } }, input, h('button', { class: 'btn auto' }, T('Essayer'))));
      input.focus();
    } },
  { id: 'taupe', icon: '🐹', name: T('Tape-taupe'), sub: T('15 secondes'), rule: T('Touche chaque taupe qui sort pendant 15 secondes. Le renard fait perdre un point.'), show: v => T`${v} taupe${v > 1 ? 's' : ''}`,
    play(el, r, done) {
      let n = 0, cur = -1, bad = false, end = false;
      const line = h('p', { class: 'result' }), stop = performance.now() + 15000;
      const holes = Array.from({ length: 9 }, (_, i) => press({ class: 'hole', 'aria-label': 'trou ' + (i + 1), run: () => { if (end || i !== cur) return; n = Math.max(0, n + (bad ? -1 : 1)); buzz(20); cur = -1; fill(holes[i], bad ? '💥' : '⭐'); } }));
      const pop = () => {
        if (!el.isConnected) return;
        holes.forEach(x => fill(x));
        if (performance.now() > stop) { end = true; fill(line, T('Fini !')); setTimeout(alive(el, () => done(n)), 700); return; }
        let i = rnd(9);
        if (i === cur) i = (i + 1) % 9;
        cur = i;
        bad = rnd(5) === 0;
        fill(holes[i], bad ? '🦊' : '🐹');
        fill(line, T`${n} · encore ${Math.ceil((stop - performance.now()) / 1000)}\u00a0s`);
        setTimeout(pop, 620 + rnd(260));
      };
      fill(el, line, h('div', { class: 'holes' }, holes));
      pop();
    } },
].map(g => ({ kind: 'solo', min: 2, ...g }));

// ---------- choix secrets : révélés quand tout le monde a joué ----------

const RPS = [['✊', T('Pierre')], ['✋', T('Feuille')], ['✌️', T('Ciseaux')]];
const PICK = [
  { id: 'vote', icon: '🫵', name: T('Qui de nous…'), sub: T('Vote secret, à 3 et plus'), min: 3, rule: T('Chacun vote en secret. La personne la plus citée perd.'),
    ask: du => T`Qui de nous pourrait ${draws(POURRAIT, 1, dice(du.seed))[0]} ?`,
    choices: (du, ps, c) => ps.map(id => [id, c.name(id)]),
    judge(votes, ps, du, c) {
      const n = tally([...votes.values()]), top = Math.max(...n.values());
      return { win: [], lose: ps.filter(p => n.get(p) === top), rows: ps.map(p => [p, T`${n.get(p) || 0} voix`, n.get(p) || 0]).sort((a, b) => b[2] - a[2]) };
    } },
  { id: 'prefere', icon: '⚖️', name: T('Tu préfères ?'), sub: T('La minorité perd, à 3 et plus'), min: 3, rule: T('Chacun choisit en secret. Le camp le moins nombreux perd.'),
    ask: () => T('Tu préfères…'), choices: du => { const [a, b] = draws(PREFERES, 1, dice(du.seed))[0]; return [[0, a], [1, b]]; },
    judge(votes, ps, du) {
      const [a, b] = draws(PREFERES, 1, dice(du.seed))[0], g = x => ps.filter(p => votes.get(p) === x), l = g(0), r = g(1);
      const lose = !l.length || !r.length || l.length === r.length ? [] : l.length < r.length ? l : r;
      return { win: [], lose, rows: ps.map(p => [p, votes.get(p) ? b : a]), note: lose.length ? null : l.length === r.length ? T('Égalité parfaite.') : T('Tout le monde est d’accord.') };
    } },
  { id: 'unique', icon: '🦄', name: T('Le plus petit seul'), sub: T('Bluff, à 3 et plus'), min: 3, rule: T('Choisis un nombre de 1 à 9. Le plus petit nombre choisi par une seule personne gagne. Ceux qui ont choisi le même perdent.'),
    ask: () => T('Ton nombre ?'), choices: () => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [n, n]),
    judge(votes, ps) {
      const n = tally([...votes.values()]), alone = ps.filter(p => n.get(votes.get(p)) === 1), best = Math.min(...alone.map(p => votes.get(p)));
      return { win: alone.filter(p => votes.get(p) === best), lose: ps.filter(p => n.get(votes.get(p)) > 1), rows: ps.map(p => [p, String(votes.get(p)), votes.get(p)]).sort((a, b) => a[2] - b[2]) };
    } },
  { id: 'trahir', icon: '🤝', name: T('Partager ou trahir'), sub: T('À deux, qui fait confiance ?'), duo: true, rule: T('Vous partagez tous les deux : personne ne perd. Un seul trahit : l’autre perd. Vous trahissez tous les deux : vous perdez tous les deux.'),
    ask: () => T('Tu fais quoi ?'), choices: () => [[0, T('🤝 Partager')], [1, T('🗡️ Trahir')]],
    judge(votes, ps) {
      const bad = ps.filter(p => votes.get(p) === 1);
      return { win: bad.length === 1 ? bad : [], lose: bad.length === 2 ? ps : bad.length === 1 ? ps.filter(p => p !== bad[0]) : [], rows: ps.map(p => [p, votes.get(p) ? T('🗡️ Trahison') : T('🤝 Partage')]), note: bad.length ? null : T('La confiance règne.') };
    } },
].map(g => ({ kind: 'pick', min: 2, ...g }));
const tally = list => list.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());

// ---------- duels coup par coup ----------

const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const arr = v => (Array.isArray(v) ? v : []);
// Rejoue les coups dans l'ordre : le joueur défié commence.
function replay([a, b], hand, put) {
  const v = [arr(hand(a)), arr(hand(b))], ids = [a, b];
  for (let i = 0; ; i++) {
    const who = i % 2, x = v[who][i >> 1];
    if (x === undefined) return { turn: ids[who] };
    const end = put(x, who, i);
    if (end === 'win') return { win: ids[who] };
    if (end === 'lose') return { win: ids[1 - who] };
    if (end) return { draw: true };
  }
}
const SIDES = ['🔴', '🟡'];
const NAVY = { side: 5, ships: [3, 2, 2], salvo: 3 };
function fleet() {
  const { side, ships } = NAVY;
  for (;;) {
    const used = new Set(), out = [];
    for (const len of ships) {
      for (let t = 0; t < 60; t++) {
        const flat = rnd(2), x = rnd(flat ? side - len + 1 : side), y = rnd(flat ? side : side - len + 1);
        const cells = Array.from({ length: len }, (_, i) => (flat ? y * side + x + i : (y + i) * side + x));
        if (cells.some(c => used.has(c))) continue;
        cells.forEach(c => used.add(c));
        out.push(cells);
        break;
      }
    }
    if (out.length === ships.length) return out;
  }
}

const TURN = [
  { id: 'rps', icon: '✊', name: T('Pierre feuille ciseaux'), sub: T('En deux manches gagnantes'), rule: T('Choisissez en même temps. Le premier à deux manches gagne.'),
    state(ids, hand) {
      const [a, b] = ids.map(i => arr(hand(i))), won = [0, 0], rounds = [];
      for (let i = 0; i < Math.min(a.length, b.length); i++) {
        const d = (a[i] - b[i] + 3) % 3;
        if (d) won[d === 1 ? 0 : 1]++;
        rounds.push([a[i], b[i], d]);
        if (won.includes(2)) return { rounds, won, win: ids[won.indexOf(2)] };
      }
      return { rounds, won, turns: ids.filter((_, i) => [a, b][i].length <= [a, b][1 - i].length) };
    },
    view(el, { ids, st, me, mine, c, push }) {
      fill(el, h('p', { class: 'result' }, ids.map((id, i) => `${c.name(id)} ${st.won[i]}`).join('  ·  ')),
        st.rounds.length > 0 && h('div', { class: 'stage' }, st.rounds.map(([a, b, d]) => h('p', {}, T`${d === 1 ? '👑 ' : ''}${RPS[a]?.[0]}  contre  ${RPS[b]?.[0]}${d === 2 ? ' 👑' : ''}`))),
        mine && h('div', { class: 'pees' }, RPS.map(([e, n], i) => h('button', { class: 'btn ghost', onclick: () => push(i) }, h('span', { 'aria-hidden': 'true' }, e), n))));
    } },
  { id: 'p4', icon: '🔴', name: T('Puissance 4'), sub: T('Aligne quatre jetons'), rule: T('Chacun son tour, touche une colonne. Quatre jetons alignés et c’est gagné.'),
    state(ids, hand) {
      const g = Array(42).fill(null);
      let last = -1;
      const st = replay(ids, hand, (col, who, i) => {
        let y = 5;
        while (y >= 0 && g[y * 7 + col] != null) y--;
        if (!(col >= 0 && col < 7) || y < 0) return 'lose';
        g[last = y * 7 + col] = who;
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          let n = 1;
          for (const s of [1, -1]) for (let k = 1; k < 4; k++) { const X = col + dx * k * s, Y = y + dy * k * s; if (X < 0 || X > 6 || Y < 0 || Y > 5 || g[Y * 7 + X] !== who) break; n++; }
          if (n >= 4) return 'win';
        }
        return i === 41 && 'draw';
      });
      return { ...st, g, last };
    },
    view(el, { ids, st, mine, c, push }) {
      fill(el, h('p', { class: 'muted center' }, ids.map((id, i) => `${SIDES[i]} ${c.name(id)}`).join('   ')),
        h('div', { class: 'p4' }, st.g.map((v, i) => h('button', { type: 'button', class: (v == null ? '' : 'c' + v) + (i === st.last ? ' last' : ''), disabled: !mine || st.g[i % 7] != null, 'aria-label': T`colonne ${i % 7 + 1}, ligne ${Math.floor(i / 7) + 1}, ${v == null ? 'vide' : c.name(ids[v])}`, tabindex: i > 6 ? -1 : null, onclick: () => push(i % 7) }))));
    } },
  { id: 'morpion', icon: '⭕', name: T('Morpion'), sub: T('Trois à la suite'), rule: T('Chacun son tour. Trois signes alignés et c’est gagné.'),
    state(ids, hand) {
      const g = Array(9).fill(null);
      const st = replay(ids, hand, (x, who, i) => { if (!(x in g) || g[x] != null) return 'lose'; g[x] = who; return LINES3.some(l => l.every(k => g[k] === who)) ? 'win' : i === 8 && 'draw'; });
      return { ...st, g };
    },
    view(el, { ids, st, mine, c, push }) {
      fill(el, h('p', { class: 'muted center' }, ids.map((id, i) => `${'❌⭕'.match(/./gu)[i]} ${c.name(id)}`).join('   ')),
        h('div', { class: 'xo' }, st.g.map((v, i) => h('button', { type: 'button', disabled: !mine || v != null, 'aria-label': T`case ${i + 1}, ${v == null ? 'vide' : c.name(ids[v])}`, onclick: () => push(i) }, v == null ? '' : v ? '⭕' : '❌'))));
    } },
  { id: 'nim', icon: '🪵', name: T('Les bâtonnets'), sub: T('Ne prends pas le dernier'), rule: T('21 bâtonnets. Chacun son tour, prends-en 1, 2 ou 3. Celui qui prend le dernier perd.'),
    state(ids, hand) {
      let left = 21;
      const st = replay(ids, hand, x => { if (![1, 2, 3].includes(x)) return 'lose'; left = Math.max(0, left - x); return left === 0 && 'lose'; });
      return { ...st, left };
    },
    view(el, { st, mine, push }) {
      fill(el, h('div', { class: 'sticks', role: 'img', 'aria-label': T`${st.left} bâtonnets` }, Array.from({ length: 21 }, (_, i) => h('i', { class: i < st.left ? null : 'gone' }))), h('p', { class: 'result' }, T`Il en reste ${st.left}`),
        mine && h('div', { class: 'pees' }, [1, 2, 3].map(n => h('button', { class: 'btn ghost', disabled: n > st.left, onclick: () => push(n) }, T`J’en prends ${n}`))));
    } },
  { id: 'naval', icon: '🚢', name: T('Bataille navale'), sub: T('Trois tirs par tour'), rule: T('Grille de 5 sur 5, trois bateaux chacun (3, 2 et 2 cases). Trois tirs par tour. Coule toute la flotte adverse.'),
    state(ids, hand) {
      const h2 = ids.map(i => hand(i) || {}), ships = h2.map(x => arr(x.b)), shots = h2.map(x => arr(x.f));
      const wait = ids.filter((_, i) => !ships[i].length);
      if (wait.length) return { ships, shots, turns: wait, place: true };
      const all = i => ships[i].flat(), hits = i => new Set(shots[i].flat().filter(x => all(1 - i).includes(x))).size;
      for (const i of [0, 1]) if (hits(i) === all(1 - i).length) return { ships, shots, win: ids[i] };
      return { ships, shots, turn: ids[shots[0].length <= shots[1].length ? 0 : 1] };
    },
    view(el, { ids, st, me, mine, c, set, hand }) {
      const at = ids.indexOf(me), over = !st.turn && !st.turns;
      if (st.place && mine) {
        let b = fleet();
        const draw = () => fill(el, h('p', { class: 'muted center' }, T('Ta flotte. Change-la autant que tu veux.')), sea(i => (b.flat().includes(i) ? '🚢' : '')),
          h('button', { class: 'btn', onclick: () => set({ b, f: [] }) }, T('Prêt')), h('button', { class: 'btn ghost', onclick: () => { b = fleet(); draw(); } }, T('Mélanger')));
        return draw();
      }
      if (st.place) return fill(el, at >= 0 && sea(i => (st.ships[at].flat().includes(i) ? '🚢' : '')));
      const seen = (from, open) => i => { const hit = st.ships[1 - from].flat().includes(i), shot = st.shots[from].flat().includes(i); return shot ? (hit ? '💥' : '🌊') : open && hit ? '🚢' : ''; };
      const sunk = from => st.ships[1 - from].filter(s => s.every(x => st.shots[from].flat().includes(x))).length;
      const from = at < 0 ? 0 : at, aim = new Set(), old = new Set(st.shots[from].flat()), max = Math.min(NAVY.salvo, NAVY.side ** 2 - old.size);
      const mySea = h('div', { class: 'f' });
      const draw = () => {
        fill(mySea, h('span', { class: 'lab' }, T`Chez ${c.name(ids[1 - from])}, ${sunk(from)} coulé${sunk(from) > 1 ? 's' : ''} sur 3`),
          sea(i => (aim.has(i) ? '🎯' : seen(from, over)(i)), mine && (i => { if (old.has(i)) return; aim.has(i) ? aim.delete(i) : aim.size < max && aim.add(i); draw(); })),
          mine && h('button', { class: 'btn', disabled: aim.size !== max, onclick: () => set({ ...hand, f: [...st.shots[from], [...aim]] }) }, aim.size === max ? T('Feu !') : T`Choisis encore ${max - aim.size} case${max - aim.size > 1 ? 's' : ''}`));
      };
      draw();
      fill(el, mySea, h('div', { class: 'f small-sea' }, h('span', { class: 'lab' }, T`Chez ${at < 0 ? c.name(ids[0]) : T('toi')}, ${sunk(1 - from)} coulé${sunk(1 - from) > 1 ? 's' : ''} sur 3`), sea(seen(1 - from, at >= 0 || over))));
    } },
].map(g => ({ kind: 'turn', min: 2, duo: true, ...g }));
const sea = (what, tap) => h('div', { class: 'sea' }, Array.from({ length: NAVY.side ** 2 }, (_, i) => h(tap ? 'button' : 'span', { type: tap ? 'button' : null, 'aria-label': 'ABCDE'[i % 5] + (Math.floor(i / 5) + 1), onclick: tap ? () => tap(i) : null }, what(i))));

export const ONLINE = [...TURN, ...SOLO, ...PICK];
const BY = Object.fromEntries(ONLINE.map(g => [g.id, g]));

// ---------- lecture des défis ----------

export const hasPhone = m => m.id === m.by || m.links?.length > 0;
export function readDuels(msgs, members) {
  const canon = id => members.find(m => m.id === id || m.links?.includes(id))?.id || id;
  const duels = new Map(), rest = [];
  for (const m of msgs) {
    let o;
    try { o = JSON.parse(m.text); } catch { continue; }
    if (!o || typeof o !== 'object') continue;
    if (BY[o.g]) duels.set(m.id, { id: m.id, by: m.by, at: m.at, msg: m, game: BY[o.g], seed: o.s >>> 0, stake: [-1, 0, 1, 2, 3].includes(o.n) ? o.n : -1, open: !Array.isArray(o.to), to: arr(o.to).map(canon), hands: new Map() });
    else if (typeof o.d === 'string') rest.push([m, o]);
  }
  for (const [m, o] of rest) {
    const du = duels.get(o.d), old = du?.hands.get(m.by);
    if (du && (!old || m.at >= old.msg.at)) du.hands.set(m.by, { v: o.v, no: !!o.no, x: !!o.x, msg: m });
  }
  for (const du of duels.values()) { try { du.st = stateOf(du, members); } catch { du.st = { void: true, todo: [], players: [], win: [], lose: [], rows: [] }; } }
  return [...duels.values()].filter(d => members.some(m => m.id === d.by)).sort((a, b) => b.at - a.at);
}

function stateOf(du, members) {
  const g = du.game, phones = members.filter(hasPhone).map(m => m.id), here = id => members.some(m => m.id === id);
  const hand = id => du.hands.get(id)?.v, no = id => !!du.hands.get(id)?.no;
  const out = { todo: [], win: [], lose: [], rows: [], players: [] };
  const invited = du.open ? [du.by, ...phones.filter(id => id !== du.by)] : [...new Set([du.by, ...du.to])];
  if (g.duo || (!du.open && invited.length === 2)) {
    const ids = [du.to[0], du.by];
    if (invited.length !== 2 || !ids.every(here)) return { ...out, void: true, players: invited };
    const quit = ids.find(no), begun = g.kind === 'turn' && ids.some(i => { const v = hand(i); return Array.isArray(v) ? v.length : v?.f?.length; });
    out.players = ids;
    if (quit) return begun ? { ...out, done: true, gaveUp: quit, win: ids.filter(i => i !== quit), lose: [quit], view: g.state(ids, hand) } : { ...out, void: true, refused: quit };
    if (g.kind === 'turn') {
      const st = g.state(ids, hand), end = st.win || st.draw;
      return { ...out, view: st, done: !!end, todo: end ? [] : st.turns || [st.turn], win: st.win ? [st.win] : [], lose: st.win ? ids.filter(i => i !== st.win) : [] };
    }
  }
  const ps = invited.filter(id => here(id) && !no(id)), has = id => hand(id) !== undefined && hand(id) !== null, played = ps.filter(has);
  const stop = du.hands.get(du.by)?.x && played.length >= g.min, done = stop || (played.length >= g.min && played.length === ps.length);
  Object.assign(out, { players: ps, played, done, todo: done ? [] : ps.filter(id => !has(id)), canStop: !done && played.length >= g.min && played.length < ps.length });
  if (!done && ps.length < g.min) return { ...out, void: true, todo: [] };
  if (g.kind === 'pick') return done ? { ...out, ...g.judge(new Map(played.map(id => [id, hand(id)])), played, du, { name: id => members.find(m => m.id === id)?.name || T('Parti') }) } : out;
  const rows = played.filter(id => Number.isFinite(hand(id))).map(id => [id, g.show(hand(id)), hand(id)]).sort((a, b) => (g.low ? a[2] - b[2] : b[2] - a[2]));
  const best = rows[0]?.[2], worst = rows.at(-1)?.[2];
  return { ...out, rows, ...(done && best !== worst ? { win: rows.filter(r => r[2] === best).map(r => r[0]), lose: rows.filter(r => r[2] === worst).map(r => r[0]) } : {}) };
}

const names = (ids, c) => { const n = ids.map(id => (id === c.me() ? T('toi') : c.name(id))), t = n.length > 1 ? n.slice(0, -1).join(', ') + T(' et ') + n.at(-1) : n[0] || ''; return t[0]?.toUpperCase() + t.slice(1); };
export const stakeText = n => (n > 0 ? sips(n) : n === 0 ? T('un gage') : T('pour l’honneur'));
// « En attente d’Alex », « de Zoé ».
const de = t => (lang === 'en' ? 'for ' : /^[aeiouyhàâäéèêëîïôöùûü]/i.test(t) ? 'd’' : 'de ') + t;
const low = t => t.replace(/^(Toi|You)\b/, T('toi'));
export function verdict(du, c) {
  const { win, lose, note, gaveUp } = du.st, me = c.me();
  const say = (ids, tu, il, many) => (ids.length > 1 ? `${names(ids, c)}${many}` : ids[0] === me ? T`Tu ${tu}` : `${c.name(ids[0])} ${il}`);
  const head = gaveUp ? say([gaveUp], T('abandonnes'), T('abandonne')) + '.' : win.length ? say(win, T('gagnes'), T('gagne'), T(' gagnent')) + '.' : note || (lose.length ? '' : T('Égalité.'));
  if (!lose.length) return head;
  if (du.stake < 0) return head || say(lose, T('perds'), T('perd'), T(' perdent')) + '.';
  const pay = du.stake ? say(lose, T`bois ${sips(du.stake)}`, T`boit ${sips(du.stake)}`, T` : ${sips(du.stake)} chacun`) : T`Gage pour ${low(names(lose, c))} : ${GAGES[du.seed % GAGES.length]}`;
  return [head, pay + '.'].filter(Boolean).join(' ');
}

// ---------- écrans ----------

// c : me(), name(id), member(id), members(), duels(), send(objet, message à remplacer), remove(messages), mineMsg(message)
export function duelUI(c) {
  let live = null, sent = null;
  const find = id => c.duels().find(d => d.id === id);
  const put = (du, more) => {
    const old = du.hands.get(c.me());
    return c.send({ d: du.id, ...(old?.v !== undefined ? { v: old.v } : {}), ...(old?.x ? { x: 1 } : {}), ...more }, old && c.mineMsg(old.msg) ? old.msg : null);
  };

  function open(id) {
    live?.dialog.close();
    const first = find(id);
    if (!first) return toast(T('Ce défi n’existe plus.'));
    const g = first.game, top = h('p', { class: 'muted' }), el = h('div', { class: 'f' }), foot = h('div', { class: 'f' });
    const dialog = sheet(`${g.icon} ${g.name}`, top, el, foot);
    dialog.classList.add('duel-sheet');
    let key = null, playing = false;
    const draw = () => {
      const du = find(id);
      if (!du) { playing = false; fill(top); fill(foot); return fill(el, h('p', { class: 'empty' }, T('Ce défi a été annulé.'))); }
      const st = du.st, me = c.me(), mine = st.todo.includes(me);
      if (playing && mine) return;
      const k = JSON.stringify([[...du.hands].map(([p, x]) => [p, x.v, x.no, x.x]), st.done, st.void, st.players, mine]);
      if (k === key) return;
      key = k;
      const others = st.players.filter(p => p !== me), duo = st.players.length === 2;
      fill(top, du.open ? T('Tout le monde') : names(du.st.void ? [du.by, ...du.to] : st.players, c).replace(/ et /, duo ? T(' contre ') : T(' et ')), ` · ${stakeText(du.stake)}`);
      if (st.void) { fill(el, h('p', { class: 'empty' }, st.refused ? T`${c.name(st.refused)} a refusé le défi.` : T('Plus assez de joueurs pour ce défi.'))); return fill(foot, again(du)); }

      if (g.kind === 'turn') g.view(el, { ids: st.players, st: st.view, me, mine, c, hand: du.hands.get(me)?.v, set: v => put(du, { v }), push: x => put(du, { v: [...arr(du.hands.get(me)?.v), x] }) });
      else if (st.done) fill(el, table(du));
      else if (!mine) fill(el, g.kind === 'solo' && st.played.includes(me) && h('p', { class: 'stage huge' }, g.show(du.hands.get(me).v)), g.kind === 'solo' && st.played.includes(me) && st.rows.length > 1 && table(du));
      else if (g.kind === 'pick') fill(el, h('p', { class: 'muted' }, g.rule), h('div', { class: 'stage' }, h('b', {}, g.ask(du, c))),
        h('div', { class: 'row wrap' }, g.choices(du, st.players, c).map(([v, t]) => h('button', { class: 'btn ghost', onclick: () => put(du, { v }) }, t))));
      else fill(el, h('p', { class: 'stage' }, g.rule), h('button', { class: 'btn', onclick: () => {
        playing = true;
        fill(foot);
        let sent = false;
        g.play(el, dice(du.seed), v => { if (sent) return; sent = true; playing = false; put(du, { v }); });
      } }, T('Commencer')));

      const yes = st.done && (st.win.includes(me) || st.lose.includes(me));
      if (yes) buzz(st.win.includes(me) ? [60, 40, 120] : 200);
      fill(foot,
        st.done && h('p', { class: 'result', role: 'status' }, verdict(du, c)),
        !st.done && g.kind === 'turn' && h('p', { class: 'result', role: 'status' }, mine ? (st.view.place ? T('Place tes bateaux') : T('À toi de jouer')) : T`En attente ${de(names(st.todo, c))}…`),
        !st.done && g.kind !== 'turn' && !mine && h('p', { class: 'result', role: 'status' }, st.todo.length ? T`En attente ${de(st.todo.length > 3 ? st.todo.length + T(' joueurs') : names(st.todo, c))}…` : ''),
        g.kind === 'turn' && !st.done && h('p', { class: 'muted' }, g.rule),
        !st.done && du.by === me && st.canStop && h('button', { class: 'btn', onclick: () => put(du, { x: 1 }) }, T('Arrêter et voir le résultat')),
        st.done && again(du),
        !st.done && st.players.includes(me) && (du.by === me && !(g.kind === 'turn' && [...du.hands.values()].some(x => (x.v?.f || arr(x.v)).length)) ?
          h('button', { class: 'btn ghost', onclick: () => { dialog.close(); c.remove([du.msg, ...[...du.hands.values()].map(x => x.msg)]); toast(T('Défi annulé.')); } }, T('Annuler le défi')) :
          (mine || g.kind === 'turn') && h('button', { class: 'btn ghost', onclick: () => { put(du, { no: 1 }); if (g.kind !== 'turn') dialog.close(); } }, du.hands.has(me) || (g.kind === 'turn' && du.by === me) ? T('Abandonner') : T('Refuser'))));
    };
    const table = du => h('ol', { class: 'list' }, du.st.rows.map(([p, t], i) => h('li', {}, h('div', { class: 'item' + (p === c.me() ? ' me' : '') },
      h('span', { class: 'medal' }, du.st.done && du.st.win.includes(p) ? '👑' : du.game.kind === 'solo' ? i + 1 : ''), avatar(c.member(p)), h('b', { class: 'grow' }, c.name(p)), h('span', { class: 'val' }, h('b', {}, t))))));
    const again = du => du.st.players.includes(c.me()) && !du.st.void || du.by === c.me() ? h('button', { class: 'btn', onclick: () => { const others = [du.by, ...du.to].filter(p => p !== c.me()); launch(du.game, du.open ? null : others, du.stake); } }, T('Revanche')) : null;
    live = { id, draw, dialog };
    dialog.addEventListener('close', () => { if (live?.dialog === dialog) live = null; });
    draw();
  }

  async function launch(g, to, stake) {
    const id = await c.send({ g: g.id, s: rnd(2 ** 31), n: stake, ...(to ? { to } : {}) });
    if (!id) return;
    // La base rend la main avant que le défi apparaisse ici : on l'ouvre dès qu'il arrive.
    if (find(id)) return open(id);
    clearTimeout(sent?.t);
    sent = { id, t: setTimeout(() => { sent = null; toast(T('Le défi met du temps à partir. Tu le trouveras dans l’onglet Jeux.')); }, 10000) };
  }
  function arrived() {
    if (!sent || !find(sent.id)) return;
    const { id, t } = sent;
    clearTimeout(t);
    sent = null;
    open(id);
  }

  const phones = () => c.members().filter(m => m.id !== c.me() && hasPhone(m));
  function choose() {
    if (!c.member(c.me()).id) return toast(T('Rejoins d’abord la soirée.'));
    if (!phones().length) return sheet(T('Défier quelqu’un'), h('p', {}, T('Il faut au moins deux téléphones dans la soirée. Invite tes amis avec le bouton jaune en haut à droite.')));
    const box = h('div', { class: 'f' });
    const go = g => { if (phones().length + 1 < g.min) return toast(T`Il faut ${g.min} téléphones dans la soirée.`); d.close(); setup(g); };
    const draw = () => {
      const best = ONLINE.filter(g => favs.has('duel:' + g.id));
      fill(box, [[T('★ Tes favoris'), best], [T('À deux, coup par coup'), TURN], [T('Au meilleur score'), SOLO], [T('Choix secrets'), PICK]].filter(([, l]) => l.length).map(([t, l]) => h('section', { class: 'f' }, h('h3', { class: 'cat' }, t),
        h('div', { class: 'grid' }, l.map(g => gameTile(g, 'duel:' + g.id, () => go(g), draw))))));
    };
    const d = sheet(T('Quel défi ?'), box);
    draw();
    d.classList.add('tall');
  }
  function setup(g, who) {
    const list = phones(), pick = new Set(who ? [who] : g.duo && list.length === 1 ? [list[0].id] : []);
    let all = !g.duo && !who, stake = sober ? 0 : 1;
    const chips = h('div', { class: 'crew' }), bets = h('div', { class: 'seg stakes' }), go = h('button', { class: 'btn', onclick: () => {
      if (!all && pick.size + 1 < g.min) return toast(g.min > 2 ? T`Choisis au moins ${g.min - 1} personnes.` : T('Choisis quelqu’un à défier.'));
      d.close();
      launch(g, all ? null : [...pick], stake);
    } }, T('Lancer le défi'));
    const draw = () => {
      fill(chips, !g.duo && h('button', { type: 'button', class: 'chip', 'aria-pressed': String(all), onclick: () => { all = true; pick.clear(); draw(); } }, T('Tout le monde')),
        list.map(m => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(pick.has(m.id)), onclick: () => { all = false; if (g.duo) { pick.clear(); pick.add(m.id); } else pick.has(m.id) ? pick.delete(m.id) : pick.add(m.id); if (!g.duo && !pick.size) all = true; draw(); } }, avatar(m), h('span', {}, m.name))));
      fill(bets, [[-1, T('Honneur')], [0, T('Gage')], [1, '1'], [2, '2'], [3, '3']].map(([n, t]) => h('button', { type: 'button', 'aria-pressed': String(stake === n), 'aria-label': n > 0 ? sips(n) : null, onclick: () => { stake = n; draw(); } }, t)));
    };
    const d = sheet(`${g.icon} ${g.name}`, h('p', {}, g.rule), h('span', { class: 'lab' }, T('Qui défies-tu ?')), chips, h('span', { class: 'lab' }, T('Le perdant prend : l’honneur, un gage, ou des gorgées')), bets, go);
    draw();
  }

  // Bloc en tête de l'onglet Jeux.
  function pane(el) {
    const me = c.me(), list = c.duels().filter(d => !d.st.void), now = Date.now();
    const going = list.filter(d => !d.st.done && now - d.at < 6 * 3600e3), todo = going.filter(d => d.st.todo.includes(me)), wait = going.filter(d => !d.st.todo.includes(me)), over = list.filter(d => d.st.done).slice(0, 5);
    const line = (du, note, hot) => h('li', {}, h('button', { class: 'item' + (hot ? ' me' : ''), onclick: () => open(du.id) }, h('span', { class: 'emo', 'aria-hidden': 'true' }, du.game.icon),
      h('span', { class: 'grow' }, h('b', {}, du.game.name), h('small', {}, note)), hot ? h('span', { class: 'btn mini' }, T('Jouer')) : icon('chev')));
    const rivals = du => (du.open ? T('tout le monde') : names(du.st.players.filter(p => p !== me), c));
    fill(el, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, T('Défis en ligne')), h('span', { class: 'muted' }, T('Chacun sur son téléphone'))),
      h('button', { class: 'btn', id: 'duel-new', onclick: choose }, T('Défier quelqu’un')),
      todo.length > 0 && h('ul', { class: 'list' }, todo.map(d => line(d, d.by === me || d.hands.has(me) ? T`Contre ${rivals(d)}, à toi de jouer` : `${c.name(d.by)} ${d.open ? T('défie tout le monde') : T('te défie')}`, true))),
      wait.length > 0 && h('ul', { class: 'list' }, wait.map(d => line(d, d.st.players.includes(me) ? T`En attente ${de(d.st.todo.length > 2 ? d.st.todo.length + T(' joueurs') : names(d.st.todo, c))}` : T`${names(d.st.players, c)}, en cours`))),
      over.length > 0 && h('section', { class: 'f' }, h('h3', { class: 'cat' }, T('Derniers résultats')), h('ul', { class: 'list' }, over.map(d => line(d, verdict(d, c))))));
  }

  return { open, choose, setup, pane, redraw: () => { live?.draw(); arrived(); }, current: () => live?.id };
}
