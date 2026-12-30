const $=id=>document.getElementById(id),on=(k,f)=>$(k).onclick=f,esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;'),fmt=x=>Number(x).toLocaleString('en-US')
const blob=(s,type='text/javascript')=>URL.createObjectURL(new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type}))
let db,c,items=[],page=0,ready=false,n=0
const q=async s=>(await c.query(s)).toArray().map(r=>r.toJSON())
const str=x=>"'"+x.replaceAll("'","''")+"'"
async function job(f){
 if(document.body.inert)return
 document.body.inert=true;$('status').textContent='计算中…';$('msg').textContent=''
 try{await f();$('status').textContent='●  DuckDB 本地运行'}
 catch(e){$('boot')?.remove();console.error(e);$('msg').textContent=e.message;$('status').textContent='请检查输入';$('modal').close()}
 finally{document.body.inert=false}
}
async function demo(){
 await c.query(`create or replace table v as select 'P'||(10000+i%10100) pid,'V'||(100000+i) vid,12+(i*23+39)%76 age,timestamp '2025-01-01 08:00:00'+i*interval 15 minute t,i idx from range(12000) r(i);
 create or replace table l as select vid, ['血肌酐','C 反应蛋白','血红蛋白'][j+1] test,
 t+(case when idx%(7+j*4)=0 then 90 else [-30,-4,10][k+1]+idx%8 end)*interval 1 hour ts,
 [62,3,110][j+1]+(idx*7+k*5)%37 val,['μmol/L','mg/L','g/L'][j+1] unit,idx*9+j*3+k num
 from v cross join range(3) a(j) cross join range(3) b(k)`)
 await setup('模拟数据')
}
async function setup(name){
 items=await q('select test,min(unit) u from l group by test order by min(num)')
 n=Number((await q('select count(*) n from v'))[0].n)
 $('source').textContent=name+'　'+fmt(n)+' 次住院　'+fmt((await q('select count(*) n from l'))[0].n)+' 条检验'
 $('windows').innerHTML=items.map((x,i)=>`<tr><td><b>${esc(x.test)}</b>　<small>${esc(x.u)}</small></td><td><input type=number value=${[-24,0,-48][i]??-24}></td><td><input type=number value=${[24,48,0][i]??24}></td><td><select>${['最近','最大','首次','末次','最小'].map((s,j)=>'<option '+(i%3===j?'selected':'')+'>'+s+'</option>').join('')}</select></td><td><input type=checkbox ${i<2?'checked':''}></td><td></td></tr>`).join('')
 $('search').value='';await run()
}
async function run(){
 ready=false
 const start=performance.now(),age=$('age').valueAsNumber
 if(!(age>=0&&age<=130))throw Error('检查年龄')
 let req=[],spec=[],cols=[]
 items.forEach((x,i)=>{
 const [a,b,m,r]=$('windows').rows[i].querySelectorAll('input,select')
 if(!(a.valueAsNumber<=b.valueAsNumber&&a.valueAsNumber>=-8760&&b.valueAsNumber<=8760))throw Error('检查时间窗')
 spec.push('('+[i,str(x.test),+a.value,+b.value,m.selectedIndex].join(',')+')')
 if(r.checked)req.push('x'+i+' is not null')
 cols.push('max(val) filter(where id='+i+') x'+i+',max(num) filter(where id='+i+') r'+i)
 })
 const filter='WHERE h BETWEEN lo AND hi\nQUALIFY row_number() OVER (\n  PARTITION BY vid, test\n  ORDER BY priority, ts, num\n) = 1'
 await c.query(`create or replace temp table events as
 with spec(id,test,lo,hi,mode) as (values ${spec}),
 timed as (select l.*,id,lo,hi,mode,epoch(ts-t)/3600 h from l join v using(vid) join spec using(test))
 select *,case mode when 0 then abs(h) when 1 then -val when 2 then h when 3 then -h else val end priority from timed;
 create or replace temp table chosen as select * from events ${filter};
 create or replace table result as
 with wide as (select vid,${cols} from chosen group by vid),
 ranked as (select *,row_number() over(partition by pid,age>=${age} order by t,idx) rn from v)
 select *,case when age<${age} then 0 when ${$('first').checked} and rn>1 then 1 when ${$('need').checked} and not (${req.join(' and ')||'true'}) then 2 else 3 end stage
 from ranked left join wide using(vid)`)
 const counts=[n,...(await q('select count(*) n from result where stage>=1 union all select count(*) from result where stage>=2 union all select count(*) from result where stage=3')).map(x=>Number(x.n))]
 const cov=(await q('select '+items.map((_,i)=>'count(x'+i+') k'+i)+' from result'))[0]
 items.forEach((_,i)=>{
 const cell=$('windows').rows[i].cells[5]
 cell.textContent=(100*Number(cov['k'+i])/n).toFixed(1)+'%'
 cell.style.setProperty('--val',cell.textContent)
})
 $('ratio').textContent='纳入率 '+(100*counts[3]/n).toFixed(1)+'%'
 $('total').textContent=fmt(counts[3])
 $('flow').innerHTML=counts.map((x,i)=>'<div class=bar>'+['全部住院','年龄达标','住院筛选后','最终纳入'][i]+'<div><i style="width:'+x/n*100+'%"></i></div><b>'+fmt(x)+'</b><small>'+(i?'−'+fmt(counts[i-1]-x):'—')+'</small></div>').join('')
 $('sql').textContent=filter;$('log').textContent='✓  '+fmt(counts[3])+' / '+fmt(n)+' visits   '+Math.round(performance.now()-start)+' ms'
 ready=true;$('save').disabled=false;$('stage').value='';await render(0)
}
const reasons=['年龄不足','重复住院','缺少指标','纳入']
async function render(p){
 const a=await q('select * from result where '+($('stage').value===''?'':'stage='+Number($('stage').value)+' and ')+'contains(vid,'+str($('search').value)+') order by idx limit 11 offset '+10*p)
 $('page').textContent='第 '+(p+1)+' 页';page=p;$('prev').disabled=!p;$('next').disabled=a.length<11
 $('rows').innerHTML='<tr><th>住院号</th><th>年龄</th>'+items.map(x=>'<th>'+esc(x.test)+'</th>').join('')+'<th>结果</th></tr>'+a.slice(0,10).map((r,i)=>'<tr><td><button data-i='+i+'>'+esc(r.vid)+'</button></td><td>'+r.age+'</td>'+items.map((_,j)=>'<td>'+esc(r['x'+j])+'</td>').join('')+'<td>'+reasons[r.stage]+'</td></tr>').join('')
 if(!a.length)$('rows').innerHTML+='<tr><td colspan=999>没有匹配的住院记录</td></tr>'
 on('rows',e=>{const r=a[e.target.dataset.i];if(r)job(async()=>{
 const rows=await q('select * from events where vid='+str(r.vid)+' order by id,ts')
 modal('<h2>'+esc(r.vid)+' · '+reasons[r.stage]+'</h2>'+rows.map(x=>'<p>'+esc(x.test)+'　'+(+x.h).toFixed(2)+' h　'+esc(x.val)+' '+esc(x.unit)+'　'+(r['r'+x.id]===x.num?'✓ 选中':x.h<x.lo||x.h>x.hi?'窗外':'窗内')+'</p>').join(''))
 })})
}
function modal(s){$('detail').innerHTML=s;$('modal').showModal()}
on('close',()=>$('modal').close())
on('prev',()=>job(()=>render(page-1)));on('next',()=>job(()=>render(page+1)));$('stage').onchange=$('search').onchange=()=>job(()=>render(0))
on('sample',()=>job(async()=>{$('age').value=18;$('need').checked=$('first').checked=true;await demo()}));on('run',()=>job(run))
for(const k of ['rules','windows'])$(k).oninput=()=>{ready=false;$('save').disabled=true;$('msg').textContent='规则已修改，请运行后查看新结果'}
on('save',()=>job(async()=>{
 if(!ready)throw Error('请先运行规则')
 const rows=await q('select * from result order by idx')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF',Papa.unparse([['患者编号','住院号','年龄',...items.flatMap(x=>[x.test+' '+x.u,'检验序号']),'结果'],...rows.map(r=>[r.pid,r.vid,r.age,...items.flatMap((_,i)=>[r['x'+i],String(r['r'+i]??'')]),reasons[r.stage]])],{escapeFormulae:true})]))
 a.download='队列审计.csv';a.click()
}))
await job(async()=>{
 const d=await import(blob('LIB'))
 const worker=new Worker(URL.createObjectURL(new Blob(["self.addEventListener('message',e=>{if(e.data.bytes){e.stopImmediatePropagation();self.fetch=async()=>new Response(e.data.bytes,{headers:{'Content-Type':'application/wasm'}})}},true);",atob('WORKER')],{type:'text/javascript'})))
 const packed=atob('WASM'), buffer=new Uint8Array(packed.length)
 for(let i=0;i<buffer.length;i++)buffer[i]=packed.charCodeAt(i)
 const bytes=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); worker.postMessage({bytes},[bytes]);db=new d.AsyncDuckDB(new d.VoidLogger(),worker)
 await db.instantiate('data:application/wasm;base64,');c=await db.connect();await demo();$('boot').remove()
})


