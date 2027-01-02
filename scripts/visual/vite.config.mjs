// Vite config for the reproducible visual harness.
// Builds scripts/visual/entry.tsx against the real React components of the repo under test.
// VISUAL_REPO selects which checkout's src/ is rendered (default: this repo) so the same
// harness can produce a baseline on an older commit in a git worktree.
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createRequire } from 'node:module'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(process.env.VISUAL_REPO ?? path.join(here, '..', '..'))
const outDir = path.resolve(process.env.VISUAL_OUT ?? '/tmp/swarm-v10/visual/dist')
const require = createRequire(path.join(repo, 'package.json'))
const reactDir = path.dirname(require.resolve('react/package.json'))
const reactDomDir = path.dirname(require.resolve('react-dom/package.json'))

export default {
  root: here,
  base: './',
  resolve: {
    alias: {
      '@repo': path.join(repo, 'src'),
      react: reactDir,
      'react-dom': reactDomDir,
    },
  },
  build: { outDir, emptyOutDir: true, minify: false },
}
