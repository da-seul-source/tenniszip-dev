/* tenniszip 공통 데이터 창구.
   화면 코드는 "일정 저장해 줘"만 부르고, 실제로 어디에 두는지는 여기만 안다.
   - 이 기기(device): 로그인 안 한 사람. localStorage 한 칸(tc-local)에 { profile, events }. 서버로 안 보낸다
   - 클라우드(cloud): 로그인한 사람. Firestore users/{uid}/events (지난 일정은 아래 '지난 일정' 참고)
   - 공유 일정(courts/{id}): 참석자(members) 모두가 같이 보고 고치는 일정. 나만 보는 메모는 users/{uid}/notes/{id}
   나중에 서버(API)를 붙이면 이 파일 안쪽만 바꾸면 된다 */
import { collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, getDocs, getDoc, getDocFromCache, query, where, increment, arrayUnion, arrayRemove, deleteField } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-firestore.js";
import { db } from "./firebase.js?v=0f09f28d";

/* ── 이 기기 저장 ── */
const LKEY = "tc-local", OKKEY = "tc-local-ok";
let local = { profile: null, events: {} };
function load() {
  let x = null;
  try { x = JSON.parse(localStorage.getItem(LKEY) || "null"); } catch (e) {}
  local = x && typeof x === "object" ? x : { profile: null, events: {} };
  if (!local.events || typeof local.events !== "object") local.events = {};
}
function save() { try { localStorage.setItem(LKEY, JSON.stringify(local)); return true; } catch (e) { return false; } }
export const device = {
  load,
  count: () => Object.keys(local.events).length,
  items: () => Object.keys(local.events).map(id => ({ id: id, data: JSON.parse(JSON.stringify(local.events[id])) })),
  profile: () => local.profile || null,
  setProfile(p) { local.profile = p; return save(); },
  /* '로그인 없이 써 보기'를 고른 적 있는지 */
  ok() { try { return localStorage.getItem(OKKEY) === "1"; } catch (e) { return false; } },
  markOk() { try { localStorage.setItem(OKKEY, "1"); } catch (e) {} },
  clear(forgetOk) {
    try { localStorage.removeItem(LKEY); if (forgetOk) localStorage.removeItem(OKKEY); } catch (e) {}
    local = { profile: null, events: {} };
  }
};

/* ── 지금 어디에 쓰는지 + 바뀔 때 알려 주기 ──
   listener(docs, meta): docs = [{ id, data, shared }], meta = { pending: 서버에 아직 안 올라감, fromServer: 서버에서 받은 것, local: 이 기기 } */
let mode = "device", col = null, unsubs = [], listener = null, ME_UID = "";
let parts = null;                 // 클라우드: 내 일정 / 공유 일정 / 메모 스냅샷
const SHARED = new Set();         // 지금 보이는 공유 일정 id
export function isCloud() { return mode === "cloud"; }
export function isShared(id) { return SHARED.has(id); }
export function unwatch() { unsubs.forEach(u => u()); unsubs = []; listener = null; parts = null; past = null; SHARED.clear(); }
function emitDevice() { if (listener) listener(device.items(), { pending: false, fromServer: false, local: true }); }
export function watchDevice(cb) {
  unwatch(); mode = "device"; col = null; listener = cb; load(); emitDevice();
}
function emitCloud() {
  if (!listener || !parts || !parts.ev || !parts.ct || !parts.nt) return;
  const notes = {};
  parts.nt.docs.forEach(d => { notes[d.id] = d.data(); });
  SHARED.clear();
  const mine = pastDocs();
  parts.ev.docs.forEach(d => mine.set(d.id, d.data()));
  const docs = [...mine].map(([id, data]) => ({ id: id, data: data, shared: false }));
  DATES.clear(); mine.forEach((d, id) => DATES.set(id, d.date || ""));
  parts.ct.docs.forEach(d => {
    SHARED.add(d.id);
    docs.push({ id: d.id, data: Object.assign({}, d.data(), { memo: (notes[d.id] && notes[d.id].memo) || "" }), shared: true });
  });
  const all = [parts.ev, parts.ct, parts.nt];
  listener(docs, {
    pending: all.concat(past.lists.map(l => l.snap)).some(x => x && x.metadata.hasPendingWrites),
    fromServer: all.every(x => !x.metadata.fromCache) && pastReady(), local: false
  });
}

