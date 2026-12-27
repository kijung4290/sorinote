// 합성 보관함에서 실제 Electron UI로 긴 기록 탐색, 고정, 메모와 배속을 검사한다.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { _electron: electron } = require('playwright-core')

// 실제 마이크를 열지 않고 장치가 없는 경우와 입력 테스트 중의 상태 전환을 확인한다.
async function checkProbeAndFastImport(app, win) {
  await app.evaluate(({ ipcMain }) => {
    const devices = [{ index: 33, name: '시험 입력', loopback: false }]
    const failed = { id: 'test', title: '짧은 파일', state: 'error', error: '시험용 파일 오류' }
    let started = false
    let sent = false
    ipcMain.removeHandler('sori:call')
    ipcMain.handle('sori:call', (event, method, data) => {
      switch (method) {
        case 'init': return { model: 'small', lang: 'ko', speed: 1, devices: [], version: '1.0.0', update: { state: 'dev' } }
        case 'devices': return devices
        case 'list': return started ? [failed] : []
        case 'pick':
          started = true
          return failed.id
        case 'get':
          if (!sent) {
            // 첫 조회 응답보다 전사 상태 알림이 먼저 온 경우에도 상세 화면이 열려야 한다.
            sent = true
            event.sender.send('sori:event', { type: 'changed', id: failed.id })
          }
          return failed
        case 'probe':
          if (data.device !== 33) throw Error('입력 장치 번호가 잘못됐습니다.')
          event.sender.send('sori:event', { type: 'probe', active: true, level: 165, remaining: 4, message: '소리가 들어옵니다.' })
          return true
        case 'probeStop':
          event.sender.send('sori:event', { type: 'probe', active: false, level: 0, remaining: 0, message: '입력 테스트를 중지했습니다.' })
          return true
        default: throw Error('예상하지 않은 호출 ' + method)
      }
    })
  })
  await win.reload()
  await win.locator('#app-version').filter({ hasText: '1.0.0' }).waitFor()
  assert(await win.isDisabled('#btn-probe') && await win.isDisabled('#btn-record'))
  assert(await win.isEnabled('#btn-pick'))
  await win.click('#btn-refresh-devices')
  await win.click('#btn-probe')
  await win.locator('#probe-countdown').filter({ hasText: '4' }).waitFor()
  assert(await win.isDisabled('#select-device'))
  await win.click('#btn-probe')
  await win.locator('#probe-status').filter({ hasText: '중지' }).waitFor()
  assert(await win.isEnabled('#select-device'))
  await win.click('#btn-pick')
  await win.locator('#note-status').filter({ hasText: '확인 필요' }).waitFor()
  assert.equal(await win.inputValue('#note-title'), '짧은 파일')
}

