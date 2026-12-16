// ── 점(도트)으로 그린 한국 지도 ──────────────────────────
const KOREA = [[33.0, 124.5], [38.7, 131.0]];
const map = L.map("map", {
  zoomControl: false, attributionControl: false, preferCanvas: true,
  minZoom: 6, maxZoom: 12, zoomSnap: 0.25,
  maxBounds: [[31.5, 122.5], [40, 133]], maxBoundsViscosity: 0.8
});
// 사용자 확대/축소 끔 (버튼·스크롤·더블클릭·핀치)
["dragging", "scrollWheelZoom", "doubleClickZoom", "touchZoom", "boxZoom", "keyboard"].forEach(h => map[h].disable());
// 첫 화면(전국 지도) 맞추기
// 세로로 긴 화면(휴대폰 · 세운 태블릿)은 제목 아래부터 화면 끝까지 본토와 제주가 꽉 차게
const LAND = [[33.15, 126.0], [38.62, 129.6]];
const isTall = () => innerWidth <= 900 && innerHeight > innerWidth;
function homeView() {
  const tall = isTall();
  map.options.zoomSnap = tall ? 0 : 0.25;
  map.setMaxBounds(tall ? null : [[31.5, 122.5], [40, 133]]);
  if (!tall) return [KOREA, {}];
  const heroBottom = document.querySelector(".hero").getBoundingClientRect().bottom || 198;
  return [LAND, { paddingTopLeft: [16, heroBottom - 14], paddingBottomRight: [16, 44] }];
}
map.fitBounds(...homeView());

const STEP = 0.07;                          // 점 간격(위도 기준, 도)
const BASE_ZOOM = map.getZoom();
const dotLayer = L.layerGroup().addTo(map);
const renderer = L.canvas({ padding: 0.5 });
const dotColor = getComputedStyle(document.documentElement).getPropertyValue("--dot").trim();

function inRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolys(lng, lat, polys) {
  return polys.some(poly => inRing(lng, lat, poly[0]) && !poly.slice(1).some(h => inRing(lng, lat, h)));
}
function dotRadius() { return Math.min(5, Math.max(1.2, 2.1 * Math.pow(2, (map.getZoom() - BASE_ZOOM) * 0.6))); }

fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json")
  .then(r => r.json())
  .then(topo => {
    const kr = topojson.feature(topo, topo.objects.countries).features.find(f => f.id === "410");
    const polys = kr.geometry.type === "Polygon" ? [kr.geometry.coordinates] : kr.geometry.coordinates;
    for (let lat = 33.0; lat <= 38.7; lat += STEP) {
      const lngStep = STEP / Math.cos(lat * Math.PI / 180);
      const offset = (Math.round(lat / STEP) % 2) * lngStep / 2;   // 엇갈린 배열
      for (let lng = 124.5 + offset; lng <= 131.0; lng += lngStep) {
        if (inPolys(lng, lat, polys)) {
          L.circleMarker([lat, lng], {
            renderer, radius: dotRadius(), stroke: false,
            fillColor: dotColor, fillOpacity: 1, interactive: false
          }).addTo(dotLayer);
        }
      }
    }
    // 울릉도·독도 (50m 데이터에 빠져 있을 수 있어 직접 추가)
    [[37.50, 130.86], [37.48, 130.90], [37.52, 130.88], [37.24, 131.87]].forEach(c =>
      L.circleMarker(c, { renderer, radius: dotRadius(), stroke: false, fillColor: dotColor, fillOpacity: 1, interactive: false }).addTo(dotLayer));
  });
map.on("zoomend", () => { const r = dotRadius(); dotLayer.eachLayer(d => d.setRadius(r)); });

// ── 사이트(1단계) / 비슷한 도시(2단계) ───────────────────
const $ = (s) => document.querySelector(s);
const panel = $("#panel");
const markers = {};
const num = (i) => String(i + 1).padStart(2, "0");
const img = (src) => src ? `style="background-image:url('${src}')"` : "";
const facts = (o) => Object.entries(o || {}).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

const at = (s) => s.pin || [s.lat, s.lng];
const ul = (title, arr) => arr && arr.length ? `<div class="research"><p class="eyebrow">${title}</p><ul>${arr.map(x => `<li>${x}</li>`).join("")}</ul></div>` : "";
const lists = (c) => ul("현황과 과제", c.issues) + ul("잠재력", c.potential);
const hasPos = (r) => r.lat != null && r.lng != null;
const placed = (s) => s.related.filter(hasPos);
const relMarkers = {};

