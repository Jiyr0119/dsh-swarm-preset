import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Release-document guard: the public READMEs, their screenshots and the npm/GitHub
 * metadata must agree with the package. A broken image or a missing sibling link is
 * invisible locally but breaks the npm/GitHub release page.
 */
const root = process.cwd()
const read = (file: string): string => readFileSync(resolve(root, file), 'utf8')
const RAW_PREFIX = 'https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/'
const readmes = ['README.md', 'docs/README.zh.md'] as const

function imagePaths(document: string): string[] {
  const found = [
    ...[...document.matchAll(/src="([^"]+)"/gu)].map((match) => match[1]),
    ...[...document.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/gu)].map((match) => match[1]),
  ]
  return [...new Set(found as string[])]
}

function localImage(document: string, image: string): string {
  if (image.startsWith(RAW_PREFIX)) return resolve(root, image.slice(RAW_PREFIX.length))
  return resolve(root, dirname(document), image)
}

const siblings: ReadonlyArray<{ repo: string; npm: string }> = [
  { repo: 'dsh-mission-deck', npm: '@jiyr0119/dsh-mission-deck' },
  { repo: 'dsh-workspace-explorer', npm: '@jiyr0119/dsh-workspace-explorer' },
  { repo: 'dsh-git-review', npm: '@jiyr0119/dsh-git-review' },
  { repo: 'dsh-service-console', npm: '@jiyr0119/dsh-service-console' },
  { repo: 'dsh-write-gate', npm: '@jiyr0119/dsh-write-gate' },
  { repo: 'dsh-plugin-starter', npm: '@jiyr0119/dsh-plugin-starter' },
]

interface ModeRecord {
  id: string
  name: string
  description: string
  persona: string
  budget: { direct?: number; default?: [number, number]; complex?: [number, number]; max?: number }
  verification?: string
}

const modesFile = JSON.parse(read('modes.json')) as { default?: string; modes: ModeRecord[] }
const modeIds = modesFile.modes.map((mode) => mode.id)

describe('README placement and language switch', () => {
  it('keeps one root README (English) and the Chinese copy outside the package root', () => {
    expect(existsSync(resolve(root, 'README.md'))).toBe(true)
    expect(existsSync(resolve(root, 'docs/README.zh.md'))).toBe(true)
    expect(existsSync(resolve(root, 'README.zh.md'))).toBe(false)
    const en = read('README.md')
    const zh = read('docs/README.zh.md')
    expect(en).toContain('**[English](README.md)** | [中文]')
    expect(en).toContain('https://github.com/Jiyr0119/dsh-swarm-preset/blob/main/docs/README.zh.md')
    expect(zh).toContain('[English](https://github.com/Jiyr0119/dsh-swarm-preset/blob/main/README.md) | **中文**')
  })
})

describe('README screenshots', () => {
  for (const file of readmes) {
    it(`${file} references real PNG screenshots, including the sidebar, summary and mode selector`, () => {
      const images = imagePaths(read(file)).filter((path) => path.startsWith(RAW_PREFIX) || !/^https?:/iu.test(path))
      const screenshots = images.filter((path) => path.includes('screenshots/'))
      for (const name of ['sidebar-formation.png', 'session-panel-summary.png', 'mode-selector.png']) {
        expect(screenshots.some((path) => path.endsWith(name)), name).toBe(true)
      }
      for (const image of images) {
        const absolute = localImage(file, image)
        expect(existsSync(absolute), image).toBe(true)
        const bytes = readFileSync(absolute)
        expect(statSync(absolute).size, image).toBeGreaterThan(1_000)
        expect(bytes.subarray(1, 4).toString('latin1'), image).toBe('PNG')
      }
    })
  }
})

describe('README sibling links', () => {
  for (const file of readmes) {
    it(`${file} links every sibling GitHub repo and npm package`, () => {
      const document = read(file)
      for (const sibling of siblings) {
        expect(document, sibling.repo).toContain(`https://github.com/Jiyr0119/${sibling.repo}`)
        expect(document, sibling.npm).toContain(`https://www.npmjs.com/package/${sibling.npm}`)
      }
    })
  }
})

