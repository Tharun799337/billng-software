import React, {useEffect, useState, useRef} from 'react'
import {QRCodeSVG} from 'qrcode.react'
import {shopName, logoUrl} from '../../shared/brand.js'
import {Banknote, CalendarDays, BadgePercent, CheckCircle2, Clock3, Coffee, CookingPot, Grid2x2, ChartNoAxesCombined,
  History, ImagePlus, Minus, Pencil, Plus, Printer, QrCode, ReceiptText, Search, Soup, Trash2, Download, Copy,
  Utensils, UtensilsCrossed, X, ArrowLeft, ChevronRight, CircleAlert, Ellipsis} from 'lucide-react'
import {categories, money, parsePrice, parseAmount, billTotals, lineKey, servings, imageTypes, maxImageBytes} from '../../shared/billing.js'

const dateFormat = new Intl.DateTimeFormat('en-GB',{day:'numeric', month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
const timeFormat = new Intl.DateTimeFormat('en-US',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})
const date = d => dateFormat.format(new Date(d))
const time = d => timeFormat.format(new Date(d))
export const number = n => '#'+String(n).padStart(4,'0')
export const count = lines => lines.reduce((sum, l) => sum+l.qty,0)
export const units = n => n+' item'+(n===1?'':'s')
export const pages = ['Billing', 'Manage Menu', 'Bill History', 'Revenue']

function Clock() {
  const [now,setNow] = useState(Date.now)
  useEffect(()=>{
    const timer = setInterval(()=>setNow(Date.now()),10000)
    return ()=>clearInterval(timer)
  },[])
  return <div className="clock"><span><CalendarDays/>{date(now)}</span><span><Clock3/>{time(now)}</span></div>
}

function ShopBrand({receipt=false}) {
  const Title = receipt?'h2':'span'
  return <div className={receipt?'receipt-brand':'brand'}>
    <img src={logoUrl} alt="Lord Vinayaka" width="52" height="52"/>
    <div className="brand-copy">
      <Title>{shopName}</Title>
      <div className="tagline">Authentic <strong>Godavari-style tiffins</strong></div>
    </div>
  </div>
}

export function Header({page,navigate}) {
  return <header><div className="wrap head">
    <ShopBrand/>
    <nav>{[ReceiptText, UtensilsCrossed, History, ChartNoAxesCombined].map((Icon,i)=>
      <button key={i} aria-current={page===i?'page':undefined} onClick={()=>navigate(i)}><Icon/>{pages[i]}</button>
    )}</nav>
    <Clock/>
  </div></header>
}

function Dosa() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M3 12 16 4c4-2 8 6 4 9L7 21M5 11l3 2M8 16l12-8"/>
    <ellipse cx="5.4" cy="16.4" rx="3.2" ry="5" transform="rotate(-23 5.4 16.4)"/>
  </svg>
}
const categoryIcons = {'All Items': Grid2x2,Tiffins:CookingPot,Dosas:Dosa,Rice:Soup,Beverages:Coffee,Other:Ellipsis}

function imageSource(item) {
  if (item.imageKey) return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/images/' + item.imageKey
  return item.photo ? '/food/'+item.photo+'.webp' : null
}

export function Picture({item}) {
  const Icon = categoryIcons[item.category] || Utensils
  const src = imageSource(item)
  const [failed,setFailed] = useState(null)
  return src && failed!==src ? <img src={src} loading="lazy" alt="" draggable="false" onError={()=>setFailed(src)}/> : <span className="placeholder"><Icon/></span>
}

const plateLabel = line => line.plate === 'full' ? 'Full plate' : 'Half plate'
const lineName = line => line.plate ? line.name+' · '+plateLabel(line) : line.name
const pcs = n => n+(n===1?' pc':' pcs')
const pieceDetail = line => line.qty===1 ? pcs(line.pieces) : pcs(line.pieces)+' × '+line.qty+' = '+pcs(line.pieces*line.qty)

export function PlatePicker({item, close, select}) {
  return <Dialog title={item.name} close={close}>
    <p>Choose a plate size</p>
    {servings(item).map(line=><button className="plate-option" key={line.plate} onClick={()=>select(line)}>
      <span className="description"><strong>{plateLabel(line)}</strong><small>{pcs(line.pieces)}</small></span>
      <b>{money(line.price)}</b><span className="action"><Plus/></span>
    </button>)}
  </Dialog>
}

