// Jeux pour les grands groupes, de 6 à 20 personnes et plus. Un seul téléphone, qu'on se passe ou que quelqu'un anime.
import { h, fill, sheet, toast } from './ui.js';
import { MISSIONS, ASSIS, TOUS, DUELS, BATTLES, VOTES, BINOMES, NOMBRES, MURMURES, MOTS } from './games-words.js';
import { rnd, shuffle, buzz, deck, gage, sober, sips, lose, RANKS, CARDS, prompts, countdown, steps, crew, pass } from './games-kit.js';
import { T, many } from './i18n.js';

const cat = T('Grand groupe');
const all = n => sober ? T('un gage') : sips(n);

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
    if (ring.length === 1) { fill(out, h('span', {}, T('Dernier en jeu')), h('b', {}, ring[0].name), h('p', {}, T`Victoire ! Tous les autres : ${all(2)}.`)); buzz([60, 40, 120]); }
    else fill(out, h('b', {}, T`${ring.length} joueurs en jeu`), h('p', {}, T('Touche ton prénom, à l’abri des regards, pour revoir ta cible ou annoncer ta réussite.')));
    steps(btns, [T('Nouvelle partie'), reset]);
  };
  let sure = false;
  const reset = e => { if (!sure && killer.ring.length > 1) { sure = true; fill(e.target, T('Toucher encore pour tout effacer')); return; } saveK(null); d.close(); };
  const open = p => {
    sure = false;
    const { ring } = killer, i = ring.indexOf(p);
    if (ring.length < 2) return;
    list.hidden = true;
    fill(out, h('span', {}, T('Es-tu bien')), h('b', {}, p.name + T(' ?')));
    steps(btns, [T('Oui, montrer'), () => {
      const target = ring[(i + 1) % ring.length];
      fill(out, h('span', {}, T('Ta cible')), h('b', {}, target.name), h('p', {}, T('Elle doit ') + p.mission + '.'));
      steps(btns, [T('Cacher'), home], [T('Mission réussie'), () => {
        // Le tueur récupère la mission de sa victime, et donc sa cible.
        const next = { name: p.name, mission: target.mission };
        saveK({ ring: ring.filter(x => x !== target).map(x => (x === p ? next : x)), dead: [...killer.dead, target.name] });
        toast(T`${target.name} est éliminé : ${all(2)}.`);
        home();
      }]);
    }], [T('Retour'), home]);
  };
  const d = sheet(T('Mission secrète'), out, btns, list);
  home();
}

