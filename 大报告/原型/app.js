/* 先见 · 交互 v0.2
   一次只给一件事：画像 → 挑一条路 → 目标 → 当前这一件 → 做完被追问 → 下一件。 */

const KEY = "xianjian.v3.state";
const OLD_KEY = "xianjian.v2.state";
const view = document.getElementById("view");
const rail = document.getElementById("rail");

/* 会被「继续」带回去的正式页面；副页（账号/进度/关于/矩阵说明）不算 */
const RESUME_SCREENS = { hello: 1, intro: 1, map: 1, know: 1, goal: 1, task: 1, check: 1, feedback: 1, finished: 1 };
const FOCUS_SCREENS = { task: 1, check: 1, feedback: 1 };

const DEFAULT = {
  screen: "landing",
  resume: null,
  resumeAt: 0,
  saves: [],
  activeSave: null,
  lab: null,
  profile: { school: "东南大学", major: "ee", grade: "大一", hours: "4-6", interest: "" },
  units: {},
  dir: null,
  done: [],
  answers: [],
  achieved: [],
  evidence: {},
  sub: {},
  acc: {},
  deferred: [],
  prep: {},
  pass: {},
  review: null,
  mine: [],
  vidRes: null,
  idea: "",
  versions: [],
  last: null,
  model: { base: "", key: "", name: "" },
  askOpen: false,
  chats: {},
};

let S = load();

/* 本机服务探测：只有通过 http(s) 打开、且 /api/health 通，才启用「就地搜」 */
const NET = { ok: false, checked: false };
async function checkNet() {
  NET.checked = true;
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const r = await fetch("/api/health", { cache: "no-store" });
    const j = await r.json();
    NET.ok = !!(j && j.ok);
  } catch (e) { NET.ok = false; }
}

function load() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT));
    const s = JSON.parse(raw);
    const st = Object.assign(JSON.parse(JSON.stringify(DEFAULT)), s);
    /* 每次打开网址都先回主页；上次走到哪记在 resume，点「继续」再回去。
       副页（账号 / 进度 / 关于 / 矩阵说明）本来就不该被「继续」带回。 */
    if (RESUME_SCREENS[st.screen]) {
      st.resume = st.screen;
      st.resumeAt = st.resumeAt || Date.now();
    }
    if (!RESUME_SCREENS[st.resume]) st.resume = null;
    st.screen = "landing";
    return st;
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT));
  }
}
function save() {
  try {
    saveCurrent();
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {}
  try {
    if (window.XJ_ACCOUNT && window.XJ_ACCOUNT.onLocalChange) window.XJ_ACCOUNT.onLocalChange();
  } catch (e) {}
}

/* ───────── 首页「继续」：回到上次停下的那一屏 ───────── */

function inFocus() {
  return !!FOCUS_SCREENS[S.screen];
}

/* 存档可能被删、方向可能被换，所以「继续」前先确认目标还成立 */
function resumeTarget() {
  let s = S.resume;
  if (!s || !RESUME_SCREENS[s]) {
    /* 旧版本存档没有 resume 字段：有方向就回到手头这一件 */
    if (S.dir) s = "task";
    else if (S.knowDone) s = "know";
    else return null;
  }
  if (["goal", "task", "check", "feedback", "finished"].indexOf(s) >= 0 && !S.dir) return null;
  if ((s === "task" || s === "check" || s === "feedback") && !currentTask()) {
    return S.dir ? "finished" : null;
  }
  return s;
}

function resumeLabel() {
  const s = resumeTarget();
  if (!s) return "";
  const d = S.dir ? DIR_BY_ID[S.dir] : null;
  const name = d ? d.name + " · " : "";
  if (s === "task") {
    const p = progressOf();
    return name + "第 " + Math.min(p.done + 1, Math.max(p.all, 1)) + " 件";
  }
  if (s === "check") return name + "正在回答";
  if (s === "feedback") return name + "刚做完一件";
  if (s === "goal") return name + "我的计划";
  if (s === "finished") return "走完的那条路";
  if (s === "know") return "知识进度";
  if (s === "map") return "方向地图";
  if (s === "intro") return "专业介绍";
  if (s === "hello") return "设置 · 专业与时长";
  return "上次那一步";
}

function resumeTo() {
  const s = resumeTarget() || (S.dir ? "task" : "hello");
  S.screen = s;
  paint(true);
}

/* ───────── 存档：一个人可以有多条并行的进度 ─────────
   平铺字段（profile/units/dir/done/...）始终是「当前存档」；
   S.saves 存其它存档的快照，切换时先 saveCurrent() 再 applySnap()。
*/
function snapNow() {
  return {
    prep: structuredClone(S.prep || {}),
    profile: JSON.parse(JSON.stringify(S.profile)),
    units: JSON.parse(JSON.stringify(S.units)),
    dir: S.dir,
    lab: S.lab ? structuredClone(S.lab) : null,
    deferred: [...(S.deferred || [])],
    ...JSON.parse(JSON.stringify({ pass: S.pass, answers: S.answers, sub: S.sub, acc: S.acc })),
    done: (S.done || []).slice(),
    achieved: (S.achieved || []).slice(),
    evidence: JSON.parse(JSON.stringify(S.evidence || {})),
    mine: (S.mine || []).slice(),
    idea: S.idea || "",
    versions: (S.versions || []).slice(),
  };
}

function applySnap(x) {
  if (!x) return;
  S.prep = structuredClone(x.prep || {});
  if (x.profile) S.profile = Object.assign({}, S.profile, x.profile);
  S.units = x.units || {};
  S.dir = x.dir || null;
  S.done = (x.done || []).slice();
  S.achieved = (x.achieved || []).slice();
  S.evidence = x.evidence || {};
  S.mine = (x.mine || []).slice();
  S.idea = x.idea || "";
  S.versions = (x.versions || []).slice();
  S.lab = x.lab ? structuredClone(x.lab) : null;
  S.deferred = [...(x.deferred || [])];
  S.answers = (x.answers || []).slice();
  for (const field of ["pass", "sub", "acc"]) S[field] = JSON.parse(JSON.stringify(x[field] || {}));
  S.vidRes = null;
  S.last = null;
}

function saveCurrent() {
  if (!S.saves || !S.activeSave) return;
  const e = S.saves.filter(function (x) { return x.id === S.activeSave; })[0];
  if (e) { e.snap = snapNow(); e.at = Date.now(); }
}

function ensureSaves() {
  if (!Array.isArray(S.saves)) S.saves = [];
  if (!S.saves.length) {
    const id = "s" + Date.now().toString(36);
    S.saves = [{ id: id, name: "第一条路", at: Date.now(), snap: snapNow() }];
    S.activeSave = id;
    return;
  }
  const has = S.saves.filter(function (x) { return x.id === S.activeSave; })[0];
  if (!has) S.activeSave = S.saves[0].id;
}

function activeSave() {
  ensureSaves();
  return S.saves.filter(function (x) { return x.id === S.activeSave; })[0] || S.saves[0];
}

function newSave(name) {
  ensureSaves();
  saveCurrent();
  const id = "s" + Date.now().toString(36);
  S.saves.push({
    id: id,
    name: name || "存档 " + (S.saves.length + 1),
    at: Date.now(),
    snap: { profile: JSON.parse(JSON.stringify(S.profile)), units: {}, dir: null, done: [], achieved: [], evidence: {}, mine: [], idea: "", versions: [] },
  });
  S.activeSave = id;
  applySnap(S.saves[S.saves.length - 1].snap);
  S.screen = "hello";
  save();
}

function useSave(id) {
  if (id === S.activeSave) return;
  saveCurrent();
  const t = S.saves.filter(function (x) { return x.id === id; })[0];
  if (!t) return;
  S.activeSave = id;
  applySnap(t.snap);
  S.screen = t.snap && t.snap.dir ? "map" : "hello";
  save();
}

function renameSave(id, name) {
  const t = S.saves.filter(function (x) { return x.id === id; })[0];
  if (!t) return;
  t.name = name || t.name;
  t.at = Date.now();
  save();
}

function delSave(id) {
  if (S.saves.length <= 1) return false;
  S.saves = S.saves.filter(function (x) { return x.id !== id; });
  if (S.activeSave === id) {
    S.activeSave = S.saves[0].id;
    applySnap(S.saves[0].snap);
  }
  save();
  return true;
}

/* ───────── 任务链 ───────── */

const learned = (u) => S.units[u] === "done";

function queue(dirId) {
  const d = DIR_BY_ID[dirId];
  if (!d) return [];
  const out = [];
  const added = {};
  d.steps.forEach((st, i) => {
    (st.req || []).forEach((u) => {
      if (!learned(u) && !added[u]) { added[u] = 1; out.push(learnTask(u)); }
    });
    out.push({
      key: "step:" + d.id + ":" + i,
      k: st.k,
      t: st.t,
      min: st.min,
      why: st.why,
      how: st.how,
      req: st.req || [],
      ask: st.ask || null,
      idx: i,
      of: d.steps.length,
    });
  });
  return out;
}

function currentTask() {
  const q = queue(S.dir);
  const pending = q.filter(t => !S.done.includes(t.key));
  const order = S.deferred || [];
  return pending.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))[0] || null;
}

function progressOf() {
  const q = queue(S.dir);
  const inQ = {};
  q.forEach((t) => { inQ[t.key] = 1; });
  const extra = S.done.filter((k) => !inQ[k]).length;
  const done = q.filter((t) => S.done.indexOf(t.key) >= 0).length + extra;
  return { done, all: q.length + extra, q };
}

function deferTask(t) {
  S.deferred = (S.deferred || []).filter(k => k !== t.key).concat(t.key);
  S.last = null;
  S.screen = "task";
  paint(true);
}

function completeTask(t) {
  if (!S.done.includes(t.key)) {
    const day = new Date(Date.now()+28800000).toISOString().slice(0,10);
    const main = (S.prep ??= {}).main ??= {};
    main[day] = (main[day] || 0) + (t.min || 0);
  }
  S.deferred = (S.deferred || []).filter(k => k !== t.key);
  if (S.done.indexOf(t.key) < 0) S.done.push(t.key);
  if (t.k === "learn") {
    S.units[t.unit] = "doing";
    S.achieved.unshift({ t: "已练习「" + (UNITS[t.unit] || {}).name + "」", when: Date.now() });
  } else {
    S.achieved.unshift({ t: t.t, when: Date.now() });
  }
  save();
}

/* ───────── 小步骤 · 验收 · 回看 ───────── */

const short = (s, n) => (s.length > n ? s.slice(0, n) + "…" : s);

