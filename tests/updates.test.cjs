const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { updates } = require('../desktop/updates.cjs')
const { nextVersion } = require('../scripts/version.cjs')

test('첫 배포와 이후의 버전을 계산하고 정식 버전만 비교한다', () => {
  assert.equal(nextVersion('1.0.0', []), '1.0.0')
  assert.equal(nextVersion('1.0.0', ['v1.0.9', 'v1.0.10', 'v2.0.0-rc']), '1.0.11')
  assert.equal(nextVersion('2.0.0', ['v1.9.8']), '2.0.0')
})

test('개발판은 업데이트 서버에 연결하지 않는다', () => {
  const update = updates(null, () => assert.fail('개발판'))
  assert.equal(update.check().state, 'dev')
})

test('자동 다운로드와 종료 시 설치를 켜고, 설치 대기 중에는 재확인하지 않는다', () => {
  const stub = new EventEmitter()
  let count = 0
  stub.checkForUpdates = async () => { count++ }
  const messages = []
  const update = updates(stub, e => messages.push(e))
  assert.equal(stub.autoDownload, true)
  assert.equal(stub.autoInstallOnAppQuit, true)
  assert.equal(stub.allowDowngrade, false)
  assert.equal(stub.allowPrerelease, false)
  update.check()
  update.check()
  assert.equal(count, 1)
  stub.emit('update-available', { version: '1.0.1' })
  stub.emit('download-progress', { percent: 75.5 })
  assert.match(update.current().message, /75%/)
  stub.emit('update-downloaded', { version: '1.0.1' })
  update.check()
  assert.equal(count, 1)
  assert.equal(messages.at(-1).state, 'ready')
  assert.match(update.current().message, /종료 시 v1.0.1 설치/)
})

test('오프라인일 때 실패를 알리고 다음 확인을 허용한다', async () => {
  const stub = new EventEmitter()
  stub.checkForUpdates = async () => { throw Error('offline') }
  const update = updates(stub, () => {})
  update.check()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(update.current().state, 'error')
  stub.checkForUpdates = async () => stub.emit('update-not-available')
  assert.equal(update.check().state, 'latest')
})
