export function status(row,day){
 if(row.condition!=='ready')return 'Repair'
 if(row.holds.some(([first,last])=>first<=day&&day<=last))return 'Held'
 return 'Available'
}
export function ready(rows,day){
 return rows.filter(row=>row.item==='umbrella'&&row.color==='green'&&status(row,day)==='Available')
}
export const byTrial=(runs,n)=>['full','filtered'].map(key=>runs.find(row=>row.trial===n&&row.variant===key))
export function median(a){
 const v=[...a].sort((x,y)=>x-y)
 const p=Math.floor(v.length/2)
 return v.length%2?v[p]:(v[p-1]+v[p])/2
}
export function delta(runs){
 const types=['full','filtered'].map(key=>{
  const rows=runs.filter(r=>r.variant===key)
  return {ms:median(rows.map(v=>v.ms)),tokens:median(rows.map(v=>v.input)),right:rows.filter(v=>v.exact).length}
 })
 return {full:types[0],filtered:types[1],saving:1-types[1].tokens/types[0].tokens}
}
