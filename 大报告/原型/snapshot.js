import {safeURL} from './sources.js';
const dict=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function check(ok){if(!ok)throw Error('档案格式不兼容，未覆盖数据')}
function validate(x,depth=0){
  check(depth<18);
  if(!x||typeof x!=='object')return;
  for(const [k,v] of Object.entries(x)){
    check(!['__proto__','prototype','constructor'].includes(k));
    validate(v,depth+1);
  }
}
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
const strings=a=>Array.isArray(a)&&a.every(x=>typeof x==='string');
export function snapshot(s){
  check(dict(s)&&dict(s.profile)&&dict(s.units)&&dict(s.goals)&&dict(s.prep));
  check(strings(s.done)&&strings(s.unresolved)&&typeof s.keywords==='string');
  const profile=pick(s.profile,['major','grade','hours']);
  check(strings(Object.values(profile))&&(!s.dir||typeof s.dir==='string'));
  const prep=pick(s.prep,['done','later','early','main','tests','labs','work']);
  check(Object.values(prep).every(dict));
  const goals=Object.create(null);
  for(const [id,g] of Object.entries(s.goals)){
    check([0,1,2,3].includes(g.stage)&&g.event?.id===id);
    const e=pick(g.event,['id','type','title','date','end','published','prep','weeks','advice','kind','source','url','expired','historical','deadlines','multiple']);
    check(['published','deadline','forecast'].includes(e.type)&&strings([e.title,e.date,e.kind]));
    check(!e.url||safeURL(e.url));
    check(!e.deadlines||strings(e.deadlines));
    check(Array.isArray(g.event.refs)&&g.event.refs.length>0);
    e.refs=g.event.refs.map(r=>{
      check(safeURL(r.url)&&typeof r.date==='string');
      return pick(r,['url','title','date']);
    });
    goals[id]={stage:g.stage,note:String(g.note||''),event:e};
  }
  const out={profile,dir:s.dir||null,units:s.units,prep,goals,keywords:s.keywords,done:s.done,unresolved:s.unresolved};
  if(s.digest&&strings(s.digest.seen))out.digest={day:s.digest.day,seen:s.digest.seen.slice(-500)};
  validate(out);
  return out;
}
