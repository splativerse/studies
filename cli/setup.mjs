import { spawnSync } from 'node:child_process'
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('.', import.meta.url)
const args = process.argv.slice(2)

async function install(problem, action, executable, argv, manual) {
  const interactive =
    process.stdin.isTTY &&
    process.stderr.isTTY &&
    !args.some((arg) => ['-', '--config=-', '--input=-', '-i-'].includes(arg))
  let accepted = args.includes('--install-missing')
  if (args.includes('--no-install')) accepted = false
  else if (!accepted && interactive) {
    const terminal = createInterface({ input: process.stdin, output: process.stderr })
    try {
      const answer = await terminal.question(problem + '\n' + action + '? [y/N] ')
      accepted = /^y(es)?$/i.test(answer.trim())
    } finally {
      terminal.close()
    }
  }
  if (!accepted) throw Error(problem + ' Run ' + manual + ' or retry with --install-missing.')
  console.error(action + '…')
  const result = spawnSync(executable, argv, { cwd: fileURLToPath(root), stdio: ['ignore', 2, 2] })
  if (result.status !== 0)
    throw Error(
      'Installation failed (' +
        (result.error?.message ?? result.signal ?? result.status) +
        '). Try ' +
        manual,
    )
}

// Before importing the command parser, check the local installation using only Node.
export async function ensurePackages() {
  const { dependencies } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  const missing = () =>
    Object.keys(dependencies).filter(
      (name) => !existsSync(new URL('node_modules/' + name + '/package.json', root)),
    )
  const names = missing()
  if (!names.length) return
  await install(
    'Missing CLI dependencies: ' + names.join(', ') + '.',
    'Install the pinned npm packages in cli/',
    'npm',
    ['install', '--ignore-scripts', '--no-save', '--no-audit', '--no-fund'],
    'npm ci --prefix cli',
  )
  if (missing().length) throw Error('Incomplete installation. Run npm ci --prefix cli.')
}

function executable(path) {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}
export async function browserPath(
  chromium,
  candidates = [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ],
) {
  const selected = process.env.STUDY_CHROMIUM
  if (selected) {
    if (!executable(selected))
      throw Error(
        'STUDY_CHROMIUM is not executable: ' + selected + '. Correct the path or unset STUDY_CHROMIUM.',
      )
    return selected
  }
  const cached = chromium.executablePath()
  const path = [...candidates, cached].find(executable)
  if (path) return path
  const script = 'node_modules/playwright-core/cli.js'
  await install(
    'Chromium not found. Set STUDY_CHROMIUM to your browser path.',
    'Download Chromium into the Playwright cache',
    process.execPath,
    [script, 'install', 'chromium'],
    'node cli/' + script + ' install chromium',
  )
  if (!executable(cached))
    throw Error('Browser installation incomplete. Set STUDY_CHROMIUM to the browser executable.')
  return cached
}
