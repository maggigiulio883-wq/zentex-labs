import path from 'node:path'
import fs from 'node:fs/promises'
import {resedit} from '@electron/packager/resedit'
import {Resvg} from '@resvg/resvg-js'
import pngToIco from 'png-to-ico'
import electron from 'electron'
import {createHash} from 'node:crypto'

if(process.platform!=='win32'||process.arch!=='x64')throw Error('Windows x64 erforderlich.')
const staging=process.argv.includes('--stage')
const out=path.resolve('release',staging?'stage/app':'Zentex Labs')
if(staging){
  await fs.mkdir(path.dirname(out),{recursive:true})
  try { await fs.rename(out,path.join(path.dirname(out),'previous-'+Date.now())) }
  catch(e){if(e.code!=='ENOENT')throw e}
}
const app=path.join(out,'resources','app')
const pkg=JSON.parse(await fs.readFile('package.json','utf8'))
const copy=(from,to,filter)=>fs.cp(from,to,{recursive:true,filter})
const icon=new Resvg(await fs.readFile('public/mark.svg'),{fitTo:{mode:'width',value:256}}).render().asPng()
await fs.writeFile('dist/icon.png',icon)
await fs.writeFile('dist/icon.ico',await pngToIco('dist/icon.png'))

const exe=path.join(out,pkg.productName+'.exe')
const runtimeId=createHash('sha256').update(await fs.readFile(path.join(path.dirname(electron),'version')))
  .update(icon).update(pkg.version).digest('hex')
const stamp=path.join(out,'runtime.txt')
if (await fs.readFile(stamp,'utf8').catch(()=>null)!==runtimeId) {
  await copy(path.dirname(electron),out,file=>!['default_app.asar','electron.exe'].includes(path.basename(file)))
  await fs.copyFile(electron,exe)
  await resedit(exe,{productName:pkg.productName,productVersion:pkg.version,fileVersion:pkg.version,
    iconPath:path.resolve('dist/icon.ico'),win32Metadata:{FileDescription:'Zentex Labs',InternalName:'Zentex Labs',OriginalFilename:'Zentex Labs.exe',CompanyName:'Zentex Labs'}})
  await fs.writeFile(stamp,runtimeId)
}

await fs.mkdir(app,{recursive:true})
const {name,productName,main,version,type}=pkg
await fs.writeFile(path.join(app,'package.json'),JSON.stringify({name,productName,main,version,type}))
for (const part of ['desktop','starter','dist']) {
  if(staging && part!=='dist'){
    const {execFileSync}=await import('node:child_process')
    const files=execFileSync('git',['ls-files','-z','--',part],{encoding:'utf8'}).split('\0').filter(Boolean)
    if(!files.length)throw Error('Keine Quelldateien für '+part)
    for(const file of files)await copy(file,path.join(app,file))
    continue
  }
  await copy(part,path.join(app,part),src=>!['node_modules','.git'].includes(path.basename(src)))
}
for (const part of ['lib','prebuilds/win32-x64','LICENSE','package.json']){
  const src=path.join('node_modules','node-pty',part)
  await copy(src,path.join(app,src),f=>!/\.(pdb|map|test\.js)$/.test(f))
}
const licenses=[]
await copy('node_modules/jose',path.join(app,'node_modules/jose'))
for (const mod of Object.keys({...pkg.devDependencies,...pkg.dependencies})) {
  const dir=path.join('node_modules',mod)
  const license=(await fs.readdir(dir)).find(file=>/^licen[cs]e(\..*)?$/i.test(file))
  if(license)licenses.push(mod+'\n'+await fs.readFile(path.join(dir,license),'utf8'))
}
await fs.writeFile(path.join(out,'THIRD-PARTY-NOTICES.txt'),licenses.join('\n\n'))
console.log('Windows-App erstellt:',exe)