describe('publishable package metadata', () => {
  it('declares the public repository, npm publication and release files', () => {
    const manifest = JSON.parse(read('package.json')) as {
      private?: boolean
      version?: string
      description?: string
      publishConfig?: { access?: string }
      repository?: { url?: string }
      homepage?: string
      bugs?: { url?: string }
      scripts?: Record<string, string>
      files?: string[]
      exports?: Record<string, unknown>
    }
    expect(manifest.private).toBeUndefined()
    const latest = read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+) — /mu)?.[1]
    expect(manifest.version, 'package.json version must match the newest CHANGELOG entry').toBe(latest)
    expect(manifest.publishConfig?.access).toBe('public')
    expect(manifest.repository?.url).toBe('git+https://github.com/Jiyr0119/dsh-swarm-preset.git')
    expect(manifest.homepage).toBe('https://github.com/Jiyr0119/dsh-swarm-preset')
    expect(manifest.bugs?.url).toBe('https://github.com/Jiyr0119/dsh-swarm-preset/issues')
    expect(manifest.scripts?.prepublishOnly).toContain('build')
    expect(manifest.exports?.['./icon']).toBe('./icon.svg')
    for (const entry of ['lib', 'docs', 'README.md', 'CHANGELOG.md', 'icon.svg']) {
      expect(manifest.files, entry).toContain(entry)
    }
    expect(existsSync(resolve(root, 'icon.svg'))).toBe(true)
    expect(existsSync(resolve(root, 'CHANGELOG.md'))).toBe(true)
    expect(existsSync(resolve(root, 'docs/PUBLISHING.md'))).toBe(true)
    expect(manifest.description ?? '').not.toMatch(/\bLite\b/u)
  })
})

describe('0.9.0 two-mode data and removal of the lightweight preset', () => {
  it('modes.json declares exactly the two presets with matching budgets', () => {
    expect(modeIds).toEqual(['swarm', 'swarm-pro'])
    expect(JSON.stringify(modesFile)).not.toContain('swarm-lite')
    const swarm = modesFile.modes[0]!
    expect(swarm.budget).toEqual({ direct: 0, default: [4, 6], complex: [6, 10], max: 12 })
    expect(swarm.verification).toBe('recommended')
    expect(swarm.description).toContain('小协作')
    const pro = modesFile.modes[1]!
    expect(pro.budget).toEqual({ direct: 0, default: [6, 8], complex: [8, 12], max: 16 })
    expect(pro.verification).toBe('required')
    expect(pro.description).toContain('不为凑数')
    expect(pro.description).not.toContain('至少')
    // `default` is a declarative package default only; the profile's selectedDefault is the
    // runtime source of truth (docs/PUBLISHING.md and README explain the difference).
    expect(modesFile.default).toBe('swarm')
  })

  it('personas and the generated patch cover the two presets, not swarm-lite', () => {
    expect(existsSync(resolve(root, 'personas/swarm.md'))).toBe(true)
    expect(existsSync(resolve(root, 'personas/swarm-pro.md'))).toBe(true)
    expect(existsSync(resolve(root, 'personas/swarm-lite.md'))).toBe(false)
    const patch = read('cordis.patch.yml')
    expect(patch.match(/- id: preset-(?:swarm-lite|swarm|swarm-pro)\b/g) ?? []).toHaveLength(2)
    expect(patch).not.toContain('- id: preset-swarm-lite')
    expect(patch).toContain('- id: preset-swarm')
    expect(patch).toContain('- id: preset-swarm-pro')
    expect(read('personas/swarm.md')).toContain('小协作')
    expect(read('personas/swarm.md')).toContain('swarm_receipt')
    expect(read('personas/swarm-pro.md')).toContain('swarm_receipt')
    expect(read('personas/swarm-pro.md')).not.toContain('至少 6')
  })
})

