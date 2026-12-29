// Jeux pour les grands groupes, de 6 à 20 personnes et plus. Un seul téléphone, qu'on se passe ou que quelqu'un anime.
import { h, fill, sheet, toast } from './ui.js';
import { MISSIONS, ASSIS, TOUS, DUELS, BATTLES, VOTES, BINOMES, NOMBRES, MURMURES, MOTS } from './games-words.js';
import { rnd, shuffle, buzz, deck, gage, sober, sips, lose, RANKS, CARDS, prompts, countdown, steps, crew, pass } from './games-kit.js';

const cat = 'Grand groupe';
const all = n => sober ? 'un gage' : sips(n);

// Mission secrète : gardée sur le téléphone, on peut fermer et y revenir toute la soirée.
const KKEY = 'ep2_killer';
const loadK = () => { try { return JSON.parse(localStorage.getItem(KKEY)); } catch { return null; } };
let killer = loadK();
const saveK = k => { killer = k; try { k ? localStorage.setItem(KKEY, JSON.stringify(k)) : localStorage.removeItem(KKEY); } catch {} };

function killerBoard() {
  const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), list = h('div', { class: 'crew' });
  // ring : joueurs encore en jeu, dans l'ordre ; chacun vise le suivant.
  const home = () => {
    const { ring, dead } = killer;
    fill(list, ring.map(p => h('button', { class: 'chip', onclick: () => open(p) }, p.name)), dead.map(n => h('span', { class: 'chip dead' }, n)));
    list.hidden = false;
    if (ring.length === 1) { fill(out, h('span', {}, 'Dernier en jeu'), h('b', {}, ring[0].name), h('p', {}, `Victoire ! Tous les autres : ${all(2)}.`)); buzz([60, 40, 120]); }
    else fill(out, h('b', {}, `${ring.length} joueurs en jeu`), h('p', {}, 'Touche ton prénom, à l’abri des regards, pour revoir ta cible ou annoncer ta réussite.'));
    steps(btns, ['Nouvelle partie', reset]);
  };
  let sure = false;
  const reset = e => { if (!sure && killer.ring.length > 1) { sure = true; fill(e.target, 'Toucher encore pour tout effacer'); return; } saveK(null); d.close(); };
  const open = p => {
    sure = false;
    const { ring } = killer, i = ring.indexOf(p);
    if (ring.length < 2) return;
    list.hidden = true;
    fill(out, h('span', {}, 'Es-tu bien'), h('b', {}, p.name + ' ?'));
    steps(btns, ['Oui, montrer', () => {
      const target = ring[(i + 1) % ring.length];
      fill(out, h('span', {}, 'Ta cible'), h('b', {}, target.name), h('p', {}, 'Elle doit ' + p.mission + '.'));
      steps(btns, ['Cacher', home], ['Mission réussie', () => {
        // Le tueur récupère la mission de sa victime, et donc sa cible.
        const next = { name: p.name, mission: target.mission };
        saveK({ ring: ring.filter(x => x !== target).map(x => (x === p ? next : x)), dead: [...killer.dead, target.name] });
        toast(`${target.name} est éliminé : ${all(2)}.`);
        home();
      }]);
    }], ['Retour', home]);
  };
  const d = sheet('Mission secrète', out, btns, list);
  home();
}

