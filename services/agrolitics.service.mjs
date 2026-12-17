// https://agrolitics.com.br/apis/imoveis-rurais-por-cpf
export const ruralEndpoint = "AgroliticsImoveisRurais";
const api = "https://api.agrolitics.com.br/api/Marketplace/Consulta/";
const product = "imoveis-rurais-por-cpf";
const reference = value => typeof value === "string" && /^[\da-z_-]{1,100}$/i.test(value) ? value : "";

// Somente o serviço de consultas chama este adaptador, após validar CPF, titular, consentimento e saldo.
export async function queryRuralProperties(cpf, { key, fetchImpl, delay }) {
  const signal = AbortSignal.timeout(120000);
  const headers = { accept: "application/json", "X-Api-Key": key };
  let providerReference = "";
  const failed = reason => ({ reason, providerReference });
  try {
    // Só a primeira chamada é faturável. Em 202, consultar exclusivamente o recibo original.
    for (let attempt = 0; attempt <= 60; attempt++) {
      if (attempt) await delay(2000);
      const path = attempt ? "Resultado/" + providerReference : product + "?cpf=" + cpf;
      const response = await fetchImpl(api + path, { headers, signal, redirect: "error" });
      if (![200, 202].includes(response.status)) return failed("provider_http_" + response.status);
      const body = await response.json().catch(() => null);
      const meta = body?.metaDados;
      const id = reference(meta?.consultaId ?? body?.consultaId);
      if (!attempt) providerReference = id;
      if (!providerReference || (id && id !== providerReference)) return failed("provider_async_reference_invalid");
      if (response.status === 202) continue;
      if (meta?.apiIdentificador !== product || meta.resultado !== "Sucesso") return failed("provider_reported_failure");
      const { pessoa, resumo, imoveis } = body.retorno || {};
      if (typeof pessoa?.cpf !== "string" || pessoa.cpf.replace(/[.-]/g, "") !== cpf) return failed("evidence_identity_mismatch");
      const { totalImoveis, imoveisRetornados, imoveisAtuais } = resumo || {};
      if (![totalImoveis, imoveisRetornados, imoveisAtuais].every(n => Number.isSafeInteger(n) && n >= 0) ||
          !Array.isArray(imoveis) || imoveis.length !== imoveisRetornados || imoveisRetornados !== Math.min(500, totalImoveis) ||
          imoveis.some(item => typeof item?.propriedadeAtual !== "boolean") ||
          imoveis.filter(item => item.propriedadeAtual).length !== imoveisAtuais) return failed("provider_invalid_response");
      // O relatório precisa dos totais, não dos nomes, coordenadas ou identificadores de cada propriedade.
      return { providerReference, retorno: { documentoConsultado: cpf, totalImoveis, imoveisRetornados, imoveisAtuais } };
    }
    return failed("provider_async_timeout");
  } catch {
    return failed(signal.aborted ? "provider_timeout" : "provider_connection_failed");
  }
}
