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
  })
})
