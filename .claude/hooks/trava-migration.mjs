// Barra mudança em migration que já está no git (regra do CLAUDE.md: nunca edite uma aplicada, crie outra).
// Código 2 = Claude Code cancela a ação e lê o motivo.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const PASTA = 'supabase/migrations';
const { tool_name, tool_input = {}, cwd } = JSON.parse(readFileSync(0, 'utf8'));
const raiz = process.env.CLAUDE_PROJECT_DIR || cwd;

const existentes = (spawnSync('git', ['ls-tree', '--name-only', 'HEAD', `${PASTA}/`], { cwd: raiz, encoding: 'utf8' }).stdout || '')
  .split('\n').filter(Boolean).map((f) => f.slice(PASTA.length + 1));
const citada = (t) => existentes.find((f) => t.includes(f));

function noArquivo(caminho) {
  const rel = relative(raiz, resolve(cwd || raiz, caminho)).replaceAll('\\', '/');
  return existentes.find((f) => rel === `${PASTA}/${f}`);
}

function noTerminal(comando) {
  for (const parte of comando.split(/&&|\|\||[;|\n]/)) {
    const c = parte.trim();
    const redireciona = c.match(/>>?\s*(\S+)/);
    if (redireciona && citada(redireciona[1])) return citada(redireciona[1]);
    if (/^(sudo\s+)?cp\s/.test(c) && citada(c.split(/\s+/).at(-1))) return citada(c.split(/\s+/).at(-1));
    if (!/^(sudo\s+)?((git\s+)?(rm|mv)|tee|truncate|sed\s.*-i|perl\s.*-\w*i)\b/.test(c)) continue;
    if (citada(c)) return citada(c);
    // A pasta inteira ou um curinga também levam as existentes.
    if (new RegExp(`${PASTA}/?(["'\\s]|$|[^\\s]*\\*)`).test(c)) return `${PASTA}/`;
  }
  return null;
}

const alvo = tool_name === 'Bash' ? noTerminal(tool_input.command || '') : noArquivo(tool_input.file_path || '');
if (alvo) {
  console.error(`Trava do Backstage: ${alvo} já está no git e pode estar aplicada no banco. Não mude: crie outra migration com data nova. Se o Della quiser mesmo alterar esta, ele faz à mão.`);
  process.exit(2);
}
