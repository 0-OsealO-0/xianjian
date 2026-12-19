export const labs={electronics:'采集链仿真',model:'线性拟合与留出验证',embedded:'按键消抖状态机',srtp:'实验设计答辩'};
export function fit(raw){
  const rows=raw.trim().split(/\r?\n/).map(s=>s.trim().split(/[,，\t ]+/));
  if(rows[0]?.join(',').toLowerCase()==='x,y')rows.shift();
  if(rows.length<6||rows.length>100||rows.some(r=>r.length!==2||r.some(v=>!v||!Number.isFinite(+v)||Math.abs(+v)>1e6)))throw Error('请填 6–100 行两列数值，每行 x,y，绝对值不超过一百万。');
  const data=rows.map(r=>r.map(Number)),train=data.slice(0,-2),test=data.slice(-2);
  const mean=i=>train.reduce((s,r)=>s+r[i],0)/train.length;
  const x=mean(0),y=mean(1),ss=train.reduce((s,r)=>s+(r[0]-x)**2,0);
  if(ss<1e-10)throw Error('训练集的 x 缺少变化，无法确定斜率。');
  const k=train.reduce((s,r)=>s+(r[0]-x)*(r[1]-y),0)/ss,c=y-k*x;
  const errors=test.map(([u,v])=>Math.abs(k*u+c-v));
  return [k,c,(errors[0]+errors[1])/2];
}
export function trace(table,bits){
  let state=0,out='';
  for(const bit of bits){
    const [next,pulse]=table[2*state+Number(bit)].split('/');
    state=Number(next);out+=pulse;
  }
  return out;
}
export function verify(table){
  if(table.length!==6||table.some(v=>!/^([012])\/[01]$/.test(v)))throw Error('每格写 下一状态/脉冲，例如 1/0。状态只能是 0、1、2，脉冲只能是 0 或 1。');
  let failed=0,first;
  for(let i=0;i<256;i++){
    const bits=i.toString(2).padStart(8,'0');
    let count=0,want='';
    for(const bit of bits){
      count=bit==='1'?count+1:0;
      want+=count===2?'1':'0';
    }
    const got=trace(table,bits);
    if(got!==want){failed++;first??={bits,got,want,at:[...got].findIndex((x,j)=>x!==want[j])+1}}
  }
  return {failed,first};
}
const model=['用最小二乘法拟合 y = kx + b。最后两行只用于验证。提交 k、b 及留出集平均绝对误差 MAE，保留至少两位小数。',
 '数据 · 可粘贴自己的两列数据，修改后重新计算','斜率 k','截距 b','验证 MAE'];
const embedded=['设计三状态按键程序。初态 0，连续两个 1 时输出一次脉冲，按住不重复，读到 0 立即复位。填写六个分支，每格写「下一状态/输出」。例如 0/0 表示回到空闲且不触发。',
 ...['空闲','首次高电平','已触发'].flatMap((s,i)=>[0,1].map(b=>'状态 '+i+'（'+s+'）读到 '+b))];
const research=['设计一次两组对照实验。先写出你的方案，再选择与方案一致的做法，系统会针对设计追问。请勿提交个人信息。',
 '研究问题与可证伪的预期','自变量、主要指标及单位','实验步骤和对照条件',
 ['如何分组？','参与者自由选择','随机分配','按原有成绩高低分组'],
 ['两组如何比较？','同等时长、相同测量流程，仅改变干预','给实验组更多时间','两组分别用不同难度的测试'],
 ['如何确定主要指标？','看完结果选变化最大的','只保留显著的','采集前明确指标与比较方法']];
