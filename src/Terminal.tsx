import {useEffect,useRef,useState} from 'react'
import {Terminal as Xterm} from '@xterm/xterm'
import {FitAddon} from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import {api,errorText} from './api'
import {IconButton} from './ui'
import {ChevronDown,ChevronUp,RotateCcw,SquareTerminal,X} from 'lucide-react'

export default function Terminal({visible,hide,full,toggleFull,height}:{visible:boolean,hide:()=>void,full:boolean,toggleFull:()=>void,height:number}) {
  const el=useRef<HTMLDivElement>(null)
  const term=useRef<Xterm|null>(null)
  const [instance,restart]=useState(0)
  useEffect(()=>{
    const x=new Xterm({fontFamily:'"JetBrains Mono Variable", Consolas, monospace',fontSize:13,
      cursorStyle:'bar',cursorBlink:true,theme:{background:'#121316',foreground:'#c5cbd6',cursor:'#6ceac7',green:'#66e6b2',blue:'#7bb1ff'}})
    term.current=x
    const fit=new FitAddon()
    x.loadAddon(fit)
    x.open(el.current!)
    fit.fit()
    const off=api.termData(text=>x.write(text))
    const ended=api.termExit(()=>x.writeln('\r\nTerminal beendet. Zum Starten oben auf „Neu starten“ klicken.'))
    const report=(e:unknown)=>x.writeln(errorText(e))
    api.terminal(x.cols,x.rows).catch(report)
    x.onData(data=>api.input(data).catch(report))
    x.onResize(({cols,rows})=>api.resize(cols,rows).catch(report))
    x.attachCustomKeyEventHandler(e=>{
      if(e.ctrlKey&&e.key==='c'&&x.hasSelection()){
        if(e.type==='keydown') navigator.clipboard.writeText(x.getSelection())
        return false
      }
      return true
    })
    const observer=new ResizeObserver(()=>{if(el.current?.clientWidth)fit.fit()})
    observer.observe(el.current!)
    return ()=>{off();ended();observer.disconnect();x.dispose();api.stopTerminal()}
  },[instance])
  useEffect(()=>{if(visible)term.current?.focus()},[visible,instance])
  return <div className="terminal" style={{display:visible?'flex':'none',height:full?'100%':height}}>
    <div className="panel-title"><span>Terminal</span><div className="spacer"/><SquareTerminal size={14}/>PowerShell
      <IconButton title="Neu starten" onClick={()=>restart(instance+1)}><RotateCcw size={14}/></IconButton>
      <IconButton title={full?'Verkleinern':'Vergrößern'} onClick={toggleFull}>{full?<ChevronDown size={16}/>:<ChevronUp size={16}/>}</IconButton>
      <IconButton title="Terminal ausblenden" onClick={hide}><X size={15}/></IconButton>
    </div>
    <div className="terminal-body" ref={el}/>
  </div>
}
