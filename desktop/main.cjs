const {app, BrowserWindow, ipcMain, dialog, safeStorage, shell, Menu} = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const {existsSync} = require('node:fs')
const {Workspace} = require('./workspace.cjs')
const {providers,cli,findCLI,validate,complete,listModels} = require('./providers.cjs')

app.setName('Zentex Labs')
// Keep the existing encrypted profile after the product rename.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const previous = ['GG Code','GG Labs'].map(n=>path.join(app.getPath('appData'),n)).find(p=>existsSync(path.join(p,'preferences.json')))
  if (previous && !existsSync(path.join(app.getPath('userData'),'preferences.json'))) app.setPath('userData',previous)
}
const data = app.getPath('userData')
const starter = path.join(data,'Projects','orbit-app')
const configFile = path.join(data,'preferences.json')
let win, workspace, entries, terminal, controller, dirty = false
let settings = {profiles:{},recent:[],active:''}
const lock = app.requestSingleInstanceLock()
if (!lock) app.quit()
app.on('second-instance',()=>{ if (win) { win.restore(); win.focus() } })

function handle(name,fn) {
  ipcMain.handle(name,async (e,...args)=>{
    if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) throw Error('Zugriff verweigert.')
    try { return await fn(...args) } catch (e) {
      if (e.code === 'EEXIST') throw Error('Dieser Name ist bereits vergeben.')
      if (e.code === 'ENOENT') throw Error('Datei oder Ordner nicht gefunden.')
      if (e.code === 'EACCES' || e.code === 'EPERM') throw Error('Zugriff verweigert. Prüfe die Dateiberechtigungen.')
      if (e.name === 'TimeoutError') throw Error('Zeitüberschreitung. Prüfe die Verbindung.')
      throw Error(e.message)
    }
  })
}
const auth = require('./auth.cjs')
let session, pendingLogin
function account(){
  if(session && Date.now()>=session.expires) session=undefined
  return {user:session,config:settings.auth}
}
handle('account',account)
handle('authSetup',async input=>{
  if(pendingLogin||session)throw Error('Beende zuerst die Anmeldung.')
  const config=auth.validateConfig(input)
  const choice=await dialog.showMessageBox(win,{type:'question',buttons:['Abbrechen','Verbinden'],
    defaultId:0,cancelId:0,message:'Diesem Auth0-Projekt vertrauen?',
    detail:config.domain+'\nNur eigene oder vertrauenswürdige Auth0-Projekte verwenden. Der Betreiber erhält deine Profildaten.'})
  if(choice.response===1){settings.auth=config;await persist()}
  return account()
})
handle('login',async provider=>{
  if(pendingLogin||account().user||!settings.auth)throw Error('Prüfe die Kontoeinstellungen.')
  pendingLogin=new AbortController()
  const signal=AbortSignal.any([pendingLogin.signal,AbortSignal.timeout(180000)])
  try{
    const user=await auth.login(settings.auth,provider,signal,url=>shell.openExternal(url))
    signal.throwIfAborted()
    session=user
    win.focus()
    return account()
  }finally{pendingLogin=undefined}
})
handle('logout',()=>{pendingLogin?.abort();session=undefined;return account()})
function emit(name,data) {
  if (!win?.isDestroyed()) win.webContents.send(name,data)
}
async function seal(value) {
  if (!await safeStorage.isAsyncEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend()==='basic_text'))
    throw Error('Geschützter Speicher ist nicht verfügbar.')
  return (await safeStorage.encryptStringAsync(value)).toString('base64')
}
async function unseal(value) {
  return value ? (await safeStorage.decryptStringAsync(Buffer.from(value,'base64'))).result : ''
}
let writing = Promise.resolve()
function write(file, content) {
  writing = writing.catch(()=>{}).then(async()=>{
    await fs.writeFile(file+'.tmp',content,{mode:0o600})
    await fs.rename(file+'.tmp',file)
  })
  return writing
}
function persist() { return write(configFile,JSON.stringify(settings)) }
function publicSettings() {
  const profiles = {}
  for (const id of providers) {
    const {secret,...profile} = settings.profiles[id] || {}
    if (id === 'gemini' && profile.model) profile.model = validate(id,profile).model
    profiles[id] = {...profile,hasKey:!!secret,installed:cli(id) && !!findCLI(id)}
  }
  return {profiles,active:settings.active}
}
function keyFor(id,config) {
  if (typeof config.key === 'string' && config.key.trim()) return config.key.trim()
  const previous = settings.profiles[id]
  if (!previous?.secret || config.removeKey) return ''
  if (previous.url !== validate(id,config).url)
    throw Error('Serveradresse geändert. Entferne den bisherigen Schlüssel oder gib ihn neu ein.')
  return unseal(previous.secret)
}
handle('settings',publicSettings)
handle('configure',async (id,input)=>{
  const config = validate(id,input)
  const key = cli(id) ? '' : await keyFor(id,input)
  settings.profiles[id] = {...config,secret:key ? await seal(key) : undefined}
  settings.active = id
  await persist()
  return publicSettings()
})
handle('models',async (id,input)=>listModels(id,validate(id,input),cli(id)?'':await keyFor(id,input)))
handle('send',async(id,messages)=>{
  if (controller) throw Error('Es läuft bereits eine Anfrage.')
  controller = new AbortController()
  let answer = ''
  try {
    const profile = settings.profiles[id] || {}
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(300000)])
    await complete(id,profile,await unseal(profile.secret),messages,signal,part=>{
      answer += part
      emit('token',part)
    })
  } catch (err) {
    if (!controller.signal.aborted) throw err
  } finally { controller = undefined }
  return answer
})
handle('cancel',()=>controller?.abort())