// 마우스를 잠시 올려두면(0.6초) 팝업, 클릭하면 상세 페이지
const HOLD = 600;
// '동작 줄이기' 설정을 켠 사용자에게는 지도 확대 애니메이션을 생략
const REDUCE = matchMedia("(prefers-reduced-motion: reduce)");
const fly = (bounds, opts) => map.flyToBounds(bounds, REDUCE.matches ? { ...opts, animate: false } : opts);
const canHover = matchMedia("(hover: hover)").matches;
const pageOf = (s) => s.detail ? `project.html?id=${s.id}` : null;
function holdable(marker, onHold, onClick) {
  let t;
  marker.on("mouseover", () => { clearTimeout(t); t = setTimeout(onHold, HOLD); });
  marker.on("mouseout", () => clearTimeout(t));
  marker.on("click", (e) => { clearTimeout(t); onClick(e); });
  return marker;
}
// 핀 클릭 → 팝업(확대). 상세 페이지는 팝업의 메인 이미지나 '자세히 보기'로 이동
function goSite(s) { open(s); }

function open(s) {
  const i = SITES.indexOf(s);
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  const el = markers[s.id].getElement();
  el?.querySelector(".pin").classList.add("on");

  // 한 화면 요약: 사진 · 작품 · 도시 한 줄 · 비슷한 도시 2곳 → 하단 고정 '프로젝트 보기' 버튼
  // 도시 정보 표 · 현황과 과제 · 잠재력은 '도시 정보 더 보기'로 접어 둠
  $("#panelContent").innerHTML = `
    ${pageOf(s)
      ? `<a class="panel-img short to-project" href="${pageOf(s)}" ${img(s.image)} aria-label="${s.project.title} 상세 보기"></a>`
      : `<div class="panel-img short" ${img(s.image)}></div>`}
    <div class="panel-body compact">
      <p class="eyebrow">${s.name}, ${s.region}</p>
      <h2>${s.project.title}</h2>
      <div class="tags">${tags(s)}</div>
      <p class="clamp">${s.project.desc}</p>

      <div class="city-line"><b>${s.name}</b> · ${s.cityType}</div>
      <details class="more">
        <summary>도시 정보 더 보기</summary>
        <p>${s.city.desc}</p>
        <dl>${facts(s.city.facts)}</dl>
        ${lists(s.city)}
      </details>

      <p class="eyebrow sub-head">비슷한 유형의 도시</p>
      <div class="related mini">
        ${s.related.map((r, j) => `
          <button class="rel" data-j="${j}">
            <span class="rel-img" ${img(r.image)}></span>
            <span><span class="eyebrow">${r.region}</span><h4>${r.name}</h4></span>
          </button>`).join("")}
      </div>
    </div>
    ${pageOf(s) ? `<div class="panel-cta"><a href="${pageOf(s)}">프로젝트 보기 <span aria-hidden="true">→</span></a></div>` : ""}`;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  panel.scrollTop = 0;
  document.querySelectorAll("#panelContent .rel").forEach(a => a.onclick = () => openRel(s, +a.dataset.j));

  const wide = innerWidth > 640;
  fly([at(s), at(s)], {
    paddingTopLeft: [60, 100], paddingBottomRight: [wide ? 520 : 160, wide ? 160 : innerHeight * 0.7],
    maxZoom: 8.5, duration: 1.4
  });
}
// 비슷한 도시: 사이트의 하위가 아닌 독립된 페이지
function openRel(s, j) {
  const i = SITES.indexOf(s), r = s.related[j];
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  (relMarkers[s.id][j]?.getElement() || markers[s.id].getElement())?.querySelector(`.sub[data-j="${j}"]`)?.classList.add("on");
  $("#panelContent").innerHTML = `
    <div class="panel-img" role="img" aria-label="${r.name} 사진" ${img(r.image)}></div>
    <div class="panel-body">
      <p class="eyebrow">비슷한 도시 · ${r.region}</p>
      <h2>${r.name}</h2>
      <p class="type">${s.cityType}</p>
      <p>${r.desc}</p>
      <dl>${facts({ 위치: r.region, ...(r.facts || { 유형: s.cityType }) })}</dl>
      ${r.why ? `<div class="research"><p class="eyebrow">${s.name}와(과) 비슷한 점</p><p>${r.why}</p></div>` : ""}
      ${r.lesson ? `<div class="research"><p class="eyebrow">참고할 점</p><p>${r.lesson}</p></div>` : ""}
      <button class="link-site" id="toSite">
        <span class="eyebrow">연결된 사이트</span>
        <b>${s.name} <small>${s.region}</small></b><i aria-hidden="true">→</i>
      </button>
      ${r.credit ? `<p class="credit">${r.credit}</p>` : ""}
    </div>`;
  $("#toSite").onclick = () => open(s);
  panel.scrollTop = 0;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  const p = hasPos(r) ? (r.pin || [r.lat, r.lng]) : at(s), wide = innerWidth > 640;
  fly([p, p], {
    paddingTopLeft: [60, 100], paddingBottomRight: [wide ? 520 : 160, wide ? 160 : innerHeight * 0.7],
    maxZoom: 8.5, duration: 1.4
  });
}
function close() {
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  const [bounds, opts] = homeView();
  fly(bounds, { ...opts, duration: 1.2 });
}
$("#panelClose").onclick = close;
// 팝업이 열린 상태에서 지도 빈 곳을 누르면 닫고 전국 지도로 돌아감
map.on("click", () => panel.classList.contains("open") && close());
document.addEventListener("keydown", e => e.key === "Escape" && panel.classList.contains("open") && close());

