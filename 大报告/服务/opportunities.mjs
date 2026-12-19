import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const snapshot = new URL('../原型/opportunities.json',import.meta.url);
import {load} from 'cheerio';
import {download,detail,deadlines} from './notice.mjs';
export const sources = [
  ['电子学院 · 本科培养','https://electronic.seu.edu.cn/11470/list.htm'],
  ['电子学院 · 资助','https://electronic.seu.edu.cn/11522/list.htm'],
  ['信息学院 · 资助','https://radio.seu.edu.cn/20241/list.htm'],
  ['信息学院 · 出国交流','https://radio.seu.edu.cn/cgjl/list.htm'],
  ['计算机学院 · 学工','https://cse.seu.edu.cn/49447/list.htm'],
  ['国际合作处 · 出国项目','https://oic.seu.edu.cn/cgxmjs/list.htm'],
  ['教务处','https://jwc.seu.edu.cn/jsgl2/list.htm'],
  ['电子设计竞赛','https://eae.seu.edu.cn/47998/list.htm','竞赛'],
  ['计算机学院','https://cse.seu.edu.cn/xshd_53564/list.htm','学术活动']
];
function clean(s){
  return s.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&')
    .replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
}
export function identity(url){
  const u=new URL(url);
  return u.hostname+':'+u.pathname.match(/a(\d+)\/page\.htm$/)?.[1];
}
function classify(t){
  if(/科研实习|实验室.{0,8}招/.test(t))return '科研招募';
  if(/奖学金|奖助|助学金|路费|资助|补助|补贴/.test(t))return '奖助学金';
  if(/出国|境外|公派|海外|访问生|交换生|国际交流|交流项目|联合培养|访学|寒假项目|暑期项目|CSC|学期项目/.test(t))return '国际交流';
  if(/SRTP|科研实习|科研训练|科研项目|实验室.{0,8}招|创新训练|大创/i.test(t))return '科研招募';
  if(/竞赛|大赛|挑战杯|比赛/.test(t))return '竞赛';
  if(/讲座|宣讲|论坛|报告会/.test(t))return '学术活动';
  if(/招募|申报|选拔|报名|夏令营|冬令营/.test(t))return '项目招募';
}
export function parse(html,[source,base,category]){
  const $=load(html),items=new Map();
  let dated=0;
  $('a[href*="page.htm"]').each((_,a)=>{
    const link=$(a),path=link.attr('href');
    if(!/^\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/.test(path))return;
    const container=link.closest('li,tr,.news-list-item');
    const date=(container.length?container.text():link.next().text()).match(/\d{4}-\d{2}-\d{2}/)?.[0];
    if(!date)return;
    dated++;
    const title=clean(link.attr('title')||link.text());
    if(!title||/结果|公示|获奖|名单|报销|任务书|结题|成绩查询|佳绩|颁奖|汇总表|拟推荐|评审委员会|立项答辩|基地申报|答辩安排|中期检查|发放|工作细则|复赛安排/.test(title))return;
    const kind=category||classify(title);
    if(!kind)return;
    const url=new URL(path,base).href;
    items.set(identity(url),{source,title,date,kind,url});
  });
  if(!dated)throw Error('未识别到带日期的通知');
  return [...items.values()];
}
async function get(url){return (await download(url)).toString()}
export async function refresh(previous={items:[],checked:{}}){
  const items = new Map(previous.items.filter(x=>!/立项答辩|基地申报|复赛安排/.test(x.title)).map(x=>[identity(x.url),{...x,kind:classify(x.title)||x.kind}]));
  const checked = {...previous.checked}, failed=[];
  await Promise.all(sources.map(async spec=>{
    const [name,url]=spec;
    try{
      const rows=parse(await get(url),spec);
      if(name==='教务处'){
        for(const page of [2,3,4,5,6]){
          try{rows.push(...parse(await get(url.replace('list.', 'list'+page+'.')),spec))}
          catch{failed.push(name+'第'+page+'页')}
        }
      }
      for(const row of rows){
        items.set(identity(row.url),row);
      }
      checked[name]=new Date().toISOString();
    }catch(e){failed.push(name); console.warn(name,e.message)}
  }));
  const recent=[...items.values()].filter(x=>Date.now()-Date.parse(x.date)<30*86400000)
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12);
  for(let i=0;i<recent.length;i+=2){
    await Promise.all(recent.slice(i,i+2).map(async row=>{
      try{row.deadlines=deadlines((await detail(row)).fields)}
      catch{row.deadlines=[]}
    }));
  }
  return {checked,failed,items:[...items.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,500)};
}
let cache, pending, next=0;
export async function feed(wait=true){
  cache ??= JSON.parse(await readFile(snapshot,'utf8'));
  if(Date.now()>=next){
    pending ??= refresh(cache).then(data=>{
      cache=data;
      next=Date.now()+(data.failed.length?15:360)*60000;
    }).finally(()=>pending=null);
    if(wait)await pending;
  }
  return cache;
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const old=await readFile(snapshot,'utf8').catch(e=>{if(e.code!=='ENOENT') throw e});
  const data=await refresh(old?JSON.parse(old):undefined);
  if(sources.every(([name])=>data.failed.includes(name))) throw Error('所有来源均不可用');
  const tmp=new URL(snapshot.href+'.tmp');
  await writeFile(tmp,JSON.stringify(data,null,2)+'\n');
  await rename(tmp,snapshot);
  console.log(data.checked,data.items.length,data.failed);
}