function stopTerminal() {
  const old = terminal
  terminal = null
  old?.kill()
}
function dimensions(cols,rows) {
  return [cols,rows].map(n => Math.max(2,Math.min(500,Math.round(Number(n)||40))))
}
handle('terminal',(cols,rows)=>{
  stopTerminal()
  const [width,height] = dimensions(cols,rows)
  const executable = process.platform === 'win32' ?
    path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe') :
    process.env.SHELL || '/bin/sh'
  const args = process.platform === 'win32' ? ['-NoLogo','-NoProfile'] : []
  const env = {...process.env}
  if (process.platform === 'win32') {
    // Let Windows PowerShell load its own modules when launched from PowerShell 7.
    for (const key of Object.keys(env)) if (key.toLowerCase() === 'psmodulepath') delete env[key]
  }
  const pty = require('node-pty').spawn(executable,args,{
    name:'xterm-256color',cwd:workspace.root,cols:width,rows:height,env,useConptyDll:true})
  terminal = pty
  pty.onData(text=>{ if (pty===terminal) emit('termData',text) })
  pty.onExit(()=>{ if (pty===terminal) {terminal=null;emit('termExit',true)} })
})
handle('input',text=>{ if (typeof text==='string') terminal?.write(text) })
handle('resize',(cols,rows)=>terminal?.resize(...dimensions(cols,rows)))
handle('stopTerminal',stopTerminal)

