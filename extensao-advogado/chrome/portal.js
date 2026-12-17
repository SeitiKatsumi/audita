// A função injetada pelo Chrome precisa conter toda a lógica de cada tela.
export async function portalStep(origin, request = {}) {
  const stop = stop => ({ stop });
  const local = location.protocol === "chrome-extension:" && location.href === chrome.runtime.getURL("simulador.html");
  const publicPage = origin === "https://www.tjsp.jus.br";
  if (location.origin !== origin || (!local && !origin.startsWith("https://")) || window.top !== window ||
      !!request.publicTjsp !== publicPage || (publicPage && !/^\/eproc\/?$/i.test(location.pathname))) return stop("origin");
  const before = globalThis.auditaObservation;
  const { token, action, preview, values } = request;
  if (request.cancel) {
    if (!before || token !== before.token) return stop("changed");
    before.controller.abort();
    delete globalThis.auditaObservation;
    return { ok: true };
  }
  if (document.hidden) return stop("inactive");
  const active = () => before && before === globalThis.auditaObservation && before.token === token &&
    !before.controller.signal.aborted && !document.hidden && before.url === location.href;
  if (action && (!active() || before.used || before.moving)) return stop("changed");

  function observe(options, fields, targets) {
    before?.controller.abort();
    delete globalThis.auditaObservation;
    if (!options.length) return stop("unknown");
    const controller = new AbortController();
    const token = crypto.randomUUID();
    const view = { ...targets, controller, token, url: location.href };
    globalThis.auditaObservation = view;
    const invalidate = event => {
      if (event.type === "pointermove" && !event.buttons) return;
      if (!event.isTrusted || (view.clicked && ["pagehide","visibilitychange"].includes(event.type))) return;
      delete globalThis.auditaObservation;
      controller.abort();
      if (globalThis.chrome?.runtime?.id) chrome.runtime.sendMessage({ interrupted: token }).catch(() => {});
    };
    for (const event of ["pointermove","pointerdown","wheel","keydown","input","pagehide","visibilitychange"]) {
      window.addEventListener(event, invalidate, { capture: true, passive: true, signal: controller.signal });
    }
    return { token, options, fields };
  }

  // O cursor é só visual. O DOM recebe somente o desenho e o nome da Audita.
  function cursor() {
    const host = document.createElement("div");
    host.dataset.auditaCursor = "";
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:1px;height:1px;z-index:2147483647;pointer-events:none!important";
    const root = host.attachShadow({ mode: "closed" });
    const halo = document.createElement("span");
    halo.style.cssText = "position:absolute;inset:-18px auto auto -18px;width:34px;height:34px;border-radius:50%;border:1px solid #007e7688;background:#007e7629";
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arrow.setAttribute("viewBox", "0 0 28 32");
    arrow.style.cssText = "position:absolute;left:-2px;top:-2px;width:28px;height:32px;filter:drop-shadow(0 2px 2px #00332f44)";
    const path = document.createElementNS(arrow.namespaceURI, "path");
    path.setAttribute("d", "M2 2 6 26 11 20 16 30 22 27 16 17 26 16Z");
    path.setAttribute("fill", "#007e76");
    path.setAttribute("stroke", "white");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linejoin", "round");
    arrow.append(path);
    const label = document.createElement("span");
    label.textContent = "Audita";
    label.style.cssText = "position:absolute;padding:4px 9px;background:#007e76;color:white;font:600 12px/16px system-ui;border-radius:8px;box-shadow:0 2px 6px #00332f33";
    root.append(halo, arrow, label);
    document.documentElement.append(host);
    before.controller.signal.addEventListener("abort", () => host.remove(), { once: true });
    return { host, halo, label };
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function point(el) {
    if (!active() || !el.isConnected) return;
    const r = el.getClientRects()[0];
    if (!r) return;
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
    if (el.contains(document.elementFromPoint(x, y))) return { x, y };
  }
  async function highlight(el) {
    before.moving = true;
    clearTimeout(before.hide);
    before.pointed = null;
    try {
      if (!point(el)) {
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
        for (let i = 0; !reduced && active() && i < 24; i++) {
          const top = el.getBoundingClientRect().top;
          await wait(45);
          if (point(el) && top === el.getBoundingClientRect().top) break;
        }
      }
      const pos = point(el);
      if (!pos) return stop("changed");
      const { x, y } = pos;
      const { host, halo, label } = before.cursor ??= cursor();
      label.style.left = x + 90 < innerWidth ? "20px" : "-74px";
      label.style.top = y + 48 < innerHeight ? "21px" : "-32px";
      const start = host.style.transform || "translate(" + Math.max(12, x - 135) + "px," + Math.max(12, y - 60) + "px)";
      const end = "translate(" + x + "px," + y + "px)";
      host.style.transform = end;
      const duration = reduced || start === end ? 0 : preview ? 350 : 220;
      if (duration) host.animate([{ transform: start }, { transform: end }], { duration, easing: "ease-in-out" });
      if (!reduced) halo.animate([{ transform: "scale(.65)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }], { duration: 285, delay: duration });
      await wait(duration + (preview ? 360 : 165));
      const now = point(el);
      if (!now || Math.abs(now.x - x) > 2 || Math.abs(now.y - y) > 2) return stop("changed");
      before.pointed = { el, x, y };
      before.hide = setTimeout(() => { host.remove(); before.cursor = null; }, preview ? 12000 : 650);
      return { ok: true };
    } finally {
      before.moving = false;
      if (!before.pointed) before.controller.abort();
    }
  }

  function clickPulse(el) {
    const pos = point(el), aimed = before.pointed;
    if (!pos || (aimed && (aimed.el !== el || !before.cursor?.host.isConnected ||
        Math.abs(pos.x - aimed.x) > 2 || Math.abs(pos.y - aimed.y) > 2))) return false;
    before.used = before.clicked = true;
    if (!before.cursor) return true;
    const { halo, host } = before.cursor;
    if (!reduced) halo.animate([{ transform: "scale(.55)" }, { transform: "scale(1.5)", opacity: 0 }], 330);
    setTimeout(() => host.remove(), 450);
    return true;
  }

  if (publicPage) {
    const url = "https://eproc1g.tjsp.jus.br/eproc/";
    const menuFor = link => link.closest?.(".js-1-grau-titulo")?.querySelector(":scope > a:not([href])");
    const validMenu = menu => menu && /^1º\s*Grau$/i.test(menu.textContent.trim()) && !menu.hasAttribute("onclick");
    const entry = [...document.links].find(a => a.href === url && /\bjec\b/i.test(a.textContent) &&
      (validMenu(menuFor(a)) || (a.getClientRects().length && a.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))));
    if (!entry) return stop("publicEntry");
    const menu = menuFor(entry);
    if (!action) {
      const options = ["acessoPrimeiroGrau"];
      if ([...document.links].some(a => a.hostname === "eproc2g.tjsp.jus.br")) options.push("acessoSegundoGrau");
      return observe(options, [], { entry, menu });
    }
    if (action !== "acessoPrimeiroGrau" || before.entry !== entry || before.menu !== menu) return stop("changed");
    if (preview && validMenu(menu) && !point(entry)) {
      const ready = await highlight(menu);
      if (!ready.ok || !active() || !validMenu(menu) || menuFor(entry) !== menu) return stop("changed");
      if (!point(entry)) {
        menu.click();
        await wait(460);
        if (!active() || entry.href !== url || menuFor(entry) !== menu) return stop("changed");
      }
    }
    if (!entry.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return stop("changed");
    if (preview) return highlight(entry);
    if (!clickPulse(entry)) return stop("changed");
    location.assign(url);
    return { ok: true };
  }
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
  const df = request.inicialDF && origin === "https://pje.tjdft.jus.br";
  if (request.inicialDF && (!df || !location.pathname.startsWith("/pje/") ||
      /\/(?:login|logout|autentica|ConsultaProcesso|Detalhe|autos|expediente)/i.test(location.pathname))) return stop("origin");
  const sensitive = /\b(protocolar|ajuizar|distribuir|confirmar|assinar|assinatura|finalizar|peticionar|enviar|pagamento|pagar|transmitir|concluir|excluir|remover|cancelar protocolo)\b/;
  // O cadastro exibe Protocolar como aba futura. Nunca permita o botão ou a aba ativa.
  const futureTab = el => df && el.matches('[role=tab][aria-selected=false],.rich-tab-inactive,.rich-tab-inactive a') &&
    /^protocolar( inicial)?$/.test(title(el)) && !el.closest('[aria-selected=true],.active,.rich-tab-active');
  if ([...headings,...buttons.filter(el => !futureTab(el)).map(title)].some(s => sensitive.test(s))) return stop("review");
  if (df && all('[role=tab][aria-selected=true],.rich-tab-active').some(el => sensitive.test(title(el)))) return stop("review");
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
    if (df && (!["menuProcesso", "novoProcesso"].includes(key) || el.closest("form")?.querySelector("input:not([type=hidden])"))) continue;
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
  function inputKey(el) {
    if (disabled(el) || !["text","tel","email","number","select-one"].includes(el.type) || el.value.trim()) return;
    const text = label(el);
    const key = Object.keys(fieldNames).find(key => fieldNames[key].includes(text));
    if (!key) return;
    const section = el.closest('fieldset,section,[role="group"]');
    if (key !== "caseValue") {
      const scope = section ? [clean(section.getAttribute("aria-label")), ...[...section.querySelectorAll(headingSelector)].filter(visible).map(title)] : all(headingSelector).map(title);
      if (scope.some(h => /\b(reus?|res?|passivo|requerid[ao]s?|advogad[ao]s?|demandad[ao]s?|representante|procurador)\b/.test(h))) return;
      if (!scope.some(h => author.test(h)) && !/ do autor$| da parte autora$/.test(text)) return;
    }
    if (el.type === "select-one" && key !== "uf") return;
    return key;
  }
  const dfTabs = df ? all('[role=tab],.rich-tab-header,.rich-tab-active,.rich-tab-inactive,a,button').map(title) : [];
  const cadastroDF = !df || ["assuntos","partes","caracteristicas"].every(name => dfTabs.includes(name)) &&
    dfTabs.some(name => /^protocolar( inicial)?$/.test(name));
  const inputs = new Map();
  for (const el of controls) {
    if (!cadastroDF) continue;
    const key = inputKey(el);
    if (key) inputs.set(key, inputs.has(key) ? null : el);
  }
  const fields = [...inputs.keys()].filter(k => inputs.get(k));
  const options = [...actions.keys()].filter(k => actions.get(k));
  if (fields.some(k => k !== "caseValue")) options.push("preencherAutor");
  if (fields.includes("caseValue")) options.push("preencherValor");
  const required = controls.some(el => !disabled(el) && (el.matches(":invalid") || (el.getAttribute("aria-required") === "true" && !el.value)));
  if (required && !fields.length) return stop("required");
  if (!action) return observe(options, fields, { actions, inputs });
  if (!options.includes(action)) return stop("changed");
  if (action === "preencherAutor" || action === "preencherValor") {
    const author = action === "preencherAutor";
    const keys = preview ? request.keys ?? fields.filter(k => (k === "caseValue") !== author) : Object.keys(values || {});
    if (!Array.isArray(keys) || !keys.length) return stop("missing");
    for (const key of keys) {
      const el = inputs.get(key);
      if (!el || before.inputs.get(key) !== el || (key === "caseValue") === author) return stop("changed");
      if (preview) continue;
      const value = values[key];
      if (typeof value !== "string" || !value || (el.maxLength >= 0 && value.length > el.maxLength) ||
          (el.type === "select-one" && ![...el.options].some(o => o.value === value && !o.disabled))) return stop("changed");
    }
    if (preview) return highlight(inputs.get(keys[0]));
    before.used = true;
    for (const key of keys) {
      const el = inputs.get(key), value = values[key];
      if (!active() || !visible(el) || inputKey(el) !== key) return stop("changed");
      const ready = await highlight(el);
      if (!ready.ok || !active() || !visible(el) || inputKey(el) !== key) return stop("changed");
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
  if (preview) return highlight(target.el);
  if (!clickPulse(target.el)) return stop("changed");
  target.el.click();
  return { ok: true };
}

export function publicTjsp(origin, request = {}) {
  if (origin !== "https://www.tjsp.jus.br") return { stop: "origin" };
  return portalStep(origin, { ...request, publicTjsp: true });
}
