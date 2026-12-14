import { entryId } from './settings.js'

// Replaced by esbuild from the same package.json that dsh installs.
declare const __PLUGIN_VERSION__: string
export const currentVersion = __PLUGIN_VERSION__
const repository = 'tayvey/dsh-nudge'
const api = 'https://api.github.com/repos/' + repository
const commitPattern = /^[0-9a-f]{40}$/
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const sourcePattern = /^(?:github:|git@github\.com:|(?:git\+)?(?:https?|ssh|git):\/\/(?:git@)?github\.com\/)tayvey\/dsh-nudge(?:\.git)?#[0-9a-f]{40}$/i

interface Release {
  version: string
  spec: string
  source: '正式版' | 'main'
}

interface Bundle {
  name: string
  source?: string
  version?: string
  update?: 'registry' | 'git'
}

type Result<T> = { ok: true; value: T } | { ok: false }
interface Change { application: string; failedAt?: string }
export interface PluginManager {
  listBundles(options: { names: string[] }): Promise<Result<Bundle[]>>
  updateBundle(name: string, version: string, options: { spec: string }): Promise<Result<{
    step: 'check' | 'remove' | 'install'
    result: Change
    restore?: Change
  }>>
}

type UpdateState =
  | { phase: 'idle' | 'checking' | 'installing' | 'message'; message: string }
  | { phase: 'available' | 'manual'; message: string; release: Release }

class CheckError extends Error {}

function parts(version: string) {
  if (!versionPattern.test(version)) {
    throw new CheckError('暂时无法识别 GitHub 上的版本号。')
  }
  const values = version.split('.').map(Number)
  if (!values.every(Number.isSafeInteger)) throw new CheckError('版本号无效。')
  return values
}

function newer(version: string, installed: string) {
  const left = parts(version)
  const right = parts(installed)
  const first = left.findIndex((part, index) => part !== right[index])
  return first !== -1 && left[first]! > right[first]!
}

async function github(path: string, signal: AbortSignal, raw = false) {
  const response = await window.fetch(api + path, {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  })
  if (response.status === 403 || response.status === 429) {
    throw new CheckError('GitHub 暂时限制了访问，请稍后再试。')
  }
  if (!response.ok) throw new CheckError('GitHub 返回 HTTP ' + response.status + '，请稍后重试。')
  return response.json()
}

// The tag list isn't sorted by semantic version. Look through every page
// before deciding that the repository has no stable release.
async function latestTag(signal: AbortSignal) {
  let best: { version: string; sha: string } | undefined
  for (let page = 1; ; page++) {
    const tags = await github('/tags?per_page=100&page=' + page, signal)
    if (!Array.isArray(tags)) throw new CheckError('无法读取 GitHub 版本标签。')
    for (const tag of tags) {
      if (typeof tag?.name !== 'string') throw new CheckError('无法识别 GitHub 版本标签。')
      const version = tag.name.replace(/^v/, '')
      if (!versionPattern.test(version)) continue
      if (!best || newer(version, best.version)) best = { version, sha: tag.commit?.sha }
    }
    if (tags.length < 100) return best
  }
}

const reinstall = '当前安装方式不支持直接更新。请先复制新版地址，在「插件」中卸载旧版，再用此地址安装。'

