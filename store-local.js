// Mode solo : tout reste dans ce navigateur. Même interface que store-firebase.js.
import { newCode, newId, unite } from './logic.js';

const KEY = 'ep2_local';
let mem = {};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || mem; } catch { return mem; } };
const subs = new Set();
const write = db => {
  mem = db;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { if (e.name === 'QuotaExceededError') throw new Error('full'); }
  subs.forEach(f => f());
};
addEventListener('storage', e => { if (e.key === KEY) subs.forEach(f => f()); });

const edit = (code, fn) => {
  const db = structuredClone(read());
  if (!db[code]) throw new Error('not-found');
  fn(db[code]);
  write(db);
};
const list = o => Object.entries(o || {}).map(([id, x]) => ({ id, ...x }));
const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));

export async function open() {
  let uid = 'solo';
  try { uid = sessionStorage.getItem('ep2_uid') || uid; } catch {}
  const view = l => unite({ lobby: l.lobby, members: list(l.members), drinks: list(l.drinks), foods: list(l.foods), messages: list(l.messages) }, uid);
  // Un ajout pour mon profil suivi ailleurs se range sous ce téléphone.
  const own = (l, m) => (m === view(l).self ? uid : m);
  return {
    live: false,
    uid,
    async createLobby(info, pseudo) {
      const code = newCode(), db = structuredClone(read()), now = Date.now();
      db[code] = {
        lobby: { ...tidy(info), owner: uid, at: now },
        members: { [uid]: { name: pseudo, by: uid, at: now } },
        drinks: {}, foods: {}, messages: {}, photos: {},
      };
      write(db);
      return code;
    },
    updateLobby(code, info) { edit(code, l => { l.lobby = tidy({ ...l.lobby, ...info }); }); },
    async setEnd(code, end) { edit(code, l => { l.lobby = tidy({ ...l.lobby, end }); }); },
    async state(code) { const l = read()[code]; return l ? { end: l.lobby.end, own: l.lobby.owner === uid } : { gone: true }; },
    async lastAt(code) { const l = read()[code]; return Math.max(0, ...['drinks', 'foods', 'messages'].flatMap(k => list(l?.[k]).filter(x => !['duel', 'geo', 'home'].includes(x.on)).map(x => x.at))); },
    async joinLobby(code, pseudo) {
      edit(code, l => { l.members[uid] ??= { name: pseudo, by: uid, at: Date.now() }; });
    },
    async peek(code) {
      const l = read()[code];
      if (!l) throw new Error('not-found');
      return { closed: !!l.lobby.end, inside: !!l.members[uid], members: view(l).members };
    },
    async link(code, to, name) { edit(code, l => { l.members[uid] = { ...(l.members[uid] || { name, by: uid, at: Date.now() }), of: to }; }); },
    async member(code, id) { const m = read()[code]?.members[id]; return m ? { name: m.name, pic: m.pic } : null; },
    async crew(code) { return list(read()[code]?.members); },
    async mine(code, id) { const l = read()[code] || {}; return { drinks: list(l.drinks).filter(d => d.m === id), foods: list(l.foods).filter(f => f.m === id), members: list(l.members) }; },
    unlink(code, id) { edit(code, l => { delete l.members[id].of; }); },
    watch(code, cb) {
      const f = () => {
        const l = read()[code];
        cb(l ? { ...view(l), loaded: true } : { gone: true });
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
    setMember(code, id, change) { edit(code, l => { l.members[id] = tidy({ ...l.members[id], ...change }); }); },
    pushMember(code, id, change) { if (read()[code]?.members[id]) this.setMember(code, id, change); },
    removeMember(code, id) {
      edit(code, l => {
        const v = view(l), out = new Set([id, ...(v.members.find(m => m.id === id)?.links || [])]);
        for (const k of out) delete l.members[k];
        for (const [k, d] of Object.entries(l.drinks)) if (out.has(d.m)) delete l.drinks[k];
        for (const [k, f] of Object.entries(l.foods || {})) if (out.has(f.m)) delete l.foods[k];
        for (const [k, m] of Object.entries(l.messages || {})) if (out.has(m.by)) { delete l.messages[k]; delete l.photos[k]; }
      });
    },
    // back : { id, at } pour remettre un verre supprimé à sa place.
    addDrink(code, m, d, back) {
      const id = back?.id || newId();
      edit(code, l => { l.drinks[id] = { m: own(l, m), by: uid, name: d.name, vol: d.vol, abv: d.abv, at: back?.at || Date.now() }; });
      return id;
    },
    replaceDrink(code, old, m, d, { id, at }) {
      edit(code, l => { delete l.drinks[old]; l.drinks[id] = { m: own(l, m), by: uid, name: d.name, vol: d.vol, abv: d.abv, at }; });
    },
    setDrink(code, id, change) { edit(code, l => { Object.assign(l.drinks[id], change); }); },
    deleteDrink(code, id) { edit(code, l => { delete l.drinks[id]; }); },
    addFood(code, m, f, back) {
      const id = back?.id || newId();
      edit(code, l => { (l.foods ??= {})[id] = { m: own(l, m), by: uid, name: f.name, size: f.size, icon: f.icon, at: back?.at || Date.now() }; });
      return id;
    },
    setFood(code, id, change) { edit(code, l => { Object.assign(l.foods[id], change); }); },
    deleteFood(code, id) { edit(code, l => { delete l.foods[id]; }); },
    async addMessage(code, { text, on, photo, drop }) {
      const id = newId();
      edit(code, l => {
        (l.messages ??= {})[id] = tidy({ by: uid, text, on, photo: !!photo, at: Date.now() });
        if (photo) (l.photos ??= {})[id] = photo;
        if (drop) delete l.messages[drop];
      });
      return id;
    },
    deleteMessage(code, id) { edit(code, l => { delete l.messages[id]; delete l.photos?.[id]; }); },
    async photo(code, id) { return read()[code]?.photos?.[id] || null; },
    async deleteLobby(code) { const db = structuredClone(read()); delete db[code]; write(db); },
    social: socialOf(uid),
  };
}

// Mêmes droits que firestore.rules : la carte pour tous, les chiffres entre amis.
const SOCIAL = 'ep2_social';
function socialOf(uid) {
  const read = () => { try { return JSON.parse(localStorage.getItem(SOCIAL)) || {}; } catch { return {}; } };
  const subs = new Set();
  const edit = fn => { const d = read(); fn(d); localStorage.setItem(SOCIAL, JSON.stringify(d)); subs.forEach(f => f()); };
  addEventListener('storage', e => { if (e.key === SOCIAL) subs.forEach(f => f()); });
  const no = () => { throw new Error('permission-denied'); };
  return {
    watch(cb) {
      const f = () => cb(list(read()[uid]?.asks).sort((a, b) => b.at - a.at));
      subs.add(f);
      f();
      return () => subs.delete(f);
    },
    // Invitations à une soirée, rangées chez l'invité, et « je suis en soirée » lisible des amis.
    watchInvites(cb) {
      const f = () => cb(list(read()[uid]?.invites).sort((a, b) => b.at - a.at));
      subs.add(f);
      f();
      return () => subs.delete(f);
    },
    async invite(u, { name, code, party }) { edit(d => { if (!d[u] || !d[uid] || u === uid || !(d[u].asks[uid] && d[uid].asks[u])) no(); (d[u].invites ||= {})[uid] = { name, code, party, at: Date.now() }; }); },
    async unInvite(u, mine) { edit(d => { if (mine) delete d[u]?.invites?.[uid]; else delete d[uid]?.invites?.[u]; }); },
    async setLive(x) { edit(d => { if (!d[uid]) no(); if (x) d[uid].live = { code: x.code, party: x.party, at: x.at }; else delete d[uid].live; }); },
    async liveOf(u) { const d = read(); if (u !== uid && !(d[u]?.asks[uid] && d[uid]?.asks[u])) no(); return d[u]?.live ?? null; },
    async card(u) { const x = read()[u]; return x ? { name: x.name, pic: x.pic } : null; },
    async stats(u) { const d = read(); if (u !== uid && !(d[u]?.asks[uid] && d[uid]?.asks[u])) no(); return d[u]?.json ?? null; },
    async save({ name, pic }, json) { edit(d => { d[uid] = { asks: {}, invites: {}, ...d[uid], name, pic, json }; }); },
    async ask(u, name) { edit(d => { if (!d[u] || !d[uid] || u === uid) no(); d[u].asks[uid] = { name, at: Date.now() }; }); },
    async asked(u) { return !!read()[u]?.asks[uid]; },
    async drop(u) { edit(d => { delete d[u]?.asks[uid]; delete d[uid]?.asks[u]; }); },
    async wipe() { edit(d => { delete d[uid]; for (const x of Object.values(d)) { delete x.asks[uid]; delete x.invites?.[uid]; } }); },
  };
}
