import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { portals } from "../extensao-advogado/chrome/tribunais.js";
import { portalStep } from "../extensao-advogado/chrome/portal.js";
import { readFile, readdir } from "node:fs/promises";

test("o pacote do advogado tem somente os fluxos reais e a origem online da Audita", async () => {
  const folder = new URL("../extensao-advogado/chrome/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", folder)));
  assert.deepEqual(manifest.host_permissions, ["https://app.auditainteligente.com.br/*"]);
  const courts = [...new Set(Object.values(portals).flatMap(uf=>Object.values(uf)).map(url=>new URL(url).origin+"/*"))];
  assert.deepEqual([...manifest.optional_host_permissions].sort(), courts.sort());
  const files = await readdir(folder);
  assert.ok(!files.some(name => /simulador|treino|exemplos|peticao-teste/i.test(name)));
  for (const name of [...files.filter(n=>/\.(?:html|js|css)$/.test(n)), "../ponte/host.mjs"]) {
    const content = await readFile(new URL(name, folder), "utf8");
    assert.doesNotMatch(content,/simulador|petição fictícia|\/simular|treino-df|(?<!plano )\bpiloto\b|roteiro manual|publicTjsp|localhost/i);
  }
});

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

test("o painel do advogado separa os serviços e liga apenas petições próprias em aberto ao agente", async t => {
  const browser = await openBrowser(t);
  if (!browser) return;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(7000);
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const panel = html.slice(html.indexOf('<section id="advogados"'), html.indexOf('<nav class="service-return'));
  let role = "lawyer";
  const jobs = [
    { id: "12345678-1234-4123-8123-123456789abc", mine: true, status: "claimed", uf: "DF", module_label: "Dívidas Bancárias Abusivas" },
    { id: "22222222-1234-4123-8123-123456789abc", mine: true, status: "claimed", uf: "SP" },
    { id: "33333333-1234-4123-8123-123456789abc", mine: true, status: "filed" },
    { id: "44444444-1234-4123-8123-123456789abc", mine: false, status: "queued" },
  ];
  await page.route("**/*", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType:"text/html", body:
      '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/advogados.css">' + panel +
      '<script type="module" src="/advogados.js"></script>' });
    if (["/advogados.css","/advogados.js","/pis-pasep-panel.js"].includes(path))
      return route.fulfill({ path: fileURLToPath(new URL(".." + path, import.meta.url)) });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: 1, role } } });
    if (path === "/api/advogados/jobs") return route.fulfill({ json: { jobs } });
    return route.fulfill({ json: { enabled: false, chats: [] } });
  });
  const guide = "https://painel.test/?aba=extensao#advogados";
  await page.goto(guide);
  await page.locator("#lawyer-petitions").waitFor();
  assert.match(await page.textContent("#lawyer-petition-status"), /2 petições/);
  assert.equal(await page.getAttribute("#lawyer-extension a[download]", "href"), "/api/advogados/extensao");
  await page.click("#lawyer-petitions");
  const rows = page.locator("#lawyer-caseRows tr");
  assert.equal(await rows.count(), 2);
  await page.selectOption("#lawyer-service", "itau");
  assert.match(await rows.innerText(), /Itaú/);
  await page.selectOption("#lawyer-service", "bank_debt");
  await page.fill("#lawyer-search", "bancárias");
  assert.match(await rows.innerText(), /Dívidas Bancárias Abusivas/);
  await rows.locator("button").click();
  assert.match(await page.innerText("#lawyer-details"), /#12345678[\s\S]+Iniciar no PJe/);
  assert.equal(await page.locator(".lawyer-filing-link a").first().evaluate(a => a.href), guide);
  assert.equal(await page.locator(".lawyer-filing-link a").last().getAttribute("href"), portals.DF.pje);
  await page.click("#lawyer-closeDetails");
  await page.fill("#lawyer-search", "");
  await page.selectOption("#lawyer-service", "petitions");
  await page.click('[data-filter="closed"]');
  await rows.locator("button").click();
  assert.equal(await page.locator(".lawyer-filing-link, form.protocol").count(), 0);
  role = "super_admin";
  await page.reload();
  await page.locator("#lawyer-petition-status").filter({hasText:"perfil de advogado"}).waitFor();
  assert.equal(await page.isVisible("#lawyer-petitions"), false);
});

