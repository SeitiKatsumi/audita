import assert from "node:assert/strict";
import test from "node:test";

import {
  createItauRefundService,
  readItauRegistration,
  detectItauCandidateCharges,
  evaluateItauCase,
  extractItauSearchableEntries,
  findDirectedItauEntries,
  updateItauCaseSnapshot,
} from "../services/itau-refund.service.mjs";

test("cadastro Itaú conserva dados válidos, descarta campos fora do escopo e não envia nomes de arquivo", async () => {
  let calls=0;
  const client={responses:{async create(input) {
    calls++;
    assert.equal(input.store,false);
    assert.equal(input.text.format.strict,true);
    assert.deepEqual(input.input[0].content.map(item=>item.type),["input_file","input_image"]);
    assert.ok(!JSON.stringify(input).includes("nome-privado"));
    return {output_text:JSON.stringify({
      fullName:"  Pessoa  de Teste ",rg:"ab-123",document:"000.000.000-00",nationality:"brasileira",
      postalCode:"01001-000",uf:"sp",street:"Praça de teste",powerOfAttorneyAccepted:true,caseValue:500
    }), usage:{input_tokens:120,output_tokens:38}};
  }}};
  const pdf={bytes:Buffer.from("%PDF-1.4"),name:"nome-privado.pdf"};
  const jpg={bytes:Buffer.from([255,216,255,224])};
  const result=await readItauRegistration([pdf,jpg],{env:{},client});
  assert.deepEqual(result.fields,{fullName:"Pessoa de Teste",rg:"AB-123",nationality:"Brasileiro(a)",
    postalCode:"01001000",uf:"SP",street:"Praça de teste"});
  assert.equal(result.usage.inputUnits,120);
  await assert.rejects(readItauRegistration([pdf,{bytes:Buffer.from("texto")}],{env:{},client}),{code:"JEC_PDF_ATTACHMENT_INVALID_TYPE"});
  await assert.rejects(readItauRegistration([pdf],{env:{},client}),{code:"JEC_PDF_ATTACHMENT_REQUIRED"});
  assert.equal(calls,1);
});

test("detects every recurring catalog charge with normalized matching", () => {
  const candidates = detectItauCandidateCharges(
    [
      "14/09/2024 PROTEÇÃO FINANCEIRA / PERDA DE RENDA R$ 18,90",
      "14/10/2024 protecao financeira / perda de renda R$ 18,90",
    ].join(" "),
  );

  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].label, "Protecao Financeira / Perda de Renda");
  assert.equal(candidates[0].amount, 18.9);
  assert.equal(candidates[0].answer, "not_recognized");
  assert.equal(candidates[1].date, "2024-10-14");
});

test("does not flag an ordinary card purchase", () => {
  const candidates = detectItauCandidateCharges(
    "05/04/2025 SUPERMERCADO CENTRAL R$ 214,70 06/04/2025 POSTO AVENIDA R$ 180,00",
  );

  assert.deepEqual(candidates, []);
});

test("does not flag generic subscriptions or simulated recurring charges", () => {
  const candidates = detectItauCandidateCharges([
    "18/07/2026 StreamPlay Assinatura mensal R$ 34,90",
    "25/07/2026 Lancamento recorrente simulado R$ 10,95",
    "26/07/2026 Pacote mensal de servicos bancarios R$ 12,00",
  ].join(" "));

  assert.deepEqual(candidates, []);
});

test("extracts searchable transactions without classifying them as candidates", () => {
  const entries = extractItauSearchableEntries([
    "18/07/2026 StreamPlay Assinatura mensal -R$ 34,90",
    "22/07/2026 Protecao Horizonte Seguro -R$ 39.90",
  ].join("\n"));

  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], {
    description: "StreamPlay Assinatura mensal",
    date: "2026-07-18",
    amount: 34.9,
    evidence: "18/07/2026 StreamPlay Assinatura mensal -R$ 34,90",
  });
  assert.equal(findDirectedItauEntries(entries, "stream play")[0].matchMethod, "fuzzy");
});

