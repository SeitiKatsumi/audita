import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";

const name = "br.com.audita.navegador";
const id = "nlbnnflhafnpkkfkkellpeocialdbkoe";
const browsers = ["Google\\Chrome", "Chromium"];
const key = browser => `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${name}`;
const run = (file, args) => execFileSync(file, args, {
  encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 10000,
}).trim();

function windowsInfo() {
  // Consulta de leitura com comandos fixos. Nenhum caminho do usuário vira código.
  const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return JSON.parse(run(shell, ["-NoProfile", "-NonInteractive", "-Command", `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $app = Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | Select-Object -First 1
    $cli = Get-Command codex.exe -CommandType Application -TotalCount 1 -ErrorAction SilentlyContinue
    $records = @{}
    foreach ($browser in 'Google\\Chrome','Chromium') {
      $path = "HKCU:\\Software\\$browser\\NativeMessagingHosts\\br.com.audita.navegador"
      if (Test-Path -LiteralPath $path) { $records[$browser] = (Get-Item -LiteralPath $path).GetValue('') }
    }
    @{ app = $app.InstallLocation; cli = $cli.Source; records = $records } | ConvertTo-Json -Compress
  `]));
}

function findCodex({ app, cli }) {
  for (const path of [app && join(app, "app", "resources", "codex.exe"), cli]) {
    if (!path || !isAbsolute(path) || !existsSync(path)) continue;
    try {
      if (run(path, ["--version"]).startsWith("codex-cli ")) return path;
    } catch { /* Tente o outro caminho, se disponível. */ }
  }
  throw Error("Instale ou atualize o aplicativo Codex, entre na sua conta e tente novamente.");
}

function launcher(codex) {
  // O caminho do pacote da Microsoft Store muda ao atualizar o Codex.
  return [
    "@echo off",
    "setlocal DisableDelayedExpansion",
    "chcp 65001 >nul 2>&1",
    `set "AUDITA_CODEX=${codex.replaceAll("%", "%%")}"`,
    `if not exist "%AUDITA_CODEX%" for /f "delims=" %%D in ('%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -NoProfile -NonInteractive -Command "(Get-AppxPackage -Name OpenAI.Codex).InstallLocation" ^<nul 2^>nul') do set "AUDITA_CODEX=%%D\\app\\resources\\codex.exe"`,
    `"${process.execPath.replaceAll("%", "%%")}" "%~dp0host.mjs" "%~1" "%AUDITA_CODEX%"`,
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
  const reg = join(process.env.SystemRoot, "System32", "reg.exe");
  const info = windowsInfo();
  const existing = browsers.filter(browser => Object.hasOwn(info.records, browser));
  if (existing.some(browser => info.records[browser]?.toLowerCase() !== config.toLowerCase())) {
    throw Error("Ja existe outro registro da Audita neste computador. Consulte o suporte antes de continuar.");
  }
  if (process.argv[2] === "--remover") {
    for (const browser of existing) run(reg, ["delete", key(browser), "/f"]);
    for (const path of [cmd, host, config]) rmSync(path, { force: true });
    console.log("Conexao da Audita removida para o usuario atual.");
    return;
  }
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", root), "utf8"));
  const hash = createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex");
  const extensionId = hash.slice(0, 32).replace(/./g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
  if (extensionId !== id || !["worker.js", "painel.html", "painel.js", "audita.png", "codex/host.mjs"].every(file => existsSync(new URL(file, root)))) {
    throw Error("Pacote incompleto ou diferente da Audita. Baixe o ZIP no painel e use Extrair tudo.");
  }
  const codex = findCodex(info);
  if (process.argv[2] === "--verificar") {
    console.log("Pacote, Node.js e Codex verificados. Nenhuma alteracao realizada.");
    return;
  }
  if (process.argv.length !== 2) throw Error("Use o arquivo 1-INSTALAR-AUDITA na pasta extraida.");
  mkdirSync(base, { recursive: true });
  copyFileSync(new URL("host.mjs", import.meta.url), host);
  writeFileSync(cmd, launcher(codex));
  writeFileSync(config, JSON.stringify({
    name, description: "Navegador da Audita para advogados", path: cmd,
    type: "stdio", allowed_origins: [`chrome-extension://${id}/`],
  }, null, 2));
  for (const browser of browsers) {
    run(reg, ["add", key(browser), "/ve", "/t", "REG_SZ", "/d", config, "/f"]);
  }
  console.log("Conexao da Audita instalada para o usuario atual. Verifique o login no Codex.");
}

try {
  install();
} catch (error) {
  console.error(error.code || error.status || error instanceof SyntaxError
    ? "Instalacao interrompida. Confira a extracao do ZIP e as permissoes do Windows com o suporte."
    : error.message);
  process.exitCode = 1;
}
