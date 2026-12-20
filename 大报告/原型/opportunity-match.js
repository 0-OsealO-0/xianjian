const topics=[
  [/超算|超级计算|计算机系统|操作系统|计算机网络|computing|systems\b/i,'sys','cs','co-cpu os-proc c-pointer cpp-build'],
  [/电子设计|嵌入式|电路|芯片|半导体|集成电路|FPGA|单片机|PLD/i,'ic','ee','e-law d-gate u-io c-flow c-pointer'],
  [/通信|网络协议|无线|通信网络/,'comm','ee','t-mod t-code t-channel net-tcp'],
  [/信号|音频|滤波/,'dsp','ee','s-fourier s-sample x-dft x-filter'],
  [/微波|电磁|天线/,'em','ee','m-wave w-em'],
  [/光电|光学|显示技术/,'opto','ee','w-optics'],
  [/机器学习|人工智能|大模型|智能体|智能信息|多模态|深度学习|神经网络|\bAI\b|LLM|language model|learning|agent/i,'ml ai4ee','cs ee','py-ml py-numpy l-vector p-rv'],
  [/医疗|医学|病理|pathology/i,'med','cross','py-ml py-data'],
  [/金融|风控/,'fin','cross','p-expect py-pandas'],
  [/教育技术|智慧教育/,'edu','cross','py-data'],
  [/智能制造|机器人|工程训练|智能车|电子装配/,'mfg','ee cross','u-io mt-sim'],
  [/图形|视觉|渲染|图像|vision/i,'gfx','cs','l-vector l-eigen'],
  [/程序设计|算法|软件开发/,'sys','cs','cpp-stl ds-tree ds-sort c-flow'],
  [/数学建模|数据分析/,'ml','cs','py-pandas mt-matrix g-integral']
];
export function match(row,state,keywords=''){
  const {dir,profile={},units={}}=state;
  const text=row.title+' '+row.kind;
  if(/^大[一二三四五]/.test(profile.grade)&&/【研究生】|博士新生|研究生项目/.test(text)){
    return {score:-1,reasons:['面向研究生，请核对资格']};
  }
  const reasons=[];
  let score=0;
  const hit=keywords.split(/[\s,，、；;]+/).filter(Boolean).find(k=>text.toLowerCase().includes(k.toLowerCase()));
  if(hit){score+=6;reasons.push('关注「'+hit+'」')}
  const relevant=topics.filter(([pattern])=>pattern.test(text));
  if(dir&&relevant.some(([,dirs])=>dirs.split(' ').includes(dir))){
    score+=5;reasons.push('direction');
  }else if(profile.major&&relevant.some(([,,majors])=>majors.split(' ').includes(profile.major))){
    score+=2;reasons.push('major');
  }
  const ids=[...new Set(relevant.flatMap(t=>t[3].split(' ')))];
  for(const status of ['done','doing']){
    const id=ids.find(id=>units[id]===status);
    if(id){score+=status==='done'?3:1;reasons.push({id,status})}
  }
  return {score,reasons};
}
