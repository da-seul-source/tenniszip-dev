/* tenniszip 공통 데이터 창구.
   화면 코드는 "일정 저장해 줘"만 부르고, 실제로 어디에 두는지는 여기만 안다.
   - 이 기기(device): 로그인 안 한 사람. localStorage 한 칸(tc-local)에 { profile, events }. 서버로 안 보낸다
   - 클라우드(cloud): 로그인한 사람. Firestore users/{uid}/events
   - 공유 일정(courts/{id}): 참석자(members) 모두가 같이 보고 고치는 일정. 나만 보는 메모는 users/{uid}/notes/{id}
   나중에 서버(API)를 붙이면 이 파일 안쪽만 바꾸면 된다 */
import { collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, getDocs, getDoc, query, where, arrayUnion, arrayRemove, deleteField } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-firestore.js";
import { db } from "./firebase.js?v=71fcc833";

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
export function unwatch() { unsubs.forEach(u => u()); unsubs = []; listener = null; parts = null; SHARED.clear(); }
function emitDevice() { if (listener) listener(device.items(), { pending: false, fromServer: false, local: true }); }
export function watchDevice(cb) {
  unwatch(); mode = "device"; col = null; listener = cb; load(); emitDevice();
}
function emitCloud() {
  if (!listener || !parts || !parts.ev || !parts.ct || !parts.nt) return;
  const notes = {};
  parts.nt.docs.forEach(d => { notes[d.id] = d.data(); });
  SHARED.clear();
  const docs = parts.ev.docs.map(d => ({ id: d.id, data: d.data(), shared: false }));
  parts.ct.docs.forEach(d => {
    SHARED.add(d.id);
    docs.push({ id: d.id, data: Object.assign({}, d.data(), { memo: (notes[d.id] && notes[d.id].memo) || "" }), shared: true });
  });
  const all = [parts.ev, parts.ct, parts.nt];
  listener(docs, { pending: all.some(x => x.metadata.hasPendingWrites), fromServer: all.every(x => !x.metadata.fromCache), local: false });
}
export function watchCloud(uid, cb, onErr) {
  unwatch(); mode = "cloud"; ME_UID = uid; col = collection(db, "users", uid, "events"); listener = cb;
  parts = { ev: null, ct: null, nt: null };
  const on = (k, ref) => unsubs.push(onSnapshot(ref, { includeMetadataChanges: true }, snap => { if (parts) { parts[k] = snap; emitCloud(); } }, onErr));
  on("ev", col);
  on("ct", query(collection(db, "courts"), where("members", "array-contains", uid)));
  on("nt", collection(db, "users", uid, "notes"));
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
  return setDoc(doc(col, id), data);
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
  return updateDoc(doc(col, id), cloudPatch || p);
}
export function remove(id) {
  if (mode === "device") { delete local.events[id]; return commitDevice(); }
  if (SHARED.has(id)) return Promise.all([deleteDoc(courtRef(id)), deleteDoc(noteRef(id))]);
  return deleteDoc(doc(col, id));
}

/* ── 공유 일정 ── */
/* 내 일정 → 공유 일정 (처음 참여 링크를 만들 때). 같은 id 로 옮기고 링크도 같이 만든다 */
export function shareStart(id, data, memo, code, invite) {
  const b = writeBatch(db);
  b.set(courtRef(id), Object.assign({}, data, { owner: ME_UID, members: [ME_UID] }));
  b.delete(doc(col, id));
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

/* 여러 개 한꺼번에 덮어쓰기 ([{ id, data }]). 서버는 400개씩 나눠 쓴다 */
export async function putAll(items) {
  if (mode === "device") { items.forEach(x => { local.events[x.id] = x.data; }); return commitDevice(); }
  for (let i = 0; i < items.length; i += 400) {
    const b = writeBatch(db);
    items.slice(i, i + 400).forEach(x => b.set(doc(col, x.id), x.data));
    await b.commit();
  }
}
/* 지금 저장된 일정 전부 다시 읽기 ([{ id, data }]) */
export async function readAll() {
  if (mode === "device") return device.items();
  return (await getDocs(col)).docs.map(d => ({ id: d.id, data: d.data() }));
}

/* ── 프로필 (users/{uid}) ── */
export async function loadProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
export function saveProfile(uid, prof) { return setDoc(doc(db, "users", uid), prof, { merge: true }); }
export function updateProfile(uid, p) { return updateDoc(doc(db, "users", uid), p); }
/* 탈퇴: 일정 전부(400개씩) + 프로필 지우기 */
export async function wipeUser(uid) {
  unwatch();
  const snap = await getDocs(collection(db, "users", uid, "events"));
  const refs = []; snap.docs.forEach(d => refs.push(d.ref || doc(db, "users", uid, "events", d.id)));
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit();
  }
  const notes = await getDocs(collection(db, "users", uid, "notes"));
  for (const d of notes.docs) await deleteDoc(d.ref || doc(db, "users", uid, "notes", d.id));
  await deleteDoc(doc(db, "users", uid));
}
