import {assess} from './priority.js';
import {shift} from './calendar-engine.js';
import {groupNotices} from './sources.js';

const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);

// Track the actual notice and its dates, not its position or a refresh timestamp.
function signature(e,day){
  const until=days(day,e.date);
  const phase=e.type==='deadline'?[0,1,7,30].find(n=>until<=n):
    e.type==='forecast'&&e.prep<=day?'start':null;
  return JSON.stringify([e.id,e.type,e.title,e.published,e.date,e.end,e.prep,e.deadlines,phase]);
}

export function digest(events,state,day){
  const urgent=[],news=[],prep=[];
  const seen=new Set(state.digest?.seen||[]);
  const fresh=shift(day,-6);
  for(const e of events){
    const goal=state.goals?.[e.id];
    if(goal?.stage>=2||e.expired||e.historical||e.published>day)continue;
    const a=assess(e,state,day);
    if(a.warning&&!goal)continue;
    const key=signature(e,day);
    const item={e,key,read:seen.has(key),followed:!!goal,rank:a.rank,
      why:a.warning||[goal?'已关注':'',...a.tags.filter(x=>!['项目实践','有截止参考','多个日期，需核对组别'].includes(x))].filter(Boolean).join(' · ')};
    if(e.type==='forecast'){
      if(e.end<day||e.prep>shift(day,goal?120:90)||(!goal&&!a.key))continue;
      item.left=days(day,e.prep);
      prep.push(item);
    }else if(e.type==='deadline'&&e.date>=day&&e.date<=shift(day,goal?30:7)){
      item.left=days(day,e.date);
      urgent.push(item);
    }else if(e.type!=='deadline'||e.date>=day){
      if(!goal&&!a.key&&a.rank<=0)continue;
      item.recent=e.published>=fresh;
      news.push(item);
    }
  }
  const personal=(a,b)=>Number(b.followed)-Number(a.followed)||b.rank-a.rank;
  urgent.sort((a,b)=>a.left-b.left||personal(a,b));
  news.sort((a,b)=>Number(b.recent)-Number(a.recent)||personal(a,b)||b.e.published.localeCompare(a.e.published));
  prep.sort((a,b)=>Number(b.followed)-Number(a.followed)||Number(b.left<=14)-Number(a.left<=14)||b.rank-a.rank||a.left-b.left);
  // Keep distinct deadlines visible even where colleges use the same title.
  const lookup=new Map(news.map(x=>[x.e,x]));
  const groups=groupNotices(news.map(x=>x.e));
  const picks=groups.slice(0,3).map(group=>({...lookup.get(group[0]),alternatives:group.slice(1)}));
  const upcoming=prep.slice(0,2);
  const entries=[...urgent,...picks,...upcoming];
  return {urgent,news:picks,prep:upcoming,entries,unread:entries.filter(x=>!x.read).length};
}

export function acknowledge(previous,items,day){
  const seen=new Set(previous?.seen||[]);
  for(const {key} of items){seen.delete(key);seen.add(key)}
  return {day,seen:[...seen].slice(-500)};
}
