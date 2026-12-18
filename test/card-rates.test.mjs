import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchCardRates } from '../services/card-rates.mjs';

test('SGS de cartões preserva o percentual mensal e as lacunas, com uma consulta por modalidade', async () => {
  const calls = [];
  const fetchImpl = async (url, { signal }) => {
    calls.push({ url, signal });
    return Response.json(url.includes('sgs.25477/') ? [
      { data: '01/03/2025', valor: '13.40' },
      { data: '01/04/2025', valor: null },
      { data: '01/05/2025', valor: '12,90' },
      { data: '01/13/2025', valor: '8' },
    ] : [{ data: '01/04/2025', valor: '8.30' }]);
  };
  const rates = await Promise.all([fetchCardRates({ fetchImpl }), fetchCardRates({ fetchImpl })]);
  assert.equal(calls.length, 2);
  for (const [index, { url, signal }] of calls.entries()) {
    assert.equal(new URL(url).pathname, `/dados/serie/bcdata.sgs.${25477 + index}/dados`);
    assert.match(url, /dataInicial=01\/\d\d\/\d{4}&dataFinal=\d\d\/\d\d\/\d{4}/);
    assert.ok(signal instanceof AbortSignal);
  }
  for (const result of rates) assert.deepEqual(result, {
    revolving: { '2025-03': 13.4, '2025-05': 12.9 }, installment: { '2025-04': 8.3 },
  });
});

test('falha do BCB não bloqueia a análise nem substitui uma modalidade por outra', async () => {
  const fetchImpl = async url => url.includes('sgs.25477/')
    ? new Response(null, { status: 503 }) : Response.json([{ data: '01/01/2025', valor: '8' }]);
  assert.deepEqual(await fetchCardRates({ fetchImpl }), { revolving: {}, installment: { '2025-01': 8 } });
  assert.deepEqual(await fetchCardRates({ fetchImpl: async () => { throw new Error('offline'); } }),
    { revolving: {}, installment: {} });
});
