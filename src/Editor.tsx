import {useEffect, useRef} from 'react'
import {basicSetup} from 'codemirror'
import {EditorState, Compartment} from '@codemirror/state'
import {EditorView,keymap} from '@codemirror/view'
import {HighlightStyle, LanguageDescription, syntaxHighlighting} from '@codemirror/language'
import {languages} from '@codemirror/language-data'
import {indentWithTab} from '@codemirror/commands'
import {tags as t} from '@lezer/highlight'
import type {Doc} from './api'

const syntax=HighlightStyle.define([
  {tag:[t.keyword,t.controlKeyword,t.moduleKeyword,t.operatorKeyword],color:'#c6a0fa'},
  {tag:[t.name,t.variableName,t.propertyName],color:'#d9e1eb'},
  {tag:[t.function(t.variableName),t.function(t.propertyName),t.definition(t.function(t.variableName))],color:'#82baff'},
  {tag:[t.typeName,t.className,t.namespace,t.standard(t.name)],color:'#f1ca8f'},
  {tag:[t.number,t.bool,t.null,t.atom],color:'#f6ae7e'},
  {tag:[t.string,t.special(t.string),t.regexp],color:'#a7df96'},
  {tag:[t.comment,t.lineComment],color:'#77818e',fontStyle:'italic'},
  {tag:[t.tagName],color:'#78dcca'},
  {tag:[t.attributeName],color:'#94bbff'},
  {tag:[t.angleBracket,t.brace,t.squareBracket,t.paren,t.punctuation],color:'#aab5c5'},
  {tag:[t.operator,t.derefOperator],color:'#abb8ce'},
  {tag:[t.heading,t.strong],fontWeight:'bold',color:'#87dbc3'},
  {tag:t.link,color:'#83bcfe',textDecoration:'underline'}
])
const dark=EditorView.theme({
  '&':{height:'100%',background:'var(--editor)',color:'#d6dde7',fontSize:'var(--code-size)'},
  '&.cm-focused':{outline:'none'},
  '.cm-scroller':{fontFamily:'var(--mono)',lineHeight:'1.76',overflow:'auto'},
  '.cm-content':{padding:'10px 0 42vh',caretColor:'#85f6d2'},
  '.cm-line':{padding:'0 16px 0 9px'},
  '.cm-gutters':{backgroundColor:'transparent',color:'#616976',border:'none',paddingLeft:'10px'},
  '.cm-lineNumbers .cm-gutterElement':{minWidth:'29px',padding:'0 5px'},
  '.cm-foldGutter':{width:'17px'},
  '.cm-foldGutter span':{opacity:0},
  '.cm-gutters:hover .cm-foldGutter span':{opacity:1},
  '.cm-activeLine,.cm-activeLineGutter':{backgroundColor:'#ffffff08'},
  '.cm-activeLineGutter':{color:'#bac3d1'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':{backgroundColor:'#284963!important'},
  '.cm-cursor':{borderLeftColor:'#72f2c4',borderLeftWidth:'2px'},
  '.cm-matchingBracket':{color:'#7dffd6!important',backgroundColor:'#75ffc215!important'},
  '.cm-panels,.cm-tooltip':{backgroundColor:'#22262b',color:'#e4e6ed',border:'1px solid #34393f'},
  '.cm-panel.cm-search':{padding:'8px',fontFamily:'var(--sans)'},
  '.cm-panel input,.cm-panel button':{font:'12px var(--sans)',color:'white',background:'#14161a',height:'26px',border:'1px solid #42464d',borderRadius:'4px'},
},{dark:true})
const lang=new Compartment(), wrap=new Compartment(), events=new Compartment()
export const states=new Map<string,{state:EditorState,top:number,left:number}>()
export function CodeEditor({file,onChange,onCursor,jump,wordWrap}:{
  file:Doc,onChange:(name:string,content:string)=>void,onCursor:(line:number,col:number,selection:string)=>void,
  jump:{name:string,line:number}|null,wordWrap:boolean
}) {
  const box=useRef<HTMLDivElement>(null)
  const editor=useRef<EditorView|null>(null)
  const callbacks=useRef({onChange,onCursor})
  callbacks.current={onChange,onCursor}
  useEffect(()=>{
    const name=file.name
    function cursor(state:EditorState){
      const sel=state.selection.main
      const line=state.doc.lineAt(sel.head)
      callbacks.current.onCursor(line.number,sel.head-line.from+1,state.sliceDoc(sel.from,sel.to))
    }
    const cached=states.get(name)
    const listener=EditorView.updateListener.of(u=>{
      if(u.docChanged) callbacks.current.onChange(name,u.state.doc.toString())
      if(u.selectionSet||u.docChanged) cursor(u.state)
    })
    const state=cached?.state ?? EditorState.create({doc:file.text,extensions:[
      basicSetup,keymap.of([indentWithTab]),dark,syntaxHighlighting(syntax),
      lang.of([]),wrap.of([]),events.of(listener),
      EditorState.phrases.of({Find:'Suchen',Replace:'Ersetzen',next:'weiter',previous:'zurück',all:'alle','match case':'Aa','by word':'Ganzes Wort',regexp:'Regex',replace:'ersetzen','replace all':'alle ersetzen'})
    ]})
    const view=new EditorView({state,parent:box.current!})
    if(cached)view.dispatch({effects:events.reconfigure(listener)})
    editor.current=view
    cursor(view.state)
    if(cached){view.scrollDOM.scrollTop=cached.top;view.scrollDOM.scrollLeft=cached.left}
    const match=LanguageDescription.matchFilename(languages,name)
    match?.load().then(support=>{
      if(editor.current===view) view.dispatch({effects:lang.reconfigure(support)})
    }).catch(()=>{})
    return ()=>{
      states.set(name,{state:view.state,top:view.scrollDOM.scrollTop,left:view.scrollDOM.scrollLeft})
      view.destroy()
      editor.current=null
    }
  },[file.name])
  useEffect(()=>{
    const view=editor.current!
    if(view.state.doc.toString()!==file.text) {
      view.dispatch({changes:{from:0,to:view.state.doc.length,insert:file.text},selection:{anchor:0},scrollIntoView:true})
    }
  },[file.text,file.name])
  useEffect(()=>{editor.current?.dispatch({effects:wrap.reconfigure(wordWrap?EditorView.lineWrapping:[])})},[wordWrap,file.name])
  useEffect(()=>{
    const view=editor.current!
    if(jump?.name===file.name){
      const anchor=view.state.doc.line(Math.min(jump.line,view.state.doc.lines)).from
      view.dispatch({selection:{anchor},effects:EditorView.scrollIntoView(anchor,{y:'center'})})
      view.focus()
    }
  },[jump])
  return <div ref={box} className="code-editor"/>
}

export function language(name:string){
  return LanguageDescription.matchFilename(languages,name)?.name || 'Text'
}
