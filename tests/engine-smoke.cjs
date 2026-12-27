// 사용자 보관함과 분리한 빌드 검증. 로컬 합성 예제가 있으면 실제 전사까지 확인한다.
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { setTimeout: wait } = require('node:timers/promises')
const { launchEngine } = require('../desktop/engine.cjs')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')

function checkRuntime(pid, root) {
  const required = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll', 'msvcp140_1.dll']
  // 빌드 PC에 미리 설치된 DLL로 검사가 통과하지 않도록 실제 로드 경로를 확인한다.
  const command = '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ' +
    '(Get-Process -Id ' + pid + ').Modules | ForEach-Object { $_.FileName }'
  const paths = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command],
    { encoding: 'utf8', windowsHide: true }).toLowerCase().trim().split(/\r?\n/)
  for (const file of required) {
    const expected = path.join(root, '_internal', file).toLowerCase()
    assert(paths.includes(expected), file + '을 엔진 폴더에서 불러오지 못했습니다.')
  }
  console.log('앱에 포함한 Visual C++ 런타임 4개 로드 확인')
}

async function main() {
  const root = path.resolve('dist/win-unpacked/resources')
  const onlyEngine = process.argv.includes('--engine-only')
  const isolated = fs.mkdtempSync(path.resolve('tmp', 'engine-check-'))
  process.env.LOCALAPPDATA = isolated
  const events = []
  const directory = onlyEngine ? path.resolve('tmp/engine-dist/SoriEngine') : path.join(root, 'engine')
  const runner = launchEngine({
    packaged: true, root: directory,
    notify: e => events.push(e), fatal: message => { throw Error(message) }
  })
  const call = runner.call
  try {
    const opts = await call('init')
    checkRuntime(runner.pid, directory)
    assert.equal(opts.model, 'small')
    assert.deepEqual(await call('list'), [])
    assert.deepEqual(opts.models.map(m => m.id), ['tiny', 'base', 'small', 'medium', 'large-v3-turbo', 'large-v3'])
    assert.deepEqual(opts.models.filter(m => m.source === 'builtin').map(m => m.id), ['base', 'small'])
    await assert.rejects(call('modelDelete', { model: 'small' }), /포함된/)
    await assert.rejects(call('modelDownload', { model: '../' }), /지원하지 않는/)
    const sample = path.resolve('tmp/회의.m4a')
    const hasSpeech = fs.existsSync(sample)
    const source = hasSpeech ? sample : path.join(isolated, '침묵.wav')
    if (!hasSpeech) {
      const wav = Buffer.alloc(32044)
      wav.write('RIFF')
      wav.writeUInt32LE(wav.length - 8, 4)
      wav.write('WAVEfmt ', 8)
      wav.writeUInt32LE(16, 16)
      wav.writeUInt16LE(1, 20)
      wav.writeUInt16LE(1, 22)
      wav.writeUInt32LE(16000, 24)
      wav.writeUInt32LE(32000, 28)
      wav.writeUInt16LE(2, 32)
      wav.writeUInt16LE(16, 34)
      wav.write('data', 36)
      wav.writeUInt32LE(32000, 40)
      fs.writeFileSync(source, wav)
    }
    const id = await call('enqueue', { model: 'base', lang: 'ko', paths: [source] })
    await assert.rejects(call('quit'), /녹음/)
    const until = Date.now() + 120000
    while (!events.some(e => e.type === 'activity' && e.id === null)) {
      assert(Date.now() < until, '전사 완료 시간 초과')
      await wait(100)
    }
    const note = await call('get', { id })
    assert(note.duration > 0 && note.peaks.length, note.error)
    assert.equal(note.state, hasSpeech ? 'done' : 'error', note.error)
    if (!hasSpeech) assert.match(note.error, /말소리/)
    if (hasSpeech) {
      assert(note.lines.length > 0)
      await call('edit', { id, start: note.lines[0].start, speaker: '발표자', body: '합성 시험' })
      assert.match(await call('copy', { id }), /발표자 합성 시험/)
    }
    await call('save', { id, memo: '시험 메모' })
    assert.equal((await call('list', { query: '시험 메모' }))[0].id, id)
    assert.deepEqual(await call('mark', { id, position: 0.5 }), [0.5])
    await call('export', { id, kind: 'txt', target: path.join(isolated, '결과.txt') })
    assert.match(fs.readFileSync(path.join(isolated, '결과.txt'), 'utf8'), /시험 메모/)
    await assert.rejects(call('export', { id, kind: 'txt', target: path.join(isolated, 'SoriNote', '거절.txt') }))
    await call('delete', { id })
    assert.deepEqual(await call('list'), [])
    console.log('엔진 검증 통과', note.state, note.lines.length)
  } finally {
    await runner.quit()
  }
  if (onlyEngine) return
  const manifest = fs.readFileSync('dist/latest.yml', 'utf8')
  const { version } = require('../package.json')
  const name = 'SoriNote-Setup-' + version + '.exe'
  assert(manifest.includes('version: ' + version) && manifest.includes('path: ' + name))
  assert(fs.statSync('dist/' + name + '.blockmap').size > 0)
  const hash = createHash('sha512')
  for await (const part of fs.createReadStream('dist/' + name)) hash.update(part)
  assert(manifest.includes('sha512: ' + hash.digest('base64')))
  assert.match(fs.readFileSync(path.join(root, 'app-update.yml'), 'utf8'), /repo: sorinote/)
  console.log('설치 파일과 자동 업데이트 정보 검증 통과', version)
}

main().catch(error => { console.error(error); process.exit(1) })
