/* 课程资料库 · 交互 v2（多校来源）
   数据来自 library-data*.js（由 大报告/工具/build_library.py 生成）。
   只负责筛选与拼链接，不请求后端、不缓存文件。 */
(function () {
  "use strict";

  var REG = window.XJ_LIB_SOURCES || [];
  var BASE = window.XJ_LIB_DATA;
  if (!BASE || !BASE.courses) {
    document.getElementById("list").innerHTML =
      '<p class="lb-empty">数据没有加载成功，请确认 library-data.js 与 library.html 在同一目录。</p>';
    return;
  }

  var DATA = {};
  var META = {};
  DATA.pku = BASE.courses;
  META.pku = BASE.meta;
  REG.forEach(function (r) { META[r.id] = META[r.id] || r; });
  Object.keys(window.XJ_LIB_EXTRA || {}).forEach(function (k) {
    DATA[k] = window.XJ_LIB_EXTRA[k].courses || [];
  });
  REG.forEach(function (r) {
    if (DATA[r.id]) r.courses = DATA[r.id];
    else r.courses = [];
  });
  var BY_ID = {};
  REG.forEach(function (r) {
    r.courses.forEach(function (c) {
      if (!c.src) c.src = r.id;
      BY_ID[c.id] = c;
    });
  });

  function reg(id) {
    for (var i = 0; i < REG.length; i++) if (REG[i].id === id) return REG[i];
    return REG[0];
  }

  var TYPE_ORDER = ["试卷", "答案", "课件", "笔记", "作业", "代码", "教材", "文档", "扫描", "资料", "文本", "其他"];

  // 常用简称，搜「高数」也能命中「高等数学」
  var ALIAS = {
    "高数": ["高等数学"], "线代": ["线性代数", "几何与代数"],
    "概统": ["概率论", "概率统计"], "数算": ["数据结构", "数据结构与算法"],
    "计概": ["计算概论", "程序设计"], "大物": ["大学物理", "大物", "力学", "电磁学"],
    "离散": ["集合论", "代数结构", "离散"], "模电": ["电子线路", "模拟电子", "模拟"],
    "数电": ["数字电路"], "通原": ["通信原理", "通信"],
    "电磁场": ["电磁场", "电磁学", "电动力学"], "os": ["操作系统", "计算机系统", "OS"],
    "db": ["数据库"], "复变": ["复变函数", "复变"], "计网": ["计算机网络"],
    "计组": ["计算机组织", "计算机系统"],
  };

  function encPath(p) {
    return p.split("/").map(encodeURIComponent).join("/");
  }
  function repoOf(c) { return reg(c.src).repo; }
  function brOf(c) { return c.br || "master"; }
  function viewUrl(c, p) {
    return "https://github.com/" + repoOf(c) + "/blob/" + brOf(c) + "/" + encPath(p);
  }
  function dlUrl(c, p) {
    return "https://gh-proxy.com/https://raw.githubusercontent.com/" + repoOf(c) + "/" + brOf(c) + "/" + encPath(p);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var $ = function (s) { return document.querySelector(s); };
  var listEl = $("#list");
  var countEl = $("#count");
  var emptyEl = $("#empty");
  var qEl = $("#q");
  var srcsEl = $("#cats");
  var typesEl = $("#types");

  var state = { q: "", src: "pku", type: "all", xj: false, ai: false };
  var openSet = new Set();
  var rowCache = {};
  var filled = {};
  var deepId = null;

  // ── 来源 chips ──
  function renderSources() {
    srcsEl.innerHTML = REG.map(function (r) {
      return '<button type="button" class="lb-chip' + (r.id === state.src ? " on" : "") +
        '" data-src="' + esc(r.id) + '" title="' + esc(r.note || "") + '">' +
        esc(r.name) + '<span class="n">' + r.c + "</span></button>";
    }).join("");
  }
  renderSources();

  srcsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-src]");
    if (!b) return;
    state.src = b.getAttribute("data-src");
    srcsEl.querySelectorAll("[data-src]").forEach(function (x) {
      x.classList.toggle("on", x === b);
    });
    renderTypes();
    update();
  });

  // ── 类型 chips（按当前来源统计）──
  function typeCounts() {
    var tc = {};
    reg(state.src).courses.forEach(function (c) {
      Object.keys(c.typeCounts || {}).forEach(function (t) {
        tc[t] = (tc[t] || 0) + c.typeCounts[t];
      });
    });
    return tc;
  }
  function renderTypes() {
    var tc = typeCounts();
    typesEl.innerHTML = ['<button type="button" class="lb-chip' + (state.type === "all" ? " on" : "") +
      '" data-type="all">不限类型</button>']
      .concat(TYPE_ORDER.filter(function (t) { return tc[t]; }).map(function (t) {
        return '<button type="button" class="lb-chip' + (state.type === t ? " on" : "") +
          '" data-type="' + esc(t) + '">' + esc(t) + '<span class="n">' + tc[t] + "</span></button>";
      })).join("");
  }
  renderTypes();

  typesEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-type]");
    if (!b) return;
    var v = b.getAttribute("data-type");
    state.type = state.type === v ? "all" : v;
    renderTypes();
    update();
  });

  $("#onlyXj").addEventListener("change", function (e) { state.xj = e.target.checked; update(); });
  $("#onlyAi").addEventListener("change", function (e) { state.ai = e.target.checked; update(); });

  var timer = null;
  qEl.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { state.q = qEl.value; update(); }, 120);
  });

  // ── 匹配 ──
  function groups(q) {
    return q.trim().toLowerCase().split(/\s+/).filter(Boolean).map(function (t) {
      return [t].concat(ALIAS[t] || []);
    });
  }
  function fileMatches(courseHay, f, gs) {
    if (!gs.length) return true;
    var hay = courseHay + " " + f.n.toLowerCase() + " " + (f.t || []).join(" ").toLowerCase() + " " + (f.y || "");
    return gs.every(function (terms) {
      return terms.some(function (t) { return hay.indexOf(t) !== -1; });
    });
  }

  function yearSpan(c) {
    var ys = (c.years || []);
    if (!ys.length) return "";
    var a = ys[0], b = ys[ys.length - 1];
    return a === b ? String(a) : a + "–" + b;
  }

  function rowsHtml(c, files) {
    return files.map(function (f) {
      var tagsHtml = (f.t || []).map(function (t) {
        return '<span class="b" data-t="' + esc(t) + '">' + esc(t) + "</span>";
      }).join("");
      return '<li class="f">' +
        '<span class="f-badges">' + tagsHtml + "</span>" +
        '<span class="f-year">' + esc(f.y || "") + "</span>" +
        '<a class="f-name" href="' + viewUrl(c, f.p) + '" target="_blank" rel="noopener" title="在 GitHub 打开">' + esc(f.n) + "</a>" +
        '<span class="f-actions">' +
          '<a class="dl" href="' + dlUrl(c, f.p) + '" target="_blank" rel="noopener" title="经 gh-proxy 加速下载">下载</a>' +
          '<a class="gh" href="' + viewUrl(c, f.p) + '" target="_blank" rel="noopener">GitHub</a>' +
        "</span></li>";
    }).join("");
  }

  function card(c, files) {
    var open = openSet.has(c.id);
    var tags = c.xj && c.xj.length ? '<span class="c-xj">先见</span>' : "";
    if (c.ai) tags += '<span class="c-ai">AI</span>';
    var src = reg(c.src);
    tags += '<span class="c-src" title="来自 ' + esc(src.name) + '">' + esc(src.short) + "</span>";

    var tc = c.typeCounts || {};
    var topTypes = TYPE_ORDER.filter(function (t) { return tc[t]; }).slice(0, 3)
      .map(function (t) { return t + " " + tc[t]; }).join(" · ");
    var span = yearSpan(c);

    rowCache[c.id] = files;
    var hasRows = filled[c.id] && open;

    return '<details class="lb-course" data-id="' + esc(c.id) + '"' + (open ? " open" : "") + ">" +
      "<summary>" +
        '<span class="c-name">' + esc(c.name) + "</span>" +
        '<span class="c-cat">' + esc(c.cat) + "</span>" +
        tags +
        '<span class="c-meta">' + files.length + " 份" +
          (span ? " · " + span : "") + (topTypes ? " · " + esc(topTypes) : "") +
        "</span>" +
      "</summary>" +
      '<ul class="lb-files">' + (hasRows ? rowsHtml(c, files) : "") + "</ul>" +
    "</details>";
  }

  function fill(d) {
    var id = d.getAttribute("data-id");
    if (filled[id]) return;
    var c = BY_ID[id];
    var files = rowCache[id];
    if (!c || !files) return;
    var ul = d.querySelector(".lb-files");
    if (ul) ul.innerHTML = rowsHtml(c, files);
    filled[id] = true;
  }

  function update() {
    var gs = groups(state.q);
    var hasFilter = !!state.q || state.type !== "all" || state.xj || state.ai || state.src !== "pku";
    var html = [];
    var shownCourses = 0;
    var shownFiles = 0;
    var matched = [];

    reg(state.src).courses.forEach(function (c) {
      if (state.xj && !(c.xj && c.xj.length)) return;
      if (state.ai && !c.ai) return;
      var srcName = reg(c.src).name;
      var courseHay = (c.name + " " + c.cat + " " + srcName).toLowerCase();
      var files = c.files.filter(function (f) {
        if (state.type !== "all" && (f.t || []).indexOf(state.type) === -1) return false;
        return fileMatches(courseHay, f, gs);
      });
      if (!files.length) return;
      shownCourses++;
      shownFiles += files.length;
      matched.push({ c: c, files: files });
    });

    var autoOpen = false;
    if (gs.length && matched.length > 0 && matched.length <= 6) autoOpen = true;
    if (matched.length === 1) autoOpen = true;

    matched.forEach(function (m) {
      if (autoOpen) { openSet.add(m.c.id); filled[m.c.id] = false; }
      html.push(card(m.c, m.files));
    });

    listEl.innerHTML = html.join("");
    emptyEl.hidden = matched.length > 0;

    countEl.innerHTML = "显示 <b>" + shownCourses + "</b> 门课 / <b>" + shownFiles + "</b> 份文件" +
      (hasFilter ? '<button type="button" class="lb-reset" id="reset">清空筛选</button>' : "");

    listEl.querySelectorAll("details.lb-course").forEach(function (d) {
      if (d.open) fill(d);
      d.addEventListener("toggle", function () {
        if (d.open) { fill(d); openSet.add(d.getAttribute("data-id")); }
        else openSet.delete(d.getAttribute("data-id"));
      });
    });

    var reset = $("#reset");
    if (reset) {
      reset.addEventListener("click", function () {
        state = { q: "", src: "pku", type: "all", xj: false, ai: false };
        qEl.value = "";
        $("#onlyXj").checked = false;
        $("#onlyAi").checked = false;
        renderSources();
        renderTypes();
        update();
      });
    }

    if (deepId) {
      var id = deepId;
      deepId = null;
      var target = listEl.querySelector('[data-id="' + CSS.escape(id) + '"]');
      if (target) {
        openSet.add(id);
        target.open = true;
        fill(target);
        target.classList.add("lb-flash");
        requestAnimationFrame(function () {
          target.scrollIntoView({ block: "start", behavior: "smooth" });
        });
      }
    }
  }

  // ── 初始状态 ──
  var params = new URLSearchParams(location.search);
  if (params.get("q")) { state.q = params.get("q"); qEl.value = state.q; }
  if (params.get("course")) {
    deepId = params.get("course");
    var parts = deepId.split("|");
    if (parts.length === 2) deepId = "pku|" + deepId;   // 兼容旧链接 类别|课程名
    parts = deepId.split("|");
    if (parts.length >= 3 && META[parts[0]]) state.src = parts[0];
  }
  if (params.get("src") && META[params.get("src")]) state.src = params.get("src");
  if (params.get("type") && TYPE_ORDER.indexOf(params.get("type")) !== -1) state.type = params.get("type");
  renderSources();
  renderTypes();

  var totalCourses = 0, totalFiles = 0;
  REG.forEach(function (r) { totalCourses += r.c || 0; totalFiles += r.n || 0; });
  var meta = BASE.meta || {};
  $("#metaLine").textContent = REG.length + " 个来源 · " + totalCourses + " 门课 · " +
    totalFiles + " 份文件 · 索引更新于 " + (meta.generated || "—") + " · " + String(meta.commit || "").slice(0, 7);

  update();
})();
