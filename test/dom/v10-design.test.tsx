/**
 * v0.10.0 "Quiet Precision" cross-cutting design, typography and a11y guards.
 *
 * These tests are deliberately source-scan first: the v0.10 contracts are mostly
 * "never write this again" rules (no raw off-scale sizes, no gradients/keyframes,
 * no teal/violet, no 999px pills, no green on the receipt, legend/fold controls
 * outside role="img"). A small render check covers the runtime root `lang`.
 *
 * The scans read `src/client/**\/*.{ts,tsx}` at test time and ignore comments and
 * the token definition file itself. When a guard fails it prints `file:line` so
 * the owning implementer can fix the exact spot instead of guessing.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { render, screen } from '@testing-library/react'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import * as theme from '../../src/client/formation/theme'
import { COLORS, MONO } from '../../src/client/tokens'
import {
  FONT_MONO,
  MIN_FONT_SIZE,
  MONO_STYLE,
  TYPE,
  TYPE_SIZES,
  TYPE_WEIGHTS,
} from '../../src/client/typography'
import { loadDirections, loadModes } from '../../src/host/data'
import type { FormationOutcome } from '../../src/client/remote'
import type { FormationSnapshot } from '../../src/shared'

// ---------------------------------------------------------------------------
// Source loading and small scan helpers
// ---------------------------------------------------------------------------

// Vitest runs from the package root; `import.meta.url` is not a file: URL under jsdom.
const REPO_ROOT = process.cwd()
const CLIENT_ROOT = join(REPO_ROOT, 'src', 'client')
const TYPOGRAPHY_FILE = 'src/client/typography.ts'

interface ClientSource {
  readonly abs: string
  readonly rel: string
  readonly raw: string
  /** Same length/newlines as `raw`, with comments replaced by spaces. */
  readonly code: string
  readonly sf: ts.SourceFile
}

interface Violation {
  readonly file: string
  readonly line: number
  readonly message: string
}

/** Minimal shape used by the pure pattern scanners (also lets tests feed fixtures). */
interface ScannableSource {
  readonly rel: string
  readonly raw: string
  readonly code: string
}

/**
 * Remove `//` and `/* *\/` comments while preserving offsets and newlines so
 * violation line numbers stay aligned with the real file. Strings and template
 * literals are kept verbatim (UI text like `SWARM FORMATION` must still be
 * visible to the eyebrow scan).
 */
function stripComments(source: string): string {
  const out = source.split('')
  let i = 0
  let mode: 'code' | 'template' | 'line' | 'block' | 'single' | 'double' = 'code'
  const codeStack: { templateExpr: boolean; depth: number }[] = [{ templateExpr: false, depth: 0 }]
  const blank = (index: number): void => {
    if (out[index] !== '\n' && out[index] !== '\r') out[index] = ' '
  }
  while (i < source.length) {
    const ch = source[i]
    const next = source[i + 1]
    if (mode === 'line') {
      if (ch === '\n') mode = 'code'
      else blank(i)
      i += 1
      continue
    }
    if (mode === 'block') {
      if (ch === '*' && next === '/') {
        blank(i)
        blank(i + 1)
        mode = 'code'
        i += 2
        continue
      }
      blank(i)
      i += 1
      continue
    }
    if (mode === 'single' || mode === 'double') {
      if (ch === '\\') {
        i += 2
        continue
      }
      if ((mode === 'single' && ch === "'") || (mode === 'double' && ch === '"')) mode = 'code'
      i += 1
      continue
    }
    if (mode === 'template') {
      if (ch === '\\') {
        i += 2
        continue
      }
      if (ch === '`') {
        mode = 'code'
        i += 1
        continue
      }
      if (ch === '$' && next === '{') {
        codeStack.push({ templateExpr: true, depth: 1 })
        mode = 'code'
        i += 2
        continue
      }
      i += 1
      continue
    }
    // mode === 'code'
    if (ch === '/' && next === '/') {
      blank(i)
      blank(i + 1)
      mode = 'line'
      i += 2
      continue
    }
    if (ch === '/' && next === '*') {
      blank(i)
      blank(i + 1)
      mode = 'block'
      i += 2
      continue
    }
    if (ch === "'") {
      mode = 'single'
      i += 1
      continue
    }
    if (ch === '"') {
      mode = 'double'
      i += 1
      continue
    }
    if (ch === '`') {
      mode = 'template'
      i += 1
      continue
    }
    const state = codeStack[codeStack.length - 1]
    if (ch === '{') {
      state.depth += 1
      i += 1
      continue
    }
    if (ch === '}') {
      if (state.templateExpr && state.depth === 1) {
        codeStack.pop()
        mode = 'template'
        i += 1
        continue
      }
      if (state.depth > 0) state.depth -= 1
      i += 1
      continue
    }
    i += 1
  }
  return out.join('')
}

function listClientSources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) listClientSources(full, out)
    else if (/\.(?:ts|tsx)$/u.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

function loadClientSources(): ClientSource[] {
  return listClientSources(CLIENT_ROOT)
    .sort()
    .map((abs) => {
      const raw = readFileSync(abs, 'utf8')
      return {
        abs,
        rel: relative(REPO_ROOT, abs),
        raw,
        code: stripComments(raw),
        sf: ts.createSourceFile(
          abs,
          raw,
          ts.ScriptTarget.Latest,
          true,
          abs.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        ),
      }
    })
}

const CLIENT_SOURCES = loadClientSources()
const SOURCE_BY_REL = new Map(CLIENT_SOURCES.map((src) => [src.rel, src]))

function source(rel: string): ClientSource {
  const found = SOURCE_BY_REL.get(rel)
  if (found === undefined) throw new Error(`v10-design guard: missing source ${rel}`)
  return found
}

function syntheticSource(rel: string, text: string): ClientSource {
  return {
    abs: rel,
    rel,
    raw: text,
    code: stripComments(text),
    sf: ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
  }
}

function lineAt(text: string, offset: number): number {
  let line = 1
  for (let i = 0; i < offset && i < text.length; i += 1) if (text.charCodeAt(i) === 10) line += 1
  return line
}

function violationAtNode(src: ClientSource, node: ts.Node, message: string): Violation {
  const pos = node.getStart(src.sf)
  return { file: src.rel, line: src.sf.getLineAndCharacterOfPosition(pos).line + 1, message }
}

function violationAtOffset(src: ScannableSource, offset: number, message: string, raw = false): Violation {
  return { file: src.rel, line: lineAt(raw ? src.raw : src.code, offset), message }
}

function expectClean(violations: readonly Violation[], label: string): void {
  const sorted = [...violations].sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.message.localeCompare(b.message),
  )
  expect(
    sorted.map((item) => `${item.file}:${item.line} — ${item.message}`),
    `${label}: ${violations.length} violation(s)`,
  ).toEqual([])
}

