import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const host = fileURLToPath(new URL("../extensao-advogado/codex/host.mjs", import.meta.url));
const origin = "chrome-extension://nlbnnflhafnpkkfkkellpeocialdbkoe/";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const request = {
  visual: true, mode: "juntada", image: "data:image/png;base64," + png,
  fields: ["attachmentType", "attachmentDescription"], history: ["click:0:1000"]
};
const valid = { action: "select", x: 125, y: 737, value: "attachmentType" };

// Testa a ponte pelo protocolo nativo sem precisar de sessão ou consumir cota do Codex.
const fakeCLI = `
  import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  import { readFileSync } from "node:fs";
  import { join } from "node:path";
  import assert from "node:assert/strict";
  child.execFileSync = (_, args, { cwd, input }) => {
    if (args[0] === "--version") return "codex-cli teste";
    if (args.join(" ") === "login status") {
      if (process.env.REPLY === "null") throw Object.assign(Error(), {status:1});
      return "";
    }
    for (const arg of ["exec","--ephemeral","--ignore-user-config","--sandbox","read-only"])
      assert.ok(args.includes(arg));
    if (!args.includes("--image")) return JSON.parse(process.env.REPLY);
    const file = flag => readFileSync(join(cwd, args[args.indexOf(flag) + 1]));
    assert.equal(file("--image").toString("base64"), "${png}");
    const schema = JSON.parse(file("--output-schema"));
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.required, ["action", "x", "y", "value"]);
    const data = JSON.parse(input);
    assert.ok(["juntada", "inicial"].includes(data.mode));
    assert.deepEqual(data, {mode:data.mode,fields:["attachmentType","attachmentDescription"],history:["click:0:1000"]});
    return process.env.REPLY;
  };
  syncBuiltinESMExports();
`;

function send(message, response = valid, from = origin) {
  const dir = mkdtempSync(join(tmpdir(), "audita-test-"));
  const body = Buffer.from(JSON.stringify(message));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length);
  const output = execFileSync(process.execPath, ["--import=data:text/javascript," + encodeURIComponent(fakeCLI),
    host, from, join(dir, "codex.exe")], {
    windowsHide: true, input: Buffer.concat([header, body]),
    env: { ...process.env, REPLY: JSON.stringify(response), TEMP: dir, TMP: dir, TMPDIR: dir }
  });
  assert.deepEqual(readdirSync(dir), []);
  rmdirSync(dir);
  assert.equal(output.readUInt32LE(), output.length - 4);
  return JSON.parse(output.subarray(4));
}

test("a ponte diferencia sessão ausente, preserva o chat e limita a navegação às opções da fila", () => {
  assert.deepEqual(send({ping:true}), {ok:true, visual:true, version:"0.8.2"});
  assert.deepEqual(send({ping:true}, null), {error:"codex_login_required"});
  const chat = [{role:"user", text:"Como revisar os documentos?"}];
  const context = {mode:"peticao", stage:"paused", steps:[], activity:"review"};
  assert.deepEqual(send({chat, context}, "Confira o PDF."), {answer:"Confira o PDF."});
  const navigation = {portal:"eproc", options:["novoProcesso"], done:[]};
  assert.deepEqual(send(navigation, "novoProcesso"), {action:"novoProcesso"});
  assert.deepEqual(send(navigation, "assinar"), {error:"codex_unavailable"});
  assert.ok(send({...navigation, options:["acessoPrimeiroGrau"]}, "acessoPrimeiroGrau").error);
  assert.deepEqual(send({chat, context:{...context, mode:"simulador"}}), {error:"invalid_chat"});
});

test("a ponte visual aceita apenas uma ação estruturada e remove os arquivos temporários", () => {
  assert.deepEqual(send(request), valid);
  const initial = {...valid, value:"Petição Inicial"};
  assert.deepEqual(send({...request, mode:"inicial"}, initial), initial);
  assert.deepEqual(send(request, initial), {error:"invalid_visual"});
  for (const change of [
    { action: "protocolar" }, { action: "click", value: "texto" }, { action: "fill", value: "document" },
    { value: "Assinar" }, { x: 1001 }, { y: 0.1 }, { text: "extra" }
  ]) assert.deepEqual(send(request, { ...valid, ...change }), { error: "invalid_visual" });
  assert.deepEqual(send(request, null), { error: "codex_unavailable" });
});

test("a ponte visual recusa origem inválida, conteúdo arbitrário e mensagens fora dos limites", () => {
  assert.deepEqual(send(request, valid, "https://example.org"), { error: "codex_unavailable" });
  for (const change of [
    { image: "data:image/png;base64,eA==" }, { mode: "livre" }, { mode: "treino" }, { fields: ["password"] },
    { history: ["click:0:1001"] }, { history: ["protocolar:1:2"] }, { history: Array(13).fill("wait:0:0") }
  ]) assert.deepEqual(send({ ...request, ...change }), { error: "invalid_visual" });
  assert.ok(send({ ...request, prompt: "extra" }).error);
  assert.ok(send({ ...request, image: "data:image/png;base64," + "A".repeat(2 * 1024 * 1024 + 4) }).error);
});
