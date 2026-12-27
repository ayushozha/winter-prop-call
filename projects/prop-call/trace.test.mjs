import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {byTrial,delta,status,ready,median} from './logic.mjs'
const read=name=>JSON.parse(readFileSync(new URL('./data/'+name+'.json',import.meta.url)))
const {runs}=read('runs'),spans=read('spans'),book=read('inventory')
test('bookings include both endpoints and respect repair status',()=>{
 const r=book.find(r=>r.id==='U-17')
 assert.equal(status(r,'2026-12-28'),'Held')
 assert.equal(status(r,'2026-12-29'),'Available')
 assert.equal(status(r,'2026-12-30'),'Held')
 assert.equal(status(book[2],'2026-12-24'),'Repair')
 assert.deepEqual(ready(book,'2026-12-29').map(r=>r.id),['U-05','U-17'])
 assert.deepEqual(ready(book,'2026-12-30').map(r=>r.id),['U-04','U-05','U-08','U-16','U-20'])
})
test('all eight runs match the measured spans, trace identity and reference stock',()=>{
 assert.equal(runs.length,8);assert.equal(spans.length,40)
 assert.equal(new Set(runs.map(r=>r.trace)).size,8)
 for(const r of runs){
  const t=spans.filter(x=>x.trace===r.trace),calls=t.filter(x=>x.op==='gen_ai.chat')
  const agent=t.find(x=>x.op==='gen_ai.invoke_agent')
  assert.equal(t.length,5);assert.equal(calls.length,2)
  assert.equal(t.find(x=>x.op==='task').trial,r.trial)
  assert.equal(agent.variant,r.variant)
  assert.equal(agent.input,r.input)
  assert.equal(agent.output,r.output)
  assert.equal(t.find(x=>x.op==='gen_ai.execute_tool').rows,r.steps[1].rows)
  assert.equal(calls.reduce((s,x)=>s+x.input,0),r.input)
  assert.equal(calls.reduce((s,x)=>s+x.output,0),r.output)
  assert.equal(r.exact,r.ids.join(',')===ready(book,'2026-12-29').map(r=>r.id).join(','))
 }
})
test('stable summary independent of which variant ran first',()=>{
 const {full,filtered,saving}=delta(runs)
 assert.equal(median([1,7,2]),2)
 assert.equal(full.ms,6332.5);assert.equal(filtered.ms,5355.5)
 assert.equal(full.right,0);assert.equal(filtered.right,4)
 assert.equal(Math.round(saving*100),67)
 for(const t of [1,2,3,4])assert.deepEqual(byTrial(runs,t).map(r=>r.input),[2178,725])
})
