export const categories = ['Tiffins', 'Dosas', 'Rice', 'Beverages', 'Other']
export const maxImageBytes = 8 * 1024 * 1024
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export const lineKey = line => line.id + ':' + (line.plate ?? '')
export function servings(item) {
  const {id, name, price, fullPieces, halfPieces, halfPrice} = item
  if (!fullPieces) return [{id, name, price}]
  return [
    {id, name, price, plate:'full', pieces:fullPieces},
    {id, name, price:halfPrice, plate:'half', pieces:halfPieces}
  ]
}
export function parseAmount(value) {
  const s = String(value).trim()
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(s)) return null
  const [whole, fraction = ''] = s.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0')) || null
}
export function parsePrice(value) {
  const price = parseAmount(value)
  return price <= 9999999 ? price : null
}
export const total = lines => lines.reduce((sum, line) => sum + line.price * line.qty, 0)
// Amounts are paise. Percent values are hundredths of a percent, e.g. 1250 = 12.5%.
export function billTotals(subtotal, discount) {
  if (discount == null) return {subtotal, amount:0, due:subtotal}
  const {kind, value} = discount
  if (!['amount','percent'].includes(kind) || !Number.isSafeInteger(value) || value <= 0)
    return {subtotal, error:'Enter a positive discount with up to two decimal places.'}
  if (kind==='percent' && value>10000) return {subtotal, error:'Discount cannot exceed 100%.'}
  if (kind==='amount' && value>subtotal) return {subtotal, error:'Discount cannot exceed the subtotal.'}
  const amount = kind==='amount' ? value : Number((BigInt(subtotal)*BigInt(value)+5000n)/10000n)
  if (!amount) return {subtotal, error:'Discount must be at least ₹0.01.'}
  return {subtotal, amount, due:subtotal-amount}
}
const formatter = new Intl.NumberFormat('en-IN', {maximumFractionDigits: 0})
export function money(paise) {
  if (paise < 0) return '−'+money(-paise)
  return '₹' + formatter.format(Math.floor(paise / 100)) + (paise % 100 ? '.' + String(paise % 100).padStart(2, '0') : '')
}
const indiaDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'})
export const indiaDay = (instant = new Date()) => indiaDate.format(instant)
export function shiftDay(day, n) {
  const d = new Date(day+'T00:00:00Z')
  d.setUTCDate(d.getUTCDate()+n)
  return d.toISOString().slice(0,10)
}
