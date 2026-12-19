// 运行 node tools/test/signal-lab.mjs，依赖同 learning.mjs。
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(new URL("../../大报告/原型/study.html", import.meta.url).href);
  const open = () => page.click(".plate");
  const lock = page.locator("[data-lab=lock]");
  const set = async (a,b) => {
    for (const [i,n] of [a,b].entries()) {
      const slider = page.getByRole("slider").nth(i);
      await slider.press("Home");
      for (let j=0; j<n; j++) await slider.press("ArrowRight");
    }
  };
  const widths = async () => {
    for (const width of [320,390,820,900,1366]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  };
  await open();
  await widths();
  assert.ok(await lock.isDisabled());
  await set(3,2);
  await lock.click();
  assert.ok(await lock.isDisabled());
  await set(4,1);
  await lock.click();
  await widths();
  const question = await page.locator(".lab-equations").innerText();
  await page.reload();
  await open();
  assert.equal(await page.locator(".lab-equations").innerText(), question);
  const submit = async (a,b,choice) => {
    await page.fill("[name=A]",String(a));
    await page.fill("[name=B]",String(b));
    await page.check('[name=why][value="' + choice + '"]');
    await page.click("#lab-test [type=submit]");
  };
  const solve = () => page.evaluate(() => {
    const {k,u,v} = S.lab.challenge;
    const a = (u+k*v)/(1+2*k);
    return [a,2*a-v];
  });
  await submit(0,0,1);
  assert.match(await page.innerText("#lab-feedback"),/代入/);
  await page.click("[data-lab=hint]");
  const answer = await solve();
  await submit(...answer,0);
  assert.match(await page.innerText("#lab-feedback"),/数值正确/);
  await submit(...answer,1);
  assert.match(await page.innerText(".lab-row"),/3 次提交 · 用过提示/);
  await widths();
  await page.evaluate(() => { S.lab.history[0].at -= 86401000; });
  await page.click("[data-lab=again]");
  assert.notEqual(await page.locator(".lab-equations").innerText(),question);
  await submit(...await solve(),1);
  assert.match(await page.locator(".lab-row").first().innerText(),/隔日复测.*未用提示/s);
  await page.click(".signal-lab [data-act=toProgress]");
  await page.click(".lab-link");
  assert.equal(await page.locator(".lab-row").count(),2);
  assert.equal(await page.evaluate(() => JSON.stringify(syncSnapshot()).includes('"lab"')),false);
  assert.deepEqual(await page.evaluate(() => {
    const id = S.activeSave;
    newSave("其他路线");
    const blank = S.lab === null;
    useSave(id);
    return [blank,S.lab.history.length,S.done.length];
  }),[true,2,0]);
  assert.deepEqual(errors,[]);
  console.log("双天线实验通过：布局、读数与重合、独立题、提示、刷新、模拟隔日、存档和同步边界");
} finally {
  await browser.close();
}
