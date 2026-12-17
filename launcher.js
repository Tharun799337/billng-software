import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {billingIsRunning} from './backend/instance.js'

const url = 'http://127.0.0.1:3000/'
const online = () => billingIsRunning(url)

if (!await online()) {
  const app = spawn(process.execPath, ['--env-file=backend/.env','backend/server.js'], {
    cwd: import.meta.dirname,
    detached:true, windowsHide:true, stdio:'ignore', env:{...process.env, PORT:'3000'}
  })
  app.unref()
  for (let tries=0; tries<20; tries++) {
    await delay(300)
    if (await online()) break
  }
}
if (!await online()) {
  console.error('Could not start billing. Check that port 3000 is free and try npm start for details.')
  process.exitCode=1
} else if (!process.argv.includes('--check')) {
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',url], {windowsHide:true,stdio:'ignore',detached:true}).unref()
}
