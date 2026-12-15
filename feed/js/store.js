"use strict";
/* ============ 저장소 — 전부 이 폰 안에만 ============
   사진   : IndexedDB "pmfeed" / "photos" (키 = <현장id>_p<n>, v1 시절 사진은 p<n>)
   현장   : localStorage pmfeed.site.<id>  (편집 내용 전체)
   목록   : localStorage pmfeed.sites      (현장 요약 — 목록 화면용)
   열린 곳: localStorage pmfeed.cur */

/* ---- 사진 (IndexedDB) ---- */
let db;
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("pmfeed", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => ok(db = r.result);
    r.onerror = () => no(r.error);
  });
}
function tx(mode, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction("photos", mode), r = fn(t.objectStore("photos"));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error);
  });
}
const putBlob = (id, b) => tx("readwrite", s => s.put(b, id));
const getBlob = id => tx("readonly", s => s.get(id));
const delBlob = id => tx("readwrite", s => s.delete(id));
const clearBlobs = () => tx("readwrite", s => s.clear());

/* 사진 캐시: 폰 메모리를 아끼려고 그리기용은 최근 8장만, 썸네일은 주소만 */
const bmpCache = new Map(), thumbUrl = new Map();
async function bmp(id) {
  if (!id) return null;
  if (bmpCache.has(id)) { const b = bmpCache.get(id); bmpCache.delete(id); bmpCache.set(id, b); return b; }
  const blob = await getBlob(id); if (!blob) return null;
  const b = await createImageBitmap(blob);
  bmpCache.set(id, b);
  while (bmpCache.size > 8) bmpCache.delete(bmpCache.keys().next().value);  // 참조만 놓음 (그리는 중일 수 있어 close 안 함)
  return b;
}
async function url(id) {
  if (!thumbUrl.has(id)) { const b = await getBlob(id); if (b) thumbUrl.set(id, URL.createObjectURL(b)); }
  return thumbUrl.get(id) || "";
}
function resetCaches() { thumbUrl.forEach(u => URL.revokeObjectURL(u)); thumbUrl.clear(); bmpCache.clear(); }

/* ---- 현장 (localStorage) ---- */
const LS = { list:"pmfeed.sites", cur:"pmfeed.cur", site:id => "pmfeed.site." + id, v1:"pmfeed" };
const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const jset = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const newId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

function fresh(format = DEFAULT_FORMAT) {
  return { id:newId(), format, name:"", font:"sans", photos:[], slides:[], post:"", seq:0, undo:null, done:false, created:Date.now(), updated:Date.now() };
}
function summary(s) {
  const cover = (s.slides[0] && s.slides[0].photo) || (s.photos[0] && s.photos[0].id) || "";
  return { id:s.id, name:s.name, format:fmtOf(s), photos:s.photos.length, slides:s.slides.length, done:!!s.done, updated:s.updated, cover };
}
const loadSite = id => jget(LS.site(id));
const isSaved = s => sites.some(x => x.id === s.id);
const latestSite = () => [...sites].sort((a, b) => b.updated - a.updated)[0];

let sites = jget(LS.list) || [];
(function migrateV1() {  // v1(현장 1개) 자료가 있으면 첫 현장으로 옮김 — 사진은 그대로
  const old = jget(LS.v1); if (!old) return;
  Object.assign(old, { id:newId(), done:false, created:Date.now(), updated:Date.now() });
  jset(LS.site(old.id), old); sites.unshift(summary(old));
  jset(LS.list, sites); localStorage.setItem(LS.cur, old.id); localStorage.removeItem(LS.v1);
})();

/* S = 지금 편집 중인 현장 */
let S = loadSite(localStorage.getItem(LS.cur)) || fresh();

let saveT = null;
function saveNow() {
  clearTimeout(saveT); saveT = null; S.updated = Date.now();
  try {
    jset(LS.site(S.id), S); localStorage.setItem(LS.cur, S.id);
    const i = sites.findIndex(x => x.id === S.id), sm = summary(S);
    if (i < 0) sites.unshift(sm); else sites[i] = sm;
    jset(LS.list, sites);
    showSaved();
    return true;
  } catch (e) { status("저장 공간이 부족합니다. 안 쓰는 현장을 지워 주세요"); return false; }
}
function persist() { clearTimeout(saveT); saveT = setTimeout(saveNow, 300); }
const flush = () => { if (saveT) saveNow(); };

async function removeSite(id) {
  const s = loadSite(id); if (!s) return;
  for (const p of s.photos) await delBlob(p.id);
  localStorage.removeItem(LS.site(id));
  sites = sites.filter(x => x.id !== id); jset(LS.list, sites);
}
