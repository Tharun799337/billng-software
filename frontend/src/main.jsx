import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {ChevronRight, Printer, ShoppingBasket} from 'lucide-react'
import '@fontsource-variable/dm-sans/index.css'
import './style.css'
import {Revenue} from './Revenue'
import {Cart, Header, Menu, CustomerMenu, MenuQrDialog, Editor, PlatePicker, DiscountEditor, HistoryPage, Receipt, Dialog, ErrorText, units, count, pages} from './ui'
import {total, money, lineKey, servings, billTotals} from '../../shared/billing.js'
import {shopName} from '../../shared/brand.js'

const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function request(path, method='GET', body) {
  let res
  try {
    res = await fetch(apiBase + '/api' + path, {
      method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    })
  } catch {
    throw new Error('Connection lost. Retry the same action when connected.')
  }
  const result = await res.json()
  if (!res.ok) throw Object.assign(new Error(result.error),{status:res.status})
  return result
}

const emptyDraft = () => ({lines:[],payment:'Cash',token:crypto.randomUUID()})
const draftKey = 'vinayaka-draft-v1'
function readDraft(){
  try {
    const d=JSON.parse(sessionStorage.getItem(draftKey))
    if (d?.token && Array.isArray(d.lines)) return d
  } catch {}
  return emptyDraft()
}

function reconcile(draft, menu){
  let changed = false
  const lines = draft.lines.flatMap(line=>{
    const item=menu.find(i=>i.id===line.id)
    if(item?.available===false) changed=true
    const serving = item && servings(item)[line.plate==='half'?1:0]
    if (item?.available===false || !serving || serving.price!==line.price || serving.name!==line.name ||
        serving.plate!==line.plate || serving.pieces!==line.pieces) changed=true
    return serving&&item?.available!==false?[{...serving,qty:line.qty}]:[]
  })
  return changed ? {...draft, lines, token:crypto.randomUUID()} : draft
}