async function openExtension(t) {
  const browser = await openBrowser(t);
  if (!browser) return;
  const page = await browser.newPage({ viewport: { width: 280, height: 640 } });
  page.setDefaultTimeout(12000);
  await page.route("**/*", route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!["painel.html","painel.css","painel.js","visao.js","acao-visual.js","observacao.js","portal.js","portal-df.js","circunscricoes.js","tribunais.js","audita.png"].includes(name)) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL("../extensao-advogado/chrome/" + name, import.meta.url)) });
  });
  await page.addInitScript(() => {
    window.chrome ??= {};
    window.requests = [];
    window.opened = [];
    window.active = { id:12, status:"complete", url:"chrome-extension://antiga/simulador.html" };
    window.chrome.permissions = { request:async()=>true, contains:async()=>true };
    const event = { addListener() {} };
    window.chrome.runtime = {
      getManifest: () => ({ version:"0.9.0" }),
      onMessage: { addListener(fn) { window.signalAgent=fn; } },
      async sendNativeMessage(_, data) {
        window.requests.push(data);
        if (data.remove) return {removed:true};
        if (data.apiKey || data.verify) return {ok:true, visual:true, version:"0.9.0"};
        if (data.ping) return window.bridge || { ok:true, visual:true, version:"0.9.0" };
        return { answer:"/pje <b>teste</b>" };
      }
    };
    window.chrome.tabs = {
      onActivated: event, onRemoved: event, onUpdated:event,
      async create(opts) {
        window.opened.push(opts.url);
        window.active = { id:42, active:true, status:"complete", url:opts.url };
        return window.active;
      },
      async query() { return [window.active]; },
      async get() { return { active:true, status:"loading" }; }
    };
    window.chrome.windows = { get:async()=>({focused:true}) };
    window.chrome.scripting = { executeScript:async opts=>{
      window.observed = opts.target.tabId;
      return [{documentId:"abc",result:{reason:"files"}}];
    } };
  });
  await page.goto("https://audita.example.test/painel.html");
  return page;
}

