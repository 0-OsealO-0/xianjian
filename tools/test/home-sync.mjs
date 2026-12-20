import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base=process.env.XJ_PREVIEW||'http://127.0.0.1:18791/';
assert.equal(new URL(base).hostname,'127.0.0.1');
assert.equal((await (await fetch(base+'api/health')).json()).db,'sqlite');
assert.equal((await (await fetch(base+'api/opportunities')).json()).localPreview,true);
const browser=await chromium.launch({channel:'chrome'});
const email=randomUUID()+'@example.invalid',password=randomUUID();
const errors=[];
const cmd=(p,id)=>p.locator('[data-account="'+id+'"]').click();
async function device(width){
  const p=await browser.newPage({viewport:{width,height:820}});
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',dialog=>dialog.accept());
  await p.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
  await p.goto(base+'#me');
  await p.waitForSelector('#account-form');
  return p;
}
async function auth(p,action){
  await p.fill('[name=email]',email);
  await p.fill('[name=password]',password);
  await p.click('#account-form [value='+action+']');
  await p.waitForSelector('#approve-sync');
}
async function change(p,value){
  await p.fill('[name=keywords]',value);
  await p.click('#prefs button');
  await p.waitForSelector('#home-account');
}
async function reloadAfter(p,id){
  try{await Promise.all([p.waitForEvent('load'),cmd(p,id)])}
  catch(e){console.log(id,await p.locator('.sync-status').textContent(),errors);throw e}
  await p.waitForSelector('#home-account');
}
async function upload(p){
  await p.check('#approve-sync');
  await reloadAfter(p,'sync');
}
let a,b;
try{
  a=await device(375);
  b=await device(1150);
  await change(a,'信号处理');
  await a.click('nav a[href="#today"]');
  await a.click('[data-like]');
  await a.click('[data-readall]');
  await a.click('nav a[href="#me"]');
  await auth(a,'register');
  assert.equal(await a.inputValue('[name=keywords]'),'');
  await a.click('#home-account summary');
  await reloadAfter(a,'import');
  assert.equal(await a.inputValue('[name=keywords]'),'信号处理');
  await cmd(a,'sync');
  await a.getByText('上传前请勾选同意。也可以只查看服务端。').waitFor();
  await upload(a);
  await a.getByText(/版本 1/).waitFor();
  await auth(b,'login');
  await reloadAfter(b,'sync');
  assert.equal(await b.inputValue('[name=keywords]'),'信号处理');
  assert.ok(await b.evaluate(()=>Object.keys(S.goals).length===1&&S.digest.seen.length>0));
  assert.ok(!(await b.locator('#home-account').innerText()).includes('本机有改动'),'拉取后不应误报本机有改动');
  const revisions=()=>b.evaluate(async()=>{
    const r=await fetch('/api/home-progress',{headers:{'X-Home-Owner':localStorage.getItem('xianjian.home.v1.active')}});
    return (await r.json()).revision;
  });
  const pulledRevision=await revisions();
  await cmd(b,'sync');
  await b.getByText('两端已一致').waitFor();
  assert.equal(await revisions(),pulledRevision,'两端一致时不应重复上传');
  await change(a,'通信');
  await upload(a);
  await Promise.all([b.waitForEvent('load'),cmd(b,'sync')]);
  await b.waitForSelector('#home-account');
  assert.equal(await b.inputValue('[name=keywords]'),'通信','本机未改动时应自动拉取服务端新版本');
  assert.ok(!(await b.locator('#home-account').innerText()).includes('本机有改动'));
  await change(a,'建模');
  await change(b,'嵌入式');
  await upload(a);
  await cmd(b,'sync');
  await b.getByText(/两端均有改动/).waitFor();
  assert.equal(await b.inputValue('[name=keywords]'),'嵌入式');
  await reloadAfter(b,'download');
  assert.equal(await b.inputValue('[name=keywords]'),'建模');
  await b.click('#home-account summary');
  await reloadAfter(b,'restore');
  assert.equal(await b.inputValue('[name=keywords]'),'嵌入式');
  await change(a,'电子设计');
  await upload(a);
  await b.check('#approve-sync');
  await cmd(b,'sync');
  await b.getByText(/两端均有改动/).waitFor();
  await reloadAfter(b,'replace');
  await reloadAfter(a,'sync');
  assert.equal(await a.inputValue('[name=keywords]'),'嵌入式');
  for(const p of [a,b])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await reloadAfter(a,'logout');
  assert.equal(await a.inputValue('[name=keywords]'),'信号处理');
  assert.deepEqual(errors,[]);
  console.log('双设备通过：访客导入、授权、目标与日报、双向同步、冲突、备份恢复、退出、布局');
}finally{
  for(const p of [b,a]){
    if(!p)continue;
    const api=p.context().request;
    if((await (await api.get(base+'api/me')).json()).user?.email===email){
      await api.delete(base+'api/me');break;
    }
  }
  await browser.close();
}
