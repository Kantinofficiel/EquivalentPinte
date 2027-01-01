// Jeux de soirée : tout se passe sur ce téléphone, on se le passe.
import { h, fill, svg, sheet, toast } from './ui.js';
import { rnd, pick, shuffle, buzz, deck, gage, sober, setSober, sips, fine, lose, RANKS, CARDS, cardEl, die, prompts, favs, gameTile } from './games-kit.js';
import { VF, JAMAIS, POURRAIT, VERITES, ACTIONS, PREFERES, THEMES, MIMES, CHANTE, TROIS, PAIRES } from './games-words.js';
import { MORE } from './games-more.js';
import { CROWD } from './games-crowd.js';
import { PARTY } from './games-party.js';
import { T, many, fr, comma } from './i18n.js';

const ROI = {
  A: [T('Cascade'), T('Tout le monde boit en même temps, chacun s’arrête après son voisin.')], 2: [T('Toi'), T('Tu désignes quelqu’un.')], 3: [T('Moi'), T('C’est pour toi.')],
  4: [T('Au sol'), T('Le dernier à toucher le sol perd.')], 5: [T('Pouce'), T('Pose ton pouce sur la table quand tu veux : le dernier à t’imiter perd.')],
  6: [T('Catégorie'), T('Choisis un thème. Le premier qui sèche perd.')], 7: [T('Ciel'), T('Le dernier à lever les bras perd.')], 8: [T('Binôme'), T('Choisis quelqu’un : il partage tes pénalités jusqu’au prochain 8.')],
  9: [T('Rime'), T('Dis un mot. Le premier qui ne trouve pas de rime perd.')], 10: [T('Je n’ai jamais'), T('Dis « je n’ai jamais… ». Ceux qui l’ont fait perdent.')],
  V: [T('Règle'), T('Invente une règle qui vaut jusqu’à la fin de la partie.')], D: [T('Questions'), T('Pose des questions en chaîne : celui qui répond au lieu de questionner perd.')],
  R: [T('Roi'), T('Distribue 3 pénalités comme tu veux.')],
};
// L'imposteur reçoit le second mot, proche du premier.
const ROUE = [[T('Bois'), () => lose(1)], [T('Distribue'), () => sober ? T('choisis qui fait un gage') : T('donne 2 gorgées')], [T('Tous'), () => sober ? T('un gage collectif') : T('1 gorgée chacun')], [T('Sauvé'), () => T('rien pour toi')],
  [T('Gage'), () => gage()], [T('Règle'), () => T('invente une règle jusqu’au prochain tour')], [T('Eau'), () => T('un grand verre d’eau')], [T('Voisins'), () => sober ? T('tes voisins font un gage') : T('tes deux voisins boivent')]];

// ---------- les jeux ----------