test("consumer confirmation changes a candidate into a possible unauthorized charge", () => {
  const result = evaluateItauCase({
    candidates: [
      {
        id: "charge-1",
        label: "Seguro Fatura Protegida",
        date: "2024-09-14",
        amount: 18.9,
        answer: "not_recognized",
      },
    ],
    answers: {
      priorComplaint: "unknown",
      continuedAfterCancellation: "no",
      bankPromisedRefund: "no",
      duplicateCharge: "no",
    },
  });

  assert.equal(result.classification, "possible_unauthorized");
  assert.equal(result.risk, "medio");
  assert.equal(result.totalDisputed, 18.9);
  assert.equal(result.administrativeRequest, undefined);
  assert.match(result.nextActions.join(" "), /Juizado Especial/i);
  assert.doesNotMatch(result.nextActions.join(" "), /administrativ|protocolo/i);
});

test("continued billing after cancellation is treated as a strong signal", () => {
  const result = evaluateItauCase({
    candidates: [
      {
        id: "charge-1",
        label: "Seguro Renda Premiada",
        date: "2025-06-10",
        amount: 22,
        answer: "not_recognized",
      },
    ],
    answers: {
      priorComplaint: "yes",
      priorComplaintDate: "2025-11-02",
      continuedAfterCancellation: "yes",
      bankPromisedRefund: "no",
      duplicateCharge: "no",
    },
  });

  assert.equal(result.classification, "strong_indication");
  assert.equal(result.risk, "alto");
  assert.equal(result.agreementStatus, "historical_context_only");
  assert.match(result.agreementLabel, /via judicial/i);
});

test("a 2026 charge is outside the collective agreement regardless of prior complaint", () => {
  const result = evaluateItauCase({
    candidates: [
      {
        id: "charge-2026",
        label: "Protecao Horizonte",
        date: "2026-07-22",
        amount: 39.9,
        answer: "not_recognized",
      },
    ],
    answers: {
      historicalEvidence: "no",
      priorComplaint: "no",
    },
  });

  assert.equal(result.agreementStatus, "outside_period");
  assert.match(result.agreementLabel, /fora do per[ií]odo/i);
  assert.doesNotMatch(result.nextActions.join(" "), /reclamacao anterior.*18\/12\/2025/i);
});

test("legacy complaint evidence is preserved without blocking the judicial path", () => {
  const updated = updateItauCaseSnapshot(
    {
      id: "approximate-complaint",
      status: "review_required",
      candidates: [
        {
          id: "charge-1",
          label: "Seguro Fatura Protegida",
          date: "2025-07-10",
          amount: 18.9,
          answer: "not_recognized",
        },
      ],
      answers: {
        priorComplaint: "yes",
      },
    },
    {
      priorComplaintDateApproximate: "2025-11",
      priorComplaintDateStatus: "approximate",
      priorComplaintProtocolStatus: "unavailable",
    },
  );

  assert.equal(updated.answers.priorComplaintDateApproximate, "2025-11");
  assert.equal(updated.answers.priorComplaintDateStatus, "approximate");
  assert.equal(updated.answers.priorComplaintProtocolStatus, "unavailable");
  assert.equal(updated.evaluation.agreementStatus, "historical_context_only");
  assert.match(updated.evaluation.agreementLabel, /via judicial/i);
  assert.match(updated.evaluation.nextActions.join(" "), /Juizado Especial/i);
  assert.doesNotMatch(updated.evaluation.nextActions.join(" "), /e-mail|SMS|administrativ/i);
});

test("legacy complaint date is not used to gate the current judicial path", () => {
  const result = evaluateItauCase({
    candidates: [
      {
        id: "charge-1",
        label: "Seguro Fatura Protegida",
        date: "2025-07-10",
        amount: 18.9,
        answer: "not_recognized",
      },
    ],
    answers: {
      priorComplaint: "yes",
      priorComplaintDateStatus: "unknown",
      priorComplaintProtocolStatus: "unavailable",
    },
  });

  assert.equal(result.agreementStatus, "historical_context_only");
  assert.match(result.agreementLabel, /via judicial/i);
  assert.doesNotMatch(result.agreementLabel, /reclamação|informe a data/i);
});

