"use strict";
/* ============ 편집 화면 — 사진 · 장 카드 · 자동 편집 · 미리보기 · 저장 ============ */

/* ---- 입력 부품 ---- */
function input(val, ph, on) { const i = el("input", { type:"text", placeholder:ph || "" }); i.value = val || ""; i.oninput = () => on(i.value); return i; }
/* 여러 줄 입력칸: 엔터로 줄바꿈, 쓰는 만큼 칸이 늘어남. 이미지에도 줄바꿈 그대로 */
function multi(val, ph, on) {
  const t = el("textarea", { class:"ml", rows:"1", placeholder:ph || "" }); t.value = val || "";
  const grow = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
  t.oninput = () => { grow(); on(t.value); };
  requestAnimationFrame(grow);
  return t;
}
function fieldOf(label, node) { return el("div", { class:"field" }, el("span", { class:"label" }, label), node); }
function seg(opts, cur, on) {
  const w = el("div", { class:"seg" });
  opts.forEach(([v, t]) => {
    const b = el("button", { class:"pill" + (v === cur ? " on" : "") }, t);
    b.onclick = () => { setOn(w, x => x === b); on(v); };
    w.append(b);
  });
  return w;
}
function slider(val, label, on) {
  const r = el("input", { type:"range", min:"0", max:"1", step:"0.01" }); r.value = val ?? .5; r.oninput = () => on(+r.value);
  return fieldOf(label, r);
}
function photoBtn(id, label, onpick) {
  const b = el("button", { class:"cellbtn", onclick:() => openPick(id, onpick) }, id ? "" : label);
  if (id) url(id).then(u => b.style.backgroundImage = `url("${u}")`);
  return b;
}

/* ---- 장 카드 썸네일 다시 그리기 (입력 중엔 250ms 모아서) ---- */
const timers = {};
function redraw(i, now) {
  clearTimeout(timers[i]);
  timers[i] = setTimeout(() => queued(async () => {
    const card = $(`.card[data-i="${i}"]`); if (!card || !S.slides[i]) return;
    const w = await drawSlide(card.querySelector("canvas"), i, 236 / W);
    card.querySelector(".warn").textContent = w.join(" ");
  }), now ? 0 : 250);
}
function changed(i) { persist(); if (i === "all") S.slides.forEach((_, j) => redraw(j)); else redraw(i); }
const openCard = i => $(`.card[data-i="${i}"]`)?.classList.add("open");

/* ---- 장 카드: 종류별 입력칸 ---- */
const FIELDS = {
  cover(s, i, body, d, set) {
    body.append(fieldOf("태그", input(s.tag, "RESIDENTIAL · APARTMENT", v => set("tag", v))),
      fieldOf("제목 1줄", input(s.title1, "지역", v => set("title1", v))),
      fieldOf("제목 2줄", input(s.title2, "아파트·현장명", v => set("title2", v))),
      fieldOf("부제", multi(s.subtitle, "엔터로 줄바꿈", v => set("subtitle", v))));
    d.append(fieldOf("커버 사진", photoBtn(s.photo, "사진", id => { set("photo", id); render(); })), slider(s.anchor, "위아래 위치", v => set("anchor", v)));
  },
  credits(s, i, body, d) {
    body.append(fieldOf("제목", input(s.title, "현장명", v => { s.title = v; changed(i); })));
    (s.rows || []).forEach(row => body.append(fieldOf(row[0], multi(row[1], "비우면 이미지에서 빠짐", v => { row[1] = v; changed(i); }))));
    const th = el("div", { class:"cells" });
    [0, 1, 2].forEach(k => th.append(photoBtn((s.thumbs || [])[k], `썸네일${k + 1}`, id => { s.thumbs = s.thumbs || []; s.thumbs[k] = id; changed(i); render(); })));
    d.append(fieldOf("썸네일", th));
  },
  photo(s, i, body, d, set) {  // 꽉 채움 · 띠 · 콜라주 공통
    body.append(fieldOf("캡션", multi(s.caption, "엔터로 줄바꿈", v => set("caption", v))));
    if (s.type !== "full") d.append(fieldOf("소제목", input(s.point, "예: DESIGN POINT 01", v => set("point", v))));
    d.append(fieldOf("레이아웃", seg([["full", "꽉 채움"], ["band", "띠"], ["grid", "콜라주"]], s.type, v => convert(i, v))));
    if (s.type !== "grid") {
      d.append(fieldOf("사진", photoBtn(s.photo, "사진", id => { set("photo", id); render(); })),
        slider(s.anchor, s.type === "band" ? "좌우 위치" : "위아래 위치", v => set("anchor", v)));
      return;
    }
    const lays = el("div", { class:"lays" });
    Object.entries(LAYOUTS).forEach(([key, rects]) => {
      const box = el("div", { class:"box" });
      rects.forEach(([x, y, w, h]) => box.append(el("i", { style:`left:${x * 100 + 4}%;top:${y * 100 + 3}%;width:${w * 100 - 8}%;height:${h * 100 - 6}%` })));
      lays.append(el("button", { class:"lay" + (key === s.layout ? " on" : ""), "aria-label":key, onclick:() => {
        const cells = s.cells || [];
        s.layout = key; s.cells = LAYOUTS[key].map((_, j) => cells[j] || newCell()); changed(i); render();
      } }, box));
    });
    const cells = el("div", { class:"cells" });
    (s.cells || []).forEach((c, j) => cells.append(photoBtn(c.photo, `${j + 1}번`, id => { c.photo = id; changed(i); render(); })));
    d.append(fieldOf("구도", lays), fieldOf("칸별 사진", cells),
      fieldOf("틀", seg([["margin", "여백"], ["bleed", "꽉"]], s.frame || "margin", v => set("frame", v))),
      fieldOf("바탕", seg([["cream", "미색"], ["white", "흰색"], ["black", "검정"]], s.bg || "cream", v => set("bg", v))));
  },
};

