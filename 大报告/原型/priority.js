import {match} from './opportunity-match.js';

// Ranking is an editorial preference, never an eligibility or admission probability.
export function assess(e,state={},day=''){
  const info=match(e,state,state.keywords);
  const grade=state.profile?.grade||'';
  const proof=(e.conditions||[]).map(q=>q.quote).join(' ');
  const evidence=proof+' '+(e.materials||[]).map(q=>q.quote).join(' ');
  const text=e.title+' '+proof;
  const under=/^大[一二三四五]/.test(grade);
  const gradOnly=/困难研究生|研究生路费|【研】|【研究生】|研究生专属|仅限研究生|博士新生|研究生国家奖学金|研究生数学建模/.test(text)&&!/本科生/.test(text);
  const underOnly=/仅限本科生|全校在读本科生|【本科生】|【本】/.test(text)&&!/研究生/.test(text);
  let warning=info.score<0||under&&gradOnly?'面向研究生，请核对资格':grade==='研究生'&&underOnly?'面向本科生，请核对资格':'';
  const limit=proof.match(/仅限(大[一二三四五])(?:学生|本科生|同学|报名|[，。；])/);
  if(under&&limit&&grade!==limit[1])warning='仅限'+limit[1]+'，请核对年级';
  const year=Number(day.slice(0,4))-(day.slice(5,7)<'09'?1:0)-'一二三四五'.indexOf(grade[1]);
  const cohort=proof.match(/(?:面向|仅限)((?:20\d{2}级)(?:（[^）]{1,20}）)?)(?:在籍|在校|本科|学生)/);
  if(under&&day&&cohort&&!cohort[1].includes(String(year)))warning='面向'+cohort[1]+'，请核对入学年份';
  const briefing=/宣讲|讲座|报告会|培训通知|讲堂/.test(e.title);
  const key=!briefing&&(/科研招募|竞赛|国际交流|实习/.test(e.kind)||/实验室招新|科研实习|交换生|科研训练|联合培养/.test(e.title));
  const gates=['缴费','报名费','语言成绩','GPA','成绩单','推荐信','英语水平','雅思','托福','组队','简历','专业不限','专业要求','年级要求','自费'].filter(x=>evidence.includes(x));
  const remaining=day&&e.type==='deadline'?Math.round((Date.parse(e.date)-Date.parse(day))/86400000):null;
  const effort=e.expired?'本期参考日期已过，可查阅往届要求':remaining!==null&&remaining>=0&&remaining<14?
    '距参考日期 '+remaining+' 天，先确认报名入口、组别和材料是否来得及准备':
    e.weeks?'提前约 '+e.weeks+' 周准备':/科研实习|科研项目|SRTP|交换生|联合培养/.test(e.title)?'先预留 4–8 周核对资格、准备材料':e.kind==='竞赛'&&!briefing?'先预留 3–6 周练习与组队':'先核实材料和时间安排';
  const tags=[warning||'',info.reasons.includes('major')?'专业相关':'',info.reasons.includes('direction')?'方向相关':'',...info.reasons.filter(x=>typeof x==='string'&&x.startsWith('关注')),key&&!warning?'项目实践':'',e.multiple?'多个日期，需核对组别':e.type==='deadline'?'有截止参考':''].filter(Boolean);
  const rank=warning?-100:info.score*2+(key?7:0)+(e.type==='deadline'?3:0)+(proof?1:0)-(briefing?3:0)-(e.detailUnavailable?2:0);
  return {warning,rank,tags,effort,gates,key,proof};
}

export function prioritize(rows,state,day,focus=false){
  const ranked=rows.map(row=>({row,...assess(row,state,day)}))
    .filter(x=>!x.warning&&!x.row.expired&&!x.row.historical&&(!focus||x.key))
    .sort((a,b)=>b.rank-a.rank||(a.row.type==='published'&&b.row.type==='published'?b.row.date.localeCompare(a.row.date):a.row.date.localeCompare(b.row.date)));
  return ranked.map(x=>x.row);
}