function subState(t) {
  const arr = (S.sub && S.sub[t.key]) || [];
  return t.how.map((_, i) => !!arr[i]);
}
function accList(t) {
  const u = UNITS[t.unit] || {};
  const out = t.k === "learn"
    ? [
        "我能用一句话说清「" + (u.name || t.t) + "」解决什么问题",
        "我能举一个它被用到的场合，或者一道最简单的题",
        "合上资料，我还能把这三点复述一遍",
      ]
    : [
        "这一步的产物我已经有了（图 / 文件 / 笔记 / 截图）",
        "不看步骤说明，我也能说出为什么要做这一步",
        "它和这一条路最后的结果怎么接上，我能讲清楚",
      ];
  return out;
}
function accState(t) {
  const arr = (S.acc && S.acc[t.key]) || [];
  return accList(t).map((_, i) => !!arr[i]);
}
function gateOf(t) {
  const sub = subState(t);
  const acc = accState(t);
  const ns = sub.filter(Boolean).length;
  const na = acc.filter(Boolean).length;
  return { sub: sub, acc: acc, ns: ns, na: na, n: sub.length, m: acc.length, ok: ns === sub.length && na === acc.length };
}
function toggleAt(map, key, i, N) {
  S[map] = S[map] || {};
  const arr = (S[map][key] || []).slice(0, N);
  while (arr.length < N) arr.push(false);
  arr[i] = !arr[i];
  S[map][key] = arr;
  save();
}
function taskByKey(key) {
  return listedTasks().filter((t) => t.key === key)[0] || null;
}
function prevDoneKey(key) {
  const items = listedTasks();
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].key !== key && S.done.indexOf(items[i].key) >= 0) return items[i].key;
  }
  return null;
}
function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
/* 最近 7 天里有几天真的动过手（完成 / 留痕 / 答题都算） */
function activeDays() {
  const set = {};
  (S.achieved || []).forEach((a) => { if (a.when) set[dayKey(a.when)] = 1; });
  Object.keys(S.evidence || {}).forEach((k) => { const e = S.evidence[k]; if (e && e.at) set[dayKey(e.at)] = 1; });
  (S.answers || []).forEach((a) => { if (a.at) set[dayKey(a.at)] = 1; });
  return Object.keys(set).length;
}

/* ───────── 渲染外壳 ───────── */

let vtBusy = false;

function paint(scroll) {
  /* 只有正式页面才更新「上次走到哪」；主页/副页不会覆盖它 */
  if (RESUME_SCREENS[S.screen]) {
    S.resume = S.screen;
    S.resumeAt = Date.now();
  }
  const html = render();
  const swap = () => {
    view.innerHTML = html;
    window.dailyPrep?.refresh();
    if (S.screen === "matrix") SignalLab.update(S.lab);
    syncRail();
  };
  const after = () => {
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
    save();
  };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let swapped = false;
  const guardedSwap = () => { if (swapped) return; swapped = true; swap(); };
  if (document.startViewTransition && !vtBusy && !reduce) {
    vtBusy = true;
    try {
      const t = document.startViewTransition(guardedSwap);
      const done = () => { vtBusy = false; guardedSwap(); };
      if (t && t.finished && t.finished.then) t.finished.then(done, done);
      else done();
      /* 兜底：转场被浏览器跳过/卡住时，800ms 后强制渲染一次，避免「点了没反应」 */
      setTimeout(function () { if (!swapped) { vtBusy = false; guardedSwap(); after(); } }, 800);
    } catch (e) {
      vtBusy = false;
      guardedSwap();
    }
  } else {
    guardedSwap();
  }
  after();
}

function syncUserbox() {
  const box = document.getElementById("userbox");
  if (!box) return;
  const me = (window.XJ_ACCOUNT && XJ_ACCOUNT.me) || null;
  box.innerHTML = me
    ? '<div class="uline"><span class="dot-on"></span><b title="' + me.email + '">' + me.email.split("@")[0] + "</b></div>"
      + '<button class="btn small wide" data-act="toAccount">账号与反馈</button>'
    : '<button class="btn small wide primary" data-act="toAccount">登录 / 注册</button>'
      + '<p>登录后进度可跨设备</p>';
}

function syncRail() {
  syncUserbox();
  const solo = S.screen === "landing" || S.screen === "account";
  const app = document.querySelector(".app");
  if (app) app.classList.toggle("solo", solo);
  const focus = inFocus();
  if (app) app.classList.toggle("focus", focus);
  if (rail) {
    rail.classList.toggle("min", S.screen === "landing" || S.screen === "about" || S.screen === "matrix");
    rail.classList.toggle("focus", focus);
    /* 换屏后收起「我的」面板，避免它盖住新页面 */
    rail.classList.remove("open");
    const tg = rail.querySelector(".railtoggle");
    if (tg) tg.setAttribute("aria-expanded", "false");
  }
  const p = S.dir ? progressOf() : null;
  const items = [
    { n: 1, t: "看看这个专业", s: "先看见方向", ms: "看方向" },
    { n: 2, t: "你现在到哪了", s: "学过什么，差在哪", ms: "看进度" },
    { n: 3, t: "手头这一件事", s: p ? p.done + "/" + p.all + " 件" : "做完再说下一步", ms: "这一件" },
  ];
  const noHighlight = ["account", "progress", "about", "landing", "matrix"].indexOf(S.screen) >= 0;
  const activeN = noHighlight ? 0
    : focus ? 3
    : ["hello", "intro", "map"].indexOf(S.screen) >= 0 ? 1
    : S.screen === "know" ? 2 : 3;
  /* 行动模式只留「手头这一件事」，不带序号；进度页也按行动模式显示 */
  const acting = focus || ((S.screen === "progress" || S.screen === "review") && !!S.dir);
  let stepsHtml;
  if (acting) {
    stepsHtml = '<li><button class="on acting" data-act="nav" data-n="3">'
      + '<span class="label">手头的一件事</span><span class="mshort">'
      + (p ? p.done + "/" + p.all + " 件" : "这一件") + "</span></button></li>";
  } else {
    stepsHtml = items.map((it) => {
      return '<li><button class="' + (it.n === activeN ? "on" : "") + '" data-act="nav" data-n="' + it.n + '">'
        + '<span class="num">' + it.n + '</span><span class="label">' + it.t + '</span>'
        + '<span class="mshort">' + it.ms + '</span></button></li>';
    }).join("");
  }
  rail.querySelector(".steps").innerHTML = stepsHtml;
}

function render() {
  switch (S.screen) {
    case "today": return '<div class="wrap narrow daily">' + pageBack("回到主页","toLanding") + '<div id="daily-plan">正在读取准备路线…</div></div>';
    case "landing": return screenLanding();
    case "hello": return screenHello();
    case "intro": return screenIntro();
    case "about": return screenAbout();
    case "know": return screenKnow();
    case "map": return screenMap();
    case "matrix": return screenMatrix();
    case "goal": return screenGoal();
    case "task": return screenTask();
    case "review": return screenReview();
    case "check": return screenCheck();
    case "feedback": return screenFeedback();
    case "finished": return screenFinished();
    case "progress": return screenProgress();
    default: return screenHello();
  }
}

/* ───────── 1. 开场 ───────── */


/* ───────── 0. 卷首页 ───────── */

/* 副页/内容页顶部的返回条：返回放在上面，不用滚到底才看见 */
function pageBack(label, act) {
  return '<div class="pageback"><button class="btn tiny ghost" data-act="'
    + act + '">← ' + label + "</button></div>";
}

function screenLanding() {
  const me = (window.XJ_ACCOUNT && XJ_ACCOUNT.me) || null;
  const A = window.AUTHOR || { name: "先见", role: "", email: "", repo: "" };
  const rs = resumeTarget();
  const rl = rs ? resumeLabel() : "";
  const cont = rs ? '<button class="btn primary lg" data-act="resume">继续 · ' + rl + " →</button>" : "";
  return '<div class="lone atlas">'
    + '<header class="mast"><strong>先见</strong><span>学习方向图谱</span><button class="btn" data-act="toAccount">' + (me ? "我的账号" : "登录 / 注册") + '</button></header>'
    + '<div class="spread"><section class="intro-copy"><p class="folio">XIANJIAN &nbsp; / &nbsp; 学习指南</p>'
    + '<h1>先看见方向，<br>再决定学什么。</h1>'
    + '<p class="deck">从一个想解决的问题出发。选一条专业方向，试着做一件小事，遇到不懂的知识再回来补。</p>'
    + '<div class="hero-cta">' + cont
    + '<button class="btn lg ' + (rs ? "" : "primary") + '" data-act="toHello">' + (rs ? "探索其他方向" : "探索专业方向 →") + '</button></div>'
    + '<p class="small muted">' + (rs ? "上次停在「" + rl + "」" : me ? "已登录，可在账号页管理同步。" : "无需注册，进度保存在当前浏览器。") + '</p></section>'
    + '<button class="plate" data-act="toMatrix"><span class="plate-top">图 01　 /　 信号与矩阵 <b>↗</b></span>'
    + '<img src="signal.svg" alt="两路信号在接收端叠加成混合波形">'
    + '<strong>天线收到的信号混在一起，<br>怎么把它们分开？</strong><span>' + (S.lab?.stage === 3 ? "查看实验记录" : S.lab ? "继续双天线实验" : "开始双天线实验") + ' →</span></button></div>'
    + '<div class="lone-links">'
    + '<a data-act="today">今日学习</a>'
    + '<a href="opportunities.html">校园机会 ↗</a>'
    + '<a href="calendar.html">未来机会日历</a>'
    + '<a href="plan.html" target="_blank" rel="noopener">完整企划书</a>'
    + '<a href="library.html">课程资料库</a>'
    + '<a data-act="toAbout">它为什么长这样</a>'
    + (A.repo ? '<a href="' + A.repo + '" target="_blank" rel="noopener">源代码</a>' : "")
    + "</div>"
    + '<div class="lone-foot">'
    + "<span>" + A.name + (A.role ? " · " + A.role : "") + "</span>"
    + (A.email ? '<a href="mailto:' + A.email + '">' + A.email + "</a>" : "")
    + "</div>"
    + "</div>";
}

function screenHello() {
  const p = S.profile;
  const m = MAJOR_BY_ID[p.major] || MAJOR_LIST[0];
  return '<div class="wrap narrow">'
    + '<p class="kicker">开始之前</p>'
    + '<h1 class="big">先看清楚这个专业在忙什么，<br>再决定学什么。</h1>'
    + '<p class="lede">大多数人是「基础课 → 专业课 → 实习 → 出路」，走到大三才第一次看清这个专业能做什么。'
    + '这里把顺序倒过来：先让你看见方向，再给你一件事做，缺什么补什么。</p>'
    + '<div class="card">'
    + '<div class="row"><label>你在哪所学校</label><select class="sel" data-act="school">'
    + SCHOOLS.map((s) => '<option value="' + s.name + '"' + (p.school === s.name ? " selected" : "") + ">" + s.name + "</option>").join("")
    + '</select><span class="hint">课程表按东南大学的培养方案整理；换学校先沿用同一份专业地图</span></div>'
    + '<div class="row"><label>你的专业</label><select class="sel" data-act="major">'
    + MAJOR_LIST.map((x) => '<option value="' + x.id + '"' + (p.major === x.id ? " selected" : "") + ">" + x.name + "</option>").join("")
    + '</select><span class="hint">' + m.pos + '</span></div>'
    + '<div class="row"><label>你现在</label><div class="picks" data-act="grade">'
    + ["大一", "大二", "大三", "大四"].map((g) =>
      '<button class="pick ' + (p.grade === g ? "on" : "") + '" data-act="grade" data-v="' + g + '">' + g + "</button>").join("")
    + '</div></div>'
    + '<div class="row"><label>每周能拿出</label><div class="picks" data-act="hours">'
    + ["2-3", "4-6", "8+", "说不准"].map((h) =>
      '<button class="pick ' + (p.hours === h ? "on" : "") + '" data-act="hours" data-v="' + h + '">' + (h === "说不准" ? h : h + " 小时") + "</button>").join("")
    + '</div></div>'
    + '</div>'
    + '<div class="foot"><button class="btn primary" data-act="toIntro">先看看这个专业 →</button>'
    + '<button class="btn ghost" data-act="toAbout">这份东西为什么长这样</button>'
    + '<span class="muted small">不用注册，数据只存在这台电脑上</span></div>'
    + "</div>";
}

