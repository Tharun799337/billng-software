import {indiaDay} from '../shared/billing.js'
import {check, validToken} from './validation.js'

function validDay(value, today) {
  if (typeof value!=='string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || value>today) return false
  const timestamp = Date.parse(value+'T00:00:00Z')
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10)===value
}

export function expenseInput(input, today=indiaDay()) {
  const description = typeof input.description==='string' && input.description.trim().replace(/\s+/g,' ')
  check(description && description.length<=100,'Enter an expense description up to 100 characters.')
  check(validDay(input.day,today),'Choose today or an earlier date.')
  check(Number.isSafeInteger(input.amount) && input.amount>0 && input.amount<=9999999999999,'Enter a valid expense amount.')
  return [input.day,description,input.amount]
}

export async function expense(pool,method,input,id) {
  const fields='id, day::text, description, amount::float8 AS amount'
  if (method==='POST') {
    check(validToken(input.token),'Invalid expense reference.')
    const result=await pool.query(`
      INSERT INTO vinayaka_tifins.expenses(day,description,amount,token) VALUES($1,$2,$3,$4)
      ON CONFLICT(token) DO UPDATE SET token=excluded.token
      RETURNING ${fields}`, [...expenseInput(input),input.token])
    return result.rows[0]
  }
  check(Number.isInteger(id) && id>0 && id<=2147483647,'Invalid expense.')
  const result=method==='PUT'
    ? await pool.query(`UPDATE vinayaka_tifins.expenses SET day=$1,description=$2,amount=$3
        WHERE id=$4 AND active RETURNING ${fields}`, [...expenseInput(input),id])
    : await pool.query('UPDATE vinayaka_tifins.expenses SET active=false WHERE id=$1 AND active RETURNING id,day::text',[id])
  check(result.rowCount,'Expense no longer exists. Refresh the report.',404)
  return result.rows[0]
}

export function summarize(sales,expenses) {
  const days = new Map()
  function row(day) {
    if (!days.has(day)) days.set(day,{day,bills:0,income:0,expenses:0})
    return days.get(day)
  }
  for (const sale of sales) Object.assign(row(sale.day),sale)
  for (const entry of expenses) row(entry.day).expenses += entry.amount
  const totals={bills:0,income:0,expenses:0}
  for (const d of days.values()) {
    for (const key of Object.keys(totals)) totals[key]+=d[key]
    d.net=d.income-d.expenses
  }
  totals.net=totals.income-totals.expenses
  return {totals,days:Object.fromEntries(days)}
}

export async function report(pool,params) {
  const today=indiaDay()
  const from=params.get('from') ?? today
  const to=params.get('to') ?? today
  check(validDay(from,today) && validDay(to,today) && from<=to,'Choose a valid date range ending today or earlier.')
  // Aggregate saved bill totals before expanding line items so each bill contributes income once.
  const result=await pool.query(`
    WITH sales AS (
      SELECT (created AT TIME ZONE 'Asia/Kolkata')::date AS day, count(*) AS bills, sum(total) AS income
      FROM vinayaka_tifins.bills
      WHERE created >= ($1::date::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND created < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')
      GROUP BY 1
    ), entries AS (
      SELECT id,day,description,amount FROM vinayaka_tifins.expenses
      WHERE active AND day BETWEEN $1::date AND $2::date
    ), sold AS (
      SELECT line->>'id' AS id, (array_agg(line->>'name' ORDER BY b.created DESC,b.id DESC))[1] AS name,
             sum((line->>'qty')::int) AS quantity
      FROM vinayaka_tifins.bills b CROSS JOIN LATERAL jsonb_array_elements(b.lines) line
      WHERE created >= ($3::date::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND created < (($3::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')
      GROUP BY line->>'id'
    )
    SELECT (SELECT json_agg(sales) FROM sales) AS sales,
           (SELECT json_agg(entries ORDER BY day DESC,id DESC) FROM entries) AS expenses,
           (SELECT json_agg(sold ORDER BY name,id) FROM sold WHERE quantity=(SELECT max(quantity) FROM sold)) AS leaders
  `,[from,to,today])
  const {sales,expenses,leaders}=result.rows[0]
  return {today,from,to,...summarize(sales||[],expenses||[]),expenses:expenses||[],leaders:leaders||[]}
}
