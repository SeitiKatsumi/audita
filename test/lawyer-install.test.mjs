import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// O processo filho nunca tem acesso aos comandos reais do Registro.
const stub = `
  import child from 'node:child_process';
  import { syncBuiltinESMExports } from 'node:module';
  import { basename, join } from 'node:path';
  import { appendFileSync } from 'node:fs';
  if (process.platform !== 'win32') Object.defineProperty(process, 'platform', { value:'win32' });
  process.env.SystemRoot = process.env.LOCALAPPDATA;
  child.execFileSync = (file, args) => {
    if (basename(file) === 'csc.exe') return appendFileSync(args.find(a=>a.startsWith('/out:')).slice(5), '');
    if (basename(file) !== 'reg.exe') throw Error('Chamada inesperada');
    if (args[0] === 'query') {
      if (!args[1].includes('NativeMessagingHosts')) return '';
      if (process.env.OTHER) return ' (default)   REG_SZ    outra-ponte.json';
      if (process.env.UPDATE) return ' (padrão)   REG_SZ    '+join(process.env.LOCALAPPDATA, 'Audita','Navegador','br.com.audita.navegador.json');
      throw Object.assign(Error(), {status:1});
    }
    appendFileSync(process.env.LOG, args[0]+'\\n');
    return '';
  };
  syncBuiltinESMExports();
`;

test("instalador confere pacote, protege outro registro e atualiza a ponte sem PowerShell", t => {
  const root = mkdtempSync(join(tmpdir(), "audita-install-"));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const source = new URL("../extensao-advogado/", import.meta.url);
  const folder = join(root, "pasta de instalação");
  const base = join(root, "Audita", "Navegador");
  const log = join(root, "alteracoes");
  const cli = join(root, "Microsoft.NET", "Framework", "v4.0.30319");
  mkdirSync(cli, {recursive:true});
  writeFileSync(join(cli, "csc.exe"), "");
  mkdirSync(join(folder, "ponte"), { recursive:true });
  for (const name of ["chrome", "ponte"]) {
    const from = new URL(name + "/", source);
    for (const file of readdirSync(from))
      copyFileSync(new URL(file, from), join(folder, name === "chrome" ? "" : name, file));
  }
  const call = (args = [], extra = {}) => spawnSync(process.execPath, [
    "--import=data:text/javascript," + encodeURIComponent(stub), join(folder, "ponte", "instalar.mjs"), ...args,
  ], {
    env:{ SystemRoot:process.env.SystemRoot || root, LOCALAPPDATA:root, LOG:log, PATH:cli, TEMP:root, TMP:root, ...extra },
    encoding:"utf8", windowsHide:true, timeout:10000,
  });
  const check = call(["--verificar"]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(call([], { OTHER:"sim" }).stderr, /outro registro/);
  assert.ok(!existsSync(log) && !existsSync(base));
  const install = call();
  assert.equal(install.status, 0, install.stderr);
  const command = readFileSync(join(base, "audita.cmd"), "utf8");
  assert.doesNotMatch(command, /powershell/i);
  assert.match(command, /host\.mjs/);
  assert.ok(existsSync(join(base, "Protecao.exe")));
  const config = JSON.parse(readFileSync(join(base, "br.com.audita.navegador.json")));
  assert.deepEqual(config.allowed_origins, ["chrome-extension://nlbnnflhafnpkkfkkellpeocialdbkoe/"]);
  writeFileSync(join(base,"openai.dpapi"), "protected");
  assert.equal(call([], { UPDATE:"sim" }).status, 0);
  assert.equal(readFileSync(join(base,"openai.dpapi"),"utf8"),"protected");
  unlinkSync(join(folder, "portal-df.js"));
  assert.match(call().stderr, /Pacote incompleto/);
  assert.equal(call(["--remover"], { UPDATE:"sim" }).status, 0);
  assert.equal(readFileSync(log, "utf8"), "add\nadd\nadd\nadd\ndelete\ndelete\n");
  for (const file of ["openai.dpapi", "audita.cmd", "host.mjs", "Protecao.exe", "br.com.audita.navegador.json"])
    assert.ok(!existsSync(join(base, file)));
});
