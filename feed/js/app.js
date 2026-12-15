"use strict";
/* ============ 현장 · 형태 · 시작 ============ */
const siteLabel = s => s.name || "이름 없는 현장";

/* ---- PROJECT 칸 ---- */
function showSaved() {
  $("#siteCount").textContent = sites.length ? `현장 ${sites.length}곳` : "현장";
  $("#savedAt").textContent = isSaved(S) ? `임시저장됨 ${hhmm(S.updated)}` : "편집하면 자동으로 임시저장됩니다.";
}
function drawFmtSeg() {
  const box = $("#fmtSeg"), now = fmtOf(S); box.innerHTML = "";
  for (const [k, f] of Object.entries(FORMATS))
    box.append(el("button", { class:"pill" + (k === now ? " on" : "") + (f.ready ? "" : " tbd"), onclick:() => changeFormat(k) }, f.name));
  $("#fmtNow").textContent = fmtName(now);
}
function init() {  // 지금 현장(S)을 화면에 채운다
  $("#pname").value = S.name || ""; $("#post").value = S.post || ""; $("#postCount").textContent = `${(S.post || "").length} / 2,200자`;
  setOn($("#fontSeg"), b => b.dataset.f === (S.font || "sans"));
  setOn($("#doneSeg"), b => (b.dataset.d === "1") === !!S.done);
  drawFmtSeg(); showSaved(); render();
  status(S.photos.length ? "" : "사진을 넣어 시작하세요");
}
function switchTo(next) { resetCaches(); S = next; localStorage.setItem(LS.cur, S.id); init(); closeSheets(); scrollTo({ top:0 }); }

/* ---- 현장 목록 ---- */
let siteTab = "all";
function drawSites() {
  const box = $("#siteList"); box.innerHTML = "";
  const list = [...sites].sort((a, b) => b.updated - a.updated).filter(s => siteTab === "all" || (siteTab === "1") === !!s.done);
  if (!list.length) box.append(el("div", { class:"empty" }, siteTab === "all" ? "저장된 현장이 없습니다." : "이 분류의 현장이 없습니다."));
  for (const s of list) {
    const th = el("button", { class:"th", "aria-label":"열기", onclick:() => openSite(s.id) });
    if (s.cover) url(s.cover).then(u => { if (u) th.style.backgroundImage = `url("${u}")`; });
    box.append(el("div", { class:"site" + (s.id === S.id ? " cur" : "") }, th,
      el("button", { class:"tx", onclick:() => openSite(s.id) },
        el("div", { class:"nm one-line" }, siteLabel(s)),
        el("div", { class:"meta one-line" },
          el("span", { class:"tag" + (s.done ? " done" : "") }, s.done ? "게시 완료" : "작업중"),
          el("span", { class:"tag" }, fmtName(fmtOf(s))),
          `사진 ${s.photos} · ${s.slides}장 · ${hhmm(s.updated)}`)),
      el("button", { class:"del", onclick:() => deleteSite(s.id) }, "지우기")));
  }
}
function openSites() { saveNow(); drawSites(); openSheet("#siteSheet"); }
function openSite(id) {
  if (id !== S.id) { saveNow(); const next = loadSite(id); if (!next) return status("현장을 열 수 없습니다"); switchTo(next); }
  else closeSheets();
  status(`${siteLabel(S)} 열림`);
}
async function deleteSite(id) {
  const s = loadSite(id); if (!s) return;
  if (!confirm(`'${siteLabel(s)}' 현장을 지울까요? 이 현장의 사진·편집이 폰에서 지워지고 되돌릴 수 없습니다. (이미 사진 앱에 저장한 피드 이미지는 남습니다)`)) return;
  await removeSite(id);
  if (id === S.id) {
    const last = latestSite(); resetCaches();
    S = (last && loadSite(last.id)) || fresh(); init();
  }
  if (sites.length) saveNow(); else { localStorage.removeItem(LS.cur); showSaved(); }
  drawSites(); status("현장을 지웠습니다");
}

