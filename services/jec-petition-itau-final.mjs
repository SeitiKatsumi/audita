import { resolveDfCourt, dfForumName } from "../assets/jec-df.js";
import { readFileSync } from "node:fs";

// Minutas de 20/12. Os textos não contêm dados de pagamento dos PDFs originais.
export const petitionRevision = "2026-12-20";
export function isItauIssuer(issuer) {
  return /^(?:banco\s+)?ita[uú](?:\s*card|\s+unibanco)?(?:\s+s\.?\s*a\.?)?$/i.test(String(issuer || "").trim());
}

export function petitionSource(issuer) {
  return isItauIssuer(issuer) ? "PETICAO ITAU FINALIZADA (20.12) (1).pdf" : "PETIÇÃO FINALIZADA - TODOS BANCOS (20.12).pdf";
}

const template = bank => readFileSync(new URL("./peticao-" + bank + "-2012.txt", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const itauTemplate = template("itau");
const banksTemplate = template("bancos");

const money = value => Number.isFinite(value)
  ? value.toLocaleString("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2}) : "";

function payoutDetails(owner = {}) {
  const { payoutBank, payoutAgency, payoutType, payoutAccount, payoutPix } = owner;
  if (!payoutBank || !payoutAgency || !payoutAccount) return "dados bancários a informar nos autos";
  return `banco ${payoutBank}, agência ${payoutAgency}, conta ${payoutType || "bancária"} n.º ${payoutAccount}` +
    (payoutPix ? `, chave Pix ${payoutPix}` : "");
}

export function itauCardPetitionText(claimant, legalProvider) {
  return cardPetitionText(claimant, legalProvider, true);
}

export function cardPetitionText(claimant, legalProvider, itau = isItauIssuer(claimant.analysisSummary.issuer)) {
  const s = claimant.analysisSummary;
  const v = s.values;
  const df = claimant.uf === "DF";
  const district = df ? resolveDfCourt(claimant) : claimant.city;
  const forum = dfForumName(df && district);
  const months = [...new Set(s.feeMonths || [])].sort();
  const labels = [...new Set(s.feeLabels || [])];
  const partial = v.claim == null || !!s.pendingCount || !!s.missingMonths?.length;
  const monthly = months.map(m => m.split("-").reverse().join("/")).join(", ");
  const contested = labels.length
    ? `A parte autora impugna ${s.disputedCount === 1 ? "um lançamento" : s.disputedCount + " lançamentos"}. Rubricas: ${labels.join(", ")}.${monthly ? " Faturas com lançamentos impugnados: " + monthly + "." : ""}`
    : "As operações de crédito impugnadas constam do relatório anexo.";
  return renderPetition({
    COURT_ADDRESS: `EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO DE UM DOS JUIZADOS ESPECIAIS CÍVEIS DA ${df ? "CIRCUNSCRIÇÃO JUDICIÁRIA" : "COMARCA"} DE ${district || (df ? "[circunscrição a conferir]" : "[comarca]")}/${claimant.uf}` + (forum ? "\n" + forum : ""),
    CITY_UF: `${claimant.city}/${claimant.uf}`,
    FULL_NAME: claimant.fullName,
    NATIONALITY: claimant.nationality,
    MARITAL_STATUS: claimant.maritalStatus,
    PROFESSION: claimant.profession,
    RG: claimant.rg,
    DOCUMENT: claimant.document,
    ADDRESS: claimant.address || [claimant.street, claimant.addressNumber, claimant.addressComplement, claimant.district, claimant.city, claimant.uf, claimant.postalCode].filter(Boolean).join(", "),
    EMAIL: claimant.email,
    PHONE: claimant.phone,
    EVIDENCE_CONTEXT: contested,
    DOCUMENT_AVAILABILITY_CONTEXT: `Foram analisadas ${s.invoiceCount} faturas.` +
      (s.missingMonths?.length ? " Faturas a exibir: " + s.missingMonths.map(m => m.split("-").reverse().join("/")).join(", ") + "." : "") +
      (s.pendingCount ? ` Operações pendentes de conciliação, sem inclusão dos respectivos excessos: ${s.pendingCount}.` : ""),
    CONTRACT_CONFIRMATION_CONTEXT: "Requer-se a apresentação do contrato e dos registros de consentimento individualizado relativos às rubricas impugnadas.",
    PRIOR_COMPLAINT_CONTEXT: "",
    CONSUMER_TESTIMONY_SECTION: "",
    TECHNICAL_REPORT_SECTION: "O Relatório Técnico de Auditoria Financeira discrimina os lançamentos, os encargos proporcionais e as operações de crédito documentadas.",
    MORAL_DAMAGES: money(v.moralDamages),
    CASE_VALUE: money(v.claim),
    DATE: "data de protocolo",
  }, {
    claimant, legalProvider, partial, itau,
    period: s.period ? "de " + s.period : "no período documentado nas faturas",
    hasReport: true,
    moral: v.moralDamages > 0,
    card: v,
    hasInsurance: labels.some(label => /\b(?:seg|seguro|prestamista|proteção|protegida)\b/i.test(label)),
    monthCount: months.length,
    urgent: false,
  });
}

function defendant(s) {
  const issuer = s.issuer === "Mercado Pago"
    ? "MERCADO PAGO INSTITUIÇÃO DE PAGAMENTO LTDA., CNPJ 10.573.521/0001-91, com sede na Avenida das Nações Unidas, nº 3.003, Bonfim, Osasco/SP"
    : [s.issuer !== "Cartão de crédito" && s.issuer, "[razão social, CNPJ e endereço da emissora conforme o contrato]"].filter(Boolean).join(" — ");
  return "em face de " + issuer + ", emissora e administradora do cartão de crédito, e de [identificar a segunda requerida conforme o contrato, se houver],";
}

export function buildItauFinalPetition(values, options) {
  return renderPetition(values, { ...options, itau: true });
}

function renderPetition(v, {
  itau, fixed, partial, urgent, period, hasReport, agency, lostProfits, moral,
  claimant, legalProvider, card, monthCount, hasInsurance,
}) {
  const p = legalProvider || {};
  const firm = p.firmName || p.companyName;
  const lawyer = p.fullName && p.oabNumber && p.oabUf ? `${p.fullName}, OAB/${p.oabUf} n.º ${p.oabNumber}` : "";
  const counsel = lawyer || "profissional identificado na procuração anexa";
  const qualification = [counsel, firm && "integrante de " + firm, p.address && "com escritório em " + p.address,
    p.email && "e-mail profissional " + p.email].filter(Boolean).join(", ");
  const summary = claimant.analysisSummary;
  const facts = [
    itau && `A parte autora estabeleceu relação bancária com o grupo Itaú${agency ? ', vinculada à agência ' + agency : ''}. Ao conferir as cobranças, identificou os lançamentos descritos a seguir.`,
    card && summary.automatic && "[Conferir com o titular os lançamentos contestados antes do protocolo.]",
    card && summary.issuer && `Instituição indicada nos documentos: ${summary.issuer}.`,
    card && summary.period && `Período analisado: ${summary.period}.`,
    v.EVIDENCE_CONTEXT, v.DOCUMENT_AVAILABILITY_CONTEXT, v.CONTRACT_CONFIRMATION_CONTEXT,
    v.PRIOR_COMPLAINT_CONTEXT, v.CONSUMER_TESTIMONY_SECTION, v.TECHNICAL_REPORT_SECTION,
    card && summary.operationCount > 0 && `Operações identificadas: ${summary.operationCount}. Com diferença positiva: ${summary.operationsWithExcess}.`,
    !itau && summary.issuer === "Mercado Pago" && summary.creditPartner &&
      "As faturas indicam a atuação do Mercado Pago como correspondente da Mercado Crédito Sociedade de Crédito, Financiamento e Investimento S.A. Requer-se a identificação da credora de cada financiamento.",
    Number.isFinite(card?.undisputed) && `O valor incontroverso indicado no relatório para a última fatura é de R$ ${money(card.undisputed)}.`,
    !card && v.DOUBLE_REFUND && `Repetição do indébito em dobro: R$ ${v.DOUBLE_REFUND}.`,
  ].filter(Boolean).join("\n\n");

  const exhibit = itau ? "f" : "e";
  const fields = {
    ...v,
    AUTHOR: `${v.FULL_NAME}, ${v.NATIONALITY}, ${v.MARITAL_STATUS}, ${v.PROFESSION}, portador(a) da Carteira de Identidade n.º ${v.RG}, inscrito(a) no Cadastro de Pessoas Físicas sob o n.º ${v.DOCUMENT}, residente e domiciliado(a) em ${v.ADDRESS}, endereço eletrônico ${v.EMAIL}, telefone ${v.PHONE}, representado(a) por seu(sua) advogado(a) ${qualification}`,
    MORAL_FACTS: moral ? " e a reparação do abalo que a subtração mensal e continuada produziu" : "",
    MORAL_TITLE: moral ? " E INDENIZAÇÃO POR DANO MORAL" : "",
    URGENT_TITLE: urgent ? ", COM PEDIDO DE TUTELA DE URGÊNCIA" : "",
    DEFENDANT: !itau && defendant(summary),
    FACTS: facts,
    CONTRACT: hasInsurance ? "A parte autora impugna a contratação do seguro indicado no relatório." :
      "A parte autora impugna a contratação das rubricas discriminadas no relatório.",
    PERIOD: period,
    DURATION: "A parte autora não sustenta que o dano se presuma da simples cobrança. " +
      (monthCount ? `Há lançamentos impugnados em ${monthCount} ${monthCount === 1 ? "mês documentado" : "meses documentados"}.` : "O período consta da documentação anexa."),
    MORAL: "R$ " + v.MORAL_DAMAGES,
    DAMAGES: lostProfits > 0 ? "no montante de R$ " + v.LOST_PROFITS : "no montante comprovado nos autos",
    SUPPLEMENT: partial ? `, acrescido do que a exibição requerida na alínea “${exhibit}” revelar quanto ao período nele não abrangido, na forma do artigo 14, § 2.º, da Lei n.º 9.099/1995` : "",
    COMPLEMENT: partial ? `, ressalvado o complemento que a exibição da alínea “${exhibit}” revelar` : "",
    PAYOUT: `A transferência será feita à conta de ${firm || counsel}, ${payoutDetails(p)}. O repasse à parte autora observará o contrato de honorários. Conta da parte autora: ${payoutDetails(claimant)}.`,
    NOTICES: `Requer a parte autora que todas as publicações, intimações e notificações sejam realizadas exclusivamente em nome de ${counsel}, sob pena de nulidade.`,
    VALUE: v.CASE_VALUE && v.CASE_VALUE !== "a apurar" ? `Dá-se à causa o valor de R$ ${v.CASE_VALUE}${hasReport ? ", correspondente ao total geral apurado no Relatório Técnico de Auditoria Financeira" : ""}.` : "Valor da causa pendente de apuração e revisão antes do protocolo.",
    SIGNATURE: [lawyer || "Advogado(a) da parte autora — conferir nome e inscrição na OAB", firm].filter(Boolean).join("\n"),
  };

  // Preserve as referências às alíneas nos fundamentos e nos pedidos.
  let text = itau ? itauTemplate : banksTemplate;
  if (!urgent) {
    text = text.replace(/IV\. DA TUTELA DE URGÊNCIA[^]*?(?=V\. DO PAGAMENTO)/, "")
      .replace(/Em sede de tutela[^]*?(?=No mérito, requer)/, "")
      .replace(/^.\) a confirmação, na sentença,.*$/m, "");
  }
  if (!moral) {
    text = text.replace(/III\.[IVX]+\. DO DANO MORAL[^]*?(?=III\.[IVX]+\. DA CORREÇÃO)/, "")
      .replace(/^.\) .*indenização por dano moral, em valor.*$/m, "")
      .replace(itau ? "“h” a “j”" : "“g” a “l”", itau ? "“h” a “i”" : "“g” a “k”");
  }
  if (fixed) {
    fields.FIXED_PAYMENT = `V. DO PAGAMENTO DA CONDENAÇÃO\n\nRequer-se a transferência à conta da parte autora, ${payoutDetails(claimant)}. Os honorários fixos seguem o contrato celebrado.`;
    text = text.replace(/V\. DO PAGAMENTO[^]*?(?=VI\. DOS PEDIDOS)/, "{{FIXED_PAYMENT}}\n\n")
      .replace(/^(.*?\)) que, depositada a quantia.*$/m, "$1 que a quantia seja transferida à parte autora, conforme o Capítulo V.");
  }
  // Os pedidos opcionais podem sair. Renumerar só o capítulo VI e suas remissões.
  const letters = new Map();
  text = text.replace(/VI\. DOS PEDIDOS E REQUERIMENTOS[^]*?(?=VII\. DAS PROVAS)/, section =>
    section.replace(/^([a-z])\)/gm, (_, original) => {
      const letter = String.fromCharCode(97 + letters.size);
      letters.set(original, letter);
      return letter + ")";
    })
  );
  const references = value => value.replace(/“([a-z])”/g, (ref, key) => letters.has(key) ? "“" + letters.get(key) + "”" : ref);
  text = references(text);
  fields.SUPPLEMENT = references(fields.SUPPLEMENT);
  fields.COMPLEMENT = references(fields.COMPLEMENT);
  // Substituição única para que dados do processo não sejam interpretados como modelo.
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key] ?? "").replace(/\n{3,}/g, "\n\n").trim();
}
