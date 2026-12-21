import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const host = fileURLToPath(new URL("../extensao-advogado/ponte/host.mjs", import.meta.url));
const origin = "chrome-extension://nlbnnflhafnpkkfkkellpeocialdbkoe/";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const request = {
  visual: true, mode: "juntada", image: "data:image/png;base64," + png,
  fields: ["attachmentType", "attachmentDescription"], history: ["click:0:1000"]
};
const valid = { action: "select", x: 125, y: 737, value: "attachmentType" };

const fakeKey = "sk-" + "x".repeat(32);
const fakeAPI = `
  import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  import assert from "node:assert/strict";
  child.execFileSync = (file, args, { input }) => {
    assert.ok(file.endsWith("Protecao.exe"));
    if (args[0] === "protect" && input === "${fakeKey}") return "protected";
    if (args[0] === "unprotect" && input === "protected") return "${fakeKey}";
    throw Error();
  };
  syncBuiltinESMExports();
  global.fetch = async (url, options) => {
    const model = "gpt-5.4-mini";
    assert.equal(options.headers.Authorization,"Bearer ${fakeKey}");
    assert.equal(options.redirect,"error");
    const reply = JSON.parse(process.env.REPLY);
    if (reply?.http) return Response.json({error:{code:reply.code,message:"${fakeKey}"}}, {status:reply.http});
    if (options.method === "GET") {
      assert.equal(url, "https://api.openai.com/v1/models/" + model);
      assert.equal(options.body, undefined);
      return Response.json({id:model});
    }
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.ok(!options.body.includes("${fakeKey}"));
    const body = JSON.parse(options.body);
    assert.equal(body.store,false);
    assert.equal(body.model,model);
    const [text,image] = body.input[0].content;
    const data = JSON.parse(text.text);
    if (data.mode) {
      assert.equal(image.image_url,"data:image/png;base64,${png}");
      assert.deepEqual(body.text.format.schema.required, ["action","x","y","value"]);
      assert.deepEqual(data,{mode:data.mode,fields:["attachmentType","attachmentDescription"],history:["click:0:1000"]});
    }
    if (!data.chat) assert.equal(body.text.format.strict,true);
    const content = [{type:"output_text",text:data.chat ? reply : JSON.stringify(reply)}];
    return Response.json({status:"completed",output:[{type:"message",content}]});
  };
`;

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "audita-test-"));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  copyFileSync(host,join(dir,"host.mjs"));
  return dir;
}

function send(message, response = valid, from = origin, folder) {
  const dir = folder || mkdtempSync(join(tmpdir(), "audita-test-"));
  if (!folder) {
    copyFileSync(host,join(dir,"host.mjs"));
    writeFileSync(join(dir,"openai.dpapi"),"protected");
  }
  const body = Buffer.from(JSON.stringify({provider:"openai", ...message}));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length);
  const output = execFileSync(process.execPath, ["--import=data:text/javascript," + encodeURIComponent(fakeAPI),
    join(dir,"host.mjs"), from], {
    windowsHide:true, input:Buffer.concat([header,body]),
    env:{ SystemRoot:process.env.SystemRoot, REPLY:JSON.stringify(response), TEMP:dir, TMP:dir, TMPDIR:dir }
  });
  if (!folder) {
    assert.deepEqual(readdirSync(dir).sort(), ["host.mjs","openai.dpapi"]);
    rmSync(dir,{recursive:true,force:true});
  }
  assert.equal(output.readUInt32LE(), output.length - 4);
  assert.ok(!output.includes(fakeKey));
  return JSON.parse(output.subarray(4));
}

test("salva só a chave validada, preserva a anterior em caso de falha e permite removê-la", t => {
  const dir = setup(t);
  const call = (msg, reply) => send(msg, reply, origin, dir);
  const missing = {error:"api_required"};
  assert.deepEqual(call({ping:true}),missing);
  assert.deepEqual(call({verify:true}),missing);
  assert.deepEqual(call({apiKey:"curta"}),{error:"api_invalid"});
  assert.equal(call({apiKey:fakeKey}).ok,true);
  assert.deepEqual(call({apiKey:fakeKey},{http:401}),{error:"api_invalid"});
  assert.equal(readFileSync(join(dir,"openai.dpapi"),"utf8"),"protected");
  assert.equal(call({verify:true}).ok,true);
  assert.deepEqual(call({remove:true}),{removed:true});
  assert.deepEqual(call({ping:true}),missing);
  assert.deepEqual(readdirSync(dir),["host.mjs"]);
});

test("a ponte recusa o protocolo legado e sinaliza erros da API sem expor o corpo", () => {
  assert.deepEqual(send({...request,provider:undefined}), {error:"api_unavailable"});
  for (const [http,code,error] of [[403,"","api_permission"],[429,"","api_rate"],[429,"insufficient_quota","api_quota"],[500,"","api_unavailable"]])
    assert.deepEqual(send(request,{http,code}),{error});
});

test("a ponte preserva o chat e limita a navegação às opções da fila", () => {
  assert.deepEqual(send({ping:true}), {ok:true, visual:true, version:"0.9.0"});

  const chat = [{role:"user", text:"Como revisar os documentos?"}];
  const context = {mode:"peticao", stage:"paused", steps:[], activity:"review"};
  assert.deepEqual(send({chat, context}, "Confira o PDF."), {answer:"Confira o PDF."});
  const navigation = {portal:"eproc", options:["novoProcesso"], done:[]};
  assert.deepEqual(send(navigation, {action:"novoProcesso"}), {action:"novoProcesso"});
  assert.deepEqual(send(navigation, {action:"assinar"}), {error:"api_unavailable"});
  assert.ok(send({...navigation, options:["acessoPrimeiroGrau"]}, "acessoPrimeiroGrau").error);
  assert.deepEqual(send({chat, context:{...context, mode:"simulador"}}), {error:"invalid_chat"});
});

test("a ponte visual aceita apenas uma ação estruturada e não grava imagens no disco", () => {
  assert.deepEqual(send(request), valid);
  const initial = {...valid, value:"Petição Inicial"};
  assert.deepEqual(send({...request, mode:"inicial"}, initial), initial);
  assert.deepEqual(send(request, initial), {error:"invalid_visual"});
  for (const change of [
    { action: "protocolar" }, { action: "click", value: "texto" }, { action: "fill", value: "document" },
    { value: "Assinar" }, { x: 1001 }, { y: 0.1 }, { text: "extra" }
  ]) assert.deepEqual(send(request, { ...valid, ...change }), { error: "invalid_visual" });
  assert.deepEqual(send(request, null), { error: "api_unavailable" });
});

test("a ponte visual recusa origem inválida, conteúdo arbitrário e mensagens fora dos limites", () => {
  assert.deepEqual(send(request, valid, "https://example.org"), { error: "api_unavailable" });
  for (const change of [
    { image: "data:image/png;base64,eA==" }, { mode: "livre" }, { mode: "treino" }, { fields: ["password"] },
    { history: ["click:0:1001"] }, { history: ["protocolar:1:2"] }, { history: Array(13).fill("wait:0:0") }
  ]) assert.deepEqual(send({ ...request, ...change }), { error: "invalid_visual" });
  assert.ok(send({ ...request, prompt: "extra" }).error);
  assert.ok(send({ ...request, image: "data:image/png;base64," + "A".repeat(2 * 1024 * 1024 + 4) }).error);
});