export function Menu({manage, menu, lines, add, edit, openQr, toggleAvailability, availabilityBusy}) {
  const [query,setQuery] = useState('')
  const [filter,setFilter] = useState('All Items')
  const search = useRef()
  const filters = ['All Items',...categories.filter(c=>menu.some(i=>i.category===c))]
  const active = filters.includes(filter)?filter:'All Items'
  const items = menu.filter(i=>(active==='All Items'||active===i.category) && i.name.toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(()=>{
    function focus(e) {
      if (e.key==='/' && !document.querySelector('dialog[open]') && !['INPUT','TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown',focus)
    return ()=>window.removeEventListener('keydown',focus)
  },[])
  return <section className="catalog">
    <div className="toolbar">
      <h1>{manage?'Manage Menu':'Food Menu'}</h1>
      <div className="search"><Search/><input type="search" placeholder="Search items..." aria-label="Search items" ref={search} value={query}
        onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
          if(e.key==='Enter' && items.length===1 && !manage){add(items[0]);search.current.select()}
        }}/>{!query && <kbd>/</kbd>}</div>
      {manage && <div className="toolbar-actions">
        <button className="secondary menu-qr-button" onClick={openQr}><QrCode/>Menu QR</button>
        <button className="primary" onClick={()=>edit({})}><Plus/>Add Item</button>
      </div>}
    </div>
    <div className="filters">{filters.map(c=>{
      const Icon = categoryIcons[c]
      return <button key={c} aria-pressed={active===c} onClick={()=>setFilter(c)}><Icon/>{c}</button>
    })}</div>
    {items.length === 0 && <div className="empty"><Search/><h3>{menu.length?'No matching items':'No items yet'}</h3>
      {menu.length ? <button className="link" onClick={()=>{setFilter('All Items');setQuery('')}}>Show all items</button> :
      <button className="link" onClick={()=>edit({})}>Add your first item</button>}</div>}
    <div className={manage?'edit-list':'food-grid'}>{items.map(item=>{
      const qty = count(lines.filter(l=>l.id===item.id))
      const price = item.fullPieces ? 'From '+money(Math.min(item.price,item.halfPrice)) : money(item.price)
      if(manage) return <div className="edit-row" key={item.id}>
        <button type="button" className="edit-entry" onClick={()=>edit(item)} aria-label={'Edit '+item.name}>
          <Picture item={item}/>
          <span className="description"><strong>{item.name}</strong><small>{item.category}</small></span>
          {item.fullPieces ? <span className="plate-prices"><b>Full {money(item.price)}</b><b>Half {money(item.halfPrice)}</b></span> : <b>{price}</b>}
          <span className="action"><Pencil/></span>
        </button>
        <button type="button" disabled={availabilityBusy} className={'availability-toggle '+(item.available===false?'unavailable':'available')}
          onClick={()=>toggleAvailability(item)}>{item.available===false?'Unavailable':'Available'}</button>
      </div>
      return <button type="button" key={item.id} className={'food'+(qty?' chosen':'')} disabled={item.available===false}
        onClick={()=>add(item)} aria-label={(item.available===false?'Unavailable ':'Add ')+item.name+' '+price}>
        <Picture item={item}/>
        {qty>0 && <span className="qty">{qty}</span>}
        <span className="description"><strong>{item.name}</strong>{item.available===false?<b className="unavailable-label">Unavailable</b>:<b>{price}</b>}</span>
        <span className="action"><Plus/></span>
      </button>
    })}</div>
  </section>
}

export function CustomerMenu({menu,error,retry}) {
  const [query,setQuery] = useState('')
  const [filter,setFilter] = useState('All Items')
  const filters = ['All Items',...categories.filter(c=>menu?.some(i=>i.category===c))]
  const active = filters.includes(filter)?filter:'All Items'
  const items = (menu||[]).filter(i=>(active==='All Items'||active===i.category) && i.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <header className="customer-header"><div className="wrap customer-head"><ShopBrand/></div></header>
    <main className="wrap customer-menu">
      <div className="toolbar customer-toolbar">
        <div><h1>Our Menu</h1><p>Freshly prepared tiffins, dosas and more.</p></div>
        <div className="customer-menu-actions">
          <label className="search"><Search/><input type="search" placeholder="Search menu..." aria-label="Search menu" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <button className="secondary" onClick={()=>window.print()}><Printer/>Print Menu</button>
        </div>
      </div>
      {menu && <div className="filters">{filters.map(c=>{
        const Icon = categoryIcons[c]
        return <button key={c} aria-pressed={active===c} onClick={()=>setFilter(c)}><Icon/>{c}</button>
      })}</div>}
      {error && <div className="customer-error"><p>{error}</p><button className="secondary" onClick={retry}>Retry</button></div>}
      {!menu && !error && <div className="loading">Loading menu…</div>}
      {menu && items.length===0 && <div className="empty"><Search/><h3>{menu.length?'No matching items':'Menu is being updated'}</h3></div>}
      {menu && items.length>0 && <div className="food-grid customer-food-grid">{items.map(item=>{
        const price = item.fullPieces ? 'From '+money(Math.min(item.price,item.halfPrice)) : money(item.price)
        return <article className="food customer-food" key={item.id}>
          <Picture item={item}/>
          <span className="description"><strong>{item.name}</strong><small>{item.category}</small>
            <span className={'availability-label '+(item.available===false?'unavailable':'available')}>{item.available===false?'Unavailable':'Available'}</span>
            {item.available!==false && <b>{price}</b>}
            {item.fullPieces && item.available!==false && <span className="customer-plate-prices"><b>Full {money(item.price)}</b><b>Half {money(item.halfPrice)}</b></span>}
          </span>
        </article>
      })}</div>}
      <p className="customer-updated">Prices and availability are from our current menu.</p>
    </main>
    {menu && <section className="menu-print-only">
      <ShopBrand/>
      <h1>Menu</h1>
      <div className="menu-print-list">{menu.map(item=>{
        const price=item.fullPieces?'Full '+money(item.price)+' / Half '+money(item.halfPrice):money(item.price)
        return <article className="menu-print-item" key={item.id}>
          <div><strong>{item.name}</strong><small>{item.category}</small><small className={item.available===false?'unavailable-label':'available-label'}>{item.available===false?'Unavailable':'Available'}</small></div>
          <span className={item.available===false?'unavailable-label':''}>{item.available===false?'Unavailable':price}</span>
        </article>
      })}</div>
    </section>}
  </>
}

export function MenuQrDialog({close}) {
  const qrRef = useRef(null)
  const [copied,setCopied] = useState(false)
  const base = (import.meta.env.VITE_PUBLIC_MENU_URL || 'https://billng-software-frontend.onrender.com').replace(/\/+$/,'')
  const url = base+'/#menu'
  const local = ['localhost','127.0.0.1','0.0.0.0'].includes(new URL(base).hostname)
  function download() {
    const svg=qrRef.current?.querySelector('svg')
    if(!svg)return
    const copy=svg.cloneNode(true)
    copy.setAttribute('xmlns','http://www.w3.org/2000/svg')
    copy.setAttribute('width','1024')
    copy.setAttribute('height','1024')
    const file=new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'})
    const link=document.createElement('a')
    const objectUrl=URL.createObjectURL(file)
    link.href=objectUrl
    link.download='vinayaka-tiffins-menu-qr.svg'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(objectUrl),1000)
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(()=>setCopied(false),1800)
    } catch {}
  }
  return <Dialog title="Menu QR code" close={close}>
    <div className="menu-qr-dialog">
      <p>Customers scan this code to see your current menu.</p>
      <div className="menu-qr-code" ref={qrRef}><QRCodeSVG value={url} size={252} level="M" title={shopName+' menu'}/></div>
      <code className="menu-qr-url">{url}</code>
      {local && <p className="menu-qr-warning">This address only works on this computer. Open Manage Menu from your public website to make a QR customers can scan.</p>}
    </div>
    <footer className="menu-qr-actions">
      <button className="secondary" onClick={copyLink}><Copy/>{copied?'Copied':'Copy link'}</button>
      <button className="primary" onClick={download}><Download/>Download QR</button>
    </footer>
  </Dialog>
}