/* ── 지난 일정: 서버에서 매번 다 읽지 않는다 (읽은 만큼 돈·한도가 든다) ──
   열 때 서버에서 읽는 건 '지난 2주가 시작되는 달'의 1일부터 앞으로. 그보다 옛날 일정은 이 기기에 적어 둔 걸(tc-past-{uid}) 쓴다.
   일정을 쓸 때마다 users/{uid}.evRev 의 그 달 번호를 1 올려서, 다른 기기에서 옛날 일정을 고쳤으면 번호가 달라진 달만 다시 읽는다.
   적어 둔 게 없거나 전부 읽은 지 오래됐으면(FULL_EVERY) 전부 한 번 읽는다.
   적어 둔 것(rec): { hi: 이 달 전까지 다 있음, at: 전부 읽은 때, rev: { 달: 번호 }, ev: { id: 일정 } } */
/* 예전 버전 기기는 달 번호를 안 올린다. 모두 새 버전이 될 때까지(2027-02-01 전)는 하루 한 번, 그 뒤로는 일주일에 한 번 전부 맞춘다 */
const MIXED = Date.now() < Date.UTC(2027, 1, 1), FULL_EVERY = MIXED ? 864e5 : 7 * 864e5, MANY = 4;
const DATES = new Map();          // 지금 보이는 내 일정의 날짜 (고치기 전 달을 알려고)
let past = null;                  // { hi, rec, rev: 서버의 달 번호(받기 전엔 null), lists: [{ m: 달("" 이면 옛날 것 전부), snap, ready }] }
const monthOf = date => String(date || "").slice(0, 7);
const pastKey = uid => "tc-past-" + uid;
function firstMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - 14 * 864e5)).slice(0, 7);
}
function nextMonth(m) { const y = +m.slice(0, 4), n = +m.slice(5, 7); return n === 12 ? (y + 1) + "-01" : y + "-" + String(n + 1).padStart(2, "0"); }
function readRec(uid) {
  try {
    const r = JSON.parse(localStorage.getItem(pastKey(uid)) || "null");
    return r && r.hi && r.rev && r.ev && r.hi <= past.hi && Date.now() - r.at < FULL_EVERY ? r : null;
  } catch (e) { return null; }
}
function saveRec() {
  try { localStorage.setItem(pastKey(ME_UID), JSON.stringify(past.rec)); }
  catch (e) { try { localStorage.removeItem(pastKey(ME_UID)); } catch (x) {} }   // 자리가 없으면 안 적어 두고 다음에 다시 읽는다
}
/* 로그아웃·탈퇴: 이 기기에 적어 둔 지난 일정을 지운다 */
export function forgetPast() {
  try { Object.keys(localStorage).filter(k => k.startsWith("tc-past-")).forEach(k => localStorage.removeItem(k)); } catch (e) {}
}
/* 옛날 달 하나(m) 또는 전부("")를 서버와 맞춰 놓고 지켜본다 */
function openPast(m) {
  if (past.lists.some(l => l.m === "" || l.m === m)) return;
  const l = { m: m, snap: null, ready: false }, now = past;
  past.lists.push(l);
  const w = m ? [where("date", ">=", m), where("date", "<", nextMonth(m))] : [where("date", "<", past.hi)];
  unsubs.push(onSnapshot(query(col, ...w), { includeMetadataChanges: true }, snap => {
    if (past !== now) return;
    l.snap = snap; if (!snap.metadata.fromCache) l.ready = true;
    settlePast(); emitCloud();
  }, onError));
}
/* 정산 화면을 열 때: 예전 버전 기기가 섞여 있는 동안은 지난 일정까지 서버와 맞춰서 금액이 어긋나지 않게 */
export function freshPast() { if (MIXED && mode === "cloud" && past) openPast(""); }
/* 서버의 달 번호를 받으면: 적어 둔 것과 번호가 다른 달만 다시 읽는다 */
function checkPast() {
  const rec = past.rec, old = new Set();
  if (!rec) return;
  for (let m = rec.hi; m < past.hi; m = nextMonth(m)) if (!(m in rec.rev)) old.add(m);
  Object.keys(past.rev).forEach(m => { if (m < past.hi && (rec.rev[m] || 0) !== past.rev[m]) old.add(m); });
  if (old.size > MANY) openPast(""); else old.forEach(openPast);
}
/* 서버에서 받은 달을 번호와 함께 적어 둔다 */
function settlePast() {
  if (!past.rev) return;
  let hit = false;
  past.lists.forEach(l => {
    if (!l.ready || l.snap.metadata.hasPendingWrites || l.snap.metadata.fromCache) return;
    hit = true;
    if (!l.m) {
      past.rec = { hi: past.hi, at: Date.now(), rev: {}, ev: {} };
      Object.keys(past.rev).forEach(m => { if (m < past.hi) past.rec.rev[m] = past.rev[m]; });
    } else if (past.rec) {
      Object.keys(past.rec.ev).forEach(id => { if (monthOf(past.rec.ev[id].date) === l.m) delete past.rec.ev[id]; });
      past.rec.rev[l.m] = past.rev[l.m] || 0;
    } else return;
    l.snap.docs.forEach(d => { past.rec.ev[d.id] = d.data(); });
  });
  if (!hit || !past.rec) return;
  while (past.rec.hi < past.hi && past.rec.hi in past.rec.rev) past.rec.hi = nextMonth(past.rec.hi);
  saveRec();
}
/* 옛날 일정: 적어 둔 것 + 지금 지켜보는 달 (서버에서 받은 달은 받은 것만) */
function pastDocs() {
  const out = new Map(), live = past.lists.filter(l => l.ready);
  if (past.rec) Object.keys(past.rec.ev).forEach(id => {
    const d = past.rec.ev[id];
    if (!live.some(l => !l.m || l.m === monthOf(d.date))) out.set(id, JSON.parse(JSON.stringify(d)));
  });
  past.lists.forEach(l => { if (l.snap) l.snap.docs.forEach(d => out.set(d.id, d.data())); });
  return out;
}
function pastReady() { return !!past.rev && past.lists.every(l => l.ready) && (!!past.rec || past.lists.length > 0); }
/* 쓰기 전에: 옛날 달이면 지켜보기 시작해서, 고친 게 바로 보이게 */
function touch(dates) {
  const ms = [...new Set(dates.map(monthOf))].filter(m => /^\d{4}-\d{2}$/.test(m));
  if (past) ms.forEach(m => { if (m < past.hi) openPast(m); });
  return ms;
}
/* 그 달 번호 올리기 (일정 쓰기와 한 묶음으로) */
function bump(b, months) {
  if (!months.length) return;
  const rev = {}; months.forEach(m => { rev[m] = increment(1); });
  b.set(doc(db, "users", ME_UID), { evRev: rev }, { merge: true });
}
/* 일정이 서버에 아직 있는지 (구글 캘린더에서 지우기 전에 확인). 있는데 안 보였으면 옛날 것을 다시 다 읽는다 */
export async function stillThere(id) {
  if (mode === "device") return !!local.events[id];
  if ((await getDoc(doc(col, id))).exists()) { if (past && !DATES.has(id)) openPast(""); return true; }
  const c = await getCourt(id);
  return !!c && (c.members || []).indexOf(ME_UID) >= 0;
}