function card(s, i) {
  const n = S.slides.length;
  const cv = el("canvas", { width:"236", height:"315" }); cv.onclick = () => openShow(i);
  const d = el("div", { class:"detail" });
  const body = el("div", {},
    el("div", { class:"top" }, el("span", { class:"num" }, pad2(i + 1)), el("span", { class:"ty" }, KIND[s.type] || s.type),
      el("button", { class:"more", onclick:e => e.currentTarget.closest(".card").classList.toggle("open") }, "더보기")));
  const set = (k, v) => { s[k] = v; changed(i); };
  (FIELDS[s.type] || FIELDS.photo)(s, i, body, d, set);
  const btn = (label, fn, off) => el("button", { class:"pill small", onclick:fn, ...(off ? { disabled:"" } : {}) }, label);
  d.append(el("div", { class:"acts" },
    btn("위로", () => move(i, -1), i === 0),
    btn("아래로", () => move(i, 1), i === n - 1),
    btn("아래에 장 추가", () => { S.slides.splice(i + 1, 0, newGrid()); persist(); render(); }),
    btn("빼기", () => { if (confirm(`${i + 1}번째 장을 뺄까요?`)) { S.slides.splice(i, 1); persist(); render(); } })));
  body.append(el("div", { class:"warn" }));
  return el("div", { class:"card", "data-i":i }, cv, body, d);
}
function convert(i, t) {  // 꽉 채움 ↔ 띠 ↔ 콜라주 (문구와 첫 사진은 이어받음)
  const s = S.slides[i], first = s.photo || (s.cells || []).map(c => c.photo).find(Boolean) || "";
  S.slides[i] = t === "grid" ? newGrid(first, { point:s.point || "", caption:s.caption || "" })
    : { type:t, photo:first, anchor:.5, caption:s.caption || "", ...(t === "band" ? { point:s.point || "" } : {}) };
  persist(); render(); openCard(i);
}
function move(i, dir) { const j = i + dir; [S.slides[i], S.slides[j]] = [S.slides[j], S.slides[i]]; persist(); render(); }

function render() {
  const open = $$(".card.open").map(c => +c.dataset.i);
  const list = $("#list"); list.innerHTML = "";
  if (!S.slides.length) list.append(el("div", { class:"empty" }, "사진을 넣으면 자동으로 편집됩니다."));
  S.slides.forEach((s, i) => { const c = card(s, i); if (open.includes(i)) c.classList.add("open"); list.append(c); });
  $("#scount").textContent = S.slides.length ? `${S.slides.length} / ${MAXS}장` : "";
  $("#scount").style.color = S.slides.length > MAXS ? "var(--warn)" : "";
  S.slides.forEach((_, i) => redraw(i, true));
  drawStrip();
}