export const CROWD = [
  { cat, icon: '🐺', name: 'Loups et village', sub: 'Dès 6, avec un animateur', run(players) {
    crew('Loups et village', players, 6, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), board = h('div', { class: 'crew' });
      const NIGHT = [['Nuit', 'Le village s’endort, tout le monde ferme les yeux.'], ['Voyante', 'Elle ouvre les yeux et désigne un joueur. Montre-lui son rôle, puis elle se rendort.'], ['Loups', 'Ils ouvrent les yeux, se mettent d’accord sur une victime sans un bruit, puis se rendorment.'],
        ['Sorcière', 'Une fois dans la partie, elle peut sauver la victime. Une autre fois, éliminer quelqu’un.'], ['Jour', 'Le village se réveille. Annonce la victime et touche son prénom ci-dessous.'], ['Vote', 'Le village débat puis vote. Touche le prénom de l’éliminé. Un chasseur éliminé emporte quelqu’un avec lui.']];
      let cast, i, night;
      const over = () => {
        const w = cast.filter(p => !p.dead && p.role === 'Loup').length, v = cast.filter(p => !p.dead && p.role !== 'Loup').length;
        return !w ? 'Le village gagne' : w >= v ? 'Les loups gagnent' : null;
      };
      const draw = () => {
        const end = over();
        // Les étapes d'un rôle absent ou éliminé restent annoncées : sinon tout le monde devine.
        if (end) fill(out, h('b', {}, end + ' !'), h('p', {}, `Les perdants : ${all(2)}.`));
        else fill(out, h('span', {}, `Tour ${night}`), h('b', {}, NIGHT[i][0]), h('p', {}, NIGHT[i][1]));
        steps(btns, end ? ['Nouvelle partie', start] : ['Étape suivante', () => { do { i = (i + 1) % NIGHT.length; if (!i) night++; } while (NIGHT[i][0] === 'Sorcière' && !cast.some(p => p.role === 'Sorcière')); draw(); }]);
        fill(board, cast.map(p => h('button', { class: 'chip' + (p.dead ? ' dead' : ''), 'aria-pressed': String(!!p.dead), onclick: () => { p.dead = !p.dead; draw(); } }, p.name, h('small', {}, p.role))));
      };
      const start = () => {
        fill(board);
        fill(out, h('b', {}, 'Qui anime ?'), h('p', {}, 'Cette personne garde le téléphone, connaît les rôles et ne joue pas.'));
        fill(btns);
        fill(board, list.map(host => h('button', { class: 'chip', onclick: () => {
          const who = list.filter(x => x !== host), n = who.length, wolves = n >= 17 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1;
          const roles = shuffle([...Array(wolves).fill('Loup'), 'Voyante', n >= 8 && 'Sorcière', n >= 9 && 'Chasseur', ...Array(n).fill('Villageois')].filter(Boolean).slice(0, n));
          cast = who.map((name, k) => ({ name, role: roles[k] }));
          i = 0; night = 1;
          fill(board);
          pass(out, btns, who, k => [h('b', {}, roles[k]), roles[k] === 'Loup' && wolves > 1 && h('p', {}, 'Avec toi : ' + cast.filter((p, x) => p.role === 'Loup' && x !== k).map(p => p.name).join(', '))], () => {
            fill(out, h('span', {}, 'Rends le téléphone à'), h('b', {}, host));
            steps(btns, ['Commencer la nuit', draw]);
          });
        } }, host)));
      };
      sheet('Loups et village', out, btns, board);
      start();
    });
  } },
  { cat, icon: '🗡️', name: 'Mission secrète', sub: 'Une cible chacun, toute la soirée', run(players) {
    if (killer?.ring) return killerBoard();
    crew('Mission secrète', players, 4, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const m = deck(MISSIONS), order = shuffle(list), ring = order.map(name => ({ name, mission: m() }));
      const d = sheet('Mission secrète', h('p', { class: 'muted' }, 'Piège ta cible sans qu’elle se doute de rien. Elle est éliminée et tu récupères sa cible.'), out, btns);
      const seen = shuffle(ring);
      pass(out, btns, seen.map(p => p.name), i => { const t = ring[(ring.indexOf(seen[i]) + 1) % ring.length]; return [h('p', {}, 'Ta cible'), h('b', {}, t.name), h('p', {}, 'Elle doit ' + seen[i].mission + '.')]; },
        () => { saveK({ ring, dead: [] }); d.close(); killerBoard(); });
    });
  } },
  { cat, icon: '⏳', name: 'Trois manches', sub: 'Équipes : décrire, un mot, mimer', run(players) {
    crew('Trois manches', players, 4, list => {
      const RULE = [['Décris', 'Tout est permis, sauf dire le mot.'], ['Un seul mot', 'Un unique mot par carte, pas plus.'], ['Mime', 'Plus un son.']];
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), score = h('div', { class: 'teams' }), count = h('div', { class: 'seg' });
      let n = 2, teams, words, pile, round, turn, pts;
      const table = () => fill(score, teams.map((t, i) => h('div', { class: 'card' + (i === turn % n ? ' turn' : '') }, h('h3', {}, `Équipe ${i + 1} : ${pts[i]}`), h('p', { class: 'muted' }, t.join(', ')))));
      const mix = () => { teams = Array.from({ length: n }, () => []); shuffle(list).forEach((p, i) => teams[i % n].push(p)); pts = Array(n).fill(0); turn = 0; table(); };
      const pickN = () => fill(count, [2, 3, 4].filter(x => list.length >= x * 2).map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; pickN(); mix(); } }, x + ' équipes')));
      const setup = () => {
        count.hidden = false;
        pickN(); mix();
        fill(out, h('p', {}, 'Les 30 mêmes mots reviennent à chaque manche : d’abord décris, puis un seul mot, puis mime. 40 secondes par tour.'));
        steps(btns, ['Commencer', () => { count.hidden = true; words = shuffle(MOTS).slice(0, 30); pile = shuffle(words); round = 0; ready(); }], ['Mélanger', mix]);
      };
      const ready = () => {
        const t = teams[turn % n];
        table();
        fill(out, h('span', {}, `Manche ${round + 1} : ${RULE[round][0]}`), h('b', {}, t[Math.floor(turn / n) % t.length]), h('p', {}, `Fais deviner l’équipe ${turn % n + 1}. ${RULE[round][1]}`), h('p', { class: 'muted' }, `Encore ${pile.length} mot${pile.length > 1 ? 's' : ''}`));
        steps(btns, ['C’est parti', play]);
      };
      const play = () => {
        const word = h('b', { class: 'big' }, pile.at(-1));
        const stop = () => { turn++; ready(); };
        fill(out, h('span', {}, RULE[round][0]), word, countdown(40, stop));
        steps(btns, ['Trouvé', () => {
          pile.pop(); pts[turn % n]++; buzz(30); table();
          if (pile.length) return fill(word, pile.at(-1));
          turn++;
          if (++round < 3) { pile = shuffle(words); return ready(); }
          const top = Math.max(...pts), win = pts.flatMap((p, i) => (p === top ? [i + 1] : []));
          table();
          fill(out, h('b', {}, win.length > 1 ? `Égalité entre les équipes ${win.join(' et ')}` : `L’équipe ${win[0]} gagne !`), h('p', {}, win.length === n ? 'Tout le monde trinque.' : `Les autres : ${all(2)} chacun.`));
          steps(btns, ['Nouvelle partie', setup]);
        }], ['Passer', () => { pile.unshift(pile.pop()); fill(word, pile.at(-1)); }]);
      };
      sheet('Trois manches', count, out, btns, score);
      setup();
    });
  } },
  { cat, icon: '⚔️', name: 'Bataille d’équipes', sub: 'Des épreuves, premier à 5', run(players) {
    crew('Bataille d’équipes', players, 6, list => {
      const next = deck(BATTLES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), score = h('div', { class: 'teams' }), skip = h('button', { class: 'btn ghost', onclick: () => ask() }, 'Autre épreuve');
      let teams, pts;
      const table = () => fill(score, teams.map((t, i) => h('div', { class: 'card' }, h('h3', {}, `Équipe ${i + 1} : ${pts[i]}`), h('p', { class: 'muted' }, t.join(', ')))));
      const ask = () => {
        table();
        fill(out, h('b', {}, next()));
        skip.hidden = false;
        steps(btns, ...[0, 1].map(i => [`Équipe ${i + 1} gagne`, () => {
          pts[i]++;
          buzz(60);
          if (pts[i] < 5) { toast(`Point pour l’équipe ${i + 1}. Les autres : ${sober ? 'un gage collectif' : '1 gorgée'}.`); return ask(); }
          table();
          skip.hidden = true;
          fill(out, h('b', {}, `L’équipe ${i + 1} l’emporte !`), h('p', {}, `Les autres : ${all(3)}.`));
          steps(btns, ['Nouvelle bataille', start]);
        }]));
      };
      const start = () => { const s = shuffle(list), k = Math.ceil(s.length / 2); teams = [s.slice(0, k), s.slice(k)]; pts = [0, 0]; ask(); };
      sheet('Bataille d’équipes', out, btns, skip, score);
      start();
    });
  } },
  { cat, icon: '🏆', name: 'Tournoi', sub: 'Des duels jusqu’au champion', run(players) {
    crew('Tournoi', players, 4, list => {
      const next = deck(DUELS), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), skip = h('button', { class: 'btn ghost', onclick: () => match() }, 'Autre épreuve'), info = h('p', { class: 'muted center' });
      let queue, win;
      const start = () => { queue = shuffle(list); win = []; match(); };
      const match = () => {
        // Un joueur seul en fin de tour passe directement au suivant.
        if (queue.length === 1) win.push(queue.shift());
        if (!queue.length) { queue = win; win = []; }
        if (queue.length === 1) {
          skip.hidden = true;
          fill(info);
          buzz([60, 40, 120]);
          fill(out, h('div', { class: 'emos' }, '🏆'), h('b', {}, queue[0]), h('p', {}, `Champion ! Tous les autres : ${all(1)}.`));
          return steps(btns, ['Nouveau tournoi', start]);
        }
        const [a, b] = queue, left = queue.length + win.length;
        skip.hidden = false;
        fill(out, h('span', {}, left === 2 ? 'Finale' : `Encore ${left} en course`), h('b', {}, `${a} contre ${b}`), h('p', {}, next()));
        fill(info, 'Touche le vainqueur.');
        fill(btns, [a, b].map(x => h('button', { class: 'btn', onclick: () => { queue.splice(0, 2); win.push(x); toast(`${x === a ? b : a} : ${all(1)}.`); match(); } }, x)));
      };
      sheet('Tournoi', out, info, btns, skip);
      start();
    });
  } },
  { cat, icon: '🗳️', name: 'Vote secret', sub: 'Combien ont dit oui ?', run(players) {
    crew('Vote secret', players, 5, list => {
      const next = deck(VOTES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), n = list.length;
      const start = () => {
        const q = next();
        let yes = 0, done = 0;
        const ask = () => {
          if (done === n) {
            fill(out, h('span', {}, q), h('b', {}, 'Combien de oui ?'), h('p', {}, `Chacun annonce un nombre de 0 à ${n}. Le plus loin perd.`));
            return steps(btns, ['Révéler', () => { buzz(80); fill(out, h('span', {}, q), h('b', { class: 'big' }, `${yes} oui`), h('p', {}, `sur ${n}. Le plus loin : ${lose(2)}`)); steps(btns, ['Question suivante', start]); }]);
          }
          fill(out, h('span', {}, `Réponds en secret (${done + 1}/${n})`), h('b', {}, q));
          const say = v => () => {
            yes += v; done++;
            if (done === n) return ask();
            fill(out, h('b', {}, 'C’est noté'), h('p', {}, 'Passe le téléphone à quelqu’un qui n’a pas encore répondu.'));
            steps(btns, ['C’est à moi', ask]);
          };
          steps(btns, ['Oui', say(1)], ['Non', say(0)]);
        };
        ask();
      };
      sheet('Vote secret', out, btns);
      start();
    });
  } },
  { cat, icon: '🎴', name: 'Grande bataille', sub: 'Une carte chacun, la plus faible perd', run(players) {
    crew('Grande bataille', players, 4, all => {
      const list = all.slice(0, 52), out = h('ul', { class: 'hands' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), val = c => RANKS.indexOf(c.r);
      const go = () => {
        const d = shuffle(CARDS), got = list.map((p, i) => [p, d[i]]).sort((a, b) => val(b[1]) - val(a[1]));
        const lo = val(got.at(-1)[1]), hi = val(got[0][1]);
        const names = v => got.filter(x => val(x[1]) === v).map(x => x[0]).join(', ');
        fill(out, got.map(([p, c]) => h('li', { class: val(c) === lo ? 'lost' : val(c) === hi ? 'won' : null }, h('span', {}, p), h('span', { class: 'mini-card' + ('♥♦'.includes(c.s) ? ' red' : '') }, c.r + c.s))));
        fill(line, h('span', { class: 'q' }, `${names(hi)} : distribue ${sober ? 'un gage' : '2 gorgées'}`), h('span', { class: 'q' }, `${names(lo)} : ${lose(1)}`));
        buzz(60);
      };
      sheet('Grande bataille', line, h('button', { class: 'btn', onclick: go }, 'Redistribuer'), out);
      go();
    });
  } },
  { cat, icon: '👯', name: 'Binômes', sub: 'Des paires au hasard et un défi', run(players) {
    crew('Binômes', players, 4, list => {
      const next = deck(BINOMES), out = h('div', { class: 'stage' }), pairs = h('div', { class: 'teams' });
      const go = () => {
        const s = shuffle(list), p = [];
        while (s.length) p.push(s.splice(0, s.length === 3 ? 3 : 2));
        fill(out, h('b', {}, next()));
        fill(pairs, p.map(x => h('div', { class: 'card' }, h('p', {}, x.join(' + ')))));
      };
      sheet('Binômes', out, h('button', { class: 'btn', onclick: go }, 'Nouveau tirage'), pairs);
      go();
    });
  } },
  { cat, icon: '🧍', name: 'Dernier debout', sub: 'On s’assoit au fur et à mesure', run() {
    const next = deck(ASSIS);
    prompts('Dernier debout', 'Tout le monde se lève. Ceux qui sont concernés s’assoient. Le dernier debout ' + (sober ? 'donne un gage à qui il veut.' : 'distribue 5 gorgées.'), () => [h('span', {}, 'S’assoient ceux qui'), h('b', {}, next())]);
  } },
  { cat, icon: '🙋', name: 'Tous ceux qui…', sub: 'Concerné ? À toi', run() {
    const next = deck(TOUS);
    prompts('Tous ceux qui…', sober ? 'Les concernés échangent leur place. Le dernier assis fait un gage.' : 'Les concernés prennent une gorgée.', () => [h('span', {}, 'Tous ceux qui'), h('b', {}, next())]);
  } },
  { cat, icon: '📏', name: 'Le plus proche', sub: 'Un nombre à estimer', run() {
    const next = deck(NOMBRES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [q, a] = next();
      fill(out, h('b', {}, q), h('p', { class: 'muted' }, 'Chacun annonce un nombre à voix haute.'));
      steps(btns, ['Voir la réponse', () => { buzz(60); fill(out, h('span', {}, q), h('b', {}, a), h('p', {}, `Le plus proche distribue. Le plus loin : ${lose(2)}`)); steps(btns, ['Question suivante', go]); }]);
    };
    sheet('Le plus proche', out, btns);
    go();
  } },
  { cat, icon: '🗿', name: 'Statues', sub: 'Dansez, puis plus un geste', run() {
    let t;
    const out = h('div', { class: 'stage' }, 'Mettez la musique et dansez. Quand le téléphone dit STOP, le dernier qui bouge perd.');
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      out.classList.remove('stop');
      fill(out, h('div', { class: 'emos' }, '💃🕺'), h('b', {}, 'Dansez !'));
      t = setTimeout(() => {
        out.classList.add('stop');
        buzz([300, 80, 300, 80, 300]);
        fill(out, h('b', { class: 'big' }, 'STOP !'), h('p', {}, 'Le dernier qui a bougé : ' + lose(1)));
        fill(btn, 'On redanse');
        btn.hidden = false;
      }, 8000 + rnd(22000));
    } }, 'Musique !');
    sheet('Statues', out, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat, icon: '🎼', name: 'Chef d’orchestre', sub: 'Qui lance les gestes ?', run(players) {
    crew('Chef d’orchestre', players, 5, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const go = () => {
        const [guess, chief] = shuffle(list);
        fill(out, h('b', {}, `${guess} sort de la pièce`), h('p', {}, 'Mettez-vous en cercle. Un chef va lancer des gestes que tout le monde copie aussitôt.'));
        steps(btns, ['Montrer le chef', () => {
          fill(out, h('span', {}, 'Le chef est'), h('b', {}, chief), h('p', {}, `Cachez l’écran et faites revenir ${guess}. Trois essais pour trouver le chef.`));
          steps(btns, ['Cacher l’écran', () => {
            fill(out, h('b', {}, `${guess} cherche le chef`), h('p', {}, `Trouvé : le chef prend ${lose(2)}. Raté trois fois : c’est ${guess}.`));
            steps(btns, ['Nouvelle partie', go]);
          }]);
        }]);
      };
      sheet('Chef d’orchestre', out, btns);
      go();
    });
  } },
  { cat, icon: '🤫', name: 'Le murmure', sub: 'De bouche à oreille', run() {
    const next = deck(MURMURES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const s = next();
      fill(out, h('p', {}, 'Le premier lit la phrase en secret et la chuchote une seule fois à son voisin, et ainsi de suite. Le dernier la dit à voix haute.'));
      steps(btns, ['Lire la phrase', () => {
        fill(out, h('b', {}, s));
        steps(btns, ['Cacher', () => { fill(out, h('b', {}, 'Chut…'), h('p', {}, 'Faites passer.')); steps(btns, ['Révéler l’originale', () => { fill(out, h('b', {}, s), h('p', {}, sober ? 'Trop déformée ? Un gage collectif.' : 'Trop déformée ? Une gorgée pour tout le monde.')); steps(btns, ['Autre phrase', go]); }]); }]);
      }]);
    };
    sheet('Le murmure', out, btns);
    go();
  } },
];
