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

