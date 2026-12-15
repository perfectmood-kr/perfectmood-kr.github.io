"use strict";
/* 공통 도구 — 모든 파일이 먼저 쓰는 것들 */
const $ = s => document.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* 화면 요소 만들기: el("div", { class:"x", onclick:fn }, 자식...) */
function el(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e[k] = v;
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v);
  }
  kids.flat().forEach(k => k != null && e.append(k));
  return e;
}

const status = t => { $("#status").textContent = t; };
const pad2 = n => String(n).padStart(2, "0");
const hhmm = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* 버튼 묶음에서 '켜짐' 표시 바꾸기 */
const setOn = (box, isOn) => $$(".pill", box).forEach(b => b.classList.toggle("on", !!isOn(b)));

/* 시트(아래에서 올라오는 창) */
const openSheet = id => { closeSheets(); $(id).classList.add("open"); };
const closeSheets = () => $$(".sheet").forEach(s => s.classList.remove("open"));
