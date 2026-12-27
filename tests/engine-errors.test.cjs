const { test } = require('node:test')
const assert = require('node:assert/strict')
const { failureMessage } = require('../desktop/engine.cjs')

test('Windows DLL 오류와 CPU 명령 오류를 구분한다', () => {
  assert.match(failureMessage(-1073741515, '', false), /DLL.*\n오류 코드 0xC0000135/)
  assert.match(failureMessage(1, 'ImportError: DLL load failed', false), /Visual C\+\+/)
  assert.match(failureMessage(0xC000001D, '', false), /CPU/)
  assert.match(failureMessage(1, 'qt platform plugin', false), /화면 구성/)
})

test('실행 단계와 코드만 안내하고 원본 오류의 경로와 기록 내용은 내보내지 않는다', () => {
  const message = failureMessage(1, 'sqlite3.OperationalError: C:\\비공개\\임시기록', true)
  assert.match(message, /실행 중/)
  assert.match(message, /저장 폴더/)
  assert.doesNotMatch(message, /비공개|임시기록|OperationalError/)
})
