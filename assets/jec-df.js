// TJDFT, tabela de 22/01/2026. As mesmas regras orientam o formulário e validam a petição.
const tableUrl = "https://www.tjdft.jus.br/pje/documentos/tabela-ra-2026-01-22.pdf";
const areas = {
  "Águas Claras": ["Vicente Pires", "Arniqueira", "Arniqueiras", "SHA", "SHVP", "CAVP", "Colônia Agrícola Samambaia", "ADE Águas Claras"],
  "Brasília": ["Plano Piloto", "Sudoeste/Octogonal", "SCIA/Estrutural", "Estrutural/SCIA", "Setor Complementar de Indústria e Abastecimento", "Asa Sul", "Asa Norte", "Noroeste", "Vila Planalto", "Vila Telebrasília", "SCIA", "Estrutural", "Cidade Estrutural", "Sudoeste", "Octogonal", "SIG", "Setor Sudoeste", "Cruzeiro", "Cruzeiro Novo", "Cruzeiro Velho", "Jardim Botânico", "Jardim Mangueiral", "Lago Norte", "SHIN", "SML", "SMLN", "Lago Sul", "SHIS", "Varjão", "Varjão do Torto", "SAAN", "SOF Norte", "Setor de Mansões Dom Bosco"],
  "Brazlândia": [],
  "Ceilândia": ["Ceilândia Centro", "Ceilândia Norte", "Ceilândia Sul", "Ceilândia Oeste", "Nova Ceilândia", "Guariroba", "Sol Nascente", "Pôr do Sol", "Sol Nascente e Pôr do Sol", "Sol Nascente/Pôr do Sol", "SHSN", "SHPS"],
  "Gama": ["Gama Leste", "Gama Oeste"],
  "Guará": ["Guará I", "Guará II", "Guará 1", "Guará 2", "QECL", "SGCV", "SOF Sul", "SRIA I", "SRIA II", "Colônia Agrícola Águas Claras", "Colônia Agrícola Bernardo Sayão"],
  "Itapoã": ["Itapoá", "Setor Habitacional Itapoã", "Mansões Entre Lagos"],
  "Núcleo Bandeirante": ["Candangolândia", "Park Way", "Parkway", "SMPW", "Vargem Bonita", "Vila Cauhy"],
  "Paranoá": ["Sobradinho dos Melos", "PAD DF Paranoá"],
  "Planaltina": ["Arapoanga", "Setor Arapoanga", "Vale do Amanhecer"],
  "Recanto das Emas": ["Água Quente"],
  "Riacho Fundo": ["Riacho Fundo I", "Riacho Fundo II", "Riacho Fundo 1", "Riacho Fundo 2"],
  "Samambaia": ["Samambaia Sul", "Samambaia Norte", "Setor de Mansões de Samambaia"],
  "Santa Maria": ["Polo JK"],
  "São Sebastião": [],
  "Sobradinho": ["Sobradinho I", "Sobradinho II", "Sobradinho 1", "Sobradinho 2", "Fercal", "Grande Colorado", "Setor de Mansões de Sobradinho"],
  "Taguatinga": ["Taguatinga Norte", "Taguatinga Sul", "Taguatinga Centro", "Setor de Mansões Taguatinga"],
};
const courts = Object.keys(areas);
// Sedes dos Juizados Especiais Cíveis. O bairro de residência continua na qualificação.
const forums = new Map(Object.entries({
  "Águas Claras": "Fórum Des. Helládio Toledo Monteiro",
  "Brasília": "Fórum Des. José Júlio Leal Fagundes",
  "Brazlândia": "Fórum Des. Márcio Ribeiro",
  "Ceilândia": "Fórum Des. José Manoel Coelho",
  "Gama": "Fórum Des. José Fernandes de Andrade",
  "Guará": "Fórum Desa. Maria Thereza de Andrade Braga Haynes",
  "Itapoã": "Fórum Desa. Maria Aparecida Fernandes da Silva",
  "Núcleo Bandeirante": "Fórum Des. Hugo Auler",
  "Paranoá": "Fórum Des. Mauro Renan Bittencourt",
  "Planaltina": "Fórum Des. Lúcio Batista Arantes",
  "Recanto das Emas": "Fórum Des. Valtênio Mendes Cardoso",
  "Riacho Fundo": "Fórum Des. Cândido Colombo Cerqueira",
  "Samambaia": "Fórum Des. Raimundo Macedo",
  "Santa Maria": "Fórum Des. José Dilermando Meireles",
  "São Sebastião": "Fórum Des. Everards Mota e Matos",
  "Sobradinho": "Fórum Des. Juscelino José Ribeiro",
  "Taguatinga": "Fórum Des. Antônio Melo Martins",
}));

