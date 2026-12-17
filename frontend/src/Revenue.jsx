import React, {useEffect, useState} from 'react'
import {ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronDown, Pencil, Plus, ReceiptText, RefreshCw, Trash2, Trophy, Wallet} from 'lucide-react'
import {indiaDay, money, parseAmount, shiftDay} from '../../shared/billing'
import {Dialog, ErrorText} from './ui'
import './revenue.css'

const dayFormat = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const format = date => dayFormat.format(new Date(date+'T00:00:00Z'))
const rangeLabel = ({from,to}) => from===to ? format(from) : format(from)+' – '+format(to)
const presets = ['Today','Yesterday','Last 7 days']
function rangeFor(mode,today) {
  const to = mode==='Yesterday' ? shiftDay(today,-1) : today
  return {mode,from:mode==='Last 7 days'?shiftDay(today,-6):to,to}
}

function Dates({range,today,close,apply}) {
  const [from,setFrom]=useState(range.from)
  const [to,setTo]=useState(range.to)
  return <Dialog title="Custom dates" close={close}>
    <form onSubmit={e=>{e.preventDefault();apply({mode:'Custom',from,to})}}>
      <label>From<input type="date" required value={from} max={today} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To<input type="date" required value={to} max={today} onChange={e=>setTo(e.target.value)}/></label>
      {from && to && from>to && <ErrorText error="The end date must be on or after the start date."/>}
      <footer><button type="button" className="secondary" onClick={close}>Cancel</button>
        <button type="submit" className="primary" disabled={!from||!to||from>to}>Apply dates</button></footer>
    </form>
  </Dialog>
}

function ExpenseEditor({entry,today,close,request,saved}) {
  const [token]=useState(()=>crypto.randomUUID())
  const [remove,setRemove]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(e) {
    e.preventDefault()
    if(busy)return
    const form=new FormData(e.currentTarget)
    const amount=parseAmount(form.get('amount'))
    if(!remove&&!amount)return setError('Enter a positive amount with up to two decimal places.')
    setBusy(true)
    try {
      const data=await request('/expenses'+(entry.id?'/'+entry.id:''),remove?'DELETE':entry.id?'PUT':'POST',
        remove?{}:{token,day:form.get('day'),description:form.get('description'),amount})
      saved(data.day,remove?'Expense removed':entry.id?'Expense updated':'Expense added')
    } catch(err) {setError(err.message);setBusy(false)}
  }
  return <Dialog title={remove?'Remove expense?':entry.id?'Edit expense':'Add expense'} close={busy?null:close}>
    <form onSubmit={submit} onChange={()=>setError('')}>
      {remove ? <p>Remove <strong>{entry.description}</strong> for {money(entry.amount)} on {format(entry.day)}?</p> : <>
        <label>Description<input name="description" required maxLength="100" defaultValue={entry.description} placeholder="e.g. Milk, vegetables, wages"/></label>
        <label>Amount (₹)<input name="amount" required inputMode="decimal" defaultValue={entry.id?entry.amount/100:''} placeholder="0.00"/></label>
        <label>Expense date<input type="date" name="day" required max={today} defaultValue={entry.day}/></label>
      </>}
      {error && <ErrorText error={error}/>}
      <footer>
        {entry.id&&!remove && <button type="button" className="link danger" disabled={busy} onClick={()=>{setRemove(true);setError('')}}><Trash2/>Remove</button>}
        <button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary" type="submit" disabled={busy}>{busy?'Saving…':remove?'Remove expense':entry.id?'Save changes':'Save expense'}</button>
      </footer>
    </form>
  </Dialog>
}

function Summary({data}) {
  const {totals,expenses,leaders}=data
  return <div className="metrics">
    <div className="metric income"><span><ArrowDownLeft/>Income</span><strong>{money(totals.income)}</strong><small>{totals.bills} {totals.bills===1?'bill':'bills'} after discounts</small></div>
    <div className="metric spending"><span><ArrowUpRight/>Expenses</span><strong>{money(totals.expenses)}</strong><small>{expenses.length} {expenses.length===1?'entry':'entries'}</small></div>
    <div className="metric net"><span><Wallet/>Net income</span><strong className={totals.net<0?'loss':'gain'}>{money(totals.net)}</strong><small>Income minus expenses</small></div>
    <div className="metric popular"><span><Trophy/>Today’s best seller{leaders.length>1?'s':''}</span>
      <strong>{leaders.map(l=>l.name).join(', ')||'No sales yet'}</strong>
      <small>{leaders.length ? leaders[0].quantity+' sold'+(leaders.length>1?' each':'') : format(data.today)}</small>
    </div>
  </div>
}

