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

// O Chrome só carrega módulos da pasta da extensão. O teste confere a cópia acima com assets/jec-df.js.
export const consultaDF = "https://www.tjdft.jus.br/pje/consulta-de-circunscricoes-judiciarias";

export function orientacaoDF({ district, street, addressComplement } = {}) {
  const area = typeof district === "string" && normalize(district);
  const manual = "Consulte a circunscrição pelo endereço completo no TJDFT e confira a competência do caso.";
  if (!area || area === "BRASILIA" || /\b(?:VICENTE PIRES|CAVP|SHVP)\b/.test(area) && !/\b(?:RUA|R) (?:\d+|UM)\b/.test(normalize(street))) return manual;
  const options = dfCourtOptions({ district, street, addressComplement });
  return options.length === 1
    ? "Circunscrição sugerida pelo endereço — " + options[0] + " · " + dfForumName(options[0]) + ". Confira a peça, o comprovante e a competência do caso."
    : manual;
}
