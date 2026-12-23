import assert from "node:assert/strict";
import test from "node:test";
import { dfCourtField, dfCourtOptions, dfForumName } from "../assets/jec-df.js";
import { itauCardPetitionText } from "../services/jec-petition-itau-final.mjs";
import { buildJecPetitionHtml } from "../services/jec-petition-pdf.service.mjs";

import {
  buildJecAgentProfile,
  buildCalculationReport,
  evaluateJecSmallClaims,
  getJecManualFilingGuide,
  getJecPortal,
  listJecPortals,
  prepareJecPetition,
  suggestJecClaimValues,
} from "../services/jec-petition.service.mjs";

test("o pedido em dobro e o simples são alternativos e o dano moral entra uma vez", () => {
  const report = buildCalculationReport({items:[{amount:18.90,interest:1.90,correction:0.95,date:"2025-07-10"}]});
  assert.equal(report.updatedPrincipal,21.75);
  assert.equal(report.doubleWithAdjustments,40.65);
  assert.equal(report.damagesAmount,4400);
  assert.equal(report.estimatedClaimValue,4440.65);
});

const sampleCase = {
  candidates: [
    {
      id: "charge-1",
      label: "Proteção Horizonte",
      date: "2026-07-22",
      amount: 39.9,
      answer: "not_recognized",
      sourceFileName: "fatura-julho.pdf",
    },
  ],
  answers: {
    historicalEvidence: "yes",
    historicalDocumentsAvailable: "yes",
    documentAvailability: "complete",
    priorComplaint: "yes",
    priorComplaintDate: "2026-07-23",
    priorComplaintProtocol: "ABC123",
  },
};

const completeClaimant = {
  fullName: "Cliente Teste",
  document: "52998224725",
  rg: "123456789",
  nationality: "brasileiro",
  maritalStatus: "solteiro",
  profession: "analista",
  email: "cliente@example.com",
  phone: "11999999999",
  address: "Rua de Teste, 100",
  city: "São Paulo",
  uf: "SP",
  doubleRefundAmount: "79,80",
  lostProfitsAmount: "0,00",
  moralDamagesAmount: "5000,00",
  caseValue: "5079,80",
};

test("catalog exposes verified entry points for configured JEC routes", () => {
  assert.deepEqual(
    listJecPortals().map((portal) => portal.uf),
    ["SP", "RJ", "MG", "PR", "MT", "DF", "GO", "AC", "AM", "CE", "MA", "PA", "PB", "ES", "SC", "BA", "RO", "RR", "PI", "SE", "PE", "TO", "RN", "AL", "AP", "MS", "RS"],
  );
  assert.match(getJecPortal("SP").startUrl, /tjsp\.jus\.br/);
  assert.match(getJecPortal("RJ").startUrl, /tjrj\.jus\.br/);
  assert.match(getJecPortal("PR").startUrl, /ejud\.tjpr\.jus\.br/);
  assert.match(getJecPortal("MT").startUrl, /atermacao\.tjmt\.jus\.br/);
  assert.match(getJecPortal("DF").startUrl, /tjdft\.jus\.br/);
  assert.match(getJecPortal("GO").startUrl, /orquestrador\.tjgo\.jus\.br/);
  assert.match(getJecPortal("AC").startUrl, /tjac\.jus\.br/);
  assert.match(getJecPortal("AM").startUrl, /tjam\.jus\.br/);
  assert.match(getJecPortal("CE").startUrl, /sisatermacao\.tjce\.jus\.br/);
  assert.match(getJecPortal("MA").startUrl, /tjma\.jus\.br/);
  assert.match(getJecPortal("PA").startUrl, /tjpa\.jus\.br/);
  assert.match(getJecPortal("PB").startUrl, /app\.tjpb\.jus\.br/);
  assert.match(getJecPortal("AP").startUrl, /pje\.tjap\.jus\.br/);
  assert.match(getJecPortal("MS").startUrl, /eproc1g\.tjms\.jus\.br/);
  assert.match(getJecPortal("RS").startUrl, /tjrs\.jus\.br/);
  for (const uf of ["SP", "RJ", "MG", "PR"]) {
    const guide = getJecPortal(uf).guide;
    assert.equal(guide.verifiedAt, "2026-07-27");
    assert.ok(guide.steps.length >= 6);
    assert.ok(guide.humanOnly.length >= 3);
    assert.ok(guide.sources.every((source) => source.startsWith("https://")));
  }
});

test("capital-specific forms are used only for Belo Horizonte and Curitiba", () => {
  assert.match(getJecPortal("MG", { city: "Belo Horizonte" }).startUrl, /docs\.google\.com/);
  assert.match(getJecPortal("MG", { city: "Uberlandia" }).startUrl, /tjmg\.jus\.br/);
  assert.match(getJecPortal("PR", { city: "Curitiba" }).startUrl, /idFormulario=6953/);
  assert.match(getJecPortal("PR", { city: "Londrina" }).startUrl, /ejud\.tjpr\.jus\.br/);
});