function Basket() {
  return <svg className="basket" viewBox="0 0 164 132" fill="none" aria-hidden="true">
    <circle cx="82" cy="65" r="57" fill="#fff4eb"/>
    <ellipse cx="83" cy="109" rx="46" ry="4.5" fill="#ffe5d2"/>
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 48h9m-4.5-4.5v9M134 86h10m-5-5v10M116 20h8m-4-4v8" stroke="#ffbb89" strokeWidth="2.5"/>
      <path d="M45 63h74l-8 35q-1 6-8 6H61q-7 0-8-6z" fill="#ffdbc1" stroke="#f58c4c" strokeWidth="3"/>
      <rect x="39" y="54" width="86" height="11" rx="5" fill="#fff" stroke="#f58c4c" strokeWidth="3"/>
      <path d="m55 55 17-24m37 24L92 31" stroke="#f58c4c" strokeWidth="8"/>
      <path d="m55 55 17-24m37 24L92 31" stroke="#fff6ee" strokeWidth="3"/>
      <path d="m65 76 2 16m15-16v16m17-16-2 16" stroke="#f58c4c" strokeWidth="4"/>
    </g>
    <circle cx="142" cy="44" r="3" fill="#ffd8b8"/><circle cx="25" cy="87" r="3" fill="#ffd8b8"/>
  </svg>
}

