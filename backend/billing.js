import { categories, lineKey, billTotals, total } from '../shared/billing.js'
import {prepareImage} from './images.js'
import {report, expense} from './revenue.js'
import {check, validToken} from './validation.js'

const itemFields = 'id,name,category,price,photo,image_key AS "imageKey",full_pieces AS "fullPieces",half_pieces AS "halfPieces",half_price AS "halfPrice",available'
const validPrice = value => Number.isInteger(value) && value > 0 && value <= 9999999
const validPieces = value => Number.isInteger(value) && value > 0 && value <= 999

export function menuInput(input) {
  const name = typeof input.name === 'string' && input.name.trim().replace(/\s+/g, ' ')
  check(name && name.length <= 60, 'Enter an item name up to 60 characters.')
  check(categories.includes(input.category), 'Choose a category.')
  check(validPrice(input.price), 'Enter a valid price.')
  const {fullPieces = null, halfPieces = null, halfPrice = null} = input
  if (fullPieces !== null || halfPieces !== null || halfPrice !== null) {
    check(input.category === 'Tiffins', 'Plate sizes are available for Tiffins only.')
    check(validPrice(halfPrice), 'Enter a valid half plate price.')
    check(validPieces(fullPieces) && validPieces(halfPieces) && halfPieces < fullPieces,
      'Enter 1 to 999 pieces per plate, with fewer pieces on a half plate.')
  }
  return [name, input.price, input.category, fullPieces, halfPieces, halfPrice]
}
export function validateOrder({lines, token, payment}) {
  check(validToken(token), 'Invalid bill reference.')
  check(['Cash','UPI'].includes(payment), 'Choose Cash or UPI.')
  check(Array.isArray(lines) && lines.length && lines.length <= 500, 'Select between 1 and 500 different items.')
  const ids = new Set()
  for (const line of lines) {
    check(Number.isInteger(line?.id) && line.id > 0 && line.id <= 2147483647, 'Invalid menu selection.')
    check(line.plate == null ? line.pieces == null : ['full','half'].includes(line.plate) && validPieces(line.pieces), 'Invalid plate size or piece count.')
    check(!ids.has(lineKey(line)), 'Duplicate menu selection.')
    check(Number.isInteger(line.qty) && line.qty > 0 && line.qty <= 999, 'Choose a quantity from 1 to 999.')
    check(typeof line.name==='string' && validPrice(line.price), 'Invalid item details.')
    ids.add(lineKey(line))
  }
  return ids.size
}

const fields = 'id, created, lines, total::float8 AS total, payment, discount'
export async function saveBill(pool, input) {
  const size = validateOrder(input)
  const {amount,error} = billTotals(total(input.lines),input.discount)
  check(!error,error)
  const discount = input.discount == null ? null : {kind:input.discount.kind, value:input.discount.value, amount}
  // Price and save atomically. Any missing, renamed or repriced item prevents insertion.
  const saved = await pool.query(`
    WITH matched AS (
      SELECT i.id, i.name, serving.price, serving.plate, serving.pieces, (line->>'qty')::int AS qty, position
      FROM jsonb_array_elements($1) WITH ORDINALITY AS request(line, position)
      JOIN vinayaka_tifins.items i ON i.id = (line->>'id')::int
      CROSS JOIN LATERAL (VALUES
        (CASE WHEN i.full_pieces IS NOT NULL THEN 'full' END, i.full_pieces, i.price),
        ('half', i.half_pieces, i.half_price)
      ) AS serving(plate, pieces, price)
      WHERE i.active AND i.available AND i.name = line->>'name' AND to_jsonb(serving.price) = line->'price'
        AND serving.plate IS NOT DISTINCT FROM (line->>'plate')
        AND serving.pieces IS NOT DISTINCT FROM (line->>'pieces')::int
      FOR SHARE OF i
    )
    INSERT INTO vinayaka_tifins.bills (token, lines, total, payment, discount)
    SELECT $2, jsonb_agg(to_jsonb(matched) - 'position' ORDER BY position),
           sum(price::bigint * qty) - $5::bigint, $3, $6::jsonb
    FROM matched
    HAVING count(*) = $4
    ON CONFLICT (token) DO UPDATE SET token = excluded.token
    RETURNING ${fields}
  `, [JSON.stringify(input.lines), input.token, input.payment, size, amount, discount])
  if (saved.rowCount) return saved.rows[0]
  // A response may have been lost before a later menu edit.
  const prior = await pool.query('SELECT '+fields+' FROM vinayaka_tifins.bills WHERE token=$1', [input.token])
  check(prior.rowCount, 'The menu changed. Review the updated bill before printing.', 409)
  return prior.rows[0]
}

