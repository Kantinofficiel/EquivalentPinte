// Mode partagé : Firestore + connexion anonyme.
import {
  initializeApp, getAuth, onAuthStateChanged, signInAnonymously,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, setDoc, updateDoc, deleteDoc, getDoc, getDocs, getDocFromServer, onSnapshot, writeBatch,
  query, orderBy, limit, deleteField, Timestamp, Bytes,
} from './vendor-firebase.js';
import { newCode } from './logic.js';

const ms = t => (t?.toMillis ? t.toMillis() : 0);
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data(), at: ms(d.data().at) }));
const JPEG = 'data:image/jpeg;base64,';
const toBytes = url => Bytes.fromBase64String(url.split(',')[1]);
const toUrl = bytes => JPEG + bytes.toBase64();

// Forme des champs facultatifs (soirée, profil) dans la base. null = champ à effacer.
const pack = info => Object.fromEntries(Object.entries(info).map(([k, v]) => [k,
  v == null ? deleteField() : k === 'start' ? Timestamp.fromMillis(v) : k === 'logo' || k === 'pic' ? toBytes(v) : v]));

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
  const sub = (code, kind, id) => doc(db, 'lobbies', code, kind, id);
  const all = (code, kind) => collection(db, 'lobbies', code, kind);
  const now = () => Timestamp.now();
  // Hors connexion, ces promesses attendent le retour du réseau : on ne les attend jamais.
  const bg = p => { p.catch(onError); };
  const inBatches = async refs => {
    for (let i = 0; i < refs.length; i += 400) {
      const b = writeBatch(db);
      refs.slice(i, i + 400).forEach(r => b.delete(r));
      await b.commit();
    }
  };
  const messageRefs = (code, m) => [sub(code, 'messages', m.id), ...(m.photo ? [sub(code, 'photos', m.id)] : [])];

  let current = { members: [], drinks: [], foods: [], messages: [] };

  return {
    live: true,
    uid,
    async createLobby({ name, ...more }, pseudo) {
      const code = newCode();
      await setDoc(L(code), { name, owner: uid, at: now() });
      await setDoc(sub(code, 'members', uid), { name: pseudo, by: uid, at: now() });
      // À part : si les règles publiées sont anciennes, la soirée existe quand même.
      const extra = Object.fromEntries(Object.entries(more).filter(([, v]) => v != null));
      if (Object.keys(extra).length) bg(updateDoc(L(code), pack(extra)));
      return code;
    },
    updateLobby(code, info) { bg(updateDoc(L(code), pack(info))); },
    async joinLobby(code, pseudo) {
      if (!(await getDocFromServer(L(code))).exists()) throw new Error('not-found');
      if (!(await getDocFromServer(sub(code, 'members', uid))).exists())
        await setDoc(sub(code, 'members', uid), { name: pseudo, by: uid, at: now() });
    },
    watch(code, cb) {
      const s = { lobby: null, members: null, drinks: null, foods: null, messages: null };
      const emit = () => {
        if (!s.lobby || !s.members || !s.drinks) return;
        current = { members: s.members, drinks: s.drinks, foods: s.foods || [], messages: s.messages || [] };
        cb({ ...s, ...current, loaded: !!s.messages });
      };
      const stops = [
        onSnapshot(L(code), d => {
          if (d.exists()) {
            const x = d.data();
            s.lobby = { ...x, at: ms(x.at), start: x.start ? ms(x.start) : undefined, logo: x.logo ? toUrl(x.logo) : undefined };
            emit();
          } else if (!d.metadata.fromCache) cb({ gone: true });
        }, onError),
        onSnapshot(all(code, 'members'), q => { s.members = rows(q).map(m => m.pic ? { ...m, pic: toUrl(m.pic) } : m); emit(); }, onError),
        onSnapshot(all(code, 'drinks'), q => { s.drinks = rows(q); emit(); }, onError),
        onSnapshot(all(code, 'foods'), q => { s.foods = rows(q); emit(); }, () => { s.oldRules = true; emit(); }),
        onSnapshot(query(all(code, 'messages'), orderBy('at', 'desc'), limit(500)), q => { s.messages = rows(q); emit(); },
          () => { s.oldRules = true; emit(); }),
      ];
      return () => stops.forEach(f => f());
    },
    addGuest(code, name) {
      const ref = doc(all(code, 'members'));
      bg(setDoc(ref, { name, by: uid, at: now() }));
      return ref.id;
    },
    setMember(code, id, change) { bg(updateDoc(sub(code, 'members', id), pack(change))); },
    removeMember(code, id) {
      bg(inBatches([
        ...current.drinks.filter(d => d.m === id).map(d => sub(code, 'drinks', d.id)),
        ...current.foods.filter(f => f.m === id).map(f => sub(code, 'foods', f.id)),
        ...current.messages.filter(m => m.by === id).flatMap(m => messageRefs(code, m)),
      ]).then(() => deleteDoc(sub(code, 'members', id))));
    },
    // back : { id, at } pour remettre un verre supprimé à sa place.
    addDrink(code, m, d, back) {
      const ref = back ? sub(code, 'drinks', back.id) : doc(all(code, 'drinks'));
      bg(setDoc(ref, { m, by: uid, name: d.name, vol: d.vol, abv: d.abv, at: back ? Timestamp.fromMillis(back.at) : now() }));
      return ref.id;
    },
    setDrink(code, id, { at }) { bg(updateDoc(sub(code, 'drinks', id), { at: Timestamp.fromMillis(at) })); },
    deleteDrink(code, id) { bg(deleteDoc(sub(code, 'drinks', id))); },
    addFood(code, m, f, back) {
      const ref = back ? sub(code, 'foods', back.id) : doc(all(code, 'foods'));
      bg(setDoc(ref, { m, by: uid, name: f.name, size: f.size, icon: f.icon, at: back ? Timestamp.fromMillis(back.at) : now() }));
      return ref.id;
    },
    setFood(code, id, { at }) { bg(updateDoc(sub(code, 'foods', id), { at: Timestamp.fromMillis(at) })); },
    deleteFood(code, id) { bg(deleteDoc(sub(code, 'foods', id))); },
    async addMessage(code, { text, on, photo }) {
      const ref = doc(all(code, 'messages')), at = now();
      const b = writeBatch(db);
      b.set(ref, { by: uid, text, photo: !!photo, at, ...(on ? { on } : {}) });
      if (photo) b.set(sub(code, 'photos', ref.id), { by: uid, data: toBytes(photo), at });
      bg(b.commit());
    },
    deleteMessage(code, id, photo) { bg(inBatches(messageRefs(code, { id, photo }))); },
    async photo(code, id) {
      const d = await getDoc(sub(code, 'photos', id));
      return d.exists() ? URL.createObjectURL(new Blob([d.data().data.toUint8Array()], { type: 'image/jpeg' })) : null;
    },
    async deleteLobby(code) {
      let msgs = [];
      try { msgs = rows(await getDocs(all(code, 'messages'))); } catch {}
      await inBatches([
        ...current.drinks.map(d => sub(code, 'drinks', d.id)),
        ...current.foods.map(f => sub(code, 'foods', f.id)),
        ...msgs.flatMap(m => messageRefs(code, m)),
        ...current.members.map(m => sub(code, 'members', m.id)),
      ]);
      await deleteDoc(L(code));
    },
  };
}
