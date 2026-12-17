import assert from "node:assert/strict";
import test from "node:test";
import { createDirectDataSellerService } from "../services/direct-data-seller.service.mjs";
import { collectSellerDocuments, getSellerDocumentCoverage, planSellerDocuments } from "../services/seller-documents.service.mjs";

const id = "agrolitics-imoveis-rurais";
const cpf = "52998224725";
const env = { AGROLITICS_API_KEY: "agro-test", AGROLITICS_ENABLED: "true", DIRECT_DATA_TOKEN: "other-test", DIRECT_DATA_SELLER_ENABLED: "true" };
const input = {
  consultaId: "agro-fixture", tipoDocumento: "cpf", documento: cpf,
  usageContext: { tenantId: 1, userId: 2, paidCertificateOrder: true },
  extraFields: { sellerQueries: [id], paidQueryConfirmed: true, authorizationConfirmed: true },
};
const metaDados = { consultaId: "fixture-1", apiIdentificador: "imoveis-rurais-por-cpf", resultado: "Sucesso" };
const retorno = {
  pessoa: { cpf: "529.982.247-25", nome: "Fictício" },
  resumo: { totalImoveis: 2, imoveisRetornados: 2, imoveisAtuais: 1 },
  imoveis: [{ propriedadeAtual: true, numeroCar: "omitido" }, { propriedadeAtual: false }],
};

test("a consulta rural exige credencial própria, habilitação, CPF e confirmação", async () => {
  for (const config of [{ ...env, AGROLITICS_ENABLED: "false" }, { ...env, AGROLITICS_API_KEY: "" }]) {
    const { getStatus, query } = createDirectDataSellerService({ env: config, fetchImpl: assert.fail });
    const coverage = getSellerDocumentCoverage(getStatus());
    assert.ok(coverage.queries.some(q => q.id === "vinculos"));
    assert.ok(!coverage.queries.some(q => q.id === id));
    await assert.rejects(collectSellerDocuments(input, { query, configuration: getStatus() }), /unsupported_seller_query/);
  }
  const { getStatus, query } = createDirectDataSellerService({ env, fetchImpl: assert.fail });
  const deps = { query, configuration: getStatus() };
  const plan = planSellerDocuments([id, id], deps.configuration);
  assert.equal(plan.maxProviderCostBrl, 3.85);
  assert.equal(plan.queries[0].manualOnly, true);
  for (const flag of ["authorizationConfirmed", "paidQueryConfirmed"]) {
    await assert.rejects(collectSellerDocuments({ ...input, extraFields: { ...input.extraFields, [flag]: false } }, deps), /required/);
  }
  await assert.rejects(collectSellerDocuments({ ...input, tipoDocumento: "cnpj", documento: "11222333000181" }, deps), /unsupported_seller_document_type/);
});

test("Agrolitics consulta uma vez, acompanha o recibo e entrega apenas totais", async () => {
  const calls = [], usage = [];
  const { getStatus, query } = createDirectDataSellerService({ env, delay: async () => {}, recordApiUsage: async (_, value) => usage.push(value),
    fetchImpl: async (url, options) => {
      calls.push([url, options.headers, options.redirect]);
      return calls.length === 1 ? Response.json({ consultaId: "fixture-1" }, { status: 202 }) : Response.json({ metaDados, retorno });
    }
  });
  const run = () => collectSellerDocuments(input, { query, configuration: getStatus() });
  const [first, repeat] = await Promise.all([run(), run()]);
  assert.equal(first.status, "success");
  assert.equal(repeat.status, "success");
  const base = "https://api.agrolitics.com.br/api/Marketplace/Consulta/";
  assert.deepEqual(calls.map(c => c[0]), [base + "imoveis-rurais-por-cpf?cpf=" + cpf, base + "Resultado/fixture-1"]);
  for (const [, headers, redirect] of calls) {
    assert.deepEqual(headers, { "X-Api-Key": "agro-test", accept: "application/json" });
    assert.equal(redirect, "error");
  }
  assert.equal(usage.length, 1);
  assert.equal(usage[0].provider, "agrolitics");
  const row = first.dados.certidoes[0];
  assert.equal(row.provider, "Agrolitics");
  assert.deepEqual(row.evidenceData, retorno.resumo);
  assert.match(row.summary, /titularidade anterior/);
  assert.doesNotMatch(JSON.stringify([first, usage, getStatus()]), /omitido|529[.]?982|Fictício|agro-test|other-test/);
});

test("uma resposta vazia com CPF conferido nunca atesta ausência de patrimônio nem de pendências", async () => {
  const empty = { pessoa: { cpf }, resumo: { totalImoveis: 0, imoveisRetornados: 0, imoveisAtuais: 0 }, imoveis: [] };
  const { getStatus, query } = createDirectDataSellerService({
    env: { ...env, DIRECT_DATA_SELLER_ENABLED: "false" },
    fetchImpl: async () => Response.json({ metaDados, retorno: empty }),
  });
  const result = await collectSellerDocuments(input, { configuration: getStatus(), query });
  assert.equal(result.status, "success");
  assert.equal(result.resultado, "indisponivel");
  assert.equal(result.dados.certidoes[0].details["Imóveis com vínculo"], "0");
});

test("Agrolitics rejeita recibo inválido, divergência de CPF, contagens inconsistentes e falha sem repetir a compra", async () => {
  for (const [status, body] of [
    [202, { consultaId: "../invalid" }],
    [200, { metaDados, retorno: { ...retorno, pessoa: { cpf: "00000000000" } } }],
    [200, { metaDados, retorno: { ...retorno, imoveis: [] } }],
    [200, { metaDados: { ...metaDados, resultado: "Falha" }, retorno }],
    [503, {}],
  ]) {
    let calls = 0;
    const { getStatus, query } = createDirectDataSellerService({ env, fetchImpl: async () => { calls++; return Response.json(body, { status }); } });
    for (let i = 0; i < 2; i++) {
      const result = await collectSellerDocuments(input, { configuration: getStatus(), query });
      assert.equal(result.status, "failed");
      assert.equal(result.dados.certidoes[0].evidenceData, undefined);
    }
    assert.equal(calls, 1);
  }
});