SITES.forEach((s, i) => {
  const icon = L.divIcon({
    className: "", iconSize: [16, 16], iconAnchor: [8, 8],
    html: `<div class="pin"><div class="pin-dot"></div><span class="pin-label main">${s.name}</span>
      <div class="subs">${s.related.map((r, j) => hasPos(r) ? "" :
        `<button class="sub" data-j="${j}">${r.name}</button>`).join("")}</div></div>`
  });

  // 좌표가 있는 비슷한 도시 → 실제 위치에 2단계 핀 + 사이트와 점선 연결
  relMarkers[s.id] = {};
  s.related.forEach((r, j) => {
    if (!hasPos(r)) return;
    // r.pin: 글자가 겹칠 때 쓰는 '지도 표시용' 위치 (실제 좌표 lat/lng는 그대로)
    relMarkers[s.id][j] = L.marker(r.pin || [r.lat, r.lng], { zIndexOffset: 500, icon: L.divIcon({
      className: "", iconSize: [7, 7], iconAnchor: [3.5, 3.5],
      html: `<div class="rpin"><i></i><button class="sub" data-j="${j}">${r.name}</button></div>`
    }) }).addTo(map);
    holdable(relMarkers[s.id][j], () => openRel(s, j), () => openRel(s, j));
  });
  markers[s.id] = holdable(L.marker(at(s), { icon, zIndexOffset: 1000 }).addTo(map), () => open(s), (e) => {
    const sub = e.originalEvent.target.closest(".sub");
    sub ? openRel(s, +sub.dataset.j) : goSite(s);
  });

});

