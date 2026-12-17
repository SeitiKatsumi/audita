import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ITAU_CONTRACT_PARAGRAPHS } from '../services/itau-contract-text.mjs';
import { buildItauContractPreviewHtml } from '../services/itau-contract-preview.mjs';
import { buildLegalServicesAgreementHtml, validatePowerOfAttorneyAcceptance } from '../services/jec-petition-pdf.service.mjs';

test('contract reading contains all 15 supplied clauses and signature fields', () => {
  const html = buildItauContractPreviewHtml();
  assert.equal((html.match(/<h2>/g)||[]).length,15);
  const text = html.match(/<main>([\s\S]*)<\/main>/)[1].replace(/<[^>]+>/g,'').split('\n');
  assert.deepEqual(text,ITAU_CONTRACT_PARAGRAPHS);
  assert.match(html,/TESTEMUNHA 2/);
  assert.match(html,/5\.3\. A base de cálculo/);
  assert.match(html,/9\.4\. O saldo pertencente/);
  assert.doesNotMatch(html,/risco financeiro direto.*ZERO|CONTRATADO NÃO interporá/);
});

test('preview and signed contract use only the selected price and preserve the accepted terms', () => {
  const signer = {
    claimant: { fullName: 'Pessoa de Teste' },
    powerOfAttorneyAcceptance: { accepted: true, signerName: 'Pessoa de Teste' },
  };
  for (const [contract, expectedTerms, required, excluded] of [
    [{ mode: 'fixed', priceCents: 99900 }, { discountPercent: 0 }, /R\$ 999,00, em pagamento único/, /30%|êxito|499,50|50%/i],
    [{ mode: 'fixed', priceCents: 49950 }, { discountPercent: 50 }, /R\$ 499,50.*50% para assinantes/, /30%|êxito|999,00/i],
    [{ mode: 'success' }, { successFeePercent: 30, costsCovered: true }, /Não há entrada.*30% do valor bruto em dinheiro efetivamente recebido/, /999,00|499,50|honorários fixos/i],
  ]) {
    const acceptance = validatePowerOfAttorneyAcceptance({ ...signer, contract });
    assert.equal(acceptance.version, contract.mode === 'success' ? '2026-12-16-contract-5' : '2026-12-14-contract-4');
    assert.deepEqual(acceptance.contract, { ...contract, ...expectedTerms });
    assert.match(acceptance.statement, contract.mode === 'fixed' ? /Honorários Fixos/ : /Honorários de Êxito/);
    const preview = buildItauContractPreviewHtml({ contract });
    const signed = buildLegalServicesAgreementHtml({ acceptance, claimant: signer.claimant, contract: { mode: 'invalid' } });
    for (const html of [preview, signed]) {
      assert.equal(html.match(/<h2>/g).length, 15);
      assert.match(html, required);
      assert.doesNotMatch(html, excluded);
      assert.doesNotMatch(html, /parcela|10x|laudo|\bNaN\b|undefined/i);
      assert.match(html, /custas judiciais/);
      if (contract.mode === 'success') {
        assert.match(html, /assume, com ou sem êxito, todas as custas judiciais/);
        assert.match(html, /não receber valores, nada pagará/);
        assert.doesNotMatch(html, /CLIENTE será responsável pelo pagamento|Permanecem devidos os reembolsos|sem prejuízo de despesas|g\) pagar as despesas/);
      }
    }
    assert.match(signed, /Assinado eletronicamente pelo contratante/);
  }
  for (const contract of [{ mode: 'fixed', priceCents: 19900 }, { mode: 'invalid' }, { mode: 'success', priceCents: 99900 }]) {
    assert.throws(() => validatePowerOfAttorneyAcceptance({ ...signer, contract }), { code: 'JEC_CONTRACT_INVALID' });
    assert.throws(() => buildItauContractPreviewHtml({ contract }), { code: 'JEC_CONTRACT_INVALID' });
  }
});

test('read contract route uses supplied model and disables caching', () => {
  const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const start=server.indexOf('if (pathname === "/api/jec/legal-services-contract/preview"');
  const route=server.slice(start,server.indexOf('\n  if (',start+5));
  assert.match(route,/buildItauContractPreviewHtml\(/);
  assert.match(route,/no-store/);
});

test('preserva as despesas de um contrato de êxito aceito antes da revisão', () => {
  const html = buildLegalServicesAgreementHtml({
    acceptance: { accepted: true, version: '2026-12-14-contract-4', contract: { mode: 'success', successFeePercent: 30 } },
  });
  assert.match(html, /CLIENTE será responsável pelo pagamento/);
  assert.doesNotMatch(html, /assume, com ou sem êxito/);
});