/* ───────── 1.5 专业介绍：先给地图，再问选哪条 ───────── */

function screenIntro() {
  const m = MAJOR_BY_ID[S.profile.major] || MAJOR_LIST[0];
  return '<div class="wrap">'
    + pageBack("回上一步", "backHello")
    + '<p class="kicker">' + m.name + '</p>'
    + '<h1 class="big">这个专业在解决的，是这类问题。</h1>'
    + '<p class="lede">' + m.pos + "</p>"
    + '<div class="grid2">'
    + '<div class="card soft"><div class="ctitle">它在啃的三类硬问题</div><ul class="tight">'
    + m.questions.map((q) => "<li>" + q + "</li>").join("") + "</ul></div>"
    + '<div class="card soft"><div class="ctitle">走出校门后，长成的样子</div><ul class="tight">'
    + m.future.map((f) => "<li>" + f + "</li>").join("") + "</ul></div>"
    + '</div>'
    + '<div class="callout"><b>一个常见误解：</b>' + m.myth + "</div>"
    + langPathBlock()
    + '<div class="card">'
    + '<div class="ctitle">你也可以带着自己的问题来</div>'
    + '<p class="small muted">不必先选方向。把你现在想解的一个问题写下来（一句也行）——走完一条路之后，我们回来一起改它。</p>'
    + '<textarea class="input area" id="idea" placeholder="例如：我想知道为什么手机信号满格还是很慢">' + esc(S.idea) + "</textarea>"
    + '</div>'
    + '<div class="foot"><button class="btn primary" data-act="toMap">看看有哪些方向 →</button></div>'
    + "</div>";
}

/* 去哪学：给搜索深链，不给死链接 */
function aiTeacherPrompt(t) {
  const done = Object.keys(S.units).filter((u) => S.units[u] === "done").map((u) => UNITS[u] && UNITS[u].name).filter(Boolean).slice(0, 8);
  return [
    "你是我的老师，不是替我写作业的人。",
    "",
    "我现在的这一步是：" + t.t,
    "它的要求是：" + (t.how || []).map((h, i) => "(" + (i + 1) + ") " + h).join(" ") ,
    "我已经学过的内容：" + (done.length ? done.join("、") : "几乎没有，请按零基础讲"),
    "",
    "请用我 15 分钟能读完的方式回答，四段就够：",
    "1) 这一步到底要做什么，用一句话说清；",
    "2) 我需要的最小前置知识（只讲够用的那一点，不要铺开）；",
    "3) 给我一个能直接跑起来 / 直接动手的最小例子，并告诉我跑完应该看到什么；",
    "4) 问我三个能检验我是否真懂的问题（先别给答案）。",
    "",
    "规则：不要一次给一大段理论；讲完让我自己动手；如果我的理解有错，直接指出错在哪一句。",
  ].join("\n");
}


function vidResBlock(kw) {
  const v = S.vidRes;
  if (!v || v.kw !== kw) return "";
  if (v.loading) return '<div class="vidres"><p class="small muted">在搜…</p></div>';
  if (!v.ok) return '<div class="vidres"><p class="small muted">没搜到（' + (v.reason || "接口不可用") + '）。就用上面的搜索入口吧。</p></div>';
  if (!v.items || !v.items.length) return '<div class="vidres"><p class="small muted">这个词在 B 站没有像样的结果，换个说法试试。</p></div>';
  return '<div class="vidres">' + v.items.slice(0, 3).map(function (it) {
    return '<div class="vitem"><a href="' + it.url + '" target="_blank" rel="noopener">' + it.title + '</a>'
      + '<span class="vmeta">' + it.author + " · " + it.duration + " · "
      + (it.play >= 10000 ? (Math.round(it.play / 1000) / 10) + " 万播放" : it.play + " 播放") + "</span>"
      + '<button class="btn tiny" data-act="saveVid" data-bvid="' + it.bvid + '">收进我的清单</button></div>';
  }).join("") + "</div>";
}

// 这一步所属课程在「课程资料库」里的对应条目；没有就返回 null
function libCourseForUnit(unit) {
  const M = Object.assign({}, window.XJ_LIB_MAP || {}, window.XJ_LIB_MAP_EXTRA || {});
  if (!unit) return null;
  const pool = [];
  if (typeof COURSES !== "undefined") pool.push.apply(pool, COURSES);
  if (typeof CS_COURSES !== "undefined") pool.push.apply(pool, CS_COURSES);
  if (typeof LANG_COURSES !== "undefined") {
    Object.keys(LANG_COURSES).forEach(function (k) { pool.push(LANG_COURSES[k]); });
  }
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    if (!c || !c.units || !c.units.some(function (u) { return u.id === unit; })) continue;
    if (M[c.id] && M[c.id].length) return { course: c.id, name: c.name, refs: M[c.id] };
  }
  return null;
}

