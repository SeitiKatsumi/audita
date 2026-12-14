import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { portalStep, publicTjsp } from "../extensao-advogado/chrome/portal.js";

test("a extensão só age em alvos reversíveis observados no tribunal escolhido", async t => {
  let browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    if (error.message.includes("Executable doesn't exist")) return t.skip("Chromium do Playwright não instalado");
    throw error;
  }
  t.after(() => browser.close());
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
  const start = '<button type="button">Petição inicial</button>';
  const initial = await show(start);
  assert.ok(initial.options.includes("novaInicial"));
  assert.ok((await step({}, origin + ".example.test")).stop);
  assert.ok((await step({ token: initial.token, action: "novaInicial" })).ok);
  assert.equal(await clicked(), "1");

  const replaced = await show(start);
  await page.locator("button").evaluate(button => button.replaceWith(button.cloneNode(true)));
  assert.equal((await step({ token: replaced.token, action: "novaInicial" })).stop, "changed");
  assert.equal(await clicked(), null);

  const author = '<fieldset><legend>Autor</legend><label>Nome completo<input></label></fieldset>';
  const fill = token => step({ token, action: "preencherAutor", values: { fullName: "Exemplo" } });
  const observed = await show(author + '<button type="button">Próxima</button>');
  assert.deepEqual(observed.fields, ["fullName"]);
  assert.ok((await fill(observed.token)).ok);
  assert.equal(await page.inputValue("input"), "Exemplo");
  assert.equal(await clicked(), null);
  const stale = await show(author);
  await page.fill("input", "Editado manualmente");
  assert.ok((await fill(stale.token)).stop);
  assert.equal(await page.inputValue("input"), "Editado manualmente");
  assert.ok((await step()).stop);
  assert.ok((await show('<section><h2>Autor</h2><h2>Réu</h2><label>Nome completo<input></label></section>')).stop);

  for (const unsafe of ['<button type="button">Protocolar</button>', '<button type="button">Assinar</button>',
    '<button type="submit">Petição inicial</button>', '<input type="password">' + start,
    '<a href="https://outro.example.test">Petição inicial</a>',
    '<button type=submit><span role=button>Petição inicial</span></button>']) {
    assert.ok((await show(unsafe)).stop);
    assert.equal(await clicked(), null);
  }

  await page.goto("https://www.tjsp.jus.br/eproc");
  await page.addScriptTag({ content: `window.publicTjsp = ${publicTjsp};` });
  const visit = request => page.evaluate(req => window.publicTjsp(location.origin, req), request);
  await page.setContent(`<a href="${origin}/eproc/">Cível</a><a href="${origin}/eproc/?teste=1">JEC</a>`);
  assert.equal((await visit()).stop, "publicEntry");
  await page.setContent(`<a href="${origin}/eproc/">Cível – Jec</a><a href="https://eproc2g.tjsp.jus.br/">2º grau</a>`);
  const options = await visit();
  assert.deepEqual(options.options, ["acessoPrimeiroGrau", "acessoSegundoGrau"]);
  for (const action of ["acessoSegundoGrau","preencherAutor","protocolar"]) {
    assert.ok((await visit({ action, token: (await visit()).token })).stop);
  }
  const token = (await visit()).token;
  await page.keyboard.press("Tab");
  assert.equal((await visit({ action: "acessoPrimeiroGrau", token })).stop, "changed");
  await visit({ action: "acessoPrimeiroGrau", token: (await visit()).token });
  await page.waitForURL(origin + "/eproc/", { timeout: 3000 });
  assert.equal((await page.evaluate(publicTjsp, origin)).stop, "origin");
});