function App(){
  const [page,setPage]=useState(0)
  const [menu,setMenu]=useState(null)
  const [loadingError,setLoadingError]=useState('')
  const [draft,setDraft]=useState(readDraft)
  const [mobileCart,setMobileCart]=useState(false)
  const [modal,setModal]=useState(null)
  const [busy,setBusy]=useState(false)
  const [availabilityBusy,setAvailabilityBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const {lines,payment,discount}=draft
  const totals=billTotals(total(lines),discount)
  const n=count(lines)

  function update(d) {
    if (!d.lines.length && d.discount) d={...d,discount:null}
    setDraft(d)
    try {sessionStorage.setItem(draftKey,JSON.stringify(d))} catch {}
  }
  function applyDiscount(next) {
    update({...draft,discount:next,token:crypto.randomUUID()})
    setError('')
    setModal(null)
  }
  function sync(items) {
    setMenu(items)
    const next = reconcile(draft,items)
    if(next!==draft){
      update(next)
      setError('Menu changed. Check the updated bill before printing.')
    }
  }
  async function load(){
    setLoadingError('')
    try {sync(await request('/items'))}
    catch(e){setLoadingError(e.message)}
  }
  useEffect(()=>{load()},[])
  useEffect(()=>{
    if(window.location.hash!=='#menu')return
    let active=true
    const refresh=async()=>{
      try {const items=await request('/items');if(active){setMenu(items);setLoadingError('')}}
      catch(e){if(active)setLoadingError(e.message)}
    }
    const timer=setInterval(()=>{if(!document.hidden)refresh()},60000)
    window.addEventListener('focus',refresh)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),2400)
    return ()=>clearTimeout(timer)
  },[notice])
  function navigate(i){
    if(busy)return
    setMobileCart(false)
    setPage(i)
    document.title=shopName+' · '+pages[i]
    window.scrollTo(0,0)
  }
  function change(item,delta){
    if(busy)return
    const existing=lines.find(l=>lineKey(l)===lineKey(item))
    if(delta>0 && existing?.qty>=999) return setNotice('Maximum quantity is 999')
    if(!existing && lines.length>=500) return setNotice('Maximum 500 different items per bill')
    const next = existing ? lines.map(l=>l===existing?{...l,qty:l.qty+delta}:l).filter(l=>l.qty>0) : [...lines,{...item,qty:1}]
    update({...draft,lines:next,token:crypto.randomUUID()})
    setError('')
  }
  function add(item) {
    if (busy) return
    if (item.fullPieces) setModal({choose:item})
    else change(servings(item)[0],1)
  }
  async function save(id,body){
    const item = await request('/items'+(id?'/'+id:''),!body?'DELETE':id?'PUT':'POST',body||{})
    const next = !body?menu.filter(i=>i.id!==id):id?menu.map(i=>i.id===id?item:i):[...menu,item]
    sync(next)
    setModal(null)
    setNotice(!body?'Item removed':id?'Item updated':'Item added')
  }
  async function toggleAvailability(item){
    if(availabilityBusy)return
    setAvailabilityBusy(true)
    try {
      const updated=await request('/items/'+item.id+'/availability','PATCH',{available:item.available===false})
      sync(menu.map(entry=>entry.id===updated.id?updated:entry))
      setNotice(updated.available?'Marked available':'Marked unavailable')
    } catch(e) {
      setNotice(e.message)
    } finally {
      setAvailabilityBusy(false)
    }
  }
  async function checkout(){
    if(!n||busy||modal||page!==0||!menu||totals.error)return
    setBusy(true)
    setError('')
    try {
      const bill = await request('/bills','POST',draft)
      flushSync(()=>{
        update(emptyDraft())
        setMobileCart(false)
        setModal({bill,saved:true})
        setBusy(false)
      })
      window.print()
    } catch(e){
      if(e.status===409) await load()
      setError(e.message)
      setBusy(false)
    }
  }
  useEffect(()=>{
    function key(e){
      if(e.key==='F9' && !e.repeat){e.preventDefault(); checkout()}
      if(e.key==='Escape' && !modal) setMobileCart(false)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  const close=()=>setModal(null)
  if(window.location.hash==='#menu'){
    document.title=shopName+' · Menu'
    return <CustomerMenu menu={menu} error={loadingError} retry={load}/>
  }
  return <>
    <Header page={page} navigate={navigate}/>
    <main className={'wrap '+(page===0?'billing':'admin')}>
      {page===3 ? <Revenue request={request} notify={setNotice}/> :
        page===2 ? <HistoryPage request={request} view={bill=>setModal({bill})}/> :
        !menu ? <div className="loading">{loadingError?<><ErrorText error={loadingError}/><button className="secondary" onClick={load}>Retry</button></>:'Loading menu…'}</div> :
        <Menu key={page} manage={page===1} menu={menu} lines={lines} add={add} edit={item=>setModal({item})}
          openQr={()=>setModal({menuQr:true})} toggleAvailability={toggleAvailability} availabilityBusy={availabilityBusy}/>}
      {page===0 && <>
        <Cart open={mobileCart} close={()=>setMobileCart(false)} lines={lines} payment={payment} busy={busy}
          totals={totals} discount={discount} editDiscount={()=>setModal({discount:true})} removeDiscount={()=>applyDiscount(null)}
          pay={payment=>update({...draft,payment,token:crypto.randomUUID()})}
          clear={()=>setModal({clear:true})} change={change} checkout={checkout} error={error}/>
        <button className="mobile view-bill primary" onClick={()=>setMobileCart(true)}>
          <ShoppingBasket/>{units(n)} · {totals.error?'Check discount':money(totals.due)}<span>View Bill</span><ChevronRight/>
        </button>
      </>}
    </main>
    {notice && <div className="toast" role="status">{notice}</div>}
    {modal?.item && <Editor item={modal.item} close={close} save={save}/>}
    {modal?.discount && <DiscountEditor discount={discount} subtotal={totals.subtotal} close={close} apply={applyDiscount}/>}
    {modal?.menuQr && <MenuQrDialog close={close}/>}
    {modal?.choose && <PlatePicker item={modal.choose} close={close} select={line=>{change(line,1);close()}}/>}
    {modal?.clear && <Dialog title="Clear current bill?" close={close}>
      <p>This will remove all {units(n)} from the current bill.</p>
      <footer><button className="secondary" onClick={close}>Cancel</button>
        <button className="primary" onClick={()=>{update(emptyDraft());setError('');close();setMobileCart(false)}}>Clear bill</button></footer>
    </Dialog>}
    {modal?.bill && <>
      <Dialog title={modal.saved?'Bill saved':'Bill details'} close={close}>
        <Receipt bill={modal.bill}/>
        <footer><button className="secondary" onClick={()=>window.print()}><Printer/>Reprint</button>
          <button className="primary" onClick={close}>{modal.saved?'New Bill':'Done'}</button></footer>
      </Dialog>
      <div className="print-only"><Receipt bill={modal.bill}/></div>
    </>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)