const follow=[
 ['两组起点不一致怎么办？','删去低分组','报告基线并按预先计划调整','忽略差异'],
 ['实验组获得更多指导，如何解释？','不能分离指导和干预的影响','归功于干预','仅保留实验组'],
 ['主要指标没有显著变化怎么办？','换成显著的指标','宣布两组完全相同','报告估计和不确定性，新增分析注明探索性']
];
export function practice(topic,content,prep,key,save){
  const spec={model,embedded,srtp:research}[topic];
  const prev=prep.labs?.[key];
  const defaults=topic==='model'?['x,y\n1,3\n2,5\n3,7\n4,9\n5,12\n6,11']:topic==='embedded'?['0/0','1/0','0/0','2/1','0/0','2/1']:[];
  content.innerHTML='<p></p><form></form><div role="status"></div>';
  content.querySelector('p').textContent=spec[0];
  const form=content.querySelector('form'),status=content.querySelector('[role=status]');
  const inputs=[];
  function field(label,i){
    const row=document.createElement('label');
    const select=Array.isArray(label);
    const input=document.createElement(select?'select':(spec===model&&i===0||spec===research)?'textarea':'input');
    row.textContent=select?label[0]:label;
    if(select){
      input.add(new Option('请选择',''));
      label.slice(1).forEach((s,j)=>input.add(new Option(s,String(j+1))));
      input.style.cssText='display:block;width:100%;padding:8px;font:inherit';
    }else{
      input.maxLength=spec===model&&i===0?4000:500;
      if(input.tagName==='INPUT')input.type='text';
      else input.rows=spec===model?7:3;
    }
    input.required=true;
    input.value=prev?.values?.[i]??defaults[i]??'';
    row.append(input);form.append(row);inputs.push(input);
  }
  spec.slice(1).forEach(field);
  const btn=document.createElement('button');btn.className='btn primary';
  btn.textContent=spec===model?'核对结果':spec===embedded?'测试 256 组输入':'提交方案并答辩';
  form.append(btn);
  status.style.whiteSpace='pre-wrap';
  if(prev)status.textContent=prev.message;
  form.oninput=()=>{status.textContent='已修改，提交后更新结果。'};
  let probe=-1;
  form.onsubmit=e=>{
    e.preventDefault();
    const v=inputs.map(el=>el.value.trim());
    let passed=false,message='';
    try{
      if(spec===model){
        const values=fit(v[0]);
        const ok=values.map((x,i)=>v[i+1]!==''&&Math.abs(x-Number(v[i+1]))<=0.005001);
        passed=ok.every(Boolean);
        message=['斜率 · 用训练集的离差乘积和除以 x 离差平方和','截距 · 用训练集均值代入直线方程','MAE · 留出两行分别求绝对误差，再取平均'].map((s,i)=>(ok[i]?'✓ ':'× ')+s).join('\n');
      }else if(spec===embedded){
        const {failed,first}=verify(v);
        passed=!failed;
        message=(256-failed)+' / 256 组通过。'+(failed?'第一处差异在第 '+first.at+' 拍。\n输入 '+first.bits+'\n实际 '+first.got+'\n预期 '+first.want+'\n逐拍跟踪状态，检查释放与重复触发。':'覆盖所有长度为 8 的二进制输入，尚未测试实体按键。');
      }else{
        const texts=v.slice(0,3);
        if(texts.some(x=>new Set(x.replace(/\s/g,'')).size<6)||new Set(texts).size<3)throw Error('请分别写明问题、指标和实验步骤，每项至少六个不同字符。');
        const gaps=['2','1','3'].map((a,i)=>v[i+3]===a?'':['分组存在选择偏差','对照条件不一致','指标选择可能受结果影响'][i]);
        const next=Math.max(0,gaps.findIndex(Boolean));
        if(probe!==next){
          if(probe>=0)inputs.pop().parentElement.remove();
          probe=next;field(follow[probe],6);
          inputs[6].value='';form.append(btn);btn.textContent='核对答辩';
          status.textContent='请回答新增的追问。';inputs[6].focus();return;
        }
        if(v[6]!==['2','1','3'][probe])gaps.push('追问需重答，注意区分观察事实与因果结论。');
        passed=!gaps.some(Boolean);
        message=gaps.filter(Boolean).join('。')+'\n只核对设计选项和追问。文字方案请交导师复核可行性及与选项的一致性。';
      }
      message=(passed?'本次达标':'请再调整')+'\n'+message;
      save({passed,values:v,message,at:Date.now()});
    }catch(err){message=err.message}
    status.textContent=message;status.scrollIntoView({block:'nearest'});
  };
}