const discountLabel = d => d.kind==='percent' ? 'Discount ('+d.value/100+'%)' : 'Discount'

export function DiscountEditor({discount,subtotal,close,apply}) {
  const [kind,setKind] = useState(discount?.kind ?? 'amount')
  const [text,setText] = useState(discount ? String(discount.value/100) : '')
  const field = useRef()
  const next = {kind,value:parseAmount(text)}
  const preview = billTotals(subtotal,next)
  function choose(option) {
    setKind(option)
    field.current.select()
  }
  return <Dialog title={discount?'Edit discount':'Add discount'} close={close}>
    <form onSubmit={e=>{e.preventDefault();if(!preview.error)apply(next)}}>
      <div className="payment discount-type">
        <button type="button" aria-pressed={kind==='amount'} onClick={()=>choose('amount')}>₹ Amount</button>
        <button type="button" aria-pressed={kind==='percent'} onClick={()=>choose('percent')}>% Percentage</button>
      </div>
      <label>{kind==='amount'?'Discount amount (₹)':'Discount percentage (%)'}
        <input ref={field} value={text} required inputMode="decimal" placeholder={kind==='amount'?'e.g. 20':'e.g. 10'}
          onFocus={e=>e.target.select()} onChange={e=>setText(e.target.value)}/>
      </label>
      {text && preview.error && <ErrorText error={preview.error}/>}
      <div className="discount-preview" aria-live="polite">
        <div className="breakdown"><span>Subtotal</span><span>{money(subtotal)}</span></div>
        <div className="breakdown"><span>Discount</span><span>−{money(preview.amount ?? 0)}</span></div>
        <div className="breakdown"><strong>Total</strong><strong>{money(preview.due ?? subtotal)}</strong></div>
      </div>
      <footer>
        <button type="button" className="secondary" onClick={close}>Cancel</button>
        <button type="submit" className="primary" disabled={Boolean(preview.error)}>Apply discount</button>
      </footer>
    </form>
  </Dialog>
}

export function Cart({open, close, lines, payment, pay, clear, change, checkout, busy, error, totals, discount, editDiscount, removeDiscount}) {
  const n = count(lines)
  return <aside className={'cart'+(open?' open':'')} aria-label="Current Bill">
    <div className="cart-top">
      <button className="mobile icon" aria-label="Back to menu" onClick={close}><ArrowLeft/></button>
      <h2><ReceiptText/>Current Bill</h2>
      <button className="clear" disabled={!n||busy} onClick={clear}><Trash2/>Clear</button>
    </div>
    <div className="cart-body">
      {!n && <div className="empty"><Basket/><h3>Your bill is empty</h3><p>Tap an item to add it to the bill</p></div>}
      {lines.map(l=><div className="line" key={lineKey(l)}>
        <span className="description"><strong>{lineName(l)}</strong>
          {l.plate && <small className="pieces">{pieceDetail(l)}</small>}
          <small>{money(l.price)} each</small></span>
        <div className="stepper">
          <button disabled={busy} aria-label={'Decrease '+lineName(l)} onClick={()=>change(l,-1)}><Minus/></button>
          <b>{l.qty}</b>
          <button disabled={busy||l.qty>=999} aria-label={'Increase '+lineName(l)} onClick={()=>change(l,1)}><Plus/></button>
        </div>
        <b>{money(l.price*l.qty)}</b>
        <button className="icon" aria-label={'Remove '+lineName(l)} disabled={busy} onClick={()=>change(l,-l.qty)}><X/></button>
      </div>)}
    </div>
    <div className="summary">
      {n>0 && <div className="discount-block">
        {discount && <div className="breakdown"><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>}
        <div className="discount-controls">
          <button className="discount-edit" disabled={busy} onClick={editDiscount} aria-label={discount?'Edit discount':'Add discount'}>
            <BadgePercent/>{discount?<>{discountLabel(discount)}<Pencil/></>:'Add discount'}
          </button>
          {discount && <>
            <b>{totals.error?'—':'−'+money(totals.amount)}</b>
            <button className="icon" disabled={busy} aria-label="Remove discount" title="Remove discount" onClick={removeDiscount}><X/></button>
          </>}
        </div>
        {totals.error && <ErrorText error={totals.error}/>}
      </div>}
      <div className="total"><strong>Total{n>0 && <small> ({units(n)})</small>}</strong><strong aria-live="polite">{totals.error?'—':money(totals.due)}</strong></div>
      <div className="payment">{['Cash','UPI'].map((p,i)=>
        <button key={p} disabled={busy} aria-pressed={payment===p} onClick={()=>pay(p)}>{i===0?<Banknote/>:<QrCode/>}{p}{payment===p&&<CheckCircle2 className="tick"/>}</button>)}</div>
      {error && <ErrorText error={error}/>}
      <button className="primary print" disabled={!n||busy||Boolean(totals.error)} onClick={checkout}><Printer/>{busy?'Saving…':'Print Bill'}<kbd>F9</kbd></button>
    </div>
  </aside>
}

