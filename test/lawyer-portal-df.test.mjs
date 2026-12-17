import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { listarAnexos } from "../extensao-advogado/chrome/portal-df.js";

test("PJe DF identifica anexos sem alterar o formulário nem clicar em controles de envio", async t => {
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
  const files = (mode = "juntada") => page.evaluate(listarAnexos, mode);
  await page.goto(origin + path + "?id=1");
  assert.equal(await files(), undefined);
  await page.selectOption("#tipo", "Petição");
  assert.deepEqual(await files(), { files: ["um.pdf", "dois.pdf"] });
  assert.equal(await files("inicial"), undefined);
  assert.equal(await page.evaluate(() => Boolean(window.clicked || window.sent)), false);
  for (const invalid of [html + '<input type="password">', html + html, html.replace("Juntar documentos", "Pesquisa"),
    html.replace("Anexos", "Cadastro"), html.replace("um.pdf", "dois.pdf"),
    html.replace("<table>", "</section><section><table>")]) {
    await page.setContent(invalid);
    await page.locator("#tipo").first().selectOption("Petição");
    assert.equal(await files(), undefined);
  }
  await page.goto(origin + ".example.test" + path);
  await page.selectOption("#tipo", "Petição");
  assert.equal(await files(), undefined);
});
