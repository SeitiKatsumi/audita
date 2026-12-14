// O teste público só pode abrir o link oficial de 1º grau, sem parâmetros.
export function publicTjsp(origin, request = {}) {
  if (origin !== "https://www.tjsp.jus.br" || location.origin !== origin ||
      !/^\/eproc\/?$/i.test(location.pathname) || document.hidden || window !== window.top) return { stop: "origin" };
  const url = "https://eproc1g.tjsp.jus.br/eproc/";
  const entry = [...document.links].find(a => a.href === url && /\bjec\b/i.test(a.textContent));
  if (!entry) return { stop: "publicEntry" };
  const before = globalThis.auditaPublic;
  before?.controller.abort();
  delete globalThis.auditaPublic;
  if (request.action) {
    if (request.action !== "acessoPrimeiroGrau" || before?.entry !== entry || before.token !== request.token) return { stop: "changed" };
    location.assign(url);
    return { ok: true };
  }
  const token = crypto.randomUUID();
  const controller = new AbortController();
  globalThis.auditaPublic = { token, entry, controller };
  for (const event of ["pointerdown","keydown","visibilitychange","pagehide"]) {
    window.addEventListener(event, () => {
      controller.abort();
      delete globalThis.auditaPublic;
      if (globalThis.chrome?.runtime?.id) chrome.runtime.sendMessage({ interrupted: token }).catch(() => {});
    }, { capture: true, signal: controller.signal });
  }
  const options = ["acessoPrimeiroGrau"];
  if ([...document.links].some(a => a.hostname === "eproc2g.tjsp.jus.br")) options.push("acessoSegundoGrau");
  return { options, token };
}

