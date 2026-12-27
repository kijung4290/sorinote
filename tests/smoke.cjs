// 실제 Electron 창과 엔진을 임시 보관함에서 연결해 본다.
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { _electron: electron } = require('playwright-core')

async function main() {
  const data = fs.mkdtempSync(path.resolve('tmp', 'electron-check-'))
  const dev = process.argv.includes('--dev')
  const args = ['--user-data-dir=' + data, '--disable-gpu']
  if (dev) args.push('.')
  const app = await electron.launch({
    executablePath: dev ? require('electron') : path.resolve('dist/win-unpacked/소리노트.exe'),
    args, env: { ...process.env, LOCALAPPDATA: data, APPDATA: data }, timeout: 90000
  })
  const errors = []
  try {
    const win = await app.firstWindow()
    win.on('pageerror', err => errors.push(err.message))
    win.on('console', msg => {
      if (msg.type() === 'error') console.error(msg.text())
    })
    win.setDefaultTimeout(60000)
    await win.waitForFunction(() => document.querySelector('#app-version')?.textContent.includes('.'))
    const version = require('../package.json').version
    assert((await win.locator('#app-version').innerText()).includes(version))
    assert.equal(await win.evaluate(() => typeof window.require), 'undefined')
    assert(fs.existsSync(path.join(data, 'SoriNote', 'notes.db')))
    assert.deepEqual(await win.evaluate(() => window.sori.call('list')), [])
    const models = await win.evaluate(() => window.sori.call('models'))
    assert(models.find(m => m.id === 'small').installed && models.length === 6)
    await assert.rejects(win.evaluate(() => window.sori.call('modelDelete', { model: 'base' })), /포함된/)
    assert.equal(await win.evaluate(() => window.sori.call('modelDownloadCancel')), true)
    await win.screenshot({ path: 'tmp/electron-home.png' })
    const source = path.resolve('tmp/회의.m4a')
    const sample = fs.existsSync(source) && !process.argv.includes('--without-sample') ? source : path.join(data, '읽기실패.wav')
    if (sample !== source) fs.writeFileSync(sample, 'bad')
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
    }, sample)
    await win.selectOption('#select-model', 'base')
    await win.click('#btn-pick')
    await win.waitForSelector('#view-detail')
    await win.locator('#note-status').filter({ hasText: sample === source ? '완료' : '확인 필요' })
      .waitFor({ timeout: 120000 })
    const [note] = await win.evaluate(() => window.sori.call('list'))
    assert.equal(note.state, sample === source ? 'done' : 'error')
    await win.waitForFunction(() => !document.querySelector('#btn-review').disabled)
    await win.screenshot({ path: 'tmp/electron-detail.png' })
    await win.fill('#note-title', '자동 시험')
    await win.click('#tab-memo')
    await win.fill('#memo-input', '임시 메모')
    await win.click('#btn-home')
    await win.fill('#sidebar-search', '임시 메모')
    await win.locator('#note-list').getByText('자동 시험', { exact: true }).click()
    await win.click('#tab-memo')
    assert.equal(await win.inputValue('#memo-input'), '임시 메모')
    if (sample === source) {
      await win.click('#btn-mark')
      await win.locator('#mark-label').filter({ hasText: '삭제' }).waitFor()
      assert.equal((await win.evaluate(id => window.sori.call('get', { id }), note.id)).marks.length, 1)
    }
    await assert.rejects(win.evaluate(() => window.sori.call('quit')))
    assert.deepEqual(errors, [])
    console.log('Electron 실행, 파일 입력, 제목·메모 저장, 검색, IPC 확인 통과', version)
  } finally {
    await app.close()
  }
}
main().catch(e => { console.error(e); process.exit(1) })