const GAMES = [
  { cat: T('Hasard'), icon: '🎯', name: T('Qui boit ?'), sub: T('Un joueur au hasard'), min: 2, run(players) {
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
    sheet(T('Qui boit ?'), out, line, h('button', { class: 'btn', onclick: go }, T('Tirer au sort')));
    go();
  } },
  { cat: T('Hasard'), icon: '👆', name: T('Le doigt'), sub: T('Tous un doigt sur l’écran'), run() {
    const pad = h('div', { class: 'pad' }), tip = h('p', {}, T('Posez chacun un doigt ici (5 au maximum sur iPhone) et ne bougez plus.'));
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
        fill(tip, sober ? T`Désigné : ${gage()} !` : T`Désigné : ${sips(1 + rnd(3))} !`);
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
    sheet(T('Le doigt'), pad).addEventListener('close', () => clearTimeout(timer));
  } },
  { cat: T('Hasard'), icon: '🎲', name: T('Dés'), sub: T('De 1 à 5 dés'), run() {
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
        fill(line, T`Total : ${sum}`, same && (n === 2 ? T(' · Double, tu distribues !') : T(' · Tous pareils, tu distribues !')));
        buzz(60);
      };
      step();
    };
    const count = h('div', { class: 'seg' });
    const draw = () => fill(count, [1, 2, 3, 4, 5].map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; draw(); go(); } }, x)));
    draw();
    sheet(T('Dés'), count, out, line, h('button', { class: 'btn', onclick: go }, T('Lancer')));
    go();
  } },
  { cat: T('Défis'), icon: '💣', name: T('La bombe'), sub: T('Un thème, on se passe le téléphone'), run() {
    const theme = deck(THEMES);
    const out = h('div', { class: 'stage' }, T('Dis un mot du thème, puis passe le téléphone. Celui qui le tient quand ça explose perd.'));
    let t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      fill(out, h('div', { class: 'bomb' }, '💣'), h('b', {}, theme()));
      t = setTimeout(() => {
        if (!out.isConnected) return;
        buzz([200, 80, 200, 80, 400]);
        fill(out, h('div', { class: 'bomb-off' }, '💥'), h('b', {}, T('Perdu, ') + lose(3)));
        fill(btn, T('Rejouer'));
        btn.hidden = false;
      }, 15000 + rnd(35000));
    } }, T('Allumer la mèche'));
    sheet(T('La bombe'), out, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Cartes'), icon: '👑', name: T('Le Roi'), sub: T('52 cartes, une règle chacune'), run() {
    let left = shuffle(CARDS);
    const out = h('div', { class: 'stage' }, cardEl(null));
    const info = h('p', { class: 'muted center' }, T('Chacun pioche à son tour.'));
    const go = () => {
      if (!left.length) left = shuffle(CARDS);
      const c = left.pop(), [t, d] = ROI[{ J: 'V', Q: 'D', K: 'R' }[c.r] || c.r];
      fill(out, cardEl(c), h('b', {}, t), h('p', {}, d));
      fill(info, T`${left.length} cartes restantes · pénalité : ${sober ? T('un gage') : T('1 gorgée')}`);
    };
    sheet(T('Le Roi'), out, info, h('button', { class: 'btn', onclick: go }, T('Piocher')));
  } },
  { cat: T('Cartes'), icon: '🃏', name: T('Plus ou moins'), sub: T('Devine la prochaine carte'), run() {
    let left = shuffle(CARDS), cur = left.pop(), streak = 0;
    const out = h('div', { class: 'stage' }), line = h('p', { class: 'result', 'aria-live': 'polite' }, T('La prochaine sera…'));
    const show = () => fill(out, cardEl(cur));
    const guess = up => {
      if (!left.length) left = shuffle(CARDS);
      const old = RANKS.indexOf(cur.r);
      cur = left.pop();
      const now = RANKS.indexOf(cur.r);
      show();
      if (now === old) { fill(line, T('Égalité, tout le monde trinque et on continue.')); return; }
      if ((now > old) === up) fill(line, T`Gagné ! Série de ${++streak}.`);
      else { fill(line, T`Perdu, ${lose(Math.min(streak + 1, 4))}`); streak = 0; buzz(120); }
    };
    show();
    sheet(T('Plus ou moins'), out, line, h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => guess(true) }, T('Plus haute')), h('button', { class: 'btn', onclick: () => guess(false) }, T('Plus basse'))));
  } },
  { cat: T('Défis'), icon: '⏱️', name: T('10 secondes'), sub: T('Arrête pile, sans chrono visible'), run() {
    let t0 = 0;
    const scores = [];
    const out = h('div', { class: 'stage huge' }, '10,00'), list = h('ol', { class: 'tiers' });
    const btn = h('button', { class: 'btn', onclick: () => {
      if (!t0) { t0 = performance.now(); fill(out, '…'); fill(btn, T('Stop !')); return; }
      const s = (performance.now() - t0) / 1000;
      t0 = 0;
      scores.push(s);
      fill(out, comma(s.toFixed(2)));
      fill(list, [...scores].sort((a, b) => Math.abs(a - 10) - Math.abs(b - 10)).map((x, i, a) =>
        h('li', {}, h('b', {}, comma(x.toFixed(2)) + ' s'), T`essai ${scores.indexOf(x) + 1}`, a.length > 1 && i === a.length - 1 && T(' · le plus loin perd'))));
      fill(btn, T('Joueur suivant'));
    } }, T('Démarrer'));
    sheet(T('10 secondes'), out, btn, list);
  } },
  { cat: T('Ambiance'), icon: '🙊', name: T('Je n’ai jamais'), sub: T('Ceux qui l’ont fait perdent'), run() {
    const next = deck(JAMAIS);
    prompts(T('Je n’ai jamais'), sober ? T('Ceux qui l’ont déjà fait lèvent la main et racontent.') : T('Ceux qui l’ont déjà fait boivent une gorgée.'), () => h('b', {}, T('Je n’ai jamais ') + next()));
  } },
  { cat: T('Ambiance'), icon: '👉', name: T('Qui pourrait…'), sub: T('Tout le monde pointe du doigt'), run() {
    const next = deck(POURRAIT);
    prompts(T('Qui pourrait…'), T('À trois, chacun désigne quelqu’un. Le plus désigné prend ') + (sober ? T('un gage.') : T('une gorgée par vote.')), () => h('b', {}, T('Qui pourrait ') + next() + T(' ?')));
  } },
  { cat: T('Ambiance'), icon: '🔥', name: T('Action ou vérité'), sub: T('Un joueur, un choix'), min: 1, run(players) {
    const v = deck(VERITES), a = deck(ACTIONS);
    const out = h('div', { class: 'stage' });
    const btns = h('div', { class: 'row' });
    const turn = () => {
      const who = pick(players);
      fill(out, h('b', {}, who), h('p', {}, T('Action ou vérité ?')));
      const show = f => { fill(out, h('span', {}, who), h('b', {}, f()), h('p', { class: 'muted' }, T('Refus : ') + lose(2))); fill(btns, h('button', { class: 'btn', onclick: turn }, T('Joueur suivant'))); };
      fill(btns, h('button', { class: 'btn', onclick: () => show(a) }, T('Action')), h('button', { class: 'btn', onclick: () => show(v) }, T('Vérité')));
    };
    sheet(T('Action ou vérité'), out, btns);
    turn();
  } },
  { cat: T('Ambiance'), icon: '⚖️', name: T('Tu préfères'), sub: T('La minorité perd'), run() {
    const next = deck(PREFERES);
    prompts(T('Tu préfères'), T('Tout le monde vote en même temps. La minorité prend ') + (sober ? T('un gage.') : T('une gorgée.')), () => {
      const [a, b] = next();
      return [h('b', {}, a), h('span', {}, T('ou')), h('b', {}, b)];
    });
  } },
  { cat: T('Hasard'), icon: '🪙', name: T('Pile ou face'), sub: T('Pour trancher'), run() {
    prompts(T('Pile ou face'), T('Annonce avant de lancer.'), () => { buzz(40); return h('b', { class: 'coin' }, rnd(2) ? T('Pile') : T('Face')); }, T('Relancer'));
  } },
  { cat: T('Hasard'), icon: '🤝', name: T('Équipes'), sub: T('Tirage au sort'), min: 2, run(players) {
    let n = 2;
    const out = h('div', { class: 'teams' }), count = h('div', { class: 'seg' });
    const go = () => {
      const t = Array.from({ length: n }, () => []);
      shuffle(players).forEach((p, i) => t[i % n].push(p));
      fill(out, t.map((x, i) => h('div', { class: 'card' }, h('h3', {}, T('Équipe ') + (i + 1)), x.map(p => h('p', {}, p)))));
    };
    const draw = () => fill(count, [2, 3, 4].filter(x => x <= players.length).map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; draw(); go(); } }, x + T(' équipes'))));
    draw();
    sheet(T('Équipes'), count, out, h('button', { class: 'btn', onclick: go }, T('Mélanger')));
    go();
  } },
  { cat: T('Hasard'), icon: '🎡', name: T('La roue'), sub: T('Tourne et assume'), run() {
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
      setTimeout(() => { busy = false; if (!btn.isConnected) return; fill(line, T`${ROUE[i][0]} : ${ROUE[i][1]()}`); buzz(80); }, 3100);
    } }, T('Tourner'));
    sheet(T('La roue'), h('div', { class: 'wheelbox' }, svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': T('Roue des pénalités') }, wheel)), line, btn);
  } },
  { cat: T('Hasard'), icon: '🔢', name: T('Nombre maudit'), sub: T('Ne tombe pas dessus'), run() {
    let bad, lo, hi;
    const out = h('div', { class: 'stage' }), input = h('input', { id: 'num', inputmode: 'numeric', autocomplete: 'off', 'aria-label': T('Ton nombre') });
    const show = () => { fill(out, h('span', {}, T('Le nombre maudit est entre')), h('b', { class: 'range' }, T`${lo} et ${hi}`), h('p', { class: 'muted' }, T('Dis un nombre, puis passe le téléphone.'))); };
    const start = () => { bad = 1 + rnd(100); lo = 1; hi = 100; show(); };
    start();
    sheet(T('Nombre maudit'), out, h('form', { onsubmit: e => {
      e.preventDefault();
      const v = Number(input.value);
      input.value = '';
      if (!Number.isInteger(v) || v < lo || v > hi) return toast(T`Choisis entre ${lo} et ${hi}.`);
      if (v === bad) { buzz([200, 80, 300]); fill(out, h('div', { class: 'bomb-off' }, '💀'), h('b', {}, T`${bad} ! Perdu, ${lose(3)}`), h('button', { type: 'button', class: 'btn ghost', onclick: start }, T('Rejouer'))); return; }
      v < bad ? lo = v + 1 : hi = v - 1;
      show();
    } }, h('div', { class: 'row' }, input, h('button', { class: 'btn auto' }, T('Proposer')))));
  } },
  { cat: T('Cartes'), icon: '🚌', name: T('Le bus'), sub: T('4 bonnes réponses pour descendre'), run() {
    let left, got;
    const out = h('div', { class: 'stage cards' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), btns = h('div', { class: 'row wrap' });
    const red = c => '♥♦'.includes(c.s), val = c => RANKS.indexOf(c.r);
    const Q = [
      [T('Rouge ou noir ?'), { Rouge: c => red(c), Noir: c => !red(c) }],
      [T('Plus haute ou plus basse que la première ?'), { Plus: c => val(c) > val(got[0]), Moins: c => val(c) < val(got[0]) }],
      [T('Entre les deux, ou dehors ?'), { Entre: c => val(c) > Math.min(val(got[0]), val(got[1])) && val(c) < Math.max(val(got[0]), val(got[1])), Dehors: c => val(c) < Math.min(val(got[0]), val(got[1])) || val(c) > Math.max(val(got[0]), val(got[1])) }],
      [T('Quel signe ?'), Object.fromEntries(['♠', '♥', '♦', '♣'].map(s => [s, c => c.s === s]))],
    ];
    const ask = msg => {
      fill(out, got.length ? got.map(cardEl) : cardEl(null));
      fill(line, msg, got.length < 4 && h('span', { class: 'q' }, Q[got.length][0]));
      fill(btns, got.length === 4 ? h('button', { class: 'btn', onclick: () => { got = []; ask(''); } }, T('Joueur suivant')) :
        Object.entries(Q[got.length][1]).map(([t, f]) => h('button', { class: 'btn', onclick: () => {
          if (!left.length) left = shuffle(CARDS);
          const step = got.length, c = left.pop(), good = f(c);
          got.push(c);
          if (good) return ask(step === 3 ? T('Tu descends du bus, tu distribues ! ') : T('Bien vu. '));
          buzz(120);
          fill(out, got.map(cardEl));
          fill(line, T`Raté, ${lose(step + 1)}. Tu repars du début.`);
          fill(btns, h('button', { class: 'btn', onclick: () => { got = []; ask(''); } }, T('Recommencer')));
        } }, t)));
    };
    left = shuffle(CARDS); got = [];
    sheet(T('Le bus'), out, line, btns);
    ask('');
  } },
  { cat: T('Cartes'), icon: '🐎', name: T('Course de chevaux'), sub: T('Mise sur un signe'), run() {
    const SUITS = ['♠', '♥', '♦', '♣'], GOAL = 8;
    const line = h('p', { class: 'result', 'aria-live': 'polite' }, T('Chacun mise sur un signe, puis lancez la course.'));
    const track = SUITS.map(s => { const run = h('i', {}, '🐎'); return { s, run, n: 0, el: h('div', { class: 'lane' }, h('b', { class: '♥♦'.includes(s) ? 'red' : null }, s), h('div', { class: 'way' }, run)) }; });
    const place = l => l.run.style.setProperty('left', `calc(${l.n / GOAL} * (100% - 34px))`);
    let t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      track.forEach(l => { l.n = 0; place(l); });
      fill(line, T('C’est parti !'));
      const step = () => {
        if (!btn.isConnected) return;
        const l = pick(track);
        l.n++;
        place(l);
        if (l.n < GOAL) { t = setTimeout(step, 330); return; }
        buzz([60, 40, 120]);
        fill(line, T`${l.s} gagne ! Ceux qui ont misé dessus distribuent, les autres : ${sober ? T('un gage collectif') : sips(2)}.`);
        fill(btn, T('Nouvelle course'));
        btn.hidden = false;
      };
      t = setTimeout(step, 400);
    } }, T('Lancer la course'));
    sheet(T('Course de chevaux'), h('div', { class: 'track' }, track.map(l => l.el)), line, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Défis'), icon: '⚡', name: T('Duel de réflexes'), sub: T('À deux, chacun son côté'), run() {
    let state = 'idle', t;
    const msg = h('p', {}), side = [0, 1].map(i => h('button', { class: 'duel', 'aria-label': T('Côté ') + (i ? T('bas') : T('haut')) }));
    const set = (s, m, a = '', b = '') => { state = s; fill(msg, m); side.forEach((el, i) => { el.className = 'duel ' + [a, b][i]; }); };
    const arm = () => {
      set('wait', T('Attendez le vert…'));
      t = setTimeout(() => { if (msg.isConnected) { set('go', T('MAINTENANT !'), 'go', 'go'); buzz(40); } }, 1500 + rnd(4500));
    };
    side.forEach((el, i) => el.addEventListener('pointerdown', () => {
      if (state === 'idle') return arm();
      if (state !== 'go' && state !== 'wait') return;
      clearTimeout(t);
      // Toucher avant le vert fait perdre.
      const loser = state === 'wait' ? i : 1 - i;
      const early = state === 'wait';
      set('end', T`${early ? T('Trop tôt ! ') : ''}${loser ? T('Le bas') : T('Le haut')} perd : ${lose(2)}`, loser ? 'win' : 'lost', loser ? 'lost' : 'win');
      buzz(100);
      setTimeout(() => { if (state === 'end') state = 'idle'; }, 1200);
    }));
    set('idle', T('Touchez l’écran pour commencer.'));
    sheet(T('Duel de réflexes'), h('div', { class: 'arena' }, side[0], msg, side[1])).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Défis'), icon: '🖐️', name: T('3 en 5 secondes'), sub: T('Vite, trois réponses'), run() {
    const next = deck(TROIS);
    let t;
    const out = h('div', { class: 'stage' }, T('Donne trois réponses en 5 secondes. Le groupe juge.'));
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
        fill(num, T('Stop !'));
        out.append(h('p', { class: 'muted' }, T('Raté : ') + lose(2)));
      }, 1000);
    };
    sheet(T('3 en 5 secondes'), out, h('button', { class: 'btn', onclick: go }, T('Suivant'))).addEventListener('close', () => clearInterval(t));
  } },
  { cat: T('Défis'), icon: '🎨', name: T('Mémoire'), sub: T('Répète la suite de couleurs'), run() {
    const COL = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899'], NAMES = ['orange', T('bleu'), T('vert'), T('rose')];
    let seq = [], at = 0, open = false;
    const line = h('p', { class: 'result', 'aria-live': 'polite' }, T('Regarde, puis répète.'));
    const pads = COL.map((c, i) => h('button', { class: 'simon', 'aria-label': NAMES[i], style: { '--c': c }, onclick: () => {
      if (!open) return;
      flash(i);
      if (seq[at] !== i) { open = false; buzz(200); fill(line, T`Perdu à ${seq.length} : ${lose(2)}`); btn.hidden = false; return; }
      if (++at === seq.length) { open = false; fill(line, T`Niveau ${seq.length} réussi`); setTimeout(play, 800); }
    } }));
    const flash = i => { pads[i].classList.add('lit'); setTimeout(() => pads[i].classList.remove('lit'), 260); };
    const play = () => {
      if (!line.isConnected) return;
      seq.push(rnd(4)); at = 0;
      seq.forEach((c, k) => setTimeout(() => flash(c), 480 * (k + 1)));
      setTimeout(() => { open = true; fill(line, T('À toi')); }, 480 * (seq.length + 1));
    };
    const btn = h('button', { class: 'btn', onclick: () => { btn.hidden = true; seq = []; fill(line, T('Regarde bien…')); play(); } }, T('Jouer'));
    sheet(T('Mémoire'), h('div', { class: 'simons' }, pads), line, btn);
  } },
  { cat: T('Défis'), icon: '🎭', name: T('Mime'), sub: T('Une minute pour faire deviner'), run() {
    const next = deck(MIMES);
    let t;
    const out = h('div', { class: 'stage' }, T('Prends le téléphone, cache l’écran et mime ce qui s’affiche.'));
    const go = () => {
      clearInterval(t);
      let n = 60;
      const num = h('b', { class: 'count' }, n);
      fill(out, h('span', {}, T('Mime')), h('b', {}, next()), num);
      t = setInterval(() => {
        if (!out.isConnected) return clearInterval(t);
        fill(num, --n || T('Temps écoulé : ') + lose(2));
        if (!n) { clearInterval(t); buzz([150, 60, 150]); }
      }, 1000);
    };
    sheet(T('Mime'), out, h('button', { class: 'btn', onclick: go }, T('Nouveau mime'))).addEventListener('close', () => clearInterval(t));
  } },
  { cat: T('Ambiance'), icon: '🕵️', name: T('L’imposteur'), sub: T('Un mot secret, un intrus'), min: 3, run(players) {
    const next = deck(PAIRES);
    const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const b = (t, f) => fill(btns, h('button', { class: 'btn', onclick: f }, t));
    const start = () => {
      const [good, odd] = next(), order = shuffle(players), count = order.length >= 14 ? 3 : order.length >= 8 ? 2 : 1;
      const spies = shuffle(order.map((_, i) => i)).slice(0, count);
      const turn = i => {
        if (i === order.length) {
          fill(out, h('b', {}, T`${order[0]} commence`), h('p', {}, T('Chacun donne un indice sur son mot, sans le dire. Puis on vote : ') + (many(count) ? T`${count} joueurs ont` : T('un seul joueur a')) + T(' un mot différent.')));
          b(T('Révéler'), () => { fill(out, h('span', {}, many(count) ? T('Les imposteurs étaient') : T('L’imposteur était')), h('b', {}, spies.map(i => order[i]).join(', ')), h('p', {}, T`${many(count) ? T('Leur') : T('Son')} mot : ${odd}. Les autres : ${good}.`), h('p', { class: 'muted' }, T`Démasqué : ${lose(3)}. Sinon, ${sober ? T('gage pour tous les autres') : T('tous les autres boivent')}.`)); b(T('Nouvelle partie'), start); });
          return;
        }
        fill(out, h('span', {}, T('Passe le téléphone à')), h('b', {}, order[i]));
        b(T('Voir mon mot'), () => { fill(out, h('span', {}, order[i] + T(', ton mot est')), h('b', {}, spies.includes(i) ? odd : good)); b(T('Cacher'), () => turn(i + 1)); });
      };
      turn(0);
    };
    sheet(T('L’imposteur'), out, btns);
    start();
  } },
  { cat: T('Ambiance'), icon: '🎤', name: T('Chante !'), sub: T('Une chanson avec ce mot'), run() {
    const next = deck(CHANTE);
    prompts(T('Chante !'), T('Chacun son tour, chante un bout de chanson qui contient le mot. Le premier qui sèche perd.'), () => h('b', {}, T('« ') + next() + T(' »')), T('Autre mot'));
  } },
  { cat: T('Ambiance'), icon: '🧠', name: T('Vrai ou faux'), sub: T('Tout le monde vote'), run() {
    const next = deck(VF);
    const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [q, ok, why] = next();
      fill(out, h('b', {}, q));
      const say = v => { fill(out, h('span', {}, q), h('b', {}, ok ? T('Vrai') : T('Faux')), h('p', {}, why), h('p', { class: 'muted' }, v === ok ? T('Bien joué, tu distribues.') : T('Raté, ') + lose(1))); fill(btns, h('button', { class: 'btn', onclick: go }, T('Question suivante'))); };
      fill(btns, h('button', { class: 'btn', onclick: () => say(true) }, T('Vrai')), h('button', { class: 'btn', onclick: () => say(false) }, T('Faux')));
    };
    sheet(T('Vrai ou faux'), out, btns);
    go();
  } },
];