// ── 도시 탭: 범주(Urban / Architecture) → 사이트(크게) → 비슷한 도시(작게) ──
const tags = (s) => s.category ? `<span class="tag scale">${s.category.scale}</span>${s.category.type.map(t => `<span class="tag">${t}</span>`).join("")}` : "";
// 순서는 관리자 페이지 왼쪽 목록 순서 그대로
[SITES].forEach(list => {
  const group = document.createElement("section");
  group.className = "scale-group";
  list.forEach(s => {
    const wrap = document.createElement("article");
    wrap.className = "row-wrap";
    wrap.innerHTML = `
      <div class="row n${Math.min(s.related.length, 3)}">
      <a class="card site" href="${pageOf(s) || "#"}">
        <div class="card-img" ${img(s.image)}></div>
        <div class="card-txt">
          <p class="eyebrow">${[s.region, s.project.year].filter(Boolean).join(" · ")}</p>
          <h3>${s.project.title}</h3>
          <p class="card-sub">${s.name} — ${s.cityType}</p>
          <div class="tags">${tags(s)}</div>
        </div>
      </a>
      ${s.related.map((r, j) => `
        <button class="card rel-card" data-j="${j}">
          <div class="card-img" ${img(r.image)}></div>
          <div class="card-txt"><p class="eyebrow">${r.region}</p><h4>${r.name}</h4></div>
        </button>`).join("")}
      </div>
      ${s.related.length > 2 ? `
        <button class="rel-arrow prev" aria-label="이전" disabled>‹</button>
        <button class="rel-arrow next" aria-label="다음">›</button>` : ""}`;
    wrap.querySelectorAll(".rel-card").forEach(b => b.onclick = () => {
      switchView("map"); setTimeout(() => openRel(s, +b.dataset.j), 50);
    });
    // ‹ › 버튼: 큰 카드와 비슷한 도시가 한 줄로 함께 움직임. 한 칸(세로 2장)씩 넘김, 처음/끝에서는 비활성
    const col = wrap.querySelector(".row"), prev = wrap.querySelector(".prev"), next = wrap.querySelector(".next");
    if (prev) {
      const step = () => col.querySelector(".rel-card").offsetWidth + 24;
      const sync = () => {
        prev.disabled = col.scrollLeft < 4;
        next.disabled = col.scrollLeft + col.clientWidth > col.scrollWidth - 4;
      };
      prev.onclick = () => col.scrollBy({ left: -step(), behavior: REDUCE.matches ? "auto" : "smooth" });
      next.onclick = () => col.scrollBy({ left: step(), behavior: REDUCE.matches ? "auto" : "smooth" });
      col.addEventListener("scroll", sync, { passive: true });
      new ResizeObserver(sync).observe(col);
    }
    group.appendChild(wrap);
  });
  $("#grid").appendChild(group);
});
// ── 제주: 나에 대한 소개 ─────────────────────────────────
function openMe() {
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  $("#panelContent").innerHTML = `
    <a class="panel-img to-project" href="#about" id="toAbout" ${img(ABOUT.image)} aria-label="상세 소개 보기"><span>소개 자세히 보기 →</span></a>
    <div class="panel-body">
      <p class="eyebrow">소개 · ${ABOUT.name}</p>
      <h2>${ABOUT.tagline}</h2>
      <dl>${facts(ABOUT.facts)}</dl>
    </div>
    <div class="panel-cta"><a href="#about" class="to-about">소개 보기 <span aria-hidden="true">→</span></a></div>`;
  panel.scrollTop = 0;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  const wide = innerWidth > 640;
  fly([ABOUT.pin, ABOUT.pin], {
    paddingTopLeft: [60, 100], paddingBottomRight: [wide ? 520 : 160, wide ? 160 : innerHeight * 0.7],
    maxZoom: 8.5, duration: 1.4
  });
  // 메인 이미지 클릭 → 소개 탭(상세 소개)
  // 메인 이미지 또는 하단 '소개 보기' 버튼 → 소개 탭(상세 소개)
  document.querySelectorAll("#toAbout, #panelContent .to-about").forEach(a =>
    a.onclick = (e) => { e.preventDefault(); close(); switchView("about"); });
}
// 별 기호와 '나, 김현진' 글자 모두 마우스 · 클릭 인식 (hover 0.6초 또는 클릭 → 팝업 + 확대)
const mePin = L.marker(ABOUT.pin, { zIndexOffset: 900, icon: L.divIcon({
  className: "", iconSize: [18, 18], iconAnchor: [9, 9],
  html: `<div class="me-pin"><i>✳</i><span class="pin-label main">나, ${ABOUT.name}</span></div>`
}) }).addTo(map);
holdable(mePin, openMe, openMe);

// 소개 탭: ABOUT 데이터로 채움
$("#aboutDetail").innerHTML = `
  <dl class="about-facts">${facts(ABOUT.facts)}</dl>`;
$("#aboutLead").textContent = ABOUT.desc;
// 제목 = 한줄소개(관리자 페이지에서 바꾸면 같이 바뀜). 표지처럼 세리프체 한 줄
$("#aboutEyebrow").textContent = `소개 · ${ABOUT.name}`;
$("#aboutTitle").textContent = (ABOUT.tagline || ABOUT.name).trim();

