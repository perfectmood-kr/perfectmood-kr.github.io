"use strict";
/* ============ 그리기 엔진 — PC 편집기 feed_engine.py와 같은 규칙 ============
   한 장 = 1080 x 1440. 사진은 색 보정 없이 자르기(cover)만. 글자는 밝기를 보고 흰색/검정 자동.
   PC 엔진 규칙을 바꾸면 여기도 같이 바꾼다. */
const W = 1080, H = 1440, M = 72, MAXS = 20, MAX_LONG = 2000;
const CREAM = "#F2EFEA", INK = "#1A1A1A", WHITE = "#FFFFFF", GREY = "rgb(120,116,110)", RULE = "rgb(200,196,190)", EMPTY = "rgb(214,209,202)";
const BG = { cream:CREAM, white:WHITE, black:"rgb(22,22,22)" };
const FAM = {
  sans: '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif',
  serif: '"AppleMyungjo","Noto Serif KR","Noto Serif CJK KR","Batang",serif',
  en: '"Helvetica Neue",Helvetica,Arial,sans-serif',
};
/* 콜라주 구도: [x, y, 너비, 높이] (0~1 비율) */
const LAYOUTS = {
  "2H":[[0,0,.5,1],[.5,0,.5,1]], "2V":[[0,0,1,.5],[0,.5,1,.5]], "2L":[[0,0,.62,1],[.62,0,.38,1]], "2T":[[0,0,1,.64],[0,.64,1,.36]],
  "3L":[[0,0,.6,1],[.6,0,.4,.5],[.6,.5,.4,.5]], "3R":[[0,0,.4,.5],[0,.5,.4,.5],[.4,0,.6,1]],
  "3T":[[0,0,1,.6],[0,.6,.5,.4],[.5,.6,.5,.4]], "3B":[[0,0,.5,.4],[.5,0,.5,.4],[0,.4,1,.6]],
  "3C":[[0,0,1/3,1],[1/3,0,1/3,1],[2/3,0,1/3,1]], "3S":[[0,0,1,1/3],[0,1/3,1,1/3],[0,2/3,1,1/3]],
  "4G":[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]], "4T":[[0,0,1,.6],[0,.6,1/3,.4],[1/3,.6,1/3,.4],[2/3,.6,1/3,.4]],
  "4L":[[0,0,.6,1],[.6,0,.4,1/3],[.6,1/3,.4,1/3],[.6,2/3,.4,1/3]], "4C":[[0,0,.25,1],[.25,0,.25,1],[.5,0,.25,1],[.75,0,.25,1]],
};
const KIND = { cover:"커버", full:"꽉 채움", band:"띠", grid:"콜라주", credits:"크레딧" };

/* 새 장 기본값 */
const newCell = (photo = "") => ({ photo, ax:.5, ay:.5 });
const newGrid = (first = "", extra = {}) => ({ type:"grid", layout:"2H", frame:"margin", gap:16, bg:"cream", cells:[newCell(first), newCell()], point:"", caption:"", ...extra });

