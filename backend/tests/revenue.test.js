import {test} from 'node:test'
import assert from 'node:assert/strict'
import {indiaDay,shiftDay,money} from '../../shared/billing.js'
import {summarize,expenseInput,report} from '../revenue.js'

test('business dates roll over at midnight in India',()=>{
  assert.equal(indiaDay(new Date('2026-12-17T18:29:59Z')),'2026-12-17')
  assert.equal(indiaDay(new Date('2026-12-17T18:30:00Z')),'2026-12-18')
  assert.equal(shiftDay('2024-03-01',-1),'2024-02-29')
})
test('expenses support today and past dates with positive integer paise',()=>{
  const item={day:'2026-12-16',description:' Tea  leaves ',amount:3050}
  assert.deepEqual(expenseInput(item,'2026-12-18'),['2026-12-16','Tea leaves',3050])
  assert.equal(expenseInput(item,item.day)[2],3050)
  for (const change of [{day:'2026-02-29'},{day:'2026-12-19'},{amount:0},{amount:-1},{amount:2.3},{description:' '}])
    assert.throws(()=>expenseInput({...item,...change},'2026-12-18'),{status:400})
})
test('report rejects invalid ranges',async()=>{
  for(const dates of ['from=2025-02-29','to=bad','from=2025-02-10&to=2025-02-09'])
    await assert.rejects(report(null,new URLSearchParams(dates)),{status:400})
})
test('income, expenses and net include expense-only days and negative paise',()=>{
  const {days,totals}=summarize([{day:'2026-01-01',income:5000,bills:2}],[
    {day:'2026-01-01',amount:1000},{day:'2026-01-01',amount:125},{day:'2026-01-02',amount:4001}
  ])
  assert.equal(days['2026-01-01'].net,3875)
  assert.equal(days['2026-01-02'].net,-4001)
  assert.equal(money(-4001),'−₹40.01')
  assert.deepEqual(totals,{bills:2,income:5000,expenses:5126,net:-126})
  assert.equal(summarize([],[]).totals.net,0)
})