test("cartão exige a petição e a mesma revisão ao iniciar e ao retomar o agente", async t => {
  const page = await openExtension(t);
  if (!page) return;
  const job = { id:"11111111-1111-4111-8111-111111111111", mine:true, status:"claimed", uf:"DF",
    created_at:"2026-12-21", module_label:"Cobranças indevidas · Cartão", card_summary:{}, card_petition:null };
  const api = "https://app.auditainteligente.com.br/api/advogados/jobs";
  const docs = api + "/" + job.id + "/documents/";
  await page.route(api, route => route.fulfill({
    headers: { "Access-Control-Allow-Origin":"https://audita.example.test", "Access-Control-Allow-Credentials":"true" },
    json: { jobs:[job], user:{role:"lawyer"} }
  }));
  await page.click("#petitions");
  const pending = page.getByText("Laudo e anexos (sem petição) ↓");
  assert.equal(await pending.getAttribute("href"), docs + "audit");
  assert.equal(await page.locator("#cards button").isDisabled(), true);
  assert.equal(await page.locator("#cards .note a").getAttribute("href"), "https://app.auditainteligente.com.br/#advogados");
  assert.equal(await page.locator("#cards [href$='/petition'], #cards [href$='/report']").count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  job.card_petition = { revision:1, caseValue:123.45 };
  await page.click("#refresh");
  assert.equal(await page.getByText("PDF completo ↓").getAttribute("href"), docs + "report");
  assert.equal(await page.getByText("Petição original ↓").getAttribute("href"), docs + "petition");
  assert.equal(await page.locator("#cards button").isEnabled(), true);
  job.card_petition.revision++;
  await page.click("#cards button");
  const refreshNotice = page.locator(".answer p").filter({ hasText:/atualize Minhas petições/ });
  await refreshNotice.waitFor();
  assert.deepEqual(await page.evaluate(() => window.opened), []);
  assert.ok(await page.locator("#resume").isHidden());
  await page.click("#new");
  await page.click("#petitions");
  await page.click("#cards button");
  await page.waitForSelector("#dfCase");
  assert.equal(await page.locator("#dfLinks [href$='/petition']").getAttribute("href"), docs + "petition");
  assert.deepEqual(await page.evaluate(() => window.opened), [portals.DF.pje]);
  job.card_petition = null;
  await page.click("#resume");
  await refreshNotice.waitFor();
  assert.equal(await page.locator("#dfLinks a").count(), 0);
  assert.ok(await page.locator("#resume").isHidden());
  assert.equal(await page.evaluate(() => window.requests.filter(r => !r.ping).length), 0);

  // A escolha de outro sistema também não pode liberar um cartão pendente.
  await page.click("#new");
  job.uf = "MG";
  await page.click("#petitions");
  await pending.waitFor();
  assert.ok(await page.locator("#cards select").isHidden());
  assert.ok(await page.locator("#cards button").isDisabled());
  job.card_petition = { revision:3, caseValue:456.78 };
  await page.click("#refresh");
  await page.selectOption("#cards select", "eproc");
  job.card_petition.revision++;
  await page.click("#cards button");
  await refreshNotice.waitFor();
  assert.deepEqual(await page.evaluate(() => window.opened), [portals.DF.pje]);
});

test("o chat separa respostas de ações, informa a pausa e esquece conversas encerradas", async t => {
  const page = await openExtension(t);
  if (!page) return;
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
  assert.equal(await page.getAttribute("#signin", "href"), production + "/#advogados");
  signedIn = true;
  await page.click("#refresh");
  await page.waitForSelector("#cards article");
  assert.equal(await page.locator("#cards article").count(), 1);
  assert.equal(await page.innerText("#count"), "1");
  Object.assign(jobs[0], { uf: "DF", city: "Brasília", sources: ["Arquivo fictício.pdf"] });
  await page.route(production + "/api/advogados/jobs/" + jobs[0].id + "/filing-fields", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "https://audita.example.test", "Access-Control-Allow-Credentials": "true" },
    json: { fields: { uf: "DF", district: "Fercal", fullName: "Autora fictícia" } }
  }));
  await page.click("#refresh");
  await page.getByText("Iniciar no PJe").click();
  await page.waitForSelector("#dfCase");
  assert.deepEqual(await page.evaluate(()=>window.opened),[portals.DF.pje]);
  assert.equal(await page.locator("#samples,#dfStep,#dfPractice,#practice,#public,#server").count(),0);
  assert.ok(await page.locator("#resume").isVisible());
  await page.click("#dfDocs summary");
  await page.click("#dfData");
  await page.locator("#dfValues").getByText("Autora fictícia", { exact: true }).waitFor();
  assert.match(await page.innerText("#district"),/Sobradinho/);
  assert.equal(await page.locator("#dfLinks a").count(), 3);
  assert.equal(await page.locator("#dfLinks a[href*=agreement]").count(), 0);
  assert.equal(await page.evaluate(() => window.requests.filter(r => !r.ping).length), 0);
  await page.click("#new");
  assert.equal(await page.locator("#dfValues dd,#dfLinks a").count(), 0);
  await ask("/pje");
  await page.locator("#dfStart [data-trigger=dfExisting]").click();
  await page.waitForSelector("#resume");
  assert.equal(await page.evaluate(()=>window.opened.length),1);
  assert.ok(await page.locator("#dfDocs").isHidden());
  await page.evaluate(() => {
    window.active = {id:55, status:"complete",windowId:1,url:"https://pje.tjdft.jus.br/pje/Processo/autos.seam"};
    window.signalAgent({visaoAutorizada:55},{});
  });
  await page.getByText(/Revise e anexe/).first().waitFor();
  assert.equal(await page.evaluate(()=>window.observed),55);
  await page.click("#new");
  await ask("Como acesso minhas petições?");
  assert.equal(await page.locator(".answer p").innerText(), "/pje <b>teste</b>");
  assert.equal(await page.locator(".answer b").count(), 0);
  assert.equal(await page.locator("#session").isVisible(), false);
  await page.evaluate(()=>{ window.bridge={ok:true, visual:true, version:"0.8.1"}; });
  await page.click("#engine");
  await page.getByText(/1-INSTALAR-AUDITA\.cmd/).first().waitFor({ timeout:3000 });
  await page.evaluate(()=>{ window.bridge={error:"api_required"}; });
  await page.click("#engine");
  await page.waitForSelector("#apiDialog");
  assert.equal(await page.locator("#apiKey").getAttribute("type"),"password");
  assert.equal(await page.locator("#apiRemove").isVisible(),false);
  await page.fill("#apiKey","sk-" + "x".repeat(25));
  await page.click("#apiSave");
  await page.getByText(/Chave salva/).waitFor({timeout:3000});
  assert.equal(await page.inputValue("#apiKey"),"");
  assert.equal(await page.evaluate(()=>window.requests.at(-1).provider),"openai");
  await page.click("#apiVerify");
  await page.getByText(/Acesso ao modelo confirmado/).waitFor({timeout:3000});
  page.once("dialog",dialog=>dialog.accept());
  await page.click("#apiRemove");
  await page.getByText(/Chave removida/).waitFor({timeout:3000});
  await page.click("#apiClose");
  await page.click("#plus");
  await page.click('[data-trigger="df"]');
  await page.locator("#dfStart [data-trigger=dfOwn]").click();
  await page.waitForSelector("#resume");
  assert.match(await page.innerText("#detail"), /Configurar API/);
  assert.equal(await page.evaluate(()=>window.opened.length),1);
  await page.click("#plus");
  await page.click("#explain");
  await page.waitForFunction(()=>window.requests.filter(r=>r.chat).length===2);
  const last = await page.evaluate(() => window.requests.at(-1));
  assert.equal(last.context.stage,"paused");
  assert.deepEqual(last.chat.map(m=>m.role), ["user","assistant","user"]);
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

});