describe('0.9.0 public docs: no stale lightweight / three-mode copy', () => {
  const currentDocs = [
    'README.md',
    'docs/README.zh.md',
    'docs/PLAN.md',
    'ROADMAP.md',
    'docs/PUBLISHING.md',
    'demo/README.md',
  ] as const
  // A line may mention a removed/old term only when it is explicitly historical or breaking
  // (upgrade notes, "0.8.x", "removed", "不再", etc.). Current-behaviour copy must not.
  const historicalMarkers = /(0\.8|0\.9|历史|historical|移除|removed|removing|breaking|Breaking|升级|Upgrading|upgrade|兼容|legacy|旧|不再|没有|无|no |drops|removal|改为|必须|selectedDefault)/u
  const stalePatterns: ReadonlyArray<{ name: string; pattern: RegExp }> = [
    { name: 'swarm-lite', pattern: /swarm-lite/u },
    { name: '轻量模式', pattern: /轻量模式/u },
    { name: '至少 6', pattern: /至少 ?6/u },
    { name: '三个模式', pattern: /三个模式|3 个模式/u },
    { name: '三档', pattern: /三档/u },
    { name: 'three modes', pattern: /three swarm modes|three Agent presets|three modes/iu },
    { name: 'at least 6', pattern: /at least 6/iu },
    { name: 'Lite / Standard / Pro', pattern: /Lite \/ Standard \/ Pro/u },
  ]

  for (const file of currentDocs) {
    it(`${file} keeps stale terms out of current-behaviour copy`, () => {
      const violations: string[] = []
      for (const [index, line] of read(file).split('\n').entries()) {
        if (historicalMarkers.test(line)) continue
        for (const { name, pattern } of stalePatterns) {
          if (pattern.test(line)) violations.push(`${file}:${index + 1} [${name}] ${line.slice(0, 140)}`)
        }
      }
      expect(violations, violations.join('\n')).toEqual([])
    })
  }

  it('current mode definitions and tables never present the lightweight preset as a current choice', () => {
    for (const file of ['README.md', 'docs/README.zh.md'] as const) {
      const document = read(file)
      const modeLine = document.split('\n').find((line) => line.startsWith('- **Mode**') || line.startsWith('- **模式'))
      expect(modeLine, file).toBeDefined()
      expect(modeLine, file).not.toContain('swarm-lite')
      expect(modeLine, file).not.toContain('轻量')
      // The Modes table must have exactly one row per preset in modes.json.
      const modeRows = document.split('\n').filter((line) => /^\| `swarm(?:-pro)?` \|/u.test(line))
      expect(modeRows, file).toHaveLength(2)
      expect(modeRows[0], file).toContain('`swarm`')
      expect(modeRows[1], file).toContain('`swarm-pro`')
    }
  })
})