// 네트워크를 쓰지 않고 모델 받기·취소·오류·삭제와 선택란을 확인한다.
async function checkModels(app, win, size, visible) {
  await app.evaluate(({ ipcMain, BrowserWindow }) => {
    const send = data => BrowserWindow.getAllWindows()[0].webContents.send('sori:event', data)
    const model = (id, name, bytes, extra) => ({
      id, name, bytes, builtin: false, installed: false, source: null, partial: 0, downloading: false, deletable: false, ...extra
    })
    const builtin = { builtin: true, installed: true, source: 'builtin' }
    const models = [
      model('tiny', 'Tiny', 78203619), model('base', 'Base', 147881304, builtin), model('small', 'Small', 486210000, builtin),
      model('medium', 'Medium', 1530571735, { partial: 612000000, deletable: true }),
      model('large-v3-turbo', 'Large v3 Turbo', 1621665983, { installed: true, source: 'downloaded', deletable: true }),
      model('large-v3', 'Large v3', 3091482722)
    ]
    const t = global.modelTest = { selected: 'small', calls: [], failSettings: false }
    const changed = () => send({ type: 'models', models, model: t.selected })
    t.finish = (id, state, message) => {
      const m = models.find(m => m.id === id)
      m.downloading = false
      if (state === 'done') Object.assign(m, { installed: true, source: 'downloaded', deletable: true, partial: 0 })
      if (state === 'cancelled') m.partial = 0
      if (state === 'error') m.deletable = m.partial > 0
      send({ type: 'modelProgress', id, state, received: m.partial, total: m.bytes, message })
      changed()
    }
    t.progress = (id, received) => send({
      type: 'modelProgress', id, state: 'downloading', received, total: models.find(m => m.id === id).bytes, message: ''
    })
    const note = { id: 'n1', title: '큰 모델 기록', state: 'done', model: 'large-v3-turbo', lang: 'ko', duration: 60,
      lines: [{ start: 0, end: 4, body: '안녕하세요.', speaker: '' }], marks: [], peaks: [], highlights: [], memo: '' }
    ipcMain.removeHandler('sori:call')
    ipcMain.handle('sori:call', (_event, method, data) => {
      t.calls.push([method, data])
      const m = data && models.find(m => m.id === data.model)
      switch (method) {
        case 'init': return { model: t.selected, lang: 'ko', speed: 1, devices: [], version: '1.0.0', update: { state: 'dev' }, models }
        case 'list': return [note]
        case 'get': return note
        case 'halt': case 'retry': return true
        case 'settings':
          if (t.failSettings) throw Error('시험용 저장 오류')
          t.selected = data.model
          return true
        case 'modelDownload':
          m.downloading = true
          m.deletable = false
          t.progress(m.id, m.partial)
          changed()
          return true
        case 'modelDownloadCancel': return true
        case 'modelDelete':
          Object.assign(m, { installed: false, source: null, partial: 0, deletable: false })
          if (t.selected === m.id) t.selected = 'small'
          changed()
          return true
        default: throw Error('예상하지 않은 호출 ' + method)
      }
    })
  })
  const tell = (name, ...args) => app.evaluate((_electron, [name, args]) => { global.modelTest[name](...args) }, [name, args])
  const row = id => win.locator('.model-row[data-model="' + id + '"]')
  const act = (id, action) => row(id).locator('button[data-action=' + action + ']')
  const values = selector => win.locator(selector + ' option').evaluateAll(list => list.map(o => o.value))
  const last = method => app.evaluate((_electron, method) => global.modelTest.calls.filter(c => c[0] === method).pop()?.[1], method)

  await win.reload()
  await win.locator('#btn-models:not(:disabled)').waitFor()
  assert.deepEqual(await values('#select-model'), ['base', 'small', 'large-v3-turbo'])
  assert.equal(await win.inputValue('#select-model'), 'small')

  // 작은 창에서 가장 긴 이름을 골라도 머리글이 넘치지 않아야 한다.
  await size(970, 670)
  await win.selectOption('#select-model', 'large-v3-turbo')
  assert.deepEqual(await last('settings'), { model: 'large-v3-turbo', lang: 'ko' })
  for (const id of ['#select-lang', '#select-model', '#btn-models']) await visible(id)
  await win.screenshot({ path: 'tmp/ux-small-models-home.png' })

  // 저장에 실패하면 이전 선택으로 돌아가고 영어 접두어 없이 알린다.
  await app.evaluate(() => { global.modelTest.failSettings = true })
  await win.selectOption('#select-model', 'base')
  await win.locator('#toast-region').getByText('시험용 저장 오류', { exact: true }).waitFor()
  assert.equal(await win.inputValue('#select-model'), 'large-v3-turbo')
  await app.evaluate(() => { global.modelTest.failSettings = false })

  await win.click('#btn-models')
  await win.waitForSelector('#models-dialog[open]')
  assert.equal(await win.locator('.model-row').count(), 6)
  assert.equal(await win.locator('.model-current').count(), 1)
  assert.equal(await act('small', 'ask').count() + await act('base', 'ask').count(), 0)
  assert.equal(await act('medium', 'download').innerText(), '이어받기')
  await visible('#btn-models-close')
  await win.screenshot({ path: 'tmp/ux-small-models.png' })

  // 진행률이 바뀌어도 초점과 버튼이 유지되고 다른 모델은 받을 수 없다.
  await act('tiny', 'download').click()
  await act('tiny', 'cancel').waitFor()
  assert(await act('medium', 'download').isDisabled())
  await act('tiny', 'cancel').focus()
  await tell('progress', 'tiny', 39101810)
  await row('tiny').locator('.model-amount').filter({ hasText: '50%' }).waitFor()
  assert.equal(await row('tiny').locator('[role=progressbar]').getAttribute('aria-valuenow'), '50')
  assert.equal(await win.evaluate(() => document.activeElement.dataset.action), 'cancel')
  await win.screenshot({ path: 'tmp/ux-small-models-download.png' })
  await win.click('#btn-models-close')
  await win.locator('#btn-models-label').filter({ hasText: '50%' }).waitFor()
  await visible('#btn-models')
  await tell('finish', 'tiny', 'done', 'Tiny 모델을 사용할 수 있습니다.')
  await win.locator('#toast-region').getByText('Tiny 모델을 사용할 수 있습니다.', { exact: true }).waitFor()
  assert.equal(await win.innerText('#btn-models-label'), '모델 관리')
  assert((await values('#select-model')).includes('tiny'))

  // 취소와 오류
  await win.click('#btn-models')
  await act('large-v3', 'download').click()
  await act('large-v3', 'cancel').click()
  await act('large-v3', 'cancel').filter({ hasText: '취소하는 중' }).waitFor()
  await tell('finish', 'large-v3', 'cancelled', '모델 받기를 취소했습니다.')
  await act('large-v3', 'download').waitFor()
  await act('medium', 'download').click()
  await act('medium', 'cancel').waitFor()
  await tell('finish', 'medium', 'error', '모델 서버에 연결할 수 없습니다.')
  await row('medium').locator('.model-error').filter({ hasText: '연결할 수 없습니다' }).waitFor()
  assert.equal(await act('medium', 'download').innerText(), '이어받기')

  // 삭제는 한 번 더 묻고, Esc는 창이 아니라 확인만 닫는다.
  await act('large-v3-turbo', 'ask').click()
  assert.equal(await win.evaluate(() => document.activeElement.dataset.action), 'keep')
  await win.screenshot({ path: 'tmp/ux-small-models-delete.png' })
  await win.keyboard.press('Escape')
  await act('large-v3-turbo', 'ask').waitFor()
  assert.equal(await win.locator('#models-dialog[open]').count(), 1)
  assert.equal(await last('modelDelete'), undefined)
  await act('large-v3-turbo', 'ask').click()
  await act('large-v3-turbo', 'remove').click()
  await act('large-v3-turbo', 'download').waitFor()
  await row('small').locator('.model-current').waitFor()
  await act('tiny', 'use').click()
  await row('tiny').locator('.model-current').waitFor()
  await win.keyboard.press('Escape')
  assert.equal(await win.locator('#models-dialog[open]').count(), 0)
  assert.equal(await win.inputValue('#select-model'), 'tiny')

  // 지운 모델로 만든 기록도 원래 이름을 표시하고, 다시 전사는 현재 모델을 기본으로 한다.
  await win.locator('#note-list').getByText('큰 모델 기록', { exact: true }).click()
  await win.locator('#note-meta').filter({ hasText: 'Large v3 Turbo' }).waitFor()
  await win.click('#btn-more')
  await win.click('#btn-retry')
  assert.match(await win.innerText('#retry-current-meta'), /Large v3 Turbo.*이 PC에 없음/)
  assert.deepEqual(await values('#retry-model'), ['tiny', 'base', 'small'])
  assert.equal(await win.inputValue('#retry-model'), 'tiny')
  await win.click('#btn-retry-confirm')
  await win.waitForFunction(() => !document.querySelector('#retry-dialog').open)
  assert.deepEqual(await last('retry'), { id: 'n1', model: 'tiny', lang: 'ko' })
  await size(1160, 780)
}