test("a saved chat snapshot can continue after the in-memory case expires", () => {
  const updated = updateItauCaseSnapshot(
    {
      id: "expired-case",
      status: "review_required",
      candidates: [
        { id: "protection", label: "Protecao Horizonte", date: "2026-07-22", answer: "not_recognized" },
        { id: "stream", label: "StreamPlay", date: "2026-07-18", answer: "pending" },
      ],
      answers: { historicalEvidence: "pending", priorComplaint: "pending" },
    },
    {
      candidateAnswers: { stream: "recognized" },
      historicalEvidence: "no",
    },
  );

  assert.equal(updated.candidates[1].answer, "recognized");
  assert.equal(updated.answers.historicalEvidence, "no");
  assert.equal(updated.evaluation.agreementStatus, "outside_period");
});

test("service keeps only normalized findings and supports an authenticated review", async () => {
  const service = createItauRefundService({
    now: () => Date.UTC(2026, 6, 23, 12),
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2025",
      candidate_charges: [
        {
          label: "Protecao Financeira",
          description: "PROTECAO FINANCEIRA / PERDA DE RENDA",
          category: "seguro",
          date: "2025-07-10",
          amount: 12.5,
          evidence: "Lancamento recorrente identificado.",
          reason: "Produto de seguro que exige confirmacao do titular.",
          confidence: "high",
        },
      ],
      notes: [],
      model: "test-model",
      usage: { inputUnits: 10, outputUnits: 5, totalUnits: 15 },
    }),
  });

  const analyzed = await service.analyze({
    buffer: Buffer.from("Documento financeiro sem dados adicionais."),
    fileName: "fatura.txt",
    mimeType: "text/plain",
    tenantId: "tenant-a",
    userId: "user-a",
  });
  assert.equal(analyzed.case.candidates.length, 1);
  assert.equal(analyzed.case.document.processedBy, "openai_and_rules");
  assert.equal("rawText" in analyzed.case, false);
  assert.equal("searchEntries" in analyzed.case, false);

  const candidate = analyzed.case.candidates[0];
  const updated = service.updateCase(
    analyzed.case.id,
    {
      candidateAnswers: { [candidate.id]: "not_recognized" },
      historicalEvidence: "yes",
      priorComplaint: "yes",
      priorComplaintDate: "2025-10-01",
    },
    { tenantId: "tenant-a", userId: "user-a" },
  );
  assert.equal(updated.case.evaluation.classification, "possible_unauthorized");
  assert.equal(updated.case.evaluation.agreementStatus, "historical_context_only");
  assert.equal(updated.case.answers.historicalEvidence, "yes");

  assert.equal(
    service.getCase(analyzed.case.id, { tenantId: "tenant-b", userId: "user-a" }).forbidden,
    true,
  );
});

test("directed search rejects descriptions outside the closed catalog", async () => {
  const service = createItauRefundService({
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2026",
      candidate_charges: [],
      searchable_entries: [
        {
          description: "StreamPlay Assinatura mensal",
          date: "2026-07-18",
          amount: 34.9,
          evidence: "18/07/2026 StreamPlay Assinatura mensal -R$ 34,90",
        },
      ],
      notes: [],
      model: "test-model",
    }),
  });
  const analyzed = await service.analyze({
    buffer: Buffer.from("Documento sem catalogo local."),
    fileName: "julho.txt",
    mimeType: "text/plain",
    tenantId: "tenant-a",
    userId: "user-a",
  });
  assert.equal(analyzed.case.candidates.length, 0);

  const result = service.searchCases(
    [analyzed.case.id],
    "StreamPlay",
    { tenantId: "tenant-a", userId: "user-a" },
  );
  assert.equal(result.matches.length, 0);
  assert.equal(result.cases.length, 0);
});

test("AI findings outside the closed catalog are discarded", async () => {
  const service = createItauRefundService({
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2026",
      candidate_charges: [
        {
          label: "Protecao Horizonte",
          description: "Protecao Horizonte",
          category: "seguro",
          date: "2026-07-22",
          amount: 39.9,
          evidence: "22/07/2026 Protecao Horizonte -R$ 39,90",
          reason: "Seguro para confirmacao.",
          confidence: "high",
        },
      ],
      searchable_entries: [
        {
          description: "StreamPlay Assinatura mensal",
          date: "2026-07-18",
          amount: 34.9,
          evidence: "18/07/2026 StreamPlay Assinatura mensal -R$ 34,90",
        },
      ],
      notes: [],
      model: "test-model",
    }),
  });
  const analyzed = await service.analyze({
    buffer: Buffer.from("Documento financeiro."),
    fileName: "julho.txt",
    mimeType: "text/plain",
  });
  assert.equal(analyzed.case.candidates.length, 0);
});

