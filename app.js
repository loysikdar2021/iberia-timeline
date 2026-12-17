(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const E = EVENTS, byId = {}, NAMES = {portugal: "Portugal", spain: "Spain", shared: "Shared"};
  E.forEach((e, i) => { e.i = i; e.n = String(i + 1).padStart(2, "0"); e.to = []; e.pic = CREDITS[e.id] || {}; byId[e.id] = e; });
  E.forEach(e => e.from.forEach(f => byId[f].to.push(e.id)));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const state = {q: "", track: "all", era: "", theme: "", active: 0, pair: []};
  const pos = p => p ? ` style="object-position:${p}"` : "";

  /* ---------- opening globe ---------- */
  const PERIODS = [[359, "Carboniferous"], [299, "Permian"], [252, "Triassic"], [201, "Jurassic"], [145, "Cretaceous"], [66, "Paleogene"], [23, "Neogene"], [2.6, "Today"]];
  const hero = new Globe($("heroGlobe")), age = $("age"), play = $("play");
  let playing = false, heroRaf, last;
  function setAge(ma) {
    hero.at(ma); age.value = 350 - ma;
    const p = PERIODS.filter(x => x[0] >= ma).pop()[1];
    const t = ma < 1 ? "Today" : `${Math.round(ma)} million years ago`;
    $("ageText").innerHTML = ma < 1 ? "<b>Today</b>" : `<b>${t}</b> ${p}`;
    age.setAttribute("aria-valuetext", t);
  }
  let ma = 350;
  function tick(now) {
    if (!playing) return;
    ma = Math.max(0, ma - Math.min(60, now - last) * 0.021); last = now; setAge(ma);
    if (ma <= 0) return setPlay(false);
    heroRaf = requestAnimationFrame(tick);
  }
  function setPlay(on) {
    playing = on; play.textContent = on ? "❚❚" : "▶"; play.setAttribute("aria-label", on ? "Pause the globe" : "Play the globe");
    cancelAnimationFrame(heroRaf);
    if (on) { if (ma <= 0) ma = 350; hero.free = false; last = performance.now(); heroRaf = requestAnimationFrame(tick); }
  }
  play.onclick = () => setPlay(!playing);
  age.oninput = () => { setPlay(false); ma = 350 - age.value; hero.free = false; setAge(ma); };
  setAge(calm.matches ? 200 : 350); if (calm.matches) ma = 200;
  setPlay(!calm.matches);
  new IntersectionObserver(([x]) => {
    document.body.classList.toggle("past-hero", !x.isIntersecting);
    if (!x.isIntersecting && playing) setPlay(false);
  }, {threshold: 0.12}).observe($("top"));

  /* ---------- timeline ---------- */
  const themes = [...new Set(E.flatMap(e => e.themes))].sort();
  $("theme").insertAdjacentHTML("beforeend", themes.map(t => `<option>${t}</option>`).join(""));
  $("era").insertAdjacentHTML("beforeend", ERAS.map(r => `<option value="${r.id}">${r.name}</option>`).join(""));

  const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  E.forEach(e => e.hay = plain([e.title, e.date, e.place, e.summary, e.body, e.why, e.themes.join(" "), e.facts.flat().join(" ")].join(" ")));
  const visible = () => { const words = plain(state.q).split(/\s+/).filter(Boolean); return E.filter(e =>
    (state.track === "all" || e.track === state.track) && (!state.era || e.era === state.era) &&
    (!state.theme || e.themes.includes(state.theme)) && words.every(w => e.hay.includes(w))); };

  const card = e => `<li class="ev ${e.track}" id="ev-${e.id}" data-i="${e.i}">
    <button type="button" class="card" data-open="${e.id}">
      <span class="pic"><img src="images/thumb/${e.n}.jpg" alt="" width="640" height="427" loading="lazy"${pos(e.pic.focus)}></span>
      <span class="txt"><span class="date">${e.date}</span><span class="ttl">${e.title}</span><span class="sum">${e.summary}</span>
      <span class="who">${NAMES[e.track]}</span></span>
    </button></li>`;

  let rows = [];
  function render() {
    const v = visible(); let era = "", html = "";
    for (const e of v) {
      if (e.era !== era) { era = e.era; const r = ERAS.find(x => x.id === era); html += `<li class="era"><h2>${r.name}</h2><p>${r.span}</p></li>`; }
      html += card(e);
    }
    $("list").innerHTML = html;
    $("count").innerHTML = v.length === E.length ? `${E.length} events` :
      v.length ? `${v.length} of ${E.length} events <button type="button" id="clear">Show all</button>` :
      `No events match. <button type="button" id="clear">Show all</button>`;
    if ($("clear")) $("clear").onclick = clear;
    rows = [...document.querySelectorAll(".ev")];
    document.querySelector(".heads").hidden = state.track !== "all";
    drawRail(); onScroll();
  }
  function syncControls() {
    $("q").value = state.q; $("era").value = state.era; $("theme").value = state.theme;
    document.querySelectorAll("[data-track]").forEach(b => b.setAttribute("aria-pressed", b.dataset.track === state.track));
  }
  function clear() { Object.assign(state, {q: "", track: "all", era: "", theme: ""}); syncControls(); render(); }
  $("q").oninput = e => { state.q = e.target.value; render(); };
  $("era").onchange = e => { state.era = e.target.value; render(); };
  $("theme").onchange = e => { state.theme = e.target.value; render(); };
  document.querySelectorAll("[data-track]").forEach(b => b.onclick = () => { state.track = b.dataset.track; syncControls(); render(); });

  /* ---------- map that follows the page ---------- */
  const stage = new Globe($("stageMap"));
  const keyFor = e => e.ma ? "The outlines are today's coastlines, moved to where their plates were. Sea level changed too." :
    e.line ? "The red line is the treaty's dividing line, approximately." :
    e.route ? "The route is approximate." : "Today's coast and border, for orientation.";
  let lock = 0;
  function activate(i, instant) {
    state.active = i; const e = E[i];
    $("stageDate").textContent = e.date; $("stageTitle").textContent = e.title; $("stagePlace").textContent = e.place; $("stageKey").textContent = keyFor(e);
    stage.show(e, instant);
    rows.forEach(r => r.classList.toggle("on", +r.dataset.i === i));
    $("pos").value = i; $("pos").setAttribute("aria-valuetext", `${e.title}, ${e.date}`);
    $("now").innerHTML = `<b>${e.title}</b> <span>${e.date}</span>`;
    const v = visible(), at = v.indexOf(e); $("prev").disabled = at === 0; $("next").disabled = at === v.length - 1;
    drawArcs();
  }
  function onScroll() {
    if (performance.now() < lock || !rows.length) return;
    const mid = innerHeight * .42; let best = null, d = 1e9;
    for (const r of rows) { const b = r.getBoundingClientRect(), x = Math.abs(b.top + Math.min(b.height, 500) / 2 - mid); if (x < d) { d = x; best = r; } }
    if (best && (+best.dataset.i !== state.active || !best.classList.contains("on"))) activate(+best.dataset.i);
  }
  let queued; addEventListener("scroll", () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; onScroll(); }); }, {passive: true});

  function go(i, smooth = true) {
    const e = E[i]; if (!visible().includes(e)) clear();
    const r = $("ev-" + e.id), b = r.getBoundingClientRect();
    lock = performance.now() + (smooth && !calm.matches ? 900 : 120);
    scrollTo({top: scrollY + b.top - Math.max(90, (innerHeight - b.height) * .4), behavior: smooth && !calm.matches ? "smooth" : "instant"});
    activate(i);
  }
  const step = d => { const v = visible(), at = v.indexOf(E[state.active]), n = v[at + d]; if (n) go(n.i); };
  $("prev").onclick = () => step(-1); $("next").onclick = () => step(1);

  /* ---------- scrubber: one slot per event, so 350 million years and 350 years both stay legible ---------- */
  const rail = $("pos"); rail.max = E.length - 1;
  rail.oninput = () => go(+rail.value, false);
  $("eras").innerHTML = ERAS.map(r => { const n = E.filter(e => e.era === r.id).length; return `<button type="button" data-era="${r.id}" style="flex:${n}" title="${r.name}, ${r.span}" aria-label="${r.name}">${({first: "Peoples", anc: "Rome on"})[r.id] || r.name}</button>`; }).join("");
  $("eras").onclick = e => { const id = e.target.dataset.era; if (id) go(E.findIndex(x => x.era === id)); };
  let railW = 0; const X = i => (i + .5) / E.length * railW;
  function drawRail() { railW = $("arcs").getBoundingClientRect().width; drawArcs(); }
  function drawArcs() {
    if (!railW) return;
    const a = E[state.active], seen = new Set(visible()), Y = 44;
    const arc = (p, q, c) => { const x1 = X(p), x2 = X(q), h = Math.min(38, 8 + Math.abs(x2 - x1) * .22); return `<path class="${c}" d="M${x1},${Y}C${x1},${Y - h * 1.3} ${x2},${Y - h * 1.3} ${x2},${Y}"/>`; };
    $("arcs").innerHTML = a.from.map(f => arc(byId[f].i, a.i, "in")).join("") + a.to.map(t => arc(a.i, byId[t].i, "out")).join("") +
      E.map(e => `<circle class="${e.track}${seen.has(e) ? "" : " off"}" cx="${X(e.i)}" cy="${Y}" r="${e === a ? 7 : 3.6}"/>`).join("");
    document.querySelectorAll("#eras button").forEach(b => b.classList.toggle("on", b.dataset.era === a.era));
    document.querySelector("#scrubKey .in").hidden = !a.from.length; document.querySelector("#scrubKey .out").hidden = !a.to.length;
  }
  new ResizeObserver(drawRail).observe($("arcs"));

  /* ---------- event detail ---------- */
  const detail = $("detail"); let dGlobe;
  const credit = e => { const c = e.pic; if (!c.page) return "";
    return `<span class="credit">${esc(c.artist || "Unknown author")}, ${c.licenseUrl ? `<a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a>` : esc(c.license)}, <a href="${esc(c.page)}" target="_blank" rel="noopener">Wikimedia Commons</a></span>`; };
  const linkList = (title, ids) => ids.length ? `<div><h3>${title}</h3><ul class="links">${ids.map(id => { const x = byId[id];
    return `<li><button type="button" data-open="${id}"><img src="images/thumb/${x.n}.jpg" alt="" loading="lazy"${pos(x.pic.focus)}><span><b>${x.title}</b>${x.date}</span></button></li>`; }).join("")}</ul></div>` : "";
  function open(id, push = true) {
    const e = byId[id], v = visible(), at = v.indexOf(e), prev = v[at - 1], next = at >= 0 ? v[at + 1] : null;
    const picked = state.pair.includes(id);
    detail.innerHTML = `
      <div class="d-bar"><button type="button" data-open="${prev ? prev.id : ""}" ${prev ? "" : "disabled"}>← Earlier</button>
        <button type="button" data-open="${next ? next.id : ""}" ${next ? "" : "disabled"}>Later →</button>
        <button type="button" class="x" data-close aria-label="Close">✕</button></div>
      <figure><a href="images/${e.n}.jpg" target="_blank" rel="noopener" aria-label="Open the full picture"><img src="images/${e.n}.jpg" alt="${esc(e.pic.cap || e.title)}"></a>
        <figcaption>${esc(e.pic.cap || "")} ${credit(e)}</figcaption></figure>
      <div class="d-body ${e.track}">
        <p class="date">${e.date}</p><h2 id="dTitle" tabindex="-1">${e.title}</h2>
        <p class="d-place">${e.place}</p>
        <p>${e.body}</p>
        <h3>Why it matters</h3><p>${e.why}</p>
        <dl>${e.facts.map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join("")}</dl>
        <div class="d-map"><canvas id="dMap" role="img" aria-label="Map: ${esc(e.place)}"></canvas><p>${keyFor(e)} Drag to turn the globe.</p></div>
        <div class="d-links">${linkList("What led here", e.from)}${linkList("What it led to", e.to)}</div>
        <p class="d-act"><button type="button" class="plain" data-pair="${id}">${picked ? "Picked for comparison" : "Compare with another event"}</button>
          <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(e.wiki)}" target="_blank" rel="noopener">Read more on Wikipedia</a></p>
      </div>`;
    if (!detail.open) detail.showModal();
    detail.scrollTop = 0; $("dTitle").focus({preventScroll: true});
    dGlobe = new Globe($("dMap")); dGlobe.show(e, true);
    if (push) history.replaceState(null, "", "#" + id);
    if (visible().includes(e)) go(e.i, false);
  }
  detail.addEventListener("close", () => { history.replaceState(null, "", location.pathname + location.search); const b = document.querySelector(`.card[data-open="${E[state.active].id}"]`); if (b) b.focus({preventScroll: true}); });

  /* ---------- compare ---------- */
  const compare = $("compare");
  function chain(a, b) { // shortest run of "led to" links from the earlier event to the later one
    const seen = {[a]: null}, q = [a];
    while (q.length) { const x = q.shift(); if (x === b) { const p = []; for (let k = b; k !== null; k = seen[k]) p.unshift(k); return p; }
      for (const t of byId[x].to) if (!(t in seen)) { seen[t] = x; q.push(t); } }
    return null;
  }
  const ago = e => e.start < -10000 ? -e.start : new Date().getFullYear() - e.start;
  function gap(a, b) {
    const y = Math.abs(ago(a) - ago(b));
    if (y < 1) return "They began in the same year.";
    if (y >= 1e6) return `They are about ${Math.round(y / 1e6).toLocaleString("en")} million years apart.`;
    return `They began about ${(y >= 5000 ? Math.round(y / 1000) * 1000 : Math.round(y)).toLocaleString("en")} ${Math.round(y) === 1 ? "year" : "years"} apart.`;
  }
  const PRESETS = [["quake", "peninsular"], ["gama", "magellan"], ["carnation", "transition"], ["caliphate", "quixote"], ["pyrite", "euro"]];
  function openCompare(a, b) {
    a = a || state.pair[0] || "carnation"; b = b || state.pair[1] || (a === "transition" ? "carnation" : "transition");
    if (byId[a].i > byId[b].i) [a, b] = [b, a]; state.pair = [a, b];
    const A = byId[a], B = byId[b], both = A.themes.filter(t => B.themes.includes(t)), path = a !== b && chain(a, b);
    const opts = id => ERAS.map(r => `<optgroup label="${r.name}">${E.filter(e => e.era === r.id).map(e => `<option value="${e.id}" ${e.id === id ? "selected" : ""}>${e.title}</option>`).join("")}</optgroup>`).join("");
    const side = (e, n) => `<section class="${e.track}"><label>${n}<select data-side>${opts(e.id)}</select></label><img src="images/thumb/${e.n}.jpg" alt=""${pos(e.pic.focus)}>
      <p class="date">${e.date}</p><h3>${e.title}</h3><p>${e.summary}</p><p>${e.why}</p></section>`;
    const ask = `Compare these two events in the history of Portugal and Spain: "${A.title}" (${A.date}) and "${B.title}" (${B.date}). What did they have in common, how did they differ, and did the first influence the second? Say where historians disagree.`;
    compare.innerHTML = `<div class="d-bar"><h2 id="cTitle">Compare two events</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
      <p class="presets">Try: ${PRESETS.map(p => `<button type="button" data-preset="${p}">${byId[p[0]].title} vs. ${byId[p[1]].title}</button>`).join("")}</p>
      <div class="pair">${side(A, "Earlier")}${side(B, "Later")}</div>
      <div class="verdict"><p>${a === b ? "Choose two different events." : gap(A, B)} ${both.length && a !== b ? `Both are about ${both.join(" and ").toLowerCase()}.` : ""}</p>
        ${path ? `<p>One thread on this timeline runs from the first to the second:</p><ol class="chain">${path.map(id => `<li><button type="button" data-open="${id}">${byId[id].title}</button></li>`).join("")}</ol>` : a !== b ? "<p>No chain of causes on this timeline joins them.</p>" : ""}
        <p class="ask"><button type="button" class="plain" id="copyAsk">Copy a question for an AI assistant</button> <span role="status"></span></p></div>`;
    compare.querySelectorAll("[data-side]").forEach((s, i) => s.onchange = () => openCompare(...(i ? [a, s.value] : [s.value, b])));
    $("copyAsk").onclick = async ev => {
      const out = ev.target.nextElementSibling;
      try { await navigator.clipboard.writeText(ask); out.textContent = "Copied. Paste it into Claude, Gemini or ChatGPT."; }
      catch { out.textContent = ask; }
    };
    if (!compare.open) compare.showModal();
  }
  $("openCompare").onclick = () => openCompare();

  /* ---------- about ---------- */
  const about = $("about");
  $("openAbout").onclick = () => {
    about.innerHTML = `<div class="d-bar"><h2 id="aTitle">About this timeline</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
      <div class="a-body"><p>Events on the left belong mainly to Portugal, those on the right mainly to Spain, and those in the middle to both. Events are evenly spaced, not to scale: drawn to scale, everything since the Romans would be thinner than a hair.</p>
      <p>"Led here" and "led to" links show influence, as judged by the author of this page. History rarely has a single cause.</p>
      <h3>Maps</h3><p>Plate movements: Merdith and others, 2021, through the <a href="https://gws.gplates.org" target="_blank" rel="noopener">GPlates Web Service</a>. Modern coastlines, rivers and borders: <a href="https://www.naturalearthdata.com" target="_blank" rel="noopener">Natural Earth</a>. Maps use today's coastline and border throughout. Voyage routes are approximate.</p>
      <h3>Pictures</h3><ul class="credits">${E.map(e => `<li><b>${e.title}.</b> ${esc(e.pic.file || "")}. ${credit(e)}. Resized.</li>`).join("")}</ul></div>`;
    about.showModal();
  };

  /* ---------- shared wiring ---------- */
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), p = e.target.closest("[data-pair]"), s = e.target.closest("[data-preset]");
    if (o && o.dataset.open) { if (compare.open) compare.close(); open(o.dataset.open); }
    else if (p) { const id = p.dataset.pair; detail.close(); openCompare(id, state.pair.find(x => x !== id)); }
    else if (s) openCompare(...s.dataset.preset.split(","));
    else if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
    else if (e.target.tagName === "DIALOG") e.target.close();
  });
  addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d || compare.open || about.open) return;
    e.preventDefault();
    if (detail.open) { const b = detail.querySelectorAll(".d-bar [data-open]")[d > 0 ? 1 : 0]; if (!b.disabled) b.click(); } else step(d);
  });
  // A missing picture leaves a plain tile rather than a broken-image icon.
  document.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.classList.add("gone"); }, true);

  render(); activate(0, true);
  const hash = () => { const id = decodeURIComponent(location.hash.slice(1)); if (byId[id]) open(id, false); };
  addEventListener("hashchange", hash); hash();
})();
