import {buildCalendar,shift} from './calendar-engine.js';
export const storageKey='xianjian.home.v1';
export const stages=['感兴趣','准备中','已参与','已归档'];
export const safeURL=url=>/^https:\/\/(jwc|cse|eae|electronic|radio|oic)\.seu\.edu\.cn\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/.test(url);
export function catalog(items,archive,day){
  const rows=items.filter(x=>safeURL(x.url));
  const history=archive.filter(x=>safeURL(x.url));
  const dates=buildCalendar(rows,history,day);
  const byURL=new Map();
  for(const event of dates){
    if(event.type!=='forecast'&&!byURL.has(event.url))byURL.set(event.url,event);
  }
  const all=rows.map(row=>{
    const e=byURL.get(row.url);
    const series=e?.follow||(!e&&row.deadlines?.length?buildCalendar([row],history,row.date).find(x=>x.url===row.url)?.follow:null);
    const last=row.deadlines?.slice().sort().at(-1);
    return {...row,type:'published',refs:[row],end:last||day,...e,
      id:series||row.url,published:row.date,expired:!!last&&last<day,
      historical:row.date<shift(day,-29)&&!e};
  });
  return [...all,...dates.filter(x=>x.type==='forecast')];
}
export function migrate(store,all){
  const read=(k,d)=>{try{return JSON.parse(store.getItem(k))??d}catch{return d}};
  const existing=JSON.parse(store.getItem(storageKey)||'null');
  if(existing)return existing;
  const old=read('xianjian.v3.state',null)||read('xianjian.v2.state',{});
  const profile={...old.profile};
  const next={profile,dir:old.dir||null,units:{},prep:{},goals:{},done:[],keywords:store.getItem('xianjian.opportunities.keywords')??profile.interest??'',unresolved:[]};
  for(const snap of [...(old.saves||[]).map(s=>s.snap||{}),old]){
    for(const [k,v] of Object.entries(snap.units||{})){
      if(v==='done'||v==='doing'&&!next.units[k])next.units[k]=v;
    }
    next.done.push(...(snap.done||[]).filter(k=>k.startsWith('learn:')));
    for(const section of ['done','tests','work','drafts','early','later','labs']){
      next.prep[section]={...next.prep[section],...snap.prep?.[section]};
    }
  }
  next.done=[...new Set(next.done)];
  for(const row of read('xianjian.opportunities.saved',[])){
    if(!safeURL(row.url))continue;
    const e=all.find(x=>x.url===row.url)||{...row,id:row.url,type:'published',published:row.date,end:row.deadlines?.slice().sort().at(-1),historical:true,refs:[row]};
    next.goals[e.id]={stage:0,event:e};
  }
  for(const k of read('xianjian.calendar.watch',[])){
    const url=k.split('#')[0];
    const e=all.find(x=>x.id===k||x.url===url)||next.goals[url]?.event;
    if(!e){next.unresolved.push(k);continue}
    next.goals[e.id]={stage:1,event:e};
    if(k!==e.id)moveKeys(next.prep,k,e.id);
  }
  return next;
}
function moveKeys(prep,from,to){
  for(const map of Object.values(prep)){
    for(const [key,value] of Object.entries(map)){
      if(key!==from&&!key.startsWith(from+':'))continue;
      map[to+key.slice(from.length)]??=value;
      delete map[key];
    }
  }
}
export function reconcile(state,all,day){
  state.unresolved=state.unresolved.filter(k=>{
    const current=all.find(e=>e.id===k||e.url===k.split('#')[0]);
    if(!current)return true;
    state.goals[current.id]??={stage:1,event:current};
    if(k!==current.id)moveKeys(state.prep,k,current.id);
    return false;
  });
  for(const [id,g] of Object.entries(state.goals)){
    const current=all.find(e=>e.id===id||(e.url&&e.url===g.event.url));
    if(!current){
      if(g.event.end<day&&(g.event.type==='forecast'||g.event.deadlines?.length))g.event.expired=true;
      continue;
    }
    if(current.id!==id){
      const other=state.goals[current.id];
      moveKeys(state.prep,id,current.id);
      state.goals[current.id]=other&&other.stage>g.stage?other:g;
      delete state.goals[id];
    }
    state.goals[current.id].event=current;
  }
}
export function activeGoals(state){
  return Object.values(state.goals).filter(g=>g.stage===1&&!g.event.expired).map(g=>g.event)
    .sort((a,b)=>a.date.localeCompare(b.date));
}
