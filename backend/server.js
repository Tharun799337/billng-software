import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {database, initialize} from './db.js'
import {api} from './billing.js'
import {check} from './validation.js'
import {billingIsRunning} from './instance.js'
import {maxImageBytes} from '../shared/billing.js'
import {shopName} from '../shared/brand.js'

const pool = database()
const port = Number(process.env.PORT || 3000)
const hostBind = process.env.HOST || '0.0.0.0'
const address = 'http://127.0.0.1:' + port + '/'
const allowedOrigins = (process.env.ALLOWED_ORIGIN || 'https://billng-software-frontend.onrender.com').split(',').map(s => s.trim()).filter(Boolean)
const allowedHosts = ['localhost:' + port, '127.0.0.1:' + port]
if (process.env.RENDER_EXTERNAL_HOSTNAME) allowedHosts.push(process.env.RENDER_EXTERNAL_HOSTNAME)
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp'}
let ready
function connect() {
  ready ??= initialize(pool).catch(error => {ready = undefined; throw error})
  return ready
}

const server = createServer(async (req,res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  const origin = req.headers.origin
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }
  try {
    const host = req.headers.host
    check(allowedHosts.includes(host), 'Unknown host.',403)
    const url = new URL(req.url,'http://'+host)
    if (url.pathname.startsWith('/api/')) {
      check(!origin || origin === 'http://'+host || allowedOrigins.includes(origin), 'Invalid origin.',403)
      let body = {}
      if (req.method !== 'GET') {
        check(req.headers['content-type'] === 'application/json','Expected JSON.',415)
        const limit = /^\/api\/items(?:\/\d+)?$/.test(url.pathname) ? Math.ceil(maxImageBytes*4/3)+4096 : 150000
        check(!(Number(req.headers['content-length']) > limit), 'Request too large.',413)
        let raw = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          raw += part
          check(raw.length <= limit,'Request too large.',413)
        }
        try { body = JSON.parse(raw) } catch { check(false,'Invalid JSON.') }
        check(body && typeof body === 'object','Invalid data.')
      }
      await connect()
      const result = await api(pool,req.method,url,body)
      if (Buffer.isBuffer(result)) {
        res.setHeader('Content-Type','image/webp')
        res.setHeader('Cache-Control','private, max-age=31536000, immutable')
        res.end(result)
      } else res.end(JSON.stringify(result))
      return
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname
    check(/^\/(?:index\.html|logo\.svg|(?:assets|food)\/[\w.-]+)$/.test(path) && types[extname(path)],'Not found.',404)
    const file = await readFile(new URL('../frontend/dist'+path, import.meta.url))
    res.setHeader('Content-Type',types[extname(path)])
    if (path !== '/index.html') res.setHeader('Cache-Control','public, max-age=86400')
    res.end(file)
  } catch (error) {
    if (error.code === '23505') error = {status:409,message:'An item with that name already exists.'}
    if (error.code === 'ENOENT') error = {status:404,message:'File not found. Run npm run build.'}
    if (!error.status) console.error('Request failed',error.code || error.name)
    res.statusCode = error.status || 503
    res.end(JSON.stringify({error:error.status ? error.message : 'Cannot reach the database. Check your connection and retry.'}))
  }
})

server.once('error', async error => {
  await pool.end()
  if (error.code === 'EADDRINUSE') {
    if (await billingIsRunning(address)) {
      console.log(shopName + ' is already running at ' + address)
      return
    }
    console.error('Port ' + port + ' is busy. Close the app using it or set PORT to a free port before starting billing.')
  } else {
    console.error('Could not start billing:', error.message)
  }
  process.exitCode = 1
})

server.listen(port, hostBind, () => {
  console.log(shopName + ' at http://' + hostBind + ':' + port + '/')
  connect().catch(error => console.error('Database unavailable',error.code))
})
