// Injetada isoladamente pelo Chrome, uma vez por campo confirmado pelo advogado.
export async function portalDF(request = {}) {
  const fail = (message = "Não identifiquei um único campo vazio e seguro. Confira e preencha manualmente no PJe.") => ({ ok: false, message });
  const { mode, action, index, expected, type, description, practice = false } = request || {};
  const url = location.href;
  const local = location.protocol === "chrome-extension:" && url === chrome.runtime.getURL("treino-df.html");
  const autos = "/pje/Processo/ConsultaProcesso/Detalhe/listProcessoCompletoAdvogado.seam";
  const initial = mode === "inicial";
  if (local && initial) return fail();
  if (window !== window.top || practice !== local || (!local &&
      (location.origin !== "https://pje.tjdft.jus.br" || !location.pathname.startsWith("/pje/")))) return fail();
  if (action === "cancel") {
    globalThis.auditaDF?.abort();
    return { ok: true, message: "Ação interrompida." };
  }
  if ((!initial && mode !== "juntada") || (!local && (initial
    ? location.pathname === autos || /^\/pje\/(?:login|logout|autentica)/i.test(location.pathname)
    : location.pathname !== autos))) {
    return fail("Abra a tela de documentos do processo na aba de primeiro grau do TJDFT.");
  }
  const list = action === "listar";
  const attachment = action === "anexo";
  const pdf = action === "pdf";
  const valid = value => typeof value === "string" && !!value && value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
  if (attachment ? !Number.isInteger(index) || index < 0 || !valid(expected) || !/^[^\\/]+\.[a-z0-9]+$/i.test(expected)
      || valid(type) === valid(description)
    : !list && !pdf && action !== "tipo") return fail();
  const wanted = attachment ? type : initial ? "Petição Inicial" : "Petição";
  const normalize = text => (text || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  const clean = text => normalize(text).replace(/[\s:*]+$/, "");
  const visible = el => el.getClientRects().length && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    && !el.closest('[hidden],[inert],[aria-hidden=true]');
  const find = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
  const one = list => list.length === 1 ? list[0] : null;
  const precedes = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
  function label(el) {
    const cell = el.closest("td");
    const header = cell?.closest("table")?.tHead?.rows[0]?.cells[cell.cellIndex];
    return clean(el.labels?.[0]?.innerText || el.getAttribute("aria-label") || el.placeholder || header?.innerText);
  }
  function locate() {
    if (document.hidden || location.href !== url ||
        find(document, 'input[type=password],input[autocomplete="one-time-code"],iframe[src*="captcha" i],[class*="captcha" i]').length) return;
    const headings = "h1,h2,h3,h4,h5,h6,legend,[role=heading],.titulo,.panel-heading,.panel-title,.rich-panel-header,.rich-tab-active,[aria-selected=true],.active";
    const titles = find(document, headings).map(el => clean(el.innerText));
    if (!titles.includes(initial ? "incluir petições e documentos" : "juntar documentos")) return;
    if (initial) {
      const tabs = find(document, 'a,button,[role=tab],.rich-tab-header,span,td').map(el => clean(el.innerText));
      if (!["assuntos", "partes", "características"].every(t => tabs.includes(t)) ||
          !tabs.some(t => /^protocolar( inicial)?$/.test(t)) || titles.some(t => /^protocolar( inicial)?$/.test(t))) return;
    }
    const groups = headings + ",label,span,div,td";
    const form = one(find(document, "form").filter(f => find(f, groups).some(el => clean(el.innerText) === "sua petição")));
    if (!form) return;
    const annex = find(form, groups).find(el => clean(el.innerText) === "anexos" && !el.closest("a,button"));
    const main = selector => find(form, selector).filter(el => !annex || precedes(el, annex));
    const primary = one(main("select").filter(el => label(el) === "tipo de documento"));
    const textFields = 'input:not([type]),input[type=text]';
    const mainDescription = one(main(textFields).filter(el => label(el) === "descrição"));
    if (!primary || !mainDescription || (action === "tipo" && mainDescription.value)) return;
    if (action !== "tipo" && clean(primary.selectedOptions[0]?.text) !== (initial ? "petição inicial" : "petição")) return;
    let el = primary;
    if (pdf) {
      const radios = main("input[type=radio]");
      el = one(radios.filter(el => label(el) === "arquivo pdf"));
      const other = el?.name && one(radios.filter(r => r !== el && r.name === el.name));
      if (!other || label(other) !== "editor de texto") return;
      // Um editor inacessível ou um rascunho oculto também impedem a troca.
      for (const editor of form.querySelectorAll('textarea,[contenteditable=true],iframe')) {
        const body = editor.tagName === "IFRAME" ? editor.contentDocument?.body : editor;
        if (!body || (body.value ?? body.textContent).trim() || body.querySelector("img,video,table,object")) return;
      }
    } else if (attachment || list) {
      const section = annex?.closest('section,fieldset,[role=group],.panel,.rich-panel') ||
        (annex?.nextElementSibling?.matches("table") && annex.nextElementSibling);
      if (!section || !form.contains(section) || section.contains(primary)) return;
      const rows = find(section, "tbody tr,[role=row]").filter(row => precedes(annex, row) &&
        find(row, "select").some(field => label(field) === "tipo de documento") &&
        find(row, textFields).some(field => label(field) === "descrição"));
      const filename = row => one([...new Set(find(row, "td,a,span,[role=cell]")
        .map(cell => cell.innerText.trim().normalize("NFC"))
        .filter(name => /^[^\\/\r\n]{1,240}\.[a-z0-9]{1,8}$/i.test(name)))]);
      if (list) {
        const files = rows.map(filename);
        if (!files.length || files.length > 100 || files.some(name => !name) || new Set(files).size !== files.length) return;
        return { files };
      }
      const row = one(rows.filter(row => filename(row) === expected.normalize("NFC")));
      if (!row || row !== rows[index]) return;
      el = one(find(row, valid(type) ? "select" : textFields)
        .filter(field => label(field) === (valid(type) ? "tipo de documento" : "descrição")));
    }
    if (!el || el.form !== form || el.matches(":disabled,[readonly],[aria-disabled=true]") ||
        ["name","id","onclick","onchange","oninput"].some(k =>
          /sigil|protocol|assin|enviar|transmitir|adicionar|remover|excluir|submit/i.test(el.getAttribute(k) || ""))) return;
    if (pdf) return !el.checked && { el };
    if (el.tagName === "INPUT") {
      if (!el.value && (el.maxLength < 0 || description.length <= el.maxLength)) return { el };
      return;
    }
    const selected = el.selectedOptions[0];
    if (el.multiple || (selected && !["", "selecione", "escolha"].includes(clean(selected.text).replace(/[-. …]/g, "")))) return;
    const option = one([...el.options].filter(o => normalize(o.text) === normalize(wanted)));
    if (option?.value && !option.matches(":disabled,[hidden]") && !option.closest("optgroup[disabled],[hidden]")) return { el, option };
  }

  globalThis.auditaDF?.abort();
  const target = locate();
  if (!target) return fail();
  if (list) return { ok: true, files: target.files };
  const { el, option } = target;
  const previous = el.value, next = option?.value;
  const controller = globalThis.auditaDF = new AbortController();
  const marker = document.createElement("div");
  try {
    for (const event of ["pointerdown", "keydown", "wheel", "input", "change", "pagehide", "visibilitychange"]) {
      window.addEventListener(event, () => controller.abort(), { capture: true, passive: true, signal: controller.signal });
    }
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    if (document.elementFromPoint(x, y) !== el) return fail();
    marker.setAttribute("aria-hidden", "true");
    marker.dataset.auditaCursor = "";
    marker.style.cssText = "all:initial;pointer-events:none!important;position:fixed;z-index:2147483647;outline:3px solid #007e76;outline-offset:3px;border-radius:4px";
    Object.assign(marker.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    document.documentElement.append(marker);
    controller.signal.addEventListener("abort", () => marker.remove(), { once: true });
    await new Promise(resolve => setTimeout(resolve, 550));
    const again = locate();
    if (controller.signal.aborted || again?.el !== el || again.option !== option || el.value !== previous ||
        option?.value !== next || document.elementFromPoint(x, y) !== el) {
      return fail("A tela mudou ou houve intervenção. Confira o campo no PJe antes de tentar novamente.");
    }
    controller.abort();
    if (pdf) el.checked = true;
    else if (option) el.selectedIndex = option.index;
    else el.value = description;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    if (!el.isConnected || !el.validity.valid || !(pdf ? el.checked : option ? option.selected : el.value === description)) {
      return fail("Confira no PJe se o campo foi aceito antes de continuar.");
    }
    return { ok: true, message: "Campo preenchido. Confira o resultado no PJe antes de continuar." };
  } finally {
    controller.abort();
    if (globalThis.auditaDF === controller) delete globalThis.auditaDF;
  }
}
