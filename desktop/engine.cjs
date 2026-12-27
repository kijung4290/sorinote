const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const fs = require('node:fs')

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
    if (!packaged) process.stderr.write(bytes)
  })
  child.on('error', () => onFailure('음성 엔진을 시작할 수 없습니다. 설치를 확인하세요.'))
  child.on('close', () => {
    resolveExit()
    onFailure('음성 엔진이 종료됐습니다. 소리노트를 다시 실행하세요.')
  })
  child.stdin.on('error', () => onFailure('음성 엔진 연결이 끊겼습니다.'))
  createInterface({ input: child.stdout }).on('line', line => {
    let event
    try { event = JSON.parse(line) } catch { return }
    if (event.type === 'fatal') return onFailure(event.message)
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
  return { call, quit }
}

module.exports = { launchEngine }
