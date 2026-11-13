// ── 점(도트)으로 그린 한국 지도 ──────────────────────────
const KOREA = [[33.0, 124.5], [38.7, 131.0]];
const map = L.map("map", {
  zoomControl: false, attributionControl: false, preferCanvas: true,
  minZoom: 6, maxZoom: 12, zoomSnap: 0.25,
  maxBounds: [[31.5, 122.5], [40, 133]], maxBoundsViscosity: 0.8
});
// 사용자 확대/축소 끔 (버튼·스크롤·더블클릭·핀치)
["dragging", "scrollWheelZoom", "doubleClickZoom", "touchZoom", "boxZoom", "keyboard"].forEach(h => map[h].disable());
map.fitBounds(KOREA);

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

  $("#panelContent").innerHTML = `
    ${pageOf(s)
      ? `<a class="panel-img to-project" href="${pageOf(s)}" ${img(s.image)} aria-label="${s.project.title} 상세 보기"><span>프로젝트 보기 →</span></a>`
      : `<div class="panel-img" ${img(s.image)}></div>`}
    <div class="panel-body">
      <p class="eyebrow">사이트 ${num(i)} · ${s.region}</p>
      <h2>${s.name}</h2>
      <p class="type">${s.cityType}</p>
      <p>${s.city.desc}</p>
      <dl>${facts(s.city.facts)}</dl>
      ${lists(s.city)}

      <div class="work">
        <p class="eyebrow">이 사이트의 내 작품</p>
        <h3>${s.project.title} <small>${s.project.year}</small></h3>
        <p>${s.project.desc}</p>
        ${pageOf(s) ? `<a class="work-link" href="${pageOf(s)}">프로젝트 자세히 보기 →</a>` : ""}
      </div>

      <p class="eyebrow sub-head">비슷한 유형의 도시</p>
      <div class="related">
        ${s.related.map((r, j) => `
          <article class="rel" data-j="${j}">
            <div class="rel-img" ${img(r.image)}></div>
            <p class="eyebrow">${num(i)}-${j + 1} · ${r.region}</p>
            <h4>${r.name}</h4>
            <p>${r.desc}</p>
          </article>`).join("")}
      </div>
    </div>`;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  panel.scrollTop = 0;
  document.querySelectorAll("#panelContent .rel").forEach(a => a.onclick = () => openRel(s, +a.dataset.j));

  const wide = innerWidth > 640;
  map.flyToBounds([at(s), at(s)], {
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
    <div class="panel-img" ${img(r.image)}></div>
    ${r.credit ? `<p class="credit">${r.credit}</p>` : ""}
    <div class="panel-body">
      <p class="eyebrow">비슷한 도시 ${num(i)}-${j + 1} · ${r.region}</p>
      <h2>${r.name}</h2>
      <p class="type">${s.cityType}</p>
      <p>${r.desc}</p>
      <dl>${facts({ 위치: r.region, ...(r.facts || { 유형: s.cityType }) })}</dl>
      ${r.why ? `<div class="research"><p class="eyebrow">${s.name}와(과) 비슷한 점</p><p>${r.why}</p></div>` : ""}
      ${r.lesson ? `<div class="research"><p class="eyebrow">참고할 점</p><p>${r.lesson}</p></div>` : ""}
      <button class="link-site" id="toSite">
        <span class="eyebrow">연결된 사이트</span>
        <b>${s.name} <small>${s.region}</small></b><i>→</i>
      </button>
    </div>`;
  $("#toSite").onclick = () => open(s);
  panel.scrollTop = 0;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  const p = hasPos(r) ? [r.lat, r.lng] : at(s), wide = innerWidth > 640;
  map.flyToBounds([p, p], {
    paddingTopLeft: [60, 100], paddingBottomRight: [wide ? 520 : 160, wide ? 160 : innerHeight * 0.7],
    maxZoom: 8.5, duration: 1.4
  });
}
function close() {
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  map.flyToBounds(KOREA, { duration: 1.2 });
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
        `<button class="sub" data-j="${j}"><span>${num(i)}-${j + 1}</span>${r.name}</button>`).join("")}</div></div>`
  });

  // 좌표가 있는 비슷한 도시 → 실제 위치에 2단계 핀 + 사이트와 점선 연결
  relMarkers[s.id] = {};
  s.related.forEach((r, j) => {
    if (!hasPos(r)) return;
    relMarkers[s.id][j] = L.marker([r.lat, r.lng], { zIndexOffset: 500, icon: L.divIcon({
      className: "", iconSize: [7, 7], iconAnchor: [3.5, 3.5],
      html: `<div class="rpin"><i></i><button class="sub" data-j="${j}"><span>${num(i)}-${j + 1}</span>${r.name}</button></div>`
    }) }).addTo(map);
    holdable(relMarkers[s.id][j], () => openRel(s, j), () => openRel(s, j));
  });
  markers[s.id] = holdable(L.marker(at(s), { icon, zIndexOffset: 1000 }).addTo(map), () => open(s), (e) => {
    const sub = e.originalEvent.target.closest(".sub");
    sub ? openRel(s, +sub.dataset.j) : goSite(s);
  });

  // 도시 목록: 사이트 1곳 + 비슷한 도시 2곳, 모두 같은 크기의 카드
  const card = (title, label, sub, image, kind, j) => {
    const a = document.createElement("article");
    a.className = `card ${kind}`;
    a.innerHTML = `<div class="card-img" ${img(image)}></div>
      <p class="eyebrow">${label}</p><h3>${title}</h3><p class="card-sub">${sub}</p>`;
    a.onclick = () => {
      if (j == null && pageOf(s)) return (location.href = pageOf(s));
      switchView("map"); setTimeout(() => j == null ? open(s) : openRel(s, j), 50);
    };
    return a;
  };
  const row = document.createElement("section");
  row.className = "row";
  row.append(
    card(s.name, `사이트 ${num(i)} · ${s.region}`, `${s.cityType} · ${s.project.title}`, s.image, "site", null),
    ...s.related.map((r, j) => card(r.name, `${num(i)}-${j + 1} 비슷한 도시 · ${r.region}`, `${s.name}와(과) 비슷한 유형`, r.image, "rel-card", j))
  );
  $("#grid").appendChild(row);
});
// ── 제주: 나에 대한 소개 ─────────────────────────────────
function openMe() {
  document.querySelectorAll(".pin,.sub").forEach(e => e.classList.remove("on"));
  $("#panelContent").innerHTML = `
    <a class="panel-img to-project" href="#about" id="toAbout" ${img(ABOUT.image)} aria-label="상세 소개 보기"><span>소개 자세히 보기 →</span></a>
    <div class="panel-body">
      <p class="eyebrow">소개 · ${ABOUT.hometown}</p>
      <h2>${ABOUT.name}</h2>
      <p class="type">${ABOUT.tagline}</p>
      <p>${ABOUT.desc}</p>
      <dl>${facts(ABOUT.facts)}</dl>
    </div>`;
  panel.scrollTop = 0;
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  const wide = innerWidth > 640;
  map.flyToBounds([ABOUT.pin, ABOUT.pin], {
    paddingTopLeft: [60, 100], paddingBottomRight: [wide ? 520 : 160, wide ? 160 : innerHeight * 0.7],
    maxZoom: 8.5, duration: 1.4
  });
  // 메인 이미지 클릭 → 소개 탭(상세 소개)
  $("#toAbout").onclick = (e) => { e.preventDefault(); close(); switchView("about"); };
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

$("#count").textContent = `사이트 ${SITES.length}곳 · 비슷한 도시 ${SITES.length * 2}곳`;

function switchView(v) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === v));
  document.querySelectorAll(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
  window.scrollTo(0, 0);
  if (v === "map") setTimeout(() => map.invalidateSize(), 0);
}
document.querySelectorAll(".tab").forEach(t => t.onclick = () => switchView(t.dataset.view));
if (["index", "about"].includes(location.hash.slice(1))) switchView(location.hash.slice(1));