export function createUpdates(manager: () => PluginManager | undefined) {
  let state: UpdateState = { phase: 'idle', message: '' }
  const listeners = new Set<() => void>()
  const lifetime = new AbortController()
  let cached: Pick<Release, 'spec' | 'version'> | undefined

  function publish(next: UpdateState) {
    if (lifetime.signal.aborted) return
    state = next
    for (const listener of listeners) listener()
  }

  function message(text: string) {
    publish({ phase: 'message', message: text })
  }

  // Only use main if GitHub positively reported no stable tags. Network
  // failures must never switch users to an unreleased commit.
  async function latest(): Promise<Release> {
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10000)])
    const tag = await latestTag(signal)
    let sha = tag?.sha
    if (!tag) {
      const ref = await github('/git/ref/heads/main', signal)
      if (ref?.object?.type === 'commit') sha = ref.object.sha
    }
    if (typeof sha !== 'string' || !commitPattern.test(sha)) {
      throw new CheckError('无法确认 GitHub 上的最新提交。')
    }
    const spec = 'github:' + repository + '#' + sha
    const source = tag ? '正式版' : 'main'
    if (cached?.spec !== spec) {
      const pkg = await github('/contents/package.json?ref=' + sha, signal, true)
      if (pkg?.name !== entryId || typeof pkg.version !== 'string' || !pkg.dsh?.bundle?.patch) {
        throw new CheckError('GitHub 上的插件信息不完整，请稍后重试。')
      }
      parts(pkg.version)
      cached = { spec, version: pkg.version }
    }
    if (tag && tag.version !== cached.version) throw new CheckError('版本标签与插件版本不一致，已停止更新。')
    return { ...cached, source }
  }

  async function check() {
    if (state.phase === 'checking' || state.phase === 'installing' || lifetime.signal.aborted) return
    publish({ phase: 'checking', message: '正在检查更新…' })
    let release: Release
    try {
      release = await latest()
      if (!newer(release.version, currentVersion)) {
        return message(release.version === currentVersion ? '已是最新版本 · ' + release.source
          : '当前版本高于 ' + release.source + ' v' + release.version + '，无需更新。')
      }
    } catch (error) {
      return message(error instanceof CheckError ? error.message : '检查更新失败，请检查网络和 GitHub 代理后重试。')
    }
    try {
      const service = manager()
      const result = await service?.listBundles({ names: [entryId] })
      const bundle = result?.ok && result.value.find(item => item.name === entryId)
      if (bundle && bundle.version && bundle.version !== currentVersion) {
        return message('已安装的版本与当前运行版本不同，请重启 dsh 后再检查。')
      }
      if (service && bundle && bundle.update === 'git' && sourcePattern.test(bundle.source ?? '') &&
        typeof service.updateBundle === 'function') {
        return publish({ phase: 'available', release, message: '由 dsh 插件管理器安装，设置页可能会暂时关闭。' })
      }
      if (bundle) return publish({ phase: 'manual', release, message: reinstall })
    } catch {
      // A client without plugin management can still show the verified spec.
    }
    publish({ phase: 'manual', release, message: '当前无法使用插件管理器更新，请在有管理权限的 dsh 中用下方地址重新安装。' })
  }

  async function install() {
    if (state.phase !== 'available' || lifetime.signal.aborted) return
    const { release } = state
    publish({ phase: 'installing', message: '正在安装 v' + release.version + '，请稍候…' })
    try {
      const service = manager()
      if (!service) return publish({ phase: 'manual', release, message: reinstall })
      // dsh checks origin and version again and owns removal and rollback.
      const answer = await service.updateBundle(entryId, release.version, { spec: release.spec })
      if (!answer.ok) return message('未能确认更新结果，请在「插件」中查看安装状态。')
      const { step, result, restore } = answer.value
      if (step === 'install' && result.application === 'restart-required') {
        return message('已安装 v' + release.version + '，请完全退出并重启 dsh。')
      }
      if (step === 'install' && result.application === 'applied') {
        return message('已安装 v' + release.version + '。若版本号未刷新，请重启 dsh。')
      }
      if (restore?.application === 'applied' || restore?.application === 'restart-required') {
        return message('更新失败，dsh 已恢复旧版。请重启后再试。')
      }
      if (result.failedAt === 'spec-host') return message('dsh 无法访问 GitHub，请检查 Git 代理后重试。')
      publish({ phase: 'manual', release, message: '更新未完成，请先在「插件」中检查安装状态，必要时用下方地址重新安装。' })
    } catch {
      message('更新连接中断，请在「插件」中查看安装状态。')
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    check, install,
    dispose: () => lifetime.abort(),
  }
}

export type Updates = ReturnType<typeof createUpdates>
