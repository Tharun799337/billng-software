import {test} from 'node:test'
import assert from 'node:assert/strict'
import {money,parsePrice,total,servings,parseAmount,billTotals} from '../../shared/billing.js'
import {validateOrder,menuInput,saveBill} from '../billing.js'
const menu = [{id:1, name:'Idli', price:3010},{id:2,name:'Vada',price:2055}]
const lines = menu.map(item=>({...item,qty:3}))
const order = {payment:'Cash',token:crypto.randomUUID(),lines}

test('bill discount supports paise, fractional rates and zero balances',()=>{
  assert.deepEqual(billTotals(7750),{subtotal:7750,amount:0,due:7750})
  assert.equal(parseAmount('17.50'),1750)
  assert.equal(parseAmount('12.345'),null)
  assert.equal(billTotals(7750,{kind:'amount',value:1750}).due,6000)
  assert.equal(billTotals(7750,{kind:'percent',value:1250}).amount,969)
  assert.equal(billTotals(105,{kind:'percent',value:1000}).amount,11)
  assert.equal(billTotals(7750,{kind:'amount',value:7750}).due,0)
  assert.equal(billTotals(7750,{kind:'percent',value:10000}).due,0)
})
test('invalid discounts cannot reach the database',async()=>{
  for(const discount of [{kind:'amount',value:15196},{kind:'percent',value:10001},{kind:'percent',value:-1},
    {kind:'amount',value:0},{kind:'amount',value:1.5},{kind:'percent',value:'10'},{kind:'other',value:2}]){
    await assert.rejects(saveBill(null,{...order,discount}),{status:400})
  }
})
test('the server recalculates the discount and ignores any submitted total', async()=>{
  const pool={query:async(sql,params)=>{
    assert.equal(params[4],1520)
    assert.deepEqual(params[5],{kind:'percent',value:1000,amount:1520})
    return {rowCount:1,rows:[{id:1}]}
  }}
  await saveBill(pool,{...order,total:1,discount:{kind:'percent',value:1000,amount:15194}})
})

test('paise remain exact from price entry to final total',()=>{
  assert.equal(parsePrice('30.1'),3010)
  assert.equal(parsePrice('0.01'),1)
  assert.equal(parsePrice('99999.99'),9999999)
  for(const v of ['-1','0','10.409','100000','1e2','0.00001','','NaN']) assert.equal(parsePrice(v),null)
  assert.equal(validateOrder(order),2)
  assert.equal(total(lines),15195)
  assert.equal(money(15195),'₹151.95')
  assert.equal(money(10000000),'₹1,00,000')
})
test('rejects bad quantities, duplicates, empty bills and invalid payments',()=>{
  for(const qty of [0, -1, 1.1, 1000,'1',null]) assert.throws(()=>validateOrder({...order,lines:[{...lines[0],qty}]}))
  for(const invalid of [{lines:[]},{lines:[...lines,lines[0]]},{payment:'Other'},{token:'invalid'}])
    assert.throws(()=>validateOrder({...order,...invalid}))
})
test('missing or malformed item details are refused',()=>{
  for (const change of [{price:'10'},{name:null},{id:-1}])
    assert.throws(()=>validateOrder({...order,lines:[{...lines[0],...change}]}))
})
test('menu input validation and whitespace normalization',()=>{
  const item = {name:' Mysore   Bonda ',price:3000,category:'Tiffins'}
  assert.deepEqual(menuInput(item),['Mysore Bonda',3000,'Tiffins',null,null,null])
  for(const invalid of [{price:0},{price:1.1},{price:10000000},{name:' '},{category:'Random'}])
    assert.throws(()=>menuInput({...item,...invalid}))
})

const idli = {id:1,name:'Idli',category:'Tiffins',price:3000,fullPieces:4,halfPieces:2,halfPrice:1750}
test('plate prices and pieces are configured together for Tiffins only',()=>{
  assert.deepEqual(menuInput(idli),['Idli',3000,'Tiffins',4,2,1750])
  for (const change of [{category:'Rice'},{fullPieces:0},{halfPieces:1.5},{halfPrice:null},{halfPrice:0},{halfPieces:4},{fullPieces:undefined}])
    assert.throws(()=>menuInput({...idli,...change}))
})
test('one dish can have separate full and half lines with independent quantities',()=>{
  const [full,half]=servings(idli)
  const mixed=[{...full,qty:2},{...half,qty:1}]
  assert.equal(validateOrder({...order,lines:mixed}),2)
  assert.equal(total(mixed),7750)
  assert.equal(mixed[0].qty*full.pieces+half.pieces,10)
  assert.throws(()=>validateOrder({...order,lines:[...mixed,mixed[0]]}))
  for (const change of [{plate:'other'},{pieces:0},{pieces:undefined},{plate:null}])
    assert.throws(()=>validateOrder({...order,lines:[{...mixed[0],...change}]}))
})