const ALL = [...GAMES, ...MORE, ...PARTY, ...CROWD];
const BIG = T('Grand groupe');
const CATS = [T('Hasard'), T('Cartes'), T('Défis'), T('Ambiance'), BIG];
const FAVS = T('Favoris');
let cat = null;

export function gamesPane(getPlayers) {
  const mode = h('div', { class: 'seg' }), filter = h('div', { class: 'crew', role: 'group', 'aria-label': T('Catégories de jeux') }), list = h('div', { class: 'games' });
  const draw = () => fill(mode, [[T('Gorgées'), false], [T('Gages sans alcool'), true]].map(([t, v]) =>
    h('button', { 'aria-pressed': String(sober === v), onclick: () => { setSober(v); draw(); } }, t)));
  const play = g => {
    const p = getPlayers();
    if (g.min && p.length < g.min) return toast(T('Il faut au moins ') + g.min + T(' personnes dans la soirée.'));
    g.run(p);
  };
  // Au hasard dans la catégorie choisie ; les jeux de groupe seulement si on est assez nombreux ou si on les a choisis.
  const any = () => {
    const n = getPlayers().length;
    play(pick(ALL.filter(g => (cat === FAVS ? favs.has(fr(g.name)) : cat ? g.cat === cat : g.cat !== BIG || n >= 8) && (!g.min || n >= g.min))));
  };
  const show = () => {
    const best = ALL.filter(g => favs.has(fr(g.name)));
    if (cat === FAVS && !best.length) cat = null;
    fill(filter, [null, ...(best.length ? [FAVS] : []), ...CATS].map(c => h('button', { class: 'chip', 'aria-pressed': String(c === cat), onclick: () => { cat = c; show(); } }, c === FAVS ? T`★ Favoris (${best.length})` : c || T`Tous (${ALL.length})`)));
    fill(list, [...(best.length ? [FAVS] : []), ...CATS].filter(c => !cat || c === cat).map(c => h('section', {}, h('h3', { class: 'cat' }, c === FAVS ? T('★ Tes favoris') : c === BIG ? T('Grand groupe, de 6 à 20 et plus') : c),
      h('div', { class: 'grid' }, (c === FAVS ? best : ALL.filter(g => g.cat === c)).map(g => gameTile(g, fr(g.name), () => play(g), keepPlace))))));
  };
  // Une ligne de favoris en plus ou en moins ne doit pas faire sauter la page.
  const keepPlace = () => { const y = list.scrollHeight; show(); if (!cat) scrollBy(0, list.scrollHeight - y); };
  draw();
  show();
  return [
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, T('Sur un seul téléphone')), h('span', { class: 'muted' }, T('On se le passe'))),
    mode,
    h('button', { class: 'btn', id: 'any-game', onclick: any }, T('Un jeu au hasard')),
    filter, list,
  ];
}
