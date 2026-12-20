export const sources = [
  ['机械学院 · 通知公告','https://me.seu.edu.cn/1382/list.htm'],
  ['机械学院 · 讲座预告','https://me.seu.edu.cn/xslt/list.htm','学术活动'],
  ['经管学院 · 学生通知','https://em.seu.edu.cn/57630/list.htm'],
  ['经管学院 · 日常通知','https://em.seu.edu.cn/57508/list.htm'],
  ['土木学院 · 通知公告','https://civil.seu.edu.cn/20030/list.htm'],
  ['法学院 · 学术活动','https://law.seu.edu.cn/9164/list.htm'],
  ['能环学院 · 学工通知','https://power.seu.edu.cn/33444/list.htm'],
  ['电子学院 · 本科培养','https://electronic.seu.edu.cn/11470/list.htm'],
  ['电子学院 · 资助','https://electronic.seu.edu.cn/11522/list.htm'],
  ['信息学院 · 资助','https://radio.seu.edu.cn/20241/list.htm'],
  ['信息学院 · 出国交流','https://radio.seu.edu.cn/cgjl/list.htm'],
  ['计算机学院 · 学工','https://cse.seu.edu.cn/49447/list.htm'],
  ['国际合作处 · 出国项目','https://oic.seu.edu.cn/cgxmjs/list.htm'],
  ['教务处 · SRTP 与竞赛','https://jwc.seu.edu.cn/p71422c68659/list.psp'],
  ['教务处 · 国际交流','https://jwc.seu.edu.cn/p71422c21682/list.psp'],
  ['教务处 · 实习与毕设','https://jwc.seu.edu.cn/p71422c68660/list.psp'],
  ['信息学院 · 升学就业','https://radio.seu.edu.cn/19245/list.htm'],
  ['教务处','https://jwc.seu.edu.cn/jsgl2/list.htm'],
  ['电子设计竞赛','https://eae.seu.edu.cn/47998/list.htm','竞赛'],
  ['计算机学院','https://cse.seu.edu.cn/xshd_53564/list.htm','学术活动']
];

const origins=new Set(sources.map(([,url])=>new URL(url).origin));
export function safeURL(url){
  const m=typeof url==='string'&&url.match(/^(https:\/\/[a-z]+\.seu\.edu\.cn)\/\d{4}\/\d{4}\/c\d+a\d+\/page\.htm$/);
  return !!m&&origins.has(m[1]);
}
// Keep application dates, eligibility and saves separate for each school.
export function groupNotices(rows){
  const groups=new Map();
  for(const row of rows){
    const title=row.title.replace(/^【(?:本|本科生|研究生|研)】/,'').replace(/\s/g,'');
    const key=title.length>=12?row.published.slice(0,4)+title:row.url;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()];
}
