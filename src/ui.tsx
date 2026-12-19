import { useEffect, type ReactNode } from 'react'
import { Atom, Braces, CodeXml, File, FileText, Folder, FolderOpen, GitFork, Hash, Info, X, Settings2, Bot, Triangle, Cloud } from 'lucide-react'
import {base} from './api'

export function Mark({size=25}:{size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <g stroke="currentColor" strokeWidth="6.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 17 3 32l14 15M47 17l14 15-14 15"/>
      <path d="m38 9-12 46"/>
    </g>
  </svg>
}

export function FileIcon({name,dir=false,open=false}:{name:string,dir?:boolean,open?:boolean}) {
  const file = base(name)
  const ext = file.split('.').pop()?.toLowerCase()
  if(dir) {
    const color:Record<string,string> = {src:'#76aaff',components:'#b299ef',public:'#e6b96b',data:'#73d5b9',assets:'#e8ab77'}
    const Icon = open ? FolderOpen : Folder
    return <Icon size={16} color={color[file]||'#98a5b6'} fill={(color[file]||'#98a5b6')+'24'} strokeWidth={1.7}/>
  }
  if(file==='package.json') return <Braces size={16} color="#eabd64" strokeWidth={2.25}/>
  if(file==='tsconfig.json') return <Settings2 size={16} color="#699efb"/>
  if(file==='.gitignore') return <GitFork style={{transform:'rotate(45deg)'}} color="#f07e5b" size={15}/>
  if(ext==='md') return <Info size={15} strokeWidth={2.5} color="#70b5ff"/>
  if(ext==='tsx'||ext==='jsx') return <Atom size={16} color="#62cff4" strokeWidth={1.8}/>
  if(ext==='ts'||ext==='js'||ext==='py') return <b className="fileletters" style={{color:ext==='ts'?'#65a5fb':'#e6c560'}}>{ext.toUpperCase()}</b>
  if(ext==='css'||ext==='scss') return <Hash color="#bd97ff" size={16} strokeWidth={2.6}/>
  if(ext==='json') return <Braces size={15} color="#ffcb82"/>
  if(ext==='html'||ext==='svg') return <CodeXml size={16} strokeWidth={2.5} color="#fa916a"/>
  return ext==='txt'?<FileText size={15}/>:<File size={15}/>
}

export function ProviderIcon({id,size=18}:{id:string,size?:number}) {
  const attr={width:size,height:size,viewBox:'0 0 32 32',fill:'none'}
  if (id==='claude') return <svg {...attr}>{Array.from({length:12},(_,i)=>
    <path key={i} d={i%3===0?'M16 16 15 1':'M16 16 16 3'} stroke="#ef9675" strokeWidth={i%2===0?3.5:2.55} strokeLinecap="round" transform={`rotate(${i*30+(i%2?7:2)} 16 16)`}/>)}</svg>
  if (id==='gemini') return <svg {...attr}><defs><linearGradient id="gem" x1="0" x2="1" y1="1" y2="0"><stop stopColor="#ea97eb"/><stop offset="0.5" stopColor="#9683ff"/><stop offset="1" stopColor="#55d5ff"/></linearGradient></defs><path fill="url(#gem)" d="M16 0Q17 15 32 16Q17 17 16 32Q15 17 0 16Q15 15 16 0"/></svg>
  if(id==='codex') return <Cloud size={size} color="#93beff" strokeWidth={2.3}/>
  if(id==='groq') return <span style={{color:'#ff845e',fontWeight:650,fontSize:size,lineHeight:1}}>g</span>
  if(id==='ollama') return <Bot size={size}/>
  if(id==='openrouter') return <GitFork size={size} style={{transform:'rotate(90deg)'}} color="#b9a2ff"/>
  if(id==='openai') return <Atom size={size}/>
  return <Triangle size={size} color="var(--accent)"/>
}

export function IconButton({title,children,onClick,active=false,disabled=false,className=''}:{
  title:string,children:ReactNode,onClick?:()=>void,active?:boolean,disabled?:boolean,className?:string
}) {
  return <button aria-label={title} title={title} onClick={onClick} disabled={disabled}
    className={`icon-btn ${active?'active':''} ${className}`}>{children}</button>
}

export function Modal({title,children,close,kind=''}:{title:string,children:ReactNode,close:()=>void,kind?:string}) {
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){ e.stopImmediatePropagation();close() }}
    window.addEventListener('keydown',onKey,true)
    return ()=>window.removeEventListener('keydown',onKey,true)
  },[close])
  return <div className="backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <div role="dialog" aria-label={title} className={'modal '+kind}>
      <div className="modal-title"><h2>{title}</h2><IconButton title="Schließen" onClick={close}><X size={18}/></IconButton></div>
      {children}
    </div>
  </div>
}