describe('0.9.0 modes table, cost/receipt docs, upgrade notes and workflow guard', () => {
  it('README mode tables and triage copy agree with modes.json', () => {
    const en = read('README.md')
    const zh = read('docs/README.zh.md')
    for (const document of [en, zh]) {
      expect(document).toMatch(/\| 4–6 \| 6–10 \| 12 \|/u)
      expect(document).toMatch(/\| 6–8 \| 8–12 \| 16 \|/u)
      if (document === en) expect(document).toContain('5 template posts')
      else expect(document).toContain('5 个模板岗位')
    }
    expect(en).toContain('direct 0 · small 1–2 (max 4) · substantive 4–6')
    expect(en).toContain('direct 0 · substantive 6–8 (no padding)')
    expect(zh).toContain('直接 0 · 小协作 1–2（上限 4）· 实质 4–6')
    expect(zh).toContain('直接 0 · 实质 6–8（不为凑数）')
  })

  it('documents the cost fields, the receipt tool and the non-billing/non-verdict scope', () => {
    const en = read('README.md')
    const zh = read('docs/README.zh.md')
    const plan = read('docs/PLAN.md')
    const publishing = read('docs/PUBLISHING.md')
    const roadmap = read('ROADMAP.md')
    for (const term of ['leadTokens', 'leadCacheReadTokens', 'childrenCacheReadTokens']) {
      expect(en, term).toContain(term)
      expect(zh, term).toContain(term)
      expect(plan, term).toContain(term)
    }
    for (const term of ['swarm_receipt', 'receipt.json']) {
      expect(en, term).toContain(term)
      expect(zh, term).toContain(term)
      expect(plan, term).toContain(term)
    }
    expect(en).toContain('swarm_receipt(summary, acceptance, verification?, gaps?)')
    expect(zh).toContain('swarm_receipt(summary, acceptance, verification?, gaps?)')
    expect(publishing).toContain('swarm_receipt')
    expect(roadmap).toContain('swarm_receipt')
    // Non-billing scope and self-report (never automatic acceptance).
    expect(en).toContain('四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费')
    expect(zh).toContain('四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费')
    expect(en).toMatch(/self-report plus cited evidence|not an automatic/u)
    expect(zh).toContain('主理人自报 + 引用证据')
    expect(zh).toContain('非自动验收')
    expect(en).toContain('not a Mission Deck ledger')
    expect(zh).toContain('不是 Mission Deck 账本')
  })

  it('explains Host capacity vs mode budget and the two-tier default source', () => {
    const en = read('README.md')
    const zh = read('docs/README.zh.md')
    const publishing = read('docs/PUBLISHING.md')
    for (const document of [en, zh, publishing]) {
      expect(document).toContain('maxActiveSubagents')
      expect(document).toContain('selectedDefault')
    }
    expect(zh).toContain('Host 并发容量 vs 模式预算')
    expect(en).toContain('Host 并发容量 vs 模式预算')
  })

  it('publishes the swarm-lite removal as a breaking change with upgrade steps', () => {
    const en = read('README.md')
    const zh = read('docs/README.zh.md')
    const changelog = read('CHANGELOG.md')
    const publishing = read('docs/PUBLISHING.md')
    for (const term of ['Upgrading from 0.8.x', 'Unknown agent preset: swarm-lite', 'selectedDefault', 'no automatic migration']) {
      expect(en, term).toContain(term)
    }
    for (const term of ['从 0.8.x 升级', 'Unknown agent preset: swarm-lite', 'selectedDefault', '没有自动迁移']) {
      expect(zh, term).toContain(term)
    }
    expect(changelog).toContain('Breaking / upgrade notes')
    expect(changelog).toContain('Unknown agent preset: swarm-lite')
    expect(publishing).toContain('Unknown agent preset: swarm-lite')
    expect(publishing).toContain('agent-preset/not-found')
  })

  it('publish.yml proves registry visibility instead of treating E409 as success', () => {
    const workflow = read('.github/workflows/publish.yml')
    for (const term of ['VERIFY_ATTEMPTS', 'VERIFY_INTERVAL', 'not visible', 'npm view', 'previously published', 'previously staged']) {
      expect(workflow, term).toContain(term)
    }
    expect(workflow).toContain('exit "$STATUS"')
    expect(workflow).not.toContain('treating the conflict as success')
    // Trusted Publishing/OIDC is preserved: no static token, no registry-url input.
    expect(workflow).toContain('id-token: write')
    expect(workflow).toContain('NODE_AUTH_TOKEN: ""')
    expect(workflow).not.toMatch(/^\s+registry-url:/mu)
  })

  it('keeps the historical v0.8.0 report and demo material explicitly marked, with the new files present', () => {
    const report = read('docs/reports/swarm-mode-report.html')
    expect(report).toContain('本报告评估对象为 <strong>v0.8.0（三模式时期）</strong>')
    expect(report).toContain('v0.9.0 已收敛为两模式')
    expect(existsSync(resolve(root, 'docs/reports/v0.9.0-delivery.md'))).toBe(true)
    expect(read('docs/reports/delivery-summary.md')).toContain('v0.9.0-delivery.md')
    expect(existsSync(resolve(root, 'demo/v0.9-visual-mock.html'))).toBe(true)
    expect(existsSync(resolve(root, 'demo/v0.9-aurora-design.md'))).toBe(true)
    const demoReadme = read('demo/README.md')
    expect(demoReadme).toContain('不是插件实机 UI')
    expect(demoReadme).toContain('v0.9-visual-mock.html')
  })

  it('screenshots.json lists real PNG files on disk', () => {
    const list = JSON.parse(read('screenshots.json')) as string[]
    expect(list.length).toBeGreaterThanOrEqual(9)
    for (const entry of list) {
      const absolute = resolve(root, entry)
      expect(existsSync(absolute), entry).toBe(true)
      expect(statSync(absolute).size, entry).toBeGreaterThan(1_000)
      expect(readFileSync(absolute).subarray(1, 4).toString('latin1'), entry).toBe('PNG')
    }
    expect(list).toContain('docs/screenshots/mode-selector.png')
  })
})

