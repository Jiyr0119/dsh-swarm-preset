#!/usr/bin/env node
// Regenerate the swarm preset pack from the standard preset of the installed DSH.
//
// The standard capability list stays owned by DSH; this package only owns the
// personas, preset metadata/order, and the standard-preset choice for spawned
// children. One mode is one Agent preset; modes.json is the source of truth.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const scriptPath = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(scriptPath), '..');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const explicitStandard = option('--standard') ?? process.env.DSH_STANDARD_PRESET;

const needsElectron = Boolean(
  !process.versions.electron
  && (explicitStandard?.includes('.asar') || (!explicitStandard && (process.env.DSH_INSTALL_DIR ?? '').includes('.asar'))),
);
if (needsElectron && process.env.DSH_NODE_EXECUTABLE) {
  const result = spawnSync(process.env.DSH_NODE_EXECUTABLE, [scriptPath, ...args], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'inherit',
  });
  process.exit(result.status ?? 1);
}

function readSource() {
  if (explicitStandard) {
    const resolved = path.resolve(explicitStandard);
    return { path: resolved, content: readFileSync(resolved, 'utf8') };
  }
  const candidates = [];
  if (process.env.DSH_INSTALL_DIR) {
    candidates.push(path.resolve(process.env.DSH_INSTALL_DIR, '..', 'dsh-web-app', 'presets', 'standard.patch.yml'));
  }
  if (process.env.HOME) {
    candidates.push(
      path.resolve(process.env.HOME, '.dsh/profiles/desktop/node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml'),
    );
  }
  for (const candidate of candidates) {
    try {
      return { path: candidate, content: readFileSync(candidate, 'utf8') };
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error('找不到标准预设。请传入 --standard <path>，或设置 DSH_STANDARD_PRESET / DSH_INSTALL_DIR。');
}

function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0) {
    throw new Error(`标准预设中找不到 ${label}；请检查新版标准预设并更新同步脚本。`);
  }
  if (source.indexOf(search, first + search.length) >= 0) {
    throw new Error(`标准预设中出现多个 ${label}；无法安全替换。`);
  }
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

function replaceRegexOnce(source, pattern, replacement, label) {
  const matches = [...source.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))];
  if (matches.length !== 1) {
    throw new Error(`标准预设中 ${label} 出现 ${matches.length} 次；无法安全替换。`);
  }
  return source.replace(pattern, replacement);
}

let source;
let modes;
let out;
try {
  source = readSource();
  const config = JSON.parse(readFileSync(path.join(root, 'modes.json'), 'utf8'));
  modes = [...config.modes].sort((a, b) => a.order - b.order);
  if (modes.length === 0) throw new Error('modes.json 中没有模式。');
  if (new Set(modes.map((mode) => mode.id)).size !== modes.length) throw new Error('modes.json 有重复的 id。');
  for (const mode of modes) {
    if (!/^[a-z0-9-]+$/.test(mode.id)) throw new Error(`模式 id 不合法：${mode.id}`);
    if (typeof mode.order !== 'number') throw new Error(`模式 ${mode.id} 的 order 不是数字。`);
  }

  const insertAt = source.content.indexOf('- insert:');
  if (insertAt < 0) throw new Error('标准预设中找不到 - insert:。');
  const itemStart = source.content.indexOf('    - id: preset-standard', insertAt);
  if (itemStart < 0) throw new Error('标准预设中找不到 preset-standard 行。');
  const standardItem = `${source.content.slice(itemStart).trimEnd()}\n`;
  const standardPersona = "              prefix: You are a coding agent powered by the {{model}} model.";

  const built = modes.map((mode) => {
    let item = standardItem;
    item = replaceOnce(item, '- id: preset-standard', `- id: preset-${mode.id}`, 'preset-standard row id');
    item = replaceRegexOnce(item, /^        id: standard$/m, `        id: ${mode.id}`, 'config id');
    item = replaceRegexOnce(item, /^        order: \d+$/m, `        order: ${mode.order}`, 'order');
    item = replaceOnce(
      item,
      `        id: ${mode.id}\n`,
      [
        `        id: ${mode.id}`,
        `        name: ${JSON.stringify(mode.name)}`,
        `        description: ${JSON.stringify(mode.description)}`,
        '',
      ].join('\n'),
      'mode metadata anchor',
    );

    const persona = readFileSync(path.join(root, mode.persona), 'utf8').replace(/\r\n/g, '\n').trimEnd();
    const indent = '              ';
    const personaLines = persona.split('\n').map((line) => (line.length > 0 ? `${indent}  ${line}` : ''));
    item = replaceOnce(item, standardPersona, `${indent}prefix: |\n${personaLines.join('\n')}`, 'standard persona prefix');

    const spawnRow = [
      '          - id: tool-subagent',
      "            name: '@deepseek-ai/dsh-tool-subagent'",
      '            config:',
      '              provider: spawn',
      '              toolName: subagent',
      '              modelSelection: true',
      '              modelDiscovery: true',
    ].join('\n');
    const spawnRowWithChildPreset = `${spawnRow}\n              agentPreset: standard`;
    return replaceOnce(item, spawnRow, spawnRowWithChildPreset, 'tool-subagent spawn row');
  });

  const header = [
    '# Generated by scripts/sync-standard.mjs; do not edit by hand.',
    '# Edit personas/*.md and modes.json, then rerun the sync script.',
    '# Standard capabilities come from @deepseek-ai/dsh-web-app/presets/standard.patch.yml',
    '# of the installed DSH; each mode only changes persona and preset metadata/order.',
    '# The trailing host row mounts the Swarm Formation runtime (direction journal, /swarm,',
    '# swarm_form and the sidebar/panel Remote) in the profile that installs this bundle.',
    '',
  ].join('\n');
  const hostRow = [
    '    - id: swarm-formation',
    "      name: '@jiyr0119/dsh-swarm-preset'",
    '',
  ].join('\n');
  out = `${header}- insert:\n${built.join('\n')}${hostRow}`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const target = path.join(root, 'cordis.patch.yml');
let current = '';
try {
  current = readFileSync(target, 'utf8');
} catch {
  // A missing output file is created by a normal (non-check) run.
}

if (checkOnly) {
  if (current === out) {
    console.log(`OK: cordis.patch.yml 与 ${source.path} 及 modes.json 生成的版本一致（${modes.length} 个模式）`);
    process.exit(0);
  }
  console.error(`DIFF: cordis.patch.yml 与 ${source.path} 生成的版本不一致；请运行同步脚本。`);
  const currentLines = current.split('\n');
  const generatedLines = out.split('\n');
  for (let index = 0; index < Math.max(currentLines.length, generatedLines.length); index += 1) {
    if (currentLines[index] !== generatedLines[index]) {
      console.error(`首个差异在第 ${index + 1} 行`);
      console.error(`- ${currentLines[index] ?? '<EOF>'}`);
      console.error(`+ ${generatedLines[index] ?? '<EOF>'}`);
      break;
    }
  }
  process.exit(1);
}

writeFileSync(target, out);
console.log(`已根据 ${source.path} 生成 ${target}（${modes.length} 个模式：${modes.map((mode) => mode.id).join(', ')}）`);