// Executada no mundo isolado do Chrome. Não lê o conteúdo dos campos para o modelo.
export function portalStep(origin, request = {}) {
  const stop = stop => ({ stop });
  const local = location.protocol === "chrome-extension:" && location.href === chrome.runtime.getURL("simulador.html");
  if (location.origin !== origin || (!local && !origin.startsWith("https://")) || window.top !== window) return stop("origin");
  if (document.hidden) return stop("inactive");
  const clean = text => (text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim().replace(/[:*\s]+$/, "");
  const visible = el => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    && el.getClientRects().length && !el.closest('[inert],[aria-hidden="true"]');
  const all = selector => [...document.querySelectorAll(selector)].filter(visible);
  const label = el => clean(el.labels?.[0]?.innerText || el.getAttribute("aria-label") || el.placeholder);
  const controls = all('input,textarea,select');
  const buttons = all('a,button,[role="button"],[role="menuitem"],input[type="button"],input[type="submit"]');
  const title = el => clean(el.innerText || el.getAttribute("aria-label") || (el.tagName === "INPUT" ? el.value : el.title));
  const headingSelector = "h1,h2,h3,h4,h5,h6,legend,[role=heading]";
  const headings = all(headingSelector).map(title);
  if (all('input[type=password],input[autocomplete="one-time-code"],iframe[src*="captcha" i],[class*="captcha" i],img[src*="captcha" i]').length ||
      [...headings,...controls.map(label),...buttons.map(title)].some(s => /^(entrar|login|gov\.br|acessar com|autenticacao|certificado digital|captcha|codigo de (acesso|verificacao|seguranca)|token|senha)\b/.test(s))) return stop("login");
  const sensitive = /\b(protocolar|ajuizar|distribuir|confirmar|assinar|assinatura|finalizar|peticionar|enviar|pagamento|pagar|transmitir|concluir|excluir|remover|cancelar protocolo)\b/;
  if ([...headings,...buttons.map(title)].some(s => sensitive.test(s))) return stop("review");
  if (controls.some(el => el.type === "file")) return stop("files");

  const actions = new Map();
  const names = {
    menuProcesso: ["processo","processos"],
    menuPeticionamento: ["peticionamento","peticionamento eletronico","peticoes"],
    novaInicial: ["peticao inicial","peticionamento inicial","peticao inicial de 1o grau","peticionamento inicial de 1o grau"],
    novoProcesso: ["novo processo","cadastrar novo processo","novo processo civel"],
    dadosProcesso: ["dados do processo","dados iniciais"],
    autores: ["autores","parte autora","polo ativo","adicionar autor","incluir autor"],
    documentos: ["documentos","anexos"],
    proxima: ["proxima","proximo","proxima etapa","avancar"]
  };
  const disabled = el => el.matches(':disabled,[aria-disabled=true],[readonly]');
  for (const el of buttons) {
    if (el.parentElement?.closest('a,button,label,[role="button"],[role="menuitem"]') || el.matches("label")) continue;
    if (disabled(el) || el.type === "submit" || el.type === "reset" || el.hasAttribute("download") ||
        el.hasAttribute("formaction") || (el.target && el.target !== "_self")) continue;
    const text = title(el);
    const key = Object.keys(names).find(key => names[key].includes(text));
    if (!key) continue;
    if (el.hasAttribute("href")) {
      let url;
      try { url = new URL(el.getAttribute("href"), document.baseURI); } catch { continue; }
      if (url.origin !== origin || url.protocol !== "https:" || url.username || url.password) continue;
    }
    const attributes = ["href","onclick","name","id","title","aria-label"].map(name => el.getAttribute(name) || "").join(" ");
    if (/protocol|ajuiz|distribuir|confirm|assin|finaliz|enviar|submit|transmit|pagar|exclu|remov|delet|concluir/.test(clean(attributes))) continue;
    actions.set(key, actions.has(key) ? null : { el, attributes });
  }
  const fieldNames = {
    fullName: ["nome","nome completo","nome do autor","nome da parte autora"],
    document: ["cpf","cpf do autor"], email: ["e-mail","email","e-mail do autor"],
    phone: ["telefone","celular","telefone celular"], postalCode: ["cep"],
    street: ["logradouro","rua"], addressNumber: ["numero","numero do endereco"],
    addressComplement: ["complemento"], district: ["bairro"], city: ["cidade","municipio"],
    uf: ["uf"], caseValue: ["valor da causa","valor da causa (r$)"]
  };
  const author = /^(?:dados (?:do|da) )?(?:autor(?:es)?|requerente|parte autora|polo ativo|demandante)$/;
  const inputs = new Map();
  for (const el of controls) {
    if (disabled(el) || !["text","tel","email","number","select-one"].includes(el.type) || el.value.trim()) continue;
    const text = label(el);
    const key = Object.keys(fieldNames).find(key => fieldNames[key].includes(text));
    if (!key) continue;
    const section = el.closest('fieldset,section,[role="group"]');
    if (key !== "caseValue") {
      const scope = section ? [clean(section.getAttribute("aria-label")), ...[...section.querySelectorAll(headingSelector)].filter(visible).map(title)] : headings;
      if (scope.some(h => /\b(reus?|res?|passivo|requerid[ao]s?|advogad[ao]s?|demandad[ao]s?|representante|procurador)\b/.test(h))) continue;
      if (!scope.some(h => author.test(h)) && !/ do autor$| da parte autora$/.test(text)) continue;
    }
    if (el.type === "select-one" && key !== "uf") continue;
    inputs.set(key, inputs.has(key) ? null : el);
  }
  const fields = [...inputs.keys()].filter(k => inputs.get(k));
  const options = [...actions.keys()].filter(k => actions.get(k));
  if (fields.some(k => k !== "caseValue")) options.push("preencherAutor");
  if (fields.includes("caseValue")) options.push("preencherValor");
  const required = controls.some(el => !disabled(el) && (el.matches(":invalid") || (el.getAttribute("aria-required") === "true" && !el.value)));
  if (required && !fields.length) return stop("required");
  const before = globalThis.auditaObservation;
  if (!request.action) {
    before?.controller.abort();
    delete globalThis.auditaObservation;
    if (!options.length) return stop("unknown");
    const controller = new AbortController();
    const token = crypto.randomUUID();
    globalThis.auditaObservation = { actions, inputs, controller, token, url: location.href };
    const invalidate = event => {
      if (event.isTrusted && !(globalThis.auditaObservation?.used && ["pagehide","visibilitychange"].includes(event.type))) {
        delete globalThis.auditaObservation;
        controller.abort();
        if (globalThis.chrome?.runtime?.id) chrome.runtime.sendMessage({ interrupted: token }).catch(() => {});
      }
    };
    for (const event of ["pointerdown","keydown","input","pagehide","visibilitychange"]) {
      window.addEventListener(event, invalidate, { capture: true, signal: controller.signal });
    }
    return { token, options, fields };
  }
  const { token, action, values } = request;
  if (!before || before.used || before.token !== token || before.url !== location.href || !options.includes(action)) return stop("changed");
  before.used = true;
  if (action === "preencherAutor" || action === "preencherValor") {
    const entries = Object.entries(values || {});
    if (!entries.length) return stop("missing");
    for (const [key,value] of entries) {
      const el = inputs.get(key);
      if (!el || before.inputs.get(key) !== el || (key === "caseValue") !== (action === "preencherValor") ||
          typeof value !== "string" || !value || (el.maxLength >= 0 && value.length > el.maxLength) ||
          (el.type === "select-one" && ![...el.options].some(o => o.value === value && !o.disabled))) return stop("changed");
    }
    for (const [key,value] of entries) {
      const el = inputs.get(key);
      if (!el.isConnected || !visible(el) || disabled(el) || el.value.trim()) return stop("changed");
      el.value = el.type === "number" && key === "caseValue" ? value.replace(",", ".") : value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      if (!el.value || !el.validity.valid ||
          (key === "caseValue" && Number(el.value.replace(",", ".")) !== Number(value.replace(",", ".")))) return stop("check");
    }
    return { ok: true };
  }
  const target = actions.get(action);
  if (!target || target.el !== before.actions.get(action)?.el || target.attributes !== before.actions.get(action).attributes) return stop("changed");
  if (action === "proxima" && (required || fields.length)) return stop("required");
  target.el.click();
  return { ok: true };
}
