// ─────────────────────────────────────────────
// 포트폴리오 관리자
//  · 데이터: projects.js 의 DATA 블록 (서버 /api/data 로 읽고 저장)
//  · 사진: /api/upload 로 projects/<폴더>/ 에 저장 (긴 변 2400px JPG로 자동 축소)
// ─────────────────────────────────────────────
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const get = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const set = (o, p, v) => {
  const ks = p.split("."), last = ks.pop(); let t = o;
  for (const k of ks) { if (t[k] == null || typeof t[k] !== "object") t[k] = {}; t = t[k]; }
  t[last] = v;
};
const bg = (src) => src && !/\.pdf$/i.test(src) ? `style="background-image:url('${esc(src)}')"` : "";

let DATA = null;
let cur = { kind: "site", i: 0 };   // kind: site | about
let tab = "basic";
let dirty = false;
const editor = $("#editor");

// ── 상태 · 저장 ─────────────────────────────
function status(msg, cls = "") { const s = $("#status"); s.textContent = msg; s.className = "status " + cls; }
function markDirty() { dirty = true; $("#saveBtn").disabled = false; status("저장하지 않은 변경 사항이 있습니다", "dirty"); }
async function save() {
  if (!dirty) return;
  const err = validate();
  if (err) { status(err, "dirty"); alert(err); return; }
  $("#saveBtn").disabled = true; status("저장 중…");
  try {
    const r = await fetch("api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(DATA, null, 2) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    dirty = false; status("저장됨 · " + new Date().toLocaleTimeString("ko-KR"), "ok");
  } catch (e) { $("#saveBtn").disabled = false; status("저장 실패: " + e.message, "dirty"); }
}
function validate() {
  const ids = new Set();
  for (const s of DATA.sites) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(s.id)) return `프로젝트 ID "${s.id}"는 영문 소문자 · 숫자 · - 만 쓸 수 있습니다.`;
    if (ids.has(s.id)) return `프로젝트 ID "${s.id}"가 중복됩니다.`;
    ids.add(s.id);
    if (!isFinite(s.lat) || !isFinite(s.lng)) return `"${s.name || s.id}"의 위도 · 경도를 입력하세요.`;
  }
  return "";
}
$("#saveBtn").onclick = save;
addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } });
addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// ── 사진 업로드 ──────────────────────────────
const slug = (s) => String(s).normalize("NFKD").toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
async function shrink(file, max = 2400) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);     // 투명 PNG도 흰 배경으로
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise(r => cv.toBlob(r, "image/jpeg", 0.86));
}
async function upload(files, folder) {
  const out = [];
  const busy = Object.assign(document.createElement("div"), { className: "busy", textContent: "사진 올리는 중…" });
  document.body.append(busy);
  try {
    for (const [n, f] of [...files].entries()) {
      busy.textContent = `사진 올리는 중… (${n + 1}/${files.length})`;
      const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
      const body = isPdf ? f : await shrink(f);
      const name = `${slug(f.name) || "img"}-${Date.now().toString(36)}${n}.${isPdf ? "pdf" : "jpg"}`;
      const path = `projects/${folder}/${name}`;
      const r = await fetch(`api/upload?path=${encodeURIComponent(path)}`, { method: "POST", body });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
      out.push(path);
    }
  } catch (e) { alert("업로드 실패: " + e.message); }
  finally { busy.remove(); }
  return out;
}
function pick(multiple, accept = "image/*") {
  return new Promise(res => {
    const inp = $("#filePick");
    inp.multiple = multiple; inp.accept = accept; inp.value = "";
    inp.onchange = () => res([...inp.files]);
    inp.click();
  });
}

