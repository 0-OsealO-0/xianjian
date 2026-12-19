import {challenge} from './check-bank.js';
import {labs} from './practice.js';

const rubrics={
  electronics:[
    ['把系统拆成三段。传感器输出电压，采样器把它转成数字，显示模块再标注单位。','写出三段之间传递的数据和单位','指出一个可能产生错误读数的环节及检验办法'],
    ['先用可手算的数据验证函数。例如全为 4 时最大值和均值都应为 4。','给出八个输入、函数结果和手算结果','说明数组长度如何确定，为什么不能直接假设读数完整'],
    ['让同一段程序分别处理稳定输入和异常峰值，保持其他条件不变。','记录两组输入和两次输出的差异','提出一个改动，说明如何重测及可能损失什么信息']],
  embedded:[
    ['把按键电平和按键事件分开。持续按住时不应反复翻转。','列出初始状态和状态转移条件','举例说明长按和再次按下的区别'],
    ['每次采样都写一行，按输入、上次状态、输出的顺序跟踪。','列出五次输入及对应的灯状态','指出哪一次没有翻转并说明原因'],
    ['用相同的抖动序列比较两种算法，先定有效按键标准。','记录原始与消抖后的触发次数','解释一种可能被过滤掉的真实短按']],
  model:[
    ['把问题写成“选择哪些变量，让哪个指标最小”。例如选运输路线，让总里程最小。','列出目标、变量、单位和约束','写出一个能被数据推翻的假设'],
    ['先画散点图观察趋势。把坐标轴标题写成变量名和单位。','列出五组数值、坐标含义和图形趋势','指出一个异常点或说明如何检查异常'],
    ['只改变一个假设，其他条件不动。先记录基准值再计算差异。','给出基准、改动后的数值和差异','指出模型不能外推的一种情形']],
  structure:[
    ['先画整体受力图再拆节点。把支座限制的方向画清楚。','描述节点位置、载荷与支座类型','列出竖直力和力矩平衡检查'],
    ['对两张草图施加相同载荷，逐节点追踪力传到支座的路径。','指出唯一改变的杆件和两条受力路径','说明哪处可能由受拉转为受压及其依据'],
    ['区分杆件失稳、连接失效和整体变形，分别选择可观测量。','列出三个薄弱点及各自的验证量','说明观察到什么现象会否定原判断']],
  pld:[
    ['从 00 开始列出四个状态，再考虑使能为零时的保持。','列出四个当前状态及对应下一状态','说明溢出时和禁止计数时的行为'],
    ['按复位、使能、保持的优先级写时序块，使用非阻塞赋值。','摘录关键代码和有效时钟沿','说明复位和使能同时有效时的输出'],
    ['先手算波形再与仿真比较，尤其检查复位释放后的第一个沿。','列出六个时钟沿的输入与输出','记录实际与预期的对照，解释一次边界行为']],
  physics:[
    ['如研究摆长与周期，除摆长外还要控制初始摆角。','写出自变量、测量量与单位','指出两个控制变量和控制方法'],
    ['把原始读数与处理后的数值分栏保存，异常数据也保留。','记录五个带单位的读数及仪器分辨率','说明如何保持重复实验条件一致'],
    ['比较极差和均值。固定偏差不会因取平均自动消失。','给出均值、波动范围与计算过程','辨别一个系统偏差并提出校准方法']],
  experience:[
    ['从最近一次行为问起。用“上次怎么办”替代“你会不会用”。','匿名描述一次具体场景和原有做法','指出实际损失，区分观察与猜测'],
    ['给纸面原型标出操作入口、输入、结果三步。','描述三步操作和各步反馈','写出可观察的测试成功标准'],
    ['先让同学自己操作，避免边演示边验证。','记录一个真实卡点和修改前后差异','描述复测过程及仍未解决的问题']],
  srtp:[
    ['把宽泛兴趣缩到可观测的问题，例如比较两种算法在相同数据上的误差。','写出两个可测量的研究问题','选一个问题，说明变量和判断指标'],
    ['按研究对象、方法、结果拆分摘要，区分作者结论与自己的推断。','记录论文标题、方法和数据来源','指出一条结论及其适用边界'],
    ['把问题、已有工作、最小实验和所需支持浓缩成一页。','给出选题说明摘要和首个验证步骤','写出两个需要导师帮助判断的具体问题']],
  ruihua:[
    ['用条件、证明、状态三列逐条对照。往年条件只作参考。','列出一项条件及出处，不填个人隐私','指出一项需要按当年通知复核的要求'],
    ['按开具周期排序，先处理需要第三方提供的证明。','记录材料类型、有效期和获取方式','写明尚缺的证明和预计取得时间'],
    ['每段用一项具体经历支撑一个判断，材料编号与正文对应。','写出提纲和一处证据对应关系','列出当期仍需核对的提交要求']],
  english:[
    ['先区分参赛组别，再按分值和难度分配时间，留出复核时间。','写出组别、题型与分值依据','列出各部分限时并核算总时长'],
    ['先标出题干限定词，回到文中寻找能支持选项的句子。','写下实际用时和一题的原文依据','说明一个干扰项错在哪里'],
    ['遮住答案后重做，区分不认识单词与误判逻辑关系。','记录错因和重做时的推理过程','提出一条能在下次阅读中执行的策略']],
  other:[
    ['将申请资格和评选偏好分开，先核对强制条件。','列出硬性条件及出处','写出尚待确认的问题和核实渠道'],
    ['从最慢取得的材料向前倒排。','列出材料、负责人角色和时间','指出可能造成延误的环节'],
    ['按实际提交顺序模拟一次，检查文件类型和大小。','写下文件规范与核对结果','记录如何判断提交成功或尚缺什么']]
};
export function rubric(t,r){
  if(t.key.endsWith(':orient'))return ['先读往届通知里的对象、作品要求和时间表。把原文事实与今年的猜测分开。','指出原文段落、当时的参与条件和交付物','写出今年必须重新确认的事项与核实渠道'];
  if(t.key.endsWith(':verify'))return ['先找主办方和发布年份，再区分校内选拔、正式报名和材料提交等不同环节。','写明原文位置、报名对象和入口，未知项标待核实','列出各环节时限与下一步，未公布时注明查证方式'];
  if(t.unit)return ['先复述讲解，再关闭资料换个输入试做。','用自己的话说清这个知识点解决什么问题','写一个具体例子，说明输入、过程与预期结果'];
  return rubrics[r.topic][Number(t.key.split(':').at(-1))];
}
export function validEvidence(values){
  const clean=values.map(s=>s.normalize('NFKC').replace(/[\s\p{P}]/gu,''));
  return clean.length===2&&clean[0]!==clean[1]&&clean.every(s=>s.length>=6&&new Set(s).size>=4);
}
export function grade(key,n,answers,transfer=false){
  return challenge(key,n,transfer).qs.map((x,i)=>{
    const v=String(answers[i]??'').normalize('NFKC').trim();
    const exact=/^[01]{4}$/.test(x.value);
    return {...x,ok:exact?v===x.value:/^[+-]?\d+(\.\d+)?$/.test(v)&&Number(v)===Number(x.value)};
  });
}
export function canComplete(task,prep){
  if(task.key.startsWith('try:'))return !!prep.tests?.[task.key]?.passed;
  return validEvidence(prep.work?.[task.key]||[]);
}
export function record(previous,passed,now,errors=[]){
  const first=passed?(previous?.first??now):null;
  return {attempts:(previous?.attempts||0)+1,first,last:now,passed,errors,
    retained:passed&&now-first>=86400000};
}
export function readiness(route,prep,now){
  const checks=[...route.units.map(u=>'try:'+u),route.id+':case'];
  const evidence=route.tasks.filter(t=>!t.unit);
  const missing=evidence.filter(t=>!validEvidence(prep.work?.[t.key]||[]));
  const tested=checks.filter(k=>prep.tests?.[k]?.passed);
  const pending=checks.filter(k=>!prep.tests?.[k]?.retained);
  const due=pending.filter(k=>prep.tests?.[k]?.passed&&now-prep.tests[k].first>=86400000);
  const weak=checks.filter(k=>prep.tests?.[k]?.passed===false);
  const labNeeded=!!labs[route.topic]&&!prep.labs?.[route.id]?.passed;
  const status=weak.length?'发现待巩固项':tested.length<checks.length?'基础与应用尚未测完':labNeeded?'待通过'+labs[route.topic]:missing.length?'待补实践记录':pending.length?'待独立复测':'题测达标，建议进入实作复核';
  return {checks,missing,status,due,pending,labNeeded,total:evidence.length,tested:tested.length};
}