test("manual filing guide exposes official links and keeps final submission human", () => {
  const guide = getJecManualFilingGuide("SP", { city: "Sao Paulo" });

  assert.equal(guide.tribunal, "TJSP");
  assert.equal(guide.finalActionHumanOnly, true);
  assert.match(guide.portalUrl, /^https:\/\/.*tjsp\.jus\.br/);
  assert.ok(guide.steps.length >= 5);
  assert.match(guide.steps.at(-1), /pessoalmente/i);
  assert.equal(guide.smallClaims.status, "unknown");
  assert.equal(guide.smallClaims.maximumCaseValueBrl, 32420);
});

test("small-claims policy accepts up to 20 minimum wages and redirects larger cases", () => {
  const atLimit = evaluateJecSmallClaims("32.420,00");
  const aboveLimit = evaluateJecSmallClaims("32.420,01");

  assert.equal(atLimit.status, "eligible");
  assert.equal(atLimit.eligible, true);
  assert.equal(atLimit.referenceYear, 2026);
  assert.equal(atLimit.minimumWageBrl, 1621);
  assert.equal(aboveLimit.status, "above_limit");
  assert.equal(aboveLimit.eligible, false);
  assert.equal(aboveLimit.contact.available, false);
  assert.match(aboveLimit.contact.message, /em breve/i);
});

test("every supported state exposes a complete manual recovery guide", () => {
  for (const portal of listJecPortals()) {
    const guide = getJecManualFilingGuide(portal.uf);
    assert.equal(guide.uf, portal.uf);
    assert.ok(guide.steps.length >= 5);
    assert.match(guide.steps[0], /20 salários mínimos/i);
    assert.equal(guide.finalActionHumanOnly, true);
    assert.match(guide.note, /Relatório Técnico/i);
  }
});

