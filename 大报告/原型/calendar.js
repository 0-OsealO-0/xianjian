import {buildCalendar,covers,monthsFrom,shanghaiDay,shift,makeICS} from './calendar-engine.js';
import {match} from './opportunity-match.js';

const $=s=>document.querySelector(s);
const today=shanghaiDay(),months=monthsFrom(today);
const tabs=[...document.querySelectorAll('nav button')];
const key='xianjian.calendar.watch';
let state={},keywords='',watch=new Set(),events=[],scope=0,selected='';
try{
  state=JSON.parse(localStorage.getItem('xianjian.v3.state')||localStorage.getItem('xianjian.v2.state')||'{}')||{};
  keywords=localStorage.getItem('xianjian.opportunities.keywords')??state.profile?.interest??'';
  watch=new Set(JSON.parse(localStorage.getItem(key)||'[]'));
}catch{}
const monthName=m=>m.slice(0,4)+' 年 '+Number(m.slice(5,7))+' 月';
$('#range').textContent=monthName(months[0])+'　—　'+monthName(months.at(-1));
function drawMonths(list){
  const box=$('#months');
  box.replaceChildren();
  for(const m of months){
    const group=list.filter(e=>covers(e,m));
    const n=group.length,dead=group.filter(e=>e.type!=='forecast').length;
    const button=document.createElement('button');
    button.textContent=Number(m.slice(5))+' 月';
    button.setAttribute('aria-label',monthName(m)+'，正式通知 '+dead+' 条，预测 '+(n-dead)+' 项');
    button.setAttribute('aria-pressed',m===selected);
    button.disabled=!n;
    const count=document.createElement('b'),bar=document.createElement('i');
    count.textContent=n||'–';
    if(n)bar.style.background='linear-gradient(to right,var(--green) '+dead/n*100+'%,var(--accent) '+dead/n*100+'%)';
    button.append(count,bar);
    button.onclick=()=>{selected=selected===m?'':m;render()};
    box.append(button);
  }
}
function card(e){
  const node=$('template').content.cloneNode(true);
  const el=s=>node.querySelector(s);
  const forecast=e.type==='forecast',published=e.type==='published';
  const follow=e.follow||e.id;
  const start=Number(e.date.slice(5,7)),end=Number(e.end.slice(5,7));
  el('article').className=e.type;
  el('strong').textContent=forecast?'预计发布':published?'正式通知已发布':e.multiple?'多日期待核对':'报名截止参考';
  el('time').textContent=forecast?e.date.slice(0,4)+' 年 '+start+(start===end?'':'–'+end)+' 月':e.date;
  el('small').textContent=e.kind+'　/　'+(forecast?e.refs.length+' 年记录':e.source)+(e.score>0?'　·　与你相关':'');
  el('h2').textContent=e.title;
  const actionDay=forecast?e.prep:shift(e.date,-7);
  const day=actionDay<today?today:actionDay;
  el('.plan').textContent=published?'以上为发布日期':forecast?(e.prep<=today?'现在可以开始准备':'建议 '+e.prep+' 开始准备')+
    (end-start>=2?' · 历年月份波动较大':''):
    (e.multiple?'通知含多个时间，请先核对适用环节':'距提取日期 '+Math.round((Date.parse(e.date)-Date.parse(today))/86400000)+' 天');
  el('.advice').textContent=e.advice;
  el('summary').textContent=forecast?'查看历年通知与发布日期':'查看当期通知';
  for(const ref of e.refs){
    const a=document.createElement('a');
    a.href=ref.url;a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=ref.date+'　'+ref.title+' ↗';
    el('details div').append(a);
  }
  const btn=el('.watch');
  const plan=document.createElement('a');
  plan.href='index.html#today';
  plan.textContent='查看准备路线 →';
  plan.style.color='var(--accent)';
  el('.actions').append(plan);
  function label(){
    plan.hidden=!watch.has(follow);
    btn.textContent=watch.has(follow)?'★ 已关注':'☆ 关注';
    btn.setAttribute('aria-pressed',watch.has(follow));
  }
  label();
  btn.onclick=()=>{
    if(watch.has(follow))watch.delete(follow);else watch.add(follow);
    try{localStorage.setItem(key,JSON.stringify([...watch]))}catch{$('#status').textContent='无法保存关注，仅本页有效。'}
    if(scope===3||e.follow)render();else label();
  };
  el('.export').textContent='导出 '+day.slice(5)+' '+(forecast?'准备':'核对')+'日程 ↓';
  el('.export').onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([makeICS(e,day)],{type:'text/calendar;charset=utf-8'}));
    link.download='先见-'+day+'.ics';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  return node;
}
function render(){
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',scope===i));
  const list=events.filter(e=>[true,(e.prep||shift(e.date,-7))<=today,e.score>0,watch.has(e.follow||e.id)][scope]);
  drawMonths(list);
  const visible=list.filter(e=>!selected||covers(e,selected));
  $('#count').textContent=(selected?monthName(selected):'未来 12 个月')+'　·　'+visible.length+' 条';
  $('#rows').replaceChildren(...visible.map(card));
  if(!visible.length){
    const p=document.createElement('p');
    p.textContent=['暂未收录对应通知。','暂时没有到准备时间的项目。','暂无匹配。可在校园机会页添加「电子设计」「建模」等关注词。','点击项目下方的「关注」，在这里查看。'][scope];
    $('#rows').append(p);
  }
}
tabs.forEach((b,i)=>b.onclick=()=>{scope=i;selected='';render()});
$('#reset').onclick=()=>{scope=0;selected='';render()};
async function json(path){
  const r=await fetch(path,{cache:'no-store'});
  if(!r.ok)throw Error();
  return r.json();
}
function show(feed,archive,live){
  const valid=row=>/^https:\/\/(jwc|cse|eae|radio|electronic|oic)\.seu\.edu\.cn\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/.test(row.url);
  const next=buildCalendar(feed.items.filter(valid),archive.filter(valid),today);
  const stamp=Object.values(feed.checked).sort().at(-1);
  $('#status').textContent=(live?'最近采集':'本地快照')+' '+new Date(stamp).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+
    (feed.failed.length?' · 部分栏目未更新':'')+'　·　关注保存在本机。';
  if(!events.length||JSON.stringify(next)!==JSON.stringify(events.map(({score,...e})=>e))){
    events=next.map(e=>({...e,score:match(e,state,keywords).score}));
    render();
  }
}
try{
  const archive=await json('calendar-history.json');
  try{show(await json('opportunities.json'),archive,false)}catch{}
  try{show(await json('/api/opportunities'),archive,true)}
  catch{if(!events.length)throw Error();$('#status').textContent+=' 实时更新失败。'}
}catch{$('#count').textContent='日历加载失败，请刷新重试。'}
