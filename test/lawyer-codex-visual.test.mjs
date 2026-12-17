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
  visual: true, mode: "treino", image: "data:image/png;base64," + png,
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
    for (const arg of ["exec","--ephemeral","--ignore-user-config","--sandbox","read-only","--image","--output-schema"])
      assert.ok(args.includes(arg));
    const file = flag => readFileSync(join(cwd, args[args.indexOf(flag) + 1]));
    assert.equal(file("--image").toString("base64"), "${png}");
    const schema = JSON.parse(file("--output-schema"));
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.required, ["action", "x", "y", "value"]);
    assert.deepEqual(JSON.parse(input), {mode:"treino",fields:["attachmentType","attachmentDescription"],history:["click:0:1000"]});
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

test("a ponte visual aceita apenas uma ação estruturada e remove os arquivos temporários", () => {
  assert.deepEqual(send({ping:true}), {ok:true, visual:true});
  assert.deepEqual(send(request), valid);
  for (const change of [
    { action: "protocolar" }, { action: "click", value: "texto" }, { action: "fill", value: "document" },
    { value: "Assinar" }, { x: 1001 }, { y: 0.1 }, { text: "extra" }
  ]) assert.deepEqual(send(request, { ...valid, ...change }), { error: "invalid_visual" });
  assert.deepEqual(send(request, null), { error: "codex_unavailable" });
});

test("a ponte visual recusa origem inválida, conteúdo arbitrário e mensagens fora dos limites", () => {
  assert.deepEqual(send(request, valid, "https://example.org"), { error: "codex_unavailable" });
  for (const change of [
    { image: "data:image/png;base64,eA==" }, { mode: "livre" }, { fields: ["password"] },
    { history: ["click:0:1001"] }, { history: ["protocolar:1:2"] }, { history: Array(13).fill("wait:0:0") }
  ]) assert.deepEqual(send({ ...request, ...change }), { error: "invalid_visual" });
  assert.ok(send({ ...request, prompt: "extra" }).error);
  assert.ok(send({ ...request, image: "data:image/png;base64," + "A".repeat(2 * 1024 * 1024 + 4) }).error);
});
