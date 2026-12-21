import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";

const name = "br.com.audita.navegador";
const id = "nlbnnflhafnpkkfkkellpeocialdbkoe";
const browsers = ["Google\\Chrome", "Chromium"];
const key = browser => `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${name}`;
function installedBrowsers(config) {
  return browsers.filter(browser => {
    let result;
    try {
      result = registry(["query", key(browser), "/ve"]);
    } catch (error) {
      if (error.status === 1) return false;
      throw error;
    }
    const current = result.match(/\sREG_SZ\s+(.+)$/mi)?.[1].trim();
    if (current?.toLowerCase() !== config.toLowerCase()) {
      throw Error("Ja existe outro registro da Audita neste computador. Consulte o suporte antes de continuar.");
    }
    return true;
  });
}

function registry(args) {
  return execFileSync(join(process.env.SystemRoot, "System32", "reg.exe"), args, {
    encoding:"utf8", windowsHide:true, timeout:10000, stdio:["ignore","pipe","ignore"]
  });
}

function launcher() {
  return [
    "@echo off",
    "setlocal DisableDelayedExpansion",
    "chcp 65001 >nul 2>&1",
    `"${process.execPath.replaceAll("%", "%%")}" "%~dp0host.mjs" "%~1"`,
    "",
  ].join("\r\n");
}

function install() {
  if (process.platform !== "win32" || !isAbsolute(process.env.LOCALAPPDATA || "")) throw Error("Use o Windows com seu usuario comum.");
  if (Number(process.versions.node.split(".")[0]) < 20) throw Error("Instale o Node.js 20 ou superior.");
  const base = join(process.env.LOCALAPPDATA, "Audita", "Navegador");
  const config = join(base, name + ".json");
  const cmd = join(base, "audita.cmd");
  const host = join(base, "host.mjs");
  const protection = join(base, "Protecao.exe");
  const legacy = join(base, "localizar.mjs");
  const existing = installedBrowsers(config);
  if (process.argv[2] === "--remover") {
    for (const browser of existing) registry(["delete", key(browser), "/f"]);
    for (const path of [cmd, host, protection, legacy, config, join(base, "openai.dpapi")]) if (existsSync(path)) unlinkSync(path);
    console.log("Conexao da Audita removida para o usuario atual.");
    return;
  }
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", root), "utf8"));
  const hash = createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex");
  const extensionId = hash.slice(0, 32).replace(/./g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
  const required = ["worker.js", "painel.html", "painel.js", "painel.css", "audita.png",
    "portal.js", "portal-df.js", "tribunais.js", "visao.js", "acao-visual.js", "circunscricoes.js",
    "observacao.js", "ponte/host.mjs", "ponte/Protecao.cs"];
  if (extensionId !== id || !required.every(file => existsSync(new URL(file, root)))) {
    throw Error("Pacote incompleto ou diferente da Audita. Baixe o ZIP no painel e use Extrair tudo.");
  }
  const compiler = join(process.env.SystemRoot, "Microsoft.NET", "Framework", "v4.0.30319", "csc.exe");
  if (!existsSync(compiler)) throw Error("Confira a instalacao do .NET Framework 4 do Windows.");
  if (process.argv[2] === "--verificar") {
    console.log("Pacote, Node.js e .NET Framework verificados. Nenhuma alteracao realizada.");
    return;
  }
  if (process.argv.length !== 2) throw Error("Use o arquivo 1-INSTALAR-AUDITA na pasta extraida.");
  mkdirSync(base, { recursive: true });
  execFileSync(compiler, ["/nologo", "/noconfig", "/reference:System.Security.dll", "/out:" + protection,
    fileURLToPath(new URL("Protecao.cs", import.meta.url))], {
    windowsHide:true, timeout:30000, stdio:"ignore", cwd:base
  });
  if (existsSync(legacy)) unlinkSync(legacy);
  copyFileSync(new URL("host.mjs", import.meta.url), host);
  writeFileSync(cmd, launcher());
  writeFileSync(config, JSON.stringify({
    name, description: "Navegador da Audita para advogados", path: cmd,
    type: "stdio", allowed_origins: [`chrome-extension://${id}/`],
  }, null, 2));
  for (const browser of browsers) {
    registry(["add", key(browser), "/ve", "/t", "REG_SZ", "/d", config, "/f"]);
  }
  console.log("Conexao da Audita instalada para o usuario atual. Abra a extensao e clique em Configurar API.");
}

try {
  install();
} catch (error) {
  console.error(error.code || error.status || error instanceof SyntaxError
    ? "Instalacao interrompida. Confira a extracao do ZIP e as permissoes do Windows com o suporte."
    : error.message);
  process.exitCode = 1;
}