test("petition draft uses the supplied audited-values model", () => {
  const prepared = prepareJecPetition({
    caseData: sampleCase,
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
    generatedAt: new Date("2026-07-27T12:00:00-03:00"),
  });

  assert.equal(prepared.ready, true);
  assert.equal(prepared.template.id, "audited_values");
  assert.equal(prepared.template.sourceModel, 1);
  assert.equal(
    prepared.template.sourceFile,
    "MODELO 1 PETIÇÃO ITAU CLIENTE TEM TODOS EXTRATOS.docx",
  );
  assert.equal(prepared.template.evidenceMode, "complete");
  assert.equal(prepared.disputedCount, 1);
  assert.equal(prepared.knownAmountCount, 1);
  assert.equal(prepared.totalDisputed, 39.9);
  assert.match(prepared.draft, /AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE DÉBITO/);
  assert.match(prepared.draft, /Cliente Teste, brasileiro, solteiro, analista/);
  assert.match(prepared.draft, /R\$\s+79,80/);
  assert.match(prepared.draft, /R\$\s+5\.079,80/);
  assert.doesNotMatch(prepared.draft, /\[PENDENTE:/);
  assert.doesNotMatch(prepared.draft, /\{\{/);
  assert.doesNotMatch(prepared.draft, /\n\s*;\s*\n/);
  assert.deepEqual(prepared.attachments.evidenceFiles, ["fatura-julho.pdf"]);
  assert.equal(prepared.attachments.documentaryCoverage, "complete");

  const profile = buildJecAgentProfile(prepared);
  assert.equal(profile.blockAutomatedSubmit, true);
  assert.match(profile.agentInstructions, /Nunca clique em Enviar Formulário/i);
  assert.match(profile.agentInstructions, /Petição inicial/i);
  assert.match(profile.agentInstructions, /Confirmar ajuizamento/i);
});

test("DF resolves the judicial district for both PDF models", () => {
  const dfClaimant = {
    ...completeClaimant,
    city: "Brasília",
    uf: "DF",
    district: "Águas Claras",
  };
  const model1 = prepareJecPetition({
    caseData: sampleCase,
    uf: "DF",
    city: "Brasília",
    claimant: dfClaimant,
  });
  const model2 = prepareJecPetition({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        documentAvailability: "partial",
      },
    },
    uf: "DF",
    city: "Brasília",
    claimant: dfClaimant,
  });

  for (const prepared of [model1, model2]) {
    assert.equal(prepared.ready, true);
    assert.match(
      prepared.draft,
      /^EXCELENTÍSSIMO\(A\) SENHOR\(A\) DOUTOR\(A\) JUIZ\(A\) DE DIREITO DO ___º JUIZADO ESPECIAL CÍVEL DA CIRCUNSCRIÇÃO JUDICIÁRIA DE ÁGUAS CLARAS DO TRIBUNAL DE JUSTIÇA DO DISTRITO FEDERAL E DOS TERRITÓRIOS/,
    );
    assert.match(buildJecPetitionHtml(prepared), /class="court-address">[^<]+<br>Fórum Des\. Helládio Toledo Monteiro<\/p>/);
    assert.doesNotMatch(prepared.draft, /JUIZADO ESPECIAL CÍVEL DA COMARCA DE BRASÍLIA\/DF/);
  }
  assert.equal(model1.template.sourceModel, 1);
  assert.equal(model2.template.sourceModel, 2);
});

test("DF preserves the residential district and validates the court before generating either petition", () => {
  const prepare = (district, street, judicialDistrict, contractMode) => prepareJecPetition({
    caseData: sampleCase, contractMode,
    claimant: { ...completeClaimant, city: "Brasília", uf: "DF", district, street, judicialDistrict },
  });
  for (const contractMode of [undefined, "success"]) {
    for (const district of ["Setor de Mansões do Lago Norte", "SMLN", "Sudoeste", "Asa Norte"]) {
      const item = prepare(district, "Rua de Teste", "Paranoá", contractMode);
      assert.equal(item.ready, true);
      assert.equal(item.claimant.district, district);
      assert.match(item.draft.split("\n")[1], /Fórum Des\. José Júlio Leal Fagundes/);
      assert.equal(item.claimant.judicialDistrict, "Brasília");
      assert.match(buildJecPetitionHtml(item), /CIRCUNSCRIÇÃO JUDICIÁRIA DE BRASÍLIA/);
    }
    for (const choice of [undefined, "Guará", "texto livre"]) {
      const item = prepare("Areal", "QS 07", choice, contractMode);
      assert.equal(item.ready, false);
      assert.deepEqual(item.missingFields, ["judicialDistrict"]);
    }
    const resolved = prepare("Areal", "QS 07", "Taguatinga", contractMode);
    assert.equal(resolved.ready, true);
    assert.match(resolved.draft, /CIRCUNSCRIÇÃO JUDICIÁRIA DE TAGUATINGA/);
    assert.equal(prepare("Bairro desconhecido", "Rua A", "", contractMode).ready, false);
  }
});

test("TJDFT localities and shared sectors use the official address rules", () => {
  for (const [district, street, expected] of [
    ["Fercal", "", "Sobradinho"], ["Arapoanga", "", "Planaltina"], ["Água Quente", "", "Recanto das Emas"],
    ["Park Way", "", "Núcleo Bandeirante"], ["Sol Nascente", "", "Ceilândia"], ["Riacho Fundo II", "", "Riacho Fundo"],
    ["Vicente Pires", "Rua 01", "Guará"], ["Vicente Pires", "Rua 10", "Águas Claras"],
    ["Areal", "QS 2", "Taguatinga"], ["Areal", "QS 8", "Águas Claras"], ["Areal", "QS 6 Católica", "Taguatinga"],
    ["SIA", "ParkShopping", "Guará"], ["SMAS", "Trecho 3", "Brasília"], ["SMAS", "Trecho 02", "Guará"],
    ["Paranoá", "Quadra 1", "Paranoá"], ["Samambaia Sul", "", "Samambaia"],
    ["Santa Maria", "", "Santa Maria"], ["sao sebastiao", "", "São Sebastião"],
    ["Itapoa", "", "Itapoã"], ["Brazlândia", "", "Brazlândia"], ["Gama", "", "Gama"],
  ]) assert.deepEqual(dfCourtOptions({ district, street }), [expected], district + " " + street);
  const courts = dfCourtOptions({district:"Brasília",city:"Brasília"});
  assert.equal(courts.length,17);
  assert.equal(new Set(courts.map(dfForumName)).size,17);
  for (const court of courts) assert.match(dfForumName(court),/^Fórum Des/);
  assert.equal(dfForumName("texto livre"),"");
  assert.deepEqual(dfCourtOptions({ district: "SIA" }), ["Brasília", "Guará"]);
  assert.equal(dfCourtOptions({ district: "Desconhecido", city: "Brasília" }).length, 17);
  assert.match(dfCourtField({ uf: "DF", district: "Areal" }), /Selecione após conferir no TJDFT/);
  assert.doesNotMatch(dfCourtField({ uf: "SP" }), /<select/);
});

test("non-DF headings remain unchanged and DF requires a district", () => {
  const sp = prepareJecPetition({
    caseData: sampleCase,
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
  });
  const dfWithoutDistrict = prepareJecPetition({
    caseData: sampleCase,
    uf: "DF",
    city: "Brasília",
    claimant: { ...completeClaimant, city: "Brasília", uf: "DF" },
  });

  assert.match(
    sp.draft,
    /^EXCELENTÍSSIMO\(A\) SENHOR\(A\) DOUTOR\(A\) JUIZ\(A\) DE DIREITO DO JUIZADO ESPECIAL CÍVEL DA COMARCA DE São Paulo\/SP/,
  );
  assert.doesNotMatch(sp.draft, /TRIBUNAL DE JUSTIÇA DO DISTRITO FEDERAL/);
  assert.equal(dfWithoutDistrict.ready, false);
  assert.ok(dfWithoutDistrict.missingFields.includes("district"));
  assert.match(dfWithoutDistrict.draft, /\[PENDENTE: COURT_ADDRESS\]/);
});

test("reviewed consumer testimony individualizes both petition PDF models", () => {
  const testimony =
    "Percebi a cobrança de Seguro Alfa ao conferir minha fatura de julho. Não solicitei nem autorizei esse serviço e passei a revisar as faturas anteriores.";
  const withTestimony = {
    ...sampleCase,
    answers: {
      ...sampleCase.answers,
      consumerTestimony: {
        original: "texto original do consumidor",
        refined: testimony,
        reviewed: true,
      },
    },
  };
  const model1 = prepareJecPetition({
    caseData: withTestimony,
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
  });
  const model2 = prepareJecPetition({
    caseData: {
      ...withTestimony,
      answers: {
        ...withTestimony.answers,
        documentAvailability: "partial",
      },
    },
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
  });

  assert.equal(model1.template.sourceModel, 1);
  assert.equal(model2.template.sourceModel, 2);
  for (const prepared of [model1, model2]) {
    assert.match(prepared.draft, /I\. DOS FATOS/);
    assert.match(prepared.draft, /Percebi a cobrança de Seguro Alfa/);
    assert.ok(
      prepared.draft.indexOf(testimony) < prepared.draft.indexOf("II. DA NECESSIDADE DA AÇÃO INDIVIDUAL"),
      "o depoimento deve abrir os fatos antes da fundamentação jurídica",
    );
    assert.doesNotMatch(prepared.draft, /texto original do consumidor/);
    assert.doesNotMatch(prepared.draft, /CONSUMER_TESTIMONY_SECTION/);
  }
});

test("AI claim suggestion uses only evidenced disputed amounts", () => {
  const suggestion = suggestJecClaimValues({ caseData: sampleCase });

  assert.deepEqual(suggestion.values, {
    doubleRefundAmount: "79,80",
    lostProfitsAmount: "",
    moralDamagesAmount: "",
    caseValue: "79,80",
  });
  assert.equal(suggestion.evidencedPrincipal, 39.9);
  assert.equal(suggestion.reviewRequired, true);
  assert.match(suggestion.notes.join("\n"), /R\$ 39,90/);
  assert.match(suggestion.disclaimer, /revisão jurídica/i);
});

test("AI claim suggestion does not capitalize unsupported historical recurrence", () => {
  const suggestion = suggestJecClaimValues({
    caseData: {
      ...sampleCase,
      candidates: [{ ...sampleCase.candidates[0], amount: null }],
      answers: {
        ...sampleCase.answers,
        historicalEvidence: "yes",
        historicalDocumentsAvailable: "no",
      },
    },
  });

  assert.equal(suggestion.values.doubleRefundAmount, "");
  assert.equal(suggestion.values.caseValue, "");
  assert.equal(suggestion.values.lostProfitsAmount, "");
  assert.equal(suggestion.values.moralDamagesAmount, "");
  assert.match(suggestion.notes.join("\n"), /não entrou no cálculo/i);
});

test("AI claim suggestion preserves amounts already supplied for human review", () => {
  const suggestion = suggestJecClaimValues({
    caseData: sampleCase,
    claimant: completeClaimant,
  });

  assert.equal(suggestion.values.doubleRefundAmount, "79,80");
  assert.equal(suggestion.values.lostProfitsAmount, "");
  assert.equal(suggestion.values.moralDamagesAmount, "5.000,00");
  assert.equal(suggestion.values.caseValue, "5.079,80");
});

test("AI claim suggestion uses losses expressly quantified in conversation", () => {
  const suggestion = suggestJecClaimValues({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        reportedLostProfitsAmount: 350,
        requestedMoralDamagesAmount: 2_000,
      },
    },
  });

  assert.equal(suggestion.values.doubleRefundAmount, "79,80");
  assert.equal(suggestion.values.lostProfitsAmount, "350,00");
  assert.equal(suggestion.values.moralDamagesAmount, "2.000,00");
  assert.equal(suggestion.values.caseValue, "2.429,80");
  assert.match(suggestion.notes.join("\n"), /valor informado/i);
});

