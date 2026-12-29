// Mode solo : tout reste dans ce navigateur. Même interface que store-firebase.js.
import { newCode, newId } from './logic.js';

const KEY = 'ep2_local';
let mem = {};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return mem; } };
const subs = new Set();
const write = db => {
  mem = db;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
  subs.forEach(f => f());
};
addEventListener('storage', e => { if (e.key === KEY) subs.forEach(f => f()); });

const edit = (code, fn) => {
  const db = read();
  if (!db[code]) throw new Error('not-found');
  fn(db[code]);
  write(db);
};

export async function open() {
  let uid = 'solo';
  try { uid = sessionStorage.getItem('ep2_uid') || uid; } catch {}
  return {
    live: false,
    uid,
    async createLobby(name, pseudo) {
      const code = newCode(), db = read(), now = Date.now();
      db[code] = {
        lobby: { name, owner: uid, at: now },
        members: { [uid]: { name: pseudo, by: uid, at: now } },
        drinks: {},
      };
      write(db);
      return code;
    },
    async joinLobby(code, pseudo) {
      edit(code, l => { l.members[uid] ??= { name: pseudo, by: uid, at: Date.now() }; });
    },
    watch(code, cb) {
      const f = () => {
        const l = read()[code];
        cb(l ? {
          lobby: l.lobby,
          members: Object.entries(l.members).map(([id, m]) => ({ id, ...m })),
          drinks: Object.entries(l.drinks).map(([id, d]) => ({ id, ...d })),
        } : { gone: true });
      };
      subs.add(f);
      f();
      return () => subs.delete(f);
    },
    addGuest(code, name) {
      const id = 'g_' + newId();
      edit(code, l => { l.members[id] = { name, by: uid, at: Date.now() }; });
      return id;
    },
    rename(code, id, name) { edit(code, l => { l.members[id].name = name; }); },
    removeMember(code, id) {
      edit(code, l => {
        delete l.members[id];
        for (const [k, d] of Object.entries(l.drinks)) if (d.m === id) delete l.drinks[k];
      });
    },
    addDrink(code, m, d) {
      const id = newId();
      edit(code, l => { l.drinks[id] = { m, by: uid, ...d, at: Date.now() }; });
      return id;
    },
    deleteDrink(code, id) { edit(code, l => { delete l.drinks[id]; }); },
    async deleteLobby(code) { const db = read(); delete db[code]; write(db); },
  };
}
