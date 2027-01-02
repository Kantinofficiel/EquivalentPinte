// Mode partagé : Firestore + connexion anonyme.
import {
  initializeApp, getAuth, onAuthStateChanged, signInAnonymously, GoogleAuthProvider, linkWithPopup, signInWithCredential, signOut, unlink,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, setDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocFromServer, onSnapshot, writeBatch,
  query, orderBy, limit, where, deleteField, waitForPendingWrites, Timestamp, Bytes,
} from './vendor-firebase.js';
import { newCode, unite } from './logic.js';

const ms = t => (t?.toMillis ? t.toMillis() : 0);
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data(), at: ms(d.data().at) }));
const JPEG = 'data:image/jpeg;base64,';
const toBytes = url => Bytes.fromBase64String(url.split(',')[1]);
const toUrl = bytes => JPEG + bytes.toBase64();

// Forme des champs facultatifs (soirée, profil) dans la base. null = champ à effacer.
const pack = info => Object.fromEntries(Object.entries(info).map(([k, v]) => [k,
  v == null ? deleteField() : k === 'start' || k === 'end' ? Timestamp.fromMillis(v) : k === 'logo' || k === 'pic' ? toBytes(v) : v]));

// Hors réseau, une identité déjà créée revient du téléphone. Seule la toute première ouverture demande du réseau.
const signIn = app => new Promise((ok, ko) => {
  const auth = getAuth(app);
  const late = setTimeout(() => ko(new Error(navigator.onLine ? 'unavailable' : 'first-run-offline')), 20000);
  const end = f => (...a) => { clearTimeout(late); f(...a); };
  const stop = onAuthStateChanged(auth, u => {
    if (u) { stop(); end(ok)(u.uid); } else signInAnonymously(auth).catch(end(ko));
  }, end(ko));
});

// Une lecture qui ne peut venir que du serveur : sans réseau, autant le dire tout de suite.
const off = () => Object.assign(new Error('unavailable'), { code: 'unavailable' });
const needNet = () => !navigator.onLine;

