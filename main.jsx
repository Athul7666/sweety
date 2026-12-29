import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Droplet,Plus,LogOut,ArrowUpRight,ArrowDownRight,Activity,ListChecks,Sunrise,Coffee,Sun,Moon,ChevronLeft,ChevronRight,Pencil,Trash2,X,CalendarDays} from 'lucide-react'
import './style.css'
const slots=['Morning (fasting)','After breakfast','After lunch','After dinner']
const icons=[Sunrise,Coffee,Sun,Moon]
const today=()=>new Date().toISOString().slice(0,10)
const format=date=>new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
async function api(path,method='GET',body){
 const response=await fetch('/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(response.status===204)return
 const data=await response.json()
 if(!response.ok){
 if(response.status===401&&path.startsWith('readings'))location.reload()
 throw Error(data.error)
 }
 return data
}
function Logo(){return <strong className="logo"><Droplet size={34} fill="currentColor"/>Sweety</strong>}
function Auth({setUser}){
 const [signup,toggle]=useState(false),[error,warn]=useState(''),[busy,setBusy]=useState(false)
 async function submit(e){
 e.preventDefault()
 setBusy(true)
 try{setUser(await api(signup?'register':'login','POST',Object.fromEntries(new FormData(e.target))))}
 catch(e){warn(e.message)}finally{setBusy(false)}
 }
 return <main className="auth"><form onSubmit={submit}><Logo/><h1>{signup?'Create your account':'Welcome back'}</h1><p>{signup?'Start logging your blood glucose readings.':'Sign in to your blood glucose tracker.'}</p>
 {signup&&<label>Name<input required name="name"/></label>}
 <label>Email<input required type="email" name="email"/></label>
 <label>Password<input required type="password" name="password" placeholder="At least 8 characters"/></label>
 <p role="alert">{error}</p><button disabled={busy} className="primary">{signup?'Create account':'Sign in'}</button>
 <footer>{signup?'Already registered?':'New to Sweety?'} <button type="button" onClick={()=>{warn('');toggle(!signup)}}>{signup?'Sign in':'Sign up'}</button></footer></form></main>
}
function Editor({item,close,done}){
 const [error,warn]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{const dialog=document.querySelector('dialog');dialog.showModal();return ()=>dialog.close()},[])
 async function submit(e){
 e.preventDefault()
 const {date,slot,value}=Object.fromEntries(new FormData(e.target))
 setBusy(true)
 try{
 await api(item.id?'readings/'+item.id:'readings',item.remove?'DELETE':item.id?'PUT':'POST',item.remove?undefined:{date,slot:Number(slot),value:value.trim()?Number(value):null})
 done(date||item.date)
 }catch(e){warn(e.message);setBusy(false)}
 }
 return <dialog onCancel={close}><form onSubmit={submit}><div className="row"><h2>{item.remove?'Delete':item.id?'Edit':'Add'} reading</h2><button type="button" aria-label="Close" onClick={close}><X/></button></div>
 {item.remove?<p>Delete {slots[item.slot]} ({item.value} mg/dl) on {format(item.date)}?</p>:<>
 <label>Date<input type="date" name="date" defaultValue={item.date}/></label>
 <label>Time slot<select name="slot" defaultValue={item.slot}>{slots.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label>
 <label>Glucose (mg/dl)<input name="value" inputMode="numeric" defaultValue={item.value} placeholder="Enter a whole number"/></label></>}
 <p role="alert">{error}</p><div className="actions"><button type="button" onClick={close}>Cancel</button><button className={item.remove?'danger':'primary'} disabled={busy}>{item.remove?'Delete':'Save reading'}</button></div></form></dialog>
}
function Log({data,daily,edit}){
 const entries=daily?slots.map((_,slot)=>data.rows.find(r=>r.slot===slot)||{slot,date:data.bounds[0]}):[...data.rows].reverse()
 return <section><div className="row"><h2>Reading log</h2>{daily&&<small>{data.count} of 4</small>}</div>
 <div className="scroll">{entries.map(r=>{
 const Icon=icons[r.slot]
 return <div className="entry" key={r.id||'empty'+r.slot}><span className={'circle c'+r.slot}><Icon/></span><div className="grow">{slots[r.slot]}{!daily&&<small>{format(r.date)}</small>}</div>
 {r.id?<><b>{r.value} <small>mg/dl</small></b><button aria-label={'Edit '+slots[r.slot]} onClick={()=>edit(r)}><Pencil/></button><button aria-label={'Delete '+slots[r.slot]} onClick={()=>edit({...r,remove:true})}><Trash2/></button></>:<button className="add" onClick={()=>edit(r)}><Plus/> Add</button>}</div>
 })}</div></section>
}
function Dashboard({user,setUser}){
 const [date,setDate]=useState(today),[range,setRange]=useState('daily'),[data,setData]=useState(),[item,edit]=useState(),[version,refresh]=useState(0),[error,warn]=useState('')
 const daily=range==='daily'
 useEffect(()=>{
 let active=true
 setData(null);warn('')
 api('readings?'+new URLSearchParams({date,range})).then(d=>{if(active)setData(d)}).catch(e=>{if(active)warn(e.message)})
 return ()=>{active=false}
 },[date,range,version])
 function move(n){setDate(new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10))}
 return <><header><div className="row wrap"><Logo/><div className="account"><span>{user.name[0].toUpperCase()}</span><b>{user.name}</b><button title="Sign out" onClick={async()=>{await api('logout','POST');setUser(null)}}><LogOut/></button></div></div></header>
 <main className="wrap"><div className="row title"><div><h1>Glucose overview</h1><p>Track your blood glucose readings and trends.</p></div>
 <button className="primary" onClick={()=>edit({date,slot:daily?Math.max(0,slots.findIndex((_,i)=>!data?.rows.some(r=>r.slot===i))):0})}><Plus/> Add reading</button></div>
 <div className="row controls"><nav>{Object.entries({daily:'Daily',mtd:'Month to date',monthly:'Previous month'}).map(([key,label])=><button key={key} aria-pressed={key===range} onClick={()=>setRange(key)}>{label}</button>)}</nav>
 <div className="date"><button aria-label="Previous day" onClick={()=>move(-1)}><ChevronLeft/></button><button className="pick" onClick={e=>e.currentTarget.querySelector('input').showPicker()}><CalendarDays/>{format(date)}<input type="date" aria-label="Selected date" value={date} max={today()} onChange={e=>{if(e.target.value&&e.target.value<=today())setDate(e.target.value)}}/></button><button aria-label="Next day" disabled={date>=today()} onClick={()=>move(1)}><ChevronRight/></button></div></div>
 {error&&<p role="alert">{error}</p>}
 {data&&<>{!daily&&<p>{data.bounds.map(format).join(' – ')}</p>}
 <div className="stats">{[['Average',Activity,data.average],['Highest',ArrowUpRight,data.highest],['Lowest',ArrowDownRight,data.lowest],['Readings',ListChecks,data.count]].map(([label,Icon,v],i)=><section key={label}><div className="label"><span className={'circle s'+i}><Icon/></span>{label}</div><strong>{v??'—'}</strong> <small>{i===3?(daily?'/ 4':'total'):'mg/dl'}</small></section>)}</div>
 <div className="panels"><section><h2>Glucose trend</h2>{data.count?<Trend data={data} daily={daily}/>:<div className="empty"><Droplet/><h3>No readings yet</h3>Add a reading to start tracking this period.</div>}</section>
 <Log data={data} daily={daily} edit={edit}/></div></>}
 {item&&<Editor item={item} close={()=>edit(null)} done={d=>{edit(null);if(!item.remove){setDate(d);setRange('daily')}refresh(version+1)}}/>}</main></>
}
function Trend({data}){return <p>{data.rows.map(r=>r.value).join(' · ')}</p>}
function App(){
 const [user,setUser]=useState()
 useEffect(()=>{api('me').then(setUser).catch(()=>setUser(null))},[])
 return user===undefined?null:user?<Dashboard user={user} setUser={setUser}/>:<Auth setUser={setUser}/>
}
createRoot(document.getElementById('root')).render(<App/>)