function Daily({data}) {
  const [limit,setLimit]=useState(31)
  const rows=[]
  let date=data.to
  while(date>=data.from && rows.length<limit) {
    rows.push(data.days[date]||{day:date,bills:0,income:0,expenses:0,net:0})
    date=shiftDay(date,-1)
  }
  return <section className="ledger daily">
    <h2>Daily breakdown</h2>
    <div className="ledger-scroll">
      <table><thead><tr><th>Date</th><th>Bills</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.day}>
          <td>{format(row.day)}</td><td>{row.bills}</td><td>{money(row.income)}</td><td>{money(row.expenses)}</td>
          <td className={row.net<0?'loss':row.net>0?'gain':''}><b>{money(row.net)}</b></td>
        </tr>)}</tbody>
      </table>
    </div>
    {date>=data.from && <button className="link more-days" onClick={()=>setLimit(limit+31)}>Show earlier days<ChevronDown/></button>}
  </section>
}

function Expenses({entries,edit,add}) {
  return <section className="ledger expenses">
    <h2>Expenses <small>{entries.length}</small></h2>
    {!entries.length ? <div className="no-expenses"><ReceiptText/><p>No expenses for these dates</p>
      <button className="link" onClick={add}><Plus/>Add an expense</button></div> :
      <div className="entries">{entries.map(e=><button className="expense-row" key={e.id} onClick={()=>edit(e)} aria-label={'Edit '+e.description+' '+money(e.amount)}>
        <span className="description"><strong>{e.description}</strong><small>{format(e.day)}</small></span>
        <b>{money(e.amount)}</b><Pencil/>
      </button>)}</div>}
  </section>
}

export function Revenue({request,notify}) {
  const [today,setToday]=useState(indiaDay)
  const [range,setRange]=useState(()=>rangeFor('Today',today))
  const [modal,setModal]=useState(null)
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [version,setVersion]=useState(0)
  function refresh(){setVersion(v=>v+1)}
  useEffect(()=>{
    const timer=setInterval(()=>setToday(indiaDay()),15000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    let active=true
    const current=range.mode==='Custom'?range:rangeFor(range.mode,today)
    setError('')
    setData(null)
    request('/revenue?from='+current.from+'&to='+current.to)
      .then(result=>{if(active)setData(result)})
      .catch(err=>{if(active)setError(err.message)})
    return ()=>{active=false}
  },[range,today,version,request])
  const current=range.mode==='Custom'?range:rangeFor(range.mode,today)
  const close=()=>setModal(null)
  const add=()=>setModal({entry:{day:current.to}})
  function saved(day,message) {
    close()
    notify(message)
    if(day<current.from||day>current.to) setRange(day===today?rangeFor('Today',today):{mode:'Custom',from:day,to:day})
    else refresh()
  }
  return <section className="revenue">
    <div className="report-heading">
      <div><h1>Revenue</h1><p>{rangeLabel(current)}</p></div>
      <button className="primary" onClick={add}><Plus/>Add expense</button>
    </div>
    <div className="report-tools">
      <div className="periods">{presets.map(mode=><button key={mode} aria-pressed={range.mode===mode} onClick={()=>setRange(rangeFor(mode,today))}>{mode}</button>)}
        <button aria-pressed={range.mode==='Custom'} onClick={()=>setModal({dates:true})}><CalendarDays/>Custom dates</button>
      </div>
      <button className="icon" title="Refresh report" aria-label="Refresh report" onClick={refresh}><RefreshCw/></button>
    </div>
    {error ? <div className="loading"><ErrorText error={error}/><button className="secondary" onClick={refresh}>Retry</button></div> :
      data ? <>
        <Summary data={data}/>
        <div className="ledgers"><Daily data={data}/><Expenses entries={data.expenses} edit={entry=>setModal({entry})} add={add}/></div>
      </> : <div className="loading" role="status">Loading revenue…</div>}
    {modal?.dates && <Dates range={current} today={today} close={close} apply={dates=>{setRange(dates);close()}}/>}
    {modal?.entry && <ExpenseEditor entry={modal.entry} today={today} request={request} close={close} saved={saved}/>}
  </section>
}
