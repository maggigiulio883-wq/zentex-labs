import {createRoot} from 'react-dom/client'
import {lazy,Suspense,useEffect,useRef,useState,type MouseEvent as ReactMouseEvent} from 'react'
import {Boxes,Check,ChevronDown,ChevronRight,ChevronsLeftRightEllipsis,Copy,FilePlus2,Files,FolderClosed,FolderOpen,GitBranch,LoaderCircle,Minus,PanelBottom,PanelLeft,PanelRight,RefreshCw,Save,Search,Settings,Square,SquareTerminal,WrapText,X} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import {api,base,type Config,desktop,type Doc,errorText,type Git,isDirty,type Project} from './api'
import {FileIcon,IconButton,Mark,Modal} from './ui'
import {Explorer,Palette,Review,type Action} from './Explorer'
import {CodeEditor,language,states} from './Editor'
import {Models} from './Models'
import Chat from './Chat'
import AccountButton from './Account'
import './styles.css'
import './assistant.css'
import './dialogs.css'
import './themes.css'
import './labs.css'
import {CodeXml, FlaskConical, Scan, ArrowUpRight, FolderPlus} from 'lucide-react'
import {Palette as Paint, MessageCircle} from 'lucide-react'
const Terminal=lazy(()=>import('./Terminal'))

