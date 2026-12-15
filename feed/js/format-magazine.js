"use strict";
/* ============ 형태: 매거진 — 자동 편집 (PC feed_auto.py와 같은 규칙) ============
   커버 = 세로 사진 중 하나 / 나머지 사진을 1~4장씩 묶어 꽉 채움·띠·콜라주로 / 마지막 크레딧.
   문구는 지어내지 않는다: 캡션은 비워 두고, 기존 커버 문구·크레딧은 그대로 이어받는다. */

function rng(seed) {  // 매번 다른 결과를 내는 작은 난수기
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function shuffleIn(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function autoMagazine(shuffle) {
  const r = rng(Date.now() ^ (Math.random() * 1e9)), pick = a => a[Math.floor(r() * a.length)];
  const ratio = {}; S.photos.forEach(p => ratio[p.id] = p.w / p.h);
  const pool = S.photos.map(p => p.id);
  if (shuffle) shuffleIn(pool, r);

  /* 커버 */
  const portraits = pool.filter(id => ratio[id] < 1), coverId = pick(portraits.length ? portraits : pool);
  // 총 장수(S.pages, 커버·크레딧 포함 3~20, 없으면 자동): 한 장에 사진 최대 4장이라 넘치는 사진은 뒤에서부터 빠짐
  const pages = S.pages ? Math.max(3, Math.min(20, S.pages)) : 0, slotsSet = pages ? pages - 2 : MAXS - 2;
  const rest = pool.filter(id => id !== coverId).slice(0, slotsSet * 4);
  const oc = S.slides.find(s => s.type === "cover") || {}, ocr = S.slides.find(s => s.type === "credits");
  const name = S.name || "", nm = name.split(" ");
  const cover = { type:"cover", photo:coverId, anchor:.5, tag:oc.tag ?? "RESIDENTIAL · APARTMENT",
    title1:oc.title1 ?? (nm[0] || ""), title2:oc.title2 ?? nm.slice(1).join(" "), subtitle:oc.subtitle ?? "" };

  /* 본문: 몇 장으로 나눌지 → 장마다 사진 1~4장 */
  const content = [];
  if (rest.length) {
    const n = rest.length, lo = Math.max(Math.ceil(n / 4), 1), hi = Math.min(MAXS - 2, n);
    const want = n > 6 ? Math.round(n * (.5 + r() * .35)) : n - Math.floor(r() * Math.min(3, n));
    const slots = pages ? Math.min(slotsSet, n) : Math.max(lo, Math.min(hi, want));
    const sizes = Array(slots).fill(1); let extra = n - slots;
    while (extra > 0) { const i = Math.floor(r() * slots); if (sizes[i] < 4) { sizes[i]++; extra--; } }
    shuffleIn(sizes, r);
    const frame = pick(["margin", "margin", "margin", "bleed"]), gap = pick([8, 12, 16, 24]), bg = pick(["cream", "cream", "cream", "white", "black"]);
    const cellR = ([, , w, h]) => (w * W) / (h * H);
    let p = 0;
    for (const sz of sizes) {
      const g = rest.slice(p, p + sz); p += sz;
      if (sz === 1) {  // 한 장: 가로는 띠, 세로는 꽉 채움
        content.push(ratio[g[0]] >= 1 ? { type:"band", photo:g[0], anchor:.5, point:"", caption:"" } : { type:"full", photo:g[0], anchor:.5, caption:"" });
        continue;
      }
      // 여러 장: 사진 비율과 칸 비율이 잘 맞는 구도 중에서 고르고, 비율 순서대로 칸에 배정
      const pics = [...g].sort((a, b) => ratio[a] - ratio[b]);
      const score = key => LAYOUTS[key].map(cellR).sort((a, b) => a - b).reduce((s, cr, i) => s + Math.abs(Math.log(cr) - Math.log(ratio[pics[i]])), 0);
      const cands = Object.keys(LAYOUTS).filter(k => k[0] === String(sz)).sort((a, b) => score(a) - score(b));
      const lay = pick(cands.slice(0, Math.max(2, cands.length >> 1)));
      const cells = Array(sz);
      LAYOUTS[lay].map((rc, i) => [cellR(rc), i]).sort((a, b) => a[0] - b[0]).forEach(([, ci], k2) => cells[ci] = newCell(pics[k2]));
      content.push({ type:"grid", layout:lay, frame, gap, bg, cells, point:"", caption:"" });
    }
  }

  /* 크레딧: 있던 것은 그대로, 썸네일만 새로 */
  const sample = [...rest].sort(() => r() - .5).slice(0, 3), thumbs = sample.length ? sample : [coverId];
  const credits = ocr ? { ...ocr, thumbs } : { type:"credits", title:name, thumbs, rows:[
    ["PROJECT", name], ["SPACE", ""], ["DESIGN", "PERFECTMOOD"], ["PHOTO", ""], ["DATE", ""], ["WEB", "perfectmood-kr.github.io"]] };
  return [cover, ...content, credits];
}

FORMATS.magazine.auto = autoMagazine;