test("PR guide routes Curitiba banking matters to the official banking option", () => {
  const portal = getJecPortal("PR", { city: "Curitiba" });
  assert.match(portal.guide.steps.join("\n"), /BANCÁRIO/i);
  assert.match(portal.guide.caseNotes.join("\n"), /independentemente do bairro/i);
});

test("petition preparation reports every field needed before PDF generation", () => {
  const incomplete = prepareJecPetition({ caseData: sampleCase, uf: "SP", claimant: {} });
  assert.equal(incomplete.ready, false);
  assert.ok(incomplete.missingFields.includes("document"));
  assert.ok(incomplete.missingFields.includes("address"));
  assert.ok(incomplete.missingFields.includes("doubleRefundAmount"));
  assert.match(incomplete.draft, /\[PENDENTE: FULL_NAME\]/);

  const unsupported = prepareJecPetition({ caseData: sampleCase, uf: "XX", claimant: {} });
  assert.equal(unsupported.unsupported, true);
});

test("petition omits optional claims that do not have a positive reviewed value", () => {
  const prepared = prepareJecPetition({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        historicalDocumentsAvailable: "no",
        documentAvailability: "partial",
      },
    },
    uf: "SP",
    city: "São Paulo",
    claimant: {
      ...completeClaimant,
      historicalDocumentsAvailable: "no",
      lostProfitsAmount: "",
      moralDamagesAmount: "",
      caseValue: "79,80",
    },
  });

  assert.equal(prepared.ready, true);
  assert.doesNotMatch(prepared.draft, /\[PENDENTE: (?:LOST_PROFITS|MORAL_DAMAGES)\]/);
  assert.doesNotMatch(prepared.draft, /Condenar a Ré ao pagamento de Lucros Cessantes[^\n]*R\$/i);
  assert.doesNotMatch(prepared.draft, /Condenar a Ré ao pagamento de Danos Morais[^\n]*R\$/i);
  assert.doesNotMatch(prepared.draft, /R\$\s+0,00/);
  assert.match(prepared.warnings.join("\n"), /Danos morais não foram incluídos/i);
});