function resBlock(t) {
  const r = resFor(t);
  const link = (href, label) => '<a class="reslink" href="' + href + '" target="_blank" rel="noopener">' + label + ' ↗</a>';
  const courses = t.unit ? coursesFor(t.unit) : [];
  const courseHtml = courses.map((c) =>
    '<div class="cr"><a class="crtitle" href="' + c.url + '" target="_blank" rel="noopener">' + c.title + '</a>'
    + '<span class="crumb">' + c.by + (c.kind === "search" ? " · 需自己挑一个" : "") + "</span>"
    + (c.note ? '<span class="crnote">' + c.note + "</span>" : "") + "</div>").join("");
  const unitRefs = (window.REFS && window.REFS[t.unit || ""]) || ((window.TEACH && window.TEACH[t.unit || ""] && window.TEACH[t.unit || ""].refs) || []);
  const refs = (unitRefs && unitRefs.length ? unitRefs : ((window.STEP_REFS && window.STEP_REFS[t.key]) || []));
  const refHtml = refs.map((r) => "<li>" + r + "</li>").join("");
  const docHtml = r.doc ? '<li><a class="reslink" href="' + r.doc.url + '" target="_blank" rel="noopener">' + r.doc.name + ' ↗</a> <span class="small muted">（官方文档，先读开头那节就够）</span></li>' : "";
  const courseHtml2 = courses.map((c) =>
    '<li><a class="reslink" href="' + c.url + '" target="_blank" rel="noopener">' + c.title + ' ↗</a>'
    + '<span class="small muted"> · ' + c.by + (c.note ? " · " + c.note : "") + "</span></li>").join("");
  const ghHtml = r.gh ? '<li><a class="reslink" href="' + r.gh + '" target="_blank" rel="noopener">GitHub 搜「' + r.repo + '」↗</a> <span class="small muted">（找能直接跑的仓库，先看 README 的 quickstart）</span></li>' : "";
  const curated = refHtml + courseHtml2 + docHtml + ghHtml;
  const listHtml = curated
    ? '<p class="small muted" style="margin:0 0 4px">直接看这些</p><ul class="reflist">' + curated + "</ul>"
    : '<p class="small muted" style="margin:0 0 4px">这一步没有指定书目——它是动手任务，资源就是你要用的工具。关键词：<b>' + r.kw + "</b></p>";
  const lib = libCourseForUnit(t.unit || (t.req && t.req[0]));
  const libHtml = lib
    ? '<p class="small" style="margin:10px 0 0">资料库里这门课的历年题与讲义：'
      + lib.refs.map(function (x) {
          return '<a class="reslink" href="library.html?course=' + encodeURIComponent(x.id)
            + '" target="_blank" rel="noopener">' + x.name + ' ↗</a>';
        }).join("　")
      + '</p>'
    : "";
  return '<div class="card"><p class="muted small">这一步的资源和讲解</p>' + listHtml + libHtml
    + '<details class="fold2"' + (curated ? "" : " open") + '><summary>想自己再搜几门 / 按关键词搜</summary>'
    + '<div class="resrow"><span class="rk">看视频</span>'
    + link(r.bili, "B 站搜「" + r.kw + "」（按播放量排）")
    + link(r.mooc, "中国大学 MOOC 搜「" + r.kw + "」") + "</div>"
    + (r.doc ? '<div class="resrow"><span class="rk">读文档</span>' + link(r.doc.url, r.doc.name) + "</div>" : "")
    + (r.gh ? '<div class="resrow"><span class="rk">抄代码</span>' + link(r.gh, "GitHub 上找 " + r.repo) + "</div>" : "")
    + '<div class="resrow"><span class="rk">就地搜</span>'
    + (NET.ok
      ? '<button class="btn small" data-act="findVid" data-kw="' + r.kw.replace(/"/g, "&quot;") + '">在 B 站找 3 个候选</button>'
        + '<span class="small muted">不用跳走，直接看标题 / 时长 / 播放量</span>'
      : '<span class="small muted">要就地搜，用本机服务打开：<code>node 服务/server.mjs</code>，再访问 http://127.0.0.1:8787/</span>')
    + "</div>"
    + vidResBlock(r.kw)
    + "</details>"
    + '<div class="resrow airow"><span class="rk">问老师</span>'
    + '<button class="btn small primary" data-act="aiTeacher">' + (S.aiOpen ? "收起讲解" : "站内讲一遍") + "</button>"
    + '<button class="btn small" data-act="copyPrompt">' + (S.promptOpen ? "收起提示词" : "复制提示词去问真模型") + "</button></div>"
    + (S.aiOpen ? teachPanel(t) : "")
    + (S.promptOpen ? aiPanel(t) : "")
    + "</div>";
}

function teachFor(t) {
  const T = window.TEACH || {};
  if (t.unit && T[t.unit]) return T[t.unit];
  if (t.unit && typeof FIX !== "undefined" && FIX[t.unit]) {
    const f = FIX[t.unit];
    return { gist: f.why, steps: f.how,
      check: ["这一块讲完后，你能举一个工程上的例子说明它用在哪吗？",
        "如果只记住一句话，你会记哪句？",
        "你打算用多久把这里第一个例子跑一遍？"],
      wrong: "只看不写。这一块至少要有一个你自己敲出来的例子。" };
  }
  return { gist: t.why || "这一步的目标是先摸到东西，再回头看理论。", steps: t.how || [],
    check: [t.ask ? t.ask.q : "你能把这一步的做法讲给同学听吗？",
      "你刚才做的和书上的说法对得上吗？", "哪一步其实是你猜的？"],
    wrong: "先查资料再动手。这一步应该反过来：先动手，卡住了再查。" };
}

function teachPanel(t) {
  const L = teachFor(t);
  const list = (arr) => (arr || []).map((x) => "<li>" + x + "</li>").join("");
  return '<div class="aibox teach">'
    + '<p class="small muted" style="margin:0 0 6px">站内讲解：内容是人写好的，不是模型即时生成；想追问就用右边的提示词去问真模型。</p>'
    + '<div class="lesson"><b>先说清楚这一节在干嘛</b><p>' + L.gist + "</p></div>"
    + (L.steps && L.steps.length ? '<div class="lesson"><b>分 ' + L.steps.length + ' 步做</b><ol class="tight">' + list(L.steps) + "</ol></div>" : "")
    + (L.check && L.check.length ? '<div class="lesson"><b>你现在能回答这三个吗</b><ol class="tight">' + list(L.check) + "</ol></div>" : "")
    + (L.wrong ? '<div class="lesson warn"><b>最常见的坑</b><p>' + L.wrong + "</p></div>" : "")
    + askUI(t)
    + "</div>";
}

function askContext(t) {
  const L = teachFor(t);
  return "你是学生的老师，不是代写作业的人。学生在做这一步：「" + t.t + "」。\n"
    + "这一步要做的：" + (t.how || []).join("；") + "。\n"
    + (t.why ? "为什么这一步重要：" + t.why + "\n" : "")
    + "已经讲过的要点：" + L.gist + "\n"
    + "要求：①只讲够这一步用的那一点，别展开成教科书；②先给一个能立刻动手的小例子；"
    + "③用中文，别用「首先/其次/总之」这种腔调；④如果学生问的东西超出这一步，直接说「这一步先不用管，等做到 X 再说」。";
}

function askUI(t) {
  const cfg = (window.LLM && window.LLM.get()) || { base: "", model: "", key: "" };
  const has = !!(cfg.key && cfg.key.length > 6);
  const chat = (S.chats && S.chats[t.key]) || [];
  const bubbles = chat.map((m) =>
    '<div class="bubble ' + (m.role === "user" ? "me" : "ai") + '">' + m.content.replace(/</g, "&lt;").replace(/\n/g, "<br>") + "</div>").join("");
  return '<div class="askbox">'
    + '<div class="askrow"><input id="askq" class="input" placeholder="不懂就问，例如：为什么这里要乘一个系数？">'
    + '<button class="btn small primary" data-act="askSend">问</button></div>'
    + '<div class="askmeta"><button class="btn tiny ghost" data-act="askCfg">' + (has ? "换个模型" : "接我自己的模型") + "</button>"
    + '<span class="small muted">' + (has
      ? "当前：" + cfg.model + "（key 只存在这台电脑上）"
      : "还没接：填一次你自己的 API key，讲解就能直接对话；key 只存本机，不上传本站") + "</span></div>"
    + (S.askOpen ? askCfgForm(cfg) : "")
    + '<div class="aichat" id="aichat">' + bubbles + "</div>"
    + "</div>";
}

function askCfgForm(cfg) {
  return '<div class="llmcfg">'
    + '<label class="small muted">接口地址（OpenAI 兼容）</label>'
    + '<input id="llmBase" class="input" value="' + (cfg.base || "https://api.deepseek.com") + '">'
    + '<label class="small muted">模型名</label>'
    + '<input id="llmModel" class="input" value="' + (cfg.model || "deepseek-chat") + '">'
    + '<label class="small muted">API key（只存本机）</label>'
    + '<input id="llmKey" class="input" type="password" placeholder="sk-...">'
    + '<div class="foot"><button class="btn small primary" data-act="askCfgSave">保存</button>'
    + '<button class="btn small" data-act="askCfgClear">清除 key</button></div></div>';
}

function aiPanel(t) {
  const p = aiTeacherPrompt(t);
  return '<div class="aibox"><p class="small muted">把它粘进任何模型都行。它已经写清了你的这一步、你要动手做的事、以及你已学过的内容。</p>'
    + '<textarea class="ta" readonly rows="8" id="aitext">' + p.replace(/</g, "&lt;") + "</textarea>"
    + '<div class="foot"><button class="btn small primary" data-act="copyAI">复制这段提示词</button>'
    + '<button class="btn small" data-act="closeAI">收起</button></div></div>';
}

/* 语言路线：不是一张表，是排好序的一条线 */
function langPathBlock() {
  const path = LANG_PATHS[S.profile.major] || LANG_PATHS.ee;
  return '<div class="card">'
    + '<div class="ctitle">这个专业的编程语言路线</div>'
    + '<p class="small muted" style="margin-top:0">顺序不是随便排的：先有「把算法写成步骤」的能力，再谈脚本、对象和仿真。'
    + '这些课都在第 2 步的知识点列表里，学过哪块就勾哪块——勾过的，后面的任务会自动跳过它。</p>'
    + '<ol class="langpath">'
    + path.map((l) => {
      const c = langCourseOf(l.lid);
      const total = c ? c.units.length : 0;
      const done = c ? c.units.filter((u) => S.units[u.id] === "done").length : 0;
      return '<li class="lang' + (done === total && total ? " ok" : "") + '">'
        + '<div class="lhead"><b>' + l.name + '</b><span class="lwhen">' + l.when + "</span>"
        + (total ? '<span class="lprog">' + done + "/" + total + " 块</span>" : "") + "</div>"
        + '<p class="lwhy">' + l.why + "</p>"
        + '<p class="lfirst"><span class="muted">第一件：</span>' + l.first + "</p>"
        + "</li>";
    }).join("")
    + "</ol></div>";
}

/* ───────── 关于：长文稿入口 ───────── */

function screenAbout() {
  return '<div class="wrap">'
    + pageBack("回到主页", "backFromAbout")
    + '<p class="kicker">关于这个产品</p>'
    + '<h1>它为什么长这样。</h1>'
    + '<p class="lede">一句话：把「基础课 → 专业课 → 实习 → 出路」这条路径倒过来——先让你看见方向，再让一个问题把知识拖出来。</p>'
    + '<div class="card">'
    + '<div class="ctitle">四个不妥协的地方</div>'
    + '<ol class="tight">'
    + '<li><b>先给地图，不给答案。</b>方向比知识点先出现，因为不知道「要用它做什么」时，知识记不住。</li>'
    + '<li><b>一次只给一件事。</b>不把整个计划一次摊开，只给你现在能做完的那一件。</li>'
    + '<li><b>审查看过程，不看产出。</b>做完之后追问「为什么成立、哪里可能是错的」，答不上来的地方就是下次要补的地基。</li>'
    + '<li><b>交付的是诊断，不是分数。</b>这里没有正确率，只有「你现在缺哪一块」。</li>'
    + '</ol></div>'
    + '<div class="callout">完整的设想、风险、以及它凭什么是现在——都写在企划书里。</div>'
    + '<div class="foot"><a class="btn primary" href="plan.html" target="_blank" rel="noopener">打开完整企划书 ↗</a>'
    + '<button class="btn" data-act="backFromAbout">返回</button></div>'
    + "</div>";
}

/* ───────── 2. 学过什么 ───────── */

function screenKnow() {
  const totalDone = Object.keys(S.units).filter((u) => S.units[u] === "done").length;
  const totalDoing = Object.keys(S.units).filter((u) => S.units[u] === "doing").length;
  return '<div class="wrap">'
    + pageBack("回到方向", "toMap")
    + '<p class="kicker">第 2 步 · 你现在的进度</p>'
    + '<h1>你现在学到哪了？</h1>'
    + '<p class="lede">' + (S.dir ? '你选了「' + DIR_BY_ID[S.dir].name + '」。走这条路之前，先告诉我你学到哪了——差在哪，计划就补在哪。' : '不用勾整门课。高数修了一半就勾一半的知识点——差在哪，后面就补在哪。')
    + '已经学过 <b id="kcount">' + totalDone + '</b> 个知识点，在学 <b id="kdoing">' + totalDoing + " 个。</p>"
    + '<p class="legend">标记方法：每个知识点右边有一个按钮——<b>点一下 = 在学</b>，<b>再点一下 = 已学</b>，<b>第三下 = 清空</b>。'
    + "不用勾整门课，勾到你觉得「这块我大概会了」的那一层就行。</p>"
    + '<div class="courses">' + coursesOf(S.profile.major).map(courseBlock).join("") + '</div>'
    + '<div class="foot"><button class="btn" data-act="backHello">上一步</button>'
    + '<button class="btn primary" data-act="' + (S.dir ? "toGoal" : "toMap") + '">' + (S.dir ? "看我的计划" : "看看有哪些方向") + "</button></div>"
    + '</div>';
}

function courseBlock(c) {
  const d = c.units.filter((u) => S.units[u.id] === "done").length;
  const g = c.units.filter((u) => S.units[u.id] === "doing").length;
  const open = c.id === (window.__openCourse || "");
  return '<div class="course' + (open ? " open" : "") + '" data-course="' + c.id + '">'
    + '<button class="chead" data-act="fold" data-c="' + c.id + '">'
    + '<span class="cname">' + c.name + '</span>'
    + '<span class="cwhen">' + c.when + "</span>"
    + '<span class="csum">' + (d ? "学过 " + d : g ? "在学 " + g : "还没开始") + (d && g ? " · 在学 " + g : "") + "</span>"
    + '<span class="arrow">›</span></button>'
    + '<div class="clist">' + c.units.map(unitRow).join("") + '</div>'
    + '</div>';
}

function unitRow(u) {
  const st = S.units[u.id] || "";
  const label = st === "done" ? "学过" : st === "doing" ? "在学" : "没学";
  return '<div class="unit">'
    + '<span class="uname">' + u.name + '</span>'
    + '<button class="tstate ' + st + '" data-act="unit" data-u="' + u.id + '" title="点一下=在学，再点一下=已学，第三下=清空">' + label + "</button>"
    + "</div>";
}

/* ───────── 3. 方向地图 ───────── */

function screenMap() {
  return '<div class="wrap field-map">'
    + pageBack("回到专业介绍", "toIntro")
    + '<p class="kicker">01　/　专业地图</p>'
    + '<h1>从 ' + dirsOf(S.profile.major).length + ' 个方向里，选一个试试。</h1>'
    + '<p class="lede">看看各个方向的第一件事。圆点代表主任务，缺少的基础知识会在途中补上。</p>'
    + (dirsOf(S.profile.major).some(d => d.id === "comm") ? SignalLab.link(S.lab) : "")
    + '<div class="dirs">' + dirsOf(S.profile.major).map(dirCard).join("") + '</div>'
    + (S.profile.major === "cross" ? "" :
      '<div class="matrix cross"><h2 class="mini">如果你对其他专业的方向也感兴趣</h2>'
      + '<p class="small muted">这四条是跨学科的路，任何专业都能走；选一条，课程表会跟着换成对应专业的地基。</p>'
      + '<div class="dirs xdirs">' + CROSS_DIRECTIONS.map(dirCard).join("") + '</div></div>')
    + '<div class="foot"><button class="btn" data-act="toKnow">回去改进度</button>'
    + '<button class="btn ghost" data-act="toAbout">这份东西为什么长这样</button></div>'
    + '</div>';
}

/* ───────── 3.5 矩阵：整个网站的设计起点 ───────── */

function screenMatrix() {
  if (!S.lab) S.lab = SignalLab.start();
  const rs = resumeTarget();
  return '<div class="wrap narrow">'
    + pageBack("回到主页", "toLanding")
    + SignalLab.render(S.lab)
    + '<div class="matrix">'
    + '<h2 class="mini">延伸阅读 · 矩阵还能做什么？</h2>'
    + '<p class="small muted">展开一个应用，看看背后的数学。</p>'
    + '<div class="mcards">' + MATRIX_HOOKS.map((m) =>
      '<details class="mcard"><summary>' + m.head + "</summary><p>" + m.body + '</p><p class="muted">' + m.shows + "</p></details>").join("") + "</div>"
    + '</div>'

    + '<div class="foot">'
    + (rs
      ? '<button class="btn primary" data-act="resume">回到上次 · ' + resumeLabel() + " →</button>"
        + '<button class="btn" data-act="toMap">去挑一条路</button>'
      : '<button class="btn primary" data-act="toMap">去挑一条路 →</button>')
    + '<button class="btn ghost" data-act="toAbout">完整的四个不妥协</button></div>'
    + '</div>';
}

// 每个圆点代表一个实际步骤，线段分隔已完成和待做。
function routeStrip(d) {
  const stages = d.steps.map((step, i) => S.done.includes("step:" + d.id + ":" + i));
  const count = stages.filter(Boolean).length;
  return '<span class="route-strip"><span aria-hidden="true">' +
    stages.map(ok => '<i class="' + (ok ? "filled" : "") + '"></i>').join("") +
    '</span>' + (count ? count + " / " : "") + stages.length + ' 个主任务</span>';
}

function dirCard(d) {
  const need = [];
  d.steps.forEach((s) => (s.req || []).forEach((u) => { if (!learned(u)) need.push(UNITS[u].name); }));
  const uniq = need.filter((v, i) => need.indexOf(v) === i);
  return '<button class="dir" data-act="pick" data-d="' + d.id + '" style="--ac:' + d.accent + '">'
    + '<span class="dtag">' + d.tag + "</span>"
    + '<span class="dname">' + d.name + "</span>"
    + '<span class="dteaser">' + d.teaser + "</span>"
    + '<span class="first-lab"><b>第一件事</b>' + d.steps[0].t + '</span>'
    + '<span class="dneed">' + (uniq.length ? "会用到：" + uniq.join("、") : "不需要先修") + "</span>"
    + routeStrip(d)
    + '<span class="dgo">' + (S.dir === d.id ? '当前方向' : '查看路线') + ' ↗</span>'
    + "</button>";
}

/* ───────── 4. 目标 ───────── */

function estimate() {
  const q = queue(S.dir);
  const mins = q.reduce((s, t) => s + (t.min || 30), 0);
  const h = S.profile.hours === "2-3" ? 2.5 : S.profile.hours === "4-6" ? 5 : S.profile.hours === "8+" ? 8 : 3;
  const days = Math.max(q.length, Math.ceil(mins / (h * 60)));
  return { mins, days, perDay: Math.max(15, Math.round(mins / days)) };
}

function screenGoal() {
  const d = DIR_BY_ID[S.dir];
  const p = progressOf();
  const first = currentTask();
  const e = estimate();
  return '<div class="wrap narrow">'
    + pageBack("改我的进度", "toKnow")
    + '<p class="kicker">第 3 步 · 你的计划：' + d.name + '</p>'
    + '<h1>' + d.goal + '</h1>'
    + (d.id === "comm" ? SignalLab.link(S.lab) : "")
    + '<div class="card soft">'
    + '<div class="goalrow"><span class="muted">一共</span><b>' + p.all + " 件</b>"
    + '<span class="muted">· 按你每周 ' + S.profile.hours + ' 小时，大约 ' + e.days + ' 天</span></div>'
    + '<div class="dots">' + p.q.map(() => '<i></i>').join("") + "</div>"
    + '<p class="small muted">一天一件就够（每件 20–60 分钟）。做完一件，我再告诉你下一件。</p>'
    + (S.idea ? '<p class="small muted" style="margin-top:10px">你带来的问题：' + esc(S.idea) + '——走完这条路，我们回来改它。</p>' : "")
    + '</div>'
    + '<div class="card">'
    + '<p class="muted small">第一件</p>'
    + '<p class="ftitle">' + (first ? first.t : "—") + "</p>"
    + '<p class="small">' + (first ? first.why : "") + "</p>"
    + '</div>'
    + '<div class="foot"><button class="btn" data-act="toMap">换一条</button>'
    + '<button class="btn primary" data-act="toTask">开始第一件</button></div>'
    + '</div>';
}

/* ───────── 5. 当前这一件事 ───────── */

function screenTask() {
  const t = currentTask();
  if (!t) { S.screen = "finished"; return screenFinished(); }
  const p = progressOf();
  const n = p.done + 1;
  const g = gateOf(t);
  const per = Math.max(5, Math.round((t.min || 40) / Math.max(1, t.how.length) / 5) * 5);
  const prev = prevDoneKey(t.key);
  const lack = (g.n - g.ns) + (g.m - g.na);
  return '<div class="wrap narrow workbook">'
    + '<div class="tasktools"><details class="adjust"><summary>调整</summary>'
    + '<div class="adjustbody">'
    + '<p class="small muted">现在只显示手头这一件。想换方向、改进度或新建存档时再展开。</p>'
    + '<div class="adjustacts">'
    + '<button class="btn tiny" data-act="toMap">换方向</button>'
    + '<button class="btn tiny" data-act="toKnow">改知识进度</button>'
    + '<button class="btn tiny" data-act="toHello">改专业 / 时长</button>'
    + '<button class="btn tiny" data-act="toProgress">存档与记录</button>'
    + '<button class="btn tiny" data-act="newSave">新建存档</button>'
    + '</div></div></details>'
    + (prev ? '<button class="btn tiny ghost" data-act="openTask" data-key="' + prev + '">← 回看上一件</button>' : "")
    + '</div>'
    + '<div class="taskhead"><span class="kicker">练习 ' + String(n).padStart(2, "0") + " / " + p.all + "　·　约 " + t.min + " 分钟</span>"
    + '<div class="dots">' + p.q.map(x =>
      '<i class="' + (S.done.indexOf(x.key) >= 0 ? "on" : x.key === t.key ? "cur" : "") + '"></i>').join("") + "</div></div>"
    + '<h1>' + t.t + "</h1>"
    + '<p class="lede">' + t.why + "</p>"
    + '<div class="card">'
    + '<p class="muted small"><b>01　动手做</b>　每步约 ' + per + " 分钟</p>"
    + '<ul class="substeps">' + t.how.map((h, i) =>
      '<li><button class="sub' + (g.sub[i] ? " on" : "") + '" data-act="sub" data-i="' + i + '" aria-pressed="' + g.sub[i] + '">'
      + '<i></i><span>' + h + "</span></button></li>").join("") + "</ul>"
    + '<p class="stepcount">已勾 ' + g.ns + " / " + g.n + " 步</p>"
    + (t.from ? '<p class="small muted">来自：' + t.from + "</p>" : "")
    + '</div>'
    + '<div class="card soft">'
    + '<p class="muted small"><b>02　自我核对</b>　试着合上资料再回答</p>'
    + '<ul class="accept">' + accList(t).map((a, i) =>
      '<li><button class="acc' + (g.acc[i] ? " on" : "") + '" data-act="acc" data-i="' + i + '" aria-pressed="' + g.acc[i] + '">'
      + '<i></i><span>' + a + "</span></button></li>").join("") + "</ul>"
    + '<p class="stepcount">过关 ' + g.na + " / " + g.m + " 条 · 勾满才算做完</p>"
    + '</div>'
    + (t.key === "step:comm:0" ? SignalLab.link(S.lab) : "")
    + resBlock(t)
    + ((t.k === "do" || t.k === "learn")
      ? '<div class="card soft"><p class="muted small">留痕（可以不写）</p>'
        + '<p class="small muted" style="margin:4px 0 8px">写过的几行代码、跑出来的数字、你在截图里看到的东西——一句话也行。它不打分，只是让你下次翻回来知道做到哪了。</p>'
        + '<textarea id="ev" class="ta" placeholder="例如：误码率在 SNR=8dB 时约 1e-2，和书上那张图对得上">'
        + ((S.evidence && S.evidence[t.key]) ? S.evidence[t.key].text : "") + '</textarea></div>'
      : "")
    + '<div class="foot"><button class="btn primary" data-act="did"' + (g.ok ? "" : " disabled") + ">我做完了</button>"
    + '<button class="btn" data-act="stuck">我卡住了</button></div>'
    + (g.ok ? "" : '<p class="gatehint">还差 ' + lack + " 个勾。没做完也可以说「我卡住了」，先跳过这件。</p>")
    + (S.stuck ? '<div class="card soft"><p class="small"><b>卡住很正常。</b>你可以先把这一步的最小版本做出来——'
      + '暂缓的任务会排到后面，不计入完成。</p>'
      + (queue(S.dir).filter(x => !S.done.includes(x.key)).length > 1
        ? '<div class="foot"><button class="btn" data-act="skip">稍后再做</button></div>'
        : '<p>只剩这一件了，可以先休息，下次继续。</p>') + '</div>' : "")
    + '</div>';
}

/* 回看一件做过的（副页，不算正式进度） */
function screenReview() {
  const t = S.review ? taskByKey(S.review) : null;
  if (!t) { S.screen = "progress"; return screenProgress(); }
  const done = S.done.indexOf(t.key) >= 0;
  const g = gateOf(t);
  const pass = (S.pass || {})[t.key];
  const subs = (S.sub && S.sub[t.key]) || [];
  const anc = (S.answers || []).filter((a) => t.ask && a.q === t.ask.q).slice(-1)[0];
  const ev = (S.evidence || {})[t.key];
  return '<div class="wrap narrow">'
    + pageBack("回到我的进度", "toProgress")
    + '<p class="kicker">回看 · ' + (done ? "已完成" : "未完成") + (pass && pass.at ? " · " + new Date(pass.at).toLocaleDateString("zh-CN") : "") + "</p>"
    + '<h1>' + t.t + "</h1>"
    + '<p class="lede">' + t.why + "</p>"
    + '<div class="card"><p class="muted small">当时的 ' + t.how.length + " 小步</p>"
    + '<ul class="how">' + t.how.map((h, i) =>
      "<li>" + (subs[i] ? "✓ " : "○ ") + h + "</li>").join("") + "</ul></div>"
    + '<div class="card soft"><p class="muted small">验收</p>'
    + '<ul class="how">' + accList(t).map((a, i) =>
      "<li>" + (g.acc[i] ? "✓ " : "○ ") + a + "</li>").join("") + "</ul></div>"
    + (t.ask
      ? '<div class="card"><p class="muted small">自测：' + t.ask.q + "</p>"
        + (anc
          ? '<p class="small">你的回答：' + esc(anc.a || "（空）") + "</p>"
            + '<p class="small muted">关键词匹配：' + (anc.level === "good" ? "接住了" : anc.level === "mid" ? "碰到边了" : "没对上") + "</p>"
          : '<p class="small muted">当时没答这道题。</p>')
        + "</div>"
      : "")
    + (ev ? '<div class="card soft"><p class="muted small">留痕</p><p class="small">' + esc(ev.text) + "</p></div>" : "")
    + '<div class="foot">'
    + '<button class="btn primary" data-act="toTask">回到手头这一件</button>'
    + (done ? '<button class="btn" data-act="uncomplete" data-key="' + t.key + '">标记未完成，重做这件</button>' : "")
    + '</div></div>';
}

/* ───────── 6. 被追问 ───────── */

function screenCheck() {
  const t = currentTask();
  if (!t || !t.ask) { S.screen = "task"; return screenTask(); }
  return '<div class="wrap narrow">'
    + pageBack("回到这一件", "backTask")
    + '<p class="kicker">做完了，先别急着往下走</p>'
    + '<h1 class="q">' + t.ask.q + "</h1>"
    + '<p class="lede small">想到多少写多少，一句话也行。写得糙没关系，我要看的是你怎么想的。</p>'
    + '<textarea class="input area" id="ans" placeholder="我看到的 / 我的解释是……">' + esc(S.answers.filter(a => a.key === t.key).at(-1)?.a || "") + '</textarea>'
    + '<div class="foot"><button class="btn primary" data-act="submit">提交</button></div>'
    + '</div>';
}

/* ───────── 7. 反馈 ───────── */

function screenFeedback() {
  const L = S.last || {};
  const t = L.task;
  if (!t) { S.screen = 'task'; return screenTask(); }
  const j = L.judge || { level: "mid", hits: [], miss: [] };
  const next = currentTask();
  const p = progressOf();
  const retry = !S.done.includes(t.key);
  const tone = !t.ask ? "完成了" : j.level === "good" ? "提到了关键词" : j.level === "mid" ? "还可以补充" : "暂未匹配关键词";
  const cls = j.level === "good" ? "good" : j.level === "mid" ? "mid" : "low";
  return '<div class="wrap narrow">'
    + '<div class="fb ' + cls + '">'
    + '<span class="fbtag">' + tone + "</span>"
    + (!t.ask
      ? '<p class="fbtext">已记录这次练习。你可以随时在进度页回看。</p>'
      : j.level === "good"
        ? '<p class="fbtext">' + t.ask.follow + "</p>"
        : j.level === "mid"
          ? '<p class="fbtext">对照下面的提示，看看有没有遗漏。' + t.ask.follow + "</p>"
          : '<p class="fbtext">对照提示检查一下自己的思路：' + t.ask.follow + "</p>")
    + (j.miss && j.miss.length && j.level !== "good"
      ? '<p class="small muted">这个话题里值得再想一想的：' + j.miss.slice(0, 4).join("、") + "</p>" : "")
    + "</div>"
    + (t.ask ? '<p class="small muted">自测只匹配关键词，无法判断解释是否正确。请对照提示自行核实。</p>' : "")
    + (retry ? '<div class="foot"><button class="btn primary" data-act="retry">再答一次</button><button class="btn" data-act="backTask">回看任务</button><button class="btn" data-act="confirmPractice">我已核对，记为练习完成</button></div></div>' : (
      '<div class="ach">'
    + '<p class="kicker">本次练习</p>'
    + '<p class="achname">' + (t.k === "learn" ? (UNITS[t.unit] || {}).name : t.t) + "</p>"
    + '<div class="bar"><i style="width:' + Math.round((p.done / p.all) * 100) + '%"></i></div>'
    + '<p class="small muted">第 ' + p.done + " / " + p.all + " 件完成"
    + "</p>"
    + "</div>"
    + (next
      ? '<div class="card"><p class="muted small">下一件</p><p class="ftitle">' + next.t + "</p>"
        + '<p class="small muted">' + next.min + " 分钟 · 现在就可以开始</p></div>"
      : '<div class="card soft"><p class="ftitle">这条路的东西你走完了。</p>'
        + '<p class="small">可以尝试：' + (DIR_BY_ID[S.dir] || {}).unlock + "</p></div>")
    + '<div class="foot">'
    + (next ? '<button class="btn primary" data-act="toTask">开始下一件</button>'
      : '<button class="btn primary" data-act="toFinished">看总结</button>')
    + '<button class="btn" data-act="toProgress">我的进度</button></div>'
    + "</div>"));
}

/* ───────── 8. 走完 ───────── */

function screenFinished() {
  const d = DIR_BY_ID[S.dir] || {};
  const p = progressOf();
  return '<div class="wrap narrow">'
    + pageBack("回到主页", "toLanding")
    + '<p class="kicker">走完了一条路</p>'
    + '<h1>' + d.name + "，你已经走完一遍。</h1>"
    + '<p class="lede">' + (d.unlock || "") + "</p>"
    + (Object.keys(S.evidence || {}).length
      ? '<p class="small muted">你在这条路上留下了 ' + Object.keys(S.evidence).length + ' 条痕迹，都在「我的进度」里。</p>' : "")
    + '<div class="card"><p class="muted small">这一趟你做的事</p><ul class="done">'
    + listedTasks().map((t) => '<li class="' + (S.done.indexOf(t.key) >= 0 ? "ok" : "") + '">' + t.t + "</li>").join("")
    + "</ul></div>"
    + ideaBlock()
    + '<div class="foot"><button class="btn primary" data-act="toMap">换一条路</button>'
    + '<button class="btn" data-act="toProgress">我的进度</button></div>'
    + "</div>";
}

/* 走完一条路之后，回到你带来的那个问题 */
function ideaBlock() {
  if (!S.idea) {
    return '<div class="card soft"><div class="ctitle">你带来的问题</div>'
      + '<p class="small muted">这次你没写自己的问题。下次可以带着一个来——走完一条路之后，我们再回来改它。</p></div>';
  }
  const vs = S.versions || [];
  const head = '<div class="ctitle">你带来的问题 · ' + (vs.length ? "已改 " + vs.length + " 版" : "第 1 版") + "</div>";
  if (S.showIdeaEdit) {
    return '<div class="card soft">' + head
      + '<textarea class="input area" id="ideanew">' + esc(S.idea) + "</textarea>"
      + '<div class="foot" style="margin-top:0"><button class="btn primary" data-act="saveIdea">保存这一版</button>'
      + '<button class="btn" data-act="cancelIdea">先不改</button></div></div>';
  }
  return '<div class="card soft">' + head
    + '<p class="idea">' + esc(S.idea) + "</p>"
    + (vs.length ? '<p class="small muted">上一版：' + esc(vs[vs.length - 1]) + "</p>" : "")
    + '<div class="foot" style="margin-top:12px"><button class="btn" data-act="reviseIdea">走完这一趟，它该改哪里？</button></div>'
    + "</div>";
}

/* ───────── 9. 进度 ───────── */

function listedTasks() {
  const q = queue(S.dir);
  const inQ = {};
  q.forEach((t) => { inQ[t.key] = 1; });
  const extra = S.done.filter((k) => !inQ[k]).map((k) =>
    k.indexOf("learn:") === 0 ? learnTask(k.slice(6)) : { key: k, t: k });
  return q.concat(extra);
}


function savesBlock() {
  ensureSaves();
  const rows = S.saves.map(function (x) {
    const on = x.id === S.activeSave;
    const d = (x.snap && x.snap.done) || [];
    const dirName = (x.snap && x.snap.dir && DIR_BY_ID[x.snap.dir]) ? DIR_BY_ID[x.snap.dir].name : "还没选方向";
    return '<li class="' + (on ? "on" : "") + '">'
      + '<div class="sv-main"><b>' + x.name + "</b><span>" + dirName + " · 完成 " + d.length + " 件</span></div>"
      + '<div class="sv-act">'
      + (on ? '<span class="pill on">当前</span>'
        : '<button class="btn tiny" data-act="useSave" data-id="' + x.id + '">切换到这个</button>')
      + '<button class="btn tiny ghost" data-act="renameSave" data-id="' + x.id + '">改名</button>'
      + (S.saves.length > 1 ? '<button class="btn tiny ghost" data-act="delSave" data-id="' + x.id + '">删除</button>' : "")
      + "</div></li>";
  }).join("");
  return '<div class="card"><p class="muted small">我的存档（' + S.saves.length + "）</p>"
    + '<p class="small">想重来一次、或者试另一条路？新建一个存档，两条进度互不干扰，随时切回来。</p>'
    + '<ul class="saves">' + rows + "</ul>"
    + '<div class="foot tight"><button class="btn primary" data-act="newSave">新建一个存档</button>'
    + '<span class="small muted">存档会跟着账号同步（未登录时只在本机）</span></div></div>';
}

function screenProgress() {
  const d = S.dir ? DIR_BY_ID[S.dir] : null;
  const p = S.dir ? progressOf() : { done: 0, all: 0, q: [] };
  const items = S.dir ? listedTasks() : [];
  const paused = items.filter(t => S.deferred?.includes(t.key) && !S.done.includes(t.key)).length;
  const attempted = new Set(S.answers.map(a => a.key).filter(k => items.some(t => t.key === k))).size;
  return '<div class="wrap narrow">'
    + pageBack("回到主页", "toLanding")
    + '<p class="kicker">学习档案　/　当前路线</p>'
    + '<h1>' + (d ? d.name : "还没选方向") + "</h1>"
    + (d ? '<div class="record-grid"><div>完成练习<b>' + p.done + '</b></div><div>参加自测<b>' + attempted + '</b></div><div>暂缓任务<b>' + paused + '</b></div></div>'
      + (currentTask() ? '<button class="continue-lab" data-act="toTask"><span>继续练习　→</span>' + currentTask().t + '</button>' : '')
      + '<div class="card"><div class="goalrow"><span class="muted">已完成</span><b>' + p.done + " / " + p.all + "</b></div>"
      + '<div class="bar"><i style="width:' + Math.round((p.done / p.all) * 100) + '%"></i></div>'
      + '<p class="small muted">点任意一件可以回看它当时的小步、验收和自测；回看页里还能把它标回未完成重做。</p>'
      + '<ul class="jumps">' + items.map((t) => {
        const ok = S.done.indexOf(t.key) >= 0;
        const cur = !ok && currentTask() && currentTask().key === t.key;
        const pr = (S.pass || {})[t.key];
        return '<li><button class="jump' + (ok ? " ok" : cur ? " cur" : "") + '" data-act="openTask" data-key="' + t.key + '">'
          + '<i></i><span class="jt">' + t.t + "</span>"
          + '<span class="jtag">' + (ok ? (pr?.level === "good" ? "已自测" : "已完成") : cur ? "手头这件" : (S.deferred || []).includes(t.key) ? "已暂缓" : "没开始") + "</span></button></li>";
      }).join("") + "</ul></div>" : "")
    + (S.lab || S.dir === "comm" ? SignalLab.link(S.lab) : "")
    + savesBlock()
    + '<div class="card"><p class="muted small">练习记录</p>'
    + (S.achieved.length
      ? '<ul class="achlist">' + S.achieved.slice(0, 12).map((a) => "<li>" + a.t + "</li>").join("") + "</ul>"
      : '<p class="small muted">还没有。去做第一件事。</p>')
    + "</div>"
    + '<div class="card"><p class="muted small">你留下的痕迹</p>'
    + (Object.keys(S.evidence || {}).length
      ? '<ul class="evlist">' + Object.keys(S.evidence).map((k) => {
          const t = items.filter((x) => x.key === k)[0];
          const e = S.evidence[k];
          return "<li><b>" + (t ? t.t : k) + "</b><span>"
            + e.text.replace(/[<>]/g, "").slice(0, 120) + "</span></li>";
        }).join("") + "</ul>"
      : '<p class="small muted">还没有。做动手的那几件时，随手写一句就会存在这里。</p>')
    + "</div>"
    + '<div class="card"><p class="muted small">我收下的课</p>'
    + ((S.mine || []).length
      ? '<ul class="minelist">' + S.mine.map(function (m) {
          return '<li><a href="' + m.url + '" target="_blank" rel="noopener">' + m.title + '</a>'
            + '<span class="vmeta">' + m.author + '</span></li>';
        }).join('') + '</ul>'
      : '<p class="small muted">还没有。任务页「就地搜」出来的候选，点「收进我的清单」就会存到这里。</p>')
    + '</div>'
    + '<div class="card"><p class="muted small">知识进度</p>'
    + '<div class="ksum">' + Object.keys(S.units).filter((u) => S.units[u] === "done").length + " 个知识点标记为学过 · "
    + Object.keys(S.units).filter((u) => S.units[u] === "doing").length + " 个在学"
    + ' <button class="btn small" data-act="toKnow">去改</button></div></div>'
    + '<div class="card"><p class="muted small">检测与跟踪</p>'
    + '<div class="kv"><span>有练习记录</span><b>' + Object.keys(S.pass || {}).length + " / " + S.done.length + " 件</b></div>"
    + '<div class="kv"><span>最近 7 天动手</span><b>' + activeDays() + " 天</b></div>"
    + '<div class="kv"><span>留痕 / 自测</span><b>' + Object.keys(S.evidence || {}).length + " 条 / " + (S.answers || []).length + " 次</b></div>"
    + ((S.answers || []).length
      ? '<ul class="answers">' + S.answers.slice(-5).reverse().map((a) =>
          "<li><span class=\"lv " + (a.level || "mid") + '">' + (a.level === "good" ? "接住" : a.level === "mid" ? "半懂" : "没对") + "</span>"
          + '<span class="aq">' + esc(short(a.q || "", 30)) + "</span></li>").join("") + "</ul>"
      : '<p class="small muted">还没做过自测。带追问的那几件，做完会让你用一句话答一下，判过就记在这里。</p>')
    + "</div>"
    + '<div class="foot">'
    + (d ? '<button class="btn primary" data-act="toTask">回到手头这一件</button>' : "")
    + '<button class="btn" data-act="toMap">换一条路</button>'
    + '<button class="btn" data-act="export">导出我的记录</button>'
    + '<button class="btn ghost" data-act="reset">清空重来</button></div>'
    + "</div>";
}

/* ───────── 事件 ───────── */

document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  /* 点面板外面收起面板 */
  if (rail && rail.classList.contains("open") && !ev.target.closest("#rail")) {
    rail.classList.remove("open");
    const tg = rail.querySelector(".railtoggle");
    if (tg) tg.setAttribute("aria-expanded", "false");
  }
  if (!b) return;
  const act = b.dataset.act;

  if (act === "today") {
    location.href="index.html#today"; return;
  }
  if (act === "railToggle") {
    if (!rail) return;
    const open = rail.classList.toggle("open");
    b.setAttribute("aria-expanded", open ? "true" : "false");
    return;
  }

  /* 小选择器就地更新，不重绘整页（避免闪） */
  if (act === "grade" || act === "hours") {
    const v = b.dataset.v;
    if (act === "grade") S.profile.grade = v; else S.profile.hours = v;
    b.parentNode.querySelectorAll(".pick").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
    save();
    return;
  }

  if (act === "unit") {
    const u = b.dataset.u;
    const cur = S.units[u] || "";
    const next = cur === "" ? "doing" : cur === "doing" ? "done" : "";
    if (next) S.units[u] = next; else delete S.units[u];
    b.className = "tstate " + next;
    b.textContent = next === "done" ? "学过" : next === "doing" ? "在学" : "没学";
    const card = b.closest(".course");
    const cid = card.dataset.course;
    const c = coursesOf(S.profile.major).find((x) => x.id === cid);
    const d = c.units.filter((x) => S.units[x.id] === "done").length;
    const g = c.units.filter((x) => S.units[x.id] === "doing").length;
    card.querySelector(".csum").textContent = (d ? "学过 " + d : g ? "在学 " + g : "还没开始") + (d && g ? " · 在学 " + g : "");
    const kc = document.getElementById("kcount");
    const kd = document.getElementById("kdoing");
    if (kc) kc.textContent = Object.keys(S.units).filter((x) => S.units[x] === "done").length;
    if (kd) kd.textContent = Object.keys(S.units).filter((x) => S.units[x] === "doing").length;
    save();
    return;
  }

  if (act === "fold") {
    const id = b.dataset.c;
    const card = b.closest(".course");
    const open = card.classList.toggle("open");
    window.__openCourse = open ? id : "";
    return;
  }

  switch (act) {
    case "toHello":
    case "startNow": {
      S.screen = "hello";
      save();
      paint(true);
      return;
    }
    case "toLanding": {
      S.screen = "landing";
      save();
      paint(true);
      return;
    }
    case "resume": {
      resumeTo();
      return;
    }
    case "toMatrix": {
      S.screen = "matrix";
      paint(true);
      return;
    }
    case "newSave": {
      const name = (window.prompt("给这个存档起个名字（可留空）") || "").trim();
      newSave(name);
      paint(false);
      return;
    }
    case "useSave": {
      useSave(b.dataset.id);
      paint(false);
      return;
    }
    case "renameSave": {
      const t = S.saves.filter(function (x) { return x.id === b.dataset.id; })[0];
      const name = (window.prompt("新名字", t ? t.name : "") || "").trim();
      if (name) { renameSave(b.dataset.id, name); paint(false); }
      return;
    }
    case "delSave": {
      if (!window.confirm("删除这个存档？里面的进度会一起没。")) return;
      delSave(b.dataset.id);
      paint(false);
      return;
    }
    case "toIntro": {
      const it = document.getElementById("interest");
      if (it) S.profile.interest = it.value;
      S.screen = "intro"; paint(true); break;
    }
    case "toAbout":
      S.screen = "about"; paint(true); break;
    case "backFromAbout":
      S.screen = S.dir ? "goal" : S.knowDone ? "know" : "hello"; paint(true); break;
    case "toKnow": {
      const it = document.getElementById("interest");
      if (it) S.profile.interest = it.value;
      S.knowDone = true;
      S.screen = "know"; paint(true); break;
    }
    case "backHello":
      S.screen = "hello"; paint(true); break;
    case "toMap": {
      const ideaEl = document.getElementById("idea");
      if (ideaEl) S.idea = ideaEl.value;
      S.screen = "map"; paint(true); break;
    }
    case "pick":
      S.dir = b.dataset.d; S.last = null;
      S.screen = S.knowDone ? "goal" : "know";
      paint(true); break;
    case "toGoal":
      S.knowDone = true; S.screen = "goal"; paint(true); break;
    case "toTask":
      S.screen = "task"; S.stuck = false; paint(true); break;
    case "did": {
      const tt = currentTask();
      if (tt && !gateOf(tt).ok) { paint(false); break; }
      afterTask(); break;
    }
    case "sub": {
      const tt = currentTask();
      if (!tt) break;
      toggleAt("sub", tt.key, +b.dataset.i, tt.how.length);
      paint(false); break;
    }
    case "acc": {
      const tt = currentTask();
      if (!tt) break;
      toggleAt("acc", tt.key, +b.dataset.i, accList(tt).length);
      paint(false); break;
    }
    case "openTask":
      S.review = b.dataset.key; S.screen = "review"; paint(true); break;
    case "closeReview":
      S.review = null; S.screen = "progress"; paint(true); break;
    case "uncomplete": {
      const key = b.dataset.key;
      S.done = S.done.filter((k) => k !== key);
      delete S.sub[key]; delete S.acc[key];
      S.pass = S.pass || {};
      delete S.pass[key];
      if (key.indexOf("learn:") === 0) S.units[key.slice(6)] = "doing";
      S.review = null; S.screen = "task"; save(); paint(true); break;
    }
    case "findVid": {
      const kw = b.dataset.kw || "";
      S.vidRes = { kw: kw, loading: true };
      paint(false);
checkNet().then(function () { if (NET.ok) paint(false); });
      try {
        const r = await fetch("/api/search?kw=" + encodeURIComponent(kw));
        S.vidRes = Object.assign({ kw: kw }, await r.json());
      } catch (e) {
        S.vidRes = { kw: kw, ok: false, reason: "请求失败", items: [] };
      }
      paint(false);
      break;
    }
    case "saveVid": {
      const v = S.vidRes;
      const it = v && v.items ? v.items.filter(function (x) { return x.bvid === b.dataset.bvid; })[0] : null;
      if (it && !(S.mine || []).some(function (x) { return x.bvid === it.bvid; })) {
        S.mine = S.mine || [];
        S.mine.push({ bvid: it.bvid, title: it.title, author: it.author, url: it.url });
        save();
      }
      b.textContent = "已收 ✓";
      break;
    }
    case "aiTeacher":
      S.aiOpen = !S.aiOpen; paint(false); break;
    case "copyPrompt":
      S.promptOpen = !S.promptOpen; paint(false); break;
    case "askCfg":
      S.askOpen = !S.askOpen; paint(false); break;
    case "askCfgSave": {
      const b2 = document.getElementById("llmBase"), m2 = document.getElementById("llmModel"), k2 = document.getElementById("llmKey");
      const key = (k2 && k2.value.trim()) || undefined;
      window.LLM.set({ base: b2 && b2.value.trim(), model: m2 && m2.value.trim(), key: key });
      S.askOpen = false; paint(false); break;
    }
    case "askCfgClear":
      window.LLM.clear(); paint(false); break;
    case "askSend": {
      const q = document.getElementById("askq");
      const text = q && q.value.trim();
      if (!text) { if (q) q.focus(); break; }
      const t2 = currentTask();
      if (!t2) break;
      const box = document.getElementById("aichat");
      const chat = (S.chats[t2.key] = S.chats[t2.key] || []);
      chat.push({ role: "user", content: text });
      var ai = null;
      if (box) {
        const u = document.createElement("div");
        u.className = "bubble me"; u.textContent = text; box.appendChild(u);
        ai = document.createElement("div");
        ai.className = "bubble ai"; ai.textContent = "…"; box.appendChild(ai);
        box.scrollTop = box.scrollHeight;
      }
      if (q) q.value = "";
      const messages = [{ role: "system", content: askContext(t2) }]
        .concat(chat.slice(-6).map((m) => ({ role: m.role, content: m.content })));
      window.LLM.ask(messages,
        function (delta, full) { if (ai) { ai.textContent = full; box.scrollTop = box.scrollHeight; } },
        function (full) {
          chat.push({ role: "assistant", content: full });
          save();
          if (!full && ai) ai.textContent = "（模型没有返回内容）";
        },
        function (msg) {
          if (ai) { ai.className = "bubble ai err"; ai.textContent = msg; }
        });
      break;
    }
    case "closeAI":
      S.aiOpen = false; paint(false); break;
    case "copyAI": {
      const el = document.getElementById("aitext");
      if (el) {
        el.select();
        try { document.execCommand("copy"); } catch (e) {}
        b.textContent = "已复制 ✓";
      }
      break;
    }
    case "stuck":
      S.stuck = true; paint(false); break;
    case "skip": {
      const t = currentTask();
      if (t) { saveEvidence(t); deferTask(t); }
      break;
    }
    case "retry":
      S.screen = "check";
      paint(true);
      break;
    case "confirmPractice": {
      const t = currentTask();
      if (t && S.last?.task.key === t.key) {
        completeTask(t);
        S.pass[t.key] = { at: Date.now(), level: "self" };
        S.screen = currentTask() ? "task" : "finished"; paint(true);
      }
      break;
    }
    case "backTask":
      S.screen = "task"; paint(false); break;
    case "submit":
      submitAnswer(); break;
    case "reviseIdea":
      S.showIdeaEdit = true; paint(false); break;
    case "cancelIdea":
      S.showIdeaEdit = false; paint(false); break;
    case "saveIdea": {
      const el = document.getElementById("ideanew");
      const v = el ? el.value.trim() : "";
      if (v) {
        S.versions = S.versions || [];
        S.versions.push(S.idea);
        S.idea = v;
      }
      S.showIdeaEdit = false; save(); paint(false); break;
    }
    case "toFinished":
      S.screen = "finished"; paint(true); break;
    case "toProgress":
      S.screen = "progress"; paint(true); break;
    case "nav": {
      const n = +b.dataset.n;
      if (n === 1) S.screen = S.dir ? "map" : "intro";
      else if (n === 2) S.screen = "know";
      else S.screen = S.dir ? (currentTask() ? "task" : "finished") : "intro";
      paint(true); break;
    }
    case "export": {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "先见-我的记录.json";
      a.click();
      break;
    }
    case "reset":
      if (confirm("清空这台电脑上的记录？")) { localStorage.removeItem(KEY); S = JSON.parse(JSON.stringify(DEFAULT)); paint(true); }
      break;
  }
});

