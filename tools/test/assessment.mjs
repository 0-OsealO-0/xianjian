import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepare} from '../../大报告/原型/prep-engine.js';
import {challenge} from '../../大报告/原型/check-bank.js';
import {simulate,brief} from '../../大报告/原型/design-lab.js';
import {fit,verify,trace} from '../../大报告/原型/practice.js';
test('只用训练行拟合，留出行单独计分，拒绝退化数据',()=>{
  assert.deepEqual(fit('x,y\n1,3\n2,5\n3,7\n4,9\n5,12\n6,11'),[2,1,1.5]);
  assert.deepEqual(fit('1,-1\n2,-3\n3,-5\n4,-7\n5,-9\n6,-11'),[-2,1,0]);
  assert.throws(()=>fit('1,2\n'.repeat(6)));
  assert.throws(()=>fit('1,2\n2,3'));
});
test('消抖仿真覆盖持续按住、短脉冲与释放后再按',()=>{
  const table=['0/0','1/0','0/0','2/1','0/0','2/0'];
  assert.equal(trace(table,'11010111'),'01000010');
  assert.equal(verify(table).failed,0);
  table[5]='2/1';
  assert.equal(verify(table).failed,107);
  assert.equal(verify(table).first.at,8);
  assert.throws(()=>verify(['3/0']));
});
import {rubric,validEvidence,grade,canComplete,record,readiness} from '../../大报告/原型/assessment.js';

const topics=['electronics','embedded','model','structure','pld','physics','srtp','experience','ruihua','english','other'];
test('采集链验收覆盖分压、电流、采样、缓冲边界及变式',()=>{
  const check=v=>simulate(brief(0),v).map(x=>x[0]);
  assert.deepEqual(check([9,3,3200,640]),[true,true,true,true]);
  assert.deepEqual(check([3,1,3200,640]),[true,false,true,true]);
  assert.deepEqual(check([6,6,3199,639]),[false,true,false,false]);
  assert.equal(check([9,3,3201,640])[3],false);
  assert.equal(check([9,3,3200,801])[3],false);
  assert.ok(simulate(brief(1),[12,3,4800,960]).every(x=>x[0]));
  assert.throws(()=>check([0,0,1,2]));
});
const units=['c-flow','e-law','d-gate','d-seq','u-io','w-mech','s-sample','p-expect','py-base','py-numpy'];
function route(topic,units={}){
  const id=topic+'-2027';
  return prepare([{id,title:topic,type:'forecast',date:'2027-05-01',prep:'2027-04-01'}],new Set([id]),{units},'2027-01-01',{}).routes[0];
}
test('各系列的每一步都有验收要求，知识与项目题覆盖多轮参数',()=>{
  for(const t of topics){
    const r=route(t);
    for(const step of r.tasks)assert.ok(rubric(step,r).every(x=>x.length>4));
    assert.notEqual(challenge(t).qs[0].prompt,challenge(t,1,true).qs[0].prompt);
  }
  for(const k of [...units,...topics])for(let i=0;i<34;i++){
    const {qs,example}=challenge(k,i,i>0);
    assert.ok(example&&qs.length===2);
    assert.ok(qs.every(q=>q.why&&q.prompt&&(!q.opts||q.opts.length===3)));
    assert.ok(grade(k,i,qs.map(q=>q.value),i>0).every(r=>r.ok));
    assert.ok(grade(k,i,['','不知道'],i>0).every(r=>!r.ok));
  }
});
test('变式计算、全角数字、二进制前导零',()=>{
  assert.ok(grade('e-law',1,['４','24.0']).every(x=>x.ok));
  assert.ok(grade('electronics',1,['4','7'],true).every(x=>x.ok));
  assert.ok(grade('d-seq',0,['0101','0010']).every(x=>x.ok));
  assert.equal(grade('d-seq',0,['101','10'])[0].ok,false);
  assert.equal(grade('c-flow',0,['2次','15'])[0].ok,false);
});
test('只有满24小时再次通过才算复测，失败后清除达标状态',()=>{
  const first=record(null,true,100);
  assert.equal(record(first,true,86400099).retained,false);
  const kept=record(first,true,86400100);
  assert.equal(kept.retained,true);
  const miss=record(kept,false,86400101);
  assert.equal(miss.retained,false);
  assert.equal(record(miss,true,86400102).retained,false);
});
test('空白、重复和旧版勾选记录不能当作独立作答',()=>{
  const row=route('electronics',{'c-flow':'done','e-law':'done','s-sample':'done'});
  const t=row.tasks[0];
  assert.equal(validEvidence(['相同内容没有依据','相同内容没有依据']),false);
  assert.equal(canComplete(t,{done:{[t.key]:{day:'2026-01-01'}}}),false);
  assert.equal(canComplete({key:'try:e-law'},{work:{}}),false);
  const a=readiness(row,{},100);
  assert.equal(a.checks.length,4);
  assert.equal(a.tested,0);
  assert.equal(a.missing.length,4);
});
test('只有题测、复测和实践记录齐备才建议实作复核',()=>{
  const r=route('embedded'),prep={work:{},tests:{}};
  for(const t of r.tasks)prep.work[t.key]=['对照状态转移表记录','按键抖动造成误触发'];
  for(const k of readiness(r,prep,0).checks)prep.tests[k]=record(null,true,1);
  assert.ok(readiness(r,prep,86400001).labNeeded);
  prep.labs={[r.id]:{passed:true}};
  const review=readiness(r,prep,86400001);
  assert.equal(review.due.length,4);
  assert.equal(review.status,'待独立复测');
  for(const k of review.due)prep.tests[k]=record(prep.tests[k],true,86400001);
  assert.match(readiness(r,prep,86400002).status,/实作复核/);
  prep.tests['try:c-flow']=record(prep.tests['try:c-flow'],false,86400003);
  assert.match(readiness(r,prep,86400004).status,/巩固/);
});
