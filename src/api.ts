export type Entry = {name:string,dir:boolean}
export type Listing = {entries:Entry[],truncated:boolean}
export type Message = {role:'assistant'|'user', content:string, files?:string[],model?:string}
export type Chat = {pinned?:boolean,id:string, messages:Message[]}
export type Project = Listing & {root:string,name:string,id:string,chats:Chat[],recent:string[],sample:boolean}
export type Doc = {name:string,text:string,version:string|null,crlf?:boolean,bom?:boolean,saved:string}
export type Profile = {hasKey?:boolean,installed?:boolean,url?:string,model?:string,key?:string,removeKey?:boolean,stream?:boolean}
export type Config = {active:string,profiles:Record<string,Profile>}
export type Git = {branch:string,changes:{name:string,status:string}[]}
export type Result = {name:string,line:number,snippet:string}
type Listener<T> = (fn:(part:T)=>void)=>()=>void
export type Account={user?:{provider:string,name:string,expires:number},config?:{domain:string,clientId:string}}
type API = {
  account():Promise<Account>
  authSetup(config:NonNullable<Account['config']>):Promise<Account>
  login(provider:string):Promise<Account>
  logout():Promise<Account>
  exportChat(text:string):Promise<boolean>
  init():Promise<Project>
  open(index?:number|'sample'):Promise<Project|null>
  refresh():Promise<Listing>
  read(name:string):Promise<Omit<Doc,'saved'>>
  save(file:Doc):Promise<{version:string}>
  mkdir(name:string):Promise<void>
  search(term:string):Promise<Result[]>
  showFolder():Promise<string>
  git():Promise<Git>
  dirty(value:boolean):Promise<void>
  settings():Promise<Config>
  configure(id:string,settings:Profile):Promise<Config>
  models(id:string,settings:Profile):Promise<string[]>
  send(id:string,messages:{role:string,content:string}[]):Promise<string>
  token:Listener<string>
  cancel():Promise<void>
  saveHistory(id:string,chats:Chat[]):Promise<void>
  terminal(cols:number,rows:number):Promise<void>
  resize(cols:number,rows:number):Promise<void>
  input(text:string):Promise<void>
  stopTerminal():Promise<void>
  termData:Listener<string>
  termExit:Listener<boolean>
  windowState:Listener<boolean>
  windowAction(action:string):Promise<void>
}
declare global { interface Window {gg:API} }

export function errorText(error:unknown) {
  return String(error instanceof Error ? error.message : error)
    .replace(/^Error invoking remote method '[^']+': (Error: )?/,'')
}
export const base = (path:string)=>path.split(/[\\/]/).pop() || path
export const isDirty = (file:Doc)=>file.text!==file.saved || file.version===null
export const desktop = !!window.gg
export const api = window.gg
