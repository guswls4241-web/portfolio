// 상단 메뉴: 아래로 스크롤하면 숨기고, 위로 올리면 다시 나타남
{
  const nav = document.querySelector(".nav.solid");
  let lastY = scrollY, ticking = false;
  addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY, dy = y - lastY;
      if (y < 80) nav.classList.remove("hide", "float");          // 맨 위 근처: 항상 보임
      else if (dy > 6) nav.classList.add("hide");                  // 내려가는 중
      else if (dy < -6) nav.classList.remove("hide"), nav.classList.add("float"); // 올라가는 중
      if (Math.abs(dy) > 6 || y < 80) lastY = y;
      ticking = false;
    });
  }, { passive: true });
  nav.addEventListener("focusin", () => nav.classList.remove("hide")); // 키보드 이동 시에도 보이게
}

const id = new URLSearchParams(location.search).get("id");
const s = SITES.find(x => x.id === id);
const root = document.getElementById("project");
// 관리자 '사진 배치 · 크기' → 클래스 (자동이면 그 블록의 원래 모양 유지)
const layCls = (lay, size, n) => `p-sec-img n${n}${lay && lay !== "auto" ? ` lay-${lay}` : ""} size-${size || "auto"}`;
const pic = (src, cap = "", cls = "") =>
  `<figure class="${cls}"><img src="${src}" alt="${cap}" loading="lazy">${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;

if (!s || !s.detail) {
  root.innerHTML = `<section class="p-head"><h1>준비 중입니다</h1><p class="p-sub">이 프로젝트의 상세 페이지는 아직 없습니다.</p></section>`;
} else {
  const d = s.detail;
  document.title = `${d.subtitle} — 김현진`;
  document.querySelector('meta[name="description"]').content = d.synopsis;
  [["og:title", document.title], ["og:description", d.synopsis], ["og:image", d.hero[0] || s.image]].forEach(([p, c]) => {
    if (!c) return;
    const m = document.createElement("meta"); m.setAttribute("property", p); m.content = c; document.head.append(m);
  });
  // 갤러리: 대표 이미지 + 각 섹션 · 노드 이미지를 한곳에 모음 (패널 원본 제외)
  const seen = new Set();
  const gallery = [
    ...d.hero.map(src => ({ src, cap: "대표 이미지" })),
    ...d.sections.flatMap(sec => sec.images.map(src => ({ src, cap: sec.title }))),
    ...(d.featured || []).map(f => ({ src: f.src, cap: f.cap })),
    ...(d.nodes || []).map(n => ({ src: n.src, cap: n.cap }))
  ].filter(g => g.src && !seen.has(g.src) && seen.add(g.src));
  if (!gallery.length && s.image) gallery.push({ src: s.image, cap: "대표 이미지" });
  const cat = s.category;
  // 몇 학년 몇 학기 / 공모전 — project.year("2024 / 3학년 2학기")와 detail.no(과목 · 공모전 이름)에서
  const [yr, when] = String(s.project?.year || "").split("/").map(t => t.trim());
  const isComp = /공모전/.test(when || "") || /공모전/.test(d.no || "");
  const course = (d.no || "").match(/건축설계\s*\(\d+\)/)?.[0];
  const detailName = isComp ? (d.no || "").replace(/^\d{4}\s*/, "") : course;
  const kicker = (when || yr) ? `<p class="p-kicker">
      <span class="p-badge${isComp ? " comp" : ""}">${when || yr}</span>${[when ? yr : "", detailName].filter(Boolean).map(t => `<span>${t}</span>`).join("")}
    </p>` : "";
  root.innerHTML = `
    <section class="p-head">
      ${kicker}
      <h1>${d.subtitle}</h1>
      <p class="p-sub">${d.title}</p>
      ${cat ? `<div class="tags"><span class="tag scale">${cat.scale}</span>${cat.type.map(t => `<span class="tag">${t}</span>`).join("")}</div>` : ""}
      <div class="p-meta">
        <div class="p-desc"><h4>Synopsis</h4><p>${d.synopsis}</p></div>
        <dl>${Object.entries(d.info || {}).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      </div>
    </section>

    ${gallery.length ? `<section class="p-gallery">
      <figure class="g-main"><img id="gMain" src="${gallery[0].src}" alt="${gallery[0].cap}" fetchpriority="high"></figure>
      <div class="g-side">
        <div class="g-thumbs">${gallery.map((g, i) => `<button class="g-thumb" data-i="${i}" aria-label="${i + 1}번 이미지${g.cap ? ` · ${g.cap}` : ""}" aria-current="${!i}"><img src="${g.src}" alt="" loading="lazy"></button>`).join("")}</div>      </div>
    </section>` : ""}

    ${d.sections.map(sec => `
      <section class="p-sec ${sec.title ? "" : "cont"}">
        <div class="p-sec-txt">${sec.title ? `<h4>${sec.title}</h4>` : ""}<p>${sec.text}</p></div>
        <div class="p-sec-img n${sec.images.length}${sec.layout && sec.layout !== "auto" ? ` lay-${sec.layout}` : ""} size-${sec.size || "auto"}">${sec.images.map(src => pic(src)).join("")}</div>
      </section>`).join("")}

    ${d.nodes ? `<section class="p-sec nodes">
      <div class="p-sec-txt"><h4>${d.nodesTitle}</h4><p>${d.nodesText || ""}</p></div>
      <div class="p-featured ${layCls(d.featuredLayout, d.featuredSize, (d.featured || []).length)}">${(d.featured || []).map(f => pic(f.src, f.cap)).join("")}</div>
      <div class="p-grid ${layCls(d.nodesLayout, d.nodesSize, d.nodes.length)}">${d.nodes.map(n => pic(n.src, n.cap)).join("")}</div>
    </section>` : ""}

    <section class="p-sec">
      <div class="p-sec-txt"><h4>Panels</h4>${d.pdf ? `<p><a href="${d.pdf}" target="_blank">PDF 열기 ↗</a></p>` : ""}</div>
      <div class="p-panels p-sec-img n${(d.panels || []).length}${d.panelsLayout && d.panelsLayout !== "auto" ? ` lay-${d.panelsLayout}` : ""} size-${d.panelsSize || "auto"}">${(d.panels || []).map(p => pic(p)).join("")}</div>
    </section>

    <nav class="p-foot">
      <a href="index.html">← 지도로 돌아가기</a>
      <span>비슷한 유형의 도시 · ${s.related.map(r => r.name).join(", ")}</span>
    </nav>`;

  // 갤러리: 썸네일 클릭 → 메인 교체, 슬라이더로 썸네일 크기 조절, ← → 키로 넘기기
  let cur = 0;
  const show = (i) => {
    if (!gallery.length) return;
    cur = (i + gallery.length) % gallery.length;
    document.getElementById("gMain").src = gallery[cur].src;
    document.getElementById("gMain").alt = gallery[cur].cap;
    document.querySelectorAll(".g-thumb").forEach(b => b.setAttribute("aria-current", +b.dataset.i === cur));
    document.querySelector('.g-thumb[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  document.querySelectorAll(".g-thumb").forEach(b => b.onclick = () => show(+b.dataset.i));
  const lb = document.getElementById("lightbox");
  document.addEventListener("keydown", e => {
    if (lb.open || e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight") show(cur + 1);
    if (e.key === "ArrowLeft") show(cur - 1);
  });

  // 이미지 크게 보기 — 네이티브 <dialog>: Esc · 뒤로가기 · 포커스 복귀는 브라우저가 처리
  root.addEventListener("click", e => {
    const img = e.target.closest("figure img");
    if (!img) return;
    lb.querySelector("img").src = img.src;
    lb.querySelector("img").alt = img.alt;
    lb.showModal();
  });
  lb.addEventListener("click", e => e.target.closest(".close") || lb.close());   // 아무 곳이나 누르면 닫힘 (closedby 미지원 브라우저 대비)
}
