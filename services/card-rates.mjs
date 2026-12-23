// BCB/SGS, pessoas físicas, percentual ao mês. A consulta /ultimos aceita só 20 valores.
const cache = new WeakMap();

async function series(code, period, fetchImpl) {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&${period}`;
  const rates = {};
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok) return rates;
    const rows = await response.json();
    if (!Array.isArray(rows)) return rates;
    for (const row of rows) {
      if (typeof row?.data !== 'string' || !['number', 'string'].includes(typeof row.valor)) continue;
      const date = /^01\/(0[1-9]|1[0-2])\/(\d{4})$/.exec(row.data);
      if (!date || !/^\d+(?:[.,]\d+)?$/.test(row.valor)) continue;
      const rate = Number(String(row.valor).replace(',', '.'));
      if (Number.isFinite(rate) && rate > 0) rates[`${date[2]}-${date[1]}`] = rate;
    }
  } catch {
    // Sem referência oficial, os meses ficam ausentes nesta modalidade.
    return {};
  }
  return rates;
}

export async function fetchCardRates({ fetchImpl = fetch } = {}) {
  const cached = cache.get(fetchImpl);
  if (cached?.expires > Date.now()) return cached.result;
  const [year, month, day] = new Date().toISOString().slice(0, 10).split('-');
  const period = `dataInicial=01/${month}/${year - 5}&dataFinal=${day}/${month}/${year}`;
  const result = Promise.all([series(25477, period, fetchImpl), series(25478, period, fetchImpl)])
    .then(([revolving, installment]) => Object.freeze({
      revolving: Object.freeze(revolving), installment: Object.freeze(installment),
    }));
  cache.set(fetchImpl, { expires: Date.now() + 300_000, result });
  const loaded = await result;
  // Uma indisponibilidade temporária não deve fixar uma análise parcial por cinco minutos.
  if ((!Object.keys(loaded.installment).length || !Object.keys(loaded.revolving).length)
      && cache.get(fetchImpl)?.result === result) cache.delete(fetchImpl);
  return loaded;
}

const overdraftCache = new WeakMap();

// SGS 25463 é mensal. O intervalo fixo inclui extratos anteriores à janela dos cartões.
export async function fetchOverdraftRates({fetchImpl=fetch}={}) {
  const cached=overdraftCache.get(fetchImpl);
  if (cached?.expires>Date.now()) return cached.result;
  const result=series(25463,'dataInicial=01/01/2011',fetchImpl).then(Object.freeze);
  overdraftCache.set(fetchImpl,{expires:Date.now()+300_000,result});
  const rates=await result;
  if (!Object.keys(rates).length && overdraftCache.get(fetchImpl)?.result===result)
    overdraftCache.delete(fetchImpl);
  return rates;
}