function useSize(initial:number,min:number,max:number,axis:'left'|'right'|'up'){
  const [size,setSize]=useState(initial)
  function start(e:ReactMouseEvent){
    e.preventDefault()
    const move=(ev:MouseEvent)=>{
      const delta=axis==='up'?e.clientY-ev.clientY:(ev.clientX-e.clientX)*(axis==='left'?1:-1)
      setSize(Math.min(max,Math.max(min,size+delta)))
    }
    const end=()=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',end);document.body.style.userSelect=''}
    document.body.style.userSelect='none'
    window.addEventListener('mousemove',move);window.addEventListener('mouseup',end)
  }
  return {size,start}
}
function App(){
  const [chatMode,setChatMode]=useState(true)
  const [library,setLibrary]=useState<Project>()
  const [zen,setZen]=useState(false)
  const mode=(chat:boolean)=>{setChatMode(chat);setProjectMenu(false);setZen(false)}
  const home=useRef(false)
  const [theme,setTheme]=useState(localStorage.getItem('theme')||'Flieder')
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('theme',theme)},[theme])
  const [project,setProject]=useState<Project>()
  const [config,setConfig]=useState<Config>({profiles:{},active:''})
  const [docs,setDocs]=useState<Doc[]>([])
  const [current,setCurrent]=useState('')
  const [git,setGit]=useState<Git>({branch:'',changes:[]})
  const [section,setSection]=useState('files')
  const [left,setLeft]=useState(true)
  const [right,setRight]=useState(true)
  const [expanded,expand]=useState(false)
  const [term,setTerm]=useState(false)
  const [mounted,mount]=useState(false)
  const [termFull,full]=useState(false)
  const [maximized,maximize]=useState(false)
  const [cursor,setCursor]=useState({line:1,col:1,selection:''})
  const [jump,setJump]=useState<{name:string,line:number}|null>(null)
  const [modal,setModal]=useState('')
  const [target,setTarget]=useState('')
  const [busy,setBusy]=useState(false)
  const [proposal,setProposal]=useState({text:'',path:''})
  const [notice,notify]=useState('')
  const [size,setSize]=useState(Number(localStorage.getItem('font-size'))||14)
  const [wrap,wordWrap]=useState(localStorage.getItem('wrap')==='true')
  const [newName,setNewName]=useState('')
  const [creating,createBusy]=useState(false)
  const [problem,setProblem]=useState('')
  const [saving,setSaving]=useState('')
  const [projectMenu,setProjectMenu]=useState(false)
  const close=()=>setModal('')
  const file=docs.find(d=>d.name===current)
  const dirty=docs.some(isDirty)
  const active=config.active||(config.profiles.claude?.installed?'claude':config.profiles.codex?.installed?'codex':'ollama')
  const rightWidth=useSize(Math.max(345,Math.min(450,Math.round(innerWidth*.29))),310,660,'right')
  const leftWidth=useSize(innerWidth<1230?190:222,165,385,'left')
  const termHeight=useSize(205,105,450,'up')
  const tab=useRef<HTMLDivElement>(null)
  const latest=useRef(0)
  const projectId=useRef('')
  const fail=(e:unknown)=>notify(errorText(e))
  const showModels=(id=active)=>{setTarget(id);setModal('models')}
  const showTerminal=(visible:boolean)=>{
    if(visible){mount(true);expand(false)}
    setTerm(visible)
  }
  const togglePanel=(name:string)=>{
    setLeft(!left||section!==name);setSection(name);expand(false)
    if(name==='git')api.git().then(setGit).catch(fail)
  }
  const toggleRight=()=>{if(expanded)expand(false);else setRight(!right)}
  const create=(type:string)=>{setProblem('');setNewName('');setModal(type)}
  const changeDoc=(doc:Doc)=>{
    setDocs(old=>old.some(d=>d.name===doc.name)?old.map(d=>d.name===doc.name?doc:d):[...old,doc])
    setCurrent(doc.name);expand(false);full(false)
  }
  async function open(path:string,line?:number){
    const token=++latest.current
    try {
      const existing=docs.find(d=>d.name===path)
      if(!existing){
        const doc=await api.read(path)
        if(token!==latest.current)return
        changeDoc({...doc,saved:doc.text})
      }else{setCurrent(path);expand(false);full(false)}
      setJump(line?{name:path,line}:null)
    }catch(e){fail(e)}
  }
  async function refresh(){
    if(home.current)return
    const id=projectId.current
    try{
      const data=await api.refresh()
      if(id===projectId.current)setProject(p=>p&&({...p,...data}))
      const git=await api.git()
      if(id===projectId.current)setGit(git)
    }catch(e){fail(e)}
  }
  async function loadProject(p:Project){
    ++latest.current
    home.current=p.id==='home';setRight(true);setCursor({line:1,col:1,selection:''});projectId.current=p.id
    setProject(p);setDocs([]);setCurrent('');states.clear()
    setTerm(false);mount(false);full(false);setLeft(true);setSection('files');expand(false)
    setGit({branch:'',changes:[]})
    if(home.current){setLibrary(p);mode(true);return}
    mode(false)
    api.git().then(g=>{if(projectId.current===p.id)setGit(g)}).catch(fail)
    const paths=p.sample?['src/App.tsx','src/index.css','package.json']:['README.md','src/App.tsx','main.py','index.html','package.json']
    const present=paths.filter(name=>p.entries.some(e=>e.name===name)).slice(0,p.sample?3:1)
    const initial=await Promise.all(present.map(name=>api.read(name).catch(()=>null)))
    if(projectId.current!==p.id)return
    const opened=initial.filter(d=>d!=null).map(d=>({...d,saved:d.text}))
    setDocs(opened);setCurrent(opened[0]?.name||'')
  }
  async function choose(index?:number|'sample'|'home'){
    setProjectMenu(false)
    if(index==='home'){mode(true);return}
    if(saving||busy)return notify('Beende zuerst den laufenden Vorgang.')
    if(dirty&&!confirm('Ungespeicherte Änderungen verwerfen und das Projekt wechseln?'))return
    if(mounted&&!confirm('Das Terminal wird beim Projektwechsel beendet. Fortfahren?'))return
    try {const p=await api.open(index);if(p)await loadProject(p)}catch(e){fail(e)}
  }
  async function save(){
    if(!file||saving||!isDirty(file))return
    setSaving(file.name)
    try{
      const {version}=await api.save(file)
      setDocs(prev=>prev.map(d=>d.name===file.name?{...d,version,saved:file.text}:d))
      refresh()
    }catch(e){fail(e)}finally{setSaving('')}
  }
  function closeFile(doc:Doc){
    if(doc.name===saving || (isDirty(doc)&&!confirm('Änderungen an '+base(doc.name)+' verwerfen?')))return
    const rest=docs.filter(d=>d!==doc)
    setDocs(rest)
    if(doc.name===current)setCurrent(rest[Math.min(rest.length-1,docs.indexOf(doc))]?.name||'')
    requestAnimationFrame(()=>states.delete(doc.name))
  }
  async function newEntry(){
    if(creating)return
    const name=newName.trim().replaceAll('\\','/')
    if(!name)return
    createBusy(true)
    try{
      if(modal==='file'){
        if(docs.some(d=>d.name===name))throw Error('Diese Datei ist bereits geöffnet.')
        const doc={name,text:'',version:null,saved:''}
        const result=await api.save(doc)
        changeDoc({...doc,...result})
      }else await api.mkdir(name)
      setSection('files');setLeft(true);refresh();close()
    }catch(e){setProblem(errorText(e))}finally{createBusy(false)}
  }
  useEffect(()=>{
    if(!desktop)return
    api.settings().then(setConfig).catch(fail)
    api.init().then(loadProject).catch(fail)
    const off=api.windowState(maximize)
    const focus=()=>{if(projectId.current)refresh()}
    window.addEventListener('focus',focus)
    return ()=>{off();window.removeEventListener('focus',focus)}
  },[])
  useEffect(()=>{if(desktop)api.dirty(dirty)},[dirty])
  useEffect(()=>{if(notice&&project){const t=setTimeout(()=>notify(''),6500);return ()=>clearTimeout(t)}},[notice,project])
  useEffect(()=>{tab.current?.scrollIntoView({block:'nearest',inline:'nearest'})},[current])
  useEffect(()=>{
    localStorage.setItem('font-size',String(size));localStorage.setItem('wrap',String(wrap))
    document.documentElement.style.setProperty('--code-size',size+'px')
  },[size,wrap])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.key==='Escape'){setProjectMenu(false);return}
      if(modal||!e.ctrlKey)return
      const k=e.key.toLowerCase()
      if(k==='1'||k==='2'){e.preventDefault();mode(k==='1');return}
      if(!chatMode&&!home.current&&e.shiftKey&&k==='z'){e.preventDefault();setZen(!zen);return}
      if((chatMode||home.current)&&!['o','l',','].includes(k))return
      const shortcuts:Record<string,()=>void>={
        'k':()=>setModal('palette'),'p':()=>setModal('palette'),'s':save,'o':()=>choose(),
        'b':()=>setLeft(!left),'j':()=>showTerminal(!term),'l':()=>setRight(true),
        'n':()=>create('file'),'w':()=>{if(file)closeFile(file)},',':()=>setModal('preferences')
      }
      if(e.shiftKey&&k==='f'){e.preventDefault();setSection('search');setLeft(true);expand(false);return}
      if(shortcuts[k]){e.preventDefault();shortcuts[k]()}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  if(!project)return <div className="loading"><Mark size={42}/>{!desktop?'Starte die Desktop-App über Zentex Labs.exe oder npm start.':notice||'Projekt wird geöffnet …'}</div>
  const commands:Action[]=[
    {name:'Ordner öffnen',run:()=>choose(),shortcut:'Strg O',icon:<FolderOpen/>},
    {name:'Neue Datei',run:()=>create('file'),shortcut:'Strg N',icon:<FilePlus2/>},
    {name:'Datei speichern',run:save,shortcut:'Strg S',icon:<Save/>},
    {name:'Modelle & Anbieter',run:()=>showModels(),icon:<Boxes/>},
    {name:'Terminal umschalten',run:()=>showTerminal(!term),shortcut:'Strg J',icon:<SquareTerminal/>},
    {name:'Projekt aktualisieren',run:refresh,icon:<RefreshCw/>},
    {name:'Zeilenumbruch umschalten',run:()=>wordWrap(!wrap),icon:<WrapText/>},
    {name:'Einstellungen',run:()=>setModal('preferences'),shortcut:'Strg ,',icon:<Settings/>}
  ]
  const start=project.id==='home'
  const showLeft=!zen&&!start&&left&&!expanded
  const showRight=!zen&&(right||expanded)
  const toggleMax=()=>api.windowAction('max')
  return <main className={chatMode?"app home":start?"app lobby":zen?"app zen":"app"}>
    <header className="titlebar" onDoubleClick={e=>{if(e.target===e.currentTarget)toggleMax()}}>
      <div className="brand"><img width="32" height="32" src="./mark.svg" alt=""/><b>Zentex Labs</b></div>
      <nav className="modes" aria-label="Ansicht">
        <button aria-pressed={chatMode} title="Chat (Strg+1)" onClick={()=>mode(true)}><MessageCircle size={16}/>Chat</button>
        <button aria-pressed={!chatMode} title="Code (Strg+2)" onClick={()=>mode(false)}><CodeXml size={17}/>Code</button>
      </nav>
      <span className="vline"/>
      <button title={(start||chatMode)?"Projekt öffnen":"Projekt wechseln"} className="project-btn" onClick={()=>start||chatMode?choose():setProjectMenu(true)}>
        <FolderClosed size={15}/><span className="truncate">{(start||chatMode)?"Projekt öffnen":project.name}</span>{!start&&!chatMode&&<ChevronDown size={13}/>}
      </button>
      {(start||chatMode)&&<IconButton title="Projektmenü" onClick={()=>setProjectMenu(true)}><ChevronDown size={15}/></IconButton>}
      {projectMenu&&<>
        <div className="outside" onClick={()=>setProjectMenu(false)}/>
        <div className="popover projects">
          <button onClick={()=>choose()}><FolderOpen size={16}/>Ordner öffnen …<kbd>Strg O</kbd></button>
          {!start&&<button onClick={()=>choose('home')}><MessageCircle size={16}/>Zurück zum Chat</button>}
          {!start&&<button onClick={()=>{setProjectMenu(false);api.showFolder().then(notify)}}><FolderClosed size={15}/>Im Explorer anzeigen</button>}
          {!start&&<button onClick={()=>{setProjectMenu(false);refresh()}}><RefreshCw size={15}/>Aktualisieren</button>}
          <hr/><strong>Zuletzt geöffnet</strong>
          {project.recent.map((path,i)=><button onClick={()=>start||i?choose(i):mode(false)} key={path} title={path}><FolderClosed size={15}/><span className="truncate">{base(path)}</span>{!start&&!i&&<Check size={14}/>}</button>)}
          {!project.sample&&<button onClick={()=>choose('sample')}>Beispielprojekt öffnen</button>}
        </div>
      </>}
      <button className="command" aria-label="Datei oder Befehl suchen" title="Suchen (Strg+K)" onClick={()=>setModal('palette')}><Search size={16}/></button>
      <div className="spacer"/>
      <AccountButton open={modal==='account'} show={()=>setModal('account')} close={close}/>
      {(start||chatMode)&&<IconButton title="Einstellungen" className="home-settings" onClick={()=>setModal('preferences')}><Settings size={19}/></IconButton>}
      <div className="layouts"><IconButton title="Fokusmodus (Strg+Shift+Z)" active={zen} onClick={()=>{expand(false);setZen(!zen)}}><Scan size={16}/></IconButton>
        <IconButton title="Seitenleiste (Strg+B)" active={showLeft} onClick={()=>{setLeft(!showLeft);expand(false)}}><PanelLeft size={16}/></IconButton>
        <IconButton title="Terminal (Strg+J)" active={term} onClick={()=>showTerminal(!term)}><PanelBottom size={16}/></IconButton>
        <IconButton title="Assistent (Strg+L)" active={showRight} onClick={toggleRight}><PanelRight size={16}/></IconButton>
      </div>
      <div className="win-controls"><button aria-label="Minimieren" onClick={()=>api.windowAction('min')}><Minus size={15}/></button>
        <button aria-label="Maximieren" onClick={toggleMax}>{maximized?<Copy size={12}/>:<Square size={12}/>}</button>
        <button aria-label="Beenden" onClick={()=>api.windowAction('close')}><X size={16}/></button></div>
    </header>
    {library&&<div className="library" hidden={!chatMode}>
      <Chat openProject={()=>choose()} project={library} docs={[]} selection="" config={config} active={active} setConfig={setConfig}
        settings={showModels} busy={busy} setBusy={setBusy} expanded={false} expand={()=>mode(false)}
        visible={chatMode} review={(text,path)=>{setProposal({text,path:path||'Code'});setModal('snippet')}}/>
    </div>}
    {!chatMode&&start&&<section className="launchpad">
      <div className="launch-inner">
        <div className="launch-icon"><CodeXml size={36}/></div>
        <h1>Woran möchtest du arbeiten?</h1>
        <p>Öffne einen Projektordner oder erkunde den Editor mit Zentex.</p>
        <div className="launch-actions">
          <button className="primary" onClick={()=>choose()}><FolderPlus size={18}/>Ordner öffnen</button>
          <button className="secondary" onClick={()=>choose('sample')}><FlaskConical size={17}/>Beispiel ausprobieren</button>
        </div>
        {!!project.recent.length&&<h3>Zuletzt geöffnet</h3>}
        {project.recent.map((path,i)=><button className="recent-project" key={path} onClick={()=>choose(i)}><FolderClosed size={21}/><span>{base(path)}<small className="truncate">{path}</small></span><ArrowUpRight size={17}/></button>)}
      </div>
    </section>}
    <div className="workspace" style={{display:chatMode||start?'none':'flex'}}>
      {!start&&<> <nav className="rail">
        <IconButton title="Explorer" active={showLeft&&section==='files'} onClick={()=>togglePanel('files')}><Files/></IconButton>
        <IconButton title="Suche (Strg+Shift+F)" active={showLeft&&section==='search'} onClick={()=>togglePanel('search')}><Search/></IconButton>
        <IconButton title="Git-Änderungen" active={showLeft&&section==='git'} onClick={()=>togglePanel('git')}><GitBranch/></IconButton>
        <IconButton title="Terminal" active={term&&!expanded} onClick={()=>showTerminal(!term)}><SquareTerminal/></IconButton>
        <div className="spacer"/>
        <IconButton title="Modelle & Anbieter" onClick={()=>showModels()}><Boxes/></IconButton>
        <IconButton title="Einstellungen" onClick={()=>setModal('preferences')}><Settings/></IconButton>
      </nav>
      <div className="left" style={{width:leftWidth.size,display:showLeft?'block':'none'}}>
        <Explorer key={project.id} project={project} docs={docs} current={current} section={section} git={git} open={open} create={create} refresh={refresh}/>
        <div className="grip left-grip" onMouseDown={leftWidth.start}/>
      </div>
      <div className="center" style={{display:expanded?'none':'flex'}}>
        <section className="edit-pane" style={{display:term&&termFull?'none':'flex'}}>
          <div className="tabs">
            <div className="tab-list" onWheel={e=>{e.currentTarget.scrollLeft+=e.deltaY}}>
              {docs.map(doc=><div ref={doc===file?tab:null} className={'tab '+(doc===file?'chosen':'')} key={doc.name} title={doc.name}>
                <button onClick={()=>{setCurrent(doc.name);setJump(null)}}><FileIcon name={doc.name}/>{base(doc.name)}</button>
                <button className="close-tab" aria-label={'Schließen '+doc.name} onClick={()=>closeFile(doc)}>{isDirty(doc)?<span className="dot"/>:<X size={13}/>}</button>
              </div>)}
            </div>
            <div className="spacer"/>
            <IconButton title="Datei speichern (Strg+S)" disabled={!file||!isDirty(file)||!!saving} onClick={save}>{saving?<LoaderCircle className="spin" size={15}/>:<Save size={15}/>}</IconButton>
            <IconButton title="Zeilenumbruch" active={wrap} onClick={()=>wordWrap(!wrap)}><WrapText size={16}/></IconButton>
          </div>
          {file?<>
            <div className="crumbs">
              {current.split('/').slice(0,-1).map((part,i)=><span key={i}>{part}<ChevronRight size={12}/></span>)}
              <FileIcon name={current}/><span className="truncate">{base(current)}</span>
            </div>
            <CodeEditor file={file} jump={jump} wordWrap={wrap}
              onChange={(name,text)=>setDocs(items=>items.map(d=>d.name===name?{...d,text}:d))}
              onCursor={(line,col,selection)=>setCursor({line,col,selection})}/>
          </>:<div className="empty-editor">
            <Mark size={66}/><h2>{project.name}</h2>
            <button onClick={()=>setModal('palette')}>Datei suchen <kbd>Strg K</kbd></button>
            <button onClick={()=>create('file')}>Neue Datei <kbd>Strg N</kbd></button>
            <button onClick={()=>choose()}>Ordner öffnen <kbd>Strg O</kbd></button>
          </div>}
        </section>
        {mounted&&<Suspense><div className="term-wrap" style={{display:term?'flex':'none',height:termFull?'100%':undefined}}>
          {!termFull&&<div className="grip term-grip" onMouseDown={termHeight.start}/>}
          <Terminal key={project.id} visible={term} hide={()=>setTerm(false)} full={termFull} toggleFull={()=>full(!termFull)} height={termHeight.size}/>
        </div></Suspense>}
      </div>
      </>}<div className={'right '+(start||expanded?'expanded':'')} style={{width:expanded?'auto':rightWidth.size,display:showRight?'flex':'none'}}>
        {!start&&!expanded&&<div className="grip right-grip" onMouseDown={rightWidth.start}/>}
        {!start&&<Chat visible={!chatMode} openProject={()=>choose()} key={project.id} project={project} config={config} active={active} setConfig={setConfig} file={file} docs={docs} selection={cursor.selection}
          settings={showModels} busy={busy} setBusy={setBusy} expanded={expanded} expand={()=>expand(!expanded)}
          review={(text,path)=>{if(start){notify('Öffne zuerst ein Projekt oder kopiere den Code.');return}setProposal({text,path:path||current||'neu.txt'});setModal('review')}}/>}
      </div>
    </div>
    <footer className="status" hidden={start||chatMode}>
      <button onClick={()=>togglePanel('git')}><GitBranch size={13}/>{git.branch||'Lokal'}</button>
      <span className="vline"/>
      <button onClick={dirty?save:refresh}>{dirty?<span className="dot"/>:<Check size={14} color="var(--accent)"/>}{dirty?'Ungespeichert':'Gespeichert'}</button>
      <div className="spacer"/>
      {file&&<><span>Zeile {cursor.line}, Spalte {cursor.col}</span><span>UTF-8</span><span>{file.crlf?'CRLF':'LF'}</span><span><ChevronsLeftRightEllipsis size={15}/>{language(file.name)}</span></>}
      <span className="vline"/><button onClick={()=>showModels()}><span className="dot"/>{busy?'Antwort läuft':'Bereit'}</button>
    </footer>
    {notice&&<div className="toast">{notice}<IconButton title="Schließen" onClick={()=>notify('')}><X size={15}/></IconButton></div>}
    {modal==='palette'&&<Palette commands={commands} entries={project.entries} open={open} close={close}/>}
    {modal==='models'&&<Models config={config} active={target} close={close} save={config=>{setConfig(config);close()}}/>}
    {modal==='snippet'&&<Modal title="Codevorschau" kind="review" close={close}>
      <div className="diff"><pre>{proposal.text}</pre></div>
      <footer><button className="secondary" onClick={()=>navigator.clipboard.writeText(proposal.text).then(()=>notify('Code kopiert'))}>Kopieren</button>
        {!start&&<button className="primary" onClick={()=>{mode(false);setProposal({...proposal,path:proposal.path==='Code'?current||'neu.txt':proposal.path});setModal('review')}}>Im Projekt prüfen</button>}
      </footer>
    </Modal>}
    {modal==='review'&&<Review text={proposal.text} original={proposal.path} docs={docs} project={project} close={close} apply={doc=>{changeDoc(doc);close()}}/>}
    {(modal==='file'||modal==='folder')&&<Modal title={modal==='file'?'Neue Datei':'Neuer Ordner'} close={close}>
      <label>Pfad im Projekt<input autoFocus placeholder={modal==='file'?'src/utils.ts':'src/utils'} value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')newEntry()}}/></label>
      {problem&&<div className="error">{problem}</div>}<footer><button className="primary" disabled={!newName.trim()||creating} onClick={newEntry}>Erstellen</button></footer>
    </Modal>}
    {modal==='preferences'&&<Modal title="Einstellungen" kind="preferences" close={close}>
      <h3><Paint size={20}/>Farbschema</h3>
      <p>Wähle die Farben für Chat und Editor.</p>
      <div className="swatches">{['Mint','Ozean','Flieder','Abendrot'].map(t=>
        <button key={t} data-theme={t} aria-pressed={theme===t} onClick={()=>setTheme(t)}>
          <div className="preview"><i/><i/><i/><i/></div>
          <span>{t}{theme===t&&<Check size={16}/>}</span>
        </button>)}</div>
      <h3><ChevronsLeftRightEllipsis size={20}/>Editor</h3>
      <label>Schriftgröße im Editor · {size} px<input type="range" min="11" max="22" value={size} onChange={e=>setSize(Number(e.target.value))}/></label>
      <label className="row"><input type="checkbox" checked={wrap} onChange={e=>wordWrap(e.target.checked)}/>Lange Zeilen umbrechen</label>
      <button className="secondary connections" onClick={()=>showModels()}><Boxes size={19}/>KI-Verbindungen<div className="spacer"/><ChevronRight size={17}/></button>
      <p>Zentex Labs 1.1 · Windows</p>
    </Modal>}
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)

