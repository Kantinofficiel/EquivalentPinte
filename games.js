// Jeux de soirée : tout se passe sur ce téléphone, on se le passe.
import { h, fill, sheet, toast } from './ui.js';

const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const pick = a => a[rnd(a.length)];
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const buzz = p => navigator.vibrate?.(p);

// Pioche sans répétition tant que la liste n'est pas épuisée.
const deck = list => { let left = []; return () => (left.length ? left : (left = shuffle(list))).pop(); };

const GAGES = ['imite quelqu’un du groupe jusqu’à ce qu’on devine', 'parle avec un accent pendant 5 minutes', 'fais 10 squats',
  'chante le refrain de ton choix', 'raconte ta pire honte', 'danse 20 secondes sans musique', 'laisse ton voisin choisir ta prochaine photo pour le chat',
  'fais un compliment sincère à chacun', 'parle en rimes jusqu’à ton prochain tour', 'va chercher de l’eau pour tout le monde',
  'raconte une blague, si personne ne rit tu en refais une', 'tiens en équilibre sur un pied jusqu’au prochain tour'];
const gage = deck(GAGES);

let sober = false;
try { sober = localStorage.getItem('ep2_sober') === '1'; } catch {}
const sips = n => `${n} gorgée${n > 1 ? 's' : ''}`;
const fine = (who, n = 1 + rnd(3)) => sober ? `${who} : ${gage()} !` : `${who} boit ${sips(n)} !`;
const lose = (n = 2) => sober ? `gage : ${gage()}` : `${sips(n)}`;

const JAMAIS = ['envoyé un message à la mauvaise personne', 'fait semblant de connaître quelqu’un qui me saluait', 'raté un train ou un avion',
  'menti sur mon âge', 'dormi dans des transports et raté mon arrêt', 'cassé un objet chez quelqu’un sans le dire', 'pleuré devant un dessin animé',
  'stalké un ex sur les réseaux', 'fait une sieste au travail', 'mangé un truc tombé par terre', 'oublié l’anniversaire d’un proche',
  'chanté dans un karaoké', 'fini une soirée en kebab', 'perdu mon téléphone en soirée', 'regardé une série en cachette sans attendre l’autre',
  'fait croire que j’étais malade pour ne pas sortir', 'pris un râteau mémorable', 'porté le même t-shirt trois jours de suite',
  'googlé mon propre nom', 'ri à une blague que je n’avais pas comprise', 'quitté une soirée sans dire au revoir', 'reçu une amende dans les transports',
  'gardé un cadeau pour le réoffrir', 'parlé tout seul dans la rue', 'liké une très vieille photo par accident', 'fait un tatouage que je regrette',
  'dansé sur une table', 'oublié le prénom de quelqu’un juste après l’avoir entendu', 'appelé un prof « maman »', 'triché à un jeu de société'];
const POURRAIT = ['s’endormir en premier ce soir', 'devenir célèbre', 'rater son propre mariage', 'survivre à une apocalypse zombie', 'se perdre avec un GPS',
  'adopter dix chats', 'gagner au loto et perdre le ticket', 'partir vivre à l’autre bout du monde', 'pleurer devant une pub', 'envoyer un message à son ex ce soir',
  'commander à manger à 3h du matin', 'se faire virer d’un musée', 'parler à un inconnu pendant deux heures', 'oublier son passeport à l’aéroport',
  'devenir président', 'finir en télé-réalité', 'raconter toute la fin d’un film', 'courir un marathon sur un coup de tête', 'arriver en retard à son enterrement',
  'dépenser tout son salaire en une soirée', 'ouvrir un bar', 'dire oui à n’importe quel défi', 'faire une gaffe devant ses beaux-parents', 'répondre à un mail pro pendant la soirée'];
const VERITES = ['Quel est ton plus gros mensonge de l’année ?', 'Qui, ici, choisirais-tu pour un tour du monde ?', 'Quelle est ta chanson honteuse préférée ?',
  'Quelle est la dernière chose que tu as cherchée sur ton téléphone ?', 'Quel est ton pire rendez-vous ?', 'Quelle rumeur sur toi est vraie ?',
  'Quel est le défaut que tu caches le mieux ?', 'Quelle est ta plus grande peur ridicule ?', 'Quel message regrettes-tu d’avoir envoyé ?',
  'Qu’est-ce que tu as acheté de plus inutile ?', 'Avec qui échangerais-tu ta vie une semaine ?', 'Quelle est ta plus belle rencontre ?',
  'Quelle bêtise d’enfance n’as-tu jamais avouée ?', 'Quel compliment t’a le plus marqué ?'];
