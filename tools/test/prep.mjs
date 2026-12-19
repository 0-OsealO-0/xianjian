import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepare} from '../../大报告/原型/prep-engine.js';
const today='2026-12-31';
const ee={type:'forecast',id:'electronics-2027',date:'2027-03-01',prep:'2027-01-18'};
const board={...ee,id:'embedded-2027'};
function plan(state={},events=[ee],date=today){
  return prepare(events,new Set(events.map(e=>e.follow||e.id)),state,date,{});
}
test('先读通知，等准备日再补课，提前开始可跨年排期',()=>{
  const p=plan();
  assert.equal(p.days[0].tasks.length,1);
  assert.equal(p.routes[0].tasks[1].day,ee.prep);
  assert.equal(plan({prep:{early:{[ee.id]:true}}}).routes[0].tasks[1].day,'2027-01-01');
  assert.equal(prepare([ee],new Set(),{},today,{}).routes.length,0);
});
test('已学跳过，在学和已练只安排练习，未学先读后练',()=>{
  const state={units:{'c-flow':'done','e-law':'doing'}};
  const before=structuredClone(state);
  const keys=plan(state).routes[0].tasks.map(t=>t.key);
  assert.deepEqual(keys.filter(k=>/^(read|try):/.test(k)),['try:e-law','read:s-sample','try:s-sample']);
  assert.deepEqual(state,before);
  assert.ok(!plan({done:['learn:c-flow']}).routes[0].tasks.some(t=>t.key==='read:c-flow'));
});
test('多项目共用知识点，主线预留时间，已用时长会减少当日任务',()=>{
  const state={profile:{hours:'2-3'},hasMain:true,prep:{early:{[ee.id]:true,[board.id]:true}}};
  const p=plan(state,[ee,board]);
  assert.equal(p.days[0].tasks.length,1);
  assert.equal(p.days[0].core,10);
  const shared=p.routes.map(r=>r.tasks.find(t=>t.key==='read:c-flow').day);
  assert.equal(shared[0],shared[1]);
  assert.equal(p.days.flatMap(d=>d.tasks).filter(t=>t.key==='read:c-flow').length,1);
  state.prep.main={[today]:20};
  assert.equal(plan(state).days[0].tasks.length,0);
});
test('推迟和完成不会跳过前置步骤，同一项目每天只安排一步',()=>{
  const key=ee.id+':orient';
  const prep={later:{[key]:'2027-01-01'},early:{[ee.id]:true}};
  assert.equal(plan({prep}).days[0].tasks.length,0);
  assert.equal(plan({prep}).days[1].tasks[0].key,key);
  prep.done={[key]:{day:today}};
  assert.equal(plan({prep}).days[0].tasks.length,0);
  assert.equal(plan({prep},[ee],'2027-01-01').days[0].tasks[0].key,'read:c-flow');
});
test('当期通知优先核实，保留准备成果，多截止日合并且标记时间不足',()=>{
  const event={type:'deadline',follow:ee.id,date:today};
  const p=plan({prep:{done:{[ee.id+':step:0']:{day:'2026-12-30'}}}},[event,event]);
  assert.equal(p.routes.length,1);
  assert.equal(p.days[0].tasks[0].key,ee.id+':verify');
  assert.ok(p.routes[0].late);
  assert.equal(p.routes[0].tasks.find(t=>t.key.endsWith('step:0')).completed,'2026-12-30');
});
