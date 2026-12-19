/* Ideal unloaded divider; all values use kΩ, V, Hz, mA, bytes. */
export function brief(n){
  return n%2
    ? {max:15,signal:600,ms:100,limit:1200}
    : {max:12,signal:400,ms:100,limit:800};
}
export function simulate(spec,values){
  const [top,bottom,rate,bytes]=values.map(Number);
  if(![top,bottom,rate,bytes].every(v=>Number.isInteger(v)&&v>0&&v<=1000000))throw Error('请填入 1 到 1000000 之间的整数。');
  const ratio=bottom/(top+bottom);
  const points=rate/spec.signal;
  const need=2*Math.ceil(rate*spec.ms/1000);
  const volts=[0,spec.max/2,spec.max].map(x=>x*ratio);
  return [
    [volts[2]<=3.3+1e-10&&volts[2]>=2.7-1e-10,'分压输出',volts.map(v=>v.toFixed(3)).join(' / ')+' V','输出 = 输入 × 下臂 / 两臂之和。满量程过大就减小下臂占比。'],
    [spec.max/(top+bottom)<=1,'支路电流',(spec.max/(top+bottom)).toFixed(4)+' mA','电流 = 输入电压 / 总电阻。可同时放大两只电阻，保持分压比。'],
    [points>=8,'每周期采样',points.toFixed(3)+' 点','采样率除以信号频率。提高采样率时也要检查内存。'],
    [need<=bytes&&bytes<=spec.limit,'缓冲区','需 '+need+' B，分配 '+bytes+' B','所需字节 = 向上取整（采样率 × 时长秒数）× 2。分配量不能超过预算。']
  ];
}
export function designLab(content,prep,key,saveResult){
  const prev=prep.labs?.[key];
  const n=prev?.passed?prev.n+1:prev?.n||0;
  const s=brief(n);
  content.innerHTML='<p>为传感器设计一条采集链。采用理想无负载分压器，上臂接输入，下臂接地，采样点在两臂之间。以下仅为仿真。</p>'+
    '<div class="worked">输入范围 0–'+s.max+' V，满量程输出须在 2.7–3.3 V，最大电流不超过 1 mA。最高信号频率 '+s.signal+' Hz，每周期至少采 8 点。保存 '+s.ms+' ms，每点 2 字节，内存上限 '+s.limit+' B。</div>'+
    '<form>'+['上臂电阻（kΩ）','下臂电阻（kΩ）','采样率（Hz）','缓冲区（字节）'].map((label,i)=>'<label>'+label+'<input required type="text" inputmode="numeric" name="v'+i+'"></label>').join('')+
    '<button class="btn primary">运行仿真</button></form><div role="status"></div>';
  const form=content.querySelector('form'),result=content.querySelector('[role=status]');
  if(prev?.passed)result.textContent='上次通过方案（上臂、下臂、采样率、字节）为 '+prev.values.join(' / ')+'。本次条件已变，提交后按新结果更新。';
  form.onsubmit=e=>{
    e.preventDefault();
    const values=Array.from(form.querySelectorAll('input'),el=>el.value.trim());
    if(values.some(v=>!/^\d{1,7}$/.test(v))){result.textContent='只填正整数，不要带单位。';return}
    let rows;
    try{rows=simulate(s,values)}catch(err){result.textContent=err.message;return}
    const passed=rows.every(row=>row[0]);
    saveResult({n,passed,values,at:Date.now()});
    result.innerHTML='<h3>'+rows.filter(row=>row[0]).length+' / 4　'+(passed?'仿真达标':'请调整参数')+'</h3><p>分压测试依次输入 0、'+s.max/2+'、'+s.max+' V。</p>'+
      rows.map(([ok,title,value,why])=>'<p class="'+(ok?'prep-log':'warn')+'">'+(ok?'✓ ':'× ')+title+' · '+value+(ok?'':'<br>'+why)+'</p>').join('');
    result.scrollIntoView({block:'nearest'});
  };
}
