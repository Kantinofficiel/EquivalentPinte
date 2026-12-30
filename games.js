// Jeux de soirée : tout se passe sur ce téléphone, on se le passe.
import { h, fill, svg, sheet, toast } from './ui.js';
import { rnd, pick, shuffle, buzz, deck, gage, sober, setSober, sips, fine, lose, RANKS, CARDS, cardEl, die, prompts, favs, gameTile } from './games-kit.js';
import { VF, JAMAIS, POURRAIT, VERITES, ACTIONS, PREFERES, THEMES, MIMES, CHANTE, TROIS, PAIRES } from './games-words.js';
import { MORE } from './games-more.js';
import { CROWD } from './games-crowd.js';
import { PARTY } from './games-party.js';

const ROI = {
  A: ['Cascade', 'Tout le monde boit en même temps, chacun s’arrête après son voisin.'], 2: ['Toi', 'Tu désignes quelqu’un.'], 3: ['Moi', 'C’est pour toi.'],
  4: ['Au sol', 'Le dernier à toucher le sol perd.'], 5: ['Pouce', 'Pose ton pouce sur la table quand tu veux : le dernier à t’imiter perd.'],
  6: ['Catégorie', 'Choisis un thème. Le premier qui sèche perd.'], 7: ['Ciel', 'Le dernier à lever les bras perd.'], 8: ['Binôme', 'Choisis quelqu’un : il partage tes pénalités jusqu’au prochain 8.'],
  9: ['Rime', 'Dis un mot. Le premier qui ne trouve pas de rime perd.'], 10: ['Je n’ai jamais', 'Dis « je n’ai jamais… ». Ceux qui l’ont fait perdent.'],
  V: ['Règle', 'Invente une règle qui vaut jusqu’à la fin de la partie.'], D: ['Questions', 'Pose des questions en chaîne : celui qui répond au lieu de questionner perd.'],
  R: ['Roi', 'Distribue 3 pénalités comme tu veux.'],
};
// L'imposteur reçoit le second mot, proche du premier.
const ROUE = [['Bois', () => lose(1)], ['Distribue', () => sober ? 'choisis qui fait un gage' : 'donne 2 gorgées'], ['Tous', () => sober ? 'un gage collectif' : '1 gorgée chacun'], ['Sauvé', () => 'rien pour toi'],
  ['Gage', () => gage()], ['Règle', () => 'invente une règle jusqu’au prochain tour'], ['Eau', () => 'un grand verre d’eau'], ['Voisins', () => sober ? 'tes voisins font un gage' : 'tes deux voisins boivent']];

// ---------- les jeux ----------

