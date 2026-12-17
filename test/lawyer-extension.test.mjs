import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { portals } from "../extensao-advogado/chrome/tribunais.js";
import { examples } from "../extensao-advogado/chrome/exemplos.js";
import { portalStep, publicTjsp } from "../extensao-advogado/chrome/portal.js";

async function openBrowser(t) {
  let browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    if (error.message.includes("Executable doesn't exist")) return t.skip("Chromium do Playwright não instalado");
    throw error;
  }
  t.after(() => browser.close());
  return browser;
}

test("o chat separa respostas de ações, informa a pausa e esquece conversas encerradas", async t => {
  const browser = await openBrowser(t);
  if (!browser) return;
  const page = await browser.newPage({ viewport: { width: 280, height: 640 } });
  page.setDefaultTimeout(12000);
  await page.route("**/*", route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!["painel.html","painel.css","painel.js","visao.js","acao-visual.js","observacao.js","portal.js","portal-df.js","circunscricoes.js","exemplos.js","tribunais.js","audita.png"].includes(name)) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL("../extensao-advogado/chrome/" + name, import.meta.url)) });
  });
  await page.addInitScript(() => {
    window.chrome ??= {};
    window.requests = [];
    const event = { addListener() {} };
    window.chrome.runtime = {
      onMessage: event, getURL: name => location.origin + "/" + name,
      async sendNativeMessage(_, data) {
        window.requests.push(data);
        return data.ping ? { ok: true } : { answer: "/simular <b>teste</b>" };
      }
    };
    window.chrome.tabs = {
      onActivated: event, onRemoved: event,
      async create() { return { id: 42 }; },
      async get() { return { active: true, status: "loading" }; }
    };
  });
  await page.goto("https://audita.example.test/painel.html");
  const ask = async text => {
    await page.fill("#prompt", text);
    await page.press("#prompt", "Enter");
  };
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const production = "https://app.auditainteligente.com.br";
  const jobs = [
    { id: "11111111-1111-4111-8111-111111111111", mine: true, status: "claimed", uf: "SP", city: "Campinas", created_at: "2026-12-15" },
    { id: "22222222-2222-4222-8222-222222222222", mine: false, status: "claimed" },
    { id: "33333333-3333-4333-8333-333333333333", mine: true, status: "filed" }
  ];
  let signedIn = false;
  await page.route(production + "/api/advogados/jobs", route => route.fulfill({
    status: signedIn ? 200 : 401, headers: { "Access-Control-Allow-Origin": "https://audita.example.test", "Access-Control-Allow-Credentials": "true" },
    json: signedIn ? { jobs, user: { role: "lawyer" } } : {}
  }));
  await page.click("#petitions");
  await page.waitForSelector("#signin");
  assert.equal(await page.inputValue("#server"), production);
  assert.equal(await page.getAttribute("#signin", "href"), production + "/#advogados");
  assert.equal(await page.locator("#examples article").count(), 27);
  const destinations = await page.locator("#examples a").evaluateAll(links => links.map(a => a.href));
  assert.equal(destinations.length, 26);
  assert.deepEqual(destinations.slice(0, 2),
    ["https://pje.tjmg.jus.br/pje/login.seam", "https://pje.tjdft.jus.br/pje/login.seam"]);
  assert.equal(new Set(examples.map(j => j.id)).size, 27);
  assert.deepEqual(examples.map(j => j.uf).sort(), Object.keys(portals).sort());
  for (const job of examples) {
    await page.selectOption("#sampleUF", job.uf);
    const sample = page.locator("#examples article");
    assert.equal(await sample.count(), 1);
    await sample.locator("summary").click();
    const content = await sample.innerText();
    for (const expected of [job.id, job.city, job.fullName, job.title, "TESTE · NÃO PROTOCOLAR", job.caseValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })])
      assert.ok(content.includes(expected), job.uf + " · " + expected);
    assert.equal(await sample.locator("button.primary").innerText(), "Simular");
    assert.equal(await page.locator("#cards article").count(), 0);
    if (job.uf !== "SP") {
      const href = await sample.locator("a").getAttribute("href");
      assert.ok(Object.values(portals[job.uf]).includes(href));
      assert.ok(new URL(href).hostname.endsWith(".jus.br"));
      assert.equal(new URL(href).protocol, "https:");
    }
  }
  await page.selectOption("#sampleUF", "");
  signedIn = true;
  await page.click("#refresh");
  await page.waitForSelector("#cards article");
  assert.equal(await page.locator("#cards article").count(), 1);
  assert.equal(await page.innerText("#count"), "1");
  assert.equal(await page.locator("#examples article").count(), 27);
  Object.assign(jobs[0], { uf: "DF", city: "Brasília", sources: ["Arquivo fictício.pdf"] });
  await page.route(production + "/api/advogados/jobs/" + jobs[0].id + "/filing-fields", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "https://audita.example.test", "Access-Control-Allow-Credentials": "true" },
    json: { fields: { uf: "DF", district: "Fercal", fullName: "Autora fictícia" } }
  }));
  await page.click("#refresh");
  await page.getByText("Iniciar no PJe").click();
  await page.waitForSelector("#dfGuide");
  await page.selectOption("#dfStep", "1");
  await page.getByText(/Circunscrição sugerida.*Sobradinho/).waitFor();
  await page.click("#dfDocs summary");
  await page.click("#dfData");
  await page.locator("#dfValues").getByText("Autora fictícia", { exact: true }).waitFor();
  assert.equal(await page.locator("#dfLinks a").count(), 3);
  assert.equal(await page.locator("#dfLinks a[href*=agreement]").count(), 0);
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  await page.click("#new");
  assert.equal(await page.locator("#dfValues dd,#dfLinks a").count(), 0);
  await ask("/pje");
  await page.click("#dfExisting");
  assert.equal(await page.locator("#dfStep option").count(), 9);
  assert.ok(await page.locator("#dfDocs").isHidden());
  await page.selectOption("#dfStep", "2");
  await page.getByText("Selecionar “Petição”").click();
  assert.equal(await page.innerText("#phase"), "Vincule a aba");
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  await page.click("#new");
  await ask("Como abrir o simulador?");
  assert.equal(await page.locator(".answer p").innerText(), "/simular <b>teste</b>");
  assert.equal(await page.locator(".answer b").count(), 0);
  assert.equal(await page.locator("#session").isVisible(), false);
  await ask("/simular");
  await page.click("#pause");
  await page.click("#plus");
  await page.click("#explain");
  const requests = await page.evaluate(() => window.requests);
  assert.equal(requests.length, 3);
  assert.equal(requests[1].ping, true);
  assert.deepEqual(requests[2].context, { mode: "simulador", stage: "paused", activity: "manual", steps: [] });
  assert.deepEqual(requests[2].chat.map(m => m.role), ["user","assistant","user"]);
  await page.click("#new");
  assert.equal(await page.locator(".answer").count(), 0);
  await ask("Nova pergunta");
  assert.equal(await page.evaluate(() => window.requests.at(-1).chat.length), 1);
});