/* ---- 총 장수 (커버·크레딧 포함, 현장마다 S.pages에 저장, 0/없음 = 자동) ---- */
function drawPages() {
  const sel = $("#pages");
  if (!sel.options.length) { sel.append(el("option", { value:"0" }, "자동")); for (let n = 3; n <= 20; n++) sel.append(el("option", { value:String(n) }, n + "장")); }
  sel.value = String(S.pages || 0);
  const p = S.photos.length, n = Math.max(p - 1, 0), want = S.pages || 0;  // n = 커버 1장 뺀 본문 사진 수
  let t = "";
  if (p) {
    if (!want) t = `자동 · 사진 ${p}장 다 담으려면 ${Math.min(Math.ceil(n / 4) + 2, 20)}~${Math.min(n, 18) + 2}장`;
    else if (want - 2 > n) t = `사진 ${p}장이라 최대 ${n + 2}장까지`;
    else if (n > (want - 2) * 4) t = `${want}장엔 사진 ${(want - 2) * 4 + 1}장까지 · ${n - (want - 2) * 4}장 빠짐`;
    else t = `커버·크레딧 포함 ${want}장`;
  }
  $("#pagesHint").textContent = t;
}
function setPages(v) {  // 바꾸면 바로 그 장수로 다시 짬 (되돌리기로 장수 설정까지 복귀)
  const prev = S.pages || 0;
  S.pages = +v || 0; if (!S.pages) delete S.pages;
  drawPages(); persist();
  if (S.photos.length) runAuto(prev);
}

/* ---- 사진 ---- */
let stripGen = 0;
async function drawStrip() {
  $("#pcount").textContent = `사진 ${S.photos.length}장`;
  drawPages();
  $("#autoBtn").disabled = !S.photos.length; $("#undoBtn").disabled = !S.undo;
  const gen = ++stripGen, photos = [...S.photos], items = [];
  for (const p of photos) {
    const src = await url(p.id);
    if (gen !== stripGen) return;  // 그사이 새로 그리기가 시작됐으면 이건 버림 (사진 중복 방지)
    items.push(el("div", { class:"ph" }, el("img", { alt:p.name, src }), el("button", { class:"x", "aria-label":"사진 빼기", onclick:() => removePhoto(p.id) }, "×")));
  }
  const st = $("#strip"); st.replaceChildren(...items); st.style.display = items.length ? "flex" : "none";
}
/* 사진 넣기: 긴 변 2000px로 크기만 줄여 폰 안에 보관 (색 보정 없음, 회전 정보는 반영) */
function loadImage(file) {  // decode()는 앱이 뒤로 가 있으면 멈출 수 있어 onload 사용
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), b = new Image();
    b.onload = () => { URL.revokeObjectURL(u); ok(b); }; b.onerror = e => { URL.revokeObjectURL(u); no(e); }; b.src = u;
  });
}
async function addFiles(list) {
  const files = [...list]; let k = 0, fail = 0;
  for (const f of files) {
    status(`사진 넣는 중 ${++k} / ${files.length}`);
    try {
      const b = await loadImage(f), bw = b.naturalWidth, bh = b.naturalHeight;
      const sc = Math.min(1, MAX_LONG / Math.max(bw, bh)), w = Math.round(bw * sc), h = Math.round(bh * sc);
      const cv = el("canvas", { width:String(w), height:String(h) }), c = cv.getContext("2d");
      c.imageSmoothingQuality = "high"; c.drawImage(b, 0, 0, w, h);
      const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", .95));
      const id = S.id + "_p" + (++S.seq);  // 현장마다 다른 이름 → 현장끼리 사진이 섞이지 않음
      await putBlob(id, blob);
      S.photos.push({ id, name:f.name, w, h });
    } catch (e) { fail++; }
  }
  persist(); status(fail ? `${files.length - fail}장 넣음, ${fail}장은 열 수 없음` : `${files.length}장 넣음`);
  if (!S.slides.length) runAuto(); else render();
}
async function removePhoto(id) {
  const used = S.slides.some(s => s.photo === id || (s.cells || []).some(c => c.photo === id) || (s.thumbs || []).includes(id));
  if (!confirm(used ? "이 사진은 피드에 쓰이고 있습니다. 빼면 그 자리는 빈 칸이 됩니다. 뺄까요?" : "이 사진을 뺄까요?")) return;
  S.photos = S.photos.filter(p => p.id !== id); await delBlob(id);
  S.slides.forEach(s => {
    if (s.photo === id) s.photo = "";
    (s.cells || []).forEach(c => { if (c.photo === id) c.photo = ""; });
    if (s.thumbs) s.thumbs = s.thumbs.map(t => t === id ? "" : t);
  });
  persist(); render();
}