// onError reçoit les refus qui arrivent après coup (les ajouts partent en arrière-plan).
// alias : plusieurs profils dans un même navigateur, pour les essais.
export async function open(config, onError, testUid, alias) {
  const app = alias ? initializeApp(config, alias) : initializeApp(config);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const uid = testUid || await signIn(app);

  const L = code => doc(db, 'lobbies', code);
  const sub = (code, kind, id) => doc(db, 'lobbies', code, kind, id);
  const all = (code, kind) => collection(db, 'lobbies', code, kind);
  const now = () => Timestamp.now();
  // Hors connexion, ces promesses attendent le retour du réseau : on ne les attend jamais.
  // iPhone : au retour d'arrière-plan, le stockage du navigateur peut refuser un envoi. On le refait, il garde son identifiant.
  // waiting : ce qui est noté mais pas encore arrivé dans la base. Hors réseau, la promesse attend le retour.
  let waiting = 0, told = () => {};
  const bg = (run, n = 1) => {
    waiting++;
    const done = () => { waiting--; told(waiting); };
    Promise.resolve().then(run).then(done, e => {
      done();
      if (n < 5 && /unavailable|persist|aborted/i.test(`${e?.code} ${e?.message}`)) setTimeout(() => bg(run, n + 1), n * 1500);
      else onError(e);
    });
    told(waiting);
  };
  const server = ref => (needNet() ? Promise.reject(off()) : getDocFromServer(ref));
  const inBatches = async refs => {
    for (let i = 0; i < refs.length; i += 400) {
      const b = writeBatch(db);
      refs.slice(i, i + 400).forEach(r => b.delete(r));
      await b.commit();
    }
  };
  const messageRefs = (code, m) => [sub(code, 'messages', m.id), ...(m.photo ? [sub(code, 'photos', m.id)] : [])];

  // raw : ce que contient la base. current : les téléphones d'une même personne réunis.
  let raw = { members: [], drinks: [], foods: [], messages: [] }, current = raw;
  // Un ajout pour mon profil suivi ailleurs se range sous ce téléphone.
  const own = m => (m === current.self ? uid : m);

  return {
    live: true,
    uid,
    // Ce qui attend d'être envoyé, et de quoi suivre ce nombre.
    waiting: () => waiting,
    onWaiting(cb) { told = cb; },
    // Créer une soirée marche sans réseau : elle part à l'envoi dès que ça capte.
    createLobby({ name, ...more }, pseudo) {
      const code = newCode();
      // À part : si les règles publiées sont anciennes, la soirée existe quand même.
      const extra = Object.fromEntries(Object.entries(more).filter(([, v]) => v != null));
      bg(() => setDoc(L(code), { name, owner: uid, at: now() }));
      bg(() => setDoc(sub(code, 'members', uid), { name: pseudo, by: uid, at: now() }));
      if (Object.keys(extra).length) bg(() => updateDoc(L(code), pack(extra)));
      return Promise.resolve(code);
    },
    updateLobby(code, info) { bg(() => updateDoc(L(code), pack(info))); },
    // Fermer (heure de fin) ou rouvrir (null). La promesse signale un refus de la base.
    setEnd(code, end) { return updateDoc(L(code), pack({ end })); },
    // Pour l'accueil : où en est une soirée, sans l'ouvrir.
    async state(code) {
      const d = await server(L(code));
      return d.exists() ? { end: d.data().end ? ms(d.data().end) : undefined, own: d.data().owner === uid } : { gone: true };
    },
    // Heure de la dernière chose notée, 0 s'il n'y a rien.
    async lastAt(code) {
      if (needNet()) throw off();
      // Un « bien rentré » ou un défi du lendemain ne prolonge pas la soirée.
      const one = k => getDocs(query(all(code, k), orderBy('at', 'desc'), limit(k === 'messages' ? 25 : 1))).then(q => rows(q).find(x => !['duel', 'geo', 'home'].includes(x.on))?.at || 0);
      return Math.max(...await Promise.all(['drinks', 'foods', 'messages'].map(one)));
    },
    async joinLobby(code, pseudo) {
      if (!(await server(L(code))).exists()) throw new Error('not-found');
      if (!(await getDocFromServer(sub(code, 'members', uid))).exists())
        await setDoc(sub(code, 'members', uid), { name: pseudo, by: uid, at: now() });
    },
    watch(code, cb) {
      const s = { lobby: null, members: null, drinks: null, foods: null, messages: null };
      const emit = () => {
        if (!s.lobby || !s.members || !s.drinks) return;
        raw = { members: s.members, drinks: s.drinks, foods: s.foods || [], messages: s.messages || [] };
        current = unite(raw, uid);
        cb({ ...s, ...current, loaded: !!s.messages });
      };
      // Une écoute coupée par une erreur passagère reprend seule. Seul un refus veut dire « règles trop anciennes ».
      const listen = (ref, next, denied, opts = {}) => {
        let stop, timer, wait = 2000, over = false;
        const go = () => {
          try {
            stop = onSnapshot(ref, opts, q => { wait = 2000; next(q); }, e => {
              if (over) return;
              if (e.code === 'permission-denied' && denied) return denied();
              onError(e, true);
              timer = setTimeout(go, wait);
              wait = Math.min(wait * 2, 60000);
            });
          } catch (e) { onError(e); }
        };
        go();
        return () => { over = true; clearTimeout(timer); stop?.(); };
      };
      const old = () => { s.oldRules = true; emit(); };
      const stops = [
        listen(L(code), d => {
          if (d.exists()) {
            const x = d.data();
            s.lobby = { ...x, at: ms(x.at), start: x.start ? ms(x.start) : undefined, end: x.end ? ms(x.end) : undefined, logo: x.logo ? toUrl(x.logo) : undefined };
            emit();
          } else if (!d.metadata.fromCache) cb({ gone: true });
        }),
        listen(all(code, 'members'), q => { s.members = rows(q).map(m => m.pic ? { ...m, pic: toUrl(m.pic) } : m); emit(); }),
        listen(all(code, 'drinks'), q => { s.drinks = rows(q); emit(); }),
        listen(all(code, 'foods'), q => { s.foods = rows(q); emit(); }, old),
        listen(query(all(code, 'messages'), orderBy('at', 'desc'), limit(1500)), q => {
          // « wait » : pas encore reçu par la base.
          const late = new Set(q.docs.filter(d => d.metadata.hasPendingWrites).map(d => d.id));
          s.messages = rows(q).map(m => (late.has(m.id) ? { ...m, wait: true } : m));
          emit();
        }, old, { includeMetadataChanges: true }),
      ];
      return () => stops.forEach(f => f());
    },
    // Qui est déjà là, avant d'entrer.
    async peek(code) {
      const l = await server(L(code));
      if (!l.exists()) throw new Error('not-found');
      const members = rows(await getDocs(all(code, 'members'))).map(m => m.pic ? { ...m, pic: toUrl(m.pic) } : m);
      return { closed: !!l.data().end, inside: members.some(m => m.id === uid), members: unite({ members, drinks: [], foods: [], messages: [] }, uid).members };
    },
    async member(code, id) { const m = (await getDoc(sub(code, 'members', id))).data(); return m ? { name: m.name, pic: m.pic ? toUrl(m.pic) : undefined } : null; },
    // Qui était là, avec les téléphones rattachés à chacun (champ « of »).
    crew: async code => rows(await getDocs(all(code, 'members'))),
    // Une ancienne soirée, vue par une seule personne : ses verres et repas, et qui était là.
    async mine(code, id) {
      const own = k => getDocs(query(all(code, k), where('m', '==', id)));
      const [d, f, m] = await Promise.all([own('drinks'), own('foods'), getDocs(all(code, 'members'))]);
      return { drinks: rows(d), foods: rows(f), members: rows(m) };
    },
    async link(code, to, name) {
      const ref = sub(code, 'members', uid);
      if ((await server(ref)).exists()) await updateDoc(ref, { of: to });
      else await setDoc(ref, { name, by: uid, at: now(), of: to });
    },
    unlink(code, id) { bg(() => updateDoc(sub(code, 'members', id), { of: deleteField() })); },
    addGuest(code, name) {
      const ref = doc(all(code, 'members'));
      bg(() => setDoc(ref, { name, by: uid, at: now() }));
      return ref.id;
    },
    setMember(code, id, change) { bg(() => updateDoc(sub(code, 'members', id), pack(change))); },
    // Vers une soirée qui n'est pas à l'écran : si j'en ai été retiré, tant pis.
    pushMember(code, id, change) { updateDoc(sub(code, 'members', id), pack(change)).catch(e => console.warn(e)); },
    removeMember(code, id) {
      const out = [id, ...(current.members.find(m => m.id === id)?.links || [])], has = x => out.includes(x);
      bg(() => inBatches([
        ...raw.drinks.filter(d => has(d.m)).map(d => sub(code, 'drinks', d.id)),
        ...raw.foods.filter(f => has(f.m)).map(f => sub(code, 'foods', f.id)),
        ...raw.messages.filter(m => has(m.by)).flatMap(m => messageRefs(code, m)),
      ]).then(() => inBatches(out.map(x => sub(code, 'members', x)))));
    },
    // back : { id, at } pour remettre un verre supprimé à sa place.
    addDrink(code, m, d, back) {
      const ref = back ? sub(code, 'drinks', back.id) : doc(all(code, 'drinks'));
      bg(() => setDoc(ref, { m: own(m), by: uid, name: d.name, vol: d.vol, abv: d.abv, at: back ? Timestamp.fromMillis(back.at) : now() }));
      return ref.id;
    },
    // Les règles ne laissent corriger que l'heure d'un verre : pour le reste, on le réécrit sous un nouvel identifiant.
    replaceDrink(code, old, m, d, { id, at }) {
      const who = own(m);
      bg(() => {
        const b = writeBatch(db);
        b.delete(sub(code, 'drinks', old));
        b.set(sub(code, 'drinks', id), { m: who, by: uid, name: d.name, vol: d.vol, abv: d.abv, at: Timestamp.fromMillis(at) });
        return b.commit();
      });
    },
    setDrink(code, id, { at }) { bg(() => updateDoc(sub(code, 'drinks', id), { at: Timestamp.fromMillis(at) })); },
    deleteDrink(code, id) { bg(() => deleteDoc(sub(code, 'drinks', id))); },
    addFood(code, m, f, back) {
      const ref = back ? sub(code, 'foods', back.id) : doc(all(code, 'foods'));
      bg(() => setDoc(ref, { m: own(m), by: uid, name: f.name, size: f.size, icon: f.icon, at: back ? Timestamp.fromMillis(back.at) : now() }));
      return ref.id;
    },
    setFood(code, id, { at }) { bg(() => updateDoc(sub(code, 'foods', id), { at: Timestamp.fromMillis(at) })); },
    deleteFood(code, id) { bg(() => deleteDoc(sub(code, 'foods', id))); },
    // drop : message à remplacer, dans le même envoi.
    async addMessage(code, { text, on, photo, drop }) {
      const ref = doc(all(code, 'messages')), at = now();
      bg(() => {
        const b = writeBatch(db);
        b.set(ref, { by: uid, text, photo: !!photo, at, ...(on ? { on } : {}) });
        if (photo) b.set(sub(code, 'photos', ref.id), { by: uid, data: toBytes(photo), at });
        if (drop) b.delete(sub(code, 'messages', drop));
        return b.commit();
      });
      return ref.id;
    },
    deleteMessage(code, id, photo) { bg(() => inBatches(messageRefs(code, { id, photo }))); },
    // La base répond-elle encore ? Sert au retour d'arrière-plan.
    ping: code => Promise.race([server(L(code)), new Promise((ok, ko) => setTimeout(() => ko(new Error('slow')), 10000))]),
    async photo(code, id) {
      const d = await getDoc(sub(code, 'photos', id));
      return d.exists() ? URL.createObjectURL(new Blob([d.data().data.toUint8Array()], { type: 'image/jpeg' })) : null;
    },
    async deleteLobby(code) {
      if (needNet()) throw off();
      let msgs = [];
      try { msgs = rows(await getDocs(all(code, 'messages'))); } catch {}
      await inBatches([
        ...current.drinks.map(d => sub(code, 'drinks', d.id)),
        ...current.foods.map(f => sub(code, 'foods', f.id)),
        ...msgs.flatMap(m => messageRefs(code, m)),
        ...raw.members.map(m => sub(code, 'members', m.id)),
      ]);
      await deleteDoc(L(code));
    },
    // Profils et amis, en dehors des soirées. Tout échoue proprement si les règles publiées sont anciennes.
    social: socialOf(db, uid),
    account: accountOf(db, uid, getAuth(app)),
  };
}

