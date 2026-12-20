import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
  const p=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'});
  const base=process.env.XJ_PREVIEW||'http://127.0.0.1:8787/';
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  const click=s=>p.locator(s).first().click();
  const go=name=>click('nav a[href="#'+name+'"]');
  await p.goto(base);
  await p.waitForSelector('.sky');
  await p.evaluate(()=>{
    localStorage.removeItem('xianjian.home.v1');
    localStorage.setItem('xianjian.calendar.watch',JSON.stringify(['electronics-2027']));
    localStorage.setItem('xianjian.v3.state',JSON.stringify({units:{'e-law':'doing'},saves:[{snap:{units:{'e-law':'done'}}}]}));
  });
  await p.reload();
  await p.waitForSelector('[data-finish]');
  assert.equal(await p.evaluate(()=>S.units['e-law']),'done');
  await click('[data-finish]');
  await go('goals');
  await click('[data-open="electronics-2027"]');
  await p.waitForSelector('[data-undo]');
  assert.equal(await p.locator('li a[href="study.html#lab"]').count(),1);
  assert.ok(await p.locator('li a[href^="library.html?q="]').count()>0);
  await click('.daily summary');
  await click('[data-item="try:e-law"]');
  await click('.close-exam');
  await click('[data-set="2"]');
  await p.fill('#note','测试成果');
  await click('[data-set="3"]');
  await p.reload();
  await p.waitForSelector('#note');
  assert.equal(await p.inputValue('#note'),'测试成果');
  assert.equal(await p.evaluate(()=>S.goals['electronics-2027'].stage),3);
  await go('discover');
  await p.fill('#search','英语');
  await click('[data-like]');
  await go('goals');
  await click('[data-move]');
  await go('today');
  await p.waitForSelector('[data-later]');
  await click('[data-later]');
  await go('me');
  await p.waitForSelector('a[href="study.html#history"]');
  assert.equal(await p.locator('a[href="study.html#lab"]').count(),0);
  await p.fill('[name=keywords]','建模');
  await click('#prefs button');
  assert.equal(await p.evaluate(()=>S.keywords),'建模');
  for(const width of [320,375,820,1300]){
    await p.setViewportSize({width,height:800});
    for(const name of ['today','discover','goals','me']){
      await go(name);
      await p.waitForSelector('nav a[aria-current=page][href="#'+name+'"]');
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' '+width);
    }
  }
  await p.goto(base+'calendar.html');
  await p.waitForSelector('.months');
  await p.goto(base+'opportunities.html');
  await p.waitForSelector('#search');
  await click('[data-scope="重点项目"]');
  await p.waitForSelector('#results [data-open="electronics-2027"]');
  assert.ok(!(await p.locator('#results').innerText()).includes('暖归'));
  await click('#results [data-open="electronics-2027"]');
  await p.getByText('参加前先看',{exact:true}).waitFor();
  await go('discover');
  await click('details:has(#source-list) summary');
  assert.equal(await p.locator('#source-list a').count(),20);
  await click('[data-scope="历史"]');
  await p.fill('#search','暖归');
  const results=await p.locator('#results').innerText();
  for(const part of ['同名通知','2026-12-08','2026-12-09','机械学院','计算机学院'])assert.ok(results.includes(part),results);
  assert.deepEqual(errors,[]);
  console.log('新版四页、旧数据、目标状态、可选测验、日程和旧链接验证通过');
}finally{await browser.close()}
