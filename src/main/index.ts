import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as ollama from './ollama'
import * as store from './store'
import { EXTENSIONS, importPaths } from './files'

if (process.env.CAMPAIGN_FORGE_DATA) app.setPath('userData', process.env.CAMPAIGN_FORGE_DATA)

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680,
    backgroundColor: '#0e1016',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js') }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', e => e.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  ipcMain.handle('models', () => ollama.listModels())
  ipcMain.handle('campaigns:list', () => store.list())
  ipcMain.handle('campaigns:load', (_e, id) => store.load(id))
  ipcMain.handle('campaigns:save', (_e, c) => store.save(c))
  ipcMain.handle('campaigns:delete', async (e, id) => {
    const c = await store.load(id)
    const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender)!, {
      type: 'warning', buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0,
      message: `Delete “${c.title}”?`, detail: 'This cannot be undone.'
    })
    if (response !== 1) return false
    await store.remove(id)
    return true
  })
  ipcMain.handle('files:pick', async () => {
    const { filePaths } = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Campaign material', extensions: EXTENSIONS }]
    })
    return importPaths(filePaths)
  })
  ipcMain.handle('files:import', (_e, paths: string[]) => importPaths(paths))
  ipcMain.handle('chat', (e, model, campaign, message) =>
    ollama.chat(model, campaign, message, reply => e.sender.send('chat:delta', reply)))
  ipcMain.handle('chat:stop', () => ollama.stop())
  ipcMain.handle('export', async (_e, title: string, markdown: string) => {
    const { filePath } = await dialog.showSaveDialog({ defaultPath: `${title.replace(/[^\w -]+/g, '').trim() || 'campaign'}.md` })
    if (!filePath) return false
    await writeFile(filePath, markdown)
    return true
  })
  createWindow()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
