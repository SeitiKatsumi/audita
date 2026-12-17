import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

test("a visão protege a captura e revê o documento e o acesso entre a decisão e a ação", async t => {
  const browser = await chromium.launch().catch(error => {
    if (error.message.includes("Executable doesn't exist")) return t.skip("Chromium do Playwright não instalado");
    throw error;
  });
  if (!browser) return;
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 500 }, serviceWorkers: "block" });
  const url = "https://pje.tjdft.jus.br/pje/Processo/cadastrar.seam";
  await page.context().route("**/*", route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().url() === url) return route.fulfill({ contentType: "text/html; charset=utf-8", body:
      '<main style="padding:40px"><input value="Pessoa fictícia" style="background:red">' +
      '<p><span>Petição.pdf</span></p><button type="button" id="abrir">Partes</button>' +
      '<button type="button" id="fim">Protocolar</button></main>' });
    if (!["/visao.js", "/observacao.js", "/acao-visual.js"].includes(path)) return route.abort();
    return route.fulfill({ contentType: "text/javascript", path: fileURLToPath(new URL("../extensao-advogado/chrome" + path, import.meta.url)) });
  });
  await page.goto(url);
  const capture = async () => "data:image/png;base64," + (await page.screenshot({ caret: "initial" })).toString("base64");
  const stale = await capture();
  await page.exposeFunction("capture", capture);
  const result = await page.evaluate(async stale => {
    const { navegarComVisao } = await import("/visao.js");
    const clicks = [];
    document.addEventListener("click", e => {
      clicks.push(e.target.id);
      e.target.textContent = "Dados iniciais";
    });
    const reasons = [], masks = [], counts = [];
    for (const scenario of ["SSO", "sem permissão", "sem URL", "sem marca", "tela alterada", "acesso revogado", "ação proibida", "permitida", "sessão expirada"]) {
      let authorized = true, calls = 0;
      const url = scenario === "SSO" ? "https://sso.cloud.pje.jus.br/conta" : scenario === "sem URL" ? undefined : location.href;
      Object.assign(window.chrome ??= {}, {
        tabs: { query: () => [{ id: 1, url, status: "complete" }],
          captureVisibleTab: scenario === "sem marca" ? async () => stale : window.capture },
        windows: { get: () => ({ focused: true }) },
        scripting: { executeScript: async ({ func, args }) => {
          if (scenario === "sem permissão") throw new Error("Cannot access contents of the page");
          return [{ documentId: "doc", result: await func(...args) }];
        } }
      });
      const outcome = await navegarComVisao({
        tabId: 1, mode: "inicial", data: { attachmentFilename: "reservado-teste.pdf" },
        signal: new AbortController().signal, authorized: () => authorized, notify() {}, preview: () => true,
        async decide({ image, history }) {
          calls++;
          if (history.length) return { action: "review", x: 0, y: 0, value: "" };
          const img = new Image();
          img.src = image;
          await img.decode();
          const ctx = new OffscreenCanvas(img.width, img.height).getContext("2d");
          ctx.drawImage(img, 0, 0);
          const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
          const sample = selector => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return pixel(r.left + r.width / 2, r.top + r.height / 2);
          };
          masks.push([pixel(6, 5), sample("input"), sample("span")]);
          const r = document.querySelector(scenario === "ação proibida" ? "#fim" : "#abrir").getBoundingClientRect();
          if (scenario === "tela alterada") document.querySelector("main").append("Alteração");
          if (scenario === "acesso revogado") authorized = false;
          if (scenario === "sessão expirada") document.querySelector("main").insertAdjacentHTML("beforeend", "<h1>Sessão expirada</h1>");
          return { action: "click", x: Math.round(1000 * (r.left + r.width / 2) / innerWidth),
            y: Math.round(1000 * (r.top + r.height / 2) / innerHeight), value: "" };
        }
      }).catch(e => e.reason);
      reasons.push(outcome);
      counts.push(calls);
    }
    return { reasons, counts, masks, clicks, active: !!window.auditaVisao };
  }, stale);
  assert.deepEqual(result.reasons, ["login", "permission", "permission", "changed", "changed", "access", "blocked", "review", "login"]);
  assert.deepEqual(result.counts, [0, 0, 0, 0, 1, 1, 1, 2, 1]);
  assert.deepEqual(result.clicks, ["abrir"]);
  assert.equal(result.active, false);
  for (const pixels of result.masks) assert.deepEqual(pixels, [[237, 242, 245], [218, 226, 232], [218, 226, 232]]);
});
