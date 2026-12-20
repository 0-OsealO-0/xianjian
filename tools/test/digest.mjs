import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest,acknowledge} from '../../大报告/原型/digest.js';
import {shanghaiDay} from '../../大报告/原型/calendar-engine.js';

const day='2026-12-20';
const event=(id,data={})=>({id,url:'https://jwc.seu.edu.cn/'+id,title:id,kind:'竞赛',type:'published',date:day,published:day,...data});
const due=(id,date)=>event(id,{date,type:'deadline',deadlines:[date]});
const forecast=(id,prep)=>event(id,{type:'forecast',prep,date:'2027-04-01',end:'2027-04-30',published:undefined});
const ids=items=>items.map(x=>x.e.id);
test('首次使用区分当日、近七日和仍有效的旧通知，排除未来、归档与过期项',()=>{
  const a=digest([event('新'),event('一周前',{published:'2026-12-13'}),event('明天',{published:'2026-12-21'}),
    event('过期',{expired:true}),event('已参与'),event('归档'),event('历史',{historical:true})],
    {goals:{已参与:{stage:2},归档:{stage:3}}},day);
  assert.deepEqual(ids(a.news),['新','一周前']);
  assert.deepEqual(a.news.map(x=>x.recent),[true,false]);
  assert.equal(a.unread,2);
  assert.equal(digest([],{},day).entries.length,0);
});
test('关注项目提前三十天提醒，普通项目提前七天，按日期排序且不重复',()=>{
  const a=digest([due('已关注','2027-01-19'),due('普通','2026-12-28'),due('本周','2026-12-27'),due('今天',day)],
    {goals:{已关注:{stage:0}}},day);
  assert.deepEqual(ids(a.urgent),['今天','本周','已关注']);
  assert.deepEqual(ids(a.news),['普通']);
  assert.deepEqual(a.urgent.map(x=>x.left),[0,7,30]);
});
test('个性化排序、年级提示、同名多院保留来源',()=>{
  const title='关于举办大学生电子设计竞赛的通知';
  const a=digest([event('摄影'),event('甲',{title}),event('乙',{title}),event('【研究生】电子设计竞赛')],
    {profile:{grade:'大一',major:'ee'},keywords:'电子设计'},day);
  assert.deepEqual(ids(a.news),['甲','摄影']);
  assert.equal(a.news[0].alternatives[0].id,'乙');
  assert.match(a.news[0].why,/电子设计/);
});
test('预测按建议准备日进入日报，已关注项目提前展示',()=>{
  const a=digest([forecast('关注','2027-04-10'),forecast('普通','2027-04-10'),forecast('本周','2026-12-23')],
    {goals:{关注:{stage:0}}},day);
  assert.deepEqual(ids(a.prep),['关注','本周']);
  assert.equal(a.prep[1].left,3);
  assert.equal(a.news.length,0);
});
test('已读记录不随排序、重新采集重置；新增通知与改期可见',()=>{
  const rows=[due('报名','2026-12-26'),event('竞赛')];
  const a=digest(rows,{},day);
  const state={digest:acknowledge(null,a.entries,day)};
  assert.equal(digest([...rows].reverse(),state,day).unread,0);
  assert.equal(digest([due('报名','2026-12-27'),event('竞赛'),event('新增')],state,day).unread,2);
  assert.equal(digest(rows,{digest:acknowledge(null,a.urgent,day)},day).unread,1);
});
test('北京时间跨天进入截止前一天和建议准备日时再次提示',()=>{
  const rows=[due('项目','2026-12-22'),forecast('备赛','2026-12-21')];
  const before=shanghaiDay(Date.parse('2026-12-20T15:59:59Z'));
  const after=shanghaiDay(Date.parse('2026-12-20T16:00:00Z'));
  const state={digest:acknowledge(null,digest(rows,{},before).entries,before)};
  assert.equal(digest(rows,state,before).unread,0);
  assert.equal(digest(rows,state,after).unread,2);
});
