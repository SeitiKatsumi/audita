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
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().replace(/ (?:BRASILIA )?DF$/, "");
const byArea = new Map();
for (const [court, names] of Object.entries(areas)) {
  for (const name of [court, ...names]) byArea.set(normalize(name), court);
}

// Uma única opção indica destino automático. Nos trechos divididos, a escolha requer conferência.
export function dfCourtOptions({ district, street, address, addressComplement, city }) {
  const area = normalize(district);
  const location = [area, normalize(street || address), normalize(addressComplement)].join(" ");
  if (/\b(?:SMLN|SML|SETOR DE MANSOES (?:DO )?LAGO NORTE|SHIN|MIRANTE DO PARANOA|CHACARAS PARANOA)\b/.test(location)) return ["Brasília"];
  if (/\b(?:PARK ?SHOPPING|SGCV|QECL|COLONIA AGRICOLA AGUAS CLARAS)\b/.test(location)) return ["Guará"];
  if (/\b(?:VICENTE PIRES|CAVP)\b/.test(location) && !/\bSHVP\b/.test(location)) {
    return /\b(?:RUA|R) (?:0*1|UM)\b/.test(location) ? ["Guará"] : ["Águas Claras"];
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
  const court = byArea.get(area) || byArea.get(normalize(parenthetical)) ||
    (cityArea !== "BRASILIA" && byArea.get(cityArea));
  return court ? [court] : courts;
}

export function dfCourtField(claimant) {
  if (claimant.uf !== "DF") return '<div class="jec-field-wide" data-df-court hidden></div>';
  const options = dfCourtOptions(claimant);
  const manual = options.length > 1;
  return `<div class="jec-field-wide" data-df-court>
      <label><span>Circunscrição judiciária do DF</span>
      <select name="judicialDistrict" required>
        ${manual ? '<option value="">Selecione após conferir no TJDFT</option>' : ""}
        ${options.map(name => `<option ${name === claimant.judicialDistrict ? "selected" : ""}>${name}</option>`).join("")}
      </select></label>
      <small>${manual ? "O endereço não indica uma única circunscrição." : "Indicada pelo endereço informado."}
      <a href="${tableUrl}" target="_blank" rel="noopener noreferrer">Conferir na tabela do TJDFT</a></small></div>`;
}

export function updateDfCourt(form, changed) {
  if (changed && !["uf", "city", "district", "street", "addressComplement", "postalCode"].includes(changed)) return;
  const field = form.querySelector("[data-df-court]");
  if (!field) return;
  const { uf, district, street, addressComplement, city } = form.elements;
  field.outerHTML = dfCourtField({
    uf: uf.value, district: district.value, street: street.value,
    addressComplement: addressComplement.value, city: city.value,
  });
}
