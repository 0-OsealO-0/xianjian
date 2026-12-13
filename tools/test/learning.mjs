// 可选浏览器回归测试，需 playwright-core 和 Chrome。运行 node tools/test/learning.mjs
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(new URL("../../大报告/原型/index.html", import.meta.url).href);
  for (const width of [320, 390, 820, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
  }
  await page.click(".plate");
  assert.equal(await page.evaluate(() => S.screen), "matrix");
  await page.evaluate(() => {
    S.dir = Object.keys(DIR_BY_ID).find(id => queue(id).some(t => t.ask));
    const first = currentTask();
    deferTask(first);
    if (S.done.length || currentTask().key === first.key) throw Error("暂缓状态错误");
    S.deferred = [];
    const tasks = queue(S.dir);
    const task = tasks.find(t => t.ask);
    S.done = tasks.slice(0, tasks.indexOf(task)).map(t => t.key);
    S.screen = "check";
    paint(false);
    submitAnswer();
    if (S.done.includes(task.key) || S.answers.length) throw Error("空答被记录");
    document.querySelector("#ans").value = "不清楚啊";
    submitAnswer();
    if (S.done.includes(task.key)) throw Error("自测未匹配却完成");
    document.querySelector('[data-act="retry"]').click();
    document.querySelector("#ans").value = task.ask.expect.join(" ") + "回答";
    submitAnswer();
    if (!S.done.includes(task.key)) throw Error("重答失败");
    const snap = snapNow();
    applySnap({});
    if (S.answers.length || S.pass[task.key]) throw Error("串档");
    applySnap(snap);
    if (S.answers.length !== 2 || !S.pass[task.key]) throw Error("存档恢复失败");
    S.saves = [{ id: "test", snap }];
    const cloud = syncSnapshot().saves[0].snap;
    if (["answers", "evidence", "idea", "versions"].some(k => k in cloud)) throw Error("上传本地文字");
    const learn = tasks.find(t => t.k === "learn");
    if (!learn) throw Error("缺少补课样本");
    completeTask(learn);
    if (learned(learn.unit)) throw Error("练习自动标为学过");
  });
  assert.deepEqual(errors, []);
  console.log("学习流程、存档和首页布局检查通过");
} finally {
  await browser.close();
}