export function dfForumName(court) {
  return forums.get(court) || "";
}

export function resolveDfCourt(claimant) {
  if (claimant.uf !== "DF") return "";
  const options = dfCourtOptions(claimant);
  if (options.length === 1) return options[0];
  return options.includes(claimant.judicialDistrict) ? claimant.judicialDistrict : "";
}
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().replace(/ (?:BRASILIA )?DF$/, "");
const byArea = new Map();
for (const [court, names] of Object.entries(areas)) {
  for (const name of [court, ...names]) byArea.set(normalize(name), court);
}

// Uma única opção indica destino automático. Nos trechos divididos, a escolha requer conferência.
export function dfCourtOptions({ district, street, address, addressComplement, city }) {
  const area = normalize(district).replace(/^SETOR HABITACIONAL (ARNIQUEIRA|SOL NASCENTE|POR DO SOL)$/, "$1");
  const location = [area, normalize(street || address), normalize(addressComplement)].join(" ");
  if (/\b(?:SMLN|SML|SETOR DE MANSOES (?:DO )?LAGO NORTE|SHIN|MIRANTE DO PARANOA|CHACARAS PARANOA)\b/.test(location)) return ["Brasília"];
  if (/\b(?:PARK ?SHOPPING|SGCV|QECL|COLONIA AGRICOLA AGUAS CLARAS)\b/.test(location)) return ["Guará"];
  if (/\b(?:VICENTE PIRES|CAVP|SHVP)\b/.test(location)) {
    if (/\b(?:SHVP|SETOR HABITACIONAL VICENTE PIRES)\b/.test(location)) return ["Águas Claras"];
    if (/\b(?:RUA|R) (?:0*1|UM)\b/.test(location)) return ["Guará"];
    return normalize(street || address) ? ["Águas Claras"] : ["Águas Claras", "Guará"];
  }
  if (/\bAREAL\b/.test(location) || (/\b(?:TAGUATINGA|AGUAS CLARAS|ARNIQUEIRAS?)\b/.test(location) && /\bQS ?\d+\b/.test(location))) {
    const block = Number(location.match(/\bQS ?0*(\d+)\b/)?.[1]);
    if (block >= 2 && block <= 5 || block === 1 && /\bTAGUATINGA SHOPPING\b/.test(location) ||
        [6, 7].includes(block) && /\b(?:CATOLICA|UCB)\b/.test(location)) return ["Taguatinga"];
    if ([8, 9, 10, 11].includes(block)) return ["Águas Claras"];
    return ["Águas Claras", "Taguatinga"];
  }
  if (/\b(?:SMAS|SETOR DE MULTIPLAS ATIVIDADES SUL)\b/.test(location)) {
    if (/\bTRECHO 0*[12]\b/.test(location)) return ["Guará"];
    if (/\bTRECHO 0*3\b/.test(location)) return ["Brasília"];
    return ["Brasília", "Guará"];
  }
  if (/\b(?:SIA|SETOR DE INDUSTRIAS? E ABASTECIMENTO)\b/.test(location)) {
    if (/\bNORTE DA EPTG\b/.test(location)) return ["Brasília"];
    if (/\bSUL DA EPTG\b/.test(location) && /\bOESTE DA EPIA\b/.test(location)) return ["Guará"];
    return ["Brasília", "Guará"];
  }
  if (/\bTORORO\b/.test(location)) return ["Brasília", "Santa Maria"];
  const qnm = Number(location.match(/\bQNM ?(\d+)\b/)?.[1]);
  if (qnm > 0 && qnm <= 33) return ["Ceilândia"];
  if ([34, 36, 38, 40, 42].includes(qnm)) return ["Taguatinga"];

  // Brasília no campo Cidade não identifica a região administrativa.
  const cityArea = normalize(city);
  const parenthetical = String(district || "").match(/\(([^()]+)\)\s*$/)?.[1];
  const court = (area !== "BRASILIA" && byArea.get(area)) || byArea.get(normalize(parenthetical)) ||
    (cityArea !== "BRASILIA" && byArea.get(cityArea));
  return court ? [court] : courts;
}

