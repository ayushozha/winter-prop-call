import {byTrial,delta,ready,status} from './logic.mjs'
const $=q=>document.querySelector(q)
const load=async name=>{
 const r=await fetch('data/'+name+'.json')
 if(!r.ok)throw Error(name)
 return r.json()
}
const [data,book,spans]=await Promise.all(['runs','inventory','spans'].map(load))
const runs=data.runs,day='2026-12-29'
const fmt=n=>n.toLocaleString('en-US'), dur=n=>(n/1000).toFixed(2)+'s'
const labels=['Unfiltered','Filtered'],times=Array.from(new Set(runs.map(r=>r.trial))).sort()
const trial=$('#trial')
for(const t of times)trial.add(new Option('Trial '+String(t).padStart(2,'0'),t))
let raf,pair,limit,playing=false
const graph=$('#graph'),report=$('#read'),split=$('#split')
function labelLink(tag){
 return '<a href="#inventory/'+tag+'">'+tag+'</a>'
}
function build(){
 stop()
 pair=byTrial(runs,Number(trial.value))
 limit=Math.ceil(Math.max(...pair.map(v=>v.ms))/1000)*1000
 const step=limit>=10000?3:2
 let ticks=''
 for(let i=0;i<=limit/1000;i+=step)ticks+='<span style="--left:'+i*100000/limit+'%">'+i+'s</span>'
 graph.innerHTML='<div class="measure"><div></div><div class="axis">'+ticks+'</div></div>'+
 pair.map((r,i)=>{
  return '<div class="lane '+r.variant+'"><strong>'+labels[i]+' run</strong><div class="rail">'+
   '<div class="bar" style="--w:'+r.ms*100/limit+'%"><i class="cut" style="--t:'+100*r.steps[0].ms/r.ms+'%"></i></div>'+
   '</div><time>'+dur(r.ms)+'</time></div>'
 }).join('')
 report.innerHTML='Input tokens &nbsp; <b class="negative">'+fmt(pair[0].input)+'</b> &nbsp;→&nbsp; <b class="positive">'+fmt(pair[1].input)+'</b> &nbsp; · &nbsp; '+Math.round(100*(1-pair[1].input/pair[0].input))+'% fewer'
 $('#returns').innerHTML=pair.map((r,i)=>{
  const chosen=r.ids.map(tag=>labelLink(tag)+' &nbsp; '+status(book.find(x=>x.id===tag),day))
  const tool=r.steps[1]
  return '<article><span class="mono">'+labels[i]+' &nbsp; / &nbsp; '+tool.rows+' rows</span>'+
   '<h3>'+chosen.join(' &nbsp;·&nbsp; ')+'</h3><p class="'+(r.exact?'positive':'negative')+'">'+(r.exact?'Both tags are available.':'U-01 is already booked.')+'</p>'+
   '<p class="answer"></p></article>'
 }).join('')
 document.querySelectorAll('.answer').forEach((el,i)=>el.textContent=pair[i].answer)
 split.innerHTML=pair.map((r,i)=>{
  const [q,lookup,a]=r.steps
  const tool=spans.find(s=>s.trace===r.trace&&s.op==='gen_ai.execute_tool')
  const rows=[['Call 1',fmt(q.input),fmt(q.output),dur(q.ms)],['Lookup',lookup.rows+' rows',fmt(lookup.bytes)+' B',tool.duration_ms.toFixed(2)+'ms'],['Call 2',fmt(a.input),fmt(a.output),dur(a.ms)]]
  return '<article><h3>'+labels[i]+'</h3><table><thead><tr><th>Step</th><th>Input</th><th>Output</th><th>Elapsed</th></tr></thead><tbody>'+rows.map(t=>'<tr><td>'+t.join('</td><td>')+'</td></tr>').join('')+'</tbody></table>'+
   '<p class="note">Model rows count tokens. Lookup shows matches returned, payload bytes and the Sentry span duration.</p><a class="note" href="#evidence/'+r.trace+'">Trace '+r.trace.slice(0,12)+' ↗</a></article>'
 }).join('')
}
function stop(){
 playing=false;cancelAnimationFrame(raf)
 $('#play').textContent='▶  Replay both runs'
 document.querySelectorAll('.bar').forEach(b=>b.style.clipPath='none')
}
function replay(){
 if(playing){build();return}
 playing=true;$('#play').textContent='■  End replay'
 const bars=document.querySelectorAll('.bar')
 const start=performance.now(),ticks=matchMedia('(prefers-reduced-motion: reduce)').matches
 let before=''
 const animate=now=>{
  let pos=Math.min((now-start)/8000,1)*limit
  const lines=pair.map((r,i)=>{
   let q=Math.min(1,pos/r.ms)
   if(ticks)q=Math.floor(q*8)/8
   bars[i].style.clipPath='inset(0 '+(100*(1-q))+'% 0 0)'
   return labels[i]+' · '+(pos>=r.ms?r.ids.join(' and '):pos>=r.steps[0].ms?'Reading '+r.steps[1].rows+' rows':'Choosing lookup')
  }).join('     /     ')
  if(lines!==before)report.textContent=before=lines
  if(pos<limit)raf=requestAnimationFrame(animate)
  else stop()
 }
 raf=requestAnimationFrame(animate)
}
$('#play').onclick=replay
trial.onchange=build
$('#details').onclick=()=>{
 split.hidden=!split.hidden
 $('#details').textContent=split.hidden?'Inspect model calls ↓':'Hide model calls ↑'
 $('#details').setAttribute('aria-expanded',String(!split.hidden))
 if(!split.hidden)split.scrollIntoView({block:'nearest'})
}
const date=$('#date'),find=$('#find'),filter=$('#condition')
function ledger(){
 const valid=date.value&&date.validity.valid
 const rows=book.filter(r=>[r.id,r.color+' '+r.item,r.shelf].some(v=>v.toLowerCase().includes(find.value.toLowerCase().trim()))&&(!filter.value||status(r,date.value)===filter.value))
 $('#inventory-count').textContent=valid?rows.length+' of '+book.length+' props shown · '+ready(book,date.value).length+' green umbrellas available':'Choose a date from 24 Dec 2026 through 2 Jan 2027.'
 $('#stock').innerHTML=valid?rows.map(r=>{
  const state=status(r,date.value)
  return '<tr><td><b>'+r.id+'</b></td><td>'+r.color+' '+r.item+'</td><td class="'+(state==='Available'?'positive':'negative')+'">'+state+'</td><td>'+r.shelf+'</td><td>'+(r.holds.map(pair=>pair.map(s=>s.slice(5)).join(' to ')).join(' / ')||'—')+'</td></tr>'
 }).join(''):''
}
for(const q of [date,find,filter])q.oninput=ledger
$('#only').onclick=()=>{find.value='green umbrella';filter.value='Available';ledger()}
$('#reset').onclick=()=>{date.value=day;find.value='';filter.value='';ledger()}
const summary=delta(runs)
$('#digest').textContent='The filtered run picked both available tags in '+summary.filtered.right+' of '+times.length+' trials. The unfiltered run succeeded in '+summary.full.right+'. Median elapsed time was '+dur(summary.full.ms)+' before and '+dur(summary.filtered.ms)+' after. Each pair used the same question.'
$('#trials').innerHTML=runs.map(r=>'<tr><td>'+r.trial+'</td><td>'+labels[Number(r.variant==='filtered')]+'</td><td>'+fmt(r.input)+'</td><td>'+r.output+'</td><td>'+dur(r.ms)+'</td><td class="'+(r.exact?'positive':'negative')+'">'+r.ids.join(', ')+'</td><td><button class="trace" data-id="'+r.trace+'">'+r.trace.slice(0,12)+'</button></td></tr>').join('')
$('#panels').innerHTML=[['baseline','Unfiltered response, 1,901 input tokens on call two.'],['compact','Filtered response, 448 input tokens on call two.'],['before','Before filtering, 24 rows returned.'],['after','After filtering, two rows returned.']].map(([name,caption])=>'<figure><a href="assets/'+name+'.png" target="_blank" rel="noopener"><img loading="lazy" src="assets/'+name+'.png" alt="Sentry trace. '+caption+'"></a><figcaption>Trial 1 · '+caption+'</figcaption></figure>').join('')
const list=document.createElement('div')
list.className='sheet'
$('#panels').before(list)
function showTrace(id){
 const r=runs.find(r=>r.trace===id)
 if(!r)return
 list.innerHTML='<h3>Trial '+r.trial+' · '+labels[Number(r.variant==='filtered')]+'</h3><p class="note">'+id+'</p><table><thead><tr><th>Span</th><th>Duration</th><th>Input</th><th>Output</th><th>Rows</th></tr></thead><tbody>'+spans.filter(x=>x.trace===id).map(s=>'<tr><td>'+s.op+'</td><td>'+fmt(s.duration_ms)+' ms</td><td>'+(s.input||'—')+'</td><td>'+(s.output||'—')+'</td><td>'+(s.rows||'—')+'</td></tr>').join('')+'</tbody></table><p class="note">The agent span includes both model calls. Summing parents and children double-counts tokens. Rows reflect the exported span records.</p>'
 list.scrollIntoView({block:'center'})
}
document.querySelectorAll('.trace').forEach(b=>b.onclick=()=>showTrace(b.dataset.id))
function route(){
 const [target,id]=location.hash.slice(1).split('/')
 const section=['inventory','evidence'].includes(target)?target:'replay'
 if(playing)build()
 for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==section
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+section)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 window.scrollTo(0,0)
 if(section==='inventory'){find.value=book.some(v=>v.id===id)?id:'';date.value=day;filter.value='';ledger()}
 if(section==='evidence'){list.replaceChildren();showTrace(id)}
}
window.addEventListener('hashchange',route)
build();route()
