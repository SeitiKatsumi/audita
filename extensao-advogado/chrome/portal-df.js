// Somente leitura. A escolha e a classificação do anexo ficam com o advogado.
export function listarAnexos(mode) {
  if (window !== window.top || document.hidden || location.origin !== "https://pje.tjdft.jus.br" ||
      !location.pathname.startsWith("/pje/") || !["inicial","juntada"].includes(mode)) return;
  const initial = mode === "inicial";
  const wanted = initial ? "Petição Inicial" : "Petição";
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
  if (find(document, 'input[type=password],input[autocomplete="one-time-code"],iframe[src*="captcha" i],[class*="captcha" i]').length) return;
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
  if (!primary || !mainDescription || clean(primary.selectedOptions[0]?.text) !== clean(wanted)) return;
  const section = annex?.closest('section,fieldset,[role=group],.panel,.rich-panel') ||
    (annex?.nextElementSibling?.matches("table") && annex.nextElementSibling);
  if (!section || !form.contains(section) || section.contains(primary)) return;
  const rows = find(section, "tbody tr,[role=row]").filter(row => precedes(annex, row) &&
    find(row, "select").some(field => label(field) === "tipo de documento") &&
    find(row, textFields).some(field => label(field) === "descrição"));
  const filename = row => one([...new Set(find(row, "td,a,span,[role=cell]")
    .map(cell => cell.innerText.trim().normalize("NFC"))
    .filter(name => /^[^\\/\r\n]{1,240}\.[a-z0-9]{1,8}$/i.test(name)))]);
  const files = rows.map(filename);
  if (!files.length || files.length > 100 || files.some(name => !name) || new Set(files).size !== files.length) return;
  return { files };
}
