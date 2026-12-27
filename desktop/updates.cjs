// 설치본은 시작 시와 이후 6시간마다 공개 정식 릴리스를 확인한다.
function updates(updater, notify) {
  let state = updater
    ? { state: 'idle', message: '업데이트 확인' }
    : { state: 'dev', message: '개발 모드' }
  const current = () => state
  const change = (next, message) => {
    state = { state: next, message }
    notify({ type: 'update', ...state })
  }
  const failed = () => change('error', '업데이트 확인 실패 · 다시 시도')
  const check = () => {
    if (updater && !['checking', 'downloading', 'ready'].includes(state.state)) {
      change('checking', '업데이트 확인 중')
      updater.checkForUpdates().catch(failed)
    }
    return current()
  }
  if (updater) {
    updater.autoDownload = true
    updater.autoInstallOnAppQuit = true
    updater.allowDowngrade = false
    updater.allowPrerelease = false
    updater.logger = null
    updater.on('update-not-available', () => change('latest', '최신 버전입니다'))
    updater.on('update-available', info => change('downloading', 'v' + info.version + ' 받는 중'))
    updater.on('download-progress', info => change('downloading', '업데이트 ' + Math.floor(info.percent) + '%'))
    updater.on('update-downloaded', info => change('ready', '종료 시 v' + info.version + ' 설치'))
    updater.on('error', failed)
  }
  return { check, current }
}

module.exports = { updates }
