"use strict";
/* ============ 기본 형태(틀) 목록 ============
   새 형태 추가 방법
   1) js/format-<이름>.js 파일을 만들고 그 안에서 FORMATS.<키>.auto = shuffle => [슬라이드...] 를 채운다
      (슬라이드 종류가 새로 필요하면 engine.js의 DRAW에 그리기 함수를 하나 더한다)
   2) 아래 목록의 name·desc·mini를 고치고 ready:true
   3) index.html 아래쪽 <script>와 sw.js FILES에 새 파일을 넣고 sw.js VERSION을 올린다
   mini = 고르기 화면의 작은 미리보기 칸 4개 (ph 사진 / band 띠 / grid 콜라주 / "" 빈 종이 / tbd 점선) */
const FORMATS = {
  magazine: { name:"매거진", desc:"커버 · 공간 흐름 · 콜라주 · 크레딧", mini:["ph", "band", "grid", ""], ready:true, auto:null },
  t1:       { name:"임시1", desc:"레퍼런스를 받아 만들 예정", mini:["tbd", "tbd", "tbd", "tbd"], ready:false, auto:null },
  t2:       { name:"임시2", desc:"레퍼런스를 받아 만들 예정", mini:["tbd", "tbd", "tbd", "tbd"], ready:false, auto:null },
  t3:       { name:"임시3", desc:"레퍼런스를 받아 만들 예정", mini:["tbd", "tbd", "tbd", "tbd"], ready:false, auto:null },
};
const DEFAULT_FORMAT = "magazine";
const fmtOf = s => (s && FORMATS[s.format]) ? s.format : DEFAULT_FORMAT;
const fmtName = k => FORMATS[k] ? FORMATS[k].name : FORMATS[DEFAULT_FORMAT].name;
const isReady = k => !!(FORMATS[k] && FORMATS[k].ready && FORMATS[k].auto);
const notReady = k => status(`${fmtName(k)} 형태는 아직 준비 중입니다`);