/* ---- 자동 편집 · 형태 바꾸기 · 되돌리기 ---- */
// 되돌리기 자료: 슬라이드 + 형태 + 총 장수 (총 장수를 바꾼 직후 되돌리면 장수 설정도 원래대로)
const keepUndo = (format = fmtOf(S), pages = S.pages || 0) => { if (S.slides.length) S.undo = JSON.stringify({ slides:S.slides, format, pages }); };
const shuffleOn = () => $("#shuffle").checked;
function runAuto(prevPages) {
  if (!S.photos.length) return;
  const k = fmtOf(S); if (!isReady(k)) return notReady(k);
  keepUndo(k, typeof prevPages === "number" ? prevPages : S.pages || 0);  // 버튼에서 부르면 인자는 클릭 이벤트라 무시
  S.slides = FORMATS[k].auto(shuffleOn()); persist(); render(); status("자동 편집 완료");
}
/* 작업 중 형태 바꾸기: 사진·현장 이름·본문 글은 그대로, 슬라이드 배치만 새 형태로 다시 짠다 */
function changeFormat(k) {
  if (!FORMATS[k]) return;
  if (!isReady(k)) return notReady(k);
  closeSheets();
  const old = fmtOf(S); if (k === old) return status(`지금 ${fmtName(k)} 형태입니다`);
  keepUndo(old); S.format = k;
  if (S.photos.length) S.slides = FORMATS[k].auto(shuffleOn());
  saveNow(); drawFmtSeg(); render(); status(`${fmtName(k)} 형태로 바꿨습니다 · 되돌리기로 원래대로`);
}
function undo() {
  if (!S.undo) return;
  const u = JSON.parse(S.undo);
  if (Array.isArray(u)) S.slides = u;  // 예전 버전에서 남은 되돌리기 자료
  else {
    S.slides = u.slides; if (u.format) S.format = u.format;
    if ("pages" in u) { S.pages = u.pages; if (!S.pages) delete S.pages; }  // 예전 되돌리기 자료엔 없음 → 그대로 둠
  }
  S.undo = null; saveNow(); drawFmtSeg(); render(); status(`되돌렸습니다 (${fmtName(fmtOf(S))})`);
}

/* ---- 사진 고르기 시트 ---- */
let pickCb;
async function openPick(cur, cb) {
  pickCb = cb; const g = $("#pickGrid"); g.innerHTML = "";
  $("#pickHint").textContent = S.photos.length ? "칸에 넣을 사진을 누르세요." : "먼저 [사진 넣기]로 사진을 넣으세요.";
  const choose = id => { closeSheets(); pickCb(id); };
  g.append(el("button", { class:"none", onclick:() => choose("") }, "비우기"));
  for (const p of S.photos) {
    const b = el("button", { class:p.id === cur ? "cur" : "", "aria-label":p.name, onclick:() => choose(p.id) });
    b.style.backgroundImage = `url("${await url(p.id)}")`; g.append(b);
  }
  openSheet("#pickSheet");
}

