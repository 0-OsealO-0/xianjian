import {shift} from './calendar-engine.js';

// Each block is a short exercise, not a claim that the whole topic takes ten minutes.
const paths={
  electronics:['c-flow e-law s-sample','画出信号源、采样、显示三部分，标注每部分的输入和输出。','用 8 个模拟读数写一个求峰值和均值的函数，手算一遍对照。','换成恒定输入和带噪输入，记录结果并写出一项改进。'],
  embedded:['c-flow d-gate u-io','画一张按键控制指示灯的状态图，标出每次跳转。','用代码或纸笔模拟五次按键输入，列出灯的状态。','加入连续抖动输入，比较消抖前后的触发次数。'],
  model:['py-base py-numpy p-expect','选一道往年题，写清目标、变量和一条可检验的假设。','做一张含至少五组数据的表，用图展示变量之间的关系。','改变一个假设，比较两次结果，写三句话说明局限。'],
  structure:['w-mech','画一个三角形桁架，标出载荷与支座反力。','改变一根支杆的位置，用图比较两种受力路径。','写下模型的三个潜在薄弱点和对应验证方法。'],
  pld:['d-gate d-seq','列出两位循环计数器的状态转移表。','用 Verilog 写计数与复位逻辑，标清时钟边沿。','画出复位前后六个时钟周期的预期波形，逐项核对。'],
  physics:['p-expect','选一个能重复测量的现象，列出自变量与控制变量。','重复测量五次，记录原始数据和单位。','计算均值与波动范围，区分仪器误差与操作误差。'],
  experience:['','访谈一位同学，记下他上次遇到这个问题的具体场景。','画一个纸面原型，标出用户完成任务的三个步骤。','请同学试用，记下一个卡点并修改原型。'],
  srtp:['','从当前专业课写出两个可以验证的研究问题。','读一篇相关论文的摘要，写清它的数据、方法和结论。','整理一页选题说明，列出拟联系的导师和两个问题。'],
  ruihua:['','对照往届条件，分列已满足和需要核实的项目。','列出能证明个人经历的材料，标出需要申请开具的文件。','拟一份申请提纲，逐项核对当年公告后再提交。'],
  english:['','选一套对应组别的往年题，记录各题型分值和时间。','限时完成一段阅读，把选项与原文依据逐一对应。','重做错题，按词汇、定位和推理归类，写下下次策略。'],
  other:['','对照通知列出硬性条件和需要确认的问题。','列一份材料与分工清单，圈出最耗时的一项。','逐项检查附件、格式和提交入口，保留提交凭证。']
};
const drills={
  'c-flow':'写一个函数遍历数组，统计超过阈值的读数；用空数组和三个读数验证。',
  'e-law':'画出两个电阻串联的分压电路，列回路方程并检验电压之和。',
  's-sample':'画一条正弦波，分别标出每周期 2 个和 8 个采样点，比较能否还原。',
  'd-gate':'写出异或门的真值表，再用与、或、非组合实现。',
  'd-seq':'给定四个输入位，画出 D 触发器每个上升沿后的输出。',
  'u-io':'分别画出轮询与中断读取按键的流程，说明等待时 CPU 在做什么。',
  'py-base':'写函数接收测量值列表，返回最大值、最小值和差值，并用三组数据验证。',
  'py-numpy':'用 NumPy 生成一组等距数据，画出平方曲线并标注坐标轴。',
  'p-expect':'比较两组均值相同、波动不同的数据，分别算出均值与方差。',
  'w-mech':'画简支梁受力图，用合力与力矩平衡求支座反力。'
};
export const dayMinutes=hours=>({'2-3':20,'4-6':40,'8+':65}[hours]||25);
export function prepare(events,watch,state,today,names){
  const {done={},later={},early={},main={}}=state.prep||{};
  const routes=[];
  const seen=new Set();
  for(const event of events){
    const id=event.follow||event.id;
    if(!watch.has(id)||seen.has(id))continue;
    seen.add(id);
    const forecast=event.type==='forecast';
    const start=forecast&&!early[id]?event.prep:today;
    const target=event.type==='published'?null:event.date;
    const code=id.replace(/-\d{4}$/,'');
    const topic=Object.hasOwn(paths,code)?code:['mcm','cumcm'].includes(code)?'model':/英语竞赛/.test(event.title)?'english':'other';
    const [units,...steps]=paths[topic];
    const route={id,event,topic,start,target,tasks:[],skipped:[],units:units.split(' ').filter(Boolean)};
    function add(key,title,action,unit,from=start){
      route.tasks.push({key,title,action,unit,from,completed:done[key]?.day,delay:later[key]});
    }
    add(id+(forecast?':orient':':verify'),forecast?'读往届题目或申报说明':'核对当期通知',
      forecast?'从往届原文找出一项交付物和一条参赛条件，记下今年需要重新确认的地方。':'核对申请对象、报名入口和截止时刻，把最早需要行动的日期记下来。',null,today);
    for(const unit of route.units){
      const level=state.units?.[unit], name=names[unit]?.name||unit;
      if(level==='done'){route.skipped.push(name);continue}
      if(level!=='doing'&&!state.done?.includes('learn:'+unit)){
        add('read:'+unit,'入门 · '+name,'打开站内讲解，读完第一步后合上资料，用自己的话写出它解决的问题和一个例子。',unit);
      }
      add('try:'+unit,'练习 · '+name,drills[unit],unit);
    }
    steps.forEach((s,i)=>add(id+':step:'+i,['明确目标','动手验证','整理成果'][i],s));
    routes.push(route);
  }
  routes.sort((a,b)=>(a.target||today).localeCompare(b.target||today));
  const budget=dayMinutes(state.profile?.hours);
  const used=Object.values(done).filter(x=>x.day===today).length*10;
  const scheduled=new Map();
  const days=[];
  // Reserve time for the existing course. A shared exercise counts once for all projects.
  for(let i=0;i<400;i++){
    const day=shift(today,i);
    const spent=i?0:used+(main[today]||0);
    const remaining=Math.max(0,budget-spent);
    const reserve=state.hasMain?Math.floor(budget/2):0;
    let slots=Math.floor(Math.max(0,remaining-Math.max(0,reserve-(i?0:main[today]||0)))/10);
    const tasks=[];
    for(const route of routes){
      const step=route.tasks.find(t=>!t.completed&&!scheduled.has(t.key));
      if(!slots||!step||step.from>day||step.delay>day)continue;
      if(route.tasks.some(t=>scheduled.get(t.key)===day||t.completed===day))continue;
      scheduled.set(step.key,day);
      tasks.push({...step,route});
      slots--;
    }
    if(i<7)days.push({day,tasks,core:state.hasMain?remaining-tasks.length*10:0});
    if(routes.every(r=>r.tasks.every(t=>t.completed||scheduled.has(t.key))))break;
  }
  for(const r of routes){
    for(const t of r.tasks)t.day=scheduled.get(t.key);
    r.late=!!r.target&&r.tasks.some(t=>t.day>r.target);
  }
  return {routes,days,budget,used,main:main[today]||0};
}