test("petition validates CPF and composes a structured address", () => {
  const structured = prepareJecPetition({
    caseData: sampleCase,
    uf: "SP",
    city: "São Paulo",
    claimant: {
      ...completeClaimant,
      address: "",
      postalCode: "01310-100",
      street: "Avenida Paulista",
      addressNumber: "1000",
      addressComplement: "Conjunto 10",
      district: "Bela Vista",
    },
  });

  assert.equal(structured.ready, true);
  assert.equal(
    structured.claimant.address,
    "Avenida Paulista, 1000 - Conjunto 10 - Bela Vista - São Paulo/SP - 01310-100",
  );
  assert.match(structured.draft, /529\.982\.247-25/);
  assert.match(structured.draft, /\(11\) 99999-9999/);

  const invalidCpf = prepareJecPetition({
    caseData: sampleCase,
    uf: "SP",
    claimant: { ...completeClaimant, document: "111.111.111-11" },
  });
  assert.ok(invalidCpf.missingFields.includes("document"));
});

test("petition metadata does not invent a total for a charge without amount", () => {
  const prepared = prepareJecPetition({
    caseData: {
      ...sampleCase,
      candidates: [{ ...sampleCase.candidates[0], amount: null }],
    },
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
  });

  assert.equal(prepared.knownAmountCount, 0);
  assert.equal(prepared.totalDisputed, 0);
  assert.match(prepared.draft, /R\$\s+79,80/);
});

test("journey without historical statements selects the supplied exhibition model", () => {
  const prepared = prepareJecPetition({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        historicalDocumentsAvailable: "no",
        documentAvailability: "partial",
      },
    },
    uf: "SP",
    city: "São Paulo",
    claimant: {
      ...completeClaimant,
      historicalDocumentsAvailable: "no",
    },
  });

  assert.equal(prepared.journey, "without_historical_documents");
  assert.equal(prepared.template.id, "document_exhibition");
  assert.equal(prepared.template.sourceModel, 2);
  assert.equal(
    prepared.template.sourceFile,
    "MODELO 2 ITAU CLIENTE TEM PARTE OU NÃO TEM EXTRATOS.docx",
  );
  assert.equal(prepared.template.evidenceMode, "partial_or_absent");
  assert.ok(
    prepared.template.reviewNotes.some((note) =>
      /recorrência relatada/i.test(note),
    ),
  );
  assert.doesNotMatch(prepared.draft, /23\.?156/);
  assert.match(
    prepared.draft,
    /AÇÃO DECLARATÓRIA DE INEXISTÊNCIA DE RELAÇÃO JURÍDICA C\/C EXIBIÇÃO INCIDENTAL DE DOCUMENTOS/i,
  );
  assert.match(prepared.draft, /somente parte dos extratos\/faturas/i);
  assert.match(prepared.draft, /Proteção Horizonte/i);
  assert.match(prepared.draft, /22\/07\/2026/i);
  assert.match(prepared.draft, /permanecem sujeitas à prova/i);
  assert.match(prepared.draft, /deferimento da EXIBIÇÃO INCIDENTAL DE DOCUMENTOS/i);
  assert.doesNotMatch(prepared.draft, /auditoria analítica de seus extratos e faturas/i);
  assert.doesNotMatch(prepared.draft, /totalizando o valor atualizado/i);
  assert.doesNotMatch(prepared.draft, /R\$\s+0,00/);
  assert.doesNotMatch(prepared.draft, /Condenar a Ré ao pagamento de Lucros Cessantes[^\n]*R\$/i);
  assert.deepEqual(prepared.attachments.evidenceFiles, ["fatura-julho.pdf"]);
  assert.equal(prepared.attachments.documentaryCoverage, "partial");
});

