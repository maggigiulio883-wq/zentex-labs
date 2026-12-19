import { _electron } from 'playwright-core'
import path from 'node:path'
import fs from 'node:fs/promises'
import http from 'node:http'
import assert from 'node:assert/strict'
import {once} from 'node:events'

const output = path.resolve('.test-output')
await fs.mkdir(output,{recursive:true})
const userData=await fs.mkdtemp(path.join(output,'test-'))
const packaged=process.argv.includes('--release')
const mock=http.createServer(async(req,res)=>{
  console.log('Mock request',req.url)
  let data=''
  for await (const body of req)data+=body
  if(req.headers.authorization!=='Bearer local-test-value'){
    res.writeHead(401);res.end();return
  }
  if(req.url==='/v1/models'){
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify({data:[{id:'offline-test'}]}))
  }else if(req.url==='/v1/chat/completions'){
    const messages=JSON.parse(data).messages
    if (!messages.at(-1).content.includes('useState')) {res.writeHead(422);res.end();return}
    res.setHeader('content-type','text/event-stream')
    for(const text of ['Testantwort.','\n\n```ts src/result.ts\nexport const ok = true\n```']){
      res.write('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\n')
    }
    res.end('data: [DONE]\n\n')
  }else{res.writeHead(404);res.end()}
})
mock.listen(0,'127.0.0.1')
await once(mock,'listening')
let app, page
try {
  app=await _electron.launch({
    ...(packaged?{executablePath:path.resolve(process.env.ZENTEX_TEST_EXE||'release/Zentex Labs/Zentex Labs.exe')}:{}),
    args:['--user-data-dir='+userData,...(packaged?[]:['.'])],timeout:22000
  })
  page=await app.firstWindow({timeout:18000})
  page.setDefaultTimeout(7500)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.stack)})
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
  const button=(name)=>page.getByRole('button',{name,exact:true})
  const capture=async (name)=>page.screenshot({path:path.join(output,name+'.png')})
  await page.waitForSelector('.home .composer')
  assert.equal(await page.locator('.cm-line,.chip').count(),0)
  await page.waitForTimeout(500)
  await capture('home')
  await button('Anmelden').click()
  await capture('account')
  for(const name of ['Apple','Google','GitHub'])assert(await button('Mit '+name+' anmelden').isDisabled())
  await button('Auth0 einrichten').click()
  await page.getByLabel('Auth0-Domain').fill('invalid.local')
  await button('Speichern').click()
  await page.getByRole('alert').waitFor()
  await page.keyboard.press('Escape')
  await page.getByLabel('Nachricht').fill('Entwurf')
  await button('Code').click()
  await capture('lobby')
  await button('Chat').click()
  assert.equal(await page.getByLabel('Nachricht').inputValue(),'Entwurf')
  await button('Einstellungen').click()
  await button('Flieder').click()
  await capture('settings')
  await page.keyboard.press('Escape')
  await button('Projektmenü').click()
  await button('Beispielprojekt öffnen').click()
  await page.waitForSelector('.cm-line')
  await page.evaluate(()=>document.fonts.ready)
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1440,900))
  await page.waitForTimeout(600)
  await capture('editor')
  console.log('Editor ready',await page.title(),await page.locator('.model-select:visible').innerText())
  const found=await page.evaluate(async()=>Object.entries((await window.gg.settings()).profiles)
    .filter(([,p])=>p.installed).map(([id])=>id))
  console.log('Detected CLI installations',found)
  await button('Modelle & Anbieter').click()
  await page.getByRole('button',{name:'Eigene API'}).click()
  await capture('providers')
  await page.getByLabel('API-Basis-URL').fill('http://127.0.0.1:'+mock.address().port+'/v1')
  await page.getByPlaceholder('Schlüssel einfügen').fill('local-test-value')
  await button('Modelle laden').click()
  await button('offline-test').click()
  await button('Auswählen').click()
  await button('Chat').click()
  assert.equal(await page.getByLabel('Nachricht').first().inputValue(),'Entwurf')
  await button('Code').click()
  await page.keyboard.press('Control+Shift+z')
  assert.equal(await page.locator('.zen').count(),1)
  await page.keyboard.press('Control+Shift+z')
  await button('Code erklären').click()
  await button('Senden').click()
  await button('Prüfen').click()
  await button('In Editor übernehmen').click()
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(500)
  assert.equal(await fs.readFile(path.join(userData,'Projects/orbit-app/src/result.ts'),'utf8'),'export const ok = true\n')
  assert(!(await fs.readFile(path.join(userData,'preferences.json'),'utf8')).includes('local-test-value'))
  console.log('Models, secret, streaming, preview, save passed')
  await button('Terminal').click()
  await page.waitForSelector('.xterm')
  const result=await page.evaluate(async()=>new Promise(resolve=>{
    let text=''
    const off=window.gg.termData(value=>{
      text+=value
      if(text.includes('314159')){off();resolve(true)}
    })
    setTimeout(()=>window.gg.input('Write-Output (314000 + 159)\r'),1900)
    setTimeout(()=>resolve(false),11000)
  }))
  await capture('terminal')
  assert(result,'Terminal did not return expected result')
  await button('Terminal ausblenden').click()
  await button('Neuer Chat').click()
  await page.locator('.tab').first().locator('button').first().click()
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1024,670))
  await page.waitForTimeout(400)
  await capture('compact')
  console.log('PowerShell and compact layout passed')
  await page.keyboard.press('Control+k')
  await page.locator('.palette input').fill('App.tsx')
  await page.keyboard.press('Enter')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('// Editor smoke test')
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(500)
  assert.match(await fs.readFile(path.join(userData,'Projects/orbit-app/src/App.tsx'),'utf8'),/Editor smoke test/)
  await page.reload()
  await page.waitForSelector('.home .composer')
  assert.equal(await page.locator('html').getAttribute('data-theme'),'Flieder')
  await button('Projektmenü').click()
  await button('orbit-app').click()
  await page.waitForSelector('.cm-line')
  assert.match(await page.locator('.conversation:visible').innerText(),/Testantwort/)
  assert.match(await page.locator('.model-select:visible').innerText(),/offline-test/)
  await page.keyboard.press('Control+1')
  await page.getByLabel('Nachricht').first().fill('useState erklären')
  await button('Senden').click()
  await button('Anheften').click()
  await page.getByLabel('Chats durchsuchen').fill('useState')
  await button('Lösen').waitFor()
  await button('Als Markdown exportieren').waitFor()
  await app.evaluate(()=>{
    const original=globalThis.fetch
    globalThis.fetch=async (url,options)=>{
      if(!url.startsWith('https://generativelanguage.googleapis.com/'))return original(url,options)
      if(url.endsWith('/models'))return Response.json({data:[{id:'models/gemini-test-flash'}]})
      if(options.body.includes('gemini-test-flash'))return Response.json({choices:[{message:{content:'Gemini recovered'}}]})
      return new Response(null,{status:404})
    }
  })
  await page.evaluate(()=>window.gg.configure('gemini',{key:'test-only',model:'models/gemini-2.5-flash-lite'}))
  await page.reload()
  await page.getByLabel('Nachricht').fill('Gemini-Test')
  await button('Senden').click()
  await button('Modelle laden').click()
  await page.locator('.chat-error select').selectOption({label:'gemini-test-flash'})
  await page.locator('.chat-error').waitFor({state:'hidden'})
  assert.equal(await page.getByLabel('Nachricht').inputValue(),'Gemini-Test')
  await button('Senden').click()
  await page.getByText('Gemini recovered').waitFor()
  console.log('Gemini 404, model switch and resend passed')
  assert.deepEqual(errors,[])
  console.log('Palette, editing, reload and encrypted history passed')
} catch(err) {
  if(page) {
    await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{})
    console.log((await page.locator('body').innerText().catch(()=>'' )).slice(-600))
  }
  throw err
} finally {
  mock.closeAllConnections()
  mock.close()
  if(app){
    await page?.evaluate(()=>window.gg.dirty(false)).catch(()=>{})
    await app.close().catch(()=>{})
  }
}
