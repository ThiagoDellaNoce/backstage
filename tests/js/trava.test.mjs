// Trava do Claude Code (.claude/): migration que já existe não muda, e os testes rodam sozinhos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const ANTIGA = '20260101000000_antiga.sql';
let dir;

const git = (...a) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
};
const gravar = (nome, texto) => writeFileSync(join(dir, nome), texto);
const rodar = (script, tool_name, tool_input) => {
  const r = spawnSync(process.execPath, [join(RAIZ, '.claude/hooks', script)], {
    input: JSON.stringify({ tool_name, tool_input, cwd: dir }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  return { codigo: r.status, erro: r.stderr };
};
const mig = (nome) => join(dir, 'supabase/migrations', nome);

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'trava-'));
  for (const p of ['supabase/migrations', 'app/js', 'tests/js', 'docs']) mkdirSync(join(dir, p), { recursive: true });
  gravar(`supabase/migrations/${ANTIGA}`, 'select 1;');
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'x');
  gravar('supabase/migrations/20260202000000_nova.sql', 'select 2;');
});
after(() => rmSync(dir, { recursive: true, force: true }));

test('migration que já está no git não pode ser editada nem reescrita', () => {
  for (const t of ['Edit', 'Write']) {
    const r = rodar('trava-migration.mjs', t, { file_path: mig(ANTIGA) });
    assert.equal(r.codigo, 2, t);
    assert.match(r.erro, /crie outra/i);
  }
});

test('migration nova e outros arquivos passam', () => {
  for (const f of [mig('20260202000000_nova.sql'), mig('20260303000000_ainda_nao_existe.sql'), join(dir, 'app/js/a.js'), join(dir, 'docs', ANTIGA)]) {
    assert.equal(rodar('trava-migration.mjs', 'Write', { file_path: f }).codigo, 0, f);
  }
});

test('terminal não apaga, move nem reescreve migration existente', () => {
  for (const command of [
    `rm supabase/migrations/${ANTIGA}`,
    `ls && git rm -f supabase/migrations/${ANTIGA}`,
    `sed -i '' 's/1/2/' supabase/migrations/${ANTIGA}`,
    `cd supabase/migrations && mv ${ANTIGA} outra.sql`,
    `echo oi > supabase/migrations/${ANTIGA}`,
    `echo oi | tee -a supabase/migrations/${ANTIGA}`,
    `cp /tmp/x.sql supabase/migrations/${ANTIGA}`,
    'rm -rf supabase/migrations',
    'rm supabase/migrations/*.sql',
  ]) assert.equal(rodar('trava-migration.mjs', 'Bash', { command }).codigo, 2, command);
});

test('terminal continua livre para ler, copiar de e mexer na migration nova', () => {
  for (const command of [
    `cat supabase/migrations/${ANTIGA}`,
    `cat supabase/migrations/${ANTIGA} > /tmp/copia.sql`,
    `cp supabase/migrations/${ANTIGA} /tmp/copia.sql`,
    `sed -n 1,5p supabase/migrations/${ANTIGA}`,
    'rm supabase/migrations/20260202000000_nova.sql',
    `git commit -m "nota: nao use rm em supabase/migrations/${ANTIGA}"`,
    'rm -rf docs && ls supabase/migrations',
    'node --test tests/js/*.mjs',
  ]) assert.equal(rodar('trava-migration.mjs', 'Bash', { command }).codigo, 0, command);
});

test('mexeu no app: roda os testes e avisa só quando quebra', () => {
  const alvo = { file_path: join(dir, 'app/js/a.js') };
  gravar('tests/js/a.test.mjs', "import {test} from 'node:test'; test('conta certa', () => {});");
  assert.deepEqual(rodar('testes.mjs', 'Edit', alvo), { codigo: 0, erro: '' });
  gravar('tests/js/a.test.mjs', "import {test} from 'node:test'; test('conta errada', () => { throw new Error('deu ruim'); });");
  const r = rodar('testes.mjs', 'Edit', alvo);
  assert.equal(r.codigo, 2);
  assert.match(r.erro, /conta errada/);
  assert.equal(rodar('testes.mjs', 'Edit', { file_path: join(dir, 'telas/a-regras.js') }).codigo, 2, 'telas em React também');
  assert.match(r.erro, /deu ruim/);
  // Arquivo que não afeta os testes não dispara nada, mesmo com teste quebrado.
  assert.equal(rodar('testes.mjs', 'Edit', { file_path: join(dir, 'docs/telas.md') }).codigo, 0);
});

test('settings.json liga os dois scripts e as regras de .env e publicação', () => {
  const s = JSON.parse(readFileSync(join(RAIZ, '.claude/settings.json'), 'utf8'));
  for (const [evento, ferramentas] of [['PreToolUse', ['Edit', 'Write', 'Bash']], ['PostToolUse', ['Edit', 'Write']]]) {
    for (const f of ferramentas) assert.ok(s.hooks[evento].some((h) => new RegExp(`^(${h.matcher})$`).test(f)), `${evento} ${f}`);
    for (const h of s.hooks[evento].flatMap((x) => x.hooks)) {
      const arq = h.args[0].replace('${CLAUDE_PROJECT_DIR}/', RAIZ);
      assert.ok(existsSync(arq), arq);
    }
  }
  for (const r of ['Read(.env)', 'Edit(.env)', 'Read(.env.*)', 'Edit(.env.*)']) assert.ok(s.permissions.deny.includes(r), r);
  // Mesma leitura do Claude Code: * vale qualquer texto e " *" no fim também aceita o comando sozinho.
  const texto = (t) => t.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  const casa = (regra, cmd) => {
    const r = regra.slice('Bash('.length, -1);
    return new RegExp(r.endsWith(' *') ? `^${texto(r.slice(0, -2))}( .*)?$` : `^${texto(r)}$`).test(cmd);
  };
  const pergunta = (cmd) => s.permissions.ask.some((r) => casa(r, cmd));
  for (const c of ['git push origin main:deploy', 'git push origin deploy', 'git push origin HEAD:deploy', 'git -c push.negotiate=true push origin main:main main:deploy',
    'git push --all', 'npx wrangler deploy', 'npx -y wrangler@latest deploy', 'wrangler deploy', 'npx supabase db push']) assert.ok(pergunta(c), c);
  for (const c of ['git push origin main', 'git push -u origin trava-e-testes', 'git status', 'npx wrangler whoami']) assert.ok(!pergunta(c), c);
});