/* ---- 그리기 도구 ---- */
function F(role, size) {
  const fam = role.startsWith("en") ? FAM.en : FAM[S.font] || FAM.sans;
  return `${role === "ko_title" || role === "en_bold" ? 700 : 400} ${size}px ${fam}`;
}
function coverDraw(c, b, x, y, w, h, ay = .5, ax = .5) {  // 칸을 꽉 채우도록 자르기만
  if (!b) { c.fillStyle = RULE; c.fillRect(x, y, w, h); return false; }
  const s = Math.max(w / b.width, h / b.height), sw = w / s, sh = h / s;
  c.drawImage(b, (b.width - sw) * ax, (b.height - sh) * ay, sw, sh, x, y, w, h);
  return true;
}
function spaced(c, x, y, text, role, size, color, track = .12, right = false) {  // 자간 넓힌 영문
  c.font = F(role, size); c.fillStyle = color;
  const ws = [...text].map(ch => c.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + size * track * Math.max(ws.length - 1, 0);
  if (right) x -= total;
  [...text].forEach((ch, i) => { c.fillText(ch, x, y); x += ws[i] + size * track; });
}
function autoInk(c, k, x0, y0, x1, y1) {  // 밝은 바탕이면 검정, 어두우면 흰 글자
  const d = c.getImageData(Math.round(x0 * k), Math.round(y0 * k), Math.max(1, Math.round((x1 - x0) * k)), Math.max(1, Math.round((y1 - y0) * k))).data;
  let s = 0; for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
  return s / (d.length / 4) < 150 ? WHITE : INK;
}
function fit(c, text, role, size, maxw, warns) {  // 한 줄 유지: 넘치면 글자만 줄임 (최소 18px)
  let s = size; c.font = F(role, s);
  while (s > 18 && c.measureText(text).width > maxw) { s--; c.font = F(role, s); }
  if (s < size) warns.push(`한 줄에 다 안 들어가 글자를 ${size}→${s}px로 줄였습니다. 문구를 줄여 주세요.`);
  return s;
}
function shadowed(c, k, on, radius, alpha, fn) {
  if (on) { c.shadowColor = `rgba(0,0,0,${alpha / 255})`; c.shadowBlur = radius * 2 * k; }
  fn(); c.shadowColor = "transparent"; c.shadowBlur = 0;
}
function dot(c, x, y, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
function rule(c, y) { c.strokeStyle = RULE; c.beginPath(); c.moveTo(M, y + .5); c.lineTo(W - M, y + .5); c.stroke(); }
function header(c, k, idx, total, onPhoto, ink = INK, sub = GREY) {
  spaced(c, M, 54, "PERFECTMOOD", "en_bold", 19, onPhoto ? autoInk(c, k, M, 50, 400, 80) : ink, .22);
  spaced(c, W - M, 54, `${pad2(idx)} / ${pad2(total)}`, "en_reg", 19, onPhoto ? autoInk(c, k, W - 300, 50, W - M, 80) : sub, .15, true);
}
/* 여러 줄 글: 엔터로 바꾼 줄 그대로 그림. 한 줄이면 예전과 똑같음.
   글자 크기는 가장 긴 줄 기준으로 모든 줄 같게 (feed_engine.py와 같은 규칙) */
const linesOf = t => (t || "").replace(/\r/g, "").trim().split("\n").map(l => l.trimEnd());
const lineH = size => Math.round(size * 1.45);
function fitLines(c, lines, role, size, maxw, warns) {
  c.font = F(role, size);
  const longest = lines.reduce((a, b) => c.measureText(b).width > c.measureText(a).width ? b : a, lines[0]) || " ";
  return fit(c, longest, role, size, maxw, warns);
}
function drawLines(c, x, y, lines, size) { lines.forEach((l, j) => c.fillText(l, x, y + j * lineH(size))); }
const capExtra = cap => cap ? (linesOf(cap).length - 1) * lineH(30) : 0;  // 캡션이 여러 줄일 때 더 필요한 높이

function photoCaption(c, k, cap, warns, y = H - 110) {  // 사진 위 캡션: 마지막 줄이 예전 자리에 오도록 위로 쌓음
  const lines = linesOf(cap), s = fitLines(c, lines, "ko_body", 30, W - 2 * M, warns), y0 = y - (lines.length - 1) * lineH(30);
  const col = autoInk(c, k, M, y0 - 10, W - M, y + 50);
  c.font = F("ko_body", s); c.fillStyle = col;
  shadowed(c, k, col !== INK, 7, 110, () => drawLines(c, M, y0, lines, 30));
}
function pointCaption(c, y, pt, cap, ink, warns) {  // 바탕 위 소제목 + 캡션
  if (pt) { dot(c, M + 5, y + 12, ink); spaced(c, M + 24, y, pt.toUpperCase(), "en_bold", 20, ink, .2); y += 52; }
  if (cap) { const lines = linesOf(cap), s = fitLines(c, lines, "ko_body", 30, W - 2 * M, warns); c.font = F("ko_body", s); c.fillStyle = ink; drawLines(c, M, y, lines, 30); }
}
const trim = v => (v || "").trim();

/* ---- 장 종류별 그리기 (새 형태가 새 종류를 쓰면 여기에 추가) ---- */
const DRAW = {
  async cover(c, k, s, o) {
    if (!coverDraw(c, await bmp(s.photo), 0, 0, W, H, s.anchor)) o.miss(s.photo);
    header(c, k, o.idx, o.total, true);
    const subL = linesOf(s.subtitle), x = M, y = H - 400 - (subL.length - 1) * lineH(30), t1 = s.title1 || "", t2 = s.title2 || "";
    const ts = fit(c, (t1.length >= t2.length ? t1 : t2) || " ", "ko_title", 84, W - 2 * M, o.warns);
    const ss = fitLines(c, subL, "ko_body", 30, W - 2 * M, o.warns);
    shadowed(c, k, true, 9, 130, () => {
      if (s.tag) { dot(c, x + 5, y + 13, WHITE); spaced(c, x + 24, y, s.tag.toUpperCase(), "en_bold", 20, WHITE, .2); }
      c.fillStyle = WHITE; c.font = F("ko_title", ts); c.fillText(t1, x, y + 50); c.fillText(t2, x, y + 150);
      c.font = F("ko_body", ss); drawLines(c, x, y + 272, subL, 30);
    });
  },
  async full(c, k, s, o) {
    if (!coverDraw(c, await bmp(s.photo), 0, 0, W, H, s.anchor)) o.miss(s.photo);
    header(c, k, o.idx, o.total, true);
    if (trim(s.caption)) photoCaption(c, k, trim(s.caption), o.warns);
  },
  async band(c, k, s, o) {
    c.fillStyle = CREAM; c.fillRect(0, 0, W, H);
    if (!coverDraw(c, await bmp(s.photo), 0, 300, W, 720, .5, s.anchor)) o.miss(s.photo);
    header(c, k, o.idx, o.total, false);
    pointCaption(c, 300 + 720 + 70, trim(s.point), trim(s.caption), INK, o.warns);
  },
  async grid(c, k, s, o) {
    const dark = s.bg === "black", ink = dark ? WHITE : INK, sub = dark ? "rgb(170,166,160)" : GREY;
    c.fillStyle = BG[s.bg] || CREAM; c.fillRect(0, 0, W, H);
    const rects = LAYOUTS[s.layout] || LAYOUTS["2H"], bleed = s.frame === "bleed", gap = s.gap ?? 16;
    const pt = trim(s.point), cap = trim(s.caption);
    let ax0 = 0, ay0 = 0, aw = W, ah = H;
    if (!bleed) { const top = 140, bottom = (pt || cap) ? H - 260 - capExtra(cap) : H - 140; ax0 = M; ay0 = top; aw = W - 2 * M; ah = bottom - top; }
    for (let j = 0; j < rects.length; j++) {
      const [fx, fy, fw, fh] = rects[j];
      let x0 = ax0 + Math.round(fx * aw), y0 = ay0 + Math.round(fy * ah), x1 = ax0 + Math.round((fx + fw) * aw), y1 = ay0 + Math.round((fy + fh) * ah);
      if (fx > 0) x0 += gap >> 1; if (fy > 0) y0 += gap >> 1;               // 간격은 안쪽 모서리에만
      if (fx + fw < .999) x1 -= gap - (gap >> 1); if (fy + fh < .999) y1 -= gap - (gap >> 1);
      const cell = (s.cells || [])[j] || {};
      if (!cell.photo) { c.fillStyle = EMPTY; c.fillRect(x0, y0, x1 - x0, y1 - y0); o.warns.push(`${j + 1}번 칸에 사진이 없습니다.`); }
      else if (!coverDraw(c, await bmp(cell.photo), x0, y0, x1 - x0, y1 - y0, cell.ay ?? .5, cell.ax ?? .5)) o.miss(cell.photo);
    }
    header(c, k, o.idx, o.total, bleed, ink, sub);
    if (bleed) { if (cap) photoCaption(c, k, cap, o.warns); }
    else pointCaption(c, H - 260 - capExtra(cap) + 60, pt, cap, ink, o.warns);
  },
  async credits(c, k, s, o) {
    c.fillStyle = CREAM; c.fillRect(0, 0, W, H);
    header(c, k, o.idx, o.total, false);
    const y = 210, title = s.title || "";
    dot(c, M + 5, y + 12, INK); spaced(c, M + 24, y, "CREDITS", "en_bold", 20, INK, .2);
    const ts = fit(c, title || " ", "ko_title", 64, W - 2 * M, o.warns); c.font = F("ko_title", ts); c.fillStyle = INK; c.fillText(title, M, y + 50);
    const thumbs = (s.thumbs || []).filter(Boolean).slice(0, 3), ty = y + 170, g = 16, tw = Math.floor((W - 2 * M - 2 * g) / 3), th = Math.round(tw * 4 / 3);
    for (let j = 0; j < thumbs.length; j++) coverDraw(c, await bmp(thumbs[j]), M + j * (tw + g), ty, tw, th);
    let ry = ty + (thumbs.length ? th : 0) + 70;
    c.lineWidth = 1;
    for (const [kk, vv] of s.rows || []) {
      const key = trim(kk), v = trim(vv);
      if (!key || !v) continue;  // 빈 항목은 이미지에 넣지 않음
      rule(c, ry);
      spaced(c, M, ry + 30, key.toUpperCase(), "en_reg", 18, GREY, .2);
      const role = [...v].some(ch => ch.charCodeAt(0) > 0x3000) ? "ko_body" : "en_reg";
      const vl = linesOf(v), vs = fitLines(c, vl, role, 26, W - 2 * M - 260, o.warns); c.font = F(role, vs); c.fillStyle = INK; drawLines(c, M + 260, ry + 24, vl, 26);
      ry += 84 + (vl.length - 1) * lineH(26);  // 여러 줄이면 그 칸만 높아짐
    }
    rule(c, ry);
  },
};

/* i번째 장을 캔버스에 그린다. k = 축소 비율(1 = 실제 크기). 돌려주는 값 = 확인 필요 문구 목록 */
async function drawSlide(cv, i, k) {
  const s = S.slides[i], warns = [];
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const c = cv.getContext("2d", { willReadFrequently:true });
  c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = "top"; c.imageSmoothingQuality = "high";
  const o = { idx:i + 1, total:S.slides.length, warns, miss:id => warns.push(id ? "사진이 없습니다. 다시 골라 주세요." : "빈 칸이 있습니다. 사진을 골라 주세요.") };
  if (DRAW[s.type]) await DRAW[s.type](c, k, s, o);
  return warns;
}

/* 한 번에 한 장씩 그려 폰 메모리 부담을 줄이는 줄 세우기 */
let drawQ = Promise.resolve();
const queued = fn => (drawQ = drawQ.then(fn).catch(e => console.warn(e)));
