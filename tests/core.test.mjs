import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {Workspace} from '../desktop/workspace.cjs'
import {complete,validate,listModels,findCLI} from '../desktop/providers.cjs'

test('workspace confines paths, skips binaries and checks for external edits',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gg-workspace-'))
  t.after(()=>fs.rm(dir,{recursive:true,force:true}))
  const ws=await Workspace.open(dir)
  for(const name of ['../other','foo/../path','C:\\Users\\file','./x','/abs','file:stream','CON','.git/config']) {
    await assert.rejects(ws.resolve(name))
  }
  await ws.mkdir('a/b')
  const file={name:'a/b/file.txt',text:'Hi\nGG Code',version:null,crlf:true,bom:true}
  await ws.save(file)
  await assert.rejects(ws.save(file))
  const doc=await ws.read(file.name)
  assert.equal(doc.text,file.text)
  assert(doc.bom && doc.crlf)
  await ws.save({...doc,text:'Kürzer'})
  assert.equal((await ws.read(file.name)).text,'Kürzer')
  await assert.rejects(ws.save({...doc,text:'Overwrite'}),/extern geändert/)
  await fs.writeFile(path.join(dir,'bin'),Buffer.from([0,44]))
  await assert.rejects(ws.read('bin'))
  const listing=await ws.list()
  const results=await ws.search(listing.entries,'kür')
  assert.equal(results.length,1)
  assert.equal(results[0].name,doc.name)
})

test('fixed provider endpoints and local HTTP exceptions',()=>{
  assert.equal(validate('groq',{url:'https://example.test/'}).url,'https://api.groq.com/openai/v1')
  assert.equal(validate('gemini',{}).url,'https://generativelanguage.googleapis.com/v1beta/openai')
  assert.equal(validate('ollama',{url:'http://localhost:11434'}).url,'http://localhost:11434/v1')
  for(const url of ['http://example.test/v1','file:///c:/','https://foo:bar@localhost','https://example.test?a=b'])
    assert.throws(()=>validate('custom',{url}))
  assert.throws(()=>validate('codex',{model:'--unwanted'}))
})

test('model discovery, authentication, streaming and normal replies',async t=>{
  const messages=[{role:'user',content:'Hi'}]
  let last
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    last={url,params}
    if (url.endsWith('models')) return Response.json({data:[{id:'one'},{id:'one'},{id:'two'}]})
    if (!JSON.parse(params.body).stream) return Response.json({choices:[{message:{content:'hi'}}]})
    return new Response(new ReadableStream({
      start(c) {
        for(const chunk of ['data: {"choices":[{"delta":{"content":"Hel','lo"}}]}\r\n\r\n','data: {"choices":[{"delta":{"content":"!"}}]}\n\ndata: [DONE]'])
          c.enqueue(new TextEncoder().encode(chunk))
        c.close()
      }
    }),{headers:{'content-type':'text/event-stream; charset=utf-8'}})
  })
  for(const id of ['gemini','groq','openrouter','custom','openai','ollama']){
    const settings={model:'one',url:'http://localhost:11434/v1'}
    const key=id==='ollama'?'':'demo'
    assert.deepEqual(await listModels(id,settings,key),['one','two'])
    if(key)assert.equal(last.params.headers.Authorization,'Bearer demo')
    for (const stream of [false,true]) {
      const out=[]
      await complete(id,{...settings,stream},key,messages,AbortSignal.timeout(2000),chunk=>out.push(chunk))
      assert(last.url.endsWith('/chat/completions'))
      assert.deepEqual(JSON.parse(last.params.body),{model:'one',messages,stream})
      assert.equal(out.join(''),stream?'Hello!':'hi')
    }
  }
})

test('Gemini normalizes saved and listed resource names without changing other providers',async t=>{
  const model='gemini-2.5-flash'
  const saved={model:'models/'+model}
  assert.equal(validate('openrouter',saved).model,saved.model)
  let missing=false
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    if(url.endsWith('/models'))return Response.json({data:[{id:saved.model},{id:model}]})
    if(url.endsWith(':generateContent'))return new Response(null,{status:404})
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions')
    assert.equal(JSON.parse(params.body).model,model)
    if(missing)return new Response(null,{status:404})
    return Response.json({choices:[{message:{content:'ok'}}]})
  })
  assert.deepEqual(await listModels('gemini',saved,'demo'),[model])
  const send=()=>complete('gemini',saved,'demo',[{role:'user',content:'Hallo'}],AbortSignal.timeout(2000),s=>assert.equal(s,'ok'))
  await send()
  missing=true
  await assert.rejects(send(),/404.*gemini-2.5-flash.*Modelle laden/)
})

test('Flash Lite 404 retries the same model natively with chat history',async t=>{
  let answer=''
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    if(url.endsWith('/chat/completions'))return new Response(null,{status:404})
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent')
    assert.equal(params.headers['x-goog-api-key'],'demo')
    const body=JSON.parse(params.body)
    assert.equal(body.systemInstruction.parts[0].text,'system')
    assert.deepEqual(body.contents.map(m=>m.role),['user','model','user'])
    return Response.json({candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'Antwort'}]}}]})
  })
  await complete('gemini',{model:'models/gemini-2.5-flash-lite'},'demo',
    ['system','user','assistant','user'].map(role=>({role,content:role})),AbortSignal.timeout(2000),s=>answer+=s)
  assert.equal(answer,'Antwort')
})

test('errors redact key and cancellation aborts the request',async t=>{
  const signal=new AbortController()
  const settings={model:'free'}
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    params.signal.throwIfAborted()
    return Response.json({error:{message:'failure mySecret'}},{status:401})
  })
  const run=()=>complete('openrouter',settings,'mySecret',[{role:'user',content:'ok'}],signal.signal,()=>{})
  await assert.rejects(run(), e=>e.message.includes('401')&&!e.message.includes('mySecret'))
  signal.abort()
  await assert.rejects(run(),{name:'AbortError'})
})

test('Windows CLI adapters use stdin and a temporary directory, never the project', {
  skip:process.platform!=='win32'
}, async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gg-tools-'))
  const old=process.env.PATH
  t.after(async()=>{
    process.env.PATH=old
    await fs.rm(dir,{recursive:true,force:true})
  })
  process.env.PATH=dir+path.delimiter+path.dirname(process.execPath)
  const prompt='Prüfe "App.tsx" mit Umlauten: äöü und Sonderzeichen & <> |'
  for (const [id,entry] of [['codex','@openai/codex/bin/codex.js'],['claude','@anthropic-ai/claude-code/cli.js']]) {
    const script=path.join(dir,'node_modules',entry)
    await fs.mkdir(path.dirname(script),{recursive:true})
    await fs.writeFile(script,`
      const input=require('node:fs').readFileSync(0,'utf8')
      console.log(JSON.stringify({args:process.argv.slice(2),input,cwd:process.cwd()}))
    `)
    assert.deepEqual(findCLI(id).prefix,[script])
    let response=''
    await complete(id,{model:'model-for-test'},'',[{role:'user',content:prompt}],
      AbortSignal.timeout(10000),chunk=>response+=chunk)
    const {args,input,cwd}=JSON.parse(response)
    assert.notEqual(cwd,process.cwd())
    assert.equal(input,'[user]\n'+prompt)
    assert.equal(args.includes(prompt),false)
    assert(args.includes('model-for-test'))
    assert(args.includes(id==='claude'?'--safe-mode':'read-only'))
    await assert.rejects(fs.stat(cwd))
  }
})