export const CROWD = [
  { cat, icon: '🐺', name: T('Loups et village'), sub: T('Dès 6, avec un animateur'), run(players) {
    crew(T('Loups et village'), players, 6, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), board = h('div', { class: 'crew' });
      const NIGHT = [[T('Nuit'), T('Le village s’endort, tout le monde ferme les yeux.')], [T('Voyante'), T('Elle ouvre les yeux et désigne un joueur. Montre-lui son rôle, puis elle se rendort.')], [T('Loups'), T('Ils ouvrent les yeux, se mettent d’accord sur une victime sans un bruit, puis se rendorment.')],
        [T('Sorcière'), T('Une fois dans la partie, elle peut sauver la victime. Une autre fois, éliminer quelqu’un.')], [T('Jour'), T('Le village se réveille. Annonce la victime et touche son prénom ci-dessous.')], [T('Vote'), T('Le village débat puis vote. Touche le prénom de l’éliminé. Un chasseur éliminé emporte quelqu’un avec lui.')]];
      let cast, i, night;
      const over = () => {
        const w = cast.filter(p => !p.dead && p.role === T('Loup')).length, v = cast.filter(p => !p.dead && p.role !== T('Loup')).length;
        return !w ? T('Le village gagne') : w >= v ? T('Les loups gagnent') : null;
      };
      const draw = () => {
        const end = over();
        // Les étapes d'un rôle absent ou éliminé restent annoncées : sinon tout le monde devine.
        if (end) fill(out, h('b', {}, end + T(' !')), h('p', {}, T`Les perdants : ${all(2)}.`));
        else fill(out, h('span', {}, T`Tour ${night}`), h('b', {}, NIGHT[i][0]), h('p', {}, NIGHT[i][1]));
        steps(btns, end ? [T('Nouvelle partie'), start] : [T('Étape suivante'), () => { do { i = (i + 1) % NIGHT.length; if (!i) night++; } while (NIGHT[i][0] === T('Sorcière') && !cast.some(p => p.role === T('Sorcière'))); draw(); }]);
        fill(board, cast.map(p => h('button', { class: 'chip' + (p.dead ? ' dead' : ''), 'aria-pressed': String(!!p.dead), onclick: () => { p.dead = !p.dead; draw(); } }, p.name, h('small', {}, p.role))));
      };
      const start = () => {
        fill(board);
        fill(out, h('b', {}, T('Qui anime ?')), h('p', {}, T('Cette personne garde le téléphone, connaît les rôles et ne joue pas.')));
        fill(btns);
        fill(board, list.map(host => h('button', { class: 'chip', onclick: () => {
          const who = list.filter(x => x !== host), n = who.length, wolves = n >= 17 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1;
          const roles = shuffle([...Array(wolves).fill(T('Loup')), T('Voyante'), n >= 8 && T('Sorcière'), n >= 9 && T('Chasseur'), ...Array(n).fill(T('Villageois'))].filter(Boolean).slice(0, n));
          cast = who.map((name, k) => ({ name, role: roles[k] }));
          i = 0; night = 1;
          fill(board);
          pass(out, btns, who, k => [h('b', {}, roles[k]), roles[k] === T('Loup') && wolves > 1 && h('p', {}, T('Avec toi : ') + cast.filter((p, x) => p.role === T('Loup') && x !== k).map(p => p.name).join(', '))], () => {
            fill(out, h('span', {}, T('Rends le téléphone à')), h('b', {}, host));
            steps(btns, [T('Commencer la nuit'), draw]);
          });
        } }, host)));
      };
      sheet(T('Loups et village'), out, btns, board);
      start();
    });
  } },
  { cat, icon: '🗡️', name: T('Mission secrète'), sub: T('Une cible chacun, toute la soirée'), run(players) {
    if (killer?.ring) return killerBoard();
    crew(T('Mission secrète'), players, 4, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const m = deck(MISSIONS), order = shuffle(list), ring = order.map(name => ({ name, mission: m() }));
      const d = sheet(T('Mission secrète'), h('p', { class: 'muted' }, T('Piège ta cible sans qu’elle se doute de rien. Elle est éliminée et tu récupères sa cible.')), out, btns);
      const seen = shuffle(ring);
      pass(out, btns, seen.map(p => p.name), i => { const t = ring[(ring.indexOf(seen[i]) + 1) % ring.length]; return [h('p', {}, T('Ta cible')), h('b', {}, t.name), h('p', {}, T('Elle doit ') + seen[i].mission + '.')]; },
        () => { saveK({ ring, dead: [] }); d.close(); killerBoard(); });
    });
  } },
  { cat, icon: '⏳', name: T('Trois manches'), sub: T('Équipes : décrire, un mot, mimer'), run(players) {
    crew(T('Trois manches'), players, 4, list => {
      const RULE = [[T('Décris'), T('Tout est permis, sauf dire le mot.')], [T('Un seul mot'), T('Un unique mot par carte, pas plus.')], [T('Mime'), T('Plus un son.')]];
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), score = h('div', { class: 'teams' }), count = h('div', { class: 'seg' });
      let n = 2, teams, words, pile, round, turn, pts;
      const table = () => fill(score, teams.map((t, i) => h('div', { class: 'card' + (i === turn % n ? ' turn' : '') }, h('h3', {}, T`Équipe ${i + 1} : ${pts[i]}`), h('p', { class: 'muted' }, t.join(', ')))));
      const mix = () => { teams = Array.from({ length: n }, () => []); shuffle(list).forEach((p, i) => teams[i % n].push(p)); pts = Array(n).fill(0); turn = 0; table(); };
      const pickN = () => fill(count, [2, 3, 4].filter(x => list.length >= x * 2).map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { n = x; pickN(); mix(); } }, x + T(' équipes'))));
      const setup = () => {
        count.hidden = false;
        pickN(); mix();
        fill(out, h('p', {}, T('Les 30 mêmes mots reviennent à chaque manche : d’abord décris, puis un seul mot, puis mime. 40 secondes par tour.')));
        steps(btns, [T('Commencer'), () => { count.hidden = true; words = shuffle(MOTS).slice(0, 30); pile = shuffle(words); round = 0; ready(); }], [T('Mélanger'), mix]);
      };
      const ready = () => {
        const t = teams[turn % n];
        table();
        fill(out, h('span', {}, T`Manche ${round + 1} : ${RULE[round][0]}`), h('b', {}, t[Math.floor(turn / n) % t.length]), h('p', {}, T`Fais deviner l’équipe ${turn % n + 1}. ${RULE[round][1]}`), h('p', { class: 'muted' }, T`Encore ${pile.length} mot${pile.length > 1 ? 's' : ''}`));
        steps(btns, [T('C’est parti'), play]);
      };
      const play = () => {
        const word = h('b', { class: 'xl' }, pile.at(-1));
        const stop = () => { turn++; ready(); };
        fill(out, h('span', {}, RULE[round][0]), word, countdown(40, stop));
        steps(btns, [T('Trouvé'), () => {
          pile.pop(); pts[turn % n]++; buzz(30); table();
          if (pile.length) return fill(word, pile.at(-1));
          turn++;
          if (++round < 3) { pile = shuffle(words); return ready(); }
          const top = Math.max(...pts), win = pts.flatMap((p, i) => (p === top ? [i + 1] : []));
          table();
          fill(out, h('b', {}, many(win.length) ? T`Égalité entre les équipes ${win.join(T(' et '))}` : T`L’équipe ${win[0]} gagne !`), h('p', {}, win.length === n ? T('Tout le monde trinque.') : T`Les autres : ${all(2)} chacun.`));
          steps(btns, [T('Nouvelle partie'), setup]);
        }], [T('Passer'), () => { pile.unshift(pile.pop()); fill(word, pile.at(-1)); }]);
      };
      sheet(T('Trois manches'), count, out, btns, score);
      setup();
    });
  } },
  { cat, icon: '⚔️', name: T('Bataille d’équipes'), sub: T('Des épreuves, premier à 5'), run(players) {
    crew(T('Bataille d’équipes'), players, 6, list => {
      const next = deck(BATTLES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), score = h('div', { class: 'teams' }), skip = h('button', { class: 'btn ghost', onclick: () => ask() }, T('Autre épreuve'));
      let teams, pts;
      const table = () => fill(score, teams.map((t, i) => h('div', { class: 'card' }, h('h3', {}, T`Équipe ${i + 1} : ${pts[i]}`), h('p', { class: 'muted' }, t.join(', ')))));
      const ask = () => {
        table();
        fill(out, h('b', {}, next()));
        skip.hidden = false;
        steps(btns, ...[0, 1].map(i => [T`Équipe ${i + 1} gagne`, () => {
          pts[i]++;
          buzz(60);
          if (pts[i] < 5) { toast(T`Point pour l’équipe ${i + 1}. Les autres : ${sober ? T('un gage collectif') : T('1 gorgée')}.`); return ask(); }
          table();
          skip.hidden = true;
          fill(out, h('b', {}, T`L’équipe ${i + 1} l’emporte !`), h('p', {}, T`Les autres : ${all(3)}.`));
          steps(btns, [T('Nouvelle bataille'), start]);
        }]));
      };
      const start = () => { const s = shuffle(list), k = Math.ceil(s.length / 2); teams = [s.slice(0, k), s.slice(k)]; pts = [0, 0]; ask(); };
      sheet(T('Bataille d’équipes'), out, btns, skip, score);
      start();
    });
  } },
  { cat, icon: '🏆', name: T('Tournoi'), sub: T('Des duels jusqu’au champion'), run(players) {
    crew(T('Tournoi'), players, 4, list => {
      const next = deck(DUELS), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), skip = h('button', { class: 'btn ghost', onclick: () => match() }, T('Autre épreuve')), info = h('p', { class: 'muted center' });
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
          fill(out, h('div', { class: 'emos' }, '🏆'), h('b', {}, queue[0]), h('p', {}, T`Champion ! Tous les autres : ${all(1)}.`));
          return steps(btns, [T('Nouveau tournoi'), start]);
        }
        const [a, b] = queue, left = queue.length + win.length;
        skip.hidden = false;
        fill(out, h('span', {}, left === 2 ? T('Finale') : T`Encore ${left} en course`), h('b', {}, T`${a} contre ${b}`), h('p', {}, next()));
        fill(info, T('Touche le vainqueur.'));
        fill(btns, [a, b].map(x => h('button', { class: 'btn', onclick: () => { queue.splice(0, 2); win.push(x); toast(T`${x === a ? b : a} : ${all(1)}.`); match(); } }, x)));
      };
      sheet(T('Tournoi'), out, info, btns, skip);
      start();
    });
  } },
  { cat, icon: '🗳️', name: T('Vote secret'), sub: T('Combien ont dit oui ?'), run(players) {
    crew(T('Vote secret'), players, 5, list => {
      const next = deck(VOTES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' }), n = list.length;
      const start = () => {
        const q = next();
        let yes = 0, done = 0;
        const ask = () => {
          if (done === n) {
            fill(out, h('span', {}, q), h('b', {}, T('Combien de oui ?')), h('p', {}, T`Chacun annonce un nombre de 0 à ${n}. Le plus loin perd.`));
            return steps(btns, [T('Révéler'), () => { buzz(80); fill(out, h('span', {}, q), h('b', { class: 'xl' }, T`${yes} oui`), h('p', {}, T`sur ${n}. Le plus loin : ${lose(2)}`)); steps(btns, [T('Question suivante'), start]); }]);
          }
          fill(out, h('span', {}, T`Réponds en secret (${done + 1}/${n})`), h('b', {}, q));
          const say = v => () => {
            yes += v; done++;
            if (done === n) return ask();
            fill(out, h('b', {}, T('C’est noté')), h('p', {}, T('Passe le téléphone à quelqu’un qui n’a pas encore répondu.')));
            steps(btns, [T('C’est à moi'), ask]);
          };
          steps(btns, [T('Oui'), say(1)], [T('Non'), say(0)]);
        };
        ask();
      };
      sheet(T('Vote secret'), out, btns);
      start();
    });
  } },
  { cat, icon: '🎴', name: T('Grande bataille'), sub: T('Une carte chacun, la plus faible perd'), run(players) {
    crew(T('Grande bataille'), players, 4, all => {
      const list = all.slice(0, 52), out = h('ul', { class: 'hands' }), line = h('p', { class: 'result', 'aria-live': 'polite' }), val = c => RANKS.indexOf(c.r);
      const go = () => {
        const d = shuffle(CARDS), got = list.map((p, i) => [p, d[i]]).sort((a, b) => val(b[1]) - val(a[1]));
        const lo = val(got.at(-1)[1]), hi = val(got[0][1]);
        const names = v => got.filter(x => val(x[1]) === v).map(x => x[0]).join(', ');
        fill(out, got.map(([p, c]) => h('li', { class: val(c) === lo ? 'lost' : val(c) === hi ? 'won' : null }, h('span', {}, p), h('span', { class: 'mini-card' + ('♥♦'.includes(c.s) ? ' red' : '') }, c.r + c.s))));
        fill(line, h('span', { class: 'q' }, T`${names(hi)} : distribue ${sober ? T('un gage') : T('2 gorgées')}`), h('span', { class: 'q' }, T`${names(lo)} : ${lose(1)}`));
        buzz(60);
      };
      sheet(T('Grande bataille'), line, h('button', { class: 'btn', onclick: go }, T('Redistribuer')), out);
      go();
    });
  } },
  { cat, icon: '👯', name: T('Binômes'), sub: T('Des paires au hasard et un défi'), run(players) {
    crew(T('Binômes'), players, 4, list => {
      const next = deck(BINOMES), out = h('div', { class: 'stage' }), pairs = h('div', { class: 'teams' });
      const go = () => {
        const s = shuffle(list), p = [];
        while (s.length) p.push(s.splice(0, s.length === 3 ? 3 : 2));
        fill(out, h('b', {}, next()));
        fill(pairs, p.map(x => h('div', { class: 'card' }, h('p', {}, x.join(' + ')))));
      };
      sheet(T('Binômes'), out, h('button', { class: 'btn', onclick: go }, T('Nouveau tirage')), pairs);
      go();
    });
  } },
  { cat, icon: '🧍', name: T('Dernier debout'), sub: T('On s’assoit au fur et à mesure'), run() {
    const next = deck(ASSIS);
    prompts(T('Dernier debout'), T('Tout le monde se lève. Ceux qui sont concernés s’assoient. Le dernier debout ') + (sober ? T('donne un gage à qui il veut.') : T('distribue 5 gorgées.')), () => [h('span', {}, T('S’assoient ceux qui')), h('b', {}, next())]);
  } },
  { cat, icon: '🙋', name: T('Tous ceux qui…'), sub: T('Concerné ? À toi'), run() {
    const next = deck(TOUS);
    prompts(T('Tous ceux qui…'), sober ? T('Les concernés échangent leur place. Le dernier assis fait un gage.') : T('Les concernés prennent une gorgée.'), () => [h('span', {}, T('Tous ceux qui')), h('b', {}, next())]);
  } },
  { cat, icon: '📏', name: T('Le plus proche'), sub: T('Un nombre à estimer'), run() {
    const next = deck(NOMBRES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const [q, a] = next();
      fill(out, h('b', {}, q), h('p', { class: 'muted' }, T('Chacun annonce un nombre à voix haute.')));
      steps(btns, [T('Voir la réponse'), () => { buzz(60); fill(out, h('span', {}, q), h('b', {}, a), h('p', {}, T`Le plus proche distribue. Le plus loin : ${lose(2)}`)); steps(btns, [T('Question suivante'), go]); }]);
    };
    sheet(T('Le plus proche'), out, btns);
    go();
  } },
  { cat, icon: '🗿', name: T('Statues'), sub: T('Dansez, puis plus un geste'), run() {
    let t;
    const out = h('div', { class: 'stage' }, T('Mettez la musique et dansez. Quand le téléphone dit STOP, le dernier qui bouge perd.'));
    const btn = h('button', { class: 'btn', onclick: () => {
      btn.hidden = true;
      out.classList.remove('stop');
      fill(out, h('div', { class: 'emos' }, '💃🕺'), h('b', {}, T('Dansez !')));
      t = setTimeout(() => {
        out.classList.add('stop');
        buzz([300, 80, 300, 80, 300]);
        fill(out, h('b', { class: 'xl' }, T('STOP !')), h('p', {}, T('Le dernier qui a bougé : ') + lose(1)));
        fill(btn, T('On redanse'));
        btn.hidden = false;
      }, 8000 + rnd(22000));
    } }, T('Musique !'));
    sheet(T('Statues'), out, btn).addEventListener('close', () => clearTimeout(t));
  } },
  { cat, icon: '🎼', name: T('Chef d’orchestre'), sub: T('Qui lance les gestes ?'), run(players) {
    crew(T('Chef d’orchestre'), players, 5, list => {
      const out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
      const go = () => {
        const [guess, chief] = shuffle(list);
        fill(out, h('b', {}, T`${guess} sort de la pièce`), h('p', {}, T('Mettez-vous en cercle. Un chef va lancer des gestes que tout le monde copie aussitôt.')));
        steps(btns, [T('Montrer le chef'), () => {
          fill(out, h('span', {}, T('Le chef est')), h('b', {}, chief), h('p', {}, T`Cachez l’écran et faites revenir ${guess}. Trois essais pour trouver le chef.`));
          steps(btns, [T('Cacher l’écran'), () => {
            fill(out, h('b', {}, T`${guess} cherche le chef`), h('p', {}, T`Trouvé : le chef prend ${lose(2)}. Raté trois fois : c’est ${guess}.`));
            steps(btns, [T('Nouvelle partie'), go]);
          }]);
        }]);
      };
      sheet(T('Chef d’orchestre'), out, btns);
      go();
    });
  } },
  { cat, icon: '🤫', name: T('Le murmure'), sub: T('De bouche à oreille'), run() {
    const next = deck(MURMURES), out = h('div', { class: 'stage' }), btns = h('div', { class: 'row' });
    const go = () => {
      const s = next();
      fill(out, h('p', {}, T('Le premier lit la phrase en secret et la chuchote une seule fois à son voisin, et ainsi de suite. Le dernier la dit à voix haute.')));
      steps(btns, [T('Lire la phrase'), () => {
        fill(out, h('b', {}, s));
        steps(btns, [T('Cacher'), () => { fill(out, h('b', {}, T('Chut…')), h('p', {}, T('Faites passer.'))); steps(btns, [T('Révéler l’originale'), () => { fill(out, h('b', {}, s), h('p', {}, sober ? T('Trop déformée ? Un gage collectif.') : T('Trop déformée ? Une gorgée pour tout le monde.'))); steps(btns, [T('Autre phrase'), go]); }]); }]);
      }]);
    };
    sheet(T('Le murmure'), out, btns);
    go();
  } },
];