test("a extensão só age em alvos reversíveis observados no tribunal escolhido", async t => {
  const browser = await openBrowser(t);
  if (!browser) return;
  const origin = "https://eproc1g.tjsp.jus.br";
  const page = await browser.newPage({ serviceWorkers: "block" });
  await page.context().route("**/*", route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(origin);
  await page.addScriptTag({ content: `window.portalStep = ${portalStep};` });
  const step = (request = {}, target = origin) => page.evaluate(
    ([url, req]) => window.portalStep(url, req), [target, request]);
  const show = async html => {
    await page.setContent(`<form onsubmit="return false" onclick="this.dataset.clicked='1'">${html}</form>`);
    return step();
  };
  const clicked = () => page.locator("form").getAttribute("data-clicked");
  const cursor = page.locator("[data-audita-cursor]");
  const start = '<button type="button">Petição inicial</button>';
  const initial = await show('<div style="height:130vh"></div>' + start);
  assert.ok(initial.options.includes("novaInicial"));
  assert.ok((await step({}, origin + ".example.test")).stop);
  assert.ok((await step({ token: initial.token, action: "novaInicial", preview: true })).ok);
  assert.ok(await cursor.isVisible());
  assert.equal(await cursor.evaluate(el => getComputedStyle(el).pointerEvents), "none");
  assert.ok(await page.evaluate(() => scrollY > 0));
  await page.mouse.move(20, 50);
  assert.equal(await clicked(), null);
  assert.ok((await step({ token: initial.token, action: "novaInicial" })).ok);
  assert.equal(await clicked(), "1");

  const replaced = await show(start);
  await page.locator("button").evaluate(button => button.replaceWith(button.cloneNode(true)));
  assert.equal((await step({ token: replaced.token, action: "novaInicial" })).stop, "changed");
  assert.equal(await clicked(), null);

  const moved = { token: (await show(start)).token, action: "novaInicial" };
  assert.ok((await step({ ...moved, preview: true })).ok);
  await page.locator("button").evaluate(button => { button.style.marginLeft = "80px"; });
  assert.equal((await step(moved)).stop, "changed");
  assert.equal(await clicked(), null);

  const author = '<fieldset><legend>Autor</legend><label>Nome completo<input></label></fieldset>';
  const fill = token => step({ token, action: "preencherAutor", values: { fullName: "Exemplo" } });
  const observed = await show(author + '<button type="button">Próxima</button>');
  assert.deepEqual(observed.fields, ["fullName"]);
  assert.ok((await step({ token: observed.token, action: "preencherAutor", preview: true, keys: ["fullName"] })).ok);
  assert.equal(await page.inputValue("input"), "");
  assert.ok((await fill(observed.token)).ok);
  assert.equal(await page.inputValue("input"), "Exemplo");
  assert.equal(await clicked(), null);
  const stale = await show(author);
  await page.fill("input", "Editado manualmente");
  assert.ok((await fill(stale.token)).stop);
  assert.equal(await page.inputValue("input"), "Editado manualmente");
  assert.ok((await step()).stop);
  assert.ok((await show('<section><h2>Autor</h2><h2>Réu</h2><label>Nome completo<input></label></section>')).stop);

  const multiple = await show(author.replace("</fieldset>", "<label>Cidade<input></label></fieldset>"));
  const pending = step({ token: multiple.token, action: "preencherAutor", values: { fullName: "Exemplo", city: "Campinas" } });
  await page.waitForFunction(() => document.querySelector("input").value === "Exemplo", null, { timeout: 3000 });
  await page.mouse.click(70, 150);
  assert.ok((await pending).stop);
  assert.equal(await page.locator("input").last().inputValue(), "");
  assert.equal(await cursor.count(), 0);

  const abortable = await show(start);
  const preview = step({ token: abortable.token, action: "novaInicial", preview: true });
  await cursor.waitFor({ state: "visible", timeout: 3000 });
  assert.ok((await step({ token: abortable.token, cancel: true })).ok);
  assert.ok((await preview).stop);
  assert.equal(await clicked(), null);
  assert.equal(await cursor.count(), 0);

  for (const unsafe of ['<button type="button">Protocolar</button>', '<button type="button">Assinar</button>',
    '<button type="submit">Petição inicial</button>', '<input type="password">' + start,
    '<a href="https://outro.example.test">Petição inicial</a>',
    '<button type=submit><span role=button>Petição inicial</span></button>']) {
    assert.ok((await show(unsafe)).stop);
    assert.equal(await clicked(), null);
  }

  const pje = "https://pje.tjdft.jus.br";
  await page.goto(pje + "/pje/Processo/cadastro.seam");
  await page.addScriptTag({ content: `window.portalStep = ${portalStep};` });
  const request = () => page.evaluate(() => window.portalStep(location.origin, { inicialDF: true }));
  const tabs = '<nav><a>Assuntos</a><a>Partes</a><a>Características</a><a role="tab" aria-selected="false">Protocolar inicial</a></nav>';
  const partes = '<fieldset><legend>Polo ativo</legend><label>Nome<input></label></fieldset>' +
    '<fieldset><legend>Polo passivo</legend><label>Nome<input></label></fieldset><label>Valor da causa<input></label>';
  await page.setContent(tabs + partes);
  assert.deepEqual((await request()).fields, ["fullName", "caseValue"]);
  await page.setContent(tabs.replace("false", "true") + partes);
  assert.equal((await request()).stop, "review");
  await page.setContent(partes);
  assert.ok((await request()).stop);
  await page.goto(pje + "/pje/Processo/ConsultaProcesso/Detalhe/listProcessoCompletoAdvogado.seam");
  await page.addScriptTag({ content: `window.portalStep = ${portalStep};` });
  await page.setContent(tabs + partes);
  assert.equal((await request()).stop, "origin");

  await page.goto("https://www.tjsp.jus.br/eproc");
  await page.addScriptTag({ content: `window.portalStep = ${portalStep};window.publicTjsp = ${publicTjsp};` });
  const visit = request => page.evaluate(req => window.publicTjsp(location.origin, req), request);
  await page.setContent(`<a href="${origin}/eproc/">Cível</a><a href="${origin}/eproc/?teste=1">JEC</a>`);
  assert.equal((await visit()).stop, "publicEntry");
  await page.setContent(`<a href="${origin}/eproc/" hidden>Jec</a><a href="${origin}/eproc/">Cível – Jec</a><a href="https://eproc2g.tjsp.jus.br/">2º grau</a>`);
  const options = await visit();
  assert.deepEqual(options.options, ["acessoPrimeiroGrau", "acessoSegundoGrau"]);
  for (const action of ["acessoSegundoGrau","preencherAutor","protocolar"]) {
    assert.ok((await visit({ action, token: (await visit()).token })).stop);
  }
  const token = (await visit()).token;
  await page.keyboard.press("Tab");
  assert.equal((await visit({ action: "acessoPrimeiroGrau", token })).stop, "changed");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setContent(`<div class="js-1-grau-titulo"><a>1º Grau</a>
    <ul hidden><li><a href="${origin}/eproc/">Cível – Jec</a></li></ul></div>`);
  await page.locator("a").first().evaluate(toggle => toggle.addEventListener("click", () => {
    toggle.nextElementSibling.hidden = false;
  }));
  const access = { action: "acessoPrimeiroGrau", token: (await visit()).token };
  assert.ok((await visit({ ...access, preview: true })).ok);
  assert.ok(await page.locator("ul").isVisible());
  assert.equal(page.url(), "https://www.tjsp.jus.br/eproc");
  assert.ok(await cursor.isVisible());
  assert.equal(await cursor.evaluate(el => el.getAnimations().length), 0);
  await visit(access);
  await page.waitForURL(origin + "/eproc/", { timeout: 3000 });
  assert.equal((await page.evaluate(publicTjsp, origin)).stop, "origin");
});
