const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs/promises')
const { existsSync } = require('node:fs')
const { spawn } = require('node:child_process')

const endpoints = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  openai: 'https://api.openai.com/v1'
}
const providers = ['claude', 'codex', 'ollama', ...Object.keys(endpoints), 'custom']
const cli = id => id === 'claude' || id === 'codex'

// Gemini's catalog may return resource names, but chat completions use bare IDs.
function modelId(id, value) {
  const name = String(value ?? '').trim()
  return id === 'gemini' ? name.replace(/^(?:models\/)+/, '') : name
}

function validate(id, settings) {
  if (!providers.includes(id)) throw Error('Unbekannter Anbieter.')
  const model = modelId(id, settings.model)
  if (/[\x00-\x1f]|^-/u.test(model) || model.length > 200) throw Error('Ungültiger Modellname.')
  if (cli(id)) return {model}
  let url
  try { url = new URL(endpoints[id] || settings.url.trim()) } catch {
    throw Error('Bitte gib eine gültige API-Basis-URL ein.')
  }
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))))
    throw Error('Nutze HTTPS oder eine lokale HTTP-Adresse ohne Zugangsdaten.')
  if (id === 'ollama' && url.pathname === '/') url.pathname = '/v1'
  return {model, url: url.href.replace(/\/+$/,''), stream: settings.stream !== false}
}

function findCLI(id) {
  if (!cli(id)) return null
  const windows = process.platform === 'win32'
  const dirs = [...(process.env.PATH || '').split(path.delimiter),
    path.join(os.homedir(), '.local', 'bin'), path.join(process.env.APPDATA || '', 'npm'),
    path.join(os.homedir(),'.cargo','bin'),path.join(os.homedir(),'scoop','shims'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft','WinGet','Links'),
    path.join(process.env.ProgramFiles || '', 'nodejs')]
  for (const dir of dirs) {
    if (!path.isAbsolute(dir)) continue
    const binary = path.join(dir, windows ? id+'.exe' : id)
    if (existsSync(binary)) return {bin: binary, prefix: []}
    if (!windows) continue
    const module = id === 'codex' ? '@openai/codex/bin/codex.js' : '@anthropic-ai/claude-code/cli.js'
    const script = path.join(dir, 'node_modules', module)
    const node = dirs.filter(path.isAbsolute).map(d=>path.join(d, 'node.exe')).find(existsSync)
    if (node && existsSync(script)) return {bin: node, prefix: [script]}
  }
  return null
}

async function runCLI(id, config, messages, signal, emit) {
  const cmd = findCLI(id)
  if (!cmd) throw Error((id === 'codex' ? 'Codex' : 'Claude Code')+' wurde im Suchpfad nicht gefunden. Prüfe die Installation.')
  const args = id === 'codex'
    ? ['exec','--ephemeral','--ignore-user-config','--sandbox','read-only','--skip-git-repo-check','--color','never']
    : ['-p','--safe-mode','--tools','','--strict-mcp-config','--no-session-persistence','--output-format','text']
  if (config.model) args.push('--model',config.model)
  if (id === 'codex') args.push('-')
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'gg-code-'))
  try {
    await new Promise((resolve,reject)=>{
      signal.throwIfAborted()
      const child = spawn(cmd.bin, [...cmd.prefix, ...args], {cwd,windowsHide:true,stdio:'pipe'})
      let error = '', output = ''
      const stop = () => {
        if (process.platform === 'win32' && child.pid) {
          const killer = spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),
            ['/pid',String(child.pid),'/t','/f'], {windowsHide:true,stdio:'ignore'})
          killer.on('error',()=>child.kill())
        } else child.kill()
      }
      signal.addEventListener('abort',stop,{once:true})
      child.once('error', reject)
      child.stdout.setEncoding('utf8').on('data',chunk=>{
        output += chunk
        if (output.length > 1_000_000) stop()
      })
      child.stderr.setEncoding('utf8').on('data',chunk=>{error = (error+chunk).slice(-1800)})
      child.once('close',code=>{
        signal.removeEventListener('abort',stop)
        if (signal.aborted) return reject(signal.reason)
        if (code !== 0 || !output.trim())
          return reject(Error((error || output || 'Keine CLI-Antwort. Anmeldung im Terminal prüfen.').trim().slice(-800)))
        emit(output.trim())
        resolve()
      })
      child.stdin.on('error',()=>{})
      child.stdin.end(messages.map(m => '['+m.role+']\n'+m.content).join('\n\n'))
    })
  } finally { await fs.rm(cwd, {force:true,recursive:true}).catch(()=>{}) }
}