async function check() {
  const root = fs.mkdtempSync(path.resolve('tmp', 'ux-check-'))
  const venv = path.resolve('tmp/venv/Scripts/python.exe')
  execFileSync(fs.existsSync(venv) ? venv : 'python', ['tests/seed_library.py', root], { windowsHide: true })
  const dev = process.argv.includes('--dev')
  const args = ['--user-data-dir=' + root, '--disable-gpu']
  if (dev) args.push('.')
  const app = await electron.launch({
    executablePath: dev ? require('electron') : path.resolve('dist/win-unpacked/소리노트.exe'),
    env: { ...process.env, LOCALAPPDATA: root, APPDATA: root }, args, timeout: 90000
  })
  const errors = []
  let win
  try {
    win = await app.firstWindow()
    win.setDefaultTimeout(20000)
    win.on('pageerror', error => errors.push(error.message))
    const clock = text => win.locator('#deck-clock').filter({ hasText: text }).waitFor()
    const list = win.locator('#note-list')
    const search = win.locator('#sidebar-search')
    const screenshot = name => win.screenshot({ path: 'tmp/ux-' + name + '.png' })
    const size = async (w, h) => {
      const nativeWidth = await app.evaluate(({ BrowserWindow }, [w, h]) => {
        const frame = BrowserWindow.getAllWindows()[0]
        frame.setSize(w, h)
        return frame.getSize()[0]
      }, [w, h])
      await win.waitForFunction(width => Math.abs(window.outerWidth - width) <= 1, nativeWidth)
      await win.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }
    const visible = async selector => {
      const ok = await win.locator(selector).evaluate(el => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= window.innerWidth + 1 &&
          rect.top >= 0 && rect.bottom <= window.innerHeight + 1
      })
      assert(ok, selector + '이 창 밖에 있습니다.')
    }

    await list.getByText('새해 행사 기획 회의', { exact: true }).waitFor({ timeout: 60000 })
    await size(1160, 780)
    await screenshot('home')
    await size(970, 670)
    for (const id of ['#btn-record', '#btn-pick', '#select-device', '#btn-probe', '#btn-update']) await visible(id)
    await screenshot('small-home')
    await list.getByText('주간 실무 회의', { exact: true }).click()
    await win.waitForFunction(() => document.querySelector('#note-title').value === '주간 실무 회의')
    await win.click('#btn-pin')
    await win.locator('#btn-pin[aria-pressed=true]').waitFor()
    const pinned = await win.evaluate(() => window.sori.call('list'))
    assert.equal(pinned[0].title, '주간 실무 회의')
    assert.equal(pinned[0].pinned, true)
    for (const [filter, title] of [
      ['pinned', '주간 실무 회의'], ['attention', '마을축제 현장 녹음'], ['bookmarked', '새해 행사 기획 회의']
    ]) {
      await win.click('#filter-' + filter)
      await list.getByText(title, { exact: true }).waitFor()
      assert.equal(await list.getByText(/회의|녹음|피드백/).count(), 1)
    }
    await win.click('#filter-all')
    await list.getByText('새해 행사 기획 회의', { exact: true }).click()
    await win.waitForFunction(() => document.querySelector('#note-title').value === '새해 행사 기획 회의')
    await clock('00:00')
    await win.click('#btn-forward5')
    await clock('00:05')
    await win.click('#btn-back5')
    await clock('00:00')
    await win.focus('#wave-canvas')
    await win.keyboard.press('ArrowRight')
    await clock('00:05')
    await win.keyboard.press('ArrowLeft')
    await clock('00:00')
    await win.keyboard.press('b')
    await win.locator('#mark-label').filter({ hasText: '삭제' }).waitFor()
    await win.keyboard.press('b')
    await win.waitForFunction(() => !document.querySelector('#mark-label').textContent.includes('삭제'))
    await win.selectOption('#play-speed', '1.5')
    await win.waitForFunction(() => document.querySelector('#play-speed').value === '1.5')
    await win.locator('#tab-transcript').click()
    for (const id of ['#btn-pin', '#btn-play', '#play-speed', '#btn-mark', '#btn-review', '#btn-copy']) await visible(id)
    await screenshot('small-note')
    await size(1160, 780)
    await screenshot('note')
    await win.click('#btn-more')
    await win.click('#btn-retry')
    await win.waitForSelector('#retry-dialog[open]')
    assert.equal(await win.inputValue('#retry-lang'), 'ko')
    assert.equal(await win.inputValue('#retry-model'), 'small')
    await win.selectOption('#retry-model', 'base')
    await win.click('#btn-retry-cancel')
    assert.equal(await win.locator('#retry-dialog[open]').count(), 0)
    await win.click('#btn-export')
    assert.match(await win.innerText('#menu-export'), /원문|가림/)
    await win.keyboard.press('Escape')
    await search.fill('예산안')
    await list.getByText('예산안', { exact: true }).first().waitFor()
    // 실제 출력 장치 없이 재생 중인 화면에서 같은 노트의 다른 위치를 선택한다.
    const playing = pinned.find(n => n.title === '새해 행사 기획 회의')
    await app.evaluate(({ BrowserWindow }, id) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents
      contents.send('sori:event', { type: 'position', id, playing: true, position: 15 })
      contents.send('sori:event', { type: 'position', id, playing: true, position: 15.1 })
    }, playing.id)
    await win.waitForSelector('#btn-play.is-playing')
    await list.getByText('새해 행사 기획 회의', { exact: true }).click()
    await clock('03:35')
    assert.equal(await win.getAttribute('#btn-play', 'aria-label'), '재생')
    await screenshot('search')
    await search.fill('최종 점검')
    await list.getByText('최종 점검', { exact: true }).first().waitFor()
    await list.getByText('새해 행사 기획 회의', { exact: true }).click()
    await win.waitForSelector('#memo-input')
    assert.equal(await win.inputValue('#memo-input'), '준비물 최종 점검')
    await win.fill('#memo-input', 'B 키와 공백 입력')
    await win.locator('#memo-input').press('End')
    await win.keyboard.press('Space')
    await win.keyboard.press('b')
    assert.equal(await win.inputValue('#memo-input'), 'B 키와 공백 입력 b')
    await win.click('#tab-transcript')
    await win.keyboard.press('Control+f')
    assert.equal(await win.evaluate(() => document.activeElement.id), 'find-input')
    await win.fill('#find-input', '준비 사항')
    await win.locator('#find-input').press('Enter')
    const first = await win.innerText('#deck-clock')
    await win.locator('#find-input').press('Enter')
    const second = await win.innerText('#deck-clock')
    assert.notEqual(first, second)
    await win.locator('#find-input').press('Shift+Enter')
    assert.equal(await win.innerText('#deck-clock'), first)
    await win.locator('#find-input').press('Escape')
    assert.equal(await win.inputValue('#find-input'), '')
    await checkProbeAndFastImport(app, win)
    await checkModels(app, win, size, visible)
    assert.deepEqual(errors, [])
    console.log('작은 창·고정·필터·검색 이동·메모·재생 탐색·다시 전사 취소·입력 테스트·모델 관리 확인 통과')
  } catch (error) {
    if (win && !win.isClosed()) await win.screenshot({ path: 'tmp/ux-failure.png' }).catch(() => {})
    if (errors.length) console.error(errors)
    throw error
  } finally {
    await app.close()
  }
}
check().catch(error => { console.error(error); process.exit(1) })