const GAMES = [
  { cat: 'Hasard', icon: '🎯', name: 'Qui boit ?', sub: 'Un joueur au hasard', min: 2, run(players) {
    const out = h('div', { class: 'stage huge' }, '🎯');
    const line = h('p', { class: 'result', 'aria-live': 'polite' });
    let busy;
    const go = () => {
      clearTimeout(busy);
      fill(line);
      const win = pick(players);
      let i = 0;
      const step = () => {
        if (!out.isConnected) return;
        if (i++ < 16) { fill(out, pick(players)); busy = setTimeout(step, 40 + i * 14); }
        else { fill(out, win); fill(line, fine(win)); buzz([60, 40, 120]); }
      };
      step();
    };
    sheet('Qui boit ?', out, line, h('button', { class: 'btn', onclick: go }, 'Tirer au sort'));
    go();
  } },
  { cat: 'Hasard', icon: '👆', name: 'Le doigt', sub: 'Tous un doigt sur l’écran', run() {
    const pad = h('div', { class: 'pad' }), tip = h('p', {}, 'Posez chacun un doigt ici (5 au maximum sur iPhone) et ne bougez plus.');
    pad.append(tip);
    const dots = new Map();
    let timer, done = false;
    const COL = ['#fbbf24', '#60a5fa', '#34d399', '#f472b6', '#c084fc', '#fb923c', '#f87171', '#a5b4fc', '#2dd4bf', '#e2e8f0'];
    const arm = () => {
      clearTimeout(timer);
      if (done || dots.size < 2) return;
      timer = setTimeout(() => {
        done = true;
        const win = pick([...dots.keys()]);
        for (const [id, el] of dots) el.classList.add(id === win ? 'win' : 'out');
        fill(tip, sober ? `Désigné : ${gage()} !` : `Désigné : ${sips(1 + rnd(3))} !`);
        buzz([80, 40, 160]);
        setTimeout(() => { done = false; for (const [id, el] of dots) if (!el.dataset.down) { el.remove(); dots.delete(id); } else el.classList.remove('win', 'out'); }, 3500);
      }, 2200);
    };
    const place = (el, e) => { const r = pad.getBoundingClientRect(); el.style.left = e.clientX - r.left + 'px'; el.style.top = e.clientY - r.top + 'px'; };
    pad.addEventListener('pointerdown', e => {
      if (done) return;
      const el = h('i', { class: 'dot', style: { '--c': COL[dots.size % COL.length] } });
      el.dataset.down = '1';
      place(el, e); pad.append(el); dots.set(e.pointerId, el);
      try { pad.setPointerCapture(e.pointerId); } catch {}
      arm();
    });
    pad.addEventListener('pointermove', e => { const el = dots.get(e.pointerId); if (el && !done) place(el, e); });
    const up = e => { const el = dots.get(e.pointerId); if (!el) return; delete el.dataset.down; if (!done) { el.remove(); dots.delete(e.pointerId); arm(); } };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    sheet('Le doigt', pad).addEventListener('close', () => clearTimeout(timer));
  } },
  { cat: 'Hasard', icon: '🎲', name: 'Dés', sub: 'De 1 à 5 dés', run() {
    let n = 2;
    const out = h('div', { class: 'stage dice' }), line = h('p', { class: 'result', 'aria-live': 'polite' });
    const go = () => {
      let i = 0;
      const step = () => {
        const v = Array.from({ length: n }, () => 1 + rnd(6));
        fill(out, v.map(die));
        if (i++ < 8 && out.isConnected) return setTimeout(step, 60);
        const sum = v.reduce((a, b) => a + b, 0);
        const same = n > 1 && v.every(x => x === v[0]);
        fill(line, `Total : ${sum}`, same && (n === 2 ? ' · Double, tu distribues !' : ' · Tous pareils, tu distribues !'));
        buzz(60);
      };
      step();
    };
    const count = h('div', { class: 'seg' });
    const draw = () => fill(count, [1, 2, 3, 4, 5].map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; draw(); go(); } }, x)));
    draw();
    sheet('Dés', count, out, line, h('button', { class: 'btn', onclick: go }, 'Lancer'));
    go();
  } },
  { cat: 'Défis', icon: '💣', name: 'La bombe', sub: 'Un thème, on se passe le téléphone', run() {
    const theme = deck(THEMES);
    const out = h('div', { class: 'stage' }, 'Dis un mot du thème, puis passe le téléphone. Celui qui le tient quand ça explose perd.');
    let t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      fill(out, h('div', { class: 'bomb' }, '💣'), h('b', {}, theme()));
      t = setTimeout(() => {
        if (!out.isConnected) return;
        buzz([200, 80, 200, 80, 400]);
        fill(out, h('div', { class: 'bomb-off' }, '💥'), h('b', {}, 'Perdu, ' + lose(3)));
        fill(btn, 'Rejouer');
        btn.hidden = false;
      }, 15000 + rnd(35000));
    } }, 'Allumer la mèche');
    sheet('La bombe', out, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: 'Cartes', icon: '👑', name: 'Le Roi', sub: '52 cartes, une règle chacune', run() {
    let left = shuffle(CARDS);
    const out = h('div', { class: 'stage' }, cardEl(null));
    const info = h('p', { class: 'muted center' }, 'Chacun pioche à son tour.');
    const go = () => {
      if (!left.length) left = shuffle(CARDS);
      const c = left.pop(), [t, d] = ROI[c.r];
      fill(out, cardEl(c), h('b', {}, t), h('p', {}, d));
      fill(info, `${left.length} cartes restantes · pénalité : ${sober ? 'un gage' : '1 gorgée'}`);
    };
    sheet('Le Roi', out, info, h('button', { class: 'btn', onclick: go }, 'Piocher'));
  } },
  { cat: 'Cartes', icon: '🃏', name: 'Plus ou moins', sub: 'Devine la prochaine carte', run() {
    let left = shuffle(CARDS), cur = left.pop(), streak = 0;
    const out = h('div', { class: 'stage' }), line = h('p', { class: 'result', 'aria-live': 'polite' }, 'La prochaine sera…');
    const show = () => fill(out, cardEl(cur));
    const guess = up => {
      if (!left.length) left = shuffle(CARDS);
      const old = RANKS.indexOf(cur.r);
      cur = left.pop();
      const now = RANKS.indexOf(cur.r);
      show();
      if (now === old) { fill(line, 'Égalité, tout le monde trinque et on continue.'); return; }
      if ((now > old) === up) fill(line, `Gagné ! Série de ${++streak}.`);
      else { fill(line, `Perdu, ${lose(Math.min(streak + 1, 4))}`); streak = 0; buzz(120); }
    };
    show();
    sheet('Plus ou moins', out, line, h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => guess(true) }, 'Plus haute'), h('button', { class: 'btn', onclick: () => guess(false) }, 'Plus basse')));
  } },
  { cat: 'Défis', icon: '⏱️', name: '10 secondes', sub: 'Arrête pile, sans chrono visible', run() {
    let t0 = 0;
    const scores = [];
    const out = h('div', { class: 'stage huge' }, '10,00'), list = h('ol', { class: 'tiers' });
    const btn = h('button', { class: 'btn', onclick: () => {
      if (!t0) { t0 = performance.now(); fill(out, '…'); fill(btn, 'Stop !'); return; }
      const s = (performance.now() - t0) / 1000;
      t0 = 0;
      scores.push(s);
      fill(out, s.toFixed(2).replace('.', ','));
      fill(list, [...scores].sort((a, b) => Math.abs(a - 10) - Math.abs(b - 10)).map((x, i, a) =>
        h('li', {}, h('b', {}, x.toFixed(2).replace('.', ',') + ' s'), `essai ${scores.indexOf(x) + 1}`, a.length > 1 && i === a.length - 1 && ' · le plus loin perd')));
      fill(btn, 'Joueur suivant');
    } }, 'Démarrer');
    sheet('10 secondes', out, btn, list);
  } },
  { cat: 'Ambiance', icon: '🙊', name: 'Je n’ai jamais', sub: 'Ceux qui l’ont fait perdent', run() {
    const next = deck(JAMAIS);
    prompts('Je n’ai jamais', sober ? 'Ceux qui l’ont déjà fait lèvent la main et racontent.' : 'Ceux qui l’ont déjà fait boivent une gorgée.', () => h('b', {}, 'Je n’ai jamais ' + next()));
  } },
  { cat: 'Ambiance', icon: '👉', name: 'Qui pourrait…', sub: 'Tout le monde pointe du doigt', run() {
    const next = deck(POURRAIT);
    prompts('Qui pourrait…', 'À trois, chacun désigne quelqu’un. Le plus désigné prend ' + (sober ? 'un gage.' : 'une gorgée par vote.'), () => h('b', {}, 'Qui pourrait ' + next() + ' ?'));
  } },
  { cat: 'Ambiance', icon: '🔥', name: 'Action ou vérité', sub: 'Un joueur, un choix', min: 1, run(players) {
    const v = deck(VERITES), a = deck(ACTIONS);
    const out = h('div', { class: 'stage' });
    const btns = h('div', { class: 'row' });
    const turn = () => {
      const who = pick(players);
      fill(out, h('b', {}, who), h('p', {}, 'Action ou vérité ?'));
      const show = f => { fill(out, h('span', {}, who), h('b', {}, f()), h('p', { class: 'muted' }, 'Refus : ' + lose(2))); fill(btns, h('button', { class: 'btn', onclick: turn }, 'Joueur suivant')); };
      fill(btns, h('button', { class: 'btn', onclick: () => show(a) }, 'Action'), h('button', { class: 'btn', onclick: () => show(v) }, 'Vérité'));
    };
    sheet('Action ou vérité', out, btns);
    turn();
  } },
  { cat: 'Ambiance', icon: '⚖️', name: 'Tu préfères', sub: 'La minorité perd', run() {
    const next = deck(PREFERES);
    prompts('Tu préfères', 'Tout le monde vote en même temps. La minorité prend ' + (sober ? 'un gage.' : 'une gorgée.'), () => {
      const [a, b] = next();
      return [h('b', {}, a), h('span', {}, 'ou'), h('b', {}, b)];
    });
  } },
  { cat: 'Hasard', icon: '🪙', name: 'Pile ou face', sub: 'Pour trancher', run() {
    prompts('Pile ou face', 'Annonce avant de lancer.', () => { buzz(40); return h('b', { class: 'coin' }, rnd(2) ? 'Pile' : 'Face'); }, 'Relancer');
  } },
  { cat: 'Hasard', icon: '🤝', name: 'Équipes', sub: 'Tirage au sort', min: 2, run(players) {
    let n = 2;
    const out = h('div', { class: 'teams' }), count = h('div', { class: 'seg' });
    const go = () => {
      const t = Array.from({ length: n }, () => []);
      shuffle(players).forEach((p, i) => t[i % n].push(p));
      fill(out, t.map((x, i) => h('div', { class: 'card' }, h('h3', {}, 'Équipe ' + (i + 1)), x.map(p => h('p', {}, p)))));
    };
    const draw = () => fill(count, [2, 3, 4].filter(x => x <= players.length).map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; draw(); go(); } }, x + ' équipes')));
    draw();
    sheet('Équipes', count, out, h('button', { class: 'btn', onclick: go }, 'Mélanger'));
    go();
  } },
  { cat: 'Hasard', icon: '🎡', name: 'La roue', sub: 'Tourne et assume', run() {
    const COL = ['#d97706', '#1d4ed8', '#be185d', '#047857', '#7c3aed', '#b45309', '#0e7490', '#b91c1c'];
    const n = ROUE.length, a = 360 / n, pt = (deg, r) => [50 + r * Math.sin(deg * Math.PI / 180), 50 - r * Math.cos(deg * Math.PI / 180)];
    const wheel = svg('g', { class: 'wheel' }, ROUE.map(([t], i) => {
      const [x1, y1] = pt(i * a - a / 2, 49), [x2, y2] = pt(i * a + a / 2, 49), [tx, ty] = pt(i * a, 31);
      return [svg('path', { d: `M50 50L${x1} ${y1}A49 49 0 0 1 ${x2} ${y2}Z`, fill: COL[i] }), svg('text', { x: tx, y: ty, transform: `rotate(${i * a} ${tx} ${ty})`, 'text-anchor': 'middle' }, t)];
    }));
    const line = h('p', { class: 'result', 'aria-live': 'polite' });
    let turn = 0, busy = false;
    const btn = h('button', { class: 'btn', onclick: () => {
      if (busy) return;
      busy = true;
      fill(line);
      const i = rnd(n);
      turn = Math.ceil(turn / 360) * 360 + 1440 - i * a;
      wheel.style.transform = `rotate(${turn}deg)`;
      setTimeout(() => { busy = false; if (!btn.isConnected) return; fill(line, `${ROUE[i][0]} : ${ROUE[i][1]()}`); buzz(80); }, 3100);
    } }, 'Tourner');
    sheet('La roue', h('div', { class: 'wheelbox' }, svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Roue des pénalités' }, wheel)), line, btn);
  } },
  { cat: 'Hasard', icon: '🔢', name: 'Nombre maudit', sub: 'Ne tombe pas dessus', run() {
    let bad, lo, hi;
    const out = h('div', { class: 'stage' }), input = h('input', { id: 'num', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Ton nombre' });
    const show = () => { fill(out, h('span', {}, 'Le nombre maudit est entre'), h('b', { class: 'range' }, `${lo} et ${hi}`), h('p', { class: 'muted' }, 'Dis un nombre, puis passe le téléphone.')); };
    const start = () => { bad = 1 + rnd(100); lo = 1; hi = 100; show(); };
    start();
    sheet('Nombre maudit', out, h('form', { onsubmit: e => {
      e.preventDefault();
      const v = Number(input.value);
      input.value = '';
      if (!Number.isInteger(v) || v < lo || v > hi) return toast(`Choisis entre ${lo} et ${hi}.`);
      if (v === bad) { buzz([200, 80, 300]); fill(out, h('div', { class: 'bomb-off' }, '💀'), h('b', {}, `${bad} ! Perdu, ${lose(3)}`), h('button', { type: 'button', class: 'btn ghost', onclick: start }, 'Rejouer')); return; }
      v < bad ? lo = v + 1 : hi = v - 1;
      show();
    } }, h('div', { class: 'row' }, input, h('button', { class: 'btn auto' }, 'Proposer'))));
  } },
  { cat: 'Cartes', icon: '🚌', name: 'Le bus', sub: '4 bonnes réponses pour descendre', run() {
    let left, got;
    const out = h('div', { class: 'stage cards' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), btns = h('div', { class: 'row wrap' });
    const red = c => '♥♦'.includes(c.s), val = c => RANKS.indexOf(c.r);
    const Q = [
      ['Rouge ou noir ?', { Rouge: c => red(c), Noir: c => !red(c) }],
      ['Plus haute ou plus basse que la première ?', { Plus: c => val(c) > val(got[0]), Moins: c => val(c) < val(got[0]) }],
      ['Entre les deux, ou dehors ?', { Entre: c => val(c) > Math.min(val(got[0]), val(got[1])) && val(c) < Math.max(val(got[0]), val(got[1])), Dehors: c => val(c) < Math.min(val(got[0]), val(got[1])) || val(c) > Math.max(val(got[0]), val(got[1])) }],
      ['Quel signe ?', Object.fromEntries(['♠', '♥', '♦', '♣'].map(s => [s, c => c.s === s]))],
    ];
    const ask = msg => {
      fill(out, got.length ? got.map(cardEl) : cardEl(null));
      fill(line, msg, got.length < 4 && h('span', { class: 'q' }, Q[got.length][0]));
      fill(btns, got.length === 4 ? h('button', { class: 'btn', onclick: () => { got = []; ask(''); } }, 'Joueur suivant') :
        Object.entries(Q[got.length][1]).map(([t, f]) => h('button', { class: 'btn', onclick: () => {
          if (!left.length) left = shuffle(CARDS);
          const step = got.length, c = left.pop(), good = f(c);
          got.push(c);
          if (good) return ask(step === 3 ? 'Tu descends du bus, tu distribues ! ' : 'Bien vu. ');
          buzz(120);
          fill(out, got.map(cardEl));
          fill(line, `Raté, ${lose(step + 1)}. Tu repars du début.`);
          fill(btns, h('button', { class: 'btn', onclick: () => { got = []; ask(''); } }, 'Recommencer'));
        } }, t)));
    };
    left = shuffle(CARDS); got = [];
    sheet('Le bus', out, line, btns);
    ask('');
  } },
  { cat: 'Cartes', icon: '🐎', name: 'Course de chevaux', sub: 'Mise sur un signe', run() {
    const SUITS = ['♠', '♥', '♦', '♣'], GOAL = 8;
    const line = h('p', { class: 'result', 'aria-live': 'polite' }, 'Chacun mise sur un signe, puis lancez la course.');
    const track = SUITS.map(s => { const run = h('i', {}, '🐎'); return { s, run, n: 0, el: h('div', { class: 'lane' }, h('b', { class: '♥♦'.includes(s) ? 'red' : null }, s), h('div', { class: 'way' }, run)) }; });
    const place = l => l.run.style.setProperty('left', `calc(${l.n / GOAL} * (100% - 34px))`);
    let t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      track.forEach(l => { l.n = 0; place(l); });
      fill(line, 'C’est parti !');
      const step = () => {
        if (!btn.isConnected) return;
        const l = pick(track);
        l.n++;
        place(l);
        if (l.n < GOAL) { t = setTimeout(step, 330); return; }
        buzz([60, 40, 120]);
        fill(line, `${l.s} gagne ! Ceux qui ont misé dessus distribuent, les autres : ${sober ? 'un gage collectif' : sips(2)}.`);
        fill(btn, 'Nouvelle course');
        btn.hidden = false;
      };
      t = setTimeout(step, 400);
    } }, 'Lancer la course');
    sheet('Course de chevaux', h('div', { class: 'track' }, track.map(l => l.el)), line, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: 'Défis', icon: '⚡', name: 'Duel de réflexes', sub: 'À deux, chacun son côté', run() {
    let state = 'idle', t;
    const msg = h('p', {}), side = [0, 1].map(i => h('button', { class: 'duel', 'aria-label': 'Côté ' + (i ? 'bas' : 'haut') }));
    const set = (s, m, a = '', b = '') => { state = s; fill(msg, m); side.forEach((el, i) => { el.className = 'duel ' + [a, b][i]; }); };
    const arm = () => {
      set('wait', 'Attendez le vert…');
      t = setTimeout(() => { if (msg.isConnected) { set('go', 'MAINTENANT !', 'go', 'go'); buzz(40); } }, 1500 + rnd(4500));
    };
    side.forEach((el, i) => el.addEventListener('pointerdown', () => {
      if (state === 'idle') return arm();
      if (state !== 'go' && state !== 'wait') return;
      clearTimeout(t);
      // Toucher avant le vert fait perdre.
      const loser = state === 'wait' ? i : 1 - i;
      const early = state === 'wait';
      set('end', `${early ? 'Trop tôt ! ' : ''}${loser ? 'Le bas' : 'Le haut'} perd : ${lose(2)}`, loser ? 'win' : 'lost', loser ? 'lost' : 'win');
      buzz(100);
      setTimeout(() => { if (state === 'end') state = 'idle'; }, 1200);
    }));
    set('idle', 'Touchez l’écran pour commencer.');
    sheet('Duel de réflexes', h('div', { class: 'arena' }, side[0], msg, side[1])).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: 'Défis', icon: '🖐️', name: '3 en 5 secondes', sub: 'Vite, trois réponses', run() {
    const next = deck(TROIS);
    let t;
    const out = h('div', { class: 'stage' }, 'Donne trois réponses en 5 secondes. Le groupe juge.');
    const go = () => {
      clearInterval(t);
      let n = 5;
      const what = next(), num = h('b', { class: 'count' }, n);
      fill(out, h('b', {}, '3 ' + what), num);
      t = setInterval(() => {
        if (!out.isConnected) return clearInterval(t);
        if (--n) return fill(num, n);
        clearInterval(t);
        buzz([150, 60, 150]);
        fill(num, 'Stop !');
        out.append(h('p', { class: 'muted' }, 'Raté : ' + lose(2)));
      }, 1000);
    };
    sheet('3 en 5 secondes', out, h('button', { class: 'btn', onclick: go }, 'Suivant')).addEventListener('close', () => clearInterval(t));
  } },
  { cat: 'Défis', icon: '🎨', name: 'Mémoire', sub: 'Répète la suite de couleurs', run() {
    const COL = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899'], NAMES = ['orange', 'bleu', 'vert', 'rose'];
    let seq = [], at = 0, open = false;
    const line = h('p', { class: 'result', 'aria-live': 'polite' }, 'Regarde, puis répète.');
    const pads = COL.map((c, i) => h('button', { class: 'simon', 'aria-label': NAMES[i], style: { '--c': c }, onclick: () => {
      if (!open) return;
      flash(i);
      if (seq[at] !== i) { open = false; buzz(200); fill(line, `Perdu à ${seq.length} : ${lose(2)}`); btn.hidden = false; return; }
      if (++at === seq.length) { open = false; fill(line, `Niveau ${seq.length} réussi`); setTimeout(play, 800); }
    } }));
    const flash = i => { pads[i].classList.add('lit'); setTimeout(() => pads[i].classList.remove('lit'), 260); };
    const play = () => {
      if (!line.isConnected) return;
      seq.push(rnd(4)); at = 0;
      seq.forEach((c, k) => setTimeout(() => flash(c), 480 * (k + 1)));
      setTimeout(() => { open = true; fill(line, 'À toi'); }, 480 * (seq.length + 1));
    };
    const btn = h('button', { class: 'btn', onclick: () => { btn.hidden = true; seq = []; fill(line, 'Regarde bien…'); play(); } }, 'Jouer');
    sheet('Mémoire', h('div', { class: 'simons' }, pads), line, btn);
  } },
  { cat: 'Défis', icon: '🎭', name: 'Mime', sub: 'Une minute pour faire deviner', run() {
    const next = deck(MIMES);
    let t;
    const out = h('div', { class: 'stage' }, 'Prends le téléphone, cache l’écran et mime ce qui s’affiche.');
    const go = () => {
      clearInterval(t);
      let n = 60;
      const num = h('b', { class: 'count' }, n);
      fill(out, h('span', {}, 'Mime'), h('b', {}, next()), num);
      t = setInterval(() => {
        if (!out.isConnected) return clearInterval(t);
        fill(num, --n || 'Temps écoulé : ' + lose(2));
        if (!n) { clearInterval(t); buzz([150, 60, 150]); }
      }, 1000);
    };
    sheet('Mime', out, h('button', { class: 'btn', onclick: go }, 'Nouveau mime')).addEventListener('close', () => clearInterval(t));
  } },
  { cat: 'Ambiance', icon: '🕵️', name: 'L’imposteur', sub: 'Un mot secret, un intrus', min: 3, run(players) {
    const next = deck(PAIRES);
    const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const b = (t, f) => fill(btns, h('button', { class: 'btn', onclick: f }, t));
    const start = () => {
      const [good, odd] = next(), order = shuffle(players), many = order.length >= 14 ? 3 : order.length >= 8 ? 2 : 1;
      const spies = shuffle(order.map((_, i) => i)).slice(0, many);
      const turn = i => {
        if (i === order.length) {
          fill(out, h('b', {}, `${order[0]} commence`), h('p', {}, 'Chacun donne un indice sur son mot, sans le dire. Puis on vote : ' + (many > 1 ? `${many} joueurs ont` : 'un seul joueur a') + ' un mot différent.'));
          b('Révéler', () => { fill(out, h('span', {}, many > 1 ? 'Les imposteurs étaient' : 'L’imposteur était'), h('b', {}, spies.map(i => order[i]).join(', ')), h('p', {}, `${many > 1 ? 'Leur' : 'Son'} mot : ${odd}. Les autres : ${good}.`), h('p', { class: 'muted' }, `Démasqué : ${lose(3)}. Sinon, ${sober ? 'gage pour tous les autres' : 'tous les autres boivent'}.`)); b('Nouvelle partie', start); });
          return;
        }
        fill(out, h('span', {}, 'Passe le téléphone à'), h('b', {}, order[i]));
        b('Voir mon mot', () => { fill(out, h('span', {}, order[i] + ', ton mot est'), h('b', {}, spies.includes(i) ? odd : good)); b('Cacher', () => turn(i + 1)); });
      };
      turn(0);
    };
    sheet('L’imposteur', out, btns);
    start();
  } },
  { cat: 'Ambiance', icon: '🎤', name: 'Chante !', sub: 'Une chanson avec ce mot', run() {
    const next = deck(CHANTE);
    prompts('Chante !', 'Chacun son tour, chante un bout de chanson qui contient le mot. Le premier qui sèche perd.', () => h('b', {}, '« ' + next() + ' »'), 'Autre mot');
  } },
  { cat: 'Ambiance', icon: '🧠', name: 'Vrai ou faux', sub: 'Tout le monde vote', run() {
    const next = deck(VF);
    const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [q, ok, why] = next();
      fill(out, h('b', {}, q));
      const say = v => { fill(out, h('span', {}, q), h('b', {}, ok ? 'Vrai' : 'Faux'), h('p', {}, why), h('p', { class: 'muted' }, v === ok ? 'Bien joué, tu distribues.' : 'Raté, ' + lose(1))); fill(btns, h('button', { class: 'btn', onclick: go }, 'Question suivante')); };
      fill(btns, h('button', { class: 'btn', onclick: () => say(true) }, 'Vrai'), h('button', { class: 'btn', onclick: () => say(false) }, 'Faux'));
    };
    sheet('Vrai ou faux', out, btns);
    go();
  } },
];

const ALL = [...GAMES, ...MORE, ...PARTY, ...CROWD];
const BIG = 'Grand groupe';
const CATS = ['Hasard', 'Cartes', 'Défis', 'Ambiance', BIG];
const FAVS = 'Favoris';
let cat = null;

export function gamesPane(getPlayers) {
  const mode = h('div', { class: 'seg' }), filter = h('div', { class: 'crew', role: 'group', 'aria-label': 'Catégories de jeux' }), list = h('div', { class: 'games' });
  const draw = () => fill(mode, [['Gorgées', false], ['Gages sans alcool', true]].map(([t, v]) =>
    h('button', { 'aria-pressed': String(sober === v), onclick: () => { setSober(v); draw(); } }, t)));
  const play = g => {
    const p = getPlayers();
    if (g.min && p.length < g.min) return toast('Il faut au moins ' + g.min + ' personnes dans la soirée.');
    g.run(p);
  };
  // Au hasard dans la catégorie choisie ; les jeux de groupe seulement si on est assez nombreux ou si on les a choisis.
  const any = () => {
    const n = getPlayers().length;
    play(pick(ALL.filter(g => (cat === FAVS ? favs.has(g.name) : cat ? g.cat === cat : g.cat !== BIG || n >= 8) && (!g.min || n >= g.min))));
  };
  const show = () => {
    const best = ALL.filter(g => favs.has(g.name));
    if (cat === FAVS && !best.length) cat = null;
    fill(filter, [null, ...(best.length ? [FAVS] : []), ...CATS].map(c => h('button', { class: 'chip', 'aria-pressed': String(c === cat), onclick: () => { cat = c; show(); } }, c === FAVS ? `★ Favoris (${best.length})` : c || `Tous (${ALL.length})`)));
    fill(list, [...(best.length ? [FAVS] : []), ...CATS].filter(c => !cat || c === cat).map(c => h('section', {}, h('h3', { class: 'cat' }, c === FAVS ? '★ Tes favoris' : c === BIG ? 'Grand groupe, de 6 à 20 et plus' : c),
      h('div', { class: 'grid' }, (c === FAVS ? best : ALL.filter(g => g.cat === c)).map(g => gameTile(g, g.name, () => play(g), keepPlace))))));
  };
  // Une ligne de favoris en plus ou en moins ne doit pas faire sauter la page.
  const keepPlace = () => { const y = list.scrollHeight; show(); if (!cat) scrollBy(0, list.scrollHeight - y); };
  draw();
  show();
  return [
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Sur un seul téléphone'), h('span', { class: 'muted' }, 'On se le passe')),
    mode,
    h('button', { class: 'btn', id: 'any-game', onclick: any }, 'Un jeu au hasard'),
    filter, list,
  ];
}
