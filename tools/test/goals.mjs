import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeGoals,catalog,migrate,reconcile,storageKey} from '../../大报告/原型/goals.js';

const today='2026-12-20';
const row={title:'英语竞赛',date:'2026-12-16',deadlines:['2027-03-15'],url:'https://jwc.seu.edu.cn/2026/1216/c71422a594590/page.htm'};
const all=catalog([row],[],today);
function store(o){return {getItem:k=>JSON.stringify(o[k])??null}}
test('合并存档时保留更高的知识状态，不覆盖旧笔记，不导入模型密钥',()=>{
  const old={profile:{major:'ee'},units:{a:'doing'},model:{key:'secret'},saves:[{snap:{units:{a:'done',b:'doing'},mine:['私人日记']}}]};
  const data={'xianjian.v3.state':old},before=JSON.stringify(data);
  const state=migrate(store(data),all);
  assert.deepEqual(state.units,{a:'done',b:'doing'});
  assert.doesNotMatch(JSON.stringify(state),/secret|私人日记/);
  assert.equal(JSON.stringify(data),before);
});
test('旧收藏和日历关注合并为单个准备目标，包含旧进度。再次打开不复活已归档项目',()=>{
  const k=row.url+'#2027-03-15';
  const data={'xianjian.v3.state':{prep:{done:{[k+':verify']:{day:today}}}},'xianjian.opportunities.saved':[row],'xianjian.calendar.watch':[k]};
  const state=migrate(store(data),all);
  assert.equal(activeGoals(state).length,1);
  assert.equal(state.prep.done[row.url+':verify'].day,today);
  assert.equal(Object.keys(state.prep.done).length,1);
  state.goals[row.url].stage=3;
  assert.equal(activeGoals(migrate(store({...data,[storageKey]:state}),all)).length,0);
});
test('未匹配的旧关注保留并在数据恢复后关联，过期目标停止排期',()=>{
  const state=migrate(store({'xianjian.calendar.watch':[row.url+'#2027-03-15']}),[]);
  assert.equal(state.unresolved.length,1);
  reconcile(state,all,today);
  assert.equal(activeGoals(state).length,1);
  reconcile(state,catalog([row],[],'2027-03-16'),'2027-03-16');
  assert.equal(activeGoals(state).length,0);
});
test('正式通知替换预测后保留目标状态和结果',()=>{
  const id='electronics-2027';
  const state={goals:{[id]:{stage:1,event:{id,type:'forecast'},note:'找队友'}},unresolved:[],prep:{}};
  reconcile(state,[{id,type:'deadline',url:row.url}],today);
  assert.equal(state.goals[id].note,'找队友');
  assert.equal(activeGoals(state)[0].type,'deadline');
});
test('仅感兴趣与已参与均不排课；非法链接不导入',()=>{
  assert.equal(catalog([{...row,url:'javascript:void(0)'}],[],today).length,0);
  const state=migrate(store({'xianjian.opportunities.saved':[row]}),all);
  assert.equal(activeGoals(state).length,0);
  state.goals[row.url].stage=2;
  assert.equal(activeGoals(state).length,0);
});