const aliases=['患者编号|患者id|病人id|pid|patientid|subjectid','住院号|就诊号|住院编号|visitid|vid|hadmid','年龄|age|入院年龄','入院时间|入院日期|admittime|admissiontime','检验项目|项目名称|指标|test|item|检验名称','检验时间|采样时间|charttime|time|testtime','数值|结果|检验结果|value|valuenum','单位|unit|valueuom'].map(a=>a.split('|'))
const groups=[[0,1,2,3],[1,4,5,6,7]]
on('load',()=>{
 modal('<h2>自动字段映射</h2>仅用于模拟或获准脱敏的数据。CSV 或 XLSX 首表，编号用文本，时间用 YYYY-MM-DD HH:mm。<label>住院表 <input type=file id=v></label><label>检验表 <input type=file id=l></label><button id=match>识别表头</button><div id=columns></div>')
 on('match',()=>job(async()=>{
 const raw=await Promise.all(['v','l'].map(async k=>{
 const f=$(k).files[0]
 if(!f)throw Error('请选择两张表')
 if(/\.xlsx$/i.test(f.name)){
 const b=new ExcelJS.Workbook();await b.xlsx.load(await f.arrayBuffer())
 return b.worksheets[0].getSheetValues().slice(1).filter(Boolean).map(r=>Array.from(r.slice(1),v=>v instanceof Date?v.toISOString().slice(0,19).replace('T',' '):String(v??'')))
 }
 const parsed=Papa.parse(await f.text(),{skipEmptyLines:'greedy'})
 if(parsed.errors.length)throw Error('请检查 CSV 编码和分隔符')
 return parsed.data
 }))
 $('columns').innerHTML=groups.map((g,i)=>'<h3>'+['住院表','检验表'][i]+'</h3>'+g.map(k=>'<label>'+aliases[k][0]+'　<select id=m'+i+k+'><option value="">请选择</option>'+raw[i][0].map((x,j)=>'<option value="'+j+'" '+(aliases[k].includes(x.toLowerCase().replace(/[ _-]/g,''))?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>').join('')).join('')+'<button class=main id=confirm>确认映射并计算</button>'
 on('confirm',()=>job(async()=>{
 for(const [i,g] of groups.entries()){
 const cols=g.map(k=>$('m'+i+k).value)
 if(cols.includes('')||new Set(cols).size!==cols.length)throw Error('字段缺失或重复')
 const data=raw[i].slice(1).map((r,j)=>[...cols.map(k=>String(r[k]??'').trim()),j+1])
 if(!data.length||data.some(r=>r.includes('')))throw Error('请补全空字段')
 const name=i?'labs.csv':'visits.csv'
 await db.registerFileText(name,Papa.unparse([i?['vid','test','ts','val','unit','num']:['pid','vid','age','t','idx'],...data]))
 }
 await c.query("create or replace table vv as select pid,vid,age::double age,t::timestamp t,idx::int idx from read_csv('visits.csv',header=true,all_varchar=true);create or replace table ll as select vid,test,ts::timestamp ts,val::double val,unit,num::int num from read_csv('labs.csv',header=true,all_varchar=true)")
 if((await q("select 1 from vv where not(age between 0 and 130) or age<>floor(age) or not isfinite(t) union all select 1 from vv group by vid having count(*)>1 union all select 1 from ll anti join vv using(vid) union all select 1 from ll group by test having count(distinct unit)>1 union all select 1 from ll where not isfinite(val) or not isfinite(ts) limit 1")).length)throw Error('请检查年龄、住院号关联、数值及同项检验单位')
 await c.query('create or replace table v as from vv;create or replace table l as from ll')
 $('modal').close();await setup('本地双表')
 }))
 }))
})