describe('plugin display metadata, detail document and preview', () => {
  it('locale resources declare a localized title, description and packaged detail document', () => {
    const manifest = JSON.parse(read('package.json')) as {
      files?: string[]
      exports?: Record<string, unknown>
    }
    expect(manifest.exports?.['./locale/*.json']).toBe('./locale/*.json')
    expect(manifest.files).toContain('locale')
    expect(manifest.files).toContain('docs')
    for (const [locale, title, detail] of [
      ['en', 'Swarm Formation', 'docs/DETAIL.md'],
      ['zh', '蜂群编队', 'docs/DETAIL.zh.md'],
    ] as const) {
      const file = `locale/${locale}.json`
      const parsed = JSON.parse(read(file)) as {
        meta?: { title?: string; description?: string; detail?: string }
      }
      expect(parsed.meta?.title, file).toBe(title)
      expect(parsed.meta?.description ?? '', file).not.toBe('')
      expect(parsed.meta?.description ?? '', file).not.toMatch(/<[a-z/]|\]\(/iu)
      expect(parsed.meta?.detail, file).toBe(detail)
      expect(existsSync(resolve(root, detail)), detail).toBe(true)
    }
  })

  it('each localized detail document is one image line referencing the packaged preview', () => {
    for (const file of ['docs/DETAIL.md', 'docs/DETAIL.zh.md'] as const) {
      const lines = read(file).split('\n').filter((line) => line.trim() !== '')
      expect(lines, file).toHaveLength(1)
      expect(lines[0], file).toMatch(/^!\[[^\]]{20,}\]\(preview\.svg\)$/u)
    }
    expect(existsSync(resolve(root, 'docs/preview.svg'))).toBe(true)
  })

  it('preview.svg is a self-contained 640x360 text-free illustration under 1 MiB', () => {
    const svg = read('docs/preview.svg')
    expect(svg).toMatch(/<svg[^>]*width="640"[^>]*height="360"[^>]*viewBox="0 0 640 360"/u)
    expect(svg).not.toMatch(/<(?:text|script|style|foreignObject|image|animate|animateTransform|set)\b/iu)
    expect(svg).not.toMatch(/\son[a-z]+\s*=/iu)
    expect(svg).not.toMatch(/(?:href|src)=["']https?:/iu)
    expect(statSync(resolve(root, 'docs/preview.svg')).size).toBeLessThan(1024 * 1024)
    const ids = [...svg.matchAll(/\bid="([^"]+)"/gu)].map((match) => match[1])
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('0.10.0 Quiet Precision: version, preview, design archive and reproducible harness', () => {
  it('0.10.0 is declared consistently as published and independently accepted, with Quiet Precision metadata', () => {
    const manifest = JSON.parse(read('package.json')) as { version?: string }
    expect(manifest.version).toBe('0.10.0')
    const changelog = read('CHANGELOG.md')
    expect(changelog).toMatch(/^## 0\.10\.0 — /mu)
    expect(changelog).toContain('Quiet Precision')
    expect(changelog).toContain('published to npm')
    expect(changelog).toContain('tag `v0.10.0`')
    expect(changelog).toContain('dist-tags.latest = 0.10.0')
    expect(changelog).toContain('Release record (2027-01-02)')
    expect(changelog).toContain('Final harness run')
    expect(changelog).toContain('2500px')
    expect(changelog).toContain('309.7px')
    expect(read('docs/reports/v0.10.0-delivery.md')).toContain('2500')
    for (const file of ['locale/en.json', 'locale/zh.json'] as const) {
      const parsed = JSON.parse(read(file)) as { meta?: { description?: string } }
      expect(parsed.meta?.description ?? '', file).toContain('Quiet Precision')
    }
    const enDetail = read('docs/DETAIL.md')
    const zhDetail = read('docs/DETAIL.zh.md')
    expect(enDetail).toContain('Quiet Precision')
    expect(zhDetail).toContain('静默精密')
    // Quiet Precision preview: no gradients (v0.9 preview had several), host-neutral palette, text-free.
    const preview = read('docs/preview.svg')
    expect(preview).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/iu)
    expect(preview).toContain('#4176e6')
    expect(preview).toContain('#0f1115')
    expect(preview).toContain('#f59e0b')
    expect(preview).toContain('#ef4444')
  })

  it('archives the v0.10 design material and keeps v0.9/v0.8 history (design mock is not shipped UI)', () => {
    const archive = 'demo/v0.10-quiet-precision'
    for (const file of ['SPEC.md', 'quiet-mock.html', 'metrics.json', 'audit-720.json', 'current-vs-quiet-720.png', 'quiet-light-720.png', 'quiet-light-420.png', 'quiet-compact-card-360.png', 'audit/TYPOGRAPHY.md', 'audit/NEXT-ROUND.md', 'audit/CHALLENGE.md', 'audit/IMPACT.md', 'audit/VISUAL.md']) {
      expect(existsSync(resolve(root, archive, file)), `${archive}/${file}`).toBe(true)
    }
    for (const legacy of ['demo/v0.9-visual-mock.html', 'demo/v0.9-aurora-design.md', 'demo/v0.8-formation-graph-mock.html']) {
      expect(existsSync(resolve(root, legacy)), legacy).toBe(true)
    }
    const readme = read('demo/README.md')
    expect(readme).toContain('v0.10-quiet-precision')
    expect(readme).toContain('设计稿 ≠ 实装')
    expect(readme).toContain('不是插件实机 UI')
  })

  it('commits a rerunnable visual harness (real components + host tokens + scenarios + audit) and documents the command', () => {
    for (const file of ['shoot.mjs', 'entry.tsx', 'scenarios.json', 'host-tokens.json', 'vite.config.mjs', 'index.html', 'README.md']) {
      expect(existsSync(resolve(root, 'scripts/visual', file)), `scripts/visual/${file}`).toBe(true)
    }
    const scenarios = JSON.parse(read('scripts/visual/scenarios.json')) as { scenarios: Array<{ name: string; theme: string; variant: string; targets?: Record<string, unknown> }> }
    const names = scenarios.scenarios.map((scenario) => scenario.name)
    for (const required of ['sidebar-720-light', 'sidebar-720-dark', 'sidebar-420-light', 'sidebar-420-dark', 'sidebar-420-n32-light', 'sidebar-420-n32-mobile-open', 'aside-340-light', 'aside-360-light', 'aside-300-light', 'legacy-720-light', 'plan-720-light', 'exec-720-light', 'empty-720-light', 'aside-340-empty']) {
      expect(names, required).toContain(required)
    }
    const byName = new Map(scenarios.scenarios.map((scenario) => [scenario.name, scenario]))
    expect(byName.get('sidebar-720-light')?.targets).toMatchObject({ pageMax: 2800, firstFourMax: 1750 })
    expect(byName.get('sidebar-420-light')?.targets).toMatchObject({ pageMax: 4600, firstFourMax: 3000 })
    expect(byName.get('sidebar-420-n32-light')?.targets).toMatchObject({ pageMax: 5800 })
    expect(byName.get('aside-340-light')?.targets).toMatchObject({ cardBareMax: 360, cardShellMax: 420 })
    expect(byName.get('sidebar-420-n32-mobile-open')).toMatchObject({ fixture: 'build32', open: 'mobile-all', docs: 'sidebar-32-nodes-expanded.png' })
    const tokens = JSON.parse(read('scripts/visual/host-tokens.json')) as Record<string, Record<string, string>>
    expect(tokens.light['--dsw-alias-label-primary']).toBe('rgb(15, 17, 21)')
    expect(tokens.dark['--dsw-alias-bg-layer-1']).toBe('rgb(35, 35, 36)')
    const harnessReadme = read('scripts/visual/README.md')
    expect(harnessReadme).toContain('node scripts/visual/shoot.mjs --write-docs')
    expect(harnessReadme).toContain('Frozen v0.10 targets')
    expect(harnessReadme).toContain('Final v0.10.0 run')
    expect(harnessReadme).toContain('metrics.json')
    const shots = JSON.parse(read('screenshots.json')) as string[]
    for (const shot of ['sidebar-dark.png', 'sidebar-32-nodes.png', 'sidebar-32-nodes-expanded.png', 'overview-32.png', 'receipt-empty.png']) {
      expect(shots, shot).toContain(`docs/screenshots/${shot}`)
      expect(read('README.md'), shot).toContain(shot)
      expect(read('docs/README.zh.md'), shot).toContain(shot)
    }
  })
})
