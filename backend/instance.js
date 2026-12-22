import {shopName} from '../shared/brand.js'

export async function billingIsRunning(url) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(1500)
    })
    return response.ok && (await response.text()).includes(`<title>${shopName} · Billing</title>`)
  } catch {
    return false
  }
}