test("DF guide uses the verified NUPEVI email flow after the petition PDF", () => {
  const portal = getJecPortal("DF");
  const guide = getJecManualFilingGuide("DF", { caseValue: "5.079,80" });

  assert.equal(portal.guide.verifiedAt, "2026-08-07");
  assert.equal(guide.finalActionHumanOnly, true);
  assert.match(guide.portalUrl, /^https:\/\/www\.tjdft\.jus\.br/);
  assert.match(guide.steps.join(" "), /NUPEVI/i);
  assert.match(guide.steps.join(" "), /peticionarnojuizado@tjdft\.jus\.br/i);
  assert.match(guide.steps.join(" "), /e-mail.*cadastrado no PJe/i);
  assert.match(guide.steps.join(" "), /audiência de conciliação/i);
  assert.equal(guide.smallClaims.status, "eligible");
  assert.ok(portal.guide.sources.length >= 2);
});

test("petition above the small-claims limit keeps the PDF but blocks portal automation", () => {
  const prepared = prepareJecPetition({
    caseData: sampleCase,
    uf: "DF",
    city: "Brasília",
    claimant: { ...completeClaimant, uf: "DF", city: "Brasília", district: "Asa Sul", caseValue: "40.000,00" },
  });

  assert.equal(prepared.ready, true);
  assert.equal(prepared.smallClaimsEligibility.status, "above_limit");
  assert.equal(prepared.manualFiling.smallClaims.status, "above_limit");
  assert.match(prepared.warnings.join(" "), /ultrapassa o limite operacional/i);
  assert.equal(buildJecAgentProfile(prepared), null);
});

test("explicit partial coverage always selects Model 2 even when historical documents exist", () => {
  const prepared = prepareJecPetition({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        historicalDocumentsAvailable: "yes",
        documentAvailability: "partial",
      },
    },
    uf: "SP",
    city: "SÃ£o Paulo",
    claimant: completeClaimant,
  });

  assert.equal(prepared.journey, "with_historical_documents");
  assert.equal(prepared.template.id, "document_exhibition");
  assert.equal(prepared.template.sourceModel, 2);
  assert.equal(prepared.attachments.documentaryCoverage, "partial");
  assert.match(prepared.warnings.join("\n"), /prova . parcial/i);
});

test("document-exhibition model never invents values when no statement was supplied", () => {
  const prepared = prepareJecPetition({
    caseData: {
      candidates: [],
      answers: {
        historicalEvidence: "unknown",
        historicalDocumentsAvailable: "no",
        documentAvailability: "none",
      },
    },
    uf: "SP",
    city: "São Paulo",
    claimant: {
      ...completeClaimant,
      historicalDocumentsAvailable: "no",
      doubleRefundAmount: "",
      moralDamagesAmount: "0",
      caseValue: "",
    },
  });

  assert.equal(prepared.ready, false);
  assert.equal(prepared.template.id, "document_exhibition");
  assert.equal(prepared.template.sourceModel, 2);
  assert.equal(prepared.knownAmountCount, 0);
  assert.ok(prepared.missingFields.includes("disputedCharge"));
  assert.ok(prepared.missingFields.includes("caseValue"));
  assert.match(prepared.draft, /Nenhum valor foi estimado pela IA AUDITA/i);
  assert.doesNotMatch(prepared.draft, /R\$\s+3\.420,00/);
  assert.doesNotMatch(prepared.draft, /R\$\s+6\.840,00/);
  assert.doesNotMatch(prepared.draft, /R\$\s+10\.000,00/);
  assert.doesNotMatch(prepared.draft, /R\$\s+15\.000,00/);
  assert.doesNotMatch(prepared.draft, /R\$\s+20\.000,00/);
  assert.deepEqual(prepared.attachments.evidenceFiles, []);
  assert.equal(prepared.attachments.documentaryCoverage, "none");
  assert.match(prepared.warnings.join("\n"), /nenhum valor é estimado/i);
});

