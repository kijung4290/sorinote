const { execFileSync } = require('node:child_process')
const fs = require('node:fs')

function nextVersion(minimum, tags) {
  const parse = text => text.split('.').map(Number)
  const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  const releases = tags.filter(tag => /^v\d+\.\d+\.\d+$/.test(tag))
    .map(tag => parse(tag.slice(1))).sort(compare)
  const latest = releases.at(-1)
  if (!latest || compare(parse(minimum), latest) > 0) return minimum
  latest[2]++
  return latest.join('.')
}

if (require.main === module) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim().split(/\r?\n/)
  const current = git('tag', '--points-at', 'HEAD').find(tag => /^v\d+\.\d+\.\d+$/.test(tag))
  const version = current?.slice(1) || nextVersion(require('../package.json').version, git('tag', '--list'))
  console.log('소리노트 v' + version)
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + version + '\n')
  }
}
module.exports = { nextVersion }
