// Mode partagé : Firestore + connexion anonyme.
import {
  initializeApp, getAuth, onAuthStateChanged, signInAnonymously,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, setDoc, updateDoc, deleteDoc, getDocFromServer, onSnapshot, writeBatch, Timestamp,
} from './vendor-firebase.js';
import { newCode } from './logic.js';

const ms = t => (t?.toMillis ? t.toMillis() : 0);
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data(), at: ms(d.data().at) }));

const signIn = app => new Promise((ok, ko) => {
  const auth = getAuth(app);
  const stop = onAuthStateChanged(auth, u => {
    if (u) { stop(); ok(u.uid); } else signInAnonymously(auth).catch(ko);
  }, ko);
});

// onError reçoit les refus qui arrivent après coup (les ajouts partent en arrière-plan).
export async function open(config, onError, testUid) {
  const app = initializeApp(config);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const uid = testUid || await signIn(app);

  const L = code => doc(db, 'lobbies', code);
  const M = (code, id) => doc(db, 'lobbies', code, 'members', id);
  const D = (code, id) => doc(db, 'lobbies', code, 'drinks', id);
  const members = code => collection(db, 'lobbies', code, 'members');
  const drinks = code => collection(db, 'lobbies', code, 'drinks');
  const now = () => Timestamp.now();
  // Hors connexion, ces promesses attendent le retour du réseau : on ne les attend jamais.
  const bg = p => { p.catch(onError); };

  let current = { code: null, members: [], drinks: [] };

  return {
    live: true,
    uid,
    async createLobby(name, pseudo) {
      const code = newCode();
      await setDoc(L(code), { name, owner: uid, at: now() });
      await setDoc(M(code, uid), { name: pseudo, by: uid, at: now() });
      return code;
    },
    async joinLobby(code, pseudo) {
      if (!(await getDocFromServer(L(code))).exists()) throw new Error('not-found');
      if (!(await getDocFromServer(M(code, uid))).exists())
        await setDoc(M(code, uid), { name: pseudo, by: uid, at: now() });
    },
    watch(code, cb) {
      const s = { lobby: null, members: null, drinks: null };
      const emit = () => {
        if (!s.lobby || !s.members || !s.drinks) return;
        current = { code, members: s.members, drinks: s.drinks };
        cb({ ...s });
      };
      const stops = [
        onSnapshot(L(code), d => {
          if (d.exists()) { s.lobby = { ...d.data(), at: ms(d.data().at) }; emit(); }
          else if (!d.metadata.fromCache) cb({ gone: true });
        }, onError),
        onSnapshot(members(code), q => { s.members = rows(q); emit(); }, onError),
        onSnapshot(drinks(code), q => { s.drinks = rows(q); emit(); }, onError),
      ];
      return () => stops.forEach(f => f());
    },
    addGuest(code, name) {
      const ref = doc(members(code));
      bg(setDoc(ref, { name, by: uid, at: now() }));
      return ref.id;
    },
    rename(code, id, name) { bg(updateDoc(M(code, id), { name })); },
    removeMember(code, id) {
      const b = writeBatch(db);
      current.drinks.filter(d => d.m === id).slice(0, 450).forEach(d => b.delete(D(code, d.id)));
      b.delete(M(code, id));
      bg(b.commit());
    },
    addDrink(code, m, d) {
      const ref = doc(drinks(code));
      bg(setDoc(ref, { m, by: uid, name: d.name, vol: d.vol, abv: d.abv, at: now() }));
      return ref.id;
    },
    deleteDrink(code, id) { bg(deleteDoc(D(code, id))); },
    async deleteLobby(code) {
      const refs = [...current.drinks.map(d => D(code, d.id)), ...current.members.map(m => M(code, m.id))];
      for (let i = 0; i < refs.length; i += 400) {
        const b = writeBatch(db);
        refs.slice(i, i + 400).forEach(r => b.delete(r));
        await b.commit();
      }
      await deleteDoc(L(code));
    },
  };
}