function allMatches(text: string, pattern: RegExp): RegExpExecArray[] {
  const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
  const out: RegExpExecArray[] = []
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    out.push(match)
    if (match[0].length === 0) regex.lastIndex += 1
  }
  return out
}

interface PatternRule {
  readonly pattern: RegExp
  readonly message: (match: RegExpExecArray) => string
}

function scanPatterns(sources: readonly ScannableSource[], rules: readonly PatternRule[], raw = false): Violation[] {
  const out: Violation[] = []
  for (const src of sources) {
    const text = raw ? src.raw : src.code
    for (const rule of rules) {
      for (const match of allMatches(text, rule.pattern)) {
        out.push(violationAtOffset(src, match.index, rule.message(match), raw))
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// TypeScript AST helpers (handles JSX, property literals and dynamic values)
// ---------------------------------------------------------------------------

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}

type JsxNode = ts.JsxElement | ts.JsxSelfClosingElement

function allJsxElements(root: ts.Node): JsxNode[] {
  const out: JsxNode[] = []
  walk(root, (node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) out.push(node)
  })
  return out
}

function jsxOpening(node: JsxNode): ts.JsxOpeningElement | ts.JsxSelfClosingElement {
  return ts.isJsxElement(node) ? node.openingElement : node
}

function jsxTagName(node: JsxNode): string {
  return jsxOpening(node).tagName.getText()
}

function jsxAttributes(node: JsxNode): readonly ts.JsxAttributeLike[] {
  return jsxOpening(node).attributes.properties
}

function jsxAttr(node: JsxNode, name: string): ts.JsxAttribute | undefined {
  for (const prop of jsxAttributes(node)) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name) && prop.name.text === name) return prop
  }
  return undefined
}

function hasJsxAttr(node: JsxNode, name: string): boolean {
  return jsxAttr(node, name) !== undefined
}

function jsxAttrName(prop: ts.JsxAttribute): string {
  return ts.isIdentifier(prop.name) ? prop.name.text : prop.name.getText()
}

type LiteralValue =
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'string'; readonly value: string }
  | { readonly kind: 'other' }

function literalOf(node: ts.Expression | undefined): LiteralValue {
  if (node === undefined) return { kind: 'other' }
  if (ts.isNumericLiteral(node)) return { kind: 'number', value: Number(node.text) }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return { kind: 'string', value: node.text }
  }
  if (ts.isJsxExpression(node)) return literalOf(node.expression)
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return literalOf(node.expression)
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return { kind: 'number', value: -Number(node.operand.text) }
  }
  return { kind: 'other' }
}

function attributeString(attr: ts.JsxAttribute | undefined): string | undefined {
  if (attr === undefined) return undefined
  const literal = literalOf(attr.initializer)
  return literal.kind === 'string' ? literal.value : undefined
}

/**
 * Collect the literal leaves of a style expression. Conditional branches and
 * `??`/`||`/`&&` fallbacks are checked too, so `cond ? 650 : 400` or
 * `cond ? 11 : 13` cannot smuggle an off-scale value past the guard. Pure
 * token/member expressions (`TYPE.body.fontSize`, `run.fontSize`) yield no
 * literal leaves and are allowed.
 */
function literalValues(node: ts.Expression | undefined): LiteralValue[] {
  if (node === undefined) return []
  if (ts.isNumericLiteral(node)) return [{ kind: 'number', value: Number(node.text) }]
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return [{ kind: 'string', value: node.text }]
  }
  if (ts.isJsxExpression(node)) return literalValues(node.expression)
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return literalValues(node.expression)
  }
  if (ts.isConditionalExpression(node)) {
    return [...literalValues(node.whenTrue), ...literalValues(node.whenFalse)]
  }
  if (
    ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
      node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
      node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
  ) {
    return [...literalValues(node.left), ...literalValues(node.right)]
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return [{ kind: 'number', value: -Number(node.operand.text) }]
  }
  return []
}

function propertyNameText(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text
  return null
}

function findFunctionNode(root: ts.Node, name: string): ts.Node | undefined {
  let found: ts.Node | undefined
  walk(root, (node) => {
    if (found !== undefined) return
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) {
      found = node
      return
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer !== undefined
    ) {
      found = node
    }
  })
  return found
}

// ---------------------------------------------------------------------------
// Typography: token contract + source scan
// ---------------------------------------------------------------------------

const ALLOWED_SIZES = new Set<number>(TYPE_SIZES)
const ALLOWED_WEIGHTS = new Set<number>(TYPE_WEIGHTS)
const ALLOWED_LINE_HEIGHTS = new Set<number>([1, 1.15, 1.3, 1.4, 1.45, 1.5, 1.6])
const LEGACY_FONT_CONSTANT = /^(?:FONT|FONT_(?:META|TITLE|BODY|SIZE|SMALL|LABEL|NAME|CARD|SECTION|DISPLAY|KPI|UI))$/

/** Roles may use a band multiplier or an exact px line box (e.g. 13/21px). */
function isAllowedLineHeight(size: number, value: number | string): boolean {
  if (typeof value === 'number') return ALLOWED_LINE_HEIGHTS.has(value)
  const px = /^(\d+(?:\.\d+)?)px$/i.exec(value.trim())
  if (px === null) return false
  const ratio = Number(px[1]) / size
  return ratio >= 1 && ratio <= 1.7
}

