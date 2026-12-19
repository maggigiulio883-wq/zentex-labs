const http = require('node:http')
const {randomBytes,createHash} = require('node:crypto')
const callback = 'http://127.0.0.1:49371/oauth/callback'
const connections = new Map([['google','google-oauth2'],['github','github'],['apple','apple']])
const random = () => randomBytes(32).toString('base64url')

function validateConfig({domain,clientId}) {
  if(typeof domain!=='string'||typeof clientId!=='string'||
    !/^[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.auth0\.com$/.test(domain)||
    !/^[a-zA-Z0-9_-]{16,128}$/.test(clientId)) throw Error('Auth0-Domain und öffentliche Client-ID prüfen.')
  return {domain,clientId}
}

async function verifyIdentity(token,keys,issuer,clientId,nonce,provider){
  const {jwtVerify}=await import('jose')
  const {payload}=await jwtVerify(token,keys,{
    issuer,audience:clientId,algorithms:['RS256'],maxTokenAge:'5m',
    requiredClaims:['exp','iat','sub','nonce']
  })
  if(payload.nonce!==nonce||payload.aud!==clientId||
     (payload.azp!==undefined&&payload.azp!==clientId)||
     typeof payload.sub!=='string'||!connections.has(provider)||
     !payload.sub.startsWith(connections.get(provider)+'|')) throw Error('Identität nicht bestätigt.')
  return {provider,name:typeof payload.name==='string'?payload.name.slice(0,90):provider,
    expires:Math.min(payload.exp*1000,Date.now()+3600000)}
}

function waitForCode(url,state,signal,open) {
  return new Promise((resolve,reject)=>{
    const server=http.createServer({requestTimeout:10000,headersTimeout:8000},(req,res)=>{
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('Content-Type','text/plain; charset=utf-8')
      const rejectRequest=()=>{res.writeHead(400);res.end('Ungültige Anfrage.')}
      if(req.method!=='GET'||req.headers.host!==new URL(callback).host||
        !req.url.startsWith('/oauth/callback?'))return rejectRequest()
      const params=new URL(req.url,callback).searchParams
      if(params.getAll('state').length!==1||params.get('state')!==state)return rejectRequest()
      if(params.has('error')||params.getAll('code').length!==1||!params.get('code')){
        rejectRequest()
        return finish(Error('Anmeldung abgelehnt oder abgebrochen.'))
      }
      res.setHeader('Connection','close')
      res.end('Du kannst diesen Tab schließen. Zentex Labs prüft die Anmeldung.')
      finish(null,params.get('code'))
    })
    let done=false
    const cancel=()=>finish(Error('Anmeldung abgebrochen oder Zeitlimit erreicht.'))
    function finish(error,code){
      if(done)return
      done=true
      signal.removeEventListener('abort',cancel)
      server.close()
      server.closeIdleConnections()
      if(error)reject(error)
      else resolve(code)
    }
    server.on('error',()=>finish(Error('Lokaler Anmeldeport 49371 nicht verfügbar.')))
    server.listen(49371,'127.0.0.1',()=>{
      if(signal.aborted)return cancel()
      signal.addEventListener('abort',cancel,{once:true})
      open(url).catch(()=>finish(Error('Browser konnte nicht geöffnet werden.')))
    })
  })
}

async function login(config,provider,signal,open){
  if(!connections.has(provider))throw Error('Unbekannter Anmeldeanbieter.')
  const {domain,clientId}=validateConfig(config)
  const issuer='https://'+domain+'/'
  const state=random(),nonce=random(),verifier=random()
  const params=new URLSearchParams({response_type:'code',client_id:clientId,redirect_uri:callback,
    scope:'openid profile',state,nonce,connection:connections.get(provider),
    code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')})
  const code=await waitForCode(issuer+'authorize?'+params,state,signal,open)
  try {
    const response=await fetch(issuer+'oauth/token',{method:'POST',redirect:'error',signal,
      body:new URLSearchParams({grant_type:'authorization_code',code,code_verifier:verifier,
        redirect_uri:callback,client_id:clientId})})
    if(!response.ok)throw Error()
    const {id_token}=await response.json()
    const {createRemoteJWKSet}=await import('jose')
    const keys=createRemoteJWKSet(new URL(issuer+'.well-known/jwks.json'),{timeoutDuration:8000})
    const user=await verifyIdentity(id_token,keys,issuer,clientId,nonce,provider)
    signal.throwIfAborted()
    return user
  } catch {
    throw Error('Anmeldung nicht bestätigt. Prüfe Netzwerk, Auth0-Konfiguration und Anbieter.')
  }
}
module.exports={login,validateConfig,verifyIdentity,waitForCode}
