import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../../大报告/服务/opportunities.mjs';
const spec=['教务处','https://jwc.seu.edu.cn/jsgl2/list.htm'];
const link=title=>"<a href='/2026/1216/c71422a594590/page.htm' title='"+title+"'>简称</a><span>2026-12-16</span>";
test('提取完整标题、去重并排除结果',()=>{
  const rows=parse(link('竞赛报名').repeat(2)+link('竞赛结果公示'),spec);
  assert.equal(rows.length,1);
  assert.equal(rows[0].title,'竞赛报名');
  assert.equal(rows[0].date,'2026-12-16');
  assert.equal(rows[0].kind,'竞赛');
  assert.equal(parse(link('颁奖典礼')+link('考试通知'),spec).length,0);
});
test('拒绝站外链接和失效栏目',()=>{
  assert.throws(()=>parse(link('竞赛').replace('/2026','https://example.org/2026'),spec));
  assert.throws(()=>parse('提示信息',spec));
});
test('忽略正文中的脚本和样式',()=>{
  const html='<div class="wp_articlecontent"><script>错误日期</script><p>报名时间待定。</p></div>';
  assert.equal(article(html,'https://jwc.seu.edu.cn').body.trim(),'报名时间待定。');
});
import {match} from '../../大报告/原型/opportunity-match.js';
import {inspectNotice,article} from '../../大报告/服务/notice.mjs';
test('跨栏目同一文章只保留一次',()=>{
  const a=link('SRTP申报');
  const rows=parse(a+a.replace('c71422','c68659'),spec);
  assert.equal(rows.length,1);
  assert.equal(rows[0].kind,'科研招募');
});
test('只下载同站上传目录的 PDF，保留页码和不同日期',async()=>{
  const url='https://jwc.seu.edu.cn/2026/1216/c71422a594590/page.htm';
  const html='<div class="wp_articlecontent"><p>参赛对象：在校本科生。</p><a href="https://example.com/_upload/1.pdf"></a><span pdfsrc="/_upload/a.pdf"></span></div>';
  assert.deepEqual(article(html,url).files,['https://jwc.seu.edu.cn/_upload/a.pdf']);
  const d=await inspectNotice(url,u=>Buffer.from(u===url?html:'%PDF-test'),()=>({totalPages:2,text:['报名时间：\n12月9日前。','报名截止12月24日。报名材料为成绩单。']}));
  assert.equal(d.fields.time.length,2);
  assert.match(d.fields.time[0].quote,/12月9日/);
  assert.match(d.fields.time[1].label,/第 2 页/);
  assert.match(d.fields.prepare[0].quote,/成绩单/);
  assert.equal(d.fields.eligible[0].label,'正文');
  const failed=await inspectNotice(url,u=>Buffer.from(u===url?html:'bad'));
  assert.equal(failed.warnings.length,1);
  assert.equal(failed.fields.time.length,0);
});
test('推荐考虑方向、知识状态和关注词，不向本科生推荐研究生专属通知',()=>{
  const row={title:'超级计算机竞赛',kind:'竞赛'};
  const state={dir:'sys',profile:{grade:'大一',major:'cs'},units:{'co-cpu':'doing'}};
  const base=match(row,state);
  state.units['co-cpu']='done';
  assert.ok(match(row,state).score>base.score);
  assert.ok(base.score>match(row,{dir:'opto'}).score);
  assert.ok(match(row,{},'竞赛').score>0);
  assert.ok(match({title:'【研究生】竞赛'},state,'竞赛').score<0);
});
import {deadlines} from '../../大报告/服务/notice.mjs';
test('保留多日期，忽略考试日、缺失年份和无效日期',()=>{
  const time=['报名时间： 2026年11月30日-2026年12月10日 初赛时间：2027年4月18日','报名时间：即日起至2026年12月24日。','申请截止：12月25日','报名截止：2026年2月30日'].map(quote=>({quote}));
  assert.deepEqual(deadlines({time}),['2026-12-10','2026-12-24']);
});


import {safeURL,groupNotices,sources} from '../../大报告/原型/sources.js';
test('分栏年月日与嵌套标题，忽略图片及跟踪参数',()=>{
  const url='https://power.seu.edu.cn/2026/1216/c123a456/page.htm';
  const html='<li class="news"><a href="'+url+'"></a><a href="'+url+'?ref=1"><div class="news_meta"><span class="news_year">2026</span><span class="news_day">12.16</span></div><div class="news_title">志愿者招募</div></a></li>';
  const rows=parse(html,sources.find(([n])=>n.includes('能环')));
  assert.deepEqual(rows.map(x=>[x.title,x.date,x.kind,x.url]),[['志愿者招募','2026-12-16','志愿服务',url]]);
  assert.ok(safeURL(url));assert.ok(!safeURL(url.replace('power','other')));
  assert.equal(parse(link('竞赛管理办法')+link('夏令营选拔复试安排'),spec).length,0);
});
test('学生截止日、同年简写与学院审核分开',()=>{
  const time=['学生于2026年12月10日前登录信息服务门户，提交申请；学院于2026年12月13日前完成审核。','申请时间：2026年12月2日-12月8日中午12点前。','报名时间：2026年12月1日-1月2日','学院于2026年12月14日前提交申请'].map(quote=>({quote}));
  assert.deepEqual(deadlines({time}),['2026-12-08','2026-12-10']);
});
test('同名通知分组保留各学院入口，不跨年',()=>{
  const a={title:'【本】关于开展寒假学生路费补助的通知',published:'2026-12-01',url:'a'};
  const b={...a,title:a.title.replace('【本】','【本科生】'),url:'b'};
  const c={...a,published:'2025-12-01',url:'c'};
  assert.deepEqual(groupNotices([a,b,c]),[[a,b],[c]]);
});

import {assess,prioritize} from '../../大报告/原型/priority.js';
test('优先推荐可参与的实践，保留明确关注的资助，排除过期、宣讲及年级冲突',()=>{
  const day='2026-12-20',state={profile:{grade:'大一',major:'ee'}};
  const project={kind:'竞赛',title:'电子设计竞赛',date:day};
  const talk={...project,title:'电子设计竞赛宣讲会'};
  const grant={...project,title:'专项助学金',kind:'奖助学金'};
  const rows=[talk,grant,{...project,expired:true},{...project,historical:true},project,{...project,title:'【研究生】电子设计竞赛'}];
  assert.deepEqual(prioritize(rows,state,day,true),[project]);
  assert.equal(prioritize(rows,state,day)[0],project);
  assert.equal(prioritize(rows,{...state,keywords:'助学金'},day)[0],grant);
  assert.ok(assess({...project,conditions:[{quote:'仅限大三学生申请'}]},state,day).warning);
  assert.equal(assess({...project,conditions:[{quote:'以大三学生为主，欢迎其他年级'}]},state,day).warning,'');
});
test('海外科研实习按原文提醒年级与材料，区分当地时间',()=>{
  const row={kind:'科研招募',title:'科研实习',conditions:[{quote:'面向2024级（五年制2023级）在籍在校本科生，需英文简历和推荐信'}]};
  const result=assess(row,{profile:{grade:'大一'}},'2026-12-20');
  assert.match(result.warning,/2024级/);
  assert.ok(result.gates.includes('推荐信'));
  assert.equal(assess(row,{profile:{grade:'大三'}},'2026-12-20').warning,'');
  assert.deepEqual(deadlines({time:[{quote:'当地时间2026年12月14日前登录大学网上报名系统，完成网上申请。'}]}),['2026-12-14']);
});