// ── 입력 요소 만들기 ─────────────────────────
// 모든 입력은 data-path(현재 편집 대상 기준 경로)로 연결됨
const root = () => cur.kind === "about" ? DATA.about : DATA.sites[cur.i];
const field = (label, path, o = {}) => {
  const v = get(root(), path);
  const attrs = `data-path="${path}" data-kind="${o.kind || o.type || "text"}" id="f-${path}"`;
  let input;
  if (o.type === "textarea") input = `<textarea ${attrs} rows="${o.rows || 3}">${esc(o.kind === "lines" ? (v || []).join("\n") : v)}</textarea>`;
  else if (o.type === "select") input = `<select ${attrs}>${o.options.map(([val, txt]) => `<option value="${esc(val)}" ${val === v ? "selected" : ""}>${esc(txt)}</option>`).join("")}</select>`;
  else input = `<input type="${o.type === "number" ? "number" : "text"}" ${o.type === "number" ? 'step="any"' : ""} ${attrs} value="${esc(o.kind === "csv" ? (v || []).join(", ") : v)}" ${o.readonly ? "readonly" : ""} placeholder="${esc(o.ph || "")}">`;
  return `<label class="f ${o.wide ? "wide" : ""}" for="f-${path}"><span>${label}</span>${input}${o.hint ? `<small>${o.hint}</small>` : ""}</label>`;
};
const kv = (label, path) => {
  const o = get(root(), path) || {};
  return `<div class="f wide"><span>${label}</span><div class="kv" data-kv="${path}">
    ${Object.entries(o).map(([k, v]) => kvRow(k, v)).join("")}
    </div><button class="btn small" data-act="kv-add" data-path="${path}" style="justify-self:start">+ 항목 추가</button></div>`;
};
const kvRow = (k = "", v = "") => `<div class="kv-row"><input type="text" class="kv-k" value="${esc(k)}" placeholder="항목" aria-label="항목 이름"><input type="text" class="kv-v" value="${esc(v)}" placeholder="내용" aria-label="내용"><button data-act="kv-del" aria-label="항목 삭제">✕</button></div>`;

const imgOne = (label, path, folder, accept = "image/*") => {
  const v = get(root(), path) || "";
  return `<div class="f wide"><span>${label}</span><div class="img-one">
    <div class="pv" ${bg(v)}>${v ? (/\.pdf$/i.test(v) ? "PDF" : "") : "없음"}</div>
    <div class="acts">
      <button class="btn small" data-act="one-up" data-path="${path}" data-folder="${folder}" data-accept="${accept}">${v ? "바꾸기" : "올리기"}</button>
      ${v ? `<button class="btn small danger" data-act="one-clear" data-path="${path}">지우기</button><code>${esc(v)}</code>` : ""}
    </div></div></div>`;
};
// 이미지 목록: 항목이 문자열이거나 {src, cap}
const imgList = (label, path, folder, o = {}) => {
  const arr = get(root(), path) || [];
  return `<div class="f wide"><span>${label}</span>${o.hint ? `<small>${o.hint}</small>` : ""}<div class="imgs" data-list="${path}">
    ${arr.map((it, i) => {
      const src = typeof it === "string" ? it : it.src;
      return `<div class="im">
        ${i === 0 && o.firstBadge ? `<span class="badge">${o.firstBadge}</span>` : ""}
        <div class="pv ${/\.pdf$/i.test(src) ? "pdf" : ""}" ${bg(src)}>${/\.pdf$/i.test(src) ? "PDF" : ""}</div>
        <div class="bar">
          <button data-act="li-left" data-path="${path}" data-i="${i}" aria-label="앞으로">←</button>
          <button data-act="li-right" data-path="${path}" data-i="${i}" aria-label="뒤로">→</button>
          <button class="x" data-act="li-del" data-path="${path}" data-i="${i}" aria-label="삭제">✕</button>
        </div>
        ${o.caps ? `<input type="text" data-path="${path}.${i}.cap" data-kind="text" value="${esc(it.cap)}" placeholder="설명" aria-label="이미지 설명">` : ""}
      </div>`;
    }).join("")}
    <button class="drop" data-act="li-add" data-path="${path}" data-folder="${folder}" data-caps="${o.caps ? 1 : ""}">+ 사진 추가<br><small>여러 장 선택 가능 · 끌어다 놓기 가능</small></button>
  </div></div>`;
};