/* 下拉选择（学校 / 专业） */
document.addEventListener("change", (ev) => {
  const el = ev.target.closest("select[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  if (act === "school") {
    S.profile.school = el.value;
    save();
    return;
  }
  if (act === "major") {
    S.profile.major = el.value;
    const d = S.dir && DIR_BY_ID[S.dir];
    const keep = d && (CROSS_DIRECTIONS.indexOf(d) >= 0 || dirsOf(el.value).some((x) => x.id === d.id));
    if (!keep) { S.dir = null; S.last = null; }
    save();
    paint(false);
  }
});

/* 输入框回车也能提交 */
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey) && S.screen === "check") submitAnswer();
  if (ev.key === "Escape" && rail && rail.classList.contains("open")) {
    rail.classList.remove("open");
    const tg = rail.querySelector(".railtoggle");
    if (tg) tg.setAttribute("aria-expanded", "false");
  }
});

function saveEvidence(t) {
  const el = document.getElementById("ev");
  const v = el ? el.value.trim() : "";
  if (!v) return;
  S.evidence = S.evidence || {};
  S.evidence[t.key] = { text: v, at: Date.now() };
}

function afterTask() {
  const t = currentTask();
  if (t) saveEvidence(t);
  if (!t) { S.screen = "finished"; return paint(true); }
  if (t.ask) {
    S.screen = "check";
    paint(false);
    setTimeout(() => {
      const ta = document.getElementById("ans");
      if (ta) ta.focus();
    }, 80);
    return;
  }
  completeTask(t);
  S.pass = S.pass || {};
  S.pass[t.key] = { at: Date.now(), level: "通过" };
  S.last = { task: t, judge: { level: "good", hits: [], miss: [] } };
  S.screen = "feedback";
  paint(false);
}

