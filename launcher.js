import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {billingIsRunning} from './backend/instance.js'

const url = 'http://127.0.0.1:3000/'
const online = () => billingIsRunning(url)

function findBrowser() {
  const roots = [process.env['PROGRAMFILES(X86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean)
  const browsers = [
    'Microsoft/Edge/Application/msedge.exe',
    'Google/Chrome/Application/chrome.exe'
  ]
  for (const relative of browsers) {
    for (const root of roots) {
      const executable = join(root,relative)
      if (existsSync(executable)) return executable
    }
  }
}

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
  const browser = findBrowser()
  if (!browser) {
    console.error('Silent printing needs Microsoft Edge or Google Chrome. Install one and set the receipt printer as the Windows default printer.')
    process.exitCode=1
  } else {
    const profile = join(process.env.LOCALAPPDATA || process.cwd(),'Vinayaka Tiffins','Browser Profile')
    spawn(browser,[`--user-data-dir=${profile}`,'--no-first-run','--kiosk-printing',`--app=${url}`], {
      detached:true,stdio:'ignore'
    }).unref()
  }
}
