import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {CircleUserRound,ShieldCheck,ArrowUpRight} from 'lucide-react'
import {api,errorText,type Account} from './api'
import {Modal} from './ui'

const providers=[['google','Google'],['apple','Apple'],['github','GitHub']]
export default function AccountButton({open,show,close}:{open:boolean,show:()=>void,close:()=>void}){
  const [account,set]=useState<Account>({})
  const [busy,wait]=useState('')
  const [error,report]=useState('')
  const [setup,edit]=useState(false)
  const [domain,setDomain]=useState('')
  const [clientId,setClient]=useState('')
  const {user,config}=account
  useEffect(()=>{api.account().then(set).catch(e=>report(errorText(e)))},[open])
  useEffect(()=>{
    if(!user)return
    const timer=setTimeout(()=>api.account().then(set),Math.max(0,user.expires-Date.now()+10))
    return ()=>clearTimeout(timer)
  },[user])
  async function run(label:string,fn:()=>Promise<Account>){
    wait(label);report('')
    try{set(await fn());edit(false)}
    catch(e){report(errorText(e))}
    finally{wait('')}
  }
  function dismiss(){
    if(busy)void api.logout().then(set)
    edit(false);report('');close()
  }
  return <>
    <button className="account-button" onClick={show} aria-label={user?'Mein Konto':'Anmelden'} title={user?.name||'Anmelden'}>
      <CircleUserRound size={18}/><span className="truncate">{user?.name||'Anmelden'}</span>
    </button>
    {open&&createPortal(<Modal title={user?'Mein Konto':'Bei Zentex Labs anmelden'} close={dismiss} kind="account">
      {user?<>
        <h3><ShieldCheck color="var(--accent)"/>{user.name}</h3>
        <p>Über {user.provider} angemeldet bis {new Date(user.expires).toLocaleTimeString('de-DE')}. Die Anmeldung im Browser bleibt beim lokalen Abmelden bestehen.</p>
        <button className="secondary" onClick={()=>run('Abmelden',api.logout)}>Lokal abmelden</button>
      </>:setup?<>
        <p>Verwende die öffentlichen Daten einer nativen Auth0-Anwendung. Gib hier niemals ein Client Secret ein.</p>
        <label>Auth0-Domain<input placeholder="projekt.eu.auth0.com" value={domain} onChange={e=>setDomain(e.target.value)}/></label>
        <label>Öffentliche Client-ID<input autoComplete="off" value={clientId} onChange={e=>setClient(e.target.value)}/></label>
        <p>Erlaubte Rückrufadresse</p><code>http://127.0.0.1:49371/oauth/callback</code>
        <footer><button className="secondary" onClick={()=>edit(false)}>Zurück</button><button className="primary" disabled={!!busy} onClick={()=>run('Einrichtung',()=>api.authSetup({domain:domain.trim(),clientId:clientId.trim()}))}>Speichern</button></footer>
      </>:<>
        <p>{config?'Die Anmeldung öffnet deinen Browser über '+config.domain+'.':'Die Anmeldung ist noch nicht eingerichtet. Verbinde zuerst ein Auth0-Projekt.'}</p>
        {providers.map(([id,label])=><button key={id} className="secondary social" disabled={!config||!!busy} onClick={()=>run(label,()=>api.login(id))}>
          {busy===label?'Warte auf '+label+' …':'Mit '+label+' anmelden'}<ArrowUpRight size={16}/>
        </button>)}
        {busy?<button className="secondary" onClick={dismiss}>Abbrechen</button>:<button className="secondary" onClick={()=>{report('');setDomain(config?.domain||'');setClient(config?.clientId||'');edit(true)}}>Auth0 einrichten</button>}
      </>}
      {error&&<p role="alert" className="error">{error}</p>}
      <p>Optionales Profil für diese Sitzung. Chats, Projekte und API-Schlüssel bleiben im lokalen Windows-Profil und sind unabhängig von der Anmeldung verfügbar.</p>
    </Modal>,document.body)}
  </>
}