function checkFontSizeLiteral(
  value: ts.Expression | undefined,
  src: ClientSource,
  node: ts.Node,
  out: Violation[],
  label = 'fontSize',
): void {
  for (const literal of literalValues(value)) {
    if (literal.kind === 'number') {
      if (!ALLOWED_SIZES.has(literal.value)) {
        out.push(
          violationAtNode(
            src,
            node,
            `${label} ${literal.value} is outside TYPE_SIZES {${TYPE_SIZES.join(', ')}}`,
          ),
        )
      }
      continue
    }
    if (literal.kind === 'string') {
      const raw = literal.value.trim()
      if (raw === '') continue
      if (/^(?:var|calc|clamp|min|max|env)\(/i.test(raw)) continue
      if (/^(?:inherit|initial|unset|revert)$/i.test(raw)) continue
      const match = /^(-?\d+(?:\.\d+)?)([a-z%]*)$/i.exec(raw)
      if (match === null) {
        out.push(
          violationAtNode(
            src,
            node,
            `${label} "${raw}" must be a TYPE_* value, var(), or a px literal in TYPE_SIZES`,
          ),
        )
        continue
      }
      const size = Number(match[1])
      const unit = (match[2] ?? '').toLowerCase()
      if (unit !== '' && unit !== 'px') {
        out.push(
          violationAtNode(
            src,
            node,
            `${label} "${raw}" uses a non-px unit; em/rem/% bypass the 12px floor`,
          ),
        )
        continue
      }
      if (!ALLOWED_SIZES.has(size)) {
        out.push(
          violationAtNode(
            src,
            node,
            `${label} "${raw}" is outside TYPE_SIZES {${TYPE_SIZES.join(', ')}}`,
          ),
        )
      }
    }
  }
}

function checkFontWeightLiteral(
  value: ts.Expression | undefined,
  src: ClientSource,
  node: ts.Node,
  out: Violation[],
  label = 'fontWeight',
): void {
  for (const literal of literalValues(value)) {
    if (literal.kind === 'number') {
      if (!ALLOWED_WEIGHTS.has(literal.value)) {
        out.push(
          violationAtNode(
            src,
            node,
            `${label} ${literal.value} is outside TYPE_WEIGHTS {${TYPE_WEIGHTS.join(', ')}}`,
          ),
        )
      }
      continue
    }
    if (literal.kind === 'string') {
      const raw = literal.value.trim()
      if (/^(?:inherit|initial|unset|revert)$/i.test(raw)) continue
      if (/^\d+$/.test(raw)) {
        if (!ALLOWED_WEIGHTS.has(Number(raw))) {
          out.push(
            violationAtNode(
              src,
              node,
              `${label} "${raw}" is outside TYPE_WEIGHTS {${TYPE_WEIGHTS.join(', ')}}`,
            ),
          )
        }
        continue
      }
      out.push(
        violationAtNode(
          src,
          node,
          `${label} "${raw}" is not one of TYPE_WEIGHTS {${TYPE_WEIGHTS.join(', ')}}`,
        ),
      )
    }
  }
}

function checkLetterSpacingLiteral(
  value: ts.Expression | undefined,
  src: ClientSource,
  node: ts.Node,
  out: Violation[],
  label = 'letterSpacing',
): void {
  const literals = literalValues(value)
  if (literals.length === 0) {
    out.push(
      violationAtNode(src, node, `${label} must be statically 0; dynamic tracking cannot be verified`),
    )
    return
  }
  for (const literal of literals) {
    if (literal.kind === 'number') {
      if (literal.value !== 0) {
        out.push(violationAtNode(src, node, `${label} ${literal.value} is non-zero; product text has zero tracking`))
      }
      continue
    }
    if (literal.kind === 'string') {
      const raw = literal.value.trim()
      if (/^(?:normal|inherit|initial|unset|revert)$/i.test(raw)) continue
      if (/^[+-]?(?:0+(?:\.0*)?|\.0+)(?:[a-z%]+)?$/i.test(raw)) continue
      out.push(violationAtNode(src, node, `${label} "${raw}" is non-zero; product text has zero tracking`))
    }
  }
}

interface TypographyViolations {
  readonly sizes: Violation[]
  readonly weights: Violation[]
  readonly spacing: Violation[]
}

function cssTypographyViolations(sources: readonly ClientSource[] = CLIENT_SOURCES): TypographyViolations {
  const out: TypographyViolations = { sizes: [], weights: [], spacing: [] }
  for (const src of sources) {
    for (const match of allMatches(src.code, /(?<![\w-])font-size\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (value === '' || /\$\{|^(?:var|calc|clamp|min|max|env)\(/i.test(value)) continue
      if (/^(?:inherit|initial|unset|revert)$/i.test(value)) continue
      const parts = /^(-?\d+(?:\.\d+)?)([a-z%]*)$/i.exec(value)
      if (parts === null) {
        out.sizes.push(violationAtOffset(src, match.index, `CSS font-size "${value}" is not a token/var() value`))
        continue
      }
      const size = Number(parts[1])
      const unit = (parts[2] ?? '').toLowerCase()
      if (unit !== '' && unit !== 'px') {
        out.sizes.push(
          violationAtOffset(
            src,
            match.index,
            `CSS font-size "${value}" uses a non-px unit; em/rem/% bypass the 12px floor`,
          ),
        )
      } else if (!ALLOWED_SIZES.has(size)) {
        out.sizes.push(
          violationAtOffset(
            src,
            match.index,
            `CSS font-size "${value}" is outside TYPE_SIZES {${TYPE_SIZES.join(', ')}}`,
          ),
        )
      }
    }
    for (const match of allMatches(src.code, /(?<![\w-])font-weight\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (value === '' || /\$\{|^(?:var|calc|inherit|initial|unset|revert)$/i.test(value)) continue
      if (!/^\d+$/.test(value) || !ALLOWED_WEIGHTS.has(Number(value))) {
        out.weights.push(
          violationAtOffset(
            src,
            match.index,
            `CSS font-weight "${value}" is not one of TYPE_WEIGHTS {${TYPE_WEIGHTS.join(', ')}}`,
          ),
        )
      }
    }
    for (const match of allMatches(src.code, /(?<![\w-])letter-spacing\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (/^(?:normal|inherit|initial|unset|revert)$/i.test(value)) continue
      if (/^[+-]?(?:0+(?:\.0*)?|\.0+)(?:[a-z%]+)?$/i.test(value)) continue
      out.spacing.push(
        violationAtOffset(
          src,
          match.index,
          `CSS letter-spacing "${value}" is non-zero; product text has zero tracking`,
        ),
      )
    }
  }
  return out
}

function typographySourceViolations(sources: readonly ClientSource[] = CLIENT_SOURCES): TypographyViolations {
  const out: TypographyViolations = { sizes: [], weights: [], spacing: [] }
  for (const src of sources) {
    if (src.rel === TYPOGRAPHY_FILE) continue
    walk(src.sf, (node) => {
      if (ts.isPropertyAssignment(node)) {
        const name = propertyNameText(node.name)
        if (name === 'fontSize') checkFontSizeLiteral(node.initializer, src, node, out.sizes)
        else if (name === 'fontWeight') checkFontWeightLiteral(node.initializer, src, node, out.weights)
        else if (name === 'letterSpacing') checkLetterSpacingLiteral(node.initializer, src, node, out.spacing)
        return
      }
      if (ts.isPropertyDeclaration(node) && node.initializer !== undefined) {
        const name = propertyNameText(node.name)
        if (name === 'fontSize') checkFontSizeLiteral(node.initializer, src, node, out.sizes)
        else if (name === 'fontWeight') checkFontWeightLiteral(node.initializer, src, node, out.weights)
        else if (name === 'letterSpacing') checkLetterSpacingLiteral(node.initializer, src, node, out.spacing)
        return
      }
      if (ts.isJsxAttribute(node)) {
        const name = jsxAttrName(node)
        if (name === 'fontSize' || name === 'font-size') {
          checkFontSizeLiteral(node.initializer, src, node, out.sizes, `JSX ${name}`)
        } else if (name === 'fontWeight' || name === 'font-weight') {
          checkFontWeightLiteral(node.initializer, src, node, out.weights, `JSX ${name}`)
        } else if (name === 'letterSpacing' || name === 'letter-spacing') {
          checkLetterSpacingLiteral(node.initializer, src, node, out.spacing, `JSX ${name}`)
        }
        return
      }
      if (ts.isParameter(node) && ts.isIdentifier(node.name) && node.initializer !== undefined) {
        if (node.name.text === 'fontSize') {
          checkFontSizeLiteral(node.initializer, src, node, out.sizes, 'fontSize default')
        } else if (node.name.text === 'fontWeight') {
          checkFontWeightLiteral(node.initializer, src, node, out.weights, 'fontWeight default')
        } else if (node.name.text === 'letterSpacing') {
          checkLetterSpacingLiteral(node.initializer, src, node, out.spacing, 'letterSpacing default')
        }
        return
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer !== undefined) {
        const name = node.name.text
        if (name === 'fontSize') {
          checkFontSizeLiteral(node.initializer, src, node, out.sizes)
        } else if (name === 'fontWeight') {
          checkFontWeightLiteral(node.initializer, src, node, out.weights)
        } else if (name === 'letterSpacing') {
          checkLetterSpacingLiteral(node.initializer, src, node, out.spacing)
        } else if (LEGACY_FONT_CONSTANT.test(name)) {
          const looksNumeric = literalValues(node.initializer).some(
            (literal) =>
              literal.kind === 'number' ||
              (literal.kind === 'string' && /^-?\d+(?:\.\d+)?(?:[a-z%]+)?$/i.test(literal.value.trim())),
          )
          if (looksNumeric) checkFontSizeLiteral(node.initializer, src, node, out.sizes, `legacy constant ${name}`)
        }
      }
    })
  }
  const css = cssTypographyViolations(sources)
  out.sizes.push(...css.sizes)
  out.weights.push(...css.weights)
  out.spacing.push(...css.spacing)
  return out
}

// ---------------------------------------------------------------------------
// Visual budget scans
// ---------------------------------------------------------------------------

const MOTION_RULES: readonly PatternRule[] = [
  {
    pattern: /@(?:-webkit-)?keyframes\b/gi,
    message: (match) => `CSS ${match[0]} is forbidden; v0.10 has no keyframes`,
  },
  {
    pattern: /(?<![A-Za-z0-9_-])(?:-webkit-)?animation(?:-[a-z-]+)?\s*:/gi,
    message: (match) =>
      `motion declaration "${match[0].trim()}" is forbidden; running is a static green dot (only hover/fold transitions are allowed)`,
  },
]

const GRADIENT_RULES: readonly PatternRule[] = [
  {
    pattern: /(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/gi,
    message: (match) => `gradient function ${match[0].trim()} is forbidden (0 gradients in v0.10)`,
  },
  {
    pattern: /<(?:linear|radial|conic)Gradient\b/gi,
    message: (match) => `SVG gradient element <${match[0].slice(1)}> is forbidden`,
  },
  {
    pattern: /url\(\s*['"]?#[^)]*\)/gi,
    message: (match) => `SVG paint reference ${match[0]} is forbidden; no gradient/filter defs in v0.10`,
  },
]

const REMOVED_IDENTIFIER_RULES: readonly PatternRule[] = [
  {
    pattern: /\bHERO(?:_[A-Z0-9_]+)?\b/g,
    message: () => 'retired v0.9 HERO export/identifier must not remain',
  },
  {
    pattern: /\bLANE_COLORS?\b/g,
    message: () => 'retired v0.9 LANE_COLORS export/identifier must not remain',
  },
  {
    pattern: /\blaneColor\w*/g,
    message: () => 'retired v0.9 laneColor helper/identifier must not remain',
  },
  {
    pattern: /\bGLOW_SHADOW\b/g,
    message: () => 'retired v0.9 GLOW_SHADOW export/identifier must not remain',
  },
  {
    pattern: /\bCARD_SHADOW\b/g,
    message: () => 'retired v0.9 CARD_SHADOW export/identifier must not remain',
  },
]

const OLD_EYEBROW_RULES: readonly PatternRule[] = [
  {
    pattern: /SWARM FORMATION/g,
    message: (match) => `retired English eyebrow "${match[0]}" must not remain`,
  },
  {
    pattern: /SWARM\s*[·•]\s*v0\.\d+/g,
    message: (match) => `retired English eyebrow/version "${match[0]}" must not remain`,
  },
  {
    pattern: /SESSION COST/g,
    message: (match) => `retired English eyebrow "${match[0]}" must not remain`,
  },
  {
    pattern: /DELIVERY RECEIPT/g,
    message: (match) => `retired English eyebrow "${match[0]}" must not remain`,
  },
  {
    pattern: /\bLEAD\b/g,
    message: (match) => `retired English eyebrow "${match[0]}" must not remain`,
  },
]

/** v0.9 Aurora/teal/violet palette — must be gone from src/client (comments included). */
const OLD_PALETTE_HEX = [
  '#7c3aed', '#0d9488', '#22d3ee', '#818cf8', '#c084fc',
  '#60a5fa', '#7e22ce', '#4338ca', '#34d399', '#1d4ed8', '#0e6f85', '#6366f1',
  '#a78bfa', '#0891b2', '#94a3b8', '#e0f2fe', '#64748b', '#cbd5e1',
  '#061024', '#141c33', '#141c44', '#070b1a', '#0b1230', '#0c1431',
  '#a8b8dc', '#a9b5cc', '#7d8cab', '#5c6882', '#45526b', '#c9d6f2',
  '#f7f8fd', '#eef1f9', '#eef1f8', '#f8fafc', '#fbbf24', '#f87171',
  '#1f2328', '#656d76', '#57606a', '#1a7f37', '#f6f8fa',
] as const

const TOKEN_FILES = new Set<string>([
  'src/client/tokens.ts',
  'src/client/formation/theme.tsx',
  'src/client/typography.ts',
])

function oldPaletteViolations(): Violation[] {
  const out: Violation[] = []
  for (const src of CLIENT_SOURCES) {
    for (const hex of OLD_PALETTE_HEX) {
      for (const match of allMatches(src.raw, new RegExp(hex.replace('#', '\\#'), 'gi'))) {
        out.push(
          violationAtOffset(
            src,
            match.index,
            `retired v0.9 palette colour ${hex} must not remain in src/client (comments included)`,
            true,
          ),
        )
      }
      const r = Number.parseInt(hex.slice(1, 3), 16)
      const g = Number.parseInt(hex.slice(3, 5), 16)
      const b = Number.parseInt(hex.slice(5, 7), 16)
      const rgb = new RegExp(`rgba?\\(\\s*${r}\\s*,\\s*${g}\\s*,\\s*${b}(?![0-9])`, 'gi')
      for (const match of allMatches(src.raw, rgb)) {
        out.push(
          violationAtOffset(
            src,
            match.index,
            `retired v0.9 palette colour ${hex} in rgb() form must not remain in src/client`,
            true,
          ),
        )
      }
    }
  }
  return out
}

function legacyColourWordViolations(): Violation[] {
  return scanPatterns(CLIENT_SOURCES, [
    {
      pattern: /[A-Za-z0-9_]*(?:teal|violet|purple|indigo|cyan)[A-Za-z0-9_]*/gi,
      message: (match) => `retired teal/violet palette identifier "${match[0]}" must not remain`,
    },
  ])
}

function componentColourLiteralViolations(): Violation[] {
  const out: Violation[] = []
  for (const src of CLIENT_SOURCES) {
    if (TOKEN_FILES.has(src.rel)) continue
    const rules: PatternRule[] = [
      {
        pattern: /#[0-9a-fA-F]{3,8}\b/g,
        message: (match) => `raw hex colour literal "${match[0]}" in a component; use SW.* / COLORS.*`,
      },
      {
        pattern: /\brgba?\(\s*\d+\s*,/gi,
        message: (match) => `raw rgb/rgba colour literal "${match[0]}" in a component; use SW.* / COLORS.*`,
      },
      {
        pattern: /\bhsla?\(\s*\d+/gi,
        message: (match) => `raw hsl/hsla colour literal "${match[0]}" in a component; use SW.* / COLORS.*`,
      },
    ]
    out.push(...scanPatterns([src], rules))
  }
  return out
}

/** Only SHADOW_FLOAT (or its --sw-shadow-float var) may be used, at most once. */
function stripShadowWrappers(value: string): string {
  let v = value.trim()
  if (v.startsWith('{') && v.endsWith('}')) v = v.slice(1, -1).trim()
  return v.replace(/^['"`]|['"`]$/g, '').trim()
}

function isAllowedShadowValue(value: string): boolean {
  const v = stripShadowWrappers(value)
  if (v === 'none' || v === '0' || v === '0px') return true
  if (v === 'SHADOW_FLOAT' || v === 'FLOAT_SHADOW_VALUE') return true
  if (/^var\(\s*--sw-shadow-float\b/.test(v)) return true
  return false
}

function isNoneShadow(value: string): boolean {
  return /^(?:none|0|0px)$/i.test(stripShadowWrappers(value))
}

function shadowViolations(): Violation[] {
  const out: Violation[] = []
  const used: { src: ClientSource; line: number; value: string }[] = []
  for (const src of CLIENT_SOURCES) {
    walk(src.sf, (node) => {
      if (ts.isPropertyAssignment(node)) {
        const name = propertyNameText(node.name)
        if (name === 'boxShadow') {
          const value = node.initializer.getText(src.sf)
          if (!isAllowedShadowValue(value)) {
            out.push(
              violationAtNode(
                src,
                node,
                `boxShadow ${value.trim()} is not the single SHADOW_FLOAT token; glows/multi-layer/raw shadows are forbidden`,
              ),
            )
          } else if (!isNoneShadow(value)) {
            used.push({
              src,
              line: src.sf.getLineAndCharacterOfPosition(node.getStart(src.sf)).line + 1,
              value: value.trim(),
            })
          }
        } else if (name === 'textShadow') {
          const value = node.initializer.getText(src.sf)
          if (!isNoneShadow(value)) {
            out.push(violationAtNode(src, node, `textShadow ${value.trim()} is forbidden (no glow/text shadow in v0.10)`))
          }
        }
      } else if (ts.isJsxAttribute(node)) {
        const name = jsxAttrName(node)
        const value = node.initializer?.getText(src.sf) ?? ''
        if (name === 'boxShadow') {
          if (!isAllowedShadowValue(value)) {
            out.push(
              violationAtNode(
                src,
                node,
                `boxShadow ${value.trim()} is not the single SHADOW_FLOAT token; glows/multi-layer/raw shadows are forbidden`,
              ),
            )
          } else if (!isNoneShadow(value)) {
            used.push({
              src,
              line: src.sf.getLineAndCharacterOfPosition(node.getStart(src.sf)).line + 1,
              value: value.trim(),
            })
          }
        } else if (name === 'textShadow') {
          if (!isNoneShadow(value)) {
            out.push(violationAtNode(src, node, `textShadow ${value.trim()} is forbidden (no glow/text shadow in v0.10)`))
          }
        }
      }
    })
    for (const match of allMatches(src.code, /(?<![\w-])box-shadow\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (!isAllowedShadowValue(value)) {
        out.push(
          violationAtOffset(
            src,
            match.index,
            `CSS box-shadow "${value}" is not the single --sw-shadow-float token; glows/multi-layer/raw shadows are forbidden`,
          ),
        )
      } else if (!isNoneShadow(value)) {
        used.push({ src, line: lineAt(src.code, match.index), value })
      }
    }
    for (const match of allMatches(src.code, /(?<![\w-])text-shadow\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (!isNoneShadow(value)) {
        out.push(violationAtOffset(src, match.index, `CSS text-shadow "${value}" is forbidden (no glow in v0.10)`))
      }
    }
    for (const match of allMatches(src.code, /drop-shadow\s*\(/gi)) {
      out.push(violationAtOffset(src, match.index, 'drop-shadow filter is forbidden (no glow in v0.10)'))
    }
  }
  for (const extra of used.slice(1)) {
    out.push({
      file: extra.src.rel,
      line: extra.line,
      message: `extra SHADOW_FLOAT usage (${extra.value}); at most one boxShadow is allowed in v0.10`,
    })
  }
  return out
}

function hasPillRadius(value: string): boolean {
  for (const match of value.matchAll(/(\d+(?:\.\d+)?)(?:px|%)?/g)) {
    if (Number(match[1]) >= 100) return true
  }
  return false
}

function radiusViolations(): Violation[] {
  const out: Violation[] = []
  const checkExpression = (expr: ts.Expression, src: ClientSource, node: ts.Node): void => {
    const literal = literalOf(expr)
    const radius =
      literal.kind === 'number'
        ? literal.value
        : literal.kind === 'string'
          ? Number.parseFloat(literal.value)
          : Number.NaN
    if (Number.isFinite(radius) && radius >= 100) {
      out.push(
        violationAtNode(
          src,
          node,
          `borderRadius ${radius} is a pill radius; dots use 50% and tags use RADIUS.tag`,
        ),
      )
    }
  }
  for (const src of CLIENT_SOURCES) {
    walk(src.sf, (node) => {
      if (ts.isPropertyAssignment(node) && propertyNameText(node.name) === 'borderRadius') {
        checkExpression(node.initializer, src, node)
      } else if (ts.isPropertyDeclaration(node) && node.initializer !== undefined && propertyNameText(node.name) === 'borderRadius') {
        checkExpression(node.initializer, src, node)
      } else if (ts.isJsxAttribute(node) && jsxAttrName(node) === 'borderRadius' && node.initializer !== undefined) {
        checkExpression(node.initializer, src, node)
      }
    })
    for (const match of allMatches(src.code, /(?<![\w-])border-radius\s*:\s*([^;}"'`\n]+)/gi)) {
      const value = (match[1] ?? '').trim()
      if (hasPillRadius(value)) {
        out.push(
          violationAtOffset(
            src,
            match.index,
            `CSS border-radius "${value}" is a pill radius; dots use 50% and tags use RADIUS.tag`,
          ),
        )
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Accessibility / semantics scans
// ---------------------------------------------------------------------------

const INTERACTIVE_TAGS = new Set(['button', 'summary', 'details', 'a', 'input', 'select', 'textarea'])
const INTERACTIVE_ARIA_ROLES = new Set([
  'button', 'link', 'checkbox', 'switch', 'tab', 'menuitem', 'option', 'radio',
])
const FORBIDDEN_IN_ROLE_IMG_ATTRS = new Set([
  'onClick', 'onKeyDown', 'onKeyUp', 'onPointerDown', 'onMouseDown',
  'data-sw-fold', 'data-fold-button', 'data-graph-fold',
  'data-token-legend', 'data-token-member', 'data-token-members',
])

function jsxSubtree(root: JsxNode): JsxNode[] {
  return allJsxElements(root)
}

function roleImgSubtreeViolations(src: ClientSource, root: JsxNode): Violation[] {
  const out: Violation[] = []
  for (const el of jsxSubtree(root)) {
    const tag = jsxTagName(el).toLowerCase()
    if (INTERACTIVE_TAGS.has(tag)) {
      out.push(
        violationAtNode(
          src,
          el,
          `<${tag}> is interactive and must not be inside role="img" (fold controls/controls stay outside)`,
        ),
      )
    }
    for (const prop of jsxAttributes(el)) {
      if (!ts.isJsxAttribute(prop)) continue
      const name = jsxAttrName(prop)
      if (FORBIDDEN_IN_ROLE_IMG_ATTRS.has(name)) {
        out.push(
          violationAtNode(
            src,
            prop,
            `attribute ${name} inside role="img" (interactive/fold/legend content must stay outside)`,
          ),
        )
      } else if (name === 'role') {
        const value = attributeString(prop)
        if (value !== undefined && value !== 'img' && INTERACTIVE_ARIA_ROLES.has(value)) {
          out.push(violationAtNode(src, prop, `interactive role="${value}" inside role="img"`))
        }
      }
    }
  }
  return out
}

function roleImgElementsIn(root: ts.Node): JsxNode[] {
  return allJsxElements(root).filter((el) => attributeString(jsxAttr(el, 'role')) === 'img')
}

function roleImgViolations(): Violation[] {
  const out: Violation[] = []
  for (const src of CLIENT_SOURCES) {
    for (const el of roleImgElementsIn(src.sf)) {
      out.push(...roleImgSubtreeViolations(src, el))
    }
  }
  return out
}

const TOKEN_LEGEND_ATTR = /^data-token-.*(?:legend|members?)/i

function tokenShareBarLegendViolations(): Violation[] {
  const src = source('src/client/FormationGraph.tsx')
  const fn = findFunctionNode(src.sf, 'TokenShareBar')
  expect(fn, 'TokenShareBar implementation in FormationGraph.tsx').toBeDefined()
  if (fn === undefined) return []
  const roleImgs = roleImgElementsIn(fn)
  expect(roleImgs.length, 'TokenShareBar must expose a role="img" visual').toBeGreaterThan(0)
  const inside = new Set<ts.Node>()
  for (const el of roleImgs) for (const child of jsxSubtree(el)) inside.add(child)

  const out: Violation[] = []
  let outsideLegendCount = 0
  for (const el of allJsxElements(fn)) {
    if (inside.has(el)) continue
    const tag = jsxTagName(el).toLowerCase()
    const aria = attributeString(jsxAttr(el, 'aria-label')) ?? ''
    const hasLegendAttr = jsxAttributes(el).some(
      (prop) => ts.isJsxAttribute(prop) && TOKEN_LEGEND_ATTR.test(jsxAttrName(prop)),
    )
    const isLegendList = (tag === 'ul' || tag === 'ol') && /成员.*(?:图例|列表)|(?:图例|列表).*成员/.test(aria)
    if (hasLegendAttr || /成员图例|Token 构成成员/.test(aria) || isLegendList) outsideLegendCount += 1
  }
  if (outsideLegendCount === 0) {
    out.push({
      file: src.rel,
      line: 1,
      message:
        'TokenShareBar: member legend must live outside role="img" (expected data-token-legend / data-token-member or an aria-labelled member list)',
    })
  }
  for (const el of allJsxElements(fn)) {
    if (!inside.has(el)) continue
    for (const prop of jsxAttributes(el)) {
      if (!ts.isJsxAttribute(prop)) continue
      const name = jsxAttrName(prop)
      if (TOKEN_LEGEND_ATTR.test(name) || /成员图例/.test(attributeString(prop) ?? '')) {
        out.push(
          violationAtNode(
            src,
            prop,
            `TokenShareBar member legend (${name}) is inside role="img"; move it outside so it is read`,
          ),
        )
      }
    }
  }
  return out
}

function foldControlViolations(): Violation[] {
  const src = source('src/client/FormationGraph.tsx')
  const roleImgs = roleImgElementsIn(src.sf)
  const inside = new Set<ts.Node>()
  for (const el of roleImgs) for (const child of jsxSubtree(el)) inside.add(child)
  const controls = allJsxElements(src.sf).filter((el) => {
    const tag = jsxTagName(el).toLowerCase()
    return tag === 'button' || hasJsxAttr(el, 'data-sw-fold') || hasJsxAttr(el, 'data-fold-button')
  })
  const out: Violation[] = []
  if (controls.length === 0) {
    out.push({
      file: src.rel,
      line: 1,
      message: 'FormationGraph must keep its fold controls (button / data-sw-fold / data-fold-button)',
    })
  }
  for (const el of controls) {
    if (inside.has(el)) {
      out.push(
        violationAtNode(
          src,
          el,
          'fold control is inside role="img"; fold buttons must remain outside the image role',
        ),
      )
    }
  }
  return out
}

function panelRootLangViolations(): Violation[] {
  const src = source('src/client/FormationPanel.tsx')
  const candidates = allJsxElements(src.sf).filter(
    (el) =>
      hasJsxAttr(el, 'data-swarm-v09-root') ||
      hasJsxAttr(el, 'data-swarm-v10-root') ||
      hasJsxAttr(el, 'data-variant'),
  )
  if (candidates.length === 0) {
    return [
      {
        file: src.rel,
        line: 1,
        message: 'FormationPanel root wrapper (data-variant / data-swarm-*-root) not found',
      },
    ]
  }
  if (candidates.some((el) => attributeString(jsxAttr(el, 'lang')) === 'zh-CN')) return []
  return candidates.map((el) =>
    violationAtNode(src, el, 'FormationPanel root wrapper must declare lang="zh-CN"'),
  )
}

function receiptGreenViolations(): Violation[] {
  const out: Violation[] = []
  for (const src of CLIENT_SOURCES) {
    if (!/(?:^|\/)(?:ReceiptCard|receiptModel)\.tsx?$/.test(src.rel)) continue
    for (const match of allMatches(
      src.code,
      /\b(?:SW|COLORS)\.(?:text)?green\w*\b|--sw-green(?:-ink|-soft)?\b/gi,
    )) {
      out.push(
        violationAtOffset(
          src,
          match.index,
          `green token "${match[0]}" is not allowed on the receipt surface (covered=ink, partial=amber, uncovered=red)`,
        ),
      )
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Minimal render fixture (root lang + Chinese eyebrow at runtime)
// ---------------------------------------------------------------------------

const directions = loadDirections()
const modes = loadModes()
const buildDirection = directions.find((direction) => direction.id === 'build')
const standardMode = modes.find((mode) => mode.id === 'swarm')
if (buildDirection === undefined || standardMode === undefined) {
  throw new Error('v10-design guard: directions.json/modes.json missing build/swarm')
}

const minimalSnapshot: FormationSnapshot = {
  swarm: true,
  preset: 'swarm',
  mode: standardMode,
  direction: buildDirection,
  updatedAt: '2026-12-29T08:00:00.000Z',
  source: 'user',
  directions: directions.map((direction) => ({ id: direction.id, name: direction.name, short: direction.short })),
  availableModes: modes.map((mode) => mode.id),
  subagentCount: null,
}

function ok(value: FormationSnapshot): Promise<FormationOutcome> {
  return Promise.resolve({ ok: true, snapshot: value })
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('v0.10 typography contract (shared tokens)', () => {
  it('defines exactly six sizes, three weights and a 12px floor', () => {
    expect([...TYPE_SIZES].sort((a, b) => a - b)).toEqual([12, 13, 14, 16, 20, 28])
    expect([...TYPE_WEIGHTS].sort((a, b) => a - b)).toEqual([400, 500, 600])
    expect(MIN_FONT_SIZE).toBe(12)
    expect(MONO).toBe(FONT_MONO)
  })

  it('maps every TYPE role to a whitelisted size, weight and line-height band', () => {
    const sizes = new Set<number>(TYPE_SIZES)
    const weights = new Set<number>(TYPE_WEIGHTS)
    const roles = Object.entries(TYPE)
    expect(roles.length, 'TYPE roles').toBeGreaterThan(0)
    for (const [role, style] of roles) {
      expect(sizes.has(style.fontSize), `${role}.fontSize=${style.fontSize}`).toBe(true)
      expect(weights.has(style.fontWeight), `${role}.fontWeight=${style.fontWeight}`).toBe(true)
      expect(
        isAllowedLineHeight(style.fontSize, style.lineHeight),
        `${role}.lineHeight=${String(style.lineHeight)}`,
      ).toBe(true)
      expect(style.fontSize, `${role}.fontSize below MIN_FONT_SIZE`).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
    }
  })

  it('keeps FONT_MONO on the host code stack with CJK fallbacks and no bare monospace tail', () => {
    expect(FONT_MONO).toContain('--ds-font-family-code')
    expect(FONT_MONO).toMatch(/PingFang SC|Microsoft YaHei|Hiragino/i)
    expect(FONT_MONO).not.toMatch(/(?:^|,)\s*['"]?monospace['"]?\s*\)*\s*$/i)
    expect(MONO_STYLE.fontFamily).toBe(FONT_MONO)
    expect(MONO_STYLE.fontVariantNumeric).toBe('tabular-nums')
  })
})

describe('v0.10 typography guards (source scan)', () => {
  it('uses no font-size literal outside TYPE_SIZES', () => {
    expectClean(typographySourceViolations().sizes, 'font sizes')
  })

  it('uses no font-weight literal outside TYPE_WEIGHTS', () => {
    expectClean(typographySourceViolations().weights, 'font weights')
  })

  it('uses no non-zero letterSpacing', () => {
    expectClean(typographySourceViolations().spacing, 'letter spacing')
  })

  it('keeps the monospace stack in the shared typography/tokens layer only', () => {
    const out: Violation[] = []
    const shared = new Set(['src/client/typography.ts', 'src/client/tokens.ts'])
    for (const src of CLIENT_SOURCES) {
      if (shared.has(src.rel)) continue
      for (const match of allMatches(src.code, /ui-monospace|\bmonospace\b|SFMono-Regular|SF Mono|Menlo|Consolas/g)) {
        out.push(
          violationAtOffset(
            src,
            match.index,
            `local monospace stack "${match[0]}" outside typography/tokens; import MONO/FONT_MONO instead`,
          ),
        )
      }
    }
    expectClean(out, 'local monospace stacks')
  })
})

describe('v0.10 visual budget (source scan)', () => {
  it('has no keyframes or animation declarations', () => {
    expectClean(scanPatterns(CLIENT_SOURCES, MOTION_RULES), 'motion')
  })

  it('has no gradients, SVG gradient elements or url(#...) paint references', () => {
    expectClean(scanPatterns(CLIENT_SOURCES, GRADIENT_RULES), 'gradients')
  })

  it('retires HERO, LANE_COLORS, laneColor, GLOW_SHADOW and CARD_SHADOW', () => {
    expectClean(scanPatterns(CLIENT_SOURCES, REMOVED_IDENTIFIER_RULES), 'retired visual identifiers')
  })

  it('has no pill (999px) border radii', () => {
    expectClean(radiusViolations(), 'pill radii')
  })

  it('allows at most one SHADOW_FLOAT box shadow and no glow/text shadows', () => {
    expectClean(shadowViolations(), 'shadows')
  })

  it('removes all v0.9 English eyebrows and visual version labels', () => {
    expectClean(scanPatterns(CLIENT_SOURCES, OLD_EYEBROW_RULES), 'old English eyebrows')
  })

  it('keeps the Chinese eyebrow in HeroBand and FormationPanel', () => {
    const phrase = '蜂群编队 / 编队与执行'
    const missing: string[] = []
    for (const rel of ['src/client/formation/HeroBand.tsx', 'src/client/FormationPanel.tsx']) {
      if (!source(rel).raw.includes(phrase)) missing.push(`${rel}: missing "${phrase}"`)
    }
    expect(missing).toEqual([])
  })
})

describe('v0.10 colour semantics and theme tokens', () => {
  it('removes the v0.9 teal/violet palette and old hex colours from src/client', () => {
    expectClean(oldPaletteViolations(), 'old palette hex/rgb')
    expectClean(legacyColourWordViolations(), 'teal/violet identifiers')
  })

  it('uses semantic colour tokens in components instead of raw hex/rgb literals', () => {
    expectClean(componentColourLiteralViolations(), 'raw component colours')
  })

  it('keeps the QP radius/shadow/motion tokens and retires the old theme exports', () => {
    const exported = theme as unknown as Record<string, unknown>
    for (const name of ['HERO', 'LANE_COLORS', 'laneColor', 'GLOW_SHADOW', 'CARD_SHADOW']) {
      expect(Object.keys(exported), `theme export ${name}`).not.toContain(name)
    }
    expect(Object.keys(theme.SW).filter((key) => /violet|teal/i.test(key))).toEqual([])
    expect(Object.keys(COLORS).filter((key) => /violet|teal/i.test(key))).toEqual([])
    expect(theme.RADIUS).toEqual({ tag: 5, card: 8, sheet: 12, float: 14 })
    expect(theme.SHADOW_FLOAT).toContain('--sw-shadow-float')
    expect(theme.SWARM_STYLE_CSS).toContain('--sw-shadow-float:')
    expect(theme.SWARM_STYLE_CSS).toContain('prefers-reduced-motion')
    expect(theme.SWARM_STYLE_CSS).not.toMatch(/@(?:-webkit-)?keyframes/i)
    expect(theme.SWARM_STYLE_CSS).not.toMatch(/(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/i)
    expect(theme.SWARM_STYLE_CSS).not.toMatch(/(?<![A-Za-z0-9_-])(?:-webkit-)?animation(?:-[a-z-]+)?\s*:/i)
  })

  it('uses green only for running: the receipt surface has no green tokens', () => {
    expectClean(receiptGreenViolations(), 'green on receipt')
  })
})

describe('v0.10 accessibility and semantics', () => {
  it('keeps the TokenShareBar member legend outside role="img"', () => {
    expectClean(tokenShareBarLegendViolations(), 'TokenShareBar legend')
  })

  it('keeps fold controls and all interactive elements outside role="img"', () => {
    expectClean(roleImgViolations(), 'interactive content in role="img"')
    expectClean(foldControlViolations(), 'fold controls')
  })

  it('declares lang="zh-CN" on the FormationPanel root wrapper', () => {
    expectClean(panelRootLangViolations(), 'panel root lang')
  })

  it('renders the panel with lang="zh-CN" and the Chinese eyebrow', async () => {
    const { container } = render(
      <FormationPanel
        sessionId="v10-design-guard"
        formation={async () => ok(minimalSnapshot)}
        variant="sidebar"
      />,
    )
    await screen.findByText('蜂群编队 / 编队与执行')
    const root = container.firstElementChild
    expect(root, 'panel root element').not.toBeNull()
    expect(root?.getAttribute('lang')).toBe('zh-CN')
  })
})

describe('v0.10 guard self-check (scanner sanity)', () => {
  it('strips comments without hiding UI literals, and still catches conditional off-scale styles', () => {
    const sample = [
      '// SWARM FORMATION in a comment',
      "const label = 'SWARM FORMATION'",
      '/* linear-gradient(90deg, red, blue) */',
      'const style = {',
      '  fontSize: cond ? 11 : 13,',
      '  fontWeight: cond ? 650 : 600,',
      "  letterSpacing: '.08em',",
      '}',
      'const ok = { fontSize: TYPE.body.fontSize, fontWeight: TYPE.body.fontWeight, letterSpacing: 0 }',
    ].join('\n')
    const code = stripComments(sample)
    expect(code).not.toContain('SWARM FORMATION in a comment')
    expect(code).toContain("'SWARM FORMATION'")
    expect(code).not.toContain('linear-gradient(')
    expect(code.split('\n')).toHaveLength(sample.split('\n').length)

    const eyebrowHits = scanPatterns([{ rel: 'synthetic.tsx', raw: sample, code }], OLD_EYEBROW_RULES)
    expect(eyebrowHits.map((hit) => `${hit.file}:${hit.line}`)).toEqual(['synthetic.tsx:2'])

    const typography = typographySourceViolations([syntheticSource('synthetic.tsx', sample)])
    expect(typography.sizes.map((hit) => hit.line), 'off-scale fontSize in a conditional branch').toEqual([5])
    expect(typography.weights.map((hit) => hit.line), 'off-scale fontWeight in a conditional branch').toEqual([6])
    expect(typography.spacing.map((hit) => hit.line), 'non-zero letterSpacing literal').toEqual([7])
  })

  it('accepts only the SHADOW_FLOAT token and rejects glow shadows and pill radii', () => {
    expect(isAllowedShadowValue('SHADOW_FLOAT')).toBe(true)
    expect(isAllowedShadowValue('{SHADOW_FLOAT}')).toBe(true)
    expect(isAllowedShadowValue('var(--sw-shadow-float)')).toBe(true)
    expect(isAllowedShadowValue("'0 0 10px rgba(34,211,238,.8)'")).toBe(false)
    expect(isAllowedShadowValue('SHADOW_FLOAT, 0 0 10px red')).toBe(false)
    expect(hasPillRadius('999px')).toBe(true)
    expect(hasPillRadius('50%')).toBe(false)
  })
})