function historyFile(id) { return path.join(data,'chats-'+id+'.dat') }
handle('saveHistory',async (id,chats)=>{
  if ((id !== workspace.id && id !== 'home') || !Array.isArray(chats)) return
  const body = JSON.stringify(chats)
  if (body.length > 10_000_000) throw Error('Chatverlauf zu groß. Entferne ältere Chats.')
  return write(historyFile(id),await seal(body))
})
async function refresh() {
  const project = workspace
  const result = await project.list()
  if (project === workspace) entries = result.entries
  return result
}
async function loadProject(folder) {
  const next = await Workspace.open(folder)
  const listing = await next.list()
  let chats = []
  try { chats = JSON.parse(await unseal(await fs.readFile(historyFile(next.id),'utf8'))) }
  catch (e) { if (e.code!=='ENOENT') throw Error('Der Chatverlauf konnte nicht geladen werden.') }
  stopTerminal()
  workspace = next
  entries = listing.entries
  settings.recent = [next.root, ...settings.recent.filter(x=>x!==next.root)].slice(0,8)
  await persist()
  dirty = false
  return {...listing,root:next.root,id:next.id,name:path.basename(next.root)||next.root,
    sample:next.root===starter,recent:settings.recent,chats}
}
handle('init',async()=>{
  if (!existsSync(starter)) {
    await fs.cp(path.join(__dirname,'..','starter'),starter,{recursive:true})
    await fs.writeFile(path.join(starter,'.gitignore'),'node_modules/\ndist/\n')
  }
  stopTerminal()
  workspace = {id:'home'}
  entries = []
  dirty = false
  let chats = []
  try { chats = JSON.parse(await unseal(await fs.readFile(historyFile('home'),'utf8'))) }
  catch(e) { if(e.code !== 'ENOENT') throw e }
  return {id:'home',name:'Chat',root:'',entries,truncated:false,sample:false,recent:settings.recent,chats}
})
handle('open',async index=>{
  if (controller) throw Error('Beende zuerst die laufende Anfrage.')
  let folder = index==='sample' ? starter : Number.isInteger(index) ? settings.recent[index] : null
  if (!folder) {
    const res = await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory'],title:'Projektordner öffnen'})
    if (res.canceled) return null
    folder = res.filePaths[0]
  }
  return loadProject(folder)
})
handle('refresh',refresh)
handle('read',name=>workspace.read(name))
handle('save',file=>workspace.save(file))
handle('mkdir',name=>workspace.mkdir(name))
handle('search',term=>workspace.search(entries,term))
handle('git',()=>workspace.git())
handle('showFolder',()=>shell.openPath(workspace.root))
handle('exportChat',async text=>{
  const result=await dialog.showSaveDialog(win,{defaultPath:'Zentex Labs.md',filters:[{name:'Markdown',extensions:['md']}]})
  if(result.canceled)return false
  await fs.writeFile(result.filePath,text,'utf8')
  return true
})
handle('dirty',flag=>{ dirty=!!flag })
handle('windowAction',action=>{
  if (action==='min') win.minimize()
  if (action==='max') win.isMaximized() ? win.unmaximize() : win.maximize()
  if (action==='close') win.close()
})

async function launch() {
  if (existsSync(configFile)) settings = JSON.parse(await fs.readFile(configFile,'utf8'))
  Menu.setApplicationMenu(null)
  win = new BrowserWindow({
    title:'Zentex Labs', width:1500,height:960,minWidth:920,minHeight:620,frame:false,show:false,
    backgroundColor:'#101114', icon:path.join(__dirname,'../dist/icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,
      sandbox:true,webSecurity:true,webviewTag:false}
  })
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.session.setPermissionRequestHandler((wc,p,cb)=>cb(false))
  win.on('maximize',()=>emit('windowState',true))
  win.on('unmaximize',()=>emit('windowState',false))
  win.on('close',event=>{
    if (dirty && dialog.showMessageBoxSync(win,{type:'question',title:'Zentex Labs',
      message:'Ungespeicherte Änderungen verwerfen?',buttons:['Zurück','Verwerfen'],defaultId:0,cancelId:0})!==1)
      return event.preventDefault()
    pendingLogin?.abort()
    controller?.abort()
    stopTerminal()
  })
  win.once('ready-to-show',()=>win.show())
  await win.loadFile(path.join(__dirname,'..','dist','index.html'))
}
if (lock) app.whenReady().then(launch).catch(e=>{
  dialog.showErrorBox('Zentex Labs',e.message)
  app.quit()
})
app.on('window-all-closed',()=>writing.finally(()=>app.quit()))