/* ---- 형태 고르기 시트: 새 현장(new) / 작업 중 바꾸기(change) 공용 ---- */
function openFormats(mode = "new") {
  const change = mode === "change", now = fmtOf(S);
  $("#fmtTitle").textContent = change ? "형태 바꾸기" : "FORMAT";
  $("#fmtHint").textContent = change
    ? "사진·현장 이름·본문 글은 그대로 두고, 슬라이드 배치만 새 형태로 다시 짭니다. [되돌리기]로 원래대로 돌아갑니다."
    : "새 현장의 기본 형태를 고르세요. 고른 형태로 자동 편집한 뒤 문구·사진·레이아웃을 고칩니다.";
  const box = $("#fmtList"); box.innerHTML = "";
  for (const [k, f] of Object.entries(FORMATS)) {
    const here = change && k === now;
    const b = el("button", { class:"fmt" + (here ? " here" : ""), onclick:() => change ? changeFormat(k) : createSite(k) },
      el("span", { class:"mini" }, f.mini.map(m => el("i", { class:m }))),
      el("span", {},
        el("div", { class:"nm" }, f.name + (f.ready ? "" : "  ·  준비 중") + (here ? "  ·  지금 형태" : "")),
        el("div", { class:"ds one-line" }, f.desc)));
    b.disabled = !isReady(k); box.append(b);
  }
  openSheet("#fmtSheet");
}
function createSite(format) {
  if (!isReady(format)) return notReady(format);
  if (isSaved(S) || S.photos.length) saveNow();
  switchTo(fresh(format)); saveNow();
  $("#pname").focus(); status(`새 현장 (${fmtName(format)}): 이름을 적고 사진을 넣으세요`);
}

/* ---- 버튼 연결 ---- */
function bind() {
  // PROJECT
  $("#listBtn").onclick = openSites;
  $("#draftBtn").onclick = () => { if (saveNow()) status(`임시저장했습니다 (${siteLabel(S)})`); };
  $("#pname").oninput = e => { S.name = e.target.value; persist(); };
  $$("#doneSeg .pill").forEach(b => b.onclick = () => { S.done = b.dataset.d === "1"; setOn($("#doneSeg"), x => x === b); saveNow(); });
  $$("#fontSeg .pill").forEach(b => b.onclick = () => { S.font = b.dataset.f; setOn($("#fontSeg"), x => x === b); persist(); render(); });
  $("#fmtChange").onclick = $("#fmtChange2").onclick = () => openFormats("change");
  // PHOTOS
  $("#addBtn").onclick = () => $("#fileIn").click();
  $("#fileIn").onchange = e => { addFiles(e.target.files); e.target.value = ""; };
  $("#autoBtn").onclick = runAuto;
  $("#undoBtn").onclick = undo;
  $("#pages").onchange = e => setPages(e.target.value);
  // POST
  $("#post").oninput = e => { S.post = e.target.value; $("#postCount").textContent = `${S.post.length} / 2,200자`; persist(); };
  $("#copyBtn").onclick = copyPost;
  // 아래 버튼 · 시트
  $("#previewBtn").onclick = () => openShow(0);
  $("#saveBtn").onclick = makeFiles;
  $$("#siteTabs .pill").forEach(b => b.onclick = () => { siteTab = b.dataset.t; setOn($("#siteTabs"), x => x === b); drawSites(); });
  $("#siteNew").onclick = () => openFormats("new");
  $$(".sheet").forEach(s => s.addEventListener("click", e => { if (e.target === s || e.target.hasAttribute("data-close")) closeSheets(); }));
  bindShow();
  // 앱을 닫거나 다른 앱으로 넘어갈 때 남은 저장을 바로
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
}

/* ---- 시작 ---- */
bind();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});  // 폰이 임의로 지우지 않게 요청
idb().then(() => { init(); if (!sites.length && !S.photos.length) openFormats("new"); })  // 처음이면 형태 고르기부터
  .catch(e => status("저장소를 열 수 없습니다: " + e.message));
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
