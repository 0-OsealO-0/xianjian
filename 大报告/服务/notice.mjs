import {load} from 'cheerio';
import {extractText} from 'unpdf';

export async function download(url,limit=2_000_000){
  const r=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)throw Error(String(r.status));
  const chunks=[];
  for await(const block of r.body){
    limit-=block.length;
    if(limit<0)throw Error('文件过大');
    chunks.push(block);
  }
  return Buffer.concat(chunks);
}

export function article(html,url){
  const $=load(html);
  const content=$('.wp_articlecontent').first();
  content.find('script,style,noscript').remove();
  const files=new Set();
  content.find('[pdfsrc],a[href],iframe[src]').each((_,el)=>{
    try{
      const link=new URL($(el).attr('pdfsrc')||$(el).attr('href')||$(el).attr('src'),url);
      if(link.origin===new URL(url).origin && !link.username && !link.password &&
        /^\/_upload\/[^?#]+\.pdf$/i.test(link.pathname))files.add(link.origin+link.pathname);
    }catch{}
  });
  content.find('p,li,tr,br,h2,h3').each((_,el)=>$(el).after('\n'));
  return {body:content.text(),files:[...files]};
}

const fields={
  time:/截止|截至|报名时间|申请时间|申请期限|申报日期|报名日期|申报时间|报名.{0,8}至|提交时间|报名期限|活动时间|报告时间|讲座时间|日.{0,8}前.{0,12}(?:提交|报名|发送|申请)/,
  eligible:/参赛对象|参加对象|报名对象|报名条件|申请条件|申报条件|面向|申请资格|报名资格|资助对象|全日制|在校本科|年级要求|选拔对象|参加资格|参赛资格/,
  prepare:/报名方式|申请材料|报名材料|所需材料|提交材料|报名流程|报名方法|参赛要求|组队|报名表|申请表|成绩单|推荐信|报名步骤|报名程序/
};
export function evidence(parts){
  const out={time:[],eligible:[],prepare:[]};
  for(const {label,text} of parts){
    const lines=text.replace(/[ \t]+/g,' ').replace(/(?<=[\u4e00-\u9fff\d]) +(?=[\u4e00-\u9fff\d])/g,'')
      .split(/[\r\n]+|(?<=[。！？；])/).map(t=>t.trim()).filter(Boolean);
    for(let i=0;i<lines.length;i++){
      let s=lines[i];
      if(!Object.values(fields).some(re=>re.test(s)))continue;
      // PDF line breaks may split a date, a list of eligibility groups or a heading.
      for(let j=i+1;j<lines.length&&j<=i+4&&s.length<155;j++){
        if(/[。！？]$/.test(s)||/^[一二三四五六七八九十]+、/.test(lines[j]))break;
        if(/@|电话|联系人|群号|1\d{10}|联系方式|微信|QQ群/.test(lines[j]))break;
        s+=' '+lines[j];
      }
      if(/@|电话|联系人|群号|1\d{10}|联系方式|微信|QQ群/.test(s))continue;
      for(const [key,re] of Object.entries(fields)){
        const at=lines[i].search(re);
        if(at<0||out[key].length>=4)continue;
        const start=Math.max(0,at-45);
        const quote=(start?'…':'')+s.slice(start,start+175)+(s.length>start+175?'…':'');
        if(!out[key].some(q=>q.quote===quote&&q.label===label))out[key].push({label,quote});
      }
    }
  }
  return out;
}
export async function inspectNotice(url,read=download,pdf=extractText){
  const {body,files}=article((await read(url)).toString(),url);
  const parts=[{label:'正文',text:body}], warnings=[];
  for(const [i,file] of files.slice(0,2).entries()){
    const label='PDF '+(i+1);
    try{
      const bytes=await read(file,8_000_000);
      if(bytes.subarray(0,5).toString()!=='%PDF-')throw Error();
      const {text,totalPages}=await pdf(new Uint8Array(bytes),{pages:Array.from({length:10},(_,k)=>k+1)});
      if(totalPages>10)warnings.push(label+' 仅读取前 10 页');
      if(!text.join('').trim())warnings.push(label+' 无文字层，请查看原件');
      text.forEach((t,j)=>parts.push({label:label+' · 第 '+(j+1)+' 页',text:t}));
    }catch{warnings.push(label+' 未能读取，请打开原文')}
  }
  if(files.length>2)warnings.push('只处理前两份 PDF');
  if(!body.trim()&&!files.length)warnings.push('未找到可读取的正文，请查看原文');
  return {fields:evidence(parts),warnings,files:files.slice(0,2)};
}

// Only accept records from the server's own feed. Share work across simultaneous readers.
const details=new Map();
let active=0;
export async function detail(row){
  const hit=details.get(row.url);
  if(hit&&hit.until>Date.now())return hit.job;
  if(active>=3)throw Error('正在解析其他通知，请稍后再试');
  active++;
  const job=inspectNotice(row.url);
  details.set(row.url,{until:Date.now()+3600000,job});
  if(details.size>150)details.delete(details.keys().next().value);
  try{return await job}
  catch(e){details.delete(row.url);throw e}
  finally{active--}
}
// Only extract explicit application windows. Never infer a year from publication.
export function deadlines(fields){
  const dates=new Set();
  for(const {quote} of fields.time){
    const text=quote.replace(/\s/g,'');
    const date='(20\\d{2})年(\\d{1,2})月(\\d{1,2})日';
    const range=new RegExp('(?:报名|申请|申报)(?:时间|日期|期限)?[：:]?(?:即日起?|20\\d{2}年\\d{1,2}月\\d{1,2}日)[至到—–~-]'+date,'g');
    const until=new RegExp('(?:报名|申请|申报)(?:的)?(?:截止时间|截止日期|截止|截至)[为至：:]*'+date,'g');
    const student=new RegExp('(?:研究生|本科生|学生|申请人)(?:请)?于'+date+'前(?:登录[^；。]{1,15}，)?(?:网上)?(?:提交申请|报名|提交报名材料)','g');
    const shorter=/(?:报名|申请|申报)(?:时间|日期|期限)?[：:]?(20\d{2})年(\d{1,2})月(\d{1,2})日[至到—–~-](\d{1,2})月(\d{1,2})日/g;
    for(const [,y,m,d,em,ed] of text.matchAll(shorter)){
      const iso=(a,b)=>[y,a.padStart(2,'0'),b.padStart(2,'0')].join('-');
      const start=iso(m,d),end=iso(em,ed);
      if(start<=end&&[start,end].every(x=>new Date(x+'T00:00:00Z').toJSON()?.startsWith(x)))dates.add(end);
    }
    const portal=new RegExp('当地时间'+date+'前登录[^，。；]{1,36}报名系统，完成网上申请','g');
    for(const re of [range,until,student,portal]){
      for(const [,y,m,d] of text.matchAll(re)){
        const iso=[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-');
        if(new Date(iso+'T00:00:00Z').toJSON()?.startsWith(iso))dates.add(iso);
      }
    }
  }
  return [...dates].sort();
}
