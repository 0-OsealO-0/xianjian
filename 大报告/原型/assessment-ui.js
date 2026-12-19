import {challenge} from './check-bank.js';
import {designLab} from './design-lab.js';
import {practice,labs} from './practice.js';
import {grade,record,readiness,rubric,validEvidence} from './assessment.js';

const checkLabel=k=>k.startsWith('try:')?UNITS[k.slice(4)].name:'项目情境题';
const button=(i,k,text)=>'<button class="btn tiny" data-exam="'+i+'" data-item="'+esc(k)+'">'+esc(text)+'</button>';
export function report(r,i){
  const prep=S.prep||{},a=readiness(r,prep,Date.now());
  const tests=a.checks.map(k=>{
    const v=prep.tests?.[k];
    const label=!v?'未测':v.retained?'复测通过':!v.passed?'需巩固':a.due.includes(k)?'可复测':'初测通过';
    const mistakes=(v?.errors||[]).map(err=>'<p>'+esc(err.prompt)+'<br>'+esc(err.why)+'</p>').join('');
    return '<div class="check-row"><span>'+esc(checkLabel(k))+' · '+label+'</span>'+
      button(i,k,v?.retained?'再次练习':v?.passed?'换题复测':'独立作答')+'</div>'+
      (mistakes?'<details><summary>上次错因与补练</summary>'+mistakes+'<div class="worked">'+esc(challenge(k.startsWith('try:')?k.slice(4):r.topic,v.attempts-1,v.transfer).example)+'</div></details>':'');
  }).join('');
  const missing=a.missing[0];
  const next=a.checks.find(k=>prep.tests?.[k]?.passed===false)||a.checks.find(k=>!prep.tests?.[k]?.passed);
  const advice=missing&&missing.key.includes(':orient')?'先从往届通知确认项目要求。':
    next?'下一步，独立完成「'+checkLabel(next)+'」。':
    a.labNeeded?'下一步，完成「'+labs[r.topic]+'」。':
    missing?'补充「'+missing.title+'」的过程与结果。':
    a.pending.length?'初测通过满 24 小时后，换题复测。':'请让队友或导师按下方记录复现结果，核对当年参赛要求。';
  return '<section class="readiness"><small>能力验收</small><h4>'+a.status+'</h4>'+
    '<p>题测通过 '+a.tested+'/'+a.checks.length+'　复测通过 '+(a.checks.length-a.pending.length)+'/'+a.checks.length+'　实践记录 '+(a.total-a.missing.length)+'/'+a.total+'</p>'+
    '<p>'+esc(advice)+'</p>'+tests+
    (labs[r.topic]?'<div class="check-row"><span>'+labs[r.topic]+' · '+(a.labNeeded?'待通过':'已达标')+'</span>'+button(i,r.id+':lab','设计与验证')+'</div>':'')+
    '<p class="prep-note">学过也可直接测。两题全对算初测通过，满 24 小时换题再通过才计复测。答错后重新累计。实践记录只检查填写情况，系统无法核验作品、操作或报名资格。</p></section>';
}
export function taskButton(r,i,t){
  return button(i,t.key,t.key.startsWith('try:')?'进入独立题':S.prep?.work?.[t.key]?'回看记录':'学习与记录');
}
export function reviewQueue(routes){
  const seen=new Set(),queue=[];
  routes.forEach((r,i)=>{
    const result=readiness(r,S.prep||{},Date.now());
    if(result.labNeeded&&S.prep?.labs?.[r.id])queue.push(button(i,r.id+':lab','再练 · '+labs[r.topic]));
    for(const k of result.checks){
      const last=S.prep?.tests?.[k];
      if(seen.has(k)||!last||(!result.due.includes(k)&&last.passed))continue;
      seen.add(k);
      queue.push(button(i,k,(last.passed?'复测 · ':'再练 · ')+checkLabel(k)+' / '+r.event.title));
    }
  });
  return queue.length?'<div class="prep-note">建议复习 · 可选，不计入每日时长<div class="prep-buttons">'+queue.join('')+'</div></div>':'';
}