// 섹션 이미지 배치 선택지 (아이콘 = 배치 미리보기)
const LAYOUTS = [
  ["auto", "자동", '<rect x="1" y="1" width="20" height="28" rx="2"/><rect x="23" y="1" width="20" height="28" rx="2"/>'],
  ["1", "세로 1열", '<rect x="1" y="1" width="42" height="13" rx="2"/><rect x="1" y="16" width="42" height="13" rx="2"/>'],
  ["2", "2열", '<rect x="1" y="1" width="20" height="13" rx="2"/><rect x="23" y="1" width="20" height="13" rx="2"/><rect x="1" y="16" width="20" height="13" rx="2"/><rect x="23" y="16" width="20" height="13" rx="2"/>'],
  ["3", "3열", '<rect x="1" y="1" width="13" height="28" rx="2"/><rect x="15.5" y="1" width="13" height="28" rx="2"/><rect x="30" y="1" width="13" height="28" rx="2"/>'],
  ["feature", "큰 1장 + 작게", '<rect x="1" y="1" width="42" height="17" rx="2"/><rect x="1" y="20" width="13" height="9" rx="2"/><rect x="15.5" y="20" width="13" height="9" rx="2"/><rect x="30" y="20" width="13" height="9" rx="2"/>'],
  ["full", "전체 폭", '<rect x="1" y="1" width="42" height="7" rx="1" opacity=".35"/><rect x="1" y="10" width="42" height="19" rx="2"/>'],
  ["row32", "위 3장 + 아래 2장", '<rect x="1" y="1" width="13" height="10" rx="1.5"/><rect x="15.5" y="1" width="13" height="10" rx="1.5"/><rect x="30" y="1" width="13" height="10" rx="1.5"/><rect x="1" y="13" width="20.5" height="16" rx="1.5"/><rect x="22.5" y="13" width="20.5" height="16" rx="1.5"/>'],
  ["sq4", "정사각 4장", '<rect x="1" y="9" width="9.5" height="9.5" rx="1.5"/><rect x="12" y="9" width="9.5" height="9.5" rx="1.5"/><rect x="23" y="9" width="9.5" height="9.5" rx="1.5"/><rect x="34" y="9" width="9.5" height="9.5" rx="1.5"/>'],
  ["tall4", "세로로 긴 4장", '<rect x="1" y="1" width="9.5" height="28" rx="1.5"/><rect x="12" y="1" width="9.5" height="28" rx="1.5"/><rect x="23" y="1" width="9.5" height="28" rx="1.5"/><rect x="34" y="1" width="9.5" height="28" rx="1.5"/>'],
  ["side3", "큰 1장 + 옆에 3장", '<rect x="1" y="1" width="28" height="28" rx="2"/><rect x="32" y="1" width="11" height="8.5" rx="1.5"/><rect x="32" y="10.75" width="11" height="8.5" rx="1.5"/><rect x="32" y="20.5" width="11" height="8.5" rx="1.5"/>'],
  ["pair4", "큰 2장 + 작게 4장", '<rect x="1" y="1" width="10" height="28" rx="1.5"/><rect x="12.5" y="1" width="10" height="28" rx="1.5"/><rect x="25" y="1" width="8.5" height="13" rx="1.5"/><rect x="35" y="1" width="8" height="13" rx="1.5"/><rect x="25" y="16" width="8.5" height="13" rx="1.5"/><rect x="35" y="16" width="8" height="13" rx="1.5"/>']
];
const layoutPick = (path, label = "사진 배치") => {
  const v = get(root(), path) || "auto";
  return `<div class="f wide"><span>${label}</span><div class="lay-pick" role="radiogroup">
    ${LAYOUTS.map(([val, txt, svg]) => `<label><input type="radio" name="lay-${path}" data-path="${path}" data-kind="text" value="${val}" ${val === v ? "checked" : ""}>
      <svg viewBox="0 0 44 30" fill="currentColor" aria-hidden="true">${svg}</svg>${txt}</label>`).join("")}
  </div></div>`;
};

