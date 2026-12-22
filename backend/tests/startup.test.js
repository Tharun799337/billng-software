import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

async function startOnBusyPort(t, html) {
  const existing = createServer((req,res) => res.end(html))
  existing.listen(0, '127.0.0.1')
  await once(existing, 'listening')
  t.after(() => existing.close())
  const port = existing.address().port
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], {
    env: {...process.env, PORT: String(port), HOST: '127.0.0.1', DATABASE_URL: 'postgresql://localhost/test'},
    windowsHide: true, timeout: 8000
  })
  let stdout = '', stderr = ''
  child.stdout.on('data', data => { stdout += data })
  child.stderr.on('data', data => { stderr += data })
  const [code] = await once(child, 'close')
  assert.ok(existing.listening)
  return {code, stdout, stderr, port}
}

test('a second start reports the existing billing URL and succeeds', async t => {
  const result = await startOnBusyPort(t, '<title>Vigneswara Tiffins · Billing</title>')
  assert.equal(result.code, 0, result.stderr)
  assert.ok(result.stdout.includes('already running at http://127.0.0.1:' + result.port + '/'))
})

test('an unrelated listener is reported without an unhandled error', async t => {
  const result = await startOnBusyPort(t, '<title>Different app</title>')
  assert.equal(result.code, 1)
  assert.ok(result.stderr.includes('Port ' + result.port + ' is busy'))
  assert.doesNotMatch(result.stderr, /Unhandled|EADDRINUSE/)
})