// Hors réseau, une écriture attend sans fin : ici on préfère le dire.
const soon = p => (navigator.onLine ? Promise.race([p, new Promise((ok, ko) => setTimeout(() => ko(new Error('unavailable')), 12000))]) : Promise.reject(Object.assign(new Error('unavailable'), { code: 'unavailable' })));

// Google rattaché à l'identité anonyme : même identifiant, donc mêmes soirées, mêmes amis.
function accountOf(db, uid, auth) {
  const B = doc(db, 'users', uid, 'private', 'backup'), GOOGLE = 'google.com';
  let cred;
  return {
    user() { const g = auth.currentUser?.providerData.find(p => p.providerId === GOOGLE); return g ? { email: g.email } : null; },
    async connect() {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try { await linkWithPopup(auth.currentUser, p); return 'linked'; } catch (e) {
        cred = e.code === 'auth/credential-already-in-use' && GoogleAuthProvider.credentialFromError(e);
        if (cred) return 'exists';
        throw e;
      }
    },
    // Ce qui a été noté sous l'ancienne identité doit partir avant d'en changer.
    async change() { await soon(waitForPendingWrites(db)); await signInWithCredential(auth, cred); },
    async leave() { await soon(waitForPendingWrites(db)); await signOut(auth); },
    async forget() { await soon(deleteDoc(B)); await unlink(auth.currentUser, GOOGLE); },
    async load() { if (!navigator.onLine) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); const d = await getDocFromServer(B); return d.exists() ? d.data().json : null; },
    save: json => soon(setDoc(B, { json, at: Timestamp.now() })),
  };
}