test("directed search without document evidence creates no candidate", async () => {
  const service = createItauRefundService({
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2026",
      candidate_charges: [],
      searchable_entries: [],
      notes: [],
      model: "test-model",
    }),
  });
  const analyzed = await service.analyze({
    buffer: Buffer.from("18/07/2026 Mercado Central -R$ 100,00"),
    fileName: "julho.txt",
    mimeType: "text/plain",
  });
  const result = service.searchCases([analyzed.case.id], "StreamPlay");

  assert.equal(result.matches.length, 0);
  assert.equal(result.cases.length, 0);
});

test("reconciles the same charge found by AI and local rules without duplication", async () => {
  const service = createItauRefundService({
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2025",
      candidate_charges: [
        {
          label: "PROTECAO FINANCEIRA",
          description: "Protecao Financeira / Perda de Renda",
          category: "seguro",
          date: "2025-07-12",
          amount: 18.9,
          evidence: "Leitura visual do lancamento.",
          reason: "Seguro que deve ser confirmado pelo titular.",
          confidence: "high",
        },
      ],
      notes: [],
      model: "test-model",
    }),
  });

  const analyzed = await service.analyze({
    buffer: Buffer.from("11/07/2025 PROTECAO FINANCEIRA / PERDA DE RENDA R$ 18,90"),
    fileName: "fatura.txt",
    mimeType: "text/plain",
  });

  assert.equal(analyzed.case.candidates.length, 1);
  assert.equal(analyzed.case.candidates[0].date, "2025-07-11");
  assert.equal(analyzed.case.candidates[0].amount, 18.9);
});

test("reconciles an AI label with extra insurance wording against the catalog", async () => {
  const service = createItauRefundService({
    aiAnalyzer: async () => ({
      document_readable: true,
      institution_mentioned: true,
      billing_period: "07/2025",
      candidate_charges: [
        {
          label: "SEGURO CARTAO PROTEGIDO",
          description: "Cartao Protegido",
          category: "seguro",
          date: "2025-07-11",
          amount: 18.9,
          evidence: "Leitura visual do lancamento.",
          reason: "Seguro que deve ser confirmado pelo titular.",
          confidence: "high",
        },
      ],
      notes: [],
      model: "test-model",
    }),
  });

  const analyzed = await service.analyze({
    buffer: Buffer.from("11/07/2025 SEGURO CARTAO PROTEGIDO R$ 18,90"),
    fileName: "fatura.txt",
    mimeType: "text/plain",
  });

  assert.equal(analyzed.case.candidates.length, 1);
  assert.equal(analyzed.case.candidates[0].label, "Cartao/Bolsa Protegida, Perda e Roubo");
  assert.equal(analyzed.case.candidates[0].amount, 18.9);
});

test("rejects unsupported document formats", async () => {
  const service = createItauRefundService({ aiAnalyzer: async () => ({ unavailable: true }) });
  const result = await service.analyze({
    buffer: Buffer.from("arquivo"),
    fileName: "arquivo.exe",
    mimeType: "application/octet-stream",
  });

  assert.equal(result.invalid, true);
  assert.equal(result.reason, "unsupported_document_type");
});

test("times out a stalled visual analysis without reporting a false clean result", async () => {
  const service = createItauRefundService({
    env: { ITAU_ANALYSIS_TIMEOUT_MS: "20" },
    aiAnalyzer: async () => new Promise(() => {}),
  });

  const startedAt = Date.now();
  const result = await service.analyze({
    buffer: Buffer.from("fake-image-bytes"),
    fileName: "extrato.png",
    mimeType: "image/png",
  });

  assert.ok(Date.now() - startedAt < 1_000);
  assert.equal(result.case.status, "unreadable");
  assert.equal(result.case.document.processedBy, "analysis_unavailable");
  assert.equal(result.case.candidates.length, 0);
  assert.match(result.aiError, /excedeu/i);
  assert.match(result.case.notes.join(" "), /nenhum resultado foi presumido/i);
});

