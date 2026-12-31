// Depois de mexer no app ou nos testes, roda os testes puros (cerca de 1 s). Só fala quando algo quebra.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const { tool_input = {}, cwd } = JSON.parse(readFileSync(0, 'utf8'));
const raiz = process.env.CLAUDE_PROJECT_DIR || cwd;
const rel = relative(raiz, resolve(cwd || raiz, tool_input.file_path || '')).replaceAll('\\', '/');
if (!/^(app\/js\/.+\.js|telas\/.+\.(js|jsx)|tests\/js\/.+\.mjs)$/.test(rel)) process.exit(0);

const env = { ...process.env };
delete env.NODE_TEST_CONTEXT; // senão o Node pula os testes quando isto roda dentro de outro teste
const arquivos = readdirSync(resolve(raiz, 'tests/js')).filter((f) => f.endsWith('.test.mjs')).map((f) => `tests/js/${f}`);
const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...arquivos], { cwd: raiz, env, encoding: 'utf8' });
if (r.status === 0) process.exit(0);

const erros = r.stdout.split('\n').filter((l) => /^\s*(not ok|error:|location:)/.test(l)).slice(0, 30).join('\n');
console.error(`Testes quebraram depois de mudar ${rel}. Corrija antes de seguir:\n${erros || r.stderr.slice(0, 2000)}`);
process.exit(2);
