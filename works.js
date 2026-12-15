const typeNav = document.getElementById("typeNav");
const worksList = document.getElementById("worksList");
const detail = document.getElementById("workDetail");
const detailMedia = document.getElementById("detailMedia");
const detailText = document.getElementById("detailText");

let currentType = "all";
let openedId = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function worksOf(type) {
  return type === "all" ? worksData : worksData.filter((work) => work.type === type);
}

function typeLabel(work) {
  return workTypes.find((type) => type.id === work.type).label;
}

function altText(work) {
  return work.title || `${work.kind || typeLabel(work)}の作品`;
}

/* ---- YouTube ---- */

function youTubeId(url) {
  const match = url.match(/(?:watch\?v=|embed\/|shorts\/|youtu\.be\/)([\w-]{11})/);
  return match ? match[1] : "";
}

function isShort(work) {
  return work.type === "video" && work.src.includes("/shorts/");
}

// 大きいサムネイルが無い動画では、120pxの代替画像が返るので次の候補に切り替える
function setYouTubeThumbnail(img, work) {
  const names = isShort(work) ? ["oardefault", "hqdefault"] : ["maxresdefault", "hqdefault"];
  const tryNext = () => {
    const name = names.shift();
    if (name) img.src = `https://i.ytimg.com/vi/${youTubeId(work.src)}/${name}.jpg`;
  };
  img.addEventListener("error", tryNext);
  img.addEventListener("load", () => {
    if (img.naturalWidth <= 120) tryNext();
  });
  tryNext();
}

/* ---- 一覧 ---- */

function renderTabs() {
  typeNav.innerHTML = "";

  // 作品がまだ無い種別は出さない
  workTypes.filter((type) => worksOf(type.id).length > 0).forEach((type) => {
    const active = type.id === currentType;
    const button = el("button", active ? "type-link is-active" : "type-link", type.label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(active));
    button.addEventListener("click", () => {
      currentType = type.id;
      renderTabs();
      renderWorks();
      typeNav.querySelector(".is-active").focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    typeNav.appendChild(button);
  });
}

// 各作品の高さを行数に換算し、短い列から順に詰める
function layoutTiles(figures) {
  const spans = figures.map((figure) => Math.ceil(figure.getBoundingClientRect().height));
  figures.forEach((figure, i) => {
    figure.style.gridRowEnd = `span ${Math.max(spans[i], 1)}`;
  });
}

// 画像の読み込みや画面幅の変化で高さが変わったら、その作品だけ計算し直す
const tileObserver = new ResizeObserver((entries) => {
  layoutTiles(entries.map((entry) => entry.target).filter((node) => node.isConnected));
});

function createTile(work) {
  const figure = el("figure", "work-item");
  if (work.type === "video") figure.classList.add("is-video");
  if (isShort(work)) figure.classList.add("is-short");
  if (work.type === "web" || work.type === "3dcg") figure.classList.add("is-wide");

  const button = el("button", "work-item__open");
  button.type = "button";
  button.dataset.id = work.id;
  button.addEventListener("click", () => {
    history.pushState({ fromList: true }, "", `#${work.id}`);
    syncDetail();
  });

  const frame = el("span", "work-item__frame");
  const img = el("img");
  img.loading = "lazy";
  img.alt = altText(work);
  if (work.type === "video") setYouTubeThumbnail(img, work);
  else img.src = work.src;
  frame.appendChild(img);

  const caption = el("span", "work-item__caption");
  if (work.title) caption.appendChild(el("span", "", work.title));
  if (work.year) caption.appendChild(el("span", "work-item__year", work.year));

  button.append(frame, caption);
  figure.appendChild(button);
  return figure;
}

function renderWorks() {
  const works = worksOf(currentType);
  tileObserver.disconnect();
  worksList.classList.toggle("is-single", works.length === 1);
  worksList.classList.toggle("is-few", works.length > 1 && works.length <= 3);

  const figures = works.map(createTile);
  worksList.replaceChildren(...figures);
  layoutTiles(figures);
  figures.forEach((figure) => tileObserver.observe(figure));
}

/* ---- 解説画面(開いている作品はURLの#idで決まる) ---- */

function createDetailMedia(work) {
  if (work.type === "video") {
    const iframe = el("iframe", isShort(work) ? "is-short" : "");
    const start = work.src.match(/[?&]t=(\d+)/);
    iframe.src = `https://www.youtube.com/embed/${youTubeId(work.src)}${start ? `?start=${start[1]}` : ""}`;
    iframe.title = altText(work);
    iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    return iframe;
  }
  const img = el("img");
  img.src = work.src;
  img.alt = altText(work);
  return img;
}

function createDetailText(work) {
  const nodes = [];
  const kind = work.kind || typeLabel(work);

  const title = el("h2", "work-detail__title", work.title || kind);
  title.id = "detailTitle";
  nodes.push(title);

  const meta = [work.year, work.title ? kind : ""].filter(Boolean).join("・");
  if (meta) nodes.push(el("p", "work-detail__meta", meta));
  if (work.lead) nodes.push(el("p", "work-detail__lead", work.lead));
  (work.body || []).forEach((text) => nodes.push(el("p", "work-detail__body", text)));

  const memo = Object.entries(work.memo || {}).filter(([, value]) => value);
  if (memo.length) {
    const list = el("dl", "work-detail__memo");
    memo.forEach(([name, value]) => list.append(el("dt", "", name), el("dd", "", value)));
    nodes.push(list);
  }

  if (work.link) {
    const link = el("a", "work-detail__link", work.type === "web" ? "サイトを開く ↗" : "くわしく見る ↗");
    link.href = work.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    nodes.push(link);
  }
  return nodes;
}

function syncDetail() {
  const id = decodeURIComponent(location.hash.slice(1));
  const work = worksData.find((item) => item.id === id);

  if (!work) {
    const lastId = openedId;
    openedId = null;
    if (detail.open) detail.close();
    detailMedia.replaceChildren(); // 動画の再生を止める
    if (lastId) worksList.querySelector(`[data-id="${lastId}"]`)?.focus();
    return;
  }

  if (work.id === openedId) return;
  openedId = work.id;
  detailMedia.replaceChildren(createDetailMedia(work));
  detailText.replaceChildren(...createDetailText(work));
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
}

function closeDetail() {
  if (history.state?.fromList) {
    history.back(); // popstateでsyncDetailが呼ばれる
  } else {
    history.replaceState(null, "", location.pathname + location.search);
    syncDetail();
  }
}

// 表示中の種別の中で前後に移動する(端まで行ったら反対側へ)
function moveDetail(step) {
  const works = worksOf(currentType);
  const index = works.findIndex((work) => work.id === openedId);
  const next = works[(index + step + works.length) % works.length];
  history.replaceState(history.state, "", `#${next.id}`);
  syncDetail();
}

document.getElementById("detailClose").addEventListener("click", closeDetail);
document.getElementById("detailPrev").addEventListener("click", () => moveDetail(-1));
document.getElementById("detailNext").addEventListener("click", () => moveDetail(1));

detail.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDetail();
});
detail.addEventListener("close", () => {
  if (openedId) closeDetail();
});
detail.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") moveDetail(-1);
  if (event.key === "ArrowRight") moveDetail(1);
});

window.addEventListener("popstate", syncDetail);

renderTabs();
renderWorks();
syncDetail();