test("document-exhibition model includes optional claims only when a positive value is supplied", () => {
  const prepared = prepareJecPetition({
    caseData: {
      ...sampleCase,
      answers: {
        ...sampleCase.answers,
        historicalDocumentsAvailable: "no",
        documentAvailability: "partial",
      },
    },
    uf: "SP",
    city: "São Paulo",
    claimant: {
      ...completeClaimant,
      historicalDocumentsAvailable: "no",
      lostProfitsAmount: "350,00",
      moralDamagesAmount: "2000,00",
      caseValue: "2429,80",
    },
  });

  assert.equal(prepared.ready, true);
  assert.match(prepared.draft, /Lucros Cessantes/i);
  assert.match(prepared.draft, /R\$\s+350,00/);
  assert.match(prepared.draft, /Danos Morais/i);
  assert.match(prepared.draft, /R\$\s+2\.000,00/);
  assert.doesNotMatch(prepared.draft, /R\$\s+0,00/);
});

test("journey with historical statements selects the supplied audited model", () => {
  const prepared = prepareJecPetition({
    caseData: sampleCase,
    uf: "SP",
    city: "São Paulo",
    claimant: completeClaimant,
  });

  assert.equal(prepared.journey, "with_historical_documents");
  assert.equal(prepared.template.id, "audited_values");
  assert.match(
    prepared.draft,
    /auditoria técnica profunda por meio da plataforma IA AUDITA/i,
  );
});

test("chat UI focuses the JEC secure intake returned by the AI tool", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../app.js", import.meta.url), "utf8");

  assert.match(source, /data-chat-jec=/);
  assert.match(source, /function activateJecIntake/);
  assert.match(source, /pendingJecFocusCaseId/);
  assert.match(source, /panel\.scrollIntoView/);
  assert.match(source, /state\.open \|\| state\.prepared/);
  assert.match(source, /\/api\/jec\/petitions\/submit/);
  assert.match(source, /Gerar Relatório Técnico em PDF/);
  assert.match(source, /data-jec-monitoring-form/);
  assert.match(source, /\/api\/integrations\/direct-data\/tj\/processes/);
  assert.match(source, /Acessar portal oficial/);
  assert.match(source, /Conhecer suporte profissional/);
  assert.doesNotMatch(source, /data-jec-action="open"/);
  assert.doesNotMatch(source, /Abrir portal assistido/);
  assert.match(source, /Sugestão da IA/);
  assert.match(source, /suggestion\.notes/);
  assert.match(source, /\/api\/user\/profile/);
  assert.match(source, /data-jec-mask="cpf"/);
  assert.match(source, /name="postalCode"/);
  assert.match(source, /Salvar estes dados no meu perfil/);
});

test("JEC browser is disabled by default while PDF and manual filing stay available", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../server.mjs", import.meta.url), "utf8");

  assert.match(source, /AUDITA_JEC_BROWSER_ENABLED/);
  assert.match(source, /jec_browser_temporarily_disabled/);
  assert.match(source, /O envio assistido esta temporariamente desativado/);
});

test("petição Itaú de 20/12 adapta honorários, prova e urgência à contratação", () => {
  const withCounsel = (mode, answers) => prepareJecPetition({
    contractMode: mode,
    claimant: completeClaimant,
    caseData: { ...sampleCase, answers: { ...sampleCase.answers, ...answers } },
  });
  const success = withCounsel("success", { currentChargeActive: "yes" });
  assert.equal(success.ready, true);
  assert.match(success.draft, /BANCO ITAUCARD S\.A\.[\s\S]+ITAÚ UNIBANCO S\.A\./);
  assert.match(success.draft, /I\.II\. DA DISPENSA DA AUDIÊNCIA/);
  assert.match(success.draft, /IV\. DA TUTELA DE URGÊNCIA/);
  assert.match(success.draft, /m\) que, depositada.*levantamento integral.*conta do advogado/);
  assert.equal(buildJecPetitionHtml(success).match(/<figure>/g)?.length, 3);
  assert.match(success.draft, /Imagem 3: cláusulas 4 e 4\.4/);
  assert.match(success.draft, /ABC123/);
  assert.match(success.draft, /Rua de Teste, 100/);
  assert.equal(success.template.sourceModel, 1);
  assert.equal(success.template.revision, "2026-12-20");
  assert.match(success.draft, /Dá-se à causa o valor de R\$ 5\.079,80/);
  assert.doesNotMatch(success.draft, /Jus Postulandi|__AUDITA|«|PENDENTE:|\(mês|Brasília\/DF|complemento que a exibição/);

  const fixed = withCounsel("fixed", {
    documentAvailability: "partial", priorComplaint: "no", currentChargeActive: "no",
  });
  assert.equal(fixed.template.sourceModel, 2);
  assert.match(fixed.draft, /honorários fixos/);
  assert.match(fixed.draft, /meses faltantes.*07\/2026/);
  assert.match(fixed.draft, /Proteção Horizonte/);
  assert.doesNotMatch(fixed.draft, /ABC123|__AUDITA|30%|70%|tutela de urgência/i);
});

