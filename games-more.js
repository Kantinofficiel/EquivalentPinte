// Deuxième série de jeux, pour les petits groupes.
import { h, fill, sheet } from './ui.js';
import { rnd, pick, shuffle, buzz, deck, gage, sober, sips, lose, CARDS, cardEl, die, prompts, countdown, steps } from './games-kit.js';
import { BOUTEILLE, NIOUINON, INTERDIT, VIRELANGUES, EMOJIS, QUI, BAC, MENSONGE } from './games-words.js';
import { T, many } from './i18n.js';


const nb = (n, w) => `${n} ${T(many(n) ? w + 's' : w)}`;

export const MORE = [
  { cat: T('Hasard'), icon: '🍾', name: T('La bouteille'), sub: T('Pose le téléphone au milieu'), run() {
    const next = deck(BOUTEILLE);
    const b = h('span', { class: 'bottle' }, h('i', {}, '🍾')), line = h('p', { class: 'result', 'aria-live': 'polite' }, T('Asseyez-vous autour du téléphone.'));
    let deg = 0, t;
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.disabled = true;
      fill(line, '…');
      deg += 1440 + rnd(360);
      b.style.transform = `rotate(${deg}deg)`;
      t = setTimeout(() => { btn.disabled = false; buzz(80); fill(line, T`La personne visée ${next()}. Refus : ${lose(1)}.`); }, 3100);
    } }, T('Faire tourner'));
    sheet(T('La bouteille'), h('div', { class: 'stage bottlebox' }, b), line, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Hasard'), icon: '7️⃣', name: T('7, 11, double'), sub: T('Deux dés, trois pièges'), run(players) {
    const out = h('div', { class: 'stage dice' }), line = h('p', { class: 'result', 'aria-live': 'polite' });
    const go = () => {
      const a = 1 + rnd(6), b = 1 + rnd(6), p = sober ? T('fait un gage') : T('boit une gorgée');
      fill(out, die(a), die(b));
      buzz(40);
      fill(line, a === b ? (sober ? T('Double : choisis qui fait un gage.') : T`Double : distribue ${sips(a)}.`) : a + b === 7 ? T`7 : ton voisin de gauche ${p}.` : a + b === 11 ? T`11 : ton voisin de droite ${p}.` : T`${a + b} : rien, passe les dés.`);
    };
    sheet(T('7, 11, double'), out, line, h('button', { class: 'btn', onclick: go }, T('Lancer')));
    go();
  } },
  { cat: T('Hasard'), icon: '🐊', name: T('Le crocodile'), sub: T('Appuie sur les dents, sauf une'), run() {
    const jaw = h('div', { class: 'jaw' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), again = h('button', { class: 'btn', onclick: () => start() }, T('Rejouer'));
    const start = () => {
      const bad = rnd(12);
      let left = 12;
      again.hidden = true;
      fill(line, T('Chacun son tour, une dent.'));
      fill(jaw, Array.from({ length: 12 }, (_, i) => {
        const b = h('button', { class: 'tooth', 'aria-label': T('Dent ') + (i + 1), onclick: () => {
          b.disabled = true;
          left--;
          if (i !== bad) { fill(line, T`Ouf. Encore ${nb(left, 'dent')}.`); return; }
          b.classList.add('bad');
          jaw.querySelectorAll('button').forEach(x => { x.disabled = true; });
          buzz([200, 60, 300]);
          fill(line, T`CLAC ! Perdu, ${lose(2)}`);
          again.hidden = false;
        } });
        return b;
      }));
    };
    sheet(T('Le crocodile'), h('div', { class: 'croc', 'aria-hidden': 'true' }, '🐊'), jaw, line, again);
    start();
  } },
  { cat: T('Cartes'), icon: '🔺', name: T('La pyramide'), sub: T('Ta carte sort, tu distribues'), min: 2, run(players) {
    const out = h('div', { class: 'pyra' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), hands = h('ul', { class: 'hands' });
    const btn = h('button', { class: 'btn', onclick: () => step() });
    let cards, given, i;
    const mini = c => h('span', { class: 'mini-card' + (c && '♥♦'.includes(c.s) ? ' red' : '') + (c ? '' : ' back') }, c ? c.r + c.s : '');
    const rowOf = k => (k < 5 ? 1 : k < 9 ? 2 : k < 12 ? 3 : k < 14 ? 4 : 5);
    const draw = () => {
      fill(out, [5, 4, 3, 2, 1].map(r => h('div', {}, cards.map((c, k) => rowOf(k) === r && mini(k < i ? c : null)))));
      fill(hands, given.map(([p, cs]) => h('li', {}, h('span', {}, p), cs.map(mini))));
    };
    const start = () => {
      const d = shuffle(CARDS), who = players.slice(0, 18), each = Math.min(4, Math.floor((52 - 15) / who.length));
      cards = d.splice(0, 15);
      given = who.map(p => [p, d.splice(0, each)]);
      i = 0;
      draw();
      fill(line, T('Une carte de la même valeur que la tienne ? Tu distribues.'));
      fill(btn, T('Retourner une carte'));
    };
    const step = () => {
      if (i === 15) return start();
      const c = cards[i], r = rowOf(i++), win = given.map(([p, cs]) => [p, cs.filter(x => x.r === c.r).length]).filter(x => x[1]);
      draw();
      buzz(win.length ? 80 : 20);
      fill(line, win.length ? win.map(([p, n]) => h('span', { class: 'q' }, `${p} ${sober ? T('donne ') + nb(n, 'gage') : T('distribue ') + sips(n * r)}`)) : T`${c.r}${c.s} : personne.`);
      if (i === 15) fill(btn, T('Nouvelle pyramide'));
    };
    sheet(T('La pyramide'), out, line, btn, hands);
    start();
  } },
  { cat: T('Cartes'), icon: '♠️', name: T('Vingt et un'), sub: T('Bats la banque sans dépasser'), run() {
    let left = [], me, bank;
    const out = h('div', { class: 'stage' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), btns = h('div', { class: 'row' });
    const draw = () => { if (!left.length) left = shuffle(CARDS); return left.pop(); };
    const total = cs => { let t = 0, aces = 0; for (const c of cs) { t += c.r === 'A' ? 11 : 'VDR'.includes(c.r) ? 10 : Number(c.r); aces += c.r === 'A'; } while (t > 21 && aces--) t -= 10; return t; };
    const show = end => fill(out, h('span', {}, T`Banque : ${end ? total(bank) : '?'}`), h('div', { class: 'hand' }, bank.map((c, i) => cardEl(end || !i ? c : null))), h('span', {}, T`Toi : ${total(me)}`), h('div', { class: 'hand' }, me.map(cardEl)));
    const end = () => {
      const t = total(me);
      if (t <= 21) while (total(bank) < 17) bank.push(draw());
      const b = total(bank);
      show(true);
      fill(line, t > 21 ? T`${t}, c’est trop : ${lose(2)}` : b > 21 || t > b ? (sober ? T('Gagné ! Tu donnes un gage.') : T('Gagné ! Tu distribues 2 gorgées.')) : t === b ? T('Égalité, on trinque.') : T`La banque gagne : ${lose(2)}`);
      steps(btns, [T('Joueur suivant'), start]);
    };
    const start = () => {
      me = [draw(), draw()]; bank = [draw(), draw()];
      show(false);
      fill(line, T('Une carte de plus ?'));
      if (total(me) === 21) return end();
      steps(btns, [T('Carte'), () => { me.push(draw()); if (total(me) >= 21) end(); else show(false); }], [T('Je reste'), end]);
    };
    sheet(T('Vingt et un'), out, line, btns);
    start();
  } },
  { cat: T('Défis'), icon: '🔴', name: T('Puissance 4'), sub: T('À deux, aligne quatre jetons'), run() {
    let g, who, over;
    const line = h('p', { class: 'result', 'aria-live': 'polite' }), grid = h('div', { class: 'four' }), again = h('button', { class: 'btn ghost', onclick: () => start() }, T('Recommencer'));
    const NAME = ['', T('Jaune'), T('Rouge')];
    const wins = (r, c) => [[0, 1], [1, 0], [1, 1], [1, -1]].some(([a, b]) => {
      let n = 1;
      for (const s of [1, -1]) for (let k = 1; g[r + a * k * s]?.[c + b * k * s] === who; k++) n++;
      return n >= 4;
    });
    const draw = () => fill(grid, [0, 1, 2, 3, 4, 5, 6].map(c => h('button', { 'aria-label': T`Colonne ${c + 1}`, onclick: () => play(c) }, g.map(row => h('i', { class: ['', 'y', 'r'][row[c]] || null })))));
    const play = c => {
      if (over) return;
      let r = 5;
      while (r >= 0 && g[r][c]) r--;
      if (r < 0) return;
      g[r][c] = who;
      buzz(20);
      if (wins(r, c)) { over = true; fill(line, T`${NAME[who]} gagne ! ${NAME[3 - who]} : ${lose(2)}`); buzz([60, 40, 120]); }
      else if (g.every(row => row.every(Boolean))) { over = true; fill(line, T('Match nul, tout le monde trinque.')); }
      else { who = 3 - who; fill(line, T`À ${NAME[who]}`); }
      const at = document.activeElement === grid.children[c];
      draw();
      if (at) grid.children[c].focus();
    };
    const start = () => { g = Array.from({ length: 6 }, () => Array(7).fill(0)); who = 1 + rnd(2); over = false; fill(line, T`${NAME[who]} commence`); draw(); };
    sheet(T('Puissance 4'), line, grid, again);
    start();
  } },
  { cat: T('Défis'), icon: '👆', name: T('Tape vite'), sub: T('Le plus de touches en 10 s'), run() {
    const scores = [], list = h('ol', { class: 'tiers' }), pad = h('button', { class: 'tap' }, T('Touche pour lancer'));
    let n = 0, state = 'idle', t;
    pad.addEventListener('pointerdown', () => {
      if (state === 'end') return;
      if (state === 'idle') {
        state = 'go'; n = 0;
        t = setTimeout(() => {
          state = 'end';
          scores.push(n);
          buzz([150, 60, 150]);
          fill(pad, nb(n, 'touche'), h('small', {}, T('Au suivant dans 2 secondes…')));
          fill(list, scores.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).map(([x, i], k, a) => h('li', {}, h('b', {}, x), T`essai ${i + 1}`, a.length > 1 && k === a.length - 1 && T(' · dernier, ') + (sober ? T('un gage') : sips(2)))));
          t = setTimeout(() => { state = 'idle'; fill(pad, T('Joueur suivant : touche pour lancer')); }, 2000);
        }, 10000);
      }
      n++;
      fill(pad, h('b', {}, n));
    });
    sheet(T('Tape vite'), pad, list).addEventListener('close', () => clearTimeout(t));
  } },
  { cat: T('Défis'), icon: '🌈', name: T('Couleurs piégées'), sub: T('La couleur, pas le mot'), run() {
    const COL = { rouge: '#f87171', bleu: '#60a5fa', vert: '#34d399', jaune: '#fde047' }, K = Object.keys(COL);
    const out = h('div', { class: 'stage' }, T('Un mot s’affiche. Touche la couleur de l’encre, pas ce qui est écrit. 20 secondes.')), btns = h('div', { class: 'row wrap' }), list = h('ol', { class: 'tiers' }), scores = [];
    const start = () => {
      let score = 0, ink;
      const word = h('b', { class: 'ink' });
      const next = () => {
        ink = pick(K);
        fill(word, pick(K.filter(k => k !== ink)).toUpperCase());
        word.style.color = COL[ink];
      };
      fill(out, word, countdown(20, () => {
        scores.push(score);
        fill(out, h('span', {}, T('Score')), h('b', {}, score));
        fill(list, scores.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).map(([x, i], k, a) => h('li', {}, h('b', {}, x), T`essai ${i + 1}`, a.length > 1 && k === a.length - 1 && T(' · dernier, ') + (sober ? T('un gage') : sips(2)))));
        steps(btns, [T('Joueur suivant'), start]);
      }));
      next();
      fill(btns, K.map(k => h('button', { class: 'btn ghost', onclick: () => { if (k === ink) score++; else { score--; buzz(80); } next(); } }, k[0].toUpperCase() + k.slice(1))));
    };
    steps(btns, [T('Commencer'), start]);
    sheet(T('Couleurs piégées'), out, btns, list);
  } },
  { cat: T('Défis'), icon: '🙅', name: T('Ni oui ni non'), sub: T('Tiens une minute'), run(players) {
    const q = deck(NIOUINON), out = h('div', { class: 'stage' }, T('Le groupe pose les questions. Le joueur doit tenir 60 secondes sans dire oui ni non.')), btns = h('div', { class: 'row' });
    const start = () => {
      const ask = h('b', {}, q());
      fill(out, players.length > 1 && h('span', {}, T`Au tour de ${pick(players)}`), ask, countdown(60, () => { fill(out, h('b', {}, T('Bravo !')), h('p', {}, sober ? T('Tu donnes un gage.') : T('Tu distribues 3 gorgées.'))); steps(btns, [T('Joueur suivant'), start]); }));
      steps(btns, [T('Autre question'), () => fill(ask, q())], [T('Il l’a dit !'), () => { buzz(150); fill(out, h('b', {}, T('Perdu, ') + lose(2))); steps(btns, [T('Joueur suivant'), start]); }]);
    };
    steps(btns, [T('Commencer'), start]);
    sheet(T('Ni oui ni non'), out, btns);
  } },
  { cat: T('Défis'), icon: '🤐', name: T('Mot interdit'), sub: T('Fais deviner sans le dire'), run() {
    const next = deck(INTERDIT), out = h('div', { class: 'stage' }, T('Fais deviner le mot sans prononcer les quatre mots interdits. 60 secondes, un maximum de mots.')), btns = h('div', { class: 'row' });
    const start = () => {
      let n = 0;
      const word = h('div', { class: 'taboo' });
      const show = () => { const [w, ...no] = next(); fill(word, h('b', {}, w), h('p', {}, no.map(x => h('s', {}, x)))); };
      show();
      fill(out, word, countdown(60, () => { fill(out, h('span', {}, T('Mots trouvés')), h('b', {}, n), h('p', {}, n < 3 ? T('Moins de 3 : ') + lose(2) : sober ? T('Bien joué !') : T`Tu distribues ${sips(n)}.`)); steps(btns, [T('Joueur suivant'), start]); }));
      steps(btns, [T('Trouvé'), () => { n++; buzz(30); show(); }], [T('Passer'), show]);
    };
    steps(btns, [T('Commencer'), start]);
    sheet(T('Mot interdit'), out, btns);
  } },
  { cat: T('Défis'), icon: '👅', name: T('Virelangues'), sub: T('Trois fois, sans fourcher'), run() {
    const next = deck(VIRELANGUES);
    prompts(T('Virelangues'), T('Dis la phrase trois fois de suite, vite. Si ta langue fourche : ') + (sober ? T('un gage.') : T('1 gorgée.')), () => h('b', {}, next()));
  } },
  { cat: T('Ambiance'), icon: '🍿', name: T('Films en emojis'), sub: T('Et séries, le premier qui trouve'), run() {
    const next = deck(EMOJIS), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [e, t] = next();
      fill(out, h('div', { class: 'emos' }, e));
      steps(btns, [T('Voir la réponse'), () => { fill(out, h('div', { class: 'emos' }, e), h('b', {}, t), h('p', { class: 'muted' }, T('Le premier qui a trouvé distribue.'))); steps(btns, [T('Film suivant'), go]); }]);
    };
    sheet(T('Films en emojis'), out, btns);
    go();
  } },
  { cat: T('Ambiance'), icon: '🤔', name: T('Qui suis-je ?'), sub: T('Téléphone sur le front'), run() {
    const next = deck(QUI), out = h('div', { class: 'stage' }, T('Tiens le téléphone sur ton front, écran vers les autres. Pose des questions, ils répondent par oui ou non. 90 secondes.')), btns = h('div', { class: 'row' });
    const start = () => {
      let n = 0;
      const word = h('b', { class: 'xl' }, next());
      fill(out, word, countdown(90, () => { fill(out, h('span', {}, T('Trouvés')), h('b', {}, n), h('p', {}, n ? (sober ? T('Bien joué !') : T`Tu distribues ${sips(n)}.`) : T('Aucun : ') + lose(2))); steps(btns, [T('Joueur suivant'), start]); }));
      steps(btns, [T('Trouvé'), () => { n++; buzz(30); fill(word, next()); }], [T('Passer'), () => fill(word, next())]);
    };
    steps(btns, [T('Commencer'), start]);
    sheet(T('Qui suis-je ?'), out, btns);
  } },
  { cat: T('Ambiance'), icon: '🅱️', name: T('Petit bac'), sub: T('Une lettre, cinq thèmes'), run() {
    const letter = deck([...'ABCDEFGHIJLMNOPRSTV']), out = h('div', { class: 'stage' }, T('À voix haute : le premier qui donne un mot pour chaque thème gagne la manche. 60 secondes.'));
    sheet(T('Petit bac'), out, h('button', { class: 'btn', onclick: () => fill(out, h('b', { class: 'xl' }, letter()), h('p', {}, shuffle(BAC).slice(0, 5).join(' · ')), countdown(60, () => out.append(h('p', {}, T('Temps écoulé. Thèmes sans réponse : ') + (sober ? T('un gage collectif.') : T('une gorgée chacun.')))))) }, T('Nouvelle lettre')));
  } },
  { cat: T('Ambiance'), icon: '🤥', name: T('Deux vérités, un mensonge'), sub: T('Trouvez l’intrus'), min: 1, run(players) {
    const next = deck(MENSONGE), who = deck(players);
    prompts(T('Deux vérités, un mensonge'), T('Raconte trois choses, dont une fausse. Le groupe vote. ') + (sober ? T('Ceux qui se trompent font un gage.') : T('Ceux qui se trompent boivent une gorgée, sinon c’est toi.')),
      () => [h('b', {}, who()), h('p', {}, T('Sur : ') + next())], T('Joueur suivant'));
  } },
];
