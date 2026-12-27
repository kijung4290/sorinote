const { app, BrowserWindow, clipboard, dialog, ipcMain, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { launchEngine } = require('./engine.cjs')
const { updates } = require('./updates.cjs')

const page = path.join(__dirname, '..', 'renderer', 'index.html')
const formats = 'wav mp3 m4a aac flac ogg opus wma mp4 mkv mov webm avi 3gp amr aiff'.split(' ')
const commands = new Set(['devices', 'settings', 'list', 'get', 'save', 'edit', 'mark', 'record',
  'pause', 'stop', 'cancel', 'play', 'halt', 'delete', 'retry', 'review',
  'probe', 'probeStop', 'pin', 'speed',
  'models', 'modelDownload', 'modelDownloadCancel', 'modelDelete'])
const library = path.join(process.env.LOCALAPPDATA, 'SoriNote')
let win, engine, update
let closing = false
let loaded = false
let queuedFiles = []

function notify(event) {
  if (win && !win.isDestroyed()) win.webContents.send('sori:event', event)
}

function validFiles(files) {
  return files.filter(file => typeof file === 'string' && /^[a-z]:[\\/]/i.test(file)
    && formats.includes(path.extname(file).slice(1).toLowerCase()))
}

async function enqueue(files, { model, lang }) {
  const paths = validFiles(files)
  if (!paths.length) throw new Error('이 PC의 음성·영상 파일을 선택하세요.')
  return engine.call('enqueue', { paths, model, lang })
}

async function openFromWindows(args) {
  queuedFiles.push(...validFiles(args))
  if (!loaded || !queuedFiles.length) return
  const files = queuedFiles.splice(0)
  try {
    const options = await engine.call('init')
    notify({ type: 'open', id: await enqueue(files, options) })
  } catch (e) {
    notify({ type: 'error', message: e.message })
  }
}

function validate(event) {
  const frame = event.senderFrame
  if (!frame || frame !== win.webContents.mainFrame || frame.url !== pathToFileURL(page).href || closing) {
    throw new Error('요청을 처리할 수 없습니다.')
  }
}

async function handle(event, method, data) {
  validate(event)
  if (method === 'init') {
    const options = await engine.call('init')
    loaded = true
    setImmediate(() => openFromWindows([]))
    return { ...options, version: app.getVersion(), update: update.current() }
  }
  if (method === 'update') return update.check()
  if (method === 'folder') {
    if (await shell.openPath(library)) throw new Error('저장 폴더를 열 수 없습니다.')
    return true
  }
  if (method === 'pick') {
    const result = await dialog.showOpenDialog(win, {
      title: '음성·영상 파일 선택', properties: ['openFile', 'multiSelections'],
      filters: [{ name: '음성·영상', extensions: formats }]
    })
    return result.canceled ? null : enqueue(result.filePaths, data)
  }
  if (method === 'copy') {
    const text = await engine.call('copy', { id: data.id })
    if (!text) throw new Error('복사할 전사문이 없습니다.')
    clipboard.writeText(text)
    return true
  }
  if (method === 'export') {
    const { id, kind } = data
    if (!['txt', 'md', 'srt', 'wav'].includes(kind)) throw new Error('파일 종류를 확인하세요.')
    const note = await engine.call('get', { id })
    const title = note.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120)
    const target = await dialog.showSaveDialog(win, {
      title: '원문 내보내기', defaultPath: title + '.' + kind,
      filters: [{ name: kind.toUpperCase(), extensions: [kind] }]
    })
    if (target.canceled) return false
    return engine.call('export', { id, kind, target: target.filePath })
  }
  if (!commands.has(method)) throw new Error('지원하지 않는 요청입니다.')
  if (method === 'review') {
    win.setEnabled(false)
    try {
      return await engine.call('review', { id: data.id })
    } finally {
      if (!win.isDestroyed()) {
        win.setEnabled(true)
        win.focus()
      }
    }
  }
  return engine.call(method, data)
}

function start() {
  app.setAppUserModelId('com.kijung4290.sorinote')
  win = new BrowserWindow({
    title: '소리노트', width: 1160, height: 780, minWidth: 970, minHeight: 670,
    show: false, backgroundColor: '#f4f9f8', icon: path.join(__dirname, '..', 'sori.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      nodeIntegration: false, contextIsolation: true, webSecurity: true,
      spellcheck: false, devTools: !app.isPackaged
    }
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.webContents.on('before-input-event', (event, key) => {
    if (key.key === 'F5' || (key.control && key.key.toLowerCase() === 'r')) event.preventDefault()
  })
  engine = launchEngine({
    packaged: app.isPackaged, root: app.isPackaged ? path.join(process.resourcesPath, 'engine') : app.getAppPath(), notify,
    fatal: message => {
      dialog.showErrorBox('소리노트', message)
      app.exit(1)
    }
  })
  update = updates(app.isPackaged ? require('electron-updater').autoUpdater : null, notify)
  ipcMain.handle('sori:call', handle)
  ipcMain.handle('sori:drop', (event, files, data) => {
    validate(event)
    return enqueue(files, data)
  })
  win.on('close', async event => {
    event.preventDefault()
    if (closing) return
    closing = true
    try {
      await engine.quit()
      win.destroy()
    } catch (e) {
      closing = false
      dialog.showMessageBox(win, { type: 'info', message: e.message })
    }
  })
  win.once('ready-to-show', () => win.show())
  win.loadFile(page)
  if (app.isPackaged) {
    setTimeout(update.check, 5000).unref()
    setInterval(update.check, 6 * 60 * 60 * 1000).unref()
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
    openFromWindows(argv.slice(1))
  })
  app.on('window-all-closed', () => app.quit())
  queuedFiles = validFiles(process.argv.slice(app.isPackaged ? 1 : 2))
  app.whenReady().then(start)
}
