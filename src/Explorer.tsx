import {useEffect,useMemo,useRef,useState} from 'react'
import {ChevronDown,ChevronRight,ChevronsDownUp,FilePlus2,FolderPlus,RefreshCw,Search} from 'lucide-react'
import {api,base,type Doc,type Entry,errorText,type Git,isDirty,type Project,type Result} from './api'
import {FileIcon,IconButton,Modal} from './ui'
import {diffLines} from 'diff'

type ExplorerProps={project:Project,docs:Doc[],current:string,section:string,git:Git,
  open:(path:string,line?:number)=>void,create:(type:string)=>void,refresh:()=>void}
export function Explorer({project,docs,current,section,git,open,create,refresh}:ExplorerProps){
  const [folders,setFolders]=useState<Set<string>>(new Set(['','src']))
  const [query,setQuery]=useState('')
  const [results,setResults]=useState<Result[]>([])
  const [searching,setSearching]=useState(false)
  const [searchError,setSearchError]=useState('')
  const tree=useMemo(()=>{
    const map=new Map<string,Entry[]>()
    for(const entry of project.entries){
      const parent=entry.name.slice(0,Math.max(0,entry.name.lastIndexOf('/')))
      if(!map.has(parent))map.set(parent,[])
      map.get(parent)!.push(entry)
    }
    return map
  },[project.entries])
  useEffect(()=>{
    if(!current)return
    setFolders(prev=>{
      const next=new Set(prev)
      let folder=''
      next.add('')
      for(const token of current.split('/').slice(0,-1)){folder=folder?folder+'/'+token:token;next.add(folder)}
      return next
    })
  },[current])
  useEffect(()=>{
    setSearchError('');setResults([])
    if(!query.trim()){setSearching(false);return}
    let active=true
    setSearching(true)
    const timer=setTimeout(()=>api.search(query).then(list=>{if(active)setResults(list)})
      .catch(e=>{if(active)setSearchError(errorText(e))}).finally(()=>{if(active)setSearching(false)}),310)
    return ()=>{active=false;clearTimeout(timer)}
  },[query])
  const toggle=(name:string)=>{
    const next=new Set(folders)
    if(next.has(name)) next.delete(name)
    else next.add(name)
    setFolders(next)
  }
  function children(parent:string,depth:number):React.ReactNode {
    if(!folders.has(parent))return null
    return tree.get(parent)?.map(({name,dir})=>{
      const expanded=folders.has(name)
      const doc=docs.find(d=>d.name===name)
      const changed=git.changes.find(g=>g.name===name)
      return <div key={name}>
        <button className={'tree-row '+(name===current?'selected':'')} style={{paddingLeft:8+depth*15}} title={name}
          onClick={()=>dir?toggle(name):open(name)}>
          {dir?(expanded?<ChevronDown size={14}/>:<ChevronRight size={14}/>):<span className="indent"/>}
          <FileIcon name={name} dir={dir} open={expanded}/><span className="truncate">{base(name)}</span>
          {doc&&isDirty(doc)?<span className="dot"/>:changed?<small>{changed.status}</small>:null}
        </button>
        {dir&&children(name,depth+1)}
      </div>
    })
  }
  return <section className="explorer">
    <div className="panel-title"><strong>{section==='files'?'Explorer':section==='git'?'Git':'Suche'}</strong>
      <div className="spacer"/>
      {section==='files'&&<>
        <IconButton title="Neue Datei" onClick={()=>create('file')}><FilePlus2 size={15}/></IconButton>
        <IconButton title="Neuer Ordner" onClick={()=>create('folder')}><FolderPlus size={16}/></IconButton>
        <IconButton title="Alle Ordner einklappen" onClick={()=>setFolders(new Set(['']))}><ChevronsDownUp size={15}/></IconButton>
      </>}
      {section==='git'&&<IconButton title="Aktualisieren" onClick={refresh}><RefreshCw size={15}/></IconButton>}
    </div>
    {section==='files'?<div className="tree">
      <button className="tree-root" onClick={()=>toggle('')}>{folders.has('')?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<span className="truncate">{project.name}</span></button>
      {children('',0)}
      {!project.entries.length&&<p>Leerer Ordner</p>}
      {project.truncated&&<p>Es werden die ersten 10.000 Einträge angezeigt.</p>}
    </div>:section==='search'?<div className="side-list">
      <div className="find"><Search size={14}/><input autoFocus value={query} placeholder="Im Projekt suchen" onChange={e=>setQuery(e.target.value)}/></div>
      <p>{searching?'Suche …':searchError||(query?results.length+' Treffer':'Durchsucht gespeicherte Textdateien.')}</p>
      {results.map(r=><button key={r.name+':'+r.line} title={r.name} onClick={()=>open(r.name,r.line)}>
        <span><FileIcon name={r.name}/>{base(r.name)} · {r.line}</span><code>{r.snippet}</code>
      </button>)}
    </div>:<div className="side-list">
      <p>{git.branch?git.branch+' · '+git.changes.length+' Änderungen':'Kein Git-Repository gefunden.'}</p>
      {git.changes.map(g=><button key={g.name} disabled={g.status.includes('D')} onClick={()=>open(g.name)}>
        <span><FileIcon name={g.name}/>{base(g.name)}<small>{g.status}</small></span><code>{g.name}</code>
      </button>)}
    </div>}
  </section>
}

export type Action={name:string,shortcut?:string,run:()=>void,icon?:React.ReactNode}
export function Palette({commands,entries,open,close}:{commands:Action[],entries:Entry[],open:(path:string)=>void,close:()=>void}) {
  const [query,setQuery]=useState('')
  const [selected,select]=useState(0)
  const active=useRef<HTMLButtonElement>(null)
  const items:Action[]=[...commands,...entries.filter(e=>!e.dir).map(e=>({name:e.name,icon:<FileIcon name={e.name}/>,run:()=>open(e.name)}))]
    .filter(i=>i.name.toLowerCase().includes(query.toLowerCase())).slice(0,70)
  const run=(i:number)=>{if(items[i]){close();items[i].run()}}
  useEffect(()=>{active.current?.scrollIntoView({block:'nearest'})},[selected])
  return <Modal title="Dateien & Befehle" kind="pick palette" close={close}>
    <div className="find"><Search size={16}/><input autoFocus placeholder="Datei oder Befehl suchen …" value={query}
      onChange={e=>{setQuery(e.target.value);select(0)}} onKeyDown={e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();select((selected+(e.key==='ArrowDown'?1:-1)+items.length)%(items.length||1))
        }else if(e.key==='Enter')run(selected)
      }}/></div>
    <div className="pick-list">{items.map((item,i)=><button key={i} ref={i===selected?active:null} className={selected===i?'selected':''} onClick={()=>run(i)}>
      {item.icon}<span className="truncate">{item.name}</span>{item.shortcut&&<kbd>{item.shortcut}</kbd>}
    </button>)}{items.length===0&&<p>Keine Ergebnisse</p>}</div>
  </Modal>
}

