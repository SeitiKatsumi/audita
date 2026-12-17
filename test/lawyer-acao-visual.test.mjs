import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { acaoVisual } from "../extensao-advogado/chrome/acao-visual.js";

test("a ação visual usa uma observação e só opera sobre o controle permitido da captura", async t => {
  const browser = await chromium.launch().catch(error => {
    if (error.message.includes("Executable doesn't exist")) return t.skip("Chromium do Playwright não instalado");
    throw error;
  });
  if (!browser) return;
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, serviceWorkers: "block" });
  page.setDefaultTimeout(5000);
  const origin = "https://pje.tjdft.jus.br";
  const cadastro = "/pje/Processo/cadastrar.seam";
  const data = { fullName: "Autora Fictícia", caseValue: 123.45, attachmentFilename: "certidao.pdf",
    attachmentType: "Documento de Comprovação", attachmentDescription: "Certidão fictícia" };
  const run = async (selector, action = "click", value = "", options = {}) => {
    const coords = await page.evaluate(selector => {
      const controller = new AbortController();
      window.auditaVisao = { controller, token: "teste", valid: () => true,
        release() { window.released = (window.released || 0) + 1; controller.abort(); } };
      const box = document.querySelector(selector).getBoundingClientRect();
      return { x: (box.left + box.width / 2) / innerWidth * 1000, y: (box.top + box.height / 2) / innerHeight * 1000 };
    }, selector);
    return page.evaluate(acaoVisual, { ...coords, mode: "inicial", token: "teste", action, value, data, ...options });
  };
  const success = async (...args) => assert.equal((await run(...args)).ok, true);
  const denied = async (...args) => assert.equal((await run(...args)).ok, false);
  // Intercepta inclusive navegações e sub-recursos inesperados antes de abrir as páginas artificiais.
  await page.route(/^https?:/, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(origin + cadastro);
  await page.setContent('<button type="button"><span>Partes</span></button>');
  await page.evaluate(() => document.querySelector("button").addEventListener("click", () => window.activated = window.released));
  await success("span");
  assert.equal(await page.evaluate(() => window.activated), 1);
  for (const options of [{ token: "outro" }, { x: -1 }, { y: 1001 }, { mode: "outro" }]) await denied("span", "click", "", options);

  const start = '<button type="button" id="t">Partes</button>';
  for (const unsafe of [
    '<button id="t">Partes</button>', '<button id="t" type="submit">Partes</button>',
    '<a id="t" href="javascript:void(0)">Partes</a>',
    '<a id="t" href="/pje/Processo/alterar.seam">Partes</a>',
    '<style>#t:before{content:"Salvar"}</style>' + start,
    '<a id="t" href="https://outro.example.test/pje/inicio.seam">Partes</a>',
    '<div id="t" role="button">Partes</div>', '<button type="button" id="t"><span hidden>Assinar</span>Partes</button>',
    '<button type="button" id="t"><i class="fa fa-save"></i>Partes</button>',
    '<button type="button" id="t" aria-label="Protocolar">Partes</button>',
    '<button type="button" id="t" onclick="submit()">Partes</button>',
    '<form onsubmit="assinar()">' + start + '</form>',
    '<div onclick="enviar()">' + start + '</div>', '<a href="#assinar">' + start + '</a>',
    '<input type="password">' + start, '<h1>Assinar documentos</h1>' + start,
    '<input type="file" id="t">', '<label id="t"><input type="checkbox">Sigiloso</label>',
    ...["Assinar documentos", "Protocolar", "Enviar", "Confirmar", "Salvar", "Adicionar", "Excluir"].map(s => start.replace("Partes", s))
  ]) {
    await page.setContent(unsafe);
    await denied("#t");
  }
  assert.equal(await page.evaluate(() => window.released), 1);

  for (const change of ["abort", "invalidate", "replace", "rename"]) {
    await page.setContent(start);
    // A alteração deve ocorrer durante a animação, mesmo se o processo do teste estiver ocupado.
    await page.evaluate(change => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector("[data-audita-cursor]")) return;
        observer.disconnect();
        const button = document.querySelector("button");
        if (change === "abort") window.auditaVisao.controller.abort();
        if (change === "invalidate") window.auditaVisao.valid = () => false;
        if (change === "replace") button.replaceWith(button.cloneNode(true));
        if (change === "rename") button.title = "Salvar";
      });
      observer.observe(document.documentElement, { childList: true });
    }, change);
    assert.deepEqual(await run("button"), { ok: false, reason: "changed" });
    assert.equal(await page.locator("[data-audita-cursor]").count(), 0);
  }
  const author = '<h1>Novo processo</h1><form><fieldset><legend>Polo ativo</legend><label>Nome<input id="nome"></label></fieldset>' +
    '<label>Valor da causa<input id="valor"></label></form>';
  await page.setContent(author);
  await denied("#nome", "fill", "fullName", { mode: "juntada" });
  await denied("#nome", "fill", "caseValue");
  await denied("#nome", "fill", data.fullName);
  await success("#nome", "fill", "fullName");
  await success("#valor", "fill", "caseValue");
  assert.equal(await page.inputValue("#nome"), data.fullName);
  assert.equal(await page.inputValue("#valor"), "123,45");
  await denied("#nome", "fill", "fullName");
  for (const name of ["Polo passivo", "Dados", "Polo ativo</legend><h3>Réu</h3><legend>"]) {
    await page.setContent(author.replace("Polo ativo", name));
    await denied("#nome", "fill", "fullName");
  }
  await page.setContent(author.replace('id="nome"', 'id="nome" name="nomeDoReu"'));
  await denied("#nome", "fill", "fullName");
  await page.setContent(author.replace("Novo processo", "Partes"));
  await denied("#nome", "fill", "fullName");
  await page.setContent('<main style="height:3000px">Teste</main>');
  await success("body", "scrollDown", "", { x: 0, y: 0 });
  assert.ok(await page.evaluate(() => scrollY > 0 && scrollY <= 640));
  await success("body", "scrollUp", "", { x: 0, y: 0 });

  const form = '<h1>Juntar documentos</h1><form onsubmit="window.sent=true;return false"><span id="rotulo">Tipo de documento *</span>' +
    '<select id="tipo" aria-labelledby="rotulo"><option>Selecione</option><option>Petição</option><option>Petição inicial</option></select>' +
    '<fieldset><legend>Sua petição</legend><label><input type="radio" name="via" id="pdf">Arquivo PDF</label>' +
    '<label><input type="radio" name="via" checked>Editor de texto</label><textarea>Rascunho</textarea></fieldset>' +
    '<section><h2>Anexos</h2><table><tr><td>certidao.pdf</td><td><label for="classe">Tipo de documento</label>' +
    '<select id="classe"><option>Selecione</option><option>Documento de Comprovação</option></select></td>' +
    '<td><label>Descrição<input id="desc"></label></td></tr></table></section><button>Assinar documentos</button></form>';
  await page.setContent(form);
  const juntada = { mode: "juntada" };
  await denied("#tipo", "select", "Petição Inicial", juntada);
  await denied("#pdf", "click", "", juntada);
  await success("#tipo", "select", "Petição", juntada);
  await denied("#pdf", "click", "", juntada);
  await page.fill("textarea", "");
  await success("#pdf", "click", "", juntada);
  await denied("#desc", "fill", "attachmentDescription", { ...juntada, data: { ...data, attachmentFilename: "outro.pdf" } });
  await success("#classe", "select", "attachmentType", juntada);
  await success("#desc", "fill", "attachmentDescription", juntada);
  assert.equal(await page.inputValue("#classe"), data.attachmentType);
  assert.equal(await page.inputValue("#desc"), data.attachmentDescription);
  assert.equal(await page.evaluate(() => !!window.sent), false);
  await page.setContent(form.replace("</table>", "<tr><td>certidao.pdf</td></tr></table>"));
  await page.selectOption("#tipo", "Petição");
  await denied("#desc", "fill", "attachmentDescription", juntada);
  await page.setContent(form.replace("Juntar documentos", "Incluir petições e documentos"));
  await success("#tipo", "select", "Petição Inicial");
  await page.goto(origin + ".example.test" + cadastro);
  await page.setContent(author);
  await denied("#nome", "fill", "fullName");
});
