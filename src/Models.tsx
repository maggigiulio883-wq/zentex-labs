import {useEffect, useState} from 'react'
import {Check, ChevronDown, Eye, EyeOff, KeyRound, LoaderCircle, RefreshCw, ShieldCheck, X} from 'lucide-react'
import {api, type Config, errorText, type Profile} from './api'
import {IconButton, Modal, ProviderIcon} from './ui'

type Provider = {id:string,name:string,url?:string,description:string,placeholder?:string,cli?:boolean,needsKey?:boolean}
export const providers:Provider[] = [
  {id:'claude',name:'Claude Code',description:'Verwendet deine Anmeldung bei Claude Code. Starte bei Bedarf „claude“ im Terminal und melde dich mit /login an.',cli:true},
  {id:'codex',name:'Codex',description:'Verwendet deine Codex-Anmeldung. Zum Anmelden kannst du im Terminal „codex login“ ausführen.',cli:true},
  {id:'ollama',name:'Ollama',description:'Starte Ollama und lade ein Modell. Die Liste zeigt die Modelle deines Servers.',url:'http://127.0.0.1:11434/v1',placeholder:'z. B. qwen3:8b'},
  {id:'gemini',name:'Gemini',description:'Verwende einen API-Schlüssel aus Google AI Studio.',needsKey:true},
  {id:'groq',name:'Groq',description:'Verbinde die GroqCloud mit einem API-Schlüssel aus der Groq Console.',needsKey:true},
  {id:'openrouter',name:'OpenRouter',description:'Mit „openrouter/free“ wählt OpenRouter ein verfügbares Gratis-Modell. Dafür brauchst du einen API-Schlüssel.',needsKey:true},
  {id:'openai',name:'OpenAI',description:'Verwendet die OpenAI API mit separater Abrechnung.',needsKey:true},
  {id:'custom',name:'Eigene API',description:'Für OpenAI-kompatible Server mit Chat Completions, z. B. LM Studio. Nutze HTTPS oder lokales HTTP.',url:'http://127.0.0.1:1234/v1'}
]
export const provider = (id:string)=>providers.find(p=>p.id===id) || providers[0]
export function available(config:Config,id:string) {
  const p=provider(id), profile=config.profiles[id]
  return p.cli ? profile?.installed : !!profile?.model && (!p.needsKey || profile.hasKey)
}
export function modelName(config:Config,id:string) {
  return config.profiles[id]?.model || provider(id).name
}
export function Models({config,active,close,save}:{config:Config,active:string,close:()=>void,save:(config:Config)=>void}) {
  const [id,setId]=useState(active)
  const p=provider(id)
  const [drafts,setDrafts]=useState<Record<string,Profile>>({})
  const draft:Profile = {url:p.url,model:id==='openrouter'?'openrouter/free':'',...config.profiles[id],...drafts[id]}
  const update=(patch:Profile)=>setDrafts(old=>({...old,[id]:{...old[id],...patch}}))
  const [busy,setBusy]=useState(false)
  const [list,setList]=useState<string[]|null>(null)
  const [error,setError]=useState('')
  const [show,setShow]=useState(false)
  const [free,setFree]=useState(true)
  const [filter,setFilter]=useState('')
  const [dropdown,setDropdown]=useState(false)
  useEffect(()=>{setError('');setShow(false);setList(null);setDropdown(false);setFilter('')},[id])
  const change=async(check:boolean)=>{
    setBusy(true);setError('');setList(null)
    try{
      if(check){
        const models=await api.models(id,draft)
        if(id==='openrouter'&&!models.includes('openrouter/free')) models.unshift('openrouter/free')
        setList(models)
        if(!p.cli && models.length) {setDropdown(true);setFilter('')}
      }else{
        if(!p.cli && !draft.model?.trim()) throw Error('Gib eine Modell-ID ein oder lade die Modelle.')
        if(p.needsKey&&!draft.key?.trim()&&!draft.hasKey) throw Error('Ein API-Schlüssel wird benötigt.')
        save(await api.configure(id,draft))
      }
    }catch(e){setError(errorText(e))}
    finally{setBusy(false)}
  }
  const visible = list?.filter(m=>(id!=='openrouter'||!free||m.endsWith(':free')||m==='openrouter/free')&&m.toLowerCase().includes(filter.toLowerCase()))
  return <Modal title="KI-Verbindungen" kind="models" close={close}>
    <div className="models-layout">
      <nav>{providers.map(item=><button className={item.id===id?'selected':''} key={item.id} disabled={busy} onClick={()=>setId(item.id)}>
        <ProviderIcon id={item.id}/>{item.name}{item.id===active&&<Check size={14}/>}
      </button>)}</nav>
      <section>
        <h3><ProviderIcon size={24} id={id}/>{p.name}</h3>
        <p>{p.description}</p>
        {p.cli&&<small>Die CLI läuft auf diesem PC mit deinem eigenen Konto. Anfragen können an den Cloud-Dienst des Anbieters gehen.</small>}
        {id==='ollama'&&<small>Für lokale Verarbeitung wähle ein heruntergeladenes Modell auf 127.0.0.1. Cloud-Modelle können Daten an externe Server senden.</small>}
        {p.cli ? <div className={'cli-state '+(draft.installed||list?'ok':'')}>
          <span className="dot"/>{draft.installed||list?'CLI gefunden · Anmeldung beim Senden prüfen':'CLI nicht gefunden · Installation prüfen'}</div> :
          <>
            {p.url&&<label>API-Basis-URL<input value={draft.url||''} onChange={e=>{update({url:e.target.value});setList(null)}}/></label>}
            {id==='ollama'&&<button className="textbtn" onClick={()=>{update({url:p.url,model:'',key:'',removeKey:!!draft.hasKey});setList(null);setDropdown(false)}}>Ollama auf diesem PC verwenden</button>}
            <label>API-Schlüssel{!p.needsKey&&' (optional)'}
              <span className="key-entry"><input type={show?'text':'password'} autoComplete="off" placeholder={draft.hasKey&&!draft.removeKey?'••••••••  gespeichert':'Schlüssel einfügen'} value={draft.key||''}
                onChange={e=>update({key:e.target.value})}/>
                <IconButton title={show?'Verbergen':'Anzeigen'} onClick={()=>setShow(!show)}>{show?<EyeOff size={16}/>:<Eye size={16}/>}</IconButton>
              </span>
            </label>
            {draft.hasKey&&<button className="textbtn" onClick={()=>update({key:'',removeKey:!draft.removeKey})}>{draft.removeKey?'Schlüssel behalten':'Gespeicherten Schlüssel entfernen'}</button>}
          </>}
        <label>Modell-ID{p.cli&&' (optional)'}
          <span className="key-entry">
            <input spellCheck={false} value={draft.model||''} placeholder={p.cli?'CLI-Standard':p.placeholder||'Modell wählen oder ID eingeben'} onChange={e=>update({model:e.target.value})}/>
            {!p.cli&&<IconButton title="Modellliste" disabled={busy} onClick={()=>list?setDropdown(!dropdown):change(true)}><ChevronDown size={16}/></IconButton>}
          </span>
        </label>
        {dropdown&&list&&<div className="model-dropdown">
          <div className="row"><input autoFocus placeholder="Modelle durchsuchen" value={filter} onChange={e=>setFilter(e.target.value)}/>
            <IconButton title="Liste schließen" onClick={()=>setDropdown(false)}><X size={16}/></IconButton></div>
          {id==='openrouter'&&<label className="row"><input type="checkbox" checked={free} onChange={e=>setFree(e.target.checked)}/>Nur kostenlose Modelle</label>}
          <div>{visible?.map(m=><button key={m} onClick={()=>{update({model:m});setDropdown(false)}}>{m}</button>)}{!visible?.length&&<p>Kein passendes Modell.</p>}</div>
        </div>}
        {p.cli?<small><ShieldCheck size={15}/>Separater Arbeitsordner. Änderungen werden im Editor geprüft.</small>:
          <small><KeyRound size={14}/>Schlüssel werden lokal verschlüsselt gespeichert.</small>}
        {id==='custom'&&<label className="row"><input type="checkbox" checked={draft.stream!==false} onChange={e=>update({stream:e.target.checked})}/>Antwort streamen</label>}
        {error&&<div className="error">{error}</div>}
        {list&&!p.cli&&!dropdown&&<div className="ok">{list.length} Modelle gefunden</div>}
        <footer><button className="secondary" disabled={busy} onClick={()=>change(true)}>{busy?<LoaderCircle className="spin" size={15}/>:<RefreshCw size={14}/>}{p.cli?'CLI prüfen':'Modelle laden'}</button>
          <button className="primary" disabled={busy} onClick={()=>change(false)}>{draft.removeKey&&!draft.key?'Entfernen':'Auswählen'}</button>
        </footer>
      </section>
    </div>
  </Modal>
}
