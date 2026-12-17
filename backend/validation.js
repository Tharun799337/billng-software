export function check(valid, message, status = 400) {
  if (!valid) throw Object.assign(new Error(message), { status })
}

export const validToken = value => typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
