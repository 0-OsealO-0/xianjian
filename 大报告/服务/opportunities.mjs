import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const snapshot = new URL('../原型/opportunities.json',import.meta.url);
import {load} from 'cheerio';
import {download,detail,deadlines} from './notice.mjs';
import {sources} from '../原型/sources.js';
export {sources};
function clean(s){
  return s.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&')
    .replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
}
export function identity(url){
  const u=new URL(url);
  return u.hostname+':'+u.pathname.match(/a(\d+)\/page\.htm$/)?.[1];
}
const excluded=/管理办法|认定名录|复试安排|成功举行|顺利举行|圆满结束|成功举办|顺利举办|开题报告会|结果|公示|获奖|名单|报销|任务书|结题|成绩查询|佳绩|颁奖|汇总表|拟推荐|评审委员会|立项答辩|基地申报|答辩安排|中期检查|发放|工作细则|复赛安排/;
function classify(t){
  if(/志愿者.{0,10}招募|招募.{0,10}志愿者/.test(t))return '志愿服务';
  if(/实习生招募|实习招聘|实习岗位|暑期实习/.test(t))return '实习';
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
    const link=$(a);
    let target;
    try{target=new URL(link.attr('href'),base)}catch{return}
    if(target.origin!==new URL(base).origin||target.username||target.password)return;
    const path=target.pathname;
    if(!/^\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/.test(path))return;
    const container=link.closest('li,tr,.news-list-item,.news');
    const meta=container.find('.news_meta').first();
    const raw=meta.find('.news_year').length?meta.find('.news_year').text().trim()+' '+meta.find('.news_day').text().trim():meta.length?meta.text():container.length?container.text():link.next().text();
    const parts=raw.match(/(20\d{2})(?:[-./年]|\s+)(\d{1,2})[-./月](\d{1,2})(?!\d)/);
    if(!parts)return;
    const date=[parts[1],parts[2].padStart(2,'0'),parts[3].padStart(2,'0')].join('-');
    if(!new Date(date+'T00:00:00Z').toJSON()?.startsWith(date))return;
    dated++;
    const title=clean(link.attr('title')||link.find('.news_title').first().text()||link.text());
    if(!title||excluded.test(title))return;
    if(/证书领取|领取.*证书|初赛须知|秘书通讯录|课程教学改革|助管考核|申报.*产业教授|依托.*成果开展毕业设计|免试.*复试|学生办理解约/.test(title))return;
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
  const items = new Map(previous.items.filter(x=>!excluded.test(x.title)).map(x=>[identity(x.url),{...x,kind:classify(x.title)||x.kind}]));
  const checked = {...previous.checked}, failed=[];
  const collected=await Promise.all(sources.map(async spec=>{
    const [name,url]=spec;
    try{
      const rows=parse(await get(url),spec);
      const depth=name==='教务处'?6:/SRTP 与竞赛|教务处 · 国际交流/.test(name)?3:1;
      if(depth>1){
        for(let page=2;page<=depth;page++){
          try{rows.push(...parse(await get(url.replace('list.', 'list'+page+'.')),spec))}
          catch{failed.push(name+'第'+page+'页')}
        }
      }
      checked[name]=new Date().toISOString();
      return rows;
    }catch(e){failed.push(name); console.warn(name,e.message)}
  }));
  // Resolve overlapping columns in configuration order, independent of network timing.
  const seen=new Set();
  for(const row of collected.flatMap(rows=>rows||[])){
    const id=identity(row.url);
    if(seen.has(id))continue;
    seen.add(id);
    const old=items.get(id);
    items.set(id,{...old,...row,url:old?.url||row.url});
  }
  const recent=[...items.values()].filter(x=>Date.now()-Date.parse(x.date)<30*86400000)
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12);
  for(let i=0;i<recent.length;i+=2){
    await Promise.all(recent.slice(i,i+2).map(async row=>{
      try{
        const {fields,warnings}=await detail(row);
        const dates=deadlines(fields);
        if(!warnings.length||dates.length)row.deadlines=dates;
        row.detailUnavailable=warnings.length>0;
        row.conditions=fields.eligible.slice(0,3);
        row.materials=fields.prepare.slice(0,2);
      }
      catch{row.deadlines??=[];row.detailUnavailable=true}
    }));
  }
  return {checked,failed:failed.sort(),items:[...items.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,500)};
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