// 섹션 사진 크기 (칸 폭 대비). 자동 = 사진이 1장이면 원본보다 크게 늘리지 않음
const SIZES = [
  ["auto", "자동", '<rect x="9" y="5" width="26" height="20" rx="2"/>'],
  ["l", "크게", '<rect x="1" y="1" width="42" height="28" rx="2"/>'],
  ["m", "보통", '<rect x="1" y="5" width="29" height="20" rx="2"/><rect x="1" y="1" width="42" height="28" rx="2" fill="none" stroke="currentColor" opacity=".3"/>'],
  ["s", "작게", '<rect x="1" y="9" width="19" height="12" rx="2"/><rect x="1" y="1" width="42" height="28" rx="2" fill="none" stroke="currentColor" opacity=".3"/>']
];
const sizePick = (path, label = "사진 크기") => {
  const v = get(root(), path) || "auto";
  return `<div class="f wide"><span>${label}</span><div class="lay-pick" role="radiogroup">
    ${SIZES.map(([val, txt, svg]) => `<label><input type="radio" name="size-${path}" data-path="${path}" data-kind="text" value="${val}" ${val === v ? "checked" : ""}>
      <svg viewBox="0 0 44 30" fill="currentColor" aria-hidden="true">${svg}</svg>${txt}</label>`).join("")}
  </div><small>사진이 작아서 깨져 보이면 '보통'이나 '작게'를 고르세요.</small></div>`;
};

// ── 화면 그리기 ──────────────────────────────
function renderSide() {
  $("#siteList").innerHTML = DATA.sites.map((s, i) => `<li>
    <button class="site-item ${cur.kind === "site" && cur.i === i ? "on" : ""}" data-act="pick" data-i="${i}">
      <span class="thumb" ${bg(s.image)}></span>
      <span><b>${esc(s.project?.title || "(제목 없음)")}</b><small>${esc(s.name || s.id)} · ${esc(s.category?.scale || "")}</small></span>
    </button>
    <span class="order"><button data-act="site-up" data-i="${i}" aria-label="위로">▲</button><button data-act="site-down" data-i="${i}" aria-label="아래로">▼</button></span>
  </li>`).join("");
  $("#aboutItem").classList.toggle("on", cur.kind === "about");
}