function socialOf(db, uid) {
  const U = u => doc(db, 'users', u), S = u => doc(db, 'users', u, 'stats', 'all'), A = (to, by) => doc(db, 'users', to, 'asks', by);
  // I : invitation à une soirée, rangée chez l'invité. N : « je suis en soirée », lisible des amis.
  const I = (to, by) => doc(db, 'users', to, 'invites', by), N = u => doc(db, 'users', u, 'live', 'now');
  const need = () => { if (!navigator.onLine) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); };
  return {
    // ---- inviter ses amis, et dire qu'on est en soirée ----
    watchInvites: (cb, fail) => onSnapshot(query(collection(db, 'users', uid, 'invites'), orderBy('at', 'desc'), limit(40)), q => cb(rows(q)), fail),
    invite: (u, { name, code, party }) => soon(setDoc(I(u, uid), { name, code, party, at: Timestamp.now() })),
    // L'invité écarte l'invitation, ou celui qui l'a envoyée la retire.
    unInvite: (u, mine) => soon(deleteDoc(mine ? I(u, uid) : I(uid, u))),
    setLive: x => soon(x ? setDoc(N(uid), { code: x.code, party: x.party, at: Timestamp.fromMillis(x.at) }) : deleteDoc(N(uid))),
    async liveOf(u) { need(); const d = await getDocFromServer(N(u)); return d.exists() ? { ...d.data(), at: ms(d.data().at) } : null; },
    watch: (cb, fail) => onSnapshot(query(collection(db, 'users', uid, 'asks'), orderBy('at', 'desc'), limit(100)), q => cb(rows(q)), fail),
    async card(u) { if (!navigator.onLine) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); const d = await getDocFromServer(U(u)); return d.exists() ? { name: d.data().name, pic: d.data().pic ? toUrl(d.data().pic) : undefined } : null; },
    async stats(u) { if (!navigator.onLine) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); const d = await getDocFromServer(S(u)); return d.exists() ? d.data().json : null; },
    save({ name, pic }, json) {
      const b = writeBatch(db), at = Timestamp.now();
      b.set(U(uid), { name, at, ...(pic ? { pic: toBytes(pic) } : {}) });
      b.set(S(uid), { json, at });
      return soon(b.commit());
    },
    ask: (u, name) => soon(setDoc(A(u, uid), { name, at: Timestamp.now() })),
    async asked(u) { if (!navigator.onLine) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); return (await getDocFromServer(A(u, uid))).exists(); },
    drop(u) { const b = writeBatch(db); b.delete(A(u, uid)); b.delete(A(uid, u)); return soon(b.commit()); },
    async wipe(sent) {
      const got = await soon(getDocs(collection(db, 'users', uid, 'asks')));
      const all = [...sent.map(u => A(u, uid)), ...got.docs.map(d => d.ref), S(uid), U(uid)];
      for (let i = 0; i < all.length; i += 400) { const b = writeBatch(db); all.slice(i, i + 400).forEach(r => b.delete(r)); await soon(b.commit()); }
    },
  };
}
