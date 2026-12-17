import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { portalDF } from "../extensao-advogado/chrome/portal-df.js";

test("PJe DF preenche um campo confirmado, sem clicar em controles de envio", async t => {
  const browser = await chromium.launch().catch(error => {
    if (error.message.includes("Executable doesn't exist")) return t.skip("Chromium do Playwright não instalado");
    throw error;
  });
  if (!browser) return;
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(3500);
  const origin = "https://pje.tjdft.jus.br";
  const path = "/pje/Processo/ConsultaProcesso/Detalhe/listProcessoCompletoAdvogado.seam";
  const select = '<option value="">Selecione...</option><option>Petição Inicial</option><option>Petição</option><option>Prova</option>';
  const html = '<h1>Juntar documentos</h1><form onsubmit="window.sent=true;return false" onclick="window.clicked=true">' +
    '<label for="tipo">Tipo de documento *</label><select id="tipo">' + select + '</select><label>Descrição<input></label>' +
    '<label>Número<input></label><label>Sigiloso<input type="checkbox"></label><fieldset><legend>Sua petição</legend>' +
    '<label><input type="radio" name="via" checked>Editor de texto</label><textarea></textarea>' +
    '<label><input type="radio" name="via" id="pdf">Arquivo PDF</label></fieldset><button>Adicionar</button>' +
    '<section><h2>Anexos</h2><table><thead><tr><th>Arquivo</th><th>Tipo de documento</th><th>Descrição</th></tr></thead>' +
    ["um.pdf", "dois.pdf"].map(file => '<tr><td>' + file + '</td><td><select>' + select + '</select></td><td><input></td></tr>').join("") +
    '</table></section><button>Assinar documentos</button><button>Protocolar</button></form>';
  await page.context().route("**/*", route => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  const run = (action, args) => page.evaluate(portalDF, { mode: "juntada", action, ...args });
  await page.goto(origin + path + "?id=1");
  for (const action of ["assinar", "protocolar", "adicionar", "sigiloso", "numero"]) assert.equal((await run(action)).ok, false);
  assert.equal((await run("tipo", { practice: true })).ok, false);
  assert.equal((await run("tipo", { mode: "inicial" })).ok, false);
  assert.equal((await run("pdf")).ok, false);
  assert.equal((await run("tipo")).ok, true);
  assert.equal(await page.inputValue("#tipo"), "Petição");
  assert.equal((await run("tipo")).ok, false);
  await page.fill("textarea", "Texto prévio");
  assert.equal((await run("pdf")).ok, false);
  assert.equal(await page.isChecked("#pdf"), false);
  await page.fill("textarea", "");
  assert.equal((await run("pdf")).ok, true);
  assert.equal(await page.isChecked("#pdf"), true);

  assert.deepEqual((await run("listar")).files, ["um.pdf","dois.pdf"]);
  const attachment = { index: 1, expected: "dois.pdf", type: "Prova" };
  for (const invalid of [{ index: 0 }, { expected: "outro.pdf" }, { type: "Prov" }, { description: "Teste" }]) {
    assert.equal((await run("anexo", { ...attachment, ...invalid })).ok, false);
  }
  const change = await run("anexo", attachment);
  assert.equal(change.ok, true);
  assert.doesNotMatch(JSON.stringify(change), /dois\.pdf|Prova/);
  assert.deepEqual(await page.locator("td select").evaluateAll(els => els.map(e => e.value)), ["", "Prova"]);
  const text = { index: 1, expected: "dois.pdf", description: "Documento de teste" };
  assert.equal((await run("anexo", text)).ok, true);
  assert.equal((await run("anexo", { ...text, description: "Outro" })).ok, false);
  assert.deepEqual(await page.locator("input:not([type])").evaluateAll(els => els.map(e => e.value)), ["", "", "", text.description]);
  assert.equal(await page.isChecked("input[type=checkbox]"), false);
  assert.equal(await page.evaluate(() => !!(window.clicked || window.sent)), false);

  for (const interrupt of [() => run("cancel"), () => page.keyboard.press("Tab"),
    () => page.locator("#tipo").evaluate(el => el.replaceWith(el.cloneNode(true)))]) {
    await page.setContent(html);
    const pending = run("tipo");
    await page.locator("[data-audita-cursor]").waitFor();
    await interrupt();
    assert.equal((await pending).ok, false);
    assert.equal(await page.inputValue("#tipo"), "");
    assert.equal(await page.locator("[data-audita-cursor]").count(), 0);
  }
  for (const invalid of [html + '<input type="password">', html + html, html.replace("Juntar documentos", "Pesquisa"),
    html.replace("Anexos", "Cadastro"), html.replace("um.pdf", "dois.pdf"),
    html.replace("<table>", "</section><section><table>")]) {
    await page.setContent(invalid);
    await page.locator("#tipo").first().selectOption("Petição");
    assert.equal((await run("listar")).ok, false);
    assert.equal((await run("anexo", attachment)).ok, false);
  }
  for (const url of [origin + ".example.test" + path, origin + "/pje/login.seam", origin + "/pje/Processo/cadastrar.seam"]) {
    await page.goto(url);
    assert.equal((await run("tipo")).ok, false);
  }
  const initial = html.replace("Juntar documentos", "Incluir petições e documentos");
  await page.setContent(initial);
  assert.equal((await run("tipo", { mode: "inicial" })).ok, false);
  await page.setContent("<nav><a>Dados iniciais</a><a>Assuntos</a><a>Partes</a><a>Características</a><a>Protocolar Inicial</a></nav>" + initial.replace("<button>Protocolar</button>", ""));
  assert.equal((await run("tipo", { mode: "inicial" })).ok, true);
  assert.equal(await page.inputValue("#tipo"), "Petição Inicial");
});
