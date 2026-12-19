import {prepare} from './prep-engine.js';
import {report,taskButton,openExam,reviewQueue} from './assessment-ui.js';
import {canComplete} from './assessment.js';
import {buildCalendar,shanghaiDay,shift} from './calendar-engine.js';

const watchKey='xianjian.calendar.watch';
const getWatch=()=>{try{return new Set(JSON.parse(localStorage.getItem(watchKey)||'[]'))}catch{return new Set()}};
let records,archive,day='',loading=false,failed=false,preview='';
const button=(act,label)=>'<button class="btn tiny" data-act="'+act+'">'+label+'</button>';
const link='<a href="calendar.html">未来机会日历 ↗</a>';
const when=d=>d===day?'今天':d===shift(day,1)?'明天':d;
const minutes=n=>n+' 分钟';
function lesson(unit){
  if(!unit)return '';
  const l=teachFor(learnTask(unit));
  return '<details><summary>站内讲解 · '+esc(UNITS[unit].course)+'</summary><p>'+esc(l.gist)+'</p><ol>'+
    l.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol></details>';
}
function routeCard(r,i){
  const {event:e,tasks}=r;
  const count=tasks.filter(t=>t.completed).length;
  const time=e.type==='forecast'?'预计 '+e.date.slice(0,7)+' 起发布，非报名期限':e.type==='published'?'报名日期待核实':e.date+' 截止参考'+(e.multiple?' · 多日期待核对':'');
  const skipped=r.skipped.length?'<p>已学，跳过 '+esc(r.skipped.join('、'))+'</p>':'';
  const levels=r.units.map(unit=>'<label>'+esc(UNITS[unit].name)+'<select data-level="'+unit+'">'+
    [['','没学'],['doing','在学'],['done','学过']].map(([v,label])=>'<option value="'+v+'" '+((S.units[unit]||'')===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label>').join('');
  const rows=tasks.map(t=>'<li><span>'+esc(t.completed?'✓ '+t.completed:t.day?when(t.day):'待排')+'</span><div><b>'+esc(t.title)+'</b><p>'+esc(t.action)+'</p>'+taskButton(r,i,t)+'</div></li>').join('');
  return '<section class="route"><small>'+esc(time)+'</small><h3>'+esc(e.title)+'</h3>'+
    '<progress max="'+tasks.length+'" value="'+count+'"></progress> '+count+' / '+tasks.length+skipped+
    report(r,i)+(levels?'<div class="prep-levels"><small>修改会同步到当前存档的知识进度</small>'+levels+'</div>':'')+
    (r.late?'<p class="warn">按当前节奏，部分练习晚于参考日期。请先确认报名，再调整准备时间。</p>':'')+
    '<details '+(i===0?'open':'')+'><summary>准备路线 · 每步约 10 分钟</summary><ol>'+rows+'</ol></details>'+
    (e.prep>day&&count<tasks.length?'<button class="btn tiny" data-early="'+i+'">'+(S.prep?.early?.[r.id]?'恢复日历安排':'提前安排后续练习')+'</button>':'')+'</section>';
}
function taskCard(t,i,routes){
  const ref=t.route.event.refs[0];
  const ready=canComplete(t,S.prep||{});
  return '<section class="prep-item"><small>'+esc(t.route.event.title)+'　·　10 分钟</small><h3>'+esc(t.title)+'</h3><p>'+esc(t.action)+'</p>'+
    (t.unit?lesson(t.unit):'')+
    '<a target="_blank" rel="noopener noreferrer" href="'+esc(ref.url)+'">'+(t.route.event.type==='forecast'?'查看往届通知':'查看当期通知')+' ↗</a>'+
    '<div class="prep-buttons">'+taskButton(t.route,routes.indexOf(t.route),t)+
    (ready?'<button class="btn primary" data-finish="'+i+'">完成练习</button>':'')+
    '<button class="btn" data-later="'+i+'">明天再做</button></div>'+
    (ready?'':'<p class="prep-note">'+(t.key.startsWith('try:')?'两题都答对后可登记完成。':'保存两条实践记录后可登记完成。')+'</p>')+'</section>';
}
function dashboard(root,p,core,watch){
  const now=p.days[0];
  const history=Object.entries(S.prep?.done||{}).filter(([,v])=>v.day===day);
  const delayed=Object.entries(S.prep?.later||{}).filter(([,v])=>v>day);
  const tasks=now.tasks.map((t,i)=>taskCard(t,i,p.routes)).join('');
  const main=core?'<section class="prep-item core"><small>专业主线　·　'+(now.core?'今天建议投入 '+minutes(Math.min(core.min||45,now.core)):'今天的建议时长已用完')+'</small><h3>'+esc(core.t)+'</h3><p>整项约 '+minutes(core.min)+'，可分天完成，沿用原练习的勾选记录。</p>'+button('toTask','继续主线 →')+'</section>':'';
  const upcoming=p.days.slice(1).filter(d=>d.tasks.length).map(d=>'<li><span>'+when(d.day)+'</span><div>'+d.tasks.map(t=>esc(t.route.event.title)+' · '+esc(t.title)).join('<br>')+'</div></li>').join('');
  root.innerHTML='<p class="kicker">'+day+'　/　'+esc(activeSave().name)+'</p><h1>今日学习</h1>'+
    '<p>每周 '+esc(S.profile.hours)+(S.profile.hours==='说不准'?'':' 小时')+' · 每天约 '+minutes(p.budget)+'。今天已完成约 '+minutes(p.used+p.main)+'。</p>'+
    '<div class="prep-buttons">'+link+button('toKnow','改知识进度')+button('toHello','改每周时长')+'</div>'+
    (preview?'<p role="status">'+preview+'</p>':'')+
    (tasks||!p.routes.length?'':'<p class="prep-note">今天没有待做的项目练习。下一步日期见准备路线。</p>')+
    reviewQueue(p.routes)+tasks+main+
    (!p.routes.length?'<p class="prep-note">'+(watch.size?'已关注项目暂无有效日程，请到日历查看。':'在日历中关注项目，这里会按你学过的内容安排准备任务。')+'</p>':'')+
    history.map(([k,v],i)=>'<p class="prep-log">✓ '+esc(v.title)+' <button class="btn tiny" data-undo="'+i+'">撤销完成</button></p>').join('')+
    (delayed.length?'<button class="btn tiny" id="restore-delay">恢复今天推迟的任务（'+delayed.length+'）</button>':'')+
    (upcoming?'<h2>接下来一周</h2><ol>'+upcoming+'</ol>':'')+
    (p.routes.length?'<h2>关注项目 · '+p.routes.length+'</h2><p>先读通知，再按建议日期开始。已学内容跳过，在学内容直接练习。相同知识点只排一次。完成练习不会自动标为学过。</p>':'')+
    p.routes.map(routeCard).join('')+
    '<p class="prep-note">主线完成后按整项预计时长计入当天，安排会随进度重排。项目练习仅保存在当前浏览器的学习存档中。</p>';
  root.onchange=ev=>{
    const unit=ev.target.dataset.level;
    if(!unit||!UNITS[unit])return;
    if(ev.target.value)S.units[unit]=ev.target.value;else delete S.units[unit];
    save();refresh();
  };
  root.onclick=ev=>{
    const b=ev.target.closest('button');
    if(!b||b.dataset.act)return;
    const data=S.prep??={};
    data.done??={};data.later??={};data.early??={};
    const d=b.dataset;
    if(d.exam!==undefined)return openExam(p.routes[d.exam],d.item,refresh);
    if(d.finish!==undefined){
      const t=now.tasks[d.finish];
      if(!canComplete(t,data))return;
      data.done[t.key]={day,title:t.route.event.title+' · '+t.title};
      delete data.later[t.key];
    }else if(d.later!==undefined)data.later[now.tasks[d.later].key]=shift(day,1);
    else if(d.undo!==undefined)delete data.done[history[d.undo][0]];
    else if(d.early!==undefined){
      const id=p.routes[d.early].id;
      data.early[id]=!data.early[id];
    }else if(b.id==='restore-delay')delayed.forEach(([k])=>delete data.later[k]);
    else return;
    save();refresh();
  };
}
function refresh(){
  day=shanghaiDay();
  const root=document.querySelector('#daily-plan');
  const watch=getWatch();
  const holder=document.querySelector('.intro-copy,.workbook')||
    (['progress','finished','know'].includes(S.screen)?view.querySelector('.wrap'):null);
  const old=view.querySelector('.prep-next');
  if(!watch.size&&!root){old?.remove();return}
  if(!records&&watch.size){
    if(root)root.innerHTML=failed?'无法读取日历，请刷新重试。':'正在读取准备路线…';
    if(!loading&&!failed)loadData();
    return;
  }
  if(!holder&&!root)return;
  const safe=r=>/^https:\/\/(jwc|cse|eae|electronic|radio|oic)\.seu\.edu\.cn\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/.test(r.url);
  const events=buildCalendar((records||[]).filter(safe),(archive||[]).filter(safe),day);
  const core=S.dir?currentTask():null;
  const p=prepare(events,watch,{...S,hasMain:!!core},day,UNITS);
  if(root){dashboard(root,p,core,watch);return}
  if(!p.routes.length){old?.remove();return}
  const t=p.days[0].tasks[0];
  const note=t?t.title+' · 10 分钟':'查看 '+p.routes.length+' 个项目的准备进度';
  const next=old||document.createElement('button');
  next.className='prep-next';next.dataset.act='today';
  next.innerHTML='<b>今日学习 →</b><span>'+esc(note)+'</span>';
  if(!old){
    if(holder.matches('.intro-copy'))holder.append(next);
    else holder.querySelector('h1')?.after(next);
  }
}
async function json(path){
  const r=await fetch(path,{cache:'no-store'});
  if(!r.ok)throw Error();
  return r.json();
}
async function loadData(){
  loading=true;
  try{
    archive=await json('calendar-history.json');
    try{records=(await json('opportunities.json')).items;preview='使用本地日历快照';refresh()}catch{}
    const live=await json('/api/opportunities');
    records=live.items;
    preview=live.failed.length?'部分栏目未更新，请核对原文。':'';
  }catch{failed=!records;preview='使用本地快照，实时更新失败。'}
  finally{loading=false;refresh()}
}
window.dailyPrep={refresh};
window.addEventListener('storage',e=>{if(e.key===watchKey)refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
setInterval(()=>{if(shanghaiDay()!==day){failed=false;refresh();if(getWatch().size&&!loading)loadData()}},60000);
refresh();