export async function api(pool, method, url, input) {
  const path = url.pathname
  if (path === '/api/revenue' && method === 'GET') return report(pool,url.searchParams)
  if (path === '/api/expenses' && method === 'POST') return expense(pool,method,input)
  const expensePath = path.match(/^\/api\/expenses\/(\d+)$/)
  if (expensePath && ['PUT','DELETE'].includes(method)) return expense(pool,method,input,Number(expensePath[1]))
  const photo = path.match(/^\/api\/images\/([a-f0-9]{64})$/)
  if (method === 'GET' && photo) {
    const result = await pool.query('SELECT image_data FROM vinayaka_tifins.items WHERE image_key=$1 AND active LIMIT 1', [photo[1]])
    check(result.rowCount, 'Image not found.', 404)
    return result.rows[0].image_data
  }
  if (path === '/api/items' && method === 'GET') {
    return (await pool.query('SELECT '+itemFields+' FROM vinayaka_tifins.items WHERE active ORDER BY id')).rows
  }
  if (path === '/api/items' && method === 'POST') {
    const values = [...menuInput(input), ...await prepareImage(input.image)]
    return (await pool.query(`INSERT INTO vinayaka_tifins.items
      (name,price,category,full_pieces,half_pieces,half_price,image_key,image_data)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${itemFields}`, values)).rows[0]
  }
  const availabilityPath = path.match(/^\/api\/items\/(\d+)\/availability$/)
  if (availabilityPath && method === 'PATCH') {
    check(typeof input.available === 'boolean', 'Choose whether this item is available.')
    const result = await pool.query(`UPDATE vinayaka_tifins.items SET available=$1 WHERE id=$2 AND active RETURNING ${itemFields}`,
      [input.available,availabilityPath[1]])
    check(result.rowCount, 'This item is no longer on the menu.', 404)
    return result.rows[0]
  }
  const match = path.match(/^\/api\/items\/(\d+)$/)
  if (match && ['PUT','DELETE'].includes(method)) {
    const result = method === 'PUT'
      ? await pool.query(`UPDATE vinayaka_tifins.items SET
          name=$1,price=$2,category=$3,full_pieces=$4,half_pieces=$5,half_price=$6,
          image_key=CASE WHEN $8 THEN $9 ELSE image_key END,
          image_data=CASE WHEN $8 THEN $10 ELSE image_data END,
          photo=CASE WHEN $8 THEN NULL ELSE photo END
          WHERE id=$7 AND active RETURNING ${itemFields}`,
        [...menuInput(input),match[1],input.image!==undefined,...await prepareImage(input.image)])
      : await pool.query('UPDATE vinayaka_tifins.items SET active=false WHERE id=$1 AND active RETURNING id', [match[1]])
    check(result.rowCount, 'This item is no longer on the menu.', 404)
    return result.rows[0]
  }
  if (path === '/api/bills' && method === 'POST') return saveBill(pool,input)
  if (path === '/api/bills' && method === 'GET') {
    const before = Number(url.searchParams.get('before') || 2147483647)
    check(Number.isInteger(before) && before > 0 && before <= 2147483647, 'Invalid page.')
    return (await pool.query('SELECT '+fields+' FROM vinayaka_tifins.bills WHERE id<$1 ORDER BY id DESC LIMIT 31', [before])).rows
  }
  check(false,'Page not found.',404)
}
