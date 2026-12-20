import {storageKey,migrate} from './goals.js';
import {snapshot} from './snapshot.js';

const active=storageKey+'.active';
let account=null;
export const currentKey=()=>account?storageKey+'.user.'+account.owner:storageKey;
const summary=s=>Object.keys(s.goals).length+' 个目标 · '+Object.keys(s.prep.done||{}).length+' 步准备 · '+Object.keys(s.units).length+' 个知识点';
const blank=()=>migrate({getItem:()=>null},[]);
const read=k=>JSON.parse(localStorage.getItem(k)||'null');
async function request(path,body,owner){
  const data=body&&JSON.stringify(body);
  if(data&&new Blob([data]).size>524288)throw Error('档案超过 512 KB，未上传。本机数据仍保留。');
  const response=await fetch('/api/'+path,{
    method:body?(path==='home-progress'?'PUT':'POST'):'GET',
    headers:{'Content-Type':'application/json',...(owner?{'X-Home-Owner':owner}:{})},
    body:data,cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  const result=await response.json();
  if(!response.ok||!result.ok)throw Error(result.reason||'请求失败，请重试');
  return result;
}

export async function openProfile(all){
  if(localStorage.getItem(active)){
    try{
      const {user}=await request('me');
      if(user?.owner&&user.owner===localStorage.getItem(active))account=user;
      else localStorage.removeItem(active);
    }catch{window.offlineProfile=true}
  }
  return account?(read(currentKey())||blank()):migrate(localStorage,all);
}
export function sessionChanged(event){
  return event.key===active||event.key===null;
}
export function mountAccount(el,s){
  const esc=window.esc;
  const key=currentKey(),owner=account?.owner;
  const sync=s._sync||{revision:0};
  const dirty=()=>JSON.stringify(snapshot(s))!==(sync.base||JSON.stringify(snapshot(blank())));
  const commands=(id,label)=>'<button type="button" class="smallbtn" data-account="'+id+'">'+label+'</button>';
  const notice='<p role="status" class="sync-status"></p>';
  el.innerHTML='<h2>账号与同步</h2>'+(account?
    '<strong>'+esc(account.email)+'</strong><p>'+summary(s)+'</p>'+
    '<p>'+(sync.revision?'上次同步 · '+esc(new Date(sync.at).toLocaleString('zh-CN'))+' · 版本 '+sync.revision:'尚未同步')+
    (dirty()&&sync.revision?' · 本机有改动':'')+'</p>'+
    '<p>手动同步偏好、目标与备注、知识进度、实践成果、测验及日报已读。草稿仅留本机。旧版进度独立保存。</p>'+
    '<label class="allow"><input type="checkbox" id="approve-sync">同意将上述内容保存到本地测试服务器'+(account.consented?'':'，并开启账号的学习进度与反馈存储')+'</label>'+
    '<div class="barline">'+commands('sync','同步一次')+commands('pull','查看服务端版本')+'</div>'+
    notice+'<div class="sync-choice"></div><details><summary>档案管理</summary><p>访客档案独立保留。退出后账号缓存仍在此浏览器，重新登录可用。</p>'+
    '<div class="barline">'+commands('import','复制访客档案到本账号')+
    (localStorage.getItem(key+'.backup')?commands('restore','恢复上一次本机备份'):'')+'</div>'+
    '<p><a href="study.html#account">反馈、撤回同意与删除账号 ↗</a></p></details>'+
    '<div class="barline">'+commands('logout','退出并返回访客')+'</div>':
    '<p>访客模式可使用所有学习功能。'+(window.offlineProfile?'账号暂时无法连接，当前显示独立访客档案。':'登录不会自动上传访客数据。')+'</p>'+
    '<form id="account-form"><label>邮箱<input name="email" type="email" autocomplete="username" maxlength="120" required></label>'+
    '<label>密码<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>'+
    '<div class="barline"><button class="primary" value="login">登录</button><button class="smallbtn" value="register">注册</button></div></form>'+
    '<p>仅本机预览，使用测试邮箱和独立测试密码即可。注册后可选择是否同步。</p>'+notice);
  const status=el.querySelector('.sync-status');
  let remote,busy=false;
  async function run(fn){
    if(busy)return;
    busy=true;
    status.textContent='正在处理…';
    try{await fn()}catch(e){status.textContent=e.message||'暂时无法连接，数据仍在本机。'}
    finally{busy=false}
  }
  function unchanged(){
    if(!el.isConnected||currentKey()!==key||localStorage.getItem(active)!==owner)
      throw Error('档案发生变化，请刷新后重试。');
  }
  function commit(next,backup=false){
    unchanged();
    if(backup)localStorage.setItem(key+'.backup',JSON.stringify(s));
    localStorage.setItem(key,JSON.stringify(next));
    location.reload();
  }
  function applyRemote(){
    const next=snapshot(remote.data);
    next.prep.drafts=s.prep.drafts||{};
    next._sync={revision:remote.revision,at:remote.updated_at,base:JSON.stringify(snapshot(next))};
    commit(next,true);
  }
  async function upload(revision){
    unchanged();
    if(!el.querySelector('#approve-sync').checked)throw Error('上传前请勾选同意。也可以只查看服务端。');
    const base=JSON.stringify(snapshot(s)),data=JSON.parse(base);
    if(!account.consented)await request('consent',{consented:true},owner);
    unchanged();
    const result=await request('home-progress',{data,revision,approved:true},owner);
    commit({...s,_sync:{revision:result.revision,at:result.updated_at,base}});
  }
  el.onsubmit=ev=>{
    ev.preventDefault();
    const path=ev.submitter?.value||'login';
    const form=ev.target;
    run(async()=>{
      const {email,password}=Object.fromEntries(new FormData(form));
      await request(path,{email,password,consented:false});
      form.reset();
      const {user}=await request('me');
      if(!user?.owner)throw Error('未能建立会话，请重试');
      localStorage.setItem(active,user.owner);
      location.reload();
    });
  };
  el.onclick=ev=>{
    const cmd=ev.target.dataset.account;
    if(!cmd)return;
    run(async()=>{
      unchanged();
      if(cmd==='logout'){
        await request('logout',{},owner);
        localStorage.removeItem(active);
        location.reload();return;
      }
      if(cmd==='restore'||cmd==='import'){
        const source=read(cmd==='restore'?key+'.backup':storageKey);
        if(!source)throw Error('未找到对应档案。');
        if(confirm('将用这份档案替换当前账号的本机内容，并备份当前内容。不会上传。\n'+summary(source))){
          const next=snapshot(source);
          next.prep.drafts=source.prep.drafts||{};
          commit({...next,_sync:sync},true);
        }else status.textContent='已取消';
        return;
      }
      if(cmd==='download'){applyRemote();return}
      if(cmd==='replace'){
        if(!confirm('使用本机档案覆盖服务端版本 '+remote.revision+'？其他设备以后会收到这一版。')){
          status.textContent='已取消';return;
        }
        localStorage.setItem(key+'.backup',JSON.stringify(remote.data));
        return upload(remote.revision);
      }
      el.querySelector('.sync-choice').innerHTML='';
      remote=await request('home-progress',null,owner);
      unchanged();
      const changed=remote.revision!==sync.revision;
      if(cmd==='sync'){
        if(!changed&&sync.revision&&!dirty()){status.textContent='两端已一致';return}
        if(!changed)return upload(sync.revision);
        if(remote.data&&(!localStorage.getItem(key)||!dirty()))return applyRemote();
      }
      if(!remote.data){status.textContent='服务端还没有新版档案。';return}
      const conflict=changed&&dirty()&&sync.revision>0;
      status.textContent=(conflict?'两端均有改动，尚未覆盖。':'')+'服务端版本 '+remote.revision+' · '+new Date(remote.updated_at).toLocaleString('zh-CN')+' · '+summary(remote.data);
      el.querySelector('.sync-choice').innerHTML='<p>替换前会保留一份本机备份。</p><div class="barline">'+commands('download','使用服务端版本')+
        (changed&&dirty()?commands('replace','用本机版覆盖服务端'):'')+'</div>';
    });
  };
}
