const id = new URLSearchParams(location.search).get("id");
const s = SITES.find(x => x.id === id);
const root = document.getElementById("project");
const pic = (src, cap = "", cls = "") =>
  `<figure class="${cls}"><img src="${src}" alt="${cap}" loading="lazy">${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;

if (!s || !s.detail) {
  root.innerHTML = `<section class="p-head"><h1>준비 중입니다</h1><p class="p-sub">이 프로젝트의 상세 페이지는 아직 없습니다.</p></section>`;
} else {
  const d = s.detail;
  document.title = `${d.subtitle} — 김현진`;
  root.innerHTML = `
    <section class="p-head">
      <p class="eyebrow">${[d.no, `${s.name}, ${s.region}`].filter(Boolean).join(" · ")}</p>
      <h1>${d.subtitle}</h1>
      <p class="p-sub">${d.title}</p>
      <div class="p-meta">
        <div class="p-desc"><h4>Synopsis</h4><p>${d.synopsis}</p></div>
        <dl>${Object.entries(d.info).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      </div>
    </section>

    <section class="p-hero">${d.hero.map((h, i) => pic(h, "", i ? "side" : "main")).join("")}</section>

    ${d.sections.map(sec => `
      <section class="p-sec ${sec.title ? "" : "cont"}">
        <div class="p-sec-txt">${sec.title ? `<h4>${sec.title}</h4>` : ""}<p>${sec.text}</p></div>
        <div class="p-sec-img n${sec.images.length}">${sec.images.map(src => pic(src)).join("")}</div>
      </section>`).join("")}

    ${d.nodes ? `<section class="p-sec nodes">
      <div class="p-sec-txt"><h4>${d.nodesTitle}</h4><p>${d.nodesText || ""}</p></div>
      <div class="p-featured">${(d.featured || []).map(f => pic(f.src, f.cap)).join("")}</div>
      <div class="p-grid">${d.nodes.map(n => pic(n.src, n.cap)).join("")}</div>
    </section>` : ""}

    <section class="p-sec">
      <div class="p-sec-txt"><h4>Panels</h4><p>제출 패널 원본.${d.pdf ? ` <a href="${d.pdf}" target="_blank">PDF 열기 ↗</a>` : ""}</p></div>
      <div class="p-panels">${d.panels.map(p => pic(p)).join("")}</div>
    </section>

    <nav class="p-foot">
      <a href="index.html">← 지도로 돌아가기</a>
      <span>비슷한 유형의 도시 · ${s.related.map(r => r.name).join(", ")}</span>
    </nav>`;

  // 이미지 크게 보기
  const lb = document.getElementById("lightbox");
  root.addEventListener("click", e => {
    const img = e.target.closest("figure img");
    if (!img) return;
    lb.querySelector("img").src = img.src;
    lb.hidden = false;
  });
  lb.onclick = () => (lb.hidden = true);
  document.addEventListener("keydown", e => e.key === "Escape" && (lb.hidden = true));
}
