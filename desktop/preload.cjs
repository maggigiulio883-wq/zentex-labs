const { contextBridge, ipcRenderer } = require('electron')
const methods = ['account','authSetup','login','logout','exportChat','init','open','refresh','read','save','mkdir','search','git','showFolder',
  'settings','configure','models','send','cancel','saveHistory','terminal','input','resize',
  'stopTerminal','windowAction','dirty']
const api = {}
for (const name of methods) api[name] = (...args) => ipcRenderer.invoke(name,...args)
for (const event of ['token','termData','termExit','windowState']) {
  api[event] = listener => {
    const handler = (_,value) => listener(value)
    ipcRenderer.on(event,handler)
    return () => ipcRenderer.off(event,handler)
  }
}
contextBridge.exposeInMainWorld('gg',api)