// 소개글 높이를 사진 높이에 맞춤: 글자 크기를 16px → 최소 10px 사이에서 맞는 크기로 줄임
function fitAboutLead() {
  const lead = $("#aboutLead"), photo = $("#aboutPhoto");
  if (!lead) return;
  lead.style.height = lead.style.fontSize = lead.style.overflow = lead.style.top = lead.style.position = "";
  if (!photo || !$("#view-about").classList.contains("active") || innerWidth <= 1000) return;  // 좁은 화면은 위아래로 쌓이므로 그대로
  const h = photo.getBoundingClientRect().height;
  if (!h) return;
  lead.style.height = h + "px";
  lead.style.overflow = "hidden";
  let lo = 10, hi = 16;
  for (let k = 0; k < 12; k++) {                       // 이분 탐색으로 들어가는 가장 큰 글자 크기
    const mid = (lo + hi) / 2;
    lead.style.fontSize = mid + "px";
    if (lead.scrollHeight <= h + 1) lo = mid; else hi = mid;
  }
  lead.style.fontSize = lo + "px";
  if (lead.scrollHeight > h + 1) lead.style.overflow = "auto";   // 10px로도 넘치면 본문 칸만 스크롤
  // 위 · 아래 끝을 사진과 정확히 맞춤
  const dy = photo.getBoundingClientRect().top - lead.getBoundingClientRect().top;
  if (Math.abs(dy) > 0.5) { lead.style.position = "relative"; lead.style.top = dy + "px"; }
}
addEventListener("resize", fitAboutLead);
// 휴대폰을 돌리면 전국 지도를 새 화면 모양에 다시 맞춤 (팝업이 열려 있을 때는 그대로)
matchMedia("(orientation: portrait)").addEventListener("change", () => setTimeout(() => {
  if (panel.classList.contains("open") || !$("#view-map").classList.contains("active")) return;
  map.invalidateSize({ pan: false });
  const [bounds, opts] = homeView();
  map.fitBounds(bounds, { ...opts, animate: false });
}, 200));
document.fonts?.ready.then(fitAboutLead);

// ── 연락하기 카드 ─────────────────────────────────
{
  const c = ABOUT.contact || {};
  const esc = (x) => String(x).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const ig = (c.instagram || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/\/$/, "");
  const tel = (c.phone || "").replace(/[^\d+]/g, "");
  const rows = [
    c.email && { k: "메일", v: c.email, href: `mailto:${c.email}`, copy: c.email },
    ig && { k: "인스타그램", v: `@${ig}`, href: `https://instagram.com/${encodeURIComponent(ig)}`, ext: true },
    c.phone && { k: "전화", v: c.phone, href: `tel:${tel}`, copy: c.phone }
  ].filter(Boolean);
  $("#contactBody").innerHTML = `
    ${ABOUT.image ? `<div class="cc-photo" style="background-image:url('${esc(ABOUT.image)}')"></div>` : ""}
    <p class="eyebrow">연락하기 · ${esc(ABOUT.name)}</p>
    <h2 id="contactTitle">${esc(ABOUT.tagline || ABOUT.name)}</h2>
    ${c.message ? `<p class="cc-msg">${esc(c.message)}</p>` : ""}
    <ul class="cc-list">${rows.map(r => `
      <li><span class="cc-k">${r.k}</span>
        <a class="cc-v" href="${esc(r.href)}"${r.ext ? ' target="_blank" rel="noopener"' : ""}>${esc(r.v)}</a>
        ${r.copy ? `<button class="cc-copy" data-copy="${esc(r.copy)}" aria-label="${r.k} 복사">복사</button>` : ""}</li>`).join("")}
    </ul>`;
  const dlg = $("#contact");
  $("#contactOpen").onclick = () => dlg.showModal();
  $("#contactClose").onclick = () => dlg.close();
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });  // 바깥(배경) 클릭 시 닫힘
  dlg.addEventListener("click", async e => {
    const b = e.target.closest(".cc-copy"); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "복사됨"; }
    catch { b.textContent = "복사 실패"; }
    setTimeout(() => (b.textContent = "복사"), 1500);
  });
}
if (ABOUT.image) $("#aboutPhoto").style.backgroundImage = `url('${ABOUT.image}')`;
else $("#aboutPhoto").remove();

$("#creditList").textContent = SITES.flatMap(s => s.related.filter(r => r.credit).map(r => `${r.name} — ${r.credit.replace(/^사진: /, "").replace(/ · Wikimedia Commons$/, "")}`)).join("  ·  ");

function switchView(v) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === v));
  document.querySelectorAll(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
  window.scrollTo(0, 0);
  if (v === "map") setTimeout(() => map.invalidateSize(), 0);
  if (v === "about") requestAnimationFrame(fitAboutLead);
}
document.querySelectorAll(".tab").forEach(t => t.onclick = () => switchView(t.dataset.view));
if (["index", "about"].includes(location.hash.slice(1))) switchView(location.hash.slice(1));