test("Itaú binds a single commercial choice to the owner and the complete batch without charging on success", async () => {
  const service = createItauRefundService({ aiAnalyzer: async () => ({ unavailable: true }) });
  const owner = { tenantId: "demo", userId: "holder" };
  const analyze = async () => (await service.analyze({
    ...owner, fileName: "ficticio.txt", mimeType: "text/plain",
    buffer: Buffer.from("14/09/2024 PROTEÇÃO FINANCEIRA / PERDA DE RENDA R$ 18,90"),
  })).case.id;
  const ids = [await analyze(), await analyze()];
  const choose = (mode, auth = owner, batch = ids) =>
    service.selectContract(batch, auth, mode, () => assert.fail("no checkout expected"));
  assert.ok((await choose("success", { ...owner, userId: "other" })).invalid);
  assert.ok((await choose("success", { ...owner, tenantId: "other" })).invalid);
  assert.ok((await choose("free")).invalid);
  assert.ok((await service.selectContract(ids, owner, "fixed", () => ({ unavailable: true }))).unavailable);
  assert.equal((await choose("success")).access.mode, "success");
  assert.equal((await choose("success")).access.entitled, true);
  assert.equal(service.getCase(ids[1], owner).case.selection.mode, "success");
  assert.ok((await choose("success", owner, ids.slice(0, 1))).invalid);
  assert.ok((await choose("fixed")).invalid);
  const fresh = [await analyze()];
  const fixed = service.selectContract(fresh, owner, "fixed", async () => ({ url: "https://example.test" }));
  assert.ok((await choose("success", owner, fresh)).invalid);
  assert.ok((await fixed).url);
  assert.equal(service.getCase(fresh[0], owner).case.selection.entitled, false);
});

test("cadastro tenta outro modelo de visão se o primeiro estiver indisponível", async () => {
  const models = [];
  const client = {responses:{async create(request) {
    models.push(request.model);
    assert.equal(request.store, false);
    if (models.length === 1) throw Object.assign(new Error(), {status:404,code:"model_not_found"});
    assert.ok(!request.reasoning);
    return {output_text: JSON.stringify({
      fullName:"Ana Exemplo", document:"529.982.247 - 25", rg:"52998224725",
      profession:"Não informado", postalCode:"01310 - 100", uf:"sp",
    })};
  }}};
  const image = {bytes: Buffer.from([255,216,255,224])};
  const result = await readItauRegistration([image,image], {env:{},client});
  assert.deepEqual(models, ["gpt-5.4-mini","gpt-4.1-mini"]);
  assert.equal(result.model, models[1]);
  assert.deepEqual(result.fields, {fullName:"Ana Exemplo",document:"52998224725",postalCode:"01310100",uf:"SP"});
});

test("sem IA, cadastro lê rótulos no PDF e não troca o titular pelo pagador nem a instalação pelo emissor", async () => {
  const {PDFDocument} = await import("pdf-lib");
  async function pdf(lines) {
    const file = await PDFDocument.create();
    const page = file.addPage();
    lines.forEach((line,i)=>page.drawText(line,{x:20,y:760-25*i,size:12}));
    return {bytes:Buffer.from(await file.save({useObjectStreams:false}))};
  }
  const id = await pdf(["Identidade", "Nome: ANA EXEMPLO", "RG: 12.345.678-X", "CPF: 529.982.247-25",
    "Nacionalidade: Brasileira", "Estado civil: Solteira", "Profissão: Analista", "Filiação: MARIA EXEMPLO"]);
  const bill = await pdf(["Nome: OUTRO TITULAR", "Rua da Empresa, 21", "CEP: 01310-100 - São Paulo/SP",
    "Endereço da instalação", "Rua das Flores, 214 - Apto 32", "Bairro: Centro", "CEP: 13010-000 - Campinas/SP"]);
  const result = await readItauRegistration([id,bill], {env:{}});
  assert.equal(result.usage, null);
  assert.deepEqual(result.fields, {
    fullName:"ANA EXEMPLO",rg:"12.345.678-X",document:"52998224725",nationality:"Brasileiro(a)",
    maritalStatus:"Solteiro(a)",profession:"Analista",street:"Rua das Flores",addressNumber:"214",
    addressComplement:"Apto 32",district:"Centro",postalCode:"13010000",city:"Campinas",uf:"SP",
  });
  await assert.rejects(readItauRegistration([bill,id], {env:{}}), /itau_reader_unavailable/);
});