export function ErrorText({error}) {
  return <div className="error" role="alert"><CircleAlert/>{error}</div>
}

export function Dialog({title,close,children}) {
  const ref = useRef()
  useEffect(()=>{
    const el=ref.current
    el.showModal()
    el.querySelector('input')?.focus()
    return ()=>el.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close?.()}}>
    <div className="dialog-title"><h2>{title}</h2><button className="icon" disabled={!close} onClick={close} aria-label="Close"><X/></button></div>
    {children}
  </dialog>
}

async function readPhoto(file) {
  if (!imageTypes.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.')
  if (file.size>maxImageBytes) throw new Error('Choose an image up to 8 MB.')
  const data = await new Promise((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload = ()=>resolve(reader.result)
    reader.onerror = ()=>reject(new Error('Could not read this file. Choose another photo.'))
    reader.readAsDataURL(file)
  })
  const preview = new Image()
  preview.src = data
  try { await preview.decode() }
  catch { throw new Error('Could not open this image. Choose another photo.') }
  if (preview.naturalWidth*preview.naturalHeight>40000000) throw new Error('Choose a photo up to 40 megapixels.')
  return data
}

export function Editor({item, close, save}) {
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [remove,setRemove] = useState(false)
  const [category,setCategory] = useState(item.category ?? 'Tiffins')
  const [byPlate,setByPlate] = useState(Boolean(item.fullPieces))
  const [image,setImage] = useState(undefined)
  const [reading,setReading] = useState(false)
  const fileInput = useRef(null)
  const preview = image===undefined ? imageSource(item) : image
  const plates = category==='Tiffins' && byPlate
  async function choosePhoto(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    setError('')
    setReading(true)
    try { setImage(await readPhoto(file)) }
    catch(err) { setError(err.message) }
    finally { setReading(false) }
  }
  async function submit(e) {
    e.preventDefault()
    if (busy || reading) return
    const form = new FormData(e.target)
    const price = parsePrice(form.get('price'))
    const body = {name:form.get('name'),price,category,image}
    if (!remove && plates) {
      body.fullPieces = Number(form.get('fullPieces'))
      body.halfPieces = Number(form.get('halfPieces'))
      body.halfPrice = parsePrice(form.get('halfPrice'))
      if(body.halfPieces>=body.fullPieces) return setError('A half plate must have fewer pieces than a full plate.')
    }
    if(!remove && (!price || (plates && !body.halfPrice))) return setError('Enter a price from ₹0.01 to ₹99,999.99 with up to two decimal places.')
    setBusy(true)
    try {
      await save(item.id,remove?null:body)
    } catch(err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return <Dialog title={remove?'Remove item?':item.id?'Edit Item':'Add Item'} close={busy?null:close}>
    <form onSubmit={submit} onChange={()=>setError('')}>
      {remove ? <p>Remove <strong>{item.name}</strong> from the menu and current bill? Saved bills will stay the same.</p> : <>
        <label>Item name<input name="name" required maxLength="60" placeholder="e.g. Ghee Dosa" defaultValue={item.name}/></label>
        <label>Category<select name="category" value={category} onChange={e=>{setCategory(e.target.value);setError('')}}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
        {category==='Tiffins' && <label className="plate-toggle">
          <input type="checkbox" checked={byPlate} onChange={e=>{setByPlate(e.target.checked);setError('')}}/>
          Sell full and half plates
        </label>}
        <div className={plates?'plate-fields':''}>
          <label>{plates?'Full plate price':'Price'} (₹)<input name="price" required inputMode="decimal" placeholder="0.00" defaultValue={item.id?item.price/100:''} onFocus={e=>e.target.select()}/></label>
          {plates && <>
            <label>Full plate pieces<input name="fullPieces" type="number" inputMode="numeric" min="2" max="999" required placeholder="e.g. 4" defaultValue={item.fullPieces ?? ''}/></label>
            <label>Half plate price (₹)<input name="halfPrice" required inputMode="decimal" placeholder="0.00" defaultValue={item.halfPrice?item.halfPrice/100:''} onFocus={e=>e.target.select()}/></label>
            <label>Half plate pieces<input name="halfPieces" type="number" inputMode="numeric" min="1" max="998" required placeholder="e.g. 2" defaultValue={item.halfPieces ?? ''}/></label>
          </>}
        </div>
        <div className="photo-field">
          <div>Item image <small>(optional)</small></div>
          <input type="file" aria-label="Item image" hidden ref={fileInput} accept={imageTypes.join(',')} onChange={choosePhoto}/>
          <div className="photo-row">
            <button type="button" className="photo-button" disabled={busy||reading} onClick={()=>fileInput.current.click()}>
              {preview ? <img src={preview} alt="Item preview"/> : <span className="photo-icon"><ImagePlus/></span>}
              <span className="description">{reading?'Reading…':preview?'Replace image':'Upload image'}
                <small>JPG, PNG or WebP · Up to 8 MB</small>
              </span>
            </button>
            {preview && <button type="button" className="icon" title="Remove image" aria-label="Remove image" disabled={busy||reading} onClick={()=>{setImage(null);setError('')}}><X/></button>}
          </div>
        </div>
      </>}
      {error && <ErrorText error={error}/>}
      <footer>
        {item.id&&!remove && <button type="button" disabled={busy||reading} className="link danger" onClick={()=>{setRemove(true);setError('')}}><Trash2/>Remove</button>}
        <button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary" disabled={busy||reading} type="submit">{busy?'Saving…':remove?'Remove item':item.id?'Save changes':'Add Item'}</button>
      </footer>
    </form>
  </Dialog>
}

export function HistoryPage({request,view}) {
  const [bills,setBills] = useState([])
  const [more,setMore] = useState(false)
  const [busy,setBusy] = useState(true)
  const [error,setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try {
      const page = await request('/bills'+(bills.length?'?before='+bills.at(-1).id:''))
      setBills([...bills,...page.slice(0,30)])
      setMore(page.length>30)
    } catch(err) {setError(err.message)}
    finally {setBusy(false)}
  }
  useEffect(()=>{load()},[])
  return <section className="history">
    <h1>Bill History</h1>
    {!busy && !error && !bills.length && <div className="empty"><History/><h3>No bills yet</h3><p>Saved bills will appear here for reprinting.</p></div>}
    {bills.map(b=><button className="bill-row" key={b.id} onClick={()=>view(b)}>
      <ReceiptText/><span className="description"><strong>Bill {number(b.id)}</strong><small>{date(b.created)} · {time(b.created)}</small></span>
      <span>{units(count(b.lines))}</span><span>{b.payment}</span><b>{money(b.total)}</b><ChevronRight/>
    </button>)}
    {error && <ErrorText error={error}/>}
    {(busy||more||error)&& <button className="secondary" onClick={load} disabled={busy}>{busy?'Loading…':error?'Retry':'Load older bills'}</button>}
  </section>
}

export function Receipt({bill}) {
  return <article className="receipt">
    <ShopBrand receipt/>
    <div>Bill {number(bill.id)} · {date(bill.created)} · {time(bill.created)}</div>
    <table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
      <tbody>{bill.lines.map(l=><tr key={lineKey(l)}><td>{l.name}
        {l.plate && <><div>{plateLabel(l)}</div><b>{pieceDetail(l)}</b></>}
      </td><td>{l.qty}</td><td>{money(l.price)}</td><td>{money(l.price*l.qty)}</td></tr>)}</tbody>
    </table>
    {bill.discount && <>
      <div className="breakdown"><span>Subtotal</span><span>{money(bill.total+bill.discount.amount)}</span></div>
      <div className="breakdown"><span>{discountLabel(bill.discount)}</span><span>−{money(bill.discount.amount)}</span></div>
    </>}
    <div className="receipt-total"><strong>Total ({bill.payment})</strong><strong>{money(bill.total)}</strong></div>
    <div>Thank you! Visit again.</div>
  </article>
}