/* ---- 미리보기: 실제 크기로 한 장씩 ---- */
let cur = 0;
function go(i) {
  cur = Math.max(0, Math.min(S.slides.length - 1, i));
  $("#showNum").textContent = `${pad2(cur + 1)} / ${pad2(S.slides.length)}`;
  $$("#dots i").forEach((d, k) => d.classList.toggle("on", k === cur));
  const i0 = cur;
  queued(() => i0 === cur && drawSlide($("#showCv"), cur, Math.min(1, (devicePixelRatio || 1) * innerWidth / W)));
}
function openShow(i = 0) {
  if (!S.slides.length) return status("사진을 먼저 넣으세요");
  const d = $("#dots"); d.innerHTML = ""; S.slides.forEach(() => d.append(el("i")));
  $("#show").classList.add("open"); go(i);
}
const closeShow = () => $("#show").classList.remove("open");
function bindShow() {
  $("#showClose").onclick = closeShow;
  $("#showEdit").onclick = () => { closeShow(); const c = $(`.card[data-i="${cur}"]`); if (c) { c.classList.add("open"); c.scrollIntoView({ block:"start", behavior:"smooth" }); } };
  let x0 = null;
  $("#stage").addEventListener("touchstart", e => x0 = e.touches[0].clientX, { passive:true });
  $("#stage").addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); });
  $("#stage").addEventListener("click", e => go(cur + (e.clientX > innerWidth / 2 ? 1 : -1)));
  document.addEventListener("keydown", e => {
    if (!$("#show").classList.contains("open")) return;
    if (e.key === "ArrowRight") go(cur + 1); if (e.key === "ArrowLeft") go(cur - 1); if (e.key === "Escape") closeShow();
  });
}

/* ---- 저장: 1080x1440 JPEG로 만든 뒤 폰의 공유(사진 저장 · 인스타그램)로 넘긴다 ---- */
let files = [];
async function makeFiles() {
  if (!S.slides.length) return status("사진을 먼저 넣으세요");
  if (S.slides.length > MAXS && !confirm(`${S.slides.length}장입니다. 인스타는 한 게시물에 ${MAXS}장까지입니다. 그래도 만들까요?`)) return;
  const hint = $("#saveHint"), acts = $("#saveActs");
  hint.textContent = "이미지를 만드는 중입니다."; acts.innerHTML = ""; openSheet("#saveSheet");
  files = []; const cv = el("canvas"), warnAll = [];
  const base = (S.name || "피드").replace(/[\\/:*?"<>|\s]+/g, "_");
  for (let i = 0; i < S.slides.length; i++) {
    hint.textContent = `이미지를 만드는 중 ${i + 1} / ${S.slides.length}`;
    const w = await queued(() => drawSlide(cv, i, 1)) || []; if (w.length) warnAll.push(`${i + 1}장: ${w.join(" ")}`);
    const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", .95));
    files.push(new File([blob], `${base}_${pad2(i + 1)}.jpg`, { type:"image/jpeg" }));
  }
  const canShare = !!(navigator.canShare && navigator.canShare({ files }));
  hint.innerHTML = "";
  hint.append(`${files.length}장 준비 완료 (1080 x 1440).`, el("br"),
    canShare ? "[사진 앱·인스타로 보내기]를 누르고 '이미지 저장' 또는 인스타그램을 고르세요." : "이 브라우저는 한 번에 보내기를 지원하지 않아 한 장씩 내려받습니다.",
    ...(warnAll.length ? [el("br"), el("span", { class:"warn" }, "확인 필요: " + warnAll.join(" / "))] : []));
  if (canShare) acts.append(el("button", { class:"pill solid", onclick:shareFiles }, "사진 앱·인스타로 보내기"));
  acts.append(el("button", { class:"pill", onclick:downloadAll }, "한 장씩 내려받기"), el("button", { class:"pill", onclick:copyPost }, "본문 글 복사"));
}
async function shareFiles() {
  try { await navigator.share({ files, title:S.name || "PERFECTMOOD" }); status("보내기 완료"); }
  catch (e) { if (e.name !== "AbortError") alert("보내기를 못 했습니다: " + e.message); }
}
async function downloadAll() {
  for (const f of files) { const a = el("a", { href:URL.createObjectURL(f), download:f.name }); document.body.append(a); a.click(); a.remove(); await wait(400); }
}
async function copyPost() {
  try { await navigator.clipboard.writeText(S.post || ""); }
  catch (e) { $("#post").select(); document.execCommand("copy"); }
  status("본문 글을 복사했습니다");
}