const ACTIONS = ['Lis ton dernier SMS à voix haute (ou refuse et prends la pénalité).', 'Fais deviner un film sans parler.', 'Imite un animal choisi par ton voisin.',
  'Fais une déclaration d’amour à un objet de la pièce.', 'Défile comme sur un podium.', 'Parle comme un GPS jusqu’à ton prochain tour.',
  'Prends un selfie de groupe et poste-le dans le chat.', 'Invente une pub pour ton verre.', 'Fais un discours de président pendant 30 secondes.',
  'Échange un vêtement ou un accessoire avec quelqu’un.', 'Commente la soirée comme un match de foot.', 'Garde les yeux fermés jusqu’à ton prochain tour.',
  'Raconte ta journée façon bande-annonce.', 'Fais rire quelqu’un en moins d’une minute.'];
const PREFERES = [['ne plus jamais manger de fromage', 'ne plus jamais manger de dessert'], ['pouvoir voler', 'pouvoir être invisible'],
  ['toujours avoir 10 minutes de retard', 'toujours avoir une heure d’avance'], ['vivre sans musique', 'vivre sans films ni séries'],
  ['parler toutes les langues', 'parler aux animaux'], ['connaître la date de ta mort', 'connaître sa cause'], ['une plage déserte', 'un chalet sous la neige'],
  ['revivre ta meilleure soirée', 'découvrir la prochaine'], ['ne plus avoir de téléphone', 'ne plus avoir d’eau chaude'], ['être toujours trop habillé', 'n’être jamais assez habillé'],
  ['lire dans les pensées', 'voyager dans le temps'], ['chanter tout ce que tu dis', 'danser dès que tu marches'], ['un mois sans amis', 'un mois sans internet'],
  ['avoir un rire ridicule', 'avoir une démarche ridicule'], ['tout savoir', 'tout pouvoir s’offrir']];
const THEMES = ['Marques de bière', 'Pays d’Afrique', 'Pokémon', 'Prénoms en L', 'Fromages', 'Films avec un animal', 'Villes d’Espagne', 'Objets de cuisine', 'Rappeurs',
  'Cocktails', 'Joueurs de foot', 'Séries', 'Excuses pour être en retard', 'Fruits', 'Super-héros', 'Capitales', 'Mots qui riment avec « soirée »', 'Sports olympiques', 'Marques de voitures', 'Choses qu’on trouve dans un sac'];
const ROI = {
  A: ['Cascade', 'Tout le monde boit en même temps, chacun s’arrête après son voisin.'], 2: ['Toi', 'Tu désignes quelqu’un.'], 3: ['Moi', 'C’est pour toi.'],
  4: ['Au sol', 'Le dernier à toucher le sol perd.'], 5: ['Pouce', 'Pose ton pouce sur la table quand tu veux : le dernier à t’imiter perd.'],
  6: ['Catégorie', 'Choisis un thème. Le premier qui sèche perd.'], 7: ['Ciel', 'Le dernier à lever les bras perd.'], 8: ['Binôme', 'Choisis quelqu’un : il partage tes pénalités jusqu’au prochain 8.'],
  9: ['Rime', 'Dis un mot. Le premier qui ne trouve pas de rime perd.'], 10: ['Je n’ai jamais', 'Dis « je n’ai jamais… ». Ceux qui l’ont fait perdent.'],
  V: ['Règle', 'Invente une règle qui vaut jusqu’à la fin de la partie.'], D: ['Questions', 'Pose des questions en chaîne : celui qui répond au lieu de questionner perd.'],
  R: ['Roi', 'Distribue 3 pénalités comme tu veux.'],
};
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R', 'A'];
const CARDS = RANKS.flatMap(r => ['♠', '♥', '♦', '♣'].map(s => ({ r, s })));
const cardEl = c => h('div', { class: 'playcard' + (c && '♥♦'.includes(c.s) ? ' red' : '') }, c ? [h('b', {}, c.r), h('span', {}, c.s)] : '🍺');

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = n => h('div', { class: 'die', role: 'img', 'aria-label': 'dé : ' + n }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => h('i', { class: PIPS[n].includes(i) ? 'on' : null })));