export function Review({text,original,docs,project,close,apply}:{
  text:string,original:string,docs:Doc[],project:Project,close:()=>void,apply:(doc:Doc)=>void
}){
  const [name,setName]=useState(original)
  const [doc,setDoc]=useState<Doc|null>(null)
  const [error,setError]=useState('')
  useEffect(()=>{
    setDoc(null);setError('')
    if(!name.trim() || /(^[\\/])|:|(^|[\\/])\.\.([\\/]|$)/.test(name)){setError('Gib einen relativen Projektpfad ein.');return}
    const existing=docs.find(d=>d.name===name)
    if(existing){setDoc(existing);return}
    if(!project.entries.some(e=>e.name===name)){
      setDoc({name,text:'',version:null,saved:''});return
    }
    let valid=true
    api.read(name).then(d=>{if(valid)setDoc({...d,saved:d.text})}).catch(e=>{if(valid)setError(errorText(e))})
    return ()=>{valid=false}
  },[name,docs,project])
  const diff=useMemo(()=>doc?diffLines(doc.text,text,{timeout:150}):null,[doc,text])
  return <Modal title="Änderung prüfen" kind="review" close={close}>
    <label>Zieldatei<input value={name} onChange={e=>setName(e.target.value.replaceAll('\\','/'))}/></label>
    {error&&<div className="error">{error}</div>}
    <p>{doc?.version===null?'Neue Datei':'Gesamter Dateiinhalt wird ersetzt.'} Übernimm den Vorschlag in den Editor und speichere mit Strg + S.</p>
    <div className="diff">{diff?diff.map((part,i)=><pre key={i} className={part.added?'added':part.removed?'removed':''}>
      {part.value.replace(/\n$/,'').split('\n').map(l=>(part.added?'+ ':part.removed?'- ':'  ')+l).join('\n')}
    </pre>):<pre>{text}</pre>}</div>
    <footer><button className="secondary" onClick={close}>Abbrechen</button><button className="primary" disabled={!doc||!!error||text===doc.text} onClick={()=>doc&&apply({...doc,text})}>In Editor übernehmen</button></footer>
  </Modal>
}
