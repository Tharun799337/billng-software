import {shopName} from '../../shared/brand.js'
import {money, billTotals, servings} from '../../shared/billing.js'

const encoder = new TextEncoder()

function padLine(left, right, width = 32) {
  const gap = Math.max(1, width - left.length - right.length)
  return left + ' '.repeat(gap) + right
}

export function formatReceiptEscPos(bill) {
  const {subtotal, discount, total} = billTotals(bill)
  const lines = [
    '\x1B@', // Initialize
    '\x1Ba\x01', // Center
    '\x1B!\x10', // Double height
    shopName + '\n',
    '\x1B!\x00', // Normal
    'Authentic Godavari-style tiffins\n',
    `Bill #${String(bill.number).padStart(4, '0')}\n`,
    '-'.repeat(32) + '\n',
    '\x1Ba\x00', // Left
    padLine('Item', 'Qty   Amt') + '\n',
    '-'.repeat(32) + '\n'
  ]
  for (const item of bill.items || []) {
    const qty = String(servings(item))
    const amt = money(item.price * item.qty)
    const name = (item.name || '').slice(0, 18)
    lines.push(padLine(name, `${qty.padStart(3)} ${amt.padStart(6)}`) + '\n')
  }
  lines.push('-'.repeat(32) + '\n')
  if (discount > 0) {
    lines.push(padLine('Subtotal', money(subtotal)) + '\n')
    lines.push(padLine('Discount', '-' + money(discount)) + '\n')
  }
  lines.push('\x1B!\x08') // Bold
  lines.push(padLine(`Total (${bill.payment || 'Cash'})`, money(total)) + '\n')
  lines.push('\x1B!\x00')
  lines.push('\x1Ba\x01') // Center
  lines.push('\nThank you! Visit again.\n\n\n\n')
  lines.push('\x1DV\x41\x00') // Partial cut
  return encoder.encode(lines.join(''))
}

export async function connectPrinter() {
  if ('serial' in navigator) {
    const port = await navigator.serial.requestPort()
    if (!port.readable && !port.writable) await port.open({baudRate: 9600})
    return true
  }
  if ('usb' in navigator) {
    const device = await navigator.usb.requestDevice({filters: []})
    await device.open()
    if (device.configuration === null) await device.selectConfiguration(1)
    await device.claimInterface(0)
    return true
  }
  throw new Error('This browser does not support USB/Bluetooth printer connection. Use Chrome or Edge.')
}

export async function printThermal(bill) {
  const data = formatReceiptEscPos(bill)
  if ('serial' in navigator) {
    const ports = await navigator.serial.getPorts()
    if (ports.length > 0) {
      const port = ports[0]
      if (!port.writable) await port.open({baudRate: 9600})
      const writer = port.writable.getWriter()
      try {
        await writer.write(data)
      } finally {
        writer.releaseLock()
      }
      return true
    }
  }
  if ('usb' in navigator) {
    const devices = await navigator.usb.getDevices()
    if (devices.length > 0) {
      const device = devices[0]
      if (!device.opened) await device.open()
      if (device.configuration === null) await device.selectConfiguration(1)
      await device.claimInterface(0)
      const iface = device.configuration.interfaces[0].alternate
      const outEp = iface.endpoints.find(e => e.direction === 'out')
      if (!outEp) throw new Error('No output endpoint found on USB printer.')
      await device.transferOut(outEp.endpointNumber, data)
      return true
    }
  }
  return false
}