// ---------- les jeux ----------

function prompts(title, intro, next, btn = 'Suivant') {
  const out = h('div', { class: 'stage' });
  const go = () => fill(out, next());
  sheet(title, h('p', { class: 'muted' }, intro), out, h('button', { class: 'btn', onclick: go }, btn));
  go();
}

const GAMES = [
  { icon: '🎯', name: 'Qui boit ?', sub: 'Un joueur au hasard', min: 2, run(players) {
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
  { icon: '👆', name: 'Le doigt', sub: 'Tous un doigt sur l’écran', run() {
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
  { icon: '🎲', name: 'Dés', sub: 'De 1 à 5 dés', run() {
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
  { icon: '💣', name: 'La bombe', sub: 'Un thème, on se passe le téléphone', run() {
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
  { icon: '👑', name: 'Le Roi', sub: '52 cartes, une règle chacune', run() {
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
  { icon: '🃏', name: 'Plus ou moins', sub: 'Devine la prochaine carte', run() {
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
  { icon: '⏱️', name: '10 secondes', sub: 'Arrête pile, sans chrono visible', run() {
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
  { icon: '🙊', name: 'Je n’ai jamais', sub: 'Ceux qui l’ont fait perdent', run() {
    const next = deck(JAMAIS);
    prompts('Je n’ai jamais', sober ? 'Ceux qui l’ont déjà fait lèvent la main et racontent.' : 'Ceux qui l’ont déjà fait boivent une gorgée.', () => h('b', {}, 'Je n’ai jamais ' + next()));
  } },
  { icon: '👉', name: 'Qui pourrait…', sub: 'Tout le monde pointe du doigt', run() {
    const next = deck(POURRAIT);
    prompts('Qui pourrait…', 'À trois, chacun désigne quelqu’un. Le plus désigné prend ' + (sober ? 'un gage.' : 'une gorgée par vote.'), () => h('b', {}, 'Qui pourrait ' + next() + ' ?'));
  } },
  { icon: '🔥', name: 'Action ou vérité', sub: 'Un joueur, un choix', min: 1, run(players) {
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
  { icon: '⚖️', name: 'Tu préfères', sub: 'La minorité perd', run() {
    const next = deck(PREFERES);
    prompts('Tu préfères', 'Tout le monde vote en même temps. La minorité prend ' + (sober ? 'un gage.' : 'une gorgée.'), () => {
      const [a, b] = next();
      return [h('b', {}, a), h('span', {}, 'ou'), h('b', {}, b)];
    });
  } },
  { icon: '🪙', name: 'Pile ou face', sub: 'Pour trancher', run() {
    prompts('Pile ou face', 'Annonce avant de lancer.', () => { buzz(40); return h('b', { class: 'coin' }, rnd(2) ? 'Pile' : 'Face'); }, 'Relancer');
  } },
  { icon: '🤝', name: 'Équipes', sub: 'Tirage au sort', min: 2, run(players) {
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
];

export function gamesPane(getPlayers) {
  const mode = h('div', { class: 'seg' });
  const draw = () => fill(mode, [['Gorgées', false], ['Gages sans alcool', true]].map(([t, v]) =>
    h('button', { 'aria-pressed': String(sober === v), onclick: () => { sober = v; try { localStorage.setItem('ep2_sober', v ? '1' : '0'); } catch {} draw(); } }, t)));
  draw();
  return [
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Jeux'), h('span', { class: 'muted' }, 'Un seul téléphone suffit')),
    mode,
    h('div', { class: 'grid' }, GAMES.map(g => h('button', { class: 'tile', onclick: () => {
      const p = getPlayers();
      if (g.min && p.length < g.min) return toast('Il faut au moins ' + g.min + ' personnes dans la soirée.');
      g.run(p);
    } }, h('span', { class: 'emo', 'aria-hidden': 'true' }, g.icon), h('b', {}, g.name), h('small', {}, g.sub)))),
  ];
}