test("levantamento Itaú usa os dados do beneficiário em separado e rejeita conta incompleta", () => {
  const account = { payoutBank: "Banco Modelo", payoutAgency: "0042", payoutAccount: "000789-X", payoutType: "poupança" };
  const prepare = (fields) => prepareJecPetition({
    contractMode: "success", caseData: sampleCase,
    claimant: { ...completeClaimant, bankAgency: "9876", ...fields },
    legalProvider: { fullName:"Advogado Teste", oabNumber:"12345", oabUf:"SP", firmName:"Escritório Exemplo",
      payoutBank:"Banco de Testes", payoutAgency:"0055", payoutAccount:"00233-4", payoutType:"corrente", payoutPix:"teste@example.test" }
  });
  const data = prepare(account);
  assert.equal(data.ready, true);
  assert.match(data.draft, /Banco Modelo, agência 0042, conta poupança n.º 000789-X/);
  assert.match(data.draft, /Escritório Exemplo, banco Banco de Testes, agência 0055, conta corrente n.º 00233-4, chave Pix teste@example.test/);
  assert.match(data.draft, /Advogado Teste, OAB\/SP n.º 12345/);
  assert.match(data.draft, /agência 9876/);
  assert.match(data.draft, /III\.VII\. DAS PERDAS E DANOS E DO DANO EMERGENTE/);
  assert.match(data.draft, /III\.IX\. DA CORREÇÃO MONETÁRIA E DOS JUROS DE MORA/);
  assert.match(data.draft, /V\. DO PAGAMENTO DA CONDENAÇÃO E DO LEVANTAMENTO PELO ADVOGADO/);
  assert.doesNotMatch(data.draft, /a revisão dos juros remuneratórios|70%|30%|\{\{/);
  assert.equal(data.template.sourceFile, "PETICAO ITAU FINALIZADA (20.12) (1).pdf");
  assert.doesNotMatch(data.draft, /\(período\)|\(número\)|\(quantidade\)|\(chave\)|\(CPF\)|não existe contrato de seguro/i);
  for (const [key, value] of [["payoutBank","<div>"],["payoutBank","X".repeat(121)],["payoutAgency",""],["payoutAccount","X-"],
    ["payoutPix","a\nb"],["payoutType","inválido"],["payoutAgency",{}]]) {
    const invalid = prepare({...account, [key]:value});
    assert.equal(invalid.ready, false);
    assert.ok(invalid.missingFields.includes(key));
    assert.equal(invalid.claimant.payoutBank, undefined);
  }
  const later = prepare({});
  assert.equal(later.ready, true);
  assert.match(later.draft, /dados bancários a informar nos autos/);
});

test("minuta do cartão Itaú aplica a petição de 20/12 sem criar seguro ou juros desconhecidos", () => {
  const s = { invoiceCount: 2, disputedCount: 1, feeMonths: ["2026-02"], feeLabels: ["Tarifa emergencial"],
    period: "01/2026 a 02/2026", pendingCount: 0, missingMonths: [], values: { claim: 4410, fees: 5, moralDamages:4400, undisputed:21.45 }};
  const text = itauCardPetitionText({...completeClaimant, analysisSummary:s});
  assert.match(text,/Tarifa emergencial.*02\/2026/);
  assert.match(text,/Dá-se à causa o valor de R\$ 4\.410,00/);
  assert.match(text,/dano moral, em valor não inferior a R\$ 4\.400,00/);
  assert.match(text,/incontroverso indicado no relatório para a última fatura é de R\$ 21,45/);
  assert.doesNotMatch(text,/undefined|\(mês|\(número|\(quantidade|tutela de urgência|Não existe contrato de seguro|sob o protocolo n.º/);
  const partial = itauCardPetitionText({...completeClaimant,analysisSummary:{...s, pendingCount:1, missingMonths:["2025-12"],
    values:{...s.values,claim:null,undisputed:null}}});
  assert.match(partial,/Valor da causa pendente/);
  assert.match(partial,/12\/2025/);
  assert.doesNotMatch(partial,/4\.410,00/);
});
