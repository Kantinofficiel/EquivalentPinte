// Jeux de soirée : tout se passe sur ce téléphone, on se le passe.
import { h, fill, svg, sheet, toast } from './ui.js';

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

const MIMES = ['un surfeur', 'quelqu’un qui rate son bus', 'un barman débordé', 'un chat qui a peur', 'Dracula', 'un arbitre de foot', 'un bébé qui apprend à marcher', 'un chef étoilé', 'un astronaute',
  'une statue qui s’ennuie', 'un touriste perdu', 'un DJ', 'un pingouin', 'quelqu’un au réveil', 'un prof de yoga', 'un plongeur', 'une star sur le tapis rouge', 'un moustique', 'un déménageur', 'un golfeur furieux'];
const CHANTE = ['amour', 'soleil', 'nuit', 'danser', 'cœur', 'Paris', 'été', 'pluie', 'mer', 'ami', 'temps', 'yeux', 'rêve', 'fête', 'route', 'bleu', 'partir', 'feu', 'demain', 'vie'];
const TROIS = ['bières', 'pays d’Asie', 'choses froides', 'acteurs français', 'raisons de pleurer', 'fromages', 'mots en « ette »', 'sports avec une balle', 'rappeurs', 'choses qui collent', 'villes en B',
  'animaux à rayures', 'séries', 'cocktails', 'objets rouges', 'métiers dangereux', 'desserts', 'chanteuses', 'choses qu’on perd', 'marques de chaussures'];
const VF = [['Le champagne est un vin.', true, 'Un vin effervescent, tout simplement.'], ['Le café fait dessoûler.', false, 'Il réveille, mais l’alcoolémie ne bouge pas.'],
  ['Une douche froide fait baisser l’alcoolémie.', false, 'Seul le temps le fait.'], ['La tomate est un fruit.', true, 'En botanique, oui.'],
  ['La tour Eiffel est un peu plus haute en été.', true, 'Le métal se dilate avec la chaleur.'], ['Une pieuvre a trois cœurs.', true, 'Et le sang bleu.'],
  ['Napoléon était minuscule pour son époque.', false, 'Il était dans la moyenne.'], ['On voit la Grande Muraille à l’œil nu depuis la Lune.', false, 'Elle est bien trop étroite.'],
  ['L’Australie est plus large que la Lune.', true, 'Environ 4 000 km contre 3 500.'], ['La banane est une baie.', true, 'En botanique, oui. La fraise, non.'],
  ['Un poisson rouge a trois secondes de mémoire.', false, 'Il retient des choses pendant des mois.'], ['La vodka vient toujours de la pomme de terre.', false, 'Elle est le plus souvent faite de céréales.'],
  ['Il y a plus d’arbres sur Terre que d’étoiles dans la Voie lactée.', true, 'Environ 3 000 milliards d’arbres.'], ['Sur Vénus, un jour dure plus longtemps qu’une année.', true, 'Elle tourne très lentement sur elle-même.'],
  ['Les chauves-souris sont aveugles.', false, 'Elles voient, en plus de leur sonar.'], ['Les Vikings portaient des casques à cornes.', false, 'Une invention du XIXe siècle.'],
  ['L’œil de l’autruche est plus gros que son cerveau.', true, 'Oui, vraiment.'], ['La foudre ne tombe jamais deux fois au même endroit.', false, 'La tour Eiffel est touchée plusieurs fois par an.'],
  ['On n’utilise que 10 % de son cerveau.', false, 'On l’utilise en entier.'], ['Un demi et un ballon de vin contiennent à peu près autant d’alcool.', true, 'Environ 10 g chacun.']];
// L'imposteur reçoit le second mot, proche du premier.
const PAIRES = [['Bière', 'Cidre'], ['Pizza', 'Tarte flambée'], ['Plage', 'Piscine'], ['Chat', 'Lapin'], ['Karaoké', 'Concert'], ['Métro', 'Bus'], ['Guitare', 'Violon'], ['Ski', 'Luge'], ['Kebab', 'Burger'],
  ['Mariage', 'Anniversaire'], ['Café', 'Thé'], ['Vampire', 'Zombie'], ['Tongs', 'Baskets'], ['Camping', 'Hôtel'], ['Moustache', 'Barbe'], ['Pastis', 'Rhum'], ['Dentiste', 'Coiffeur'], ['Père Noël', 'Lutin'], ['Raclette', 'Fondue'], ['Tequila', 'Vodka']];
const ROUE = [['Bois', () => lose(1)], ['Distribue', () => sober ? 'choisis qui fait un gage' : 'donne 2 gorgées'], ['Tous', () => sober ? 'un gage collectif' : '1 gorgée chacun'], ['Sauvé', () => 'rien pour toi'],
  ['Gage', () => gage()], ['Règle', () => 'invente une règle jusqu’au prochain tour'], ['Eau', () => 'un grand verre d’eau'], ['Voisins', () => sober ? 'tes voisins font un gage' : 'tes deux voisins boivent']];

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
      const [good, odd] = next(), order = shuffle(players), spy = rnd(order.length);
      const turn = i => {
        if (i === order.length) {
          fill(out, h('b', {}, `${order[0]} commence`), h('p', {}, 'Chacun donne un indice sur son mot, sans le dire. Puis on vote : un seul joueur a un mot différent.'));
          b('Révéler', () => { fill(out, h('span', {}, 'L’imposteur était'), h('b', {}, order[spy]), h('p', {}, `Son mot : ${odd}. Les autres : ${good}.`), h('p', { class: 'muted' }, `Démasqué : ${lose(3)}. Sinon, ${sober ? 'gage pour tous les autres' : 'tous les autres boivent'}.`)); b('Nouvelle partie', start); });
          return;
        }
        fill(out, h('span', {}, 'Passe le téléphone à'), h('b', {}, order[i]));
        b('Voir mon mot', () => { fill(out, h('span', {}, order[i] + ', ton mot est'), h('b', {}, i === spy ? odd : good)); b('Cacher', () => turn(i + 1)); });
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

const CATS = ['Hasard', 'Cartes', 'Défis', 'Ambiance'];

export function gamesPane(getPlayers) {
  const mode = h('div', { class: 'seg' });
  const draw = () => fill(mode, [['Gorgées', false], ['Gages sans alcool', true]].map(([t, v]) =>
    h('button', { 'aria-pressed': String(sober === v), onclick: () => { sober = v; try { localStorage.setItem('ep2_sober', v ? '1' : '0'); } catch {} draw(); } }, t)));
  draw();
  const play = g => {
    const p = getPlayers();
    if (g.min && p.length < g.min) return toast('Il faut au moins ' + g.min + ' personnes dans la soirée.');
    g.run(p);
  };
  return [
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Jeux'), h('span', { class: 'muted' }, 'Un seul téléphone suffit')),
    mode,
    h('button', { class: 'btn', id: 'any-game', onclick: () => play(pick(GAMES.filter(g => !g.min || getPlayers().length >= g.min))) }, 'Un jeu au hasard'),
    CATS.map(c => h('section', {}, h('h3', { class: 'cat' }, c), h('div', { class: 'grid' }, GAMES.filter(g => g.cat === c).map(g =>
      h('button', { class: 'tile', onclick: () => play(g) },
        h('span', { class: 'emo', 'aria-hidden': 'true' }, g.icon), h('b', {}, g.name), h('small', {}, g.sub)))))),
  ];
}