export function dfCourtField(claimant) {
  if (claimant.uf !== "DF") return '<div class="jec-field-wide" data-df-court hidden></div>';
  const options = dfCourtOptions(claimant);
  const manual = options.length > 1;
  return `<div class="jec-field-wide wide" data-df-court>
      <label><span>Circunscrição judiciária do DF</span>
      <select name="judicialDistrict" required>
        ${manual ? '<option value="">Selecione após conferir no TJDFT</option>' : ""}
        ${options.map(name => `<option value="${name}" ${name === claimant.judicialDistrict ? "selected" : ""}>${name}</option>`).join("")}
      </select></label>
      <div data-forum-name role="status">${dfForumName(resolveDfCourt(claimant))}</div>
      <small>${manual ? "O endereço não indica uma única circunscrição." : "Fórum indicado pelo endereço de residência. Confira antes de assinar."}
      <a href="${tableUrl}" target="_blank" rel="noopener noreferrer">Conferir na tabela do TJDFT</a></small></div>`;
}

export function updateDfCourt(form, changed) {
  if (changed === "judicialDistrict") {
    const label = form.querySelector("[data-forum-name]");
    if (label) label.textContent = dfForumName(form.elements.judicialDistrict.value);
    return;
  }
  if (changed && !["uf", "city", "district", "street", "addressComplement", "postalCode"].includes(changed)) return;
  const field = form.querySelector("[data-df-court]");
  if (!field) return;
  const { uf, district, street, addressComplement, city } = form.elements;
  field.outerHTML = dfCourtField({
    uf: uf.value, district: district.value, street: street.value,
    addressComplement: addressComplement.value, city: city.value,
  });
}

export function bindJecPostalCode(stage, accepts, fetchAddress = fetch, onResolved) {
  const forms = new WeakMap();
  const fields = { street: "logradouro", district: "bairro", city: "localidade", uf: "uf" };
  async function lookup(form, fillMissingOnly = false) {
    const input = form.elements.postalCode;
    const cep = input.value.replace(/\D/g, "");
    const previous = forms.get(form);
    if (previous?.cep === cep && !fillMissingOnly) return;
    previous?.controller.abort();
    const status = form.querySelector("[data-postal-status]");
    const controller = new AbortController();
    const request = { cep, controller, filled: fillMissingOnly ? {} : previous?.filled || {} };
    forms.set(form, request);
    for (const [name, value] of Object.entries(request.filled)) {
      if (form.elements[name].value === value) form.elements[name].value = "";
    }
    request.filled = {};
    updateDfCourt(form);
    if (cep.length !== 8) {
      status.textContent = "Digite os 8 dígitos do CEP para buscar o endereço.";
      return;
    }
    const initial = Object.fromEntries(Object.keys(fields).map(name => [name, form.elements[name].value]));
    status.textContent = "Buscando endereço…";
    const timeout = setTimeout(() => controller.abort(), 8000);
    const current = () => forms.get(form) === request && form.isConnected && input.value.replace(/\D/g, "") === cep;
    try {
      const response = await fetchAddress(`https://viacep.com.br/ws/${cep}/json/`, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error("lookup_failed");
      const address = await response.json();
      if (!current()) return;
      if (address.erro || !address.localidade || !/^[A-Z]{2}$/.test(address.uf || "")) throw new Error("not_found");
      for (const [name, key] of Object.entries(fields)) {
        const field = form.elements[name];
        if (!field.disabled && field.value === initial[name] && (!fillMissingOnly || !initial[name]) && typeof address[key] === "string" && address[key].trim()) {
          field.value = address[key].slice(0, field.maxLength > 0 ? field.maxLength : 160);
          request.filled[name] = field.value;
        }
      }
      updateDfCourt(form);
      onResolved?.(form);
      status.textContent = "Endereço consultado. Confira os dados e complete número e campos que faltarem.";
    } catch (error) {
      if (!current()) return;
      forms.delete(form);
      status.textContent = error.message === "not_found"
        ? "CEP não encontrado. Confira o CEP ou preencha o endereço manualmente."
        : "Não foi possível consultar o CEP. Preencha o endereço manualmente ou tente novamente ao sair do campo.";
    } finally {
      clearTimeout(timeout);
    }
  }
  const changed = ({target}) => {
    if (target.name === "postalCode" && target.form && accepts(target.form)) return lookup(target.form);
  };
  stage.addEventListener("input", changed);
  stage.addEventListener("change", changed);
  return form => lookup(form, true);
}
