import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Api } from '../shared/types'

const api: Api = {
  listModels: () => ipcRenderer.invoke('models'),
  listCampaigns: () => ipcRenderer.invoke('campaigns:list'),
  loadCampaign: id => ipcRenderer.invoke('campaigns:load', id),
  saveCampaign: c => ipcRenderer.invoke('campaigns:save', c),
  deleteCampaign: id => ipcRenderer.invoke('campaigns:delete', id),
  pickFiles: () => ipcRenderer.invoke('files:pick'),
  importPaths: paths => ipcRenderer.invoke('files:import', paths),
  pathFor: file => webUtils.getPathForFile(file),
  chat: (model, campaign, message) => ipcRenderer.invoke('chat', model, campaign, message),
  stop: () => ipcRenderer.invoke('chat:stop'),
  onDelta: cb => {
    const listener = (_e: unknown, reply: string) => cb(reply)
    ipcRenderer.on('chat:delta', listener)
    return () => ipcRenderer.removeListener('chat:delta', listener)
  },
  exportMarkdown: (title, markdown) => ipcRenderer.invoke('export', title, markdown)
}
contextBridge.exposeInMainWorld('forge', api)