function modal(title){
  const dialog=document.createElement('dialog');
  dialog.className='daily assess-dialog';
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML='<button class="btn tiny close-exam">关闭</button><h3>'+esc(title)+'</h3><div class="exam-content"></div>';
  document.body.append(dialog);
  dialog.querySelector('.close-exam').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
  return dialog;
}
export function openExam(route,key,refresh){
  const task=route.tasks.find(t=>t.key===key);
  const test=key.startsWith('try:')||key===route.id+':case';
  const prep=S.prep??={};
  const slot=S.activeSave;
  const lab=key===route.id+':lab';
  const title=lab?labs[route.topic]:test?checkLabel(key):task.title;
  const dialog=modal(title);
  const content=dialog.querySelector('.exam-content');
  function persist(){
    save();
    refresh();
  }
  function active(){
    if(S.activeSave===slot&&S.prep===prep&&S.screen==='today')return true;
    dialog.close();
    return false;
  }
  if(lab)return (route.topic==='electronics'?designLab:practice.bind(null,route.topic))(content,prep,route.id,result=>{
    if(!active())return;
    (prep.labs??={})[route.id]=result;
    persist();
  });
  if(!test){
    const [example,...criteria]=rubric(task,route);
    const saved=prep.work?.[key]||[];
    const prior=prep.drafts?.[key]||saved;
    const ref=route.event.refs[0];
    content.innerHTML='<p>'+esc(task.action)+'</p><div class="worked">'+esc(example)+'</div>'+
      (task.unit?'<p>'+esc(teachFor(learnTask(task.unit)).gist)+'</p>':'<a href="'+esc(ref.url)+'" target="_blank" rel="noopener noreferrer">对照通知 ↗</a>')+
      '<form>'+criteria.map((c,i)=>'<label>'+esc(c)+'<textarea rows="3" maxlength="800" required>'+esc(prior[i])+'</textarea></label>').join('')+
      '<p class="prep-note">写出两条不同的具体记录，每条至少 6 个有效字符。草稿仅在本机保存，请勿填写个人隐私。记录不等于通过实作验收。</p>'+
      '<p role="status"></p><button class="btn primary">保存实践记录</button></form>';
    const form=content.querySelector('form');
    const read=()=>Array.from(form.querySelectorAll('textarea'),x=>x.value.trim());
    form.oninput=()=>{
      if(!active())return;
      (prep.drafts??={})[key]=read();
      save();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(!active())return;
      const values=read();
      if(!validEvidence(values)){
        form.querySelector('[role=status]').textContent='请补全两项，分别写出依据和具体结果，避免重复。';
        return;
      }
      (prep.work??={})[key]=values;
      if(prep.drafts)delete prep.drafts[key];
      persist();dialog.close();
    };
    return;
  }
  const topic=key.startsWith('try:')?key.slice(4):route.topic;
  function quiz(){
    const last=prep.tests?.[key];
    const n=last?.attempts||0;
    const transfer=!key.startsWith('try:')&&!!(last?.passed||last?.transfer);
    const {qs,example}=challenge(topic,n,transfer);
    const wait=last?.passed&&!last.retained?Math.max(0,last.first+86400000-Date.now()):0;
    content.innerHTML='<p>'+esc(route.event.title)+' · 第 '+(n+1)+' 次</p>'+
      (wait?'<p>距离正式复测还有约 '+Math.ceil(wait/60000)+' 分钟。现在可以练习，答错会重置初测。</p>':'')+
      '<p>独立作答，数值只填数字。提交后查看逐题反馈和例题。</p><form>'+
      qs.map((q,i)=>'<fieldset><legend>'+(i+1)+'. '+esc(q.prompt)+'</legend>'+
        (q.opts?q.opts.map((option,j)=>'<label><input type="radio" name="q'+i+'" value="'+(j+1)+'" required> '+esc(option)+'</label>').join(''):
          '<input aria-label="第 '+(i+1)+' 题答案" type="text" name="q'+i+'" maxlength="40" autocomplete="off" required>')+'</fieldset>').join('')+
      '<button class="btn primary">提交验收</button></form>';
    const form=content.querySelector('form');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!active())return;
      const answers=qs.map((_,i)=>new FormData(form).get('q'+i));
      const results=grade(topic,n,answers,transfer);
      const score=results.filter(x=>x.ok).length;
      const entry=record(last,score===2,Date.now(),results.filter(x=>!x.ok).map(({prompt,why})=>({prompt,why})));
      entry.transfer=transfer;
      (prep.tests??={})[key]=entry;
      persist();
      content.innerHTML='<h3 role="status">'+score+' / 2　'+(entry.retained?'复测通过':entry.passed?'本次通过':'再练一次')+'</h3>'+
        results.map((x,i)=>'<p>'+esc(qs[i].prompt)+'</p><p class="'+(x.ok?'prep-log':'warn')+'">'+(x.ok?'✓ 正确':'需调整')+' · 你的答案 '+esc(qs[i].opts?.[Number(answers[i])-1]||answers[i])+' · 参考 '+esc(qs[i].opts?.[Number(x.value)-1]||x.value)+'</p><p>'+esc(x.why)+'</p>').join('')+
        '<div class="worked">例题 · '+esc(example)+'</div><p>'+(entry.passed?'已记录本次通过。回到今日任务后可登记完成。':'先对照例题找出差异，再换一组数据。')+'</p><button class="btn primary retry-test">换题再练</button> <button class="btn return-plan">返回路线</button>';
      content.querySelector('.retry-test').onclick=quiz;
      content.querySelector('.return-plan').onclick=()=>dialog.close();
      dialog.scrollTop=0;
    };
    dialog.scrollTop=0;
  }
  quiz();
}