let onError = null;
/* onProf: 서버에서 받은 내 프로필(users/{uid}) 을 처음 한 번 알려 준다 (일정보다 먼저) */
export function watchCloud(uid, cb, onErr, onProf) {
  unwatch(); mode = "cloud"; ME_UID = uid; col = collection(db, "users", uid, "events"); listener = cb; onError = onErr;
  parts = { ev: null, ct: null, nt: null };
  past = { hi: firstMonth(), rec: null, rev: null, lists: [] };
  past.rec = readRec(uid);
  const now = past;
  const on = (k, ref) => unsubs.push(onSnapshot(ref, { includeMetadataChanges: true }, snap => { if (parts && past === now) { parts[k] = snap; emitCloud(); } }, onErr));
  on("ev", query(col, where("date", ">=", past.hi)));
  on("ct", query(collection(db, "courts"), where("members", "array-contains", uid)));
  on("nt", collection(db, "users", uid, "notes"));
  if (!past.rec) openPast("");
  unsubs.push(onSnapshot(doc(db, "users", uid), { includeMetadataChanges: true }, snap => {
    if (past !== now || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
    const rev = (snap.exists() && snap.data().evRev) || {}, first = !past.rev;
    if (!first && JSON.stringify(rev) === JSON.stringify(past.rev)) return;
    if (first && onProf) onProf(snap.exists() ? snap.data() : null);
    if (past !== now) return;
    past.rev = rev;
    settlePast(); checkPast(); emitCloud();
  }, onErr));
}
function commitDevice() {
  const ok = save(); emitDevice();
  return ok ? Promise.resolve() : Promise.reject(new Error("이 기기 저장 공간이 부족해요."));
}

/* ── 일정 쓰기 ── (공유 일정이면 courts/{id} 에, 메모만 내 notes 에) */
function courtRef(id) { return doc(db, "courts", id); }
function noteRef(id) { return doc(db, "users", ME_UID, "notes", id); }
export function put(id, data) {
  if (mode === "device") { local.events[id] = data; return commitDevice(); }
  const b = writeBatch(db), ms = touch([DATES.get(id), data.date]);
  b.set(doc(col, id), data); bump(b, ms);
  return b.commit();
}
/* cloudPatch: 서버에만 쓰는 특별한 값(배열에 더하기 등)이 있을 때. 없으면 patch 그대로 */
export function patch(id, p, cloudPatch) {
  if (mode === "device") {
    if (!local.events[id]) return Promise.reject(new Error("일정을 찾지 못했어요."));
    Object.assign(local.events[id], p); return commitDevice();
  }
  if (SHARED.has(id)) {
    const q = Object.assign({}, cloudPatch || p), jobs = [];
    if ("memo" in q) { jobs.push(setDoc(noteRef(id), { memo: q.memo || "" }, { merge: true })); delete q.memo; }
    if (Object.keys(q).length) jobs.push(updateDoc(courtRef(id), q));
    return Promise.all(jobs);
  }
  const b = writeBatch(db), ms = touch([DATES.get(id), p.date]);
  b.update(doc(col, id), cloudPatch || p); bump(b, ms);
  return b.commit();
}
export function remove(id) {
  if (mode === "device") { delete local.events[id]; return commitDevice(); }
  if (SHARED.has(id)) return Promise.all([deleteDoc(courtRef(id)), deleteDoc(noteRef(id))]);
  const b = writeBatch(db), ms = touch([DATES.get(id)]);
  b.delete(doc(col, id)); bump(b, ms);
  return b.commit();
}

/* ── 공유 일정 ── */
/* 내 일정 → 공유 일정 (처음 참여 링크를 만들 때). 같은 id 로 옮기고 링크도 같이 만든다 */
export function shareStart(id, data, memo, code, invite) {
  const b = writeBatch(db);
  b.set(courtRef(id), Object.assign({}, data, { owner: ME_UID, members: [ME_UID] }));
  b.delete(doc(col, id)); bump(b, touch([DATES.get(id), data.date]));
  if (memo) b.set(noteRef(id), { memo: memo });
  b.set(doc(db, "invites", code), Object.assign({}, invite, { cid: id, by: ME_UID }));
  return b.commit();
}
/* 공유 일정의 내 메모 (나만 보임) */
export function setNote(id, memo) { return setDoc(noteRef(id), { memo: memo }, { merge: true }); }
export function makeInvite(code, cid, invite) { return setDoc(doc(db, "invites", code), Object.assign({}, invite, { cid: cid, by: ME_UID })); }
/* 링크 미리보기: 로그인 안 해도 코드만 알면 읽힌다 */
export async function getInvite(code) {
  const s = await getDoc(doc(db, "invites", code));
  return s.exists() ? s.data() : null;
}
/* 공유 일정 하나 읽기. 참석자가 아니면 권한 없음(null) */
export async function getCourt(id) {
  try { const s = await getDoc(courtRef(id)); return s.exists() ? s.data() : null; }
  catch (e) { if (e && /permission/.test(e.code || "")) return null; throw e; }
}
/* 링크로 들어오기: 참석자 목록(계정)에 나를 더한다 */
export function joinCourt(id, code) { return updateDoc(courtRef(id), { members: arrayUnion(ME_UID), joinCode: code }); }
/* 링크로 막 들어온 사람이 자기 참석자 칸을 연결할 때 (아직 목록이 안 왔을 수 있어서 바로 쓴다) */
export function updateCourt(id, p) { return updateDoc(courtRef(id), p); }
/* 나가기 (주최자면 heir 에게 주최자를 넘기고). extra: 참석자 목록 등 같이 고칠 것 */
export function leaveCourt(id, extra, heir) {
  const p = Object.assign({}, extra || {}, { members: arrayRemove(ME_UID), ["unames." + ME_UID]: deleteField() });
  if (heir) p.owner = heir;
  return Promise.all([updateDoc(courtRef(id), p), deleteDoc(noteRef(id)).catch(() => {})]);
}
/* 주최자가 참석자 계정을 뺄 때 */
export function dropMembers(uids) { const p = { members: arrayRemove(...uids) }; uids.forEach(u => { p["unames." + u] = deleteField(); }); return p; }

/* ── 친구 (friends/{작은번호_큰번호}) ── { uids, by 보낸 사람, to 받은 사람, ok 친구가 됐는지, names, genders, photos 구글 프로필 사진, news 친구가 된 걸 알려 줄 사람(보면 비움), at }
   앱을 열 때는 '나에게 온 요청'만 지켜보고(읽는 수를 아끼려고), 전체 목록은 내 정보를 열 때 읽는다 */
function pairRef(a, b) { return doc(db, "friends", a < b ? a + "_" + b : b + "_" + a); }
const noRule = e => /permission/.test(e && e.code || "");
export function watchRequests(cb) {
  unsubs.push(onSnapshot(query(collection(db, "friends"), where("to", "==", ME_UID), where("ok", "==", false)), {},
    snap => cb(snap.docs.map(d => d.data())), () => {}));   // 못 읽어도 일정 쓰는 데는 지장 없게 조용히
}
/* 내 요청이 수락됐거나 누가 내 링크로 친구가 된 것 (아직 안 본 것만) */
export function watchFriendNews(cb) {
  unsubs.push(onSnapshot(query(collection(db, "friends"), where("news", "==", ME_UID)), {}, snap => cb(snap.docs.map(d => d.data())), () => {}));
}
export function seenFriendNews(uid) { return updateDoc(pairRef(ME_UID, uid), { news: "" }); }
export async function listFriends() {
  return (await getDocs(query(collection(db, "friends"), where("uids", "array-contains", ME_UID)))).docs.map(d => d.data());
}
function pairData(me, other, ok) {
  return { uids: [me.uid, other.uid].sort(), by: me.uid, to: other.uid, ok: ok, at: Date.now(),
    names: { [me.uid]: me.name, [other.uid]: other.name }, genders: { [me.uid]: me.gender || "", [other.uid]: other.gender || "" },
    photos: Object.assign({ [me.uid]: me.photo || "" }, other.photo ? { [other.uid]: other.photo } : {}) };
}
/* me·other = { uid, name, gender, photo }. 상대 사진은 친구 링크에 들어 있을 때만 안다 */
export function askFriend(me, other) { return setDoc(pairRef(me.uid, other.uid), pairData(me, other, false)); }
export function acceptFriend(me, uid) { return updateDoc(pairRef(me.uid, uid), { ok: true, at: Date.now(), news: uid, ["names." + me.uid]: me.name, ["genders." + me.uid]: me.gender || "", ["photos." + me.uid]: me.photo || "" }); }
export function dropFriend(uid) { return deleteDoc(pairRef(ME_UID, uid)); }
export async function getFriend(uid) { const s = await getDoc(pairRef(ME_UID, uid)); return s.exists() ? s.data() : null; }
export function makeFriendInvite(code, me, exp) { return setDoc(doc(db, "friendInvites", code), { by: me.uid, from: me.name, gender: me.gender || "", photo: me.photo || "", exp: exp }); }
export async function getFriendInvite(code) { const s = await getDoc(doc(db, "friendInvites", code)); return s.exists() ? s.data() : null; }
/* 친구 링크로 바로 친구 되기. 이미 요청이 오갔으면 그 문서를 친구로 바꾼다 */
export async function linkFriend(me, inv, code) {
  const had = await getFriend(inv.by);
  if (had && had.ok) return;
  if (had && had.to === me.uid) return acceptFriend(me, inv.by);
  if (had) return updateDoc(pairRef(me.uid, inv.by), { ok: true, at: Date.now(), code: code, news: inv.by });
  return setDoc(pairRef(me.uid, inv.by), Object.assign(pairData(me, { uid: inv.by, name: inv.from, gender: inv.gender, photo: inv.photo }, true), { code: code, news: inv.by }));
}
/* 친구들 목록 속 내 이름·성별·사진이 지금과 다르면 맞춘다 (이름을 바꿨을 때, 구글 사진이 바뀌었을 때) */
export async function renameFriends(me, list) {
  const now = { names: me.name, genders: me.gender || "", photos: me.photo || "" };
  for (const f of list || await listFriends()) {
    const k = Object.keys(now).filter(k => (f[k] && f[k][me.uid] || "") !== now[k]);
    if (k.length) await updateDoc(pairRef(f.uids[0], f.uids[1]), Object.fromEntries(k.map(k => [k + "." + me.uid, now[k]])));
  }
}

/* ── 사람 구하기 ──
   posts/{공유 일정 id}: 모집 글 { by, from, gender, photo, to 볼 수 있는 친구들, scope 'friends', at, date, ev 일정 요약, left 남은 자리 {F,M,A}, got 구한 사람 수, people 참석자(이름은 가려서), say }
   asks/{글id_신청한 사람}: 신청 { cid, by, host, from, name, gender, photo, at, st, seen, date, ev }
   규칙이 아직 안 켜졌거나 못 읽어도 일정 쓰는 데는 지장 없게 조용히 넘어간다 */
function askRef(cid, uid) { return doc(db, "asks", cid + "_" + uid); }
function postRef(cid) { return doc(db, "posts", cid); }
function watchList(name, field, op, cb) {
  unsubs.push(onSnapshot(query(collection(db, name), where(field, op, ME_UID)), {}, snap => cb(snap.docs.map(d => Object.assign(d.data(), { id: d.id }))), () => {}));
}
export function watchMyPosts(cb) { watchList("posts", "by", "==", cb); }
export function watchGotAsks(cb) { watchList("asks", "host", "==", cb); }
export function watchMyAsks(cb) { watchList("asks", "by", "==", cb); }
/* 친구들이 올린 글 (사람 구하기 화면을 처음 열 때부터) */
export function watchPosts(cb) { watchList("posts", "to", "array-contains", cb); }
export async function getPost(cid) { try { const s = await getDoc(postRef(cid)); return s.exists() ? Object.assign(s.data(), { id: cid }) : null; } catch (e) { return null; } }
/* 글 올리기. court: 아직 내 일정이면 공유 일정으로 옮길 값, old: 지난번 글에 남은 신청(지우고 새로 받는다) */
export function addPost(id, post, court, memo, old) {
  const b = writeBatch(db);
  if (court) {
    b.set(courtRef(id), Object.assign({}, court, { owner: ME_UID, members: [ME_UID] }));
    b.delete(doc(col, id)); bump(b, touch([DATES.get(id), court.date]));
    if (memo) b.set(noteRef(id), { memo: memo });
  }
  (old || []).forEach(a => b.delete(askRef(a.cid, a.by)));
  b.set(postRef(id), post);
  return b.commit();
}
export function updatePost(id, p) { return updateDoc(postRef(id), p); }
/* 글 내리기: 답을 못 받은 신청은 마감으로 */
export function closePost(id, asks) {
  const b = writeBatch(db); b.delete(postRef(id));
  (asks || []).filter(a => a.st !== "yes" && a.st !== "no").forEach(a => b.update(askRef(a.cid, a.by), { st: "no" }));
  return b.commit();
}
export function askPost(a) { return setDoc(askRef(a.cid, ME_UID), a); }
export function updateAsk(cid, uid, p) { return updateDoc(askRef(cid, uid), p); }
export function dropAsk(cid, uid) { return deleteDoc(askRef(cid, uid)); }
/* 신청 수락: 공유 일정에 그 친구를 넣고 신청을 '수락'으로 (한 묶음이라 신청이 취소됐으면 둘 다 안 된다) */
export function acceptAsk(a, person) {
  const b = writeBatch(db);
  b.update(courtRef(a.cid), { members: arrayUnion(a.by), participants: arrayUnion(person), ["unames." + a.by]: person.name });
  b.update(askRef(a.cid, a.by), { st: "yes", seen: false });
  return b.commit();
}

function touchMonths(items) { return [...new Set(items.map(x => monthOf(x.data.date)))].filter(m => /^\d{4}-\d{2}$/.test(m)); }   // 다시 읽기는 번호가 바뀐 걸 보고 알아서
/* 여러 개 한꺼번에 덮어쓰기 ([{ id, data }]). 서버는 400개씩 나눠 쓴다 */
export async function putAll(items) {
  if (mode === "device") { items.forEach(x => { local.events[x.id] = x.data; }); return commitDevice(); }
  for (let i = 0; i < items.length; i += 400) {
    const b = writeBatch(db);
    const part = items.slice(i, i + 400);
    part.forEach(x => b.set(doc(col, x.id), x.data));
    bump(b, touchMonths(part));
    await b.commit();
  }
}
/* 지금 저장된 일정 전부 다시 읽기 ([{ id, data }]) */
export async function readAll() {
  if (mode === "device") return device.items();
  return (await getDocs(col)).docs.map(d => ({ id: d.id, data: d.data() }));
}

/* 그 날짜의 내 일정만 ([{ id, data }]) */
export async function readDay(date) {
  if (mode === "device") return device.items().filter(x => x.data.date === date);
  return (await getDocs(query(col, where("date", "==", date)))).docs.map(d => ({ id: d.id, data: d.data() }));
}

/* ── 프로필 (users/{uid}) ── */
export async function loadProfile(uid) {
  // 이 기기에 남아 있으면 그걸로 바로 연다. 최신 값은 watchCloud 의 onProf 로 온다
  try { const c = await getDocFromCache(doc(db, "users", uid)); if (c.exists() && c.data().name) return c.data(); } catch (e) {}
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
export function saveProfile(uid, prof) { return setDoc(doc(db, "users", uid), prof, { merge: true }); }
export function updateProfile(uid, p) { return updateDoc(doc(db, "users", uid), p); }
/* 탈퇴: 일정 전부(400개씩) + 프로필 지우기 */
export async function wipeUser(uid) {
  unwatch(); forgetPast();
  const snap = await getDocs(collection(db, "users", uid, "events"));
  const refs = []; snap.docs.forEach(d => refs.push(d.ref || doc(db, "users", uid, "events", d.id)));
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit();
  }
  const notes = await getDocs(collection(db, "users", uid, "notes"));
  for (const d of notes.docs) await deleteDoc(d.ref || doc(db, "users", uid, "notes", d.id));
  try {
    for (const w of [["friends", where("uids", "array-contains", uid)], ["friendInvites", where("by", "==", uid)],
      ["asks", where("by", "==", uid)], ["asks", where("host", "==", uid)], ["posts", where("by", "==", uid)]]) {
      const c = await getDocs(query(collection(db, w[0]), w[1]));
      for (const d of c.docs) await deleteDoc(doc(db, w[0], d.id));
    }
  } catch (e) { if (!noRule(e)) throw e; }
  await deleteDoc(doc(db, "users", uid));
}
