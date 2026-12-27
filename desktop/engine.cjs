const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const fs = require('node:fs')

// 오류 원문에는 파일 경로나 전사문이 섞일 수 있으므로 분류와 종료 코드만 표시한다.
function failureMessage(code, details, ready) {
  const hex = Number.isInteger(code) ? '0x' + (code >>> 0).toString(16).padStart(8, '0').toUpperCase() : '알 수 없음'
  const where = ready ? '음성 엔진이 실행 중에 종료됐습니다.' : '음성 엔진을 시작하지 못했습니다.'
  let reason = '다시 실행해도 문제가 계속되면 아래 오류 코드를 알려 주세요.'
  if (hex === '0xC000001D') {
    reason = '이 PC의 프로세서에서 실행할 수 없는 명령이 감지됐습니다. CPU 모델을 확인하세요.'
  } else if (/qt platform plugin|qwindows\.dll/i.test(details)) {
    reason = '화면 구성 요소를 불러오지 못했습니다. 최신 설치 파일로 다시 설치하세요.'
  } else if (/permissionerror|sqlite3\.|access is denied/i.test(details)) {
    reason = '노트 저장 폴더의 접근 권한과 디스크 여유 공간을 확인하세요.'
  } else if (['0xC0000135', '0xC0000139', '0xC000007B'].includes(hex) ||
             /dll load failed|failed to load python dll|msvcp140|vcruntime140/i.test(details)) {
    reason = '필수 DLL을 불러오지 못했습니다. 최신 소리노트와 Microsoft Visual C++ x64 런타임을 설치하거나 복구하세요.'
  }
  return [where, reason, '오류 코드 ' + hex].join('\n')
}

function launchEngine({ packaged, root, notify, fatal }) {
  const directory = root
  const venv = path.join(root, 'tmp', 'venv', 'Scripts', 'python.exe')
  const command = packaged ? path.join(directory, 'SoriEngine.exe')
    : (fs.existsSync(venv) ? venv : 'python')
  const child = spawn(command, packaged ? [] : ['-u', 'desktop_engine.py'], {
    cwd: directory, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUTF8: '1' }
  })
  let seq = 0
  let ended = false
  let closing = false
  let ready = false
  let details = ''
  const pending = new Map()
  let resolveExit
  const exited = new Promise(resolve => { resolveExit = resolve })
  const onFailure = message => {
    if (ended) return
    ended = true
    for (const task of pending.values()) task.reject(new Error(message))
    pending.clear()
    if (!closing) fatal(message)
  }
  child.stderr.on('data', bytes => {
    details = (details + bytes.toString('utf8')).slice(-4096)
    if (!packaged) process.stderr.write(bytes)
  })
  child.on('error', () => onFailure('음성 엔진을 시작할 수 없습니다. 설치를 확인하세요.'))
  child.on('close', code => {
    resolveExit()
    onFailure(failureMessage(code, details, ready))
  })
  child.stdin.on('error', err => {
    // 시작 실패로 파이프가 닫힐 때는 close에서 실제 종료 코드를 받는다.
    if (!['EPIPE', 'ECONNRESET', 'EOF'].includes(err.code)) onFailure('음성 엔진 연결이 끊겼습니다.')
  })
  createInterface({ input: child.stdout }).on('line', line => {
    let event
    try { event = JSON.parse(line) } catch { return }
    if (event.type === 'fatal') return onFailure(event.message)
    if (event.type === 'ready') ready = true
    if (event.type) return notify(event)
    const task = pending.get(event.seq)
    if (!task) return
    pending.delete(event.seq)
    if (event.error) task.reject(new Error(event.error))
    else {
      if (task.method === 'quit') closing = true
      task.resolve(event.result)
    }
  })

  function call(method, data = {}) {
    return new Promise((resolve, reject) => {
      if (ended || closing) return reject(new Error('음성 엔진이 종료되었습니다.'))
      const request = JSON.stringify({ seq: ++seq, method, data })
      pending.set(seq, { resolve, reject, method })
      child.stdin.write(request + '\n')
    })
  }
  async function quit() {
    if (!ended && !closing) await call('quit')
    child.stdin.end()
    await exited
  }
  return { call, quit, pid: child.pid }
}

module.exports = { launchEngine, failureMessage }