async function request(id, config, key, route, signal, body, native=false) {
  const {url} = validate(id, config)
  if (endpoints[id] && !key) throw Error('Bitte hinterlege zuerst einen API-Schlüssel.')
  const headers = { 'Content-Type': 'application/json' }
  if (native) headers['x-goog-api-key'] = key
  else if (key) headers.Authorization = 'Bearer '+key
  let response
  try {
    const base = native ? 'https://generativelanguage.googleapis.com/v1beta' : url
    response = await fetch(base+'/'+route, {method:body?'POST':'GET',headers,redirect:'error',
      body:body ? JSON.stringify(body) : undefined,signal})
  } catch (e) {
    signal.throwIfAborted()
    throw Error(id === 'ollama' ? 'Ollama antwortet nicht. Starte Ollama und prüfe die lokale Adresse.' :
      'Verbindung fehlgeschlagen. Prüfe Serveradresse und Netzwerk. '+(e.cause?.code||''))
  }
  if (!response.ok) {
    if (id === 'gemini' && response.status === 404 && body) {
      if (!native && /^[\w.-]+$/.test(config.model)) {
        const parts = m=>({text:m.content})
        const system = body.messages.filter(m=>m.role==='system').map(parts)
        const contents = body.messages.filter(m=>m.role!=='system').map(m=>({
          role:m.role==='assistant'?'model':'user',parts:[parts(m)]
        }))
        return request(id,config,key,'models/'+config.model+':generateContent',signal,
          {contents,systemInstruction:system.length?{parts:system}:undefined},true)
      }
      const hint=config.model==='gemini-2.5-flash-lite'?' Google setzt für dieses Modell frühere Gemini-2.5-Nutzung voraus.':''
      throw Error('HTTP 404 · „'+config.model+'“ ist nicht verfügbar.'+hint+' Wähle über „Modelle laden“ ein anderes Textmodell.')
    }
    const data = await response.json().catch(()=>({}))
    let message = data?.error?.message || data?.message || response.statusText
    if (key) message = String(message).replaceAll(key, '***')
    throw Error('HTTP '+response.status+' · '+String(message).slice(0,480))
  }
  return response
}

async function listModels(id, config, key) {
  if (cli(id)) {
    if (!findCLI(id)) throw Error('CLI nicht gefunden. Prüfe die Installation und starte Zentex Labs neu.')
    return []
  }
  const res = await request(id,config,key,'models',AbortSignal.timeout(15000))
  const data = await res.json()
  if (!Array.isArray(data.data)) throw Error('Ungültige Modellliste. Gib die Modell-ID manuell ein.')
  return [...new Set(data.data.map(m=>m.id).filter(x=>typeof x==='string')
    .map(name=>modelId(id,name)).filter(Boolean))].sort()
}

async function readStream(response, emit) {
  const reader = response.body.pipeThrough(new TextDecoderStream())
  let pending = ''
  for await (const chunk of reader) {
    pending += chunk
    const lines = pending.split(/\r?\n/)
    pending = lines.pop()
    for (const line of lines) if (handle(line)) return
  }
  if (pending) handle(pending)
  function handle(line) {
    if (!line.startsWith('data:')) return
    const raw = line.slice(5).trim()
    if (raw === '[DONE]') return true
    if (!raw) return
    const data = JSON.parse(raw)
    if (data.error) throw Error(data.error.message || 'Stream abgebrochen.')
    const part = data.choices?.[0]?.delta?.content
    if (typeof part === 'string') emit(part)
  }
}

async function complete(id, settings, key, messages, signal, emit) {
  const config = validate(id,settings)
  if (!Array.isArray(messages) || !messages.length || JSON.stringify(messages).length > 500000)
    throw Error('Kontext zu groß. Entferne Dateien oder beginne einen neuen Chat.')
  if (cli(id)) return runCLI(id,config,messages,signal,emit)
  if (!config.model) throw Error('Wähle zuerst ein Modell.')
  const response = await request(id,config,key,'chat/completions',signal,
    {model:config.model,messages,stream:config.stream})
  let count = 0
  function output(part) {
    if (typeof part !== 'string' || !part) return
    count += part.length
    if (count > 1_000_000) throw Error('Die Antwort ist zu lang.')
    emit(part)
  }
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    await readStream(response,output)
  } else {
    const data = await response.json()
    if(id==='gemini' && data.candidates) {
      for(const part of data.candidates[0]?.content?.parts||[]) if(!part.thought) output(part.text)
    } else output(data.choices?.[0]?.message?.content)
  }
  if (!count) throw Error('Keine Textantwort. Prüfe das Modell und die Streaming-Einstellung.')
}

module.exports = {providers,cli,findCLI,validate,complete,listModels}
