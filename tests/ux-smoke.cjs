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
    assert.deepEqual(errors, [])
    console.log('작은 창·고정·필터·검색 이동·메모·재생 탐색·다시 전사 취소·입력 테스트 확인 통과')
  } catch (error) {
    if (win && !win.isClosed()) await win.screenshot({ path: 'tmp/ux-failure.png' }).catch(() => {})
    if (errors.length) console.error(errors)
    throw error
  } finally {
    await app.close()
  }
}
check().catch(error => { console.error(error); process.exit(1) })
