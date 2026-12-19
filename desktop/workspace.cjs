const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const ignore = new Set(['.git', 'node_modules', '.next', '.venv', '__pycache__', '.cache', '.turbo'])
const binary = /\.(png|ico|jpe?g|gif|webp|bmp|mp[34]|mov|avi|exe|dll|pdf|zip|gz|tar|7z|woff2?|ttf|pdb|node|class|jar|pyc|wasm)$/i
const maxBytes = 2 * 1024 * 1024
const hash = data => createHash('sha256').update(data).digest('hex')

function parts(relative) {
  if (typeof relative !== 'string' || relative.length > 1024) throw Error('Ungültiger Pfad.')
  const names = relative.replaceAll('\\', '/').split('/')
  for (const name of names) {
    if (!name || /[<>:"|?*\x00-\x1f]|[. ]$/.test(name) ||
        /^(\.git|con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
      throw Error('Ungültiger Dateiname oder Pfad außerhalb des Projekts.')
  }
  return names
}

class Workspace {
  constructor(root) {
    this.root = root
    this.id = hash(root).slice(0, 20)
  }

  static async open(folder) {
    const real = await fs.realpath(folder)
    if (!(await fs.stat(real)).isDirectory()) throw Error('Projektordner fehlt.')
    return new Workspace(real)
  }

  async resolve(name, createParents = false) {
    const names = parts(name)
    let target = this.root
    for (const [i, part] of names.entries()) {
      target = path.join(target, part)
      const last = i === names.length - 1
      let info = await fs.lstat(target).catch(err => {
        if (err.code !== 'ENOENT') throw err
      })
      if (!info && !last && createParents) {
        await fs.mkdir(target)
        info = await fs.lstat(target)
      }
      if (info?.isSymbolicLink() || (info && !last && !info.isDirectory()))
        throw Error('Verknüpfungen und ungültige Pfade werden nicht unterstützt.')
      if (info) {
        const rel = path.relative(this.root, await fs.realpath(target))
        if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel))
          throw Error('Pfad außerhalb des Projekts.')
      }
    }
    return target
  }

  async list() {
    const entries = []
    let truncated = false
    const queue = ['']
    while (queue.length && !truncated) {
      const prefix = queue.shift()
      const dir = prefix ? await this.resolve(prefix) : this.root
      const items = await fs.readdir(dir, { withFileTypes: true }).catch(err => {
        if (!prefix) throw err
        return []
      })
      items.sort((a,b) => Number(b.isDirectory()) - Number(a.isDirectory()) ||
        a.name.localeCompare(b.name, 'en', {numeric: true}))
      for (const item of items) {
        if (ignore.has(item.name) || item.isSymbolicLink() || !(item.isDirectory() || item.isFile())) continue
        try { parts(item.name) } catch { continue }
        const file = prefix ? prefix + '/' + item.name : item.name
        entries.push({name: file, dir: item.isDirectory()})
        if (item.isDirectory()) queue.push(file)
        if (entries.length >= 10000) { truncated = true; break }
      }
    }
    return {entries, truncated}
  }

  async read(name) {
    const file = await this.resolve(name)
    const info = await fs.stat(file)
    if (!info.isFile() || info.size > maxBytes || binary.test(name))
      throw Error('Der Editor öffnet UTF-8-Textdateien bis 2 MB.')
    const raw = await fs.readFile(file)
    let text
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(raw) } catch {}
    if (text == null || text.includes('\0')) throw Error('Die Datei enthält keinen gültigen UTF-8-Text.')
    return {name, text: text.replace(/\r\n/g, '\n'), version: hash(raw),
      crlf: text.includes('\r\n'), bom: raw.subarray(0,3).equals(Buffer.from([239,187,191]))}
  }

  async save({name, text, version, crlf, bom}) {
    const file = await this.resolve(name, version === null)
    const data = (bom ? '\uFEFF' : '') + (crlf ? text.replace(/\r?\n/g, '\r\n') : text)
    if (Buffer.byteLength(data) > maxBytes) throw Error('Die Datei ist größer als 2 MB.')
    if (version === null) {
      await fs.writeFile(file, data, {flag: 'wx'})
    } else {
      const handle = await fs.open(file, 'r+')
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes ||
            hash(await handle.readFile()) !== version)
          throw Error('Die Datei wurde extern geändert oder ist verknüpft. Kopiere deine Änderungen und öffne die Datei erneut.')
        const buffer = Buffer.from(data)
        let offset = 0
        while (offset < buffer.length) {
          const {bytesWritten} = await handle.write(buffer, offset, buffer.length - offset, offset)
          if (!bytesWritten) throw Error('Schreiben fehlgeschlagen.')
          offset += bytesWritten
        }
        await handle.truncate(buffer.length)
        await handle.sync()
      } finally { await handle.close() }
    }
    return {version: hash(data)}
  }

  async mkdir(name) {
    await fs.mkdir(await this.resolve(name, true))
  }

  async search(entries, query) {
    if (typeof query !== 'string' || !query.trim()) return []
    const results = []
    let bytes = 0
    const term = query.toLowerCase()
    for (const entry of entries) {
      if (entry.dir || binary.test(entry.name)) continue
      const file = await this.read(entry.name).catch(() => null)
      if (!file) continue
      bytes += file.text.length
      if (bytes > 20_000_000) break
      for (const [index, line] of file.text.split('\n').entries()) {
        const col = line.toLowerCase().indexOf(term)
        if (col < 0) continue
        results.push({name:entry.name, line:index+1, snippet:line.slice(Math.max(0,col-35),col+90).trim()})
        if (results.length >= 150) return results
      }
    }
    return results
  }

  async git() {
    const run = async (...args) => (await promisify(execFile)('git', [
      '-c','core.fsmonitor=false','--no-optional-locks', ...args
    ], {cwd:this.root,windowsHide:true,timeout:6000,maxBuffer:2_000_000})).stdout
    try {
      const branch = (await run('rev-parse','--abbrev-ref','HEAD').catch(() =>
        run('symbolic-ref','--short','HEAD'))).trim()
      const files = (await run('status','--porcelain=v1','--no-renames','--untracked-files=all','-z','.'))
        .split('\0').filter(Boolean)
      const prefix = (await run('rev-parse','--show-prefix')).trim()
      return {branch, changes: files.map(s=>({name:s.slice(3+prefix.length),status:s.slice(0,2).trim()}))}
    } catch { return {branch:'', changes:[]} }
  }
}

module.exports = {Workspace}
