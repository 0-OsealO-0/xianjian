// A series refers to the same campus call for applications, not a later results notice.
const series=[
  ['electronics','电子设计竞赛',/东南大学.*届电子设计竞赛/,6,'找两位队友，试着用一块开发板完成信号采集和显示。'],
  ['embedded','嵌入式系统设计竞赛',/东南大学.*届嵌入式系统设计竞赛/,6,'先跑通开发板的串口和定时器，再接一个传感器。'],
  ['model','本科生数学建模竞赛',/东南大学本科生第.*届数学建模竞赛/,4,'组队选一道往年题，分工完成建模、编程和论文初稿。'],
  ['structure','结构创新竞赛',/东南大学第.*届结构创新竞赛/,4,'阅读往年赛题，做一个小比例模型并记录承重测试。'],
  ['pld','PLD 设计竞赛',/东南大学第.*届PLD设计竞赛/i,6,'用 Verilog 实现计数器，完成仿真并在开发板上验证。'],
  ['physics','物理与实验科技作品创新竞赛',/东南大学.*物理[与及]实验科技作品创新竞赛/,5,'挑一个能重复测量的物理现象，写出实验步骤和误差来源。'],
  ['experience','本科生创新体验竞赛',/东南大学第.*届本科生创新体验竞赛/,3,'找一位同学，把想解决的问题画成草图，做一次原型测试。'],
  ['srtp','校院级 SRTP 项目',/申报.*东南大学校院?级SRTP项目/i,6,'列出两个想研究的问题，读一篇相关论文，带着问题联系导师。','科研招募'],
  ['smartcar','大学生智能车竞赛',/举办.*东南大学第.*届大学生智能车竞赛/,8,'找往届赛道图，和队友拆分传感、控制和机械调试任务。'],
  ['assembly','电子装配竞赛',/举办.*东南大学第.*届电子装配竞赛/,4,'读往届元件清单，练习识别元件与核对电路图。'],
  ['optics','大学生光电设计竞赛',/举办.*东南大学.*届大学生光电设计竞赛/,6,'读往年赛题，画出光路、探测与读出模块。'],
  ['asc','ASC 世界大学生超级计算机竞赛',/ASC[0-9]+世界大学生超级计算机竞赛/i,8,'复现一个小型并行计算例子，比较耗时和结果误差。'],
  ['mcm','美国大学生数学建模竞赛',/美国大学生数学建模竞赛报名/,6,'用英文写一页往年题摘要，与队友核对模型假设。'],
  ['cumcm','全国大学生数学建模竞赛',/全国大学生数学建模竞赛.*报名/,6,'选一道国赛真题，完成数据处理和基线模型。'],
  ['energy','节能减排社会实践与科技创新竞赛',/东南大学第.*届节能减排社会实践与科技创新竞赛/,8,'选取可测量的能耗场景，设计前后对比实验。'],
  ['alberta','阿尔伯塔大学科研实习',/阿尔伯塔大学科研实习项目.*报名/,8,'核对年级、语言和成绩要求，整理英文简历与推荐信计划。','科研招募'],
  ['camsummer','暑期剑桥大学学术科研项目',/暑期剑桥大学学术科研项目报名/,6,'核实课程方向、总费用、资助和语言要求。','国际交流'],
  ['camwinter','寒假剑桥大学学术科研项目',/寒假剑桥大学学术科研项目报名/,6,'核实寒假日期、项目费用及校内申请流程。','国际交流'],
  ['ruihua','瑞华圆梦奖学金 · 第一批',/第一批.*东南大学瑞华圆梦奖学金/,3,'先核对往届申请条件，整理个人经历，等当年通知确认材料清单。','奖助学金']
];
export const shanghaiDay=(now=Date.now())=>new Date(now+28800000).toISOString().slice(0,10);
const iso=d=>d.toISOString().slice(0,10);
export const shift=(day,n)=>iso(new Date(Date.parse(day)+n*86400000));
export function monthsFrom(today){
  const start=new Date(today.slice(0,7)+'-01');
  return Array.from({length:12},(_,i)=>iso(new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1))).slice(0,7));
}
export function buildCalendar(items,archive,today){
  const months=monthsFrom(today);
  const events=[];
  for(const row of items){
    const dates=[...new Set(row.deadlines||[])];
    for(const date of dates){
      if(date<today||!months.includes(date.slice(0,7)))continue;
      events.push({...row,id:row.url+'#'+date,date,end:date,type:'deadline',multiple:dates.length>1,
        advice:'打开原文核对报名对象、具体时刻和提交入口。',refs:[row]});
    }
  }
  for(const [id,title,pattern,weeks,advice,kind='竞赛'] of series){
    const years=new Map();
    for(const row of [...archive,...items]){
      if(row.date>today||!row.url.startsWith('https://jwc.seu.edu.cn/'))continue;
      const t=row.title.replace(/\s/g,'');
      if(!pattern.test(t)||/公示|结果|名单|答辩|延期|补充|获奖|变更|颁奖|结题|任务书|取消/.test(t))continue;
      const y=Number(row.date.slice(0,4));
      if(!years.has(y)||years.get(y).date>=row.date)years.set(y,row);
    }
    const refs=[...years.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
    // Older gaps must not invalidate a more recent consecutive pair.
    const gap=refs.findIndex((r,i)=>Number(r.date.slice(0,4))!==Number(refs[0].date.slice(0,4))-i);
    if(gap>=0)refs.splice(gap);
    // Keep the same follow key when a forecast turns into a published call.
    const latest=refs[0];
    if(latest && items.includes(latest)){
      const follow=id+'-'+latest.date.slice(0,4);
      for(const event of events){
        if(event.url===latest.url)event.follow=follow;
      }
      if(!latest.deadlines?.length && latest.date>=shift(today,-29)){
        events.push({...latest,id:follow,kind,type:'published',end:today,
          advice:'已找到当年通知，尚未提取到明确截止时间。请核对原文。',refs:[latest]});
      }
    }
    if(refs.length<2)continue;
    const year=Number(refs[0].date.slice(0,4))+1;
    if(!refs.every((r,i)=>Number(r.date.slice(0,4))===year-1-i))continue;
    const mm=refs.map(x=>x.date.slice(5,7)).sort();
    const date=year+'-'+mm[0]+'-01';
    const end=iso(new Date(Date.UTC(year,Number(mm.at(-1)),0)));
    if(end<today||date.slice(0,7)>months.at(-1))continue;
    const prep=shift(date,-7*weeks);
    events.push({id:id+'-'+year,title,kind,type:'forecast',date,end,prep,weeks,advice,refs});
  }
  return events.sort((a,b)=>a.date.localeCompare(b.date));
}
export function covers(e,month){
  return e.date.slice(0,7)<=month&&e.end.slice(0,7)>=month;
}
const escape=s=>s.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
function fold(line){
  let out='',n=0;
  const enc=new TextEncoder();
  for(const ch of line){
    const len=enc.encode(ch).length;
    if(n+len>75){out+='\r\n ';n=1}
    out+=ch;n+=len;
  }
  return out;
}
export function makeICS(event,day){
  const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const title=event.type==='forecast'?'提前准备（预测）':'核对报名日期';
  const uid=encodeURIComponent(event.id)+'@xianjian.local';
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Xianjian//Campus//ZH','BEGIN:VEVENT',
    'UID:'+uid,'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day.replaceAll('-',''),
    'DTEND;VALUE=DATE:'+shift(day,1).replaceAll('-',''),
    'SUMMARY:'+escape(title+' · '+event.title),
    'DESCRIPTION:'+escape(event.advice+' 仅供参考，以当年正式通知为准。'),
    'URL:'+event.refs[0].url,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