function render() {
  renderSide();
  if (cur.kind === "about") return renderAbout();
  const s = DATA.sites[cur.i];
  if (!s) { editor.innerHTML = `<p class="empty">왼쪽에서 프로젝트를 고르거나 새로 만드세요.</p>`; return; }
  const TABS = [["basic", "기본 · 카드"], ["city", "도시 정보"], ["detail", "상세 페이지"], ["related", `비슷한 도시 (${s.related.length})`]];
  editor.innerHTML = `
    <div class="ed-head"><div class="grow"><h1>${esc(s.project?.title || "(제목 없음)")}</h1><p>${esc(s.name)} · ${esc(s.region)} · ID: ${esc(s.id)}</p></div>
      <a class="btn small ghost" href="project.html?id=${encodeURIComponent(s.id)}" target="_blank">상세 페이지 보기 ↗</a>
      <button class="btn small danger" data-act="del-site">프로젝트 삭제</button></div>
    <nav class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-act="tab" data-tab="${k}">${t}</button>`).join("")}</nav>
    <div id="tabBody">${({ basic: tBasic, city: tCity, detail: tDetail, related: tRelated })[tab](s)}</div>`;
}

const scaleOpts = () => Object.entries(DATA.scales).map(([k, v]) => [k, `${k} · ${v.ko}`]);
function tBasic(s) {
  return `
  <section class="panel"><h2>카드 · 팝업에 보이는 내용</h2>
    <div class="grid">
      ${field("작품 제목", "project.title", { wide: true })}
      ${field("연도 · 학기", "project.year", { ph: "예: 2024 / 4학년 1학기" })}
      ${field("범주", "category.scale", { type: "select", options: scaleOpts() })}
      ${field("세부 태그", "category.type", { kind: "csv", hint: "쉼표로 구분 (예: Renovation, Education)" })}
      ${field("작품 한 줄 설명", "project.desc", { type: "textarea", wide: true })}
      ${imgOne("메인 사진 (도시 탭 큰 카드 · 지도 팝업)", "image", s.id)}
    </div></section>
  <section class="panel"><h2>사이트(장소)</h2>
    <div class="grid">
      ${field("지명", "name", { ph: "예: 도계읍" })}
      ${field("지역", "region", { ph: "예: 강원 삼척시" })}
      ${field("도시 유형", "cityType", { ph: "예: 폐광 지역" })}
      ${field("위도", "lat", { type: "number", hint: "구글 지도에서 우클릭 → 첫 줄 숫자" })}
      ${field("경도", "lng", { type: "number" })}
      ${field("프로젝트 ID", "id", { readonly: true, hint: "주소에 쓰이는 이름 (만든 뒤에는 바꿀 수 없음)" })}
    </div></section>`;
}
function tCity(s) {
  return `<section class="panel"><h2>도시 정보 <small style="color:var(--mute);font-weight:400">지도 팝업 · '도시 정보 더 보기'</small></h2>
    <div class="grid">
      ${field("도시 설명", "city.desc", { type: "textarea", rows: 4, wide: true })}
      ${kv("도시 정보 표", "city.facts")}
      ${field("현황과 과제 (한 줄에 하나)", "city.issues", { type: "textarea", kind: "lines", rows: 4, wide: true })}
      ${field("잠재력 (한 줄에 하나)", "city.potential", { type: "textarea", kind: "lines", rows: 4, wide: true })}
    </div></section>`;
}
function tDetail(s) {
  const d = s.detail;
  if (!d) return `<section class="panel"><p class="empty">상세 페이지가 없습니다.<br><br><button class="btn primary" data-act="make-detail">상세 페이지 만들기</button></p></section>`;
  return `
  <section class="panel"><h2>머리말</h2>
    <div class="grid">
      ${field("큰 제목", "detail.subtitle", { wide: true })}
      ${field("부제", "detail.title", { wide: true })}
      ${field("수업 · 공모전", "detail.no", { wide: true })}
      ${field("시놉시스", "detail.synopsis", { type: "textarea", rows: 4, wide: true })}
      ${kv("정보 표 (위치 · 대지 · 프로그램 등)", "detail.info")}
    </div></section>
  <section class="panel"><h2>대표 이미지</h2><p class="hint">갤러리 맨 앞에 크게 보이는 사진. 첫 장이 가장 먼저 보입니다.</p>
    ${imgList("", "detail.hero", s.id, { firstBadge: "첫 화면" })}</section>
  <section class="panel"><h2><span class="grow">섹션</span><button class="btn small" data-act="sec-add">+ 섹션 추가</button></h2>
    <p class="hint">제목을 비우면 바로 위 섹션에 이어 붙는 사진 묶음이 됩니다. 사진 배치로 한 줄에 몇 장씩 보일지 정합니다.</p>
    ${d.sections.length ? d.sections.map((sec, i) => `
      <div class="blk">
        <div class="blk-head"><span class="num">${i + 1}</span><b>${esc(sec.title || "(제목 없음 · 이어 붙임)")}</b>
          <button class="btn small" data-act="sec-up" data-i="${i}" aria-label="위로">▲</button>
          <button class="btn small" data-act="sec-down" data-i="${i}" aria-label="아래로">▼</button>
          <button class="btn small danger" data-act="sec-del" data-i="${i}">삭제</button></div>
        <div class="grid">
          ${field("섹션 제목", `detail.sections.${i}.title`, { ph: "예: Site, Concept, Plan" })}
          ${field("설명", `detail.sections.${i}.text`, { type: "textarea", wide: true })}
          ${layoutPick(`detail.sections.${i}.layout`)}
          ${sizePick(`detail.sections.${i}.size`)}
          ${imgList("사진", `detail.sections.${i}.images`, s.id)}
        </div></div>`).join("") : `<p class="empty">섹션이 없습니다.</p>`}
  </section>
  <section class="panel"><h2>노드 · 세부 이미지 <small style="color:var(--mute);font-weight:400">선택</small></h2>
    <div class="grid">
      ${field("제목", "detail.nodesTitle", { ph: "예: Node" })}
      ${field("설명", "detail.nodesText", { type: "textarea", wide: true })}
      ${layoutPick("detail.featuredLayout", "크게 보일 사진 · 배치")}
      ${sizePick("detail.featuredSize", "크게 보일 사진 · 크기")}
      ${imgList("크게 보일 사진 (2장 권장)", "detail.featured", s.id, { caps: true })}
      ${layoutPick("detail.nodesLayout", "작은 사진 격자 · 배치")}
      ${sizePick("detail.nodesSize", "작은 사진 격자 · 크기")}
      ${imgList("작은 사진 격자", "detail.nodes", s.id, { caps: true })}
    </div></section>
  <section class="panel"><h2>제출 패널</h2>
    <div class="grid">
      ${layoutPick("detail.panelsLayout")}
      ${sizePick("detail.panelsSize")}
      ${imgList("패널 이미지", "detail.panels", s.id)}
      ${imgOne("패널 PDF (선택)", "detail.pdf", s.id, ".pdf,application/pdf")}
    </div></section>`;
}
function tRelated(s) {
  return `<section class="panel"><h2><span class="grow">비슷한 유형의 도시 (서브 프로젝트)</span><button class="btn small" data-act="rel-add">+ 도시 추가</button></h2>
    <p class="hint">순서대로 도시 탭 큰 카드 옆에 2장씩 쌓이고, 3곳 이상이면 ‹ › 버튼으로 넘겨 봅니다. 위도 · 경도를 넣으면 지도에 핀이 생깁니다.</p>
    ${s.related.length ? s.related.map((r, j) => `
      <div class="blk">
        <div class="blk-head"><span class="num">${j + 1}</span><b>${esc(r.name || "(이름 없음)")}</b>
          <button class="btn small" data-act="rel-up" data-i="${j}" aria-label="앞으로">▲</button>
          <button class="btn small" data-act="rel-down" data-i="${j}" aria-label="뒤로">▼</button>
          <button class="btn small danger" data-act="rel-del" data-i="${j}">삭제</button></div>
        <div class="grid">
          ${field("도시 이름", `related.${j}.name`)}
          ${field("지역", `related.${j}.region`)}
          ${field("위도", `related.${j}.lat`, { type: "number" })}
          ${field("경도", `related.${j}.lng`, { type: "number" })}
          ${imgOne("사진", `related.${j}.image`, "related")}
          ${field("사진 출처", `related.${j}.credit`, { wide: true, ph: "예: 사진: 촬영자 / CC BY-SA 4.0 · Wikimedia Commons", hint: "남의 사진이면 라이선스와 출처를 꼭 적어주세요" })}
          ${field("설명", `related.${j}.desc`, { type: "textarea", wide: true })}
          ${field("이 사이트와 비슷한 점", `related.${j}.why`, { type: "textarea", wide: true })}
          ${field("참고할 점", `related.${j}.lesson`, { wide: true })}
          ${kv("정보 표", `related.${j}.facts`)}
        </div></div>`).join("") : `<p class="empty">아직 비슷한 도시가 없습니다.</p>`}
  </section>`;
}
function renderAbout() {
  editor.innerHTML = `
    <div class="ed-head"><div class="grow"><h1>소개 (나)</h1><p>지도 제주 핀 팝업과 '소개' 탭에 보입니다.</p></div></div>
    <section class="panel"><div class="grid">
      ${field("이름", "name")}
      ${field("출신", "hometown")}
      ${field("한 줄 소개", "tagline", { wide: true })}
      ${field("자기소개", "desc", { type: "textarea", rows: 6, wide: true })}
      ${kv("정보 (학교 · 관심 · 연락 등)", "facts")}
      ${imgOne("사진", "image", "about")}
      ${field("지도 핀 위도", "pin.0", { type: "number" })}
      ${field("지도 핀 경도", "pin.1", { type: "number" })}
    </div></section>
    <section class="panel">
      <h2>연락하기 카드</h2>
      <p class="hint">상단 '연락하기' 버튼을 누르면 뜨는 카드입니다. 비워 둔 칸은 카드에 나오지 않습니다.</p>
      <div class="grid">
        ${field("소개 멘트", "contact.message", { type: "textarea", rows: 3, wide: true })}
        ${field("메일", "contact.email", { ph: "예: name@naver.com" })}
        ${field("인스타그램", "contact.instagram", { ph: "예: @kimhyunjin.arch", hint: "@아이디만 써도 됩니다" })}
        ${field("전화번호", "contact.phone", { ph: "예: 010-1234-5678", hint: "공개 사이트에 그대로 보입니다" })}
      </div>
    </section>`;
}

// ── 입력 반영 ────────────────────────────────
editor.addEventListener("input", e => {
  const t = e.target;
  const kvBox = t.closest("[data-kv]");
  if (kvBox) { syncKv(kvBox); return markDirty(); }
  const p = t.dataset.path; if (!p) return;
  const k = t.dataset.kind;
  let v = t.value;
  if (k === "number") v = v === "" ? null : parseFloat(v);
  else if (k === "lines") v = v.split("\n").map(x => x.trim()).filter(Boolean);
  else if (k === "csv") v = v.split(",").map(x => x.trim()).filter(Boolean);
  set(root(), p, v);
  markDirty();
  if (/^project\.title$|^name$/.test(p)) { renderSide(); const h = $(".ed-head h1"); if (h && p === "project.title") h.textContent = v || "(제목 없음)"; }
});
function syncKv(box) {
  const o = {};
  $$(".kv-row", box).forEach(r => { const k = $(".kv-k", r).value.trim(); if (k) o[k] = $(".kv-v", r).value; });
  set(root(), box.dataset.kv, o);
}

// ── 버튼 동작 ────────────────────────────────
const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, i = +b.dataset.i, p = b.dataset.path;
  const s = DATA.sites[cur.i];
  const change = () => { markDirty(); render(); };

  switch (a) {
    case "pick": cur = { kind: "site", i }; tab = "basic"; render(); editor.focus(); scrollTo(0, 0); break;
    case "pick-about": cur = { kind: "about" }; render(); editor.focus(); break;
    case "tab": tab = b.dataset.tab; render(); break;
    case "site-up": case "site-down":
      if (move(DATA.sites, i, a === "site-up" ? -1 : 1)) { if (cur.kind === "site") cur.i = DATA.sites.indexOf(s); change(); } break;
    case "new-site": {
      const id = (prompt("새 프로젝트 ID (영문 소문자 · 숫자 · -)\n예: seoul-library") || "").trim().toLowerCase();
      if (!id) return;
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) return alert("영문 소문자 · 숫자 · - 만 쓸 수 있습니다.");
      if (DATA.sites.some(x => x.id === id)) return alert("이미 있는 ID입니다.");
      DATA.sites.push(blankSite(id));
      cur = { kind: "site", i: DATA.sites.length - 1 }; tab = "basic"; change(); break;
    }
    case "del-site":
      if (!confirm(`"${s.project?.title || s.id}" 프로젝트를 목록에서 삭제할까요?\n(사진 파일은 폴더에 그대로 남고, 저장 전에는 되돌릴 수 있도록 새로고침하면 취소됩니다)`)) return;
      DATA.sites.splice(cur.i, 1); cur.i = Math.max(0, cur.i - 1); change(); break;
    case "make-detail":
      s.detail = { no: "", title: "", subtitle: s.project?.title || "", synopsis: "", info: {}, hero: s.image ? [s.image] : [], sections: [], panels: [] }; change(); break;

    case "kv-add": { const box = $(`[data-kv="${p}"]`); box.insertAdjacentHTML("beforeend", kvRow()); $$(".kv-k", box).pop().focus(); break; }
    case "kv-del": { const box = b.closest("[data-kv]"); b.closest(".kv-row").remove(); syncKv(box); markDirty(); break; }

    case "one-up": {
      const files = await pick(false, b.dataset.accept); if (!files.length) return;
      const [path] = await upload(files, b.dataset.folder); if (path) { set(root(), p, path); change(); } break;
    }
    case "one-clear": set(root(), p, ""); change(); break;
    case "li-add": {
      const files = await pick(true); if (!files.length) return;
      await addToList(p, files, b.dataset.folder, !!b.dataset.caps); break;
    }
    case "li-left": case "li-right": { const arr = get(root(), p); if (move(arr, i, a === "li-left" ? -1 : 1)) change(); break; }
    case "li-del": { const arr = get(root(), p); arr.splice(i, 1); change(); break; }

    case "sec-add": s.detail.sections.push({ title: "", text: "", layout: "auto", images: [] }); change(); break;
    case "sec-up": case "sec-down": if (move(s.detail.sections, i, a === "sec-up" ? -1 : 1)) change(); break;
    case "sec-del": if (confirm("이 섹션을 삭제할까요?")) { s.detail.sections.splice(i, 1); change(); } break;

    case "rel-add": s.related.push({ name: "", region: "", lat: null, lng: null, image: "", credit: "", desc: "", why: "", facts: {}, lesson: "" }); change(); break;
    case "rel-up": case "rel-down": if (move(s.related, i, a === "rel-up" ? -1 : 1)) change(); break;
    case "rel-del": if (confirm(`"${s.related[i].name || "이 도시"}"를 삭제할까요?`)) { s.related.splice(i, 1); change(); } break;
  }
});
async function addToList(path, files, folder, caps) {
  const paths = await upload(files, folder);
  if (!paths.length) return;
  let arr = get(root(), path);
  if (!Array.isArray(arr)) { arr = []; set(root(), path, arr); }
  arr.push(...paths.map(src => caps ? { src, cap: "" } : src));
  markDirty(); render();
}
// 끌어다 놓기로 사진 추가
editor.addEventListener("dragover", e => { const d = e.target.closest(".drop"); if (d) { e.preventDefault(); d.classList.add("over"); } });
editor.addEventListener("dragleave", e => e.target.closest(".drop")?.classList.remove("over"));
editor.addEventListener("drop", e => {
  const d = e.target.closest(".drop"); if (!d) return;
  e.preventDefault(); d.classList.remove("over");
  const files = [...e.dataTransfer.files].filter(f => f.type.startsWith("image/"));
  if (files.length) addToList(d.dataset.path, files, d.dataset.folder, !!d.dataset.caps);
});

function blankSite(id) {
  return {
    id, name: "", region: "", lat: 36.5, lng: 127.8, image: "", cityType: "",
    category: { scale: Object.keys(DATA.scales)[0] || "Architecture", type: [] },
    city: { desc: "", facts: {}, issues: [], potential: [] },
    project: { title: "새 프로젝트", year: "", desc: "" },
    detail: { no: "", title: "", subtitle: "새 프로젝트", synopsis: "", info: {}, hero: [], sections: [], panels: [] },
    related: []
  };
}

// ── 시작 ─────────────────────────────────────
(async () => {
  try {
    const r = await fetch("api/data", { cache: "no-store" });
    if (!r.ok) throw 0;
    DATA = await r.json();
    status("불러옴");
    render();
  } catch {
    $("#offline").hidden = false;
    editor.innerHTML = `<p class="empty">데이터를 불러올 수 없습니다.</p>`;
  }
})();
