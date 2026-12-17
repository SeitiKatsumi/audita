// Função serializada pelo Chrome. A imagem sugere um ponto, o DOM decide se a ação é permitida.
export async function acaoVisual(request = {}) {
  const { mode, action, x, y, value, data, token } = request || {};
  const fail = reason => ({ ok: false, reason });
  const url = location.href;
  const local = mode === "treino", initial = mode === "inicial";
  if (window !== window.top || (local
    ? location.protocol !== "chrome-extension:" || url !== chrome.runtime.getURL("treino-df.html")
    : (!initial && mode !== "juntada") || location.origin !== "https://pje.tjdft.jus.br" || !location.pathname.startsWith("/pje/"))) return fail("blocked");
  if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1000) ||
      (action !== "select" && action !== "fill" && value)) return fail("blocked");
  const view = globalThis.auditaVisao;
  const valid = () => !!token && view && view === globalThis.auditaVisao && token === view.token &&
    !view.controller.signal.aborted && !document.hidden && url === location.href && view.valid();
  if (!valid()) return fail("changed");
  const px = Math.min(innerWidth - 1, Math.floor(x * innerWidth / 1000));
  const py = Math.min(innerHeight - 1, Math.floor(y * innerHeight / 1000));
  const hit = document.elementFromPoint(px, py);
  const clean = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const visible = el => el.getClientRects().length && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    && !el.closest('[hidden],[inert],[aria-hidden=true]');
  const find = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
  const heading = 'h1,h2,h3,h4,h5,h6,legend,[role=heading],.titulo,.panel-heading,.panel-title,.rich-panel-header,.rich-tab-active,[aria-selected=true],.active';
  const group = 'section,fieldset,[role=group],[role=dialog],.panel,.rich-panel';
  const interactive = 'a,button,input,select,textarea,[role=button],[role=tab],[role=menuitem]';
  const sensitive = /protocol|assin|enviar|finaliz|salv|gravar|confirm|distribuir|ajuiz|transmit|exclu|remov|cancel|pagar|pagamento|sigil|segredo|senha|login|logout|captcha|autentic|certificado|submit|upload|download|delete|save|trash|paperclip|concluir|peticionar/;
  function unsafe(el) {
    return el.localName.includes("-") || el.matches(':disabled,[readonly],[aria-disabled=true],[download],[formaction],[target]:not([target="_self"]),[is]') ||
      [...el.attributes].some(a => /^on(?!load$|unload$)/.test(a.name) || (a.name !== "style" && sensitive.test(clean(a.value))));
  }
  function label(el) {
    const cell = el.closest("td");
    const header = cell?.closest("table")?.tHead?.rows[0]?.cells[cell.cellIndex];
    const text = el.labels?.[0];
    return clean((text?.contains(el) ? text.innerText.replace(el.innerText, "") : text?.innerText)
      || el.getAttribute("aria-label") || el.placeholder || header?.innerText).replace(/[:*\s]+$/, "");
  }
  const mapped = {
    fullName: ["nome", "nome completo", "nome do autor"], document: ["cpf", "cpf do autor"], email: ["e-mail", "email"],
    phone: ["telefone", "celular"], postalCode: ["cep"], street: ["logradouro", "rua"], addressNumber: ["numero", "numero do endereco"],
    addressComplement: ["complemento"], district: ["bairro"], city: ["cidade", "municipio"], uf: ["uf"],
    caseValue: ["valor da causa", "valor da causa (r$)"]
  };
  const validText = v => typeof v === "string" && v.trim() && v.length <= 512 && !/[\x00-\x1f\x7f]/.test(v);
  function inspect() {
    const titles = find(document, heading).map(el => clean(el.innerText));
    if (/\/(?:login|logout|autentica|sso|certificado|senha|token|assinador)/i.test(location.pathname) ||
        find(document, 'input[type=password],input[autocomplete=username],input[autocomplete="one-time-code"],iframe[src*="captcha" i],[class*="captcha" i]').length ||
        titles.some(t => /^(login|entrar|autenticacao|certificado digital|senha|token|captcha)\b/.test(t))) return fail("login");
    if (titles.some(t => /^(protocolar|assinar|assinatura|confirmar|enviar|finalizar|pagamento|revisao)\b/.test(t))) return fail("review");
    if (!hit || !visible(hit)) return fail("blocked");
    if (action === "scrollDown" || action === "scrollUp") {
      const dy = Math.min(640, Math.round(innerHeight * .7)) * (action === "scrollDown" ? 1 : -1);
      return { dy };
    }
    const radioLabel = hit.closest("label")?.control;
    const el = hit.closest(interactive) || (radioLabel?.type === "radio" && radioLabel);
    if (!el || !visible(el)) return fail("unknown");
    if (el.type === "file") return fail("files");
    if (unsafe(el) || el.matches('[type=submit],[type=reset],[type=image],[contenteditable=true]')) return fail("blocked");
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.matches(interactive) || unsafe(p)) return fail("blocked");
    }
    if (action === "click" && el.type !== "radio") {
      if (!el.matches('a,button[type=button],li[role=menuitem],li[role=tab],div[role=tab],td[role=tab]') ||
          el.closest("label") || el.querySelector(interactive + ",label,[hidden],[aria-hidden=true],img,svg,i") ||
          [...el.querySelectorAll("*")].some(n => unsafe(n) || !visible(n)) ||
          ["::before","::after"].some(side => !["none","normal",'""'].includes(getComputedStyle(el, side).content))) return fail("blocked");
      const text = clean(el.innerText);
      if (!text || text !== clean(el.textContent) || ["title","aria-label"].some(k => el.hasAttribute(k) && clean(el.getAttribute(k)) !== text)) return fail("blocked");
      if (local) {
        const allowed = { peticao: "adicionar", anexar: "adicionar", conferir: "conferir treino" };
        return el.type === "button" && allowed[el.id] === text ? { el, click: true } : fail("blocked");
      }
      const names = ["menu", "menu principal", "processo", "processos", "painel do advogado", "documentos", "anexos"];
      names.push(...(initial ? ["novo processo", "cadastrar novo processo", "dados iniciais", "assuntos", "partes", "polo ativo",
        "parte autora", "caracteristicas", "incluir peticoes e documentos"] : ["menu do processo", "juntar documentos"]));
      if (!names.includes(text)) return fail("blocked");
      if (el.hasAttribute("href")) {
        if (el.tagName !== "A") return fail("blocked");
        const href = el.getAttribute("href");
        const tab = /^#[\w:-]*$/.test(href) && el.href.split("#")[0] === location.href.split("#")[0];
        const register = initial && /^(?:https:\/\/pje\.tjdft\.jus\.br)?\/pje\/Processo\/(?:Processo\/)?(?:cadastrar|novo)\.seam$/.test(href);
        if ((!tab && !register) || new URL(el.href).origin !== location.origin) return fail("blocked");
      }
      return { el, click: true };
    }
    const form = el.form;
    if (!form || !form.contains(el) || (el.labels?.length > 1)) return fail("blocked");
    const name = label(el);
    const field = data && Object.hasOwn(data, value) ? data[value] : null;
    const input = el.matches('input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=number]');
    if (initial && action === "fill" && Object.hasOwn(mapped, value)) {
      const registration = titles.some(t => /^(novo processo|cadastro de processo|cadastrar( novo)? processo|peticao inicial)$/.test(t));
      const tabs = find(document, 'a,button,[role=tab],.rich-tab-header,span,td').map(n => clean(n.innerText));
      if (!input || el.value || !mapped[value].includes(name) || /ConsultaProcesso/i.test(location.pathname) ||
          (!registration && !["dados iniciais", "partes", "caracteristicas"].every(t => tabs.includes(t)))) return fail("blocked");
      let author = false;
      const otherParty = /\b(passiv[oa]|reu|reus|requerid[oa]s?|demandad[oa]s?|advogad[oa]s?|procurador|representante|testemunha)\b/;
      if (otherParty.test(clean([el.name, el.id, el.title, el.getAttribute("aria-label")].join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")))) return fail("blocked");
      for (let p = el.closest(group); p && form.contains(p); p = p.parentElement?.closest(group)) {
        const roles = [clean(p.getAttribute("aria-label")), ...find(p, heading).map(n => clean(n.innerText))];
        if (roles.some(r => otherParty.test(r)) || otherParty.test(clean(p.innerText))) return fail("blocked");
        if (roles.some(r => /^(?:dados (?:do|da) )?(autor|autores|parte autora|polo ativo|requerente|demandante)$/.test(r))) author = true;
      }
      if (value === "caseValue") {
        const n = typeof field === "number" ? field : validText(field) && /^\d+(?:[,.]\d{1,2})?$/.test(field) ? Number(field.replace(",", ".")) : NaN;
        if (!Number.isFinite(n) || n <= 0) return fail("missing");
        return { el, text: el.type === "number" ? n.toFixed(2) : n.toFixed(2).replace(".", ",") };
      }
      if (!author || el.type === "number") return fail("blocked");
      return validText(field) ? { el, text: field.trim() } : fail("missing");
    }
    if (!titles.includes(initial ? "incluir peticoes e documentos" : "juntar documentos")) return fail("blocked");
    const groups = find(form, heading + ",label,span,div,td");
    if (!groups.some(n => clean(n.innerText) === "sua peticao")) return fail("blocked");
    const annex = groups.find(n => clean(n.innerText) === "anexos" && !n.closest("a,button"));
    const main = n => !annex || (n.compareDocumentPosition(annex) & Node.DOCUMENT_POSITION_FOLLOWING);
    const wanted = initial ? "Petição Inicial" : "Petição";
    const primary = find(form, "select").filter(s => main(s) && label(s) === "tipo de documento");
    if (primary.length !== 1) return fail("blocked");
    if (el !== primary[0] && clean(primary[0].selectedOptions[0]?.text) !== clean(wanted)) return fail("required");
    if (el === primary[0] && find(form, "input").some(n => main(n) && label(n) === "descricao" && n.value))
      return fail("blocked");
    const attachment = value === "attachmentType" || value === "attachmentDescription";
    if (attachment) {
      const file = data?.attachmentFilename;
      if (!validText(file) || !/^[^\\/]+\.[a-z0-9]{1,8}$/i.test(file) || !validText(field)) return fail("missing");
      const section = annex?.closest(group) || (annex?.nextElementSibling?.matches("table") && annex.nextElementSibling);
      if (!section || !form.contains(section) || main(el)) return fail("blocked");
      const matches = find(section, "tbody tr,[role=row]").filter(row => find(row, "td,a,span,[role=cell]")
        .some(cell => cell.innerText.trim().normalize("NFC") === file.normalize("NFC")));
      if (matches.length !== 1 || matches[0] !== el.closest("tr,[role=row]")) return fail("blocked");
      if (value === "attachmentDescription") {
        return action === "fill" && input && !el.value && name === "descricao" ? { el, text: field.trim() } : fail("blocked");
      }
    } else if (!main(el)) return fail("blocked");
    if (el.type === "radio" && action === "click" && name === "arquivo pdf" && !el.checked && el.name) {
      const others = find(form, "input[type=radio]").filter(r => r !== el && r.name === el.name);
      if (others.length !== 1 || label(others[0]) !== "editor de texto") return fail("blocked");
      for (const editor of form.querySelectorAll('textarea,[contenteditable=true],iframe')) {
        const body = editor.tagName === "IFRAME" ? editor.contentDocument?.body : editor;
        if (!body || (body.value ?? body.textContent).trim() || body.querySelector("img,video,table,object")) return fail("blocked");
      }
      return { el, radio: true };
    }
    if (action !== "select" || el.type !== "select-one" || name !== "tipo de documento" ||
        (!attachment && (value !== wanted || el !== primary[0])) ||
        !["", "selecione", "escolha"].includes(clean(el.selectedOptions[0]?.text).replace(/[-.… ]/g, ""))) return fail("blocked");
    const options = [...el.options].filter(o => o.text.trim().normalize("NFC") === (attachment ? field : wanted).normalize("NFC"));
    const opt = options[0];
    if (options.length !== 1 || !opt.value || opt.matches(":disabled,[hidden]") || opt.closest("optgroup[disabled],[hidden]")) return fail("missing");
    return { el, opt };
  }

  const target = inspect();
  if (target.reason) return target;
  const { el, opt, text, dy, click, radio } = target;
  if (text && el.maxLength >= 0 && text.length > el.maxLength) return fail("blocked");
  const targetLabel = click ? el.innerText.trim() : "";
  const cursor = document.createElement("div");
  cursor.dataset.auditaCursor = "";
  cursor.setAttribute("aria-hidden", "true");
  cursor.style.cssText = "all:initial;position:fixed;z-index:2147483647;pointer-events:none!important";
  cursor.style.left = Math.max(0, Math.min(innerWidth - 85, px)) + "px";
  cursor.style.top = Math.max(0, Math.min(innerHeight - 30, py)) + "px";
  const badge = document.createElement("span");
  badge.textContent = "↖ Audita";
  badge.style.cssText = "display:block;padding:5px 9px;background:#007e76;color:white;font:600 13px system-ui;border-radius:0 12px 12px;box-shadow:0 2px 6px #00332f44";
  cursor.attachShadow({ mode: "closed" }).append(badge);
  document.documentElement.append(cursor);
  try {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      cursor.animate([{ transform: "translate(-72px,-40px)" }, { transform: "none" }], { duration: 250, easing: "ease-out" });
    await new Promise(resolve => setTimeout(resolve, 500));
    if (!valid() || !cursor.isConnected || document.elementFromPoint(px, py) !== hit) return fail("changed");
    const again = inspect();
    if (again.reason || again.el !== el || again.opt !== opt || again.text !== text || again.dy !== dy || again.click !== click || again.radio !== radio)
      return fail("changed");
    view.release();
    if (dy) window.scrollBy({ top: dy, behavior: "instant" });
    else if (click) el.click();
    else {
      if (radio) el.checked = true;
      else if (opt) el.selectedIndex = opt.index;
      else el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      if (!el.isConnected || !el.validity.valid || !(radio ? el.checked : opt ? opt.selected : el.value === text)) return fail("changed");
    }
    const label = radio ? "Arquivo PDF" : local && el?.id === "peticao" ? "Adicionar peça fictícia"
      : local && el?.id === "anexar" ? "Adicionar anexo fictício" : targetLabel;
    return { ok: true, label };
  } finally {
    cursor.remove();
  }
}
