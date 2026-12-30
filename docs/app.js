import {config,owner} from './config.js'
import * as fb from './firebase.js'

const main=document.querySelector('main'), modal=document.querySelector('dialog')
const notice=document.querySelector('#notice')
const local=['localhost','127.0.0.1'].includes(location.hostname) && !config.apiKey
const uid=()=>crypto.randomUUID()
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const fit=s=>'<span class="fit"><bdi>'+escape(s)+'</bdi></span>'
const icons={
  menu:'M5 12h.01M12 12h.01M19 12h.01',
  edit:'M4 16 16.5 3.5a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
  check:'M3 12l6 6L21 5',
  undo:'M9 5l-6 6 6 6M4 11h10q7 0 7 8',
  play:'M5 3v18l15-9z'
}
function icon(id){
  return `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="${id==='menu'?4:2}" stroke-linecap="round" stroke-linejoin="round" fill="${id==='play'?'currentColor':'none'}"><path d="${icons[id]}"/></svg>`
}
function resize(){
  for(const el of document.querySelectorAll('.fit bdi')){
    const w=el.parentElement.clientWidth
    if(!w) continue
    el.style.transform='scaleX('+Math.min(1,w/(el.offsetWidth||1))+')'
  }
}
addEventListener('resize',resize)
let timer,state,view,ref,auth,unsubscribe,pending=false
function message(s){
  clearTimeout(timer)
  notice.textContent=s
  notice.hidden=false
  timer=setTimeout(()=>notice.hidden=true,4500)
}
function gate(title,body){
  main.innerHTML=`<section class="gate"><img src="icon-192.png" alt=""><h1>${title}</h1>${body}</section>`
}
function initial(days){
  const order=days.map((_,i)=>'d'+i)
  return {order,last:'d2',active:false,undo:null,...Object.fromEntries(days.map(({title,rows},i)=>
    [order[i],{title,edited:null,rows:rows.map(r=>({...r,id:uid(),checked:false}))}]))}
}
function receive(data){
  state=data
  if(!view) view=state.active?state.last:state.order[(state.order.indexOf(state.last)+1)%state.order.length]
  render()
}
function save(patch){
  if(local){
    localStorage.setItem('workout.preview',JSON.stringify({...state,...patch}))
  }else{
    pending=true
    fb.updateDoc(ref,patch).catch(()=>message('Save failed. Check Firebase access.'))
  }
  receive({...state,...patch})
}
function change(rows){
  const edited=Date.now()
  const patch={[view]:{...state[view],rows,edited}}
  if(state.undo && view===state.last) patch.undo={...state.undo,edited}
  save(patch)
}
function start(){
  const d=state[view]
  const undo={last:state.last,active:state.active,edited:d.edited,checked:d.rows.filter(r=>r.checked).map(r=>r.id)}
  save({last:view,active:true,undo,[view]:{...d,edited:Date.now(),rows:d.rows.map(r=>({...r,checked:false}))}})
}
function undoStart(){
  const {last,active,edited,checked}=state.undo
  const id=state.last,d=state[id]
  view=active?last:id
  save({last,active,undo:null,[id]:{...d,edited,rows:d.rows.map(r=>({...r,checked:checked.includes(r.id)}))}})
}
function render(){
  const d=state[view]
  const stamp=d.edited?new Date(d.edited).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'—'
  main.innerHTML=`<header><div class="bar"><img class="brand" src="icon-192.png" alt=""><h1>${escape(d.title)}</h1>
    <button class="primary" id="start">${icon('play')}Start</button>
    <button class="square" aria-label="Workout options" id="menu">${icon('menu')}</button></div>
    <nav>${state.order.map(id=>`<button data-tab="${id}" aria-pressed="${id===view}">${escape(state[id].title.replace('Upper','Up').replace('Lower','Low'))}${id===state.last?'<small>last</small>':''}</button>`).join('')}</nav>
    <div class="head grid"><span>Exercise</span><span>Weight</span><span>Reps×Sets</span><span>Rest</span><span>Flag</span><span>Edit</span></div></header>
    ${d.rows.map((r,i)=>`<div class="grid row ${r.checked?'done':''}">
      <button class="toggle" data-check="${i}" aria-pressed="${r.checked}"><span class="name">${r.checked?icon('check'):''}${fit(r.name)}</span>
      ${fit(r.weight)}${fit([r.reps,r.sets].filter(Boolean).join('×'))}${fit(r.rest)}</button>
      <button class="flag" data-flag="${i}" aria-label="Flag ${escape(r.name)} ${r.flag}"><span class="${r.flag?'marked':''}">${escape(r.flag)}</span></button>
      <button class="edit" data-edit="${i}" aria-label="Edit ${escape(r.name)}">${icon('edit')}</button></div>`).join('')}
    <footer>Last edited · ${stamp}${state.undo && state.last===view?`<button id="undo">${icon('undo')}Undo Start</button>`:''}</footer>`
  resize()
}
main.addEventListener('click',event=>{
  const btn=event.target.closest('button')
  if(!btn||!state)return
  const {tab,check,flag,edit}=btn.dataset
  if(tab){view=tab;render();window.scrollTo(0,0)}
  if(btn.id==='start') start()
  if(btn.id==='undo') undoStart()
  if(btn.id==='menu') menu()
  if(edit!=null) editor(state[view].rows[edit])
  if(check!=null||flag!=null){
    const rows=state[view].rows.slice(),i=check??flag,r={...rows[i]}
    if(check!=null) r.checked=!r.checked
    else r.flag=({'':'+','+':'++','++':''})[r.flag]
    rows[i]=r
    change(rows)
  }
})
function sheet(title,html){
  modal.innerHTML=`<div class="stack"><div class="line"><h2>${escape(title)}</h2><button class="square" id="close" aria-label="Close">✕</button></div>${html}</div>`
  modal.querySelector('#close').onclick=()=>modal.close()
  if(!modal.open) modal.showModal()
  resize()
}
function menu(){
  sheet('Workout options',`<button class="secondary" id="rows">Manage exercises</button>
    <button class="secondary" id="order">Workout order</button>
    <p>${local?'Local preview':!navigator.onLine?'Offline · Saved on this device':pending?'Sync pending':'Synced'}</p>`)
  modal.querySelector('#rows').onclick=()=>manage(false)
  modal.querySelector('#order').onclick=()=>manage(true)
}
function manage(order){
  const items=order?state.order:state[view].rows
  sheet(order?'Workout order':state[view].title,`<div class="list">${items.map((r,i)=>`
    <div class="line">${fit(order?state[r].title:r.name)}
    <button class="square" data-step="-1" aria-label="Move up" ${i===0?'disabled':''}>↑</button>
    <button class="square" data-step="1" aria-label="Move down" ${i===items.length-1?'disabled':''}>↓</button>
    ${order?'':'<button class="square danger" aria-label="Delete exercise">−</button>'}</div>`).join('')}</div>
    ${order?'':'<button class="secondary" id="add">+ Add exercise</button>'}
    <button class="primary" id="done">Done</button>`)
  modal.querySelectorAll('.list .line').forEach((line,i)=>{
    line.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      const next=items.slice()
      if(b.dataset.step){
        const j=i+Number(b.dataset.step)
        ;[next[i],next[j]]=[next[j],next[i]]
      }else{
        if(!confirm('Delete '+items[i].name+'?'))return
        next.splice(i,1)
      }
      if(order)save({order:next})
      else change(next)
      manage(order)
    }
  })
  if(!order)modal.querySelector('#add').onclick=()=>editor()
  modal.querySelector('#done').onclick=()=>modal.close()
}
function editor(row){
  const r=row??{id:uid(),checked:false,flag:''}
  const field=(key,label)=>`<label>${label}<input name="${key}" autocomplete="off" value="${escape(r[key]??'')}" ${key==='name'?'required':''}></label>`
  sheet(row?'Edit exercise':'Add exercise',`<form>
    ${field('name','Exercise')}
    <label>Weight<div class="line"><button type="button" class="secondary" data-step="-2.5">−</button>
    <input name="weight" autocomplete="off" value="${escape(r.weight??'')}">
    <button type="button" class="secondary" data-step="2.5">+</button></div></label>
    <div class="line">${field('reps','Reps')}${field('sets','Sets')}${field('rest','Rest (min)')}</div>
    <div class="actions"><button class="secondary" type="button" id="cancel">Cancel</button><button class="primary">Save</button></div></form>`)
  const form=modal.querySelector('form'),input=form.elements.weight
  const parse=()=>input.value.trim().match(/^(\d+(?:\.\d+)?|\.\d+)(\s*(?:lbs?|s)?)$/i)
  const steps=form.querySelectorAll('[data-step]')
  input.oninput=()=>steps.forEach(b=>b.disabled=!parse())
  input.oninput()
  steps.forEach(b=>b.onclick=()=>{
    const [,n,suffix]=parse()
    input.value=Number(Math.max(0,Number(n)+Number(b.dataset.step)).toFixed(5))+suffix
  })
  form.querySelector('#cancel').onclick=()=>modal.close()
  form.onsubmit=e=>{
    e.preventDefault()
    const fields=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
    if(!fields.name)return form.elements.name.focus()
    const rows=state[view].rows.slice()
    if(row){
      const i=rows.findIndex(x=>x.id===row.id)
      if(i<0)return modal.close()
      rows[i]={...rows[i],...fields}
    }else rows.push({...r,...fields})
    change(rows)
    modal.close()
  }
}
function login(){
  gate('Workout',`<form><label>Email<input type="email" autocomplete="username" required></label>
    <label>Password<input type="password" autocomplete="current-password" required></label>
    <button class="primary">Sign in</button></form>`)
  main.querySelector('form').onsubmit=async e=>{
    e.preventDefault()
    const [email,password,button]=e.target.elements
    button.disabled=true
    try{await fb.signInWithEmailAndPassword(auth,email.value.trim(),password.value)}
    catch{message('Check your email, password and connection.')}
    finally{button.disabled=false}
  }
}
function importRoutine(){
  if(main.querySelector('#seed'))return
  gate('Set up Workout','<p>Choose your private seed.json file once to load the routine.</p><input id="seed" type="file" accept=".json">')
  main.querySelector('#seed').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      const days=JSON.parse(await file.text())
      if(days.length!==4)throw Error()
      await fb.setDoc(ref,initial(days))
    }catch{message('Check the routine file and Firestore rules.')}
  }
}
async function boot(){
  if(!local && (!config.apiKey||!owner))return gate('Workout','<p>Complete Firebase setup in config.js first.</p>')
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js').catch(()=>message('Offline installation failed. Reopen online.'))
  }
  if(local){
    const cached=localStorage.getItem('workout.preview')
    const data=cached?JSON.parse(cached):initial(await (await fetch('../seed.json')).json())
    localStorage.setItem('workout.preview',JSON.stringify(data))
    receive(data)
    return
  }
  const app=fb.initializeApp(config)
  auth=fb.getAuth(app)
  const db=fb.initializeFirestore(app,{localCache:fb.persistentLocalCache({tabManager:fb.persistentMultipleTabManager()})})
  ref=fb.doc(db,'tracker/current')
  fb.onAuthStateChanged(auth,user=>{
    unsubscribe?.()
    state=view=null
    modal.close()
    if(!user)return login()
    if(user.uid!==owner){fb.signOut(auth);message('Use the owner account.');return}
    unsubscribe=fb.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      pending=snap.metadata.hasPendingWrites
      if(snap.exists())receive(snap.data())
      else if(!snap.metadata.fromCache)importRoutine()
      else gate('Workout','<p>Connect once to download your routine.</p>')
    },()=>gate('Workout','<p>Check your Firestore rules and owner UID, then reopen.</p>'))
  })
}
boot().catch(()=>gate('Workout','<p>Unable to open. Check configuration and device storage.</p>'))
