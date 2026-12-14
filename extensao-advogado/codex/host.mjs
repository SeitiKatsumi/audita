import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { isAbsolute } from "node:path";

const [, , origin, codex] = process.argv;
const allowed = new Set(["menuProcesso", "menuPeticionamento", "novaInicial", "novoProcesso", "dadosProcesso",
  "autores", "preencherAutor", "preencherValor", "documentos", "proxima"]);
const unavailable = { error: "codex_unavailable" };

// sendNativeMessage inicia um processo por mensagem. Não aguardar EOF do Chrome.
async function readMessage() {
  let buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin) {
    if (buffer.length + chunk.length > 2052) break;
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length < 4) continue;
    const size = buffer.readUInt32LE();
    if (!size || size > 2048 || buffer.length > size + 4) break;
    if (buffer.length === size + 4) return JSON.parse(buffer.subarray(4).toString("utf8"));
  }
  throw Error();
}

function run(args, input) {
  const env = {};
  for (const key of ["SystemRoot", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "PATH", "TEMP", "TMP", "CODEX_HOME"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return execFileSync(codex, args, {
    cwd: tmpdir(), env, input, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"],
    windowsHide: true, maxBuffer: 4096, timeout: input ? 45000 : 5000,
  }).trim();
}

function choose(request) {
  const keys = Object.keys(request).sort().join(",");
  if (keys === "ping" && request.ping === true) {
    return run(["--version"]).startsWith("codex-cli ") ? { ok: true } : unavailable;
  }
  const { portal, options, done } = request;
  if (keys !== "done,options,portal" || !["eproc", "pje", "projudi", "esaj", "tjse"].includes(portal)
    || !Array.isArray(options) || !Array.isArray(done) || !done.every(item => allowed.has(item))
    || !options.length || options.length > allowed.size || done.length > 40) return unavailable;
  const publicEntry = portal === "eproc" && !done.length && options.includes("acessoPrimeiroGrau")
    && (options.length === 1 || (options.length === 2 && options.includes("acessoSegundoGrau")));
  if (!publicEntry && !options.every(item => allowed.has(item))) return unavailable;

  const action = run([
    "exec", "--ephemeral", "--skip-git-repo-check", "--ignore-user-config", "--sandbox", "read-only",
    "--disable", "shell_tool", "--disable", "unified_exec", "--disable", "shell_snapshot",
    "--disable", "plugins", "--disable", "browser_use", "--disable", "hooks",
    "-c", 'web_search="disabled"', "-c", "project_doc_max_bytes=0", "-c", 'model_reasoning_effort="low"', "-",
  ], publicEntry ? `Escolha o acesso público ao eproc de 1º grau do TJSP para uma petição inicial de teste.
Opções visíveis: ${options.join(", ")}. Sem login, transmissão ou protocolo.
Não use ferramentas. Responda somente acessoPrimeiroGrau ou pausar.`
    : `Escolha só um próximo passo reversível para preparar uma petição inicial em ${portal}.
Opções visíveis: ${options.join(", ")}. Passos concluídos: ${done.join(", ") || "nenhum"}.
Se há preenchimento disponível, priorize-o antes de mudar de etapa. O advogado confirmará os dados à parte.
Na entrada prefira novaInicial ou novoProcesso a abrir submenus. Não reinicie uma petição em andamento.
Não repita menus. Use proxima apenas se nada faltar. Na dúvida, pause.
Não use ferramentas. Responda exclusivamente com uma opção exata ou pausar.`);
  const valid = publicEntry ? action === "acessoPrimeiroGrau" : options.includes(action);
  return action === "pausar" || valid ? { action } : unavailable;
}

let reply = unavailable;
try {
  if (origin === "chrome-extension://nlbnnflhafnpkkfkkellpeocialdbkoe/" && isAbsolute(codex)) {
    reply = choose(await readMessage());
  }
} catch {
  // Nenhuma saída do CLI ou detalhe da máquina deve chegar ao Chrome.
}
const body = Buffer.from(JSON.stringify(reply));
const header = Buffer.alloc(4);
header.writeUInt32LE(body.length);
process.stdout.write(Buffer.concat([header, body]));
