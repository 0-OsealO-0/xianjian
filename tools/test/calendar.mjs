import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCalendar,monthsFrom,covers,shanghaiDay,makeICS} from '../../大报告/原型/calendar-engine.js';
const archive=JSON.parse(readFileSync(new URL('../../大报告/原型/calendar-history.json',import.meta.url)));
const today='2026-12-19';
const elec=archive.filter(x=>x.title.includes('电子设计竞赛')).sort((a,b)=>a.date.localeCompare(b.date));
test('按东八区跨年，显示连续十二个月',()=>{
  assert.equal(shanghaiDay(Date.parse('2026-12-31T16:00Z')),'2027-01-01');
  assert.equal(monthsFrom(today).at(-1),'2027-11');
});
test('首次发布按年份去重，排除后续结果和单年样本',()=>{
  const result={...elec[2],date:'2026-01-01',title:elec[2].title+'结果'};
  const [event]=buildCalendar([result,...elec],elec,today);
  assert.equal(event.refs.length,3);
  assert.equal(event.date,'2027-03-01');
  assert.equal(event.prep,'2027-01-18');
  assert.ok(covers(event,'2027-04')&&!covers(event,'2027-05'));
  assert.equal(buildCalendar([elec[2]],[],today).length,0);
  assert.equal(buildCalendar([elec[0],elec[2]],[],today).length,0);
});
test('历史样本覆盖十七个可预测系列，过时的预计月份不继续滚动',()=>{
  assert.equal(buildCalendar([],archive,today).length,17);
  assert.equal(buildCalendar([],archive,'2028-12-01').length,0);
});
test('正式通知取代当年预测，过期日期不展示，多个时间保留核对提示',()=>{
  const current={...elec[2],date:'2027-03-10',deadlines:['2027-03-11','2027-04-01']};
  const events=buildCalendar([current],elec,'2027-03-20');
  assert.equal(events.filter(e=>e.type==='forecast'&&e.date.startsWith('2027')).length,0);
  assert.ok(events.some(e=>e.date==='2027-04-01'&&e.multiple));
  assert.equal(events.find(e=>e.type==='deadline').follow,'electronics-2027');
  const noDate=buildCalendar([{...current,deadlines:[]}],elec,'2027-03-20');
  assert.ok(noDate.some(e=>e.type==='published'&&e.id==='electronics-2027'));
  assert.ok(events.every(e=>e.date!=='2027-03-11'));
});
test('日程使用全天日期，正确折行、转义、保留中文与跨年结束日',()=>{
  const [e]=buildCalendar([],elec,today);
  const s=makeICS({...e,title:'电路,信号;\n课程'},'2026-12-31');
  assert.ok(s.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert.ok(s.replace(/\r\n /g,'').includes('电路\\,信号\\;\\n课程'));
  assert.match(s,/DTEND;VALUE=DATE:20270101/);
});

test('暑期和寒假交流独立预测，缺年不补造，连续两年可用',()=>{
  const events=buildCalendar([],archive,today);
  const get=id=>events.find(e=>e.id===id+'-2027');
  assert.ok(get('camsummer').refs.every(x=>x.title.includes('暑期')));
  assert.ok(get('camwinter').refs.every(x=>x.title.includes('寒假')));
  assert.equal(get('smartcar'),undefined);
  assert.equal(get('assembly').refs.length,2);
  assert.equal(get('alberta').kind,'科研招募');
});
