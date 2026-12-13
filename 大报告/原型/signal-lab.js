/* 通信与网络 · 双天线实验。仅在当前本地存档中保存，独立于主任务队列。 */
const SignalLab = (() => {
  const day = 24 * 60 * 60 * 1000;
  const titles = ["分开两路信号", "找出第二组解", "换一组天线", "实验记录"];
  const start = () => ({ stage: 0, x: 1, y: 1, history: [] });

  // 两条直线分别是读数给出的约束。坐标轴范围都是 0…5。
  function plot(duplicate) {
    let grid = "";
    for (let n = 0; n <= 5; n++) {
      const c = 32 + 44 * n;
      grid += `<path d="M${c} 32v220 M32 ${c}h220" stroke="#fff" opacity=".18"/>
        <text x="${c}" y="273">${n}</text><text x="15" y="${257 - n * 44}">${n}</text>`;
    }
    return `<svg viewBox="0 0 292 288" role="img" aria-label="横轴为 A，纵轴为 B。两条读数线${duplicate ? "重合" : "相交"}，白点表示你的选择。">
      <g fill="white" text-anchor="middle" font-size="13">${grid}
        <text x="272" y="257">A</text><text x="32" y="20">B</text>
      </g>
      <path d="M32 32L252 252" stroke="#ffcd72" stroke-width="4"/>
      <path d="${duplicate ? "M32 32L252 252" : "M76 252L252 76"}" stroke="#89f8e6" stroke-width="4" stroke-dasharray="8 6"/>
      <circle id="lab-dot" r="8" stroke="#102c70" stroke-width="3" fill="white"/>
    </svg>`;
  }

  function matrix(s) {
    const row = s.stage ? [2, 2] : [1, -1];
    return `<div class="lab-matrix">
      <div class="lab-product" aria-label="信道矩阵乘发射向量等于读数">
        <span class="lab-array"><b>1</b><b>1</b><b>${row[0]}</b><b>${row[1]}</b></span>
        <span aria-hidden="true">·</span>
        <span class="lab-array vector"><b>A</b><b>B</b></span> =
        <span class="lab-array vector"><b id="lab-u"></b><b id="lab-v"></b></span>
      </div>
      <p>左边的方阵就是 H，每一行对应一根天线。${s.stage
        ? "第二行是第一行的两倍，所以换一组发射值也可能得到相同读数。"
        : "第一行取和，第二行取差。拖动滑杆，看看两行的读数怎么变。"} </p>
    </div>`;
  }

  function sliders(s) {
    return `<div class="lab-bench">
      <div class="lab-plot">${plot(s.stage === 1)}
        <div><span>━ 天线 1</span>　<span>┄ 天线 2</span>　● 你的选择</div>
      </div>
      <div class="lab-controls">
        ${["x","y"].map((k,i) => `<label>${i ? "B" : "A"}　发射值 <output id="lab-${k}"></output>
          <input type="range" min="0" max="5" step="1" value="${s[k]}" data-signal="${k}" aria-label="发射值 ${i ? "B" : "A"}">
        </label>`).join("")}
        <div id="lab-meter" aria-live="polite"></div>
        <button class="btn primary" data-lab="lock"></button>
      </div>
    </div>`;
  }

  function update(s) {
    const dot = document.getElementById("lab-dot");
    if (!dot) return;
    dot.setAttribute("cx", 32 + s.x * 44);
    dot.setAttribute("cy", 252 - s.y * 44);
    document.getElementById("lab-x").value = s.x;
    document.getElementById("lab-y").value = s.y;
    const sum = s.x + s.y;
    const other = s.stage ? 2 * sum : s.x - s.y;
    document.getElementById("lab-u").textContent = sum;
    document.getElementById("lab-v").textContent = other;
    const goal = s.stage ? 10 : 1;
    const same = s.first && s.x === s.first[0] && s.y === s.first[1];
    const ok = sum === 5 && other === goal && !same;
    const readout = (eq, n, target) => `<p>${eq} = ${n}<span>${n === target ? "✓ 符合" : "目标 " + target}</span></p>`;
    document.getElementById("lab-meter").innerHTML = readout("A + B", sum, 5)
      + readout(s.stage ? "2A + 2B" : "A − B", other, goal)
      + (s.stage ? `<small>已记录 (${s.first.join(", ")})，请找另一组。</small>` : "");
    const lock = document.querySelector("[data-lab=lock]");
    lock.disabled = !ok;
    lock.textContent = s.stage ? "记录另一组解 →" : "核对这组信号 →";
  }

  function exercise(s) {
    const h = s.challenge;
    return `<p class="lede">这次只给读数。发射值是 0 到 5 的整数。把两路信号分别填进去，再判断能否唯一还原。</p>
      <form class="lab-test" id="lab-test">
        <div class="lab-equations"><span>A + ${h.k}B = ${h.u}</span><span>2A − B = ${h.v}</span></div>
        <div class="lab-values">${["A","B"].map(k => `<label>发射值 ${k}<input class="input" type="number" name="${k}" min="0" max="5" step="1" required autocomplete="off"></label>`).join("")}</div>
        <fieldset><legend>为什么这两条读数足够？</legend>
          ${["有两根天线就一定够。","两个方程的系数不成比例，两条线只有一个交点。","只要读数不同就能唯一还原。"].map((text,i) =>
            `<label><input type="radio" name="why" value="${i}" required> ${text}</label>`).join("")}
        </fieldset>
        <div class="foot"><button class="btn primary" type="submit">核对答案</button>
          <button type="button" class="btn" data-lab="hint">给我提示</button></div>
        <p role="status" id="lab-feedback"></p>
        ${h.hint ? hint(h) : ""}
      </form>`;
  }

  function hint(h) {
    return `<p class="lab-hint">把第二式乘以 ${h.k}，再与第一式相加，B 就抵消了。求出 A 后，代回第二式。</p>`;
  }

  function challenge(s) {
    const last = s.history.at(-1);
    const random = () => 1 + Math.floor(Math.random() * 5);
    const a = random(), k = last?.k === 2 ? 3 : 2;
    let b = random();
    if (last?.a === a && last.b === b) b = b % 5 + 1;
    s.challenge = { k, u: a + k*b, v: 2*a - b, tries: 0, hint: false, started: Date.now() };
    s.stage = 2;
  }

  function log(s) {
    const recent = s.history.at(-1);
    return `<p class="lede">A = ${recent.a}，B = ${recent.b}。把第二式乘以 ${recent.k}，再加上第一式，得到 ${2*recent.k+1}A = ${recent.u + recent.k*recent.v}。代回两式，读数分别为 ${recent.u} 和 ${recent.v}。</p>
      <div class="card"><h2 class="mini">你已经验证了什么？</h2>
        <p>第一组里，和为 5、差为 1，只有 (3, 2) 符合。第二组里，(${s.first.join(", ")}) 和 (${s.second.join(", ")}) 都符合。第二根天线只是把第一根的读数放大了两倍。</p>
        <p>每根天线的两个系数放成一行，就得到信道矩阵 H。在这个无噪声模型中，两行不成比例时，H 可逆，才能从读数唯一还原任意两路实数信号。</p>
        <p class="small muted">真实接收还有噪声。两条线越接近平行，读数的小变化就越可能让交点偏移很远。</p></div>
      <h2 class="mini">最近的独立题</h2>
      ${s.history.slice(-4).reverse().map(r => `<div class="lab-row"><span>${new Date(r.at).toLocaleDateString("zh-CN")}　${r.delayed ? "隔日复测" : "练习"}</span><b>${r.tries} 次提交 · ${r.hint ? "用过提示" : "未用提示"}</b></div>`).join("")}
      <p class="small muted">记录只保存在本机当前存档中。上一次通过后隔 24 小时再开始新题，可记录为隔日复测。</p>
      <div class="foot"><button class="btn primary" data-lab="again">换一道题</button>
        <button class="btn" data-lab="restart">重做实验</button>
        <button class="btn" data-act="toProgress">查看学习档案</button></div>`;
  }

  function render(s) {
    const i = s.stage;
    const experiment = i < 2 ? `
      <p class="lede">${i === 0
        ? "同一时刻，两根天线分别测到两路信号的和与差。拖动 A、B，让白点同时落在两条线上。"
        : "刚才两条线相交在 (3, 2)。现在第二根天线只测到和的两倍，两条线重合了。你能给出另一组同样符合读数的信号吗？"}</p>
      ${sliders(s)}
      ${matrix(s)}
      <details class="lab-note"><summary>读图与模型假设</summary>
        <p>把横坐标当作 A，纵坐标当作 B。线上每个点都满足对应天线的读数。这里只考虑已知系数、没有噪声的一个采样时刻，用 0 到 5 的整数做实验。</p>
        <p>${i ? "只要和不变，第二条读数也不变。试着让一个值增加 1，另一个减少 1。" : "两个目标分别是 A + B = 5、A − B = 1。先让和符合，再看差需要增大还是减小。"}</p>
      </details>` : i === 2 ? exercise(s) : log(s);
    return `<section class="signal-lab" aria-labelledby="lab-title">
      <div class="lab-index">通信与网络　/　双天线实验 <span>${i < 3 ? "0" + (i+1) + " / 03" : "已完成"}</span></div>
      <h1 id="lab-title" tabindex="-1">${titles[i]}</h1>${experiment}</section>`;
  }

  function link(s) {
    const last = s?.history.at(-1);
    const label = s?.stage === 3
      ? (Date.now() - last.at >= day ? "可以隔日复测" : "查看实验记录")
      : s ? "继续实验" : "动手试试";
    return `<button class="lab-link" data-act="toMatrix"><span>通信与网络　/　双天线实验</span>
      <b>怎样分开混合信号？</b><span>${label} →</span></button>`;
  }

  function bind(state, store, draw) {
    document.addEventListener("input", e => {
      const key = e.target.dataset.signal;
      if (key !== "x" && key !== "y") return;
      const s = state();
      s[key] = e.target.valueAsNumber;
      update(s);
    });
    document.addEventListener("change", e => { if (e.target.dataset.signal) store(); });
    document.addEventListener("click", e => {
      const action = e.target.closest("[data-lab]")?.dataset.lab;
      if (!action) return;
      const s = state();
      if (action === "lock") {
        if (s.x + s.y !== 5) return;
        if (s.stage === 0 && s.x - s.y === 1) {
          s.first = [s.x, s.y];
          s.stage = 1;
        } else if (s.stage === 1 && s.x !== s.first[0]) {
          s.second = [s.x, s.y];
          challenge(s);
        } else return;
      } else if (action === "hint") {
        const h = s.challenge;
        if (!h.hint) {
          h.hint = true;
          document.getElementById("lab-test").insertAdjacentHTML("beforeend", hint(h));
          store();
        }
        return;
      } else if (action === "again") challenge(s);
      else if (action === "restart") {
        const history = s.history;
        Object.assign(s, start(), { history, first: null, second: null, challenge: null });
      }
      draw();
    });
    document.addEventListener("submit", e => {
      if (e.target.id !== "lab-test") return;
      e.preventDefault();
      const s = state();
      if (s.stage !== 2) return;
      const h = s.challenge;
      const answers = new FormData(e.target);
      const a = Number(answers.get("A")), b = Number(answers.get("B"));
      h.tries++;
      const feedback = document.getElementById("lab-feedback");
      if (a + h.k*b !== h.u || 2*a - b !== h.v) {
        feedback.textContent = `代入后读数为 ${a+h.k*b} 和 ${2*a-b}。请和题目中的两条读数逐一核对。`;
      } else if (answers.get("why") !== "1") {
        feedback.textContent = "数值正确。回想读数为 5 和 10 时，我们找到了两组解。再看看系数。";
      } else {
        const previous = s.history.at(-1);
        s.history.push({ ...h, a, b, at: Date.now(), delayed: !!previous && h.started - previous.at >= day });
        s.history = s.history.slice(-20);
        s.stage = 3;
        draw();
        return;
      }
      store();
    });
  }
  return { start, render, update, link, bind };
})();