function submitAnswer() {
  const t = currentTask();
  const ta = document.getElementById("ans");
  if (S.screen !== "check" || !t || !t.ask || !ta) return;
  const text = ta.value.trim();
  if (!text) {
    ta.setCustomValidity("先写一句自己的想法，或返回任务稍后再做。");
    ta.oninput = () => ta.setCustomValidity("");
    ta.reportValidity();
    return;
  }
  const j = judge(t.ask, text);
  S.answers.push({ q: t.ask.q, a: text, level: j.level, at: Date.now(), key: t.key });
  if (j.level === "good") {
    completeTask(t);
    S.pass = S.pass || {};
    S.pass[t.key] = { at: Date.now(), level: j.level };
  }
  S.last = { task: t, judge: j };
  S.screen = "feedback";
  paint(false);
}

/* ───────── 小工具 ───────── */

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

SignalLab.bind(() => S.lab, save, () => {
  // 局部替换，避免换题触发整页过渡。
  const section = document.querySelector(".signal-lab");
  section.outerHTML = SignalLab.render(S.lab);
  SignalLab.update(S.lab);
  save();
  document.getElementById("lab-title").focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

/* 启动 */
function openTodayLink() {
  if (location.hash !== "#today") return;
  S.screen="today";
  history.replaceState(null,"",location.pathname+location.search);
  return true;
}
openTodayLink();
window.addEventListener("hashchange",()=>{ if(openTodayLink())paint(true); });
if (/^https?:$/.test(location.protocol)) {
  if(S.screen==="today")location.replace("index.html#today");
} else {
  window.dailyPrep={refresh(){const el=document.getElementById("daily-plan");if(el)el.textContent="请通过先见本地服务打开今日学习。"}};
}
if (S.screen === "task" || S.screen === "check" || S.screen === "feedback") {
  if (!S.dir || !currentTask()) S.screen = S.dir ? "finished" : "map";
}
paint(false);
checkNet().then(function () { if (NET.ok) paint(false); });

/* ───────── 跨设备同步：只同步结构性进度 ─────────
   同步：完成到哪些任务、知识点标过什么、拿到哪些成就、专业/方向/年级/每周时长
   不同步：你写的想法、留痕正文、答题原文（这些只在本机）
*/
const UNIT_RANK = { doing: 1, done: 2 };

function syncSnapshot() {
  return {
    v: 2,
    at: Date.now(),
    profile: {
      school: S.profile.school,
      major: S.profile.major,
      grade: S.profile.grade,
      hours: S.profile.hours,
    },
    dir: S.dir || null,
    units: Object.assign({}, S.units),
    // 存档含本地答题与笔记，只同步进度字段。
    saves: (S.saves || []).map(({ id, name, at, snap = {} }) => {
      const { school, major, grade, hours } = snap.profile || {};
      const { dir, units, done, achieved, deferred, sub, acc, pass } = snap;
      return { id, name, at, snap: { profile: { school, major, grade, hours },
        dir, units, done, achieved, deferred, sub, acc, pass } };
    }),
    activeSave: S.activeSave,
    done: S.done.slice(),
    achieved: (S.achieved || []).map(function (a) {
      return { key: a.key || a.t, t: a.t, at: a.at };
    }),
  };
}

function syncMerge(remote) {
  if (!remote || typeof remote !== "object") return { added: 0 };
  let added = 0;

  const units = remote.units || {};
  Object.keys(units).forEach(function (k) {
    const r = UNIT_RANK[units[k]] || 0;
    const l = UNIT_RANK[S.units[k]] || 0;
    if (r > l) {
      S.units[k] = units[k];
      added += 1;
    }
  });

  (remote.done || []).forEach(function (k) {
    if (typeof k === "string" && S.done.indexOf(k) < 0) {
      S.done.push(k);
      added += 1;
    }
  });

  const have = {};
  (S.achieved || []).forEach(function (a) {
    if (a) have[a.key || a.t] = 1;
  });
  (remote.achieved || []).forEach(function (a) {
    const k = a && (a.key || a.t);
    if (k && !have[k]) {
      S.achieved.push(a);
      have[k] = 1;
      added += 1;
    }
  });

  // 存档：按 id 并集；同 id 取「完成件数更多」的那份，避免远端把本地清掉
  if (Array.isArray(remote.saves) && remote.saves.length) {
    if (!Array.isArray(S.saves)) S.saves = [];
    remote.saves.forEach(function (rs) {
      const mine = S.saves.filter(function (x) { return x.id === rs.id; })[0];
      if (!mine) { S.saves.push(rs); added += 1; }
      else {
        const a = (mine.snap && mine.snap.done ? mine.snap.done.length : 0);
        const b = (rs.snap && rs.snap.done ? rs.snap.done.length : 0);
        if (b > a) { mine.snap = { ...mine.snap, ...rs.snap,
          answers: mine.snap?.answers || [], evidence: mine.snap?.evidence || {},
          idea: mine.snap?.idea || "", versions: mine.snap?.versions || [], mine: mine.snap?.mine || [] }; mine.name = rs.name || mine.name; added += 1; }
      }
    });
    if (remote.activeSave && S.saves.some(function (x) { return x.id === remote.activeSave; })) {
      if (!S.activeSave || S.activeSave === remote.activeSave) S.activeSave = remote.activeSave;
    }
  }

  if (!S.dir && remote.dir && DIR_BY_ID[remote.dir]) S.dir = remote.dir;
  if (remote.profile) {
    ["school", "major", "grade", "hours"].forEach(function (k) {
      if (!S.profile[k] && remote.profile[k]) S.profile[k] = remote.profile[k];
    });
  }

  save();
  return { added: added };
}

window.XJ_BRIDGE = {
  snapshot: syncSnapshot,
  merge: syncMerge,
  repaint: function () {
    paint(false);
  },
  screen: function () {
    return S.screen;
  },
  go: function (name) {
    S.screen = name;
    save();
    paint(true);
  },
};
