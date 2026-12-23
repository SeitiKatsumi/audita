import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { itauOfficeForCase } from '../services/itau-legal-provider.mjs';
import { successVersion, otherBankVersion, payoutNotice } from '../assets/jec-payout.js';
import { ITAU_CONTRACT_PARAGRAPHS } from '../services/itau-contract-text.mjs';
import { buildItauContractPreviewHtml } from '../services/itau-contract-preview.mjs';
import { buildLegalServicesAgreementHtml, buildPowerOfAttorneyHtml, validatePowerOfAttorneyAcceptance } from '../services/jec-petition-pdf.service.mjs';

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
    [{ mode: 'success' }, { successFeePercent: 30, costsCovered: false, revision:'2026-12-23-contract-7' }, /30% \(trinta por cento\) dos valores pecuniários efetivamente recebidos/, /999,00|499,50|honorários fixos/i],
  ]) {
    const acceptance = validatePowerOfAttorneyAcceptance({ ...signer, contract });
    assert.equal(acceptance.version, contract.mode === 'success' ? '2026-12-23-contract-7' : '2026-12-14-contract-4');
    assert.deepEqual(acceptance.contract, { ...contract, ...expectedTerms });
    assert.match(acceptance.statement, contract.mode === 'fixed' ? /Honorários Fixos/ : /Honorários de Êxito/);
    const preview = buildItauContractPreviewHtml({ contract });
    const signed = buildLegalServicesAgreementHtml({ acceptance, claimant: signer.claimant, contract: { mode: 'invalid' } });
    for (const html of [preview, signed]) {
      assert.equal(html.match(/<h2>/g).length, 15);
      assert.match(html, required);
      assert.doesNotMatch(html, excluded);
      assert.doesNotMatch(html, /10x|laudo|\bNaN\b|undefined/i);
      assert.match(html, /custas judiciais/);
      if (contract.mode === 'success') {
        assert.match(html, /CLIENTE será responsável pelo pagamento das despesas autorizadas/);
        assert.match(html, /9\.6\. .*70% \(setenta por cento\)/);
        assert.doesNotMatch(html, /assume, com ou sem êxito, todas as custas judiciais/);
      } else {
        assert.doesNotMatch(html, /parcela|9\.6\./);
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

test('a revisão de 23/12 usa os dados fornecidos pelo servidor e preserva instrumentos anteriores', () => {
  const legalProvider = {
    fullName:'Representante Exemplo', firmName:'Escritório <Teste>', document:'CNPJ teste', address:'Endereço teste',
    phone:'Telefone teste', email:'exemplo@example.test', oabUf:'DF', oabNumber:'XX', maritalStatus:'Solteiro', nationality:'Brasileiro',
    payoutBank:'Banco Exemplo', payoutAgency:'1234', payoutAccount:'09876', payoutPix:'empresa@example.test',
  };
  const claimant = { fullName:'Cliente Teste', payoutBank:'Banco Cliente', payoutAgency:'11', payoutType:'poupança', payoutAccount:'22-0', payoutPix:'pessoa@example.test' };
  const report = { issuer:'Emissor Teste', period:'12/2026', reference:'REF-1', value:112.32 };
  const acceptance = validatePowerOfAttorneyAcceptance({ claimant, contract:{ mode:'success' }, powerOfAttorneyAcceptance:{ accepted:true, signerName:claimant.fullName } });
  const document = { legalProvider, claimant, report, acceptance };
  const power = buildPowerOfAttorneyHtml(document);
  const preview = buildPowerOfAttorneyHtml({legalProvider});
  assert.doesNotMatch(preview, /Assinado eletronicamente por/);
  assert.match(power, /Assinado eletronicamente por/);
  for (const html of [preview,power]) {
    assert.match(html, /Escritório &lt;Teste&gt;/);
    assert.match(html, /Representante Exemplo/);
    assert.doesNotMatch(html, /empresa@example.test|pessoa@example.test|Banco Exemplo|<Teste>/);
  }
  assert.match(power, /Assinatura do Outorgante/);
  assert.match(power, /nº XX \/ Seccional: DF/);
  const agreement = buildLegalServicesAgreementHtml(document);
  assert.equal(agreement.match(/<section class="signer">/g).length, 4);
  assert.equal(agreement.match(/<\/section>/g).length, 4);
  const other = validatePowerOfAttorneyAcceptance({claimant, contract:{mode:'success',otherBank:true},
    powerOfAttorneyAcceptance:{accepted:true, signerName:claimant.fullName}});
  assert.equal(acceptance.version, successVersion);
  assert.equal(other.version, otherBankVersion);
  assert.doesNotMatch(agreement, /\[número\]/);
  assert.match(payoutNotice, /30%.*70%/);
  assert.doesNotMatch(payoutNotice, /contas separadas/);
  const prior = {...document, acceptance:other};
  assert.doesNotMatch(buildPowerOfAttorneyHtml(prior), /Assinatura do Outorgante/);
  assert.match(buildPowerOfAttorneyHtml(prior), /Representante Exemplo/);
  assert.match(buildLegalServicesAgreementHtml(prior), /9\.6\. .*Banco Exemplo.*Banco Cliente/);
  assert.doesNotMatch(buildLegalServicesAgreementHtml(prior), /class="signer"/);
  assert.match(agreement, /Emissor Teste/);
  assert.match(agreement, /REF-1/);
  assert.match(agreement, /112,32/);
  assert.match(agreement, /9\.6\. .*Banco Exemplo.*09876.*empresa@example.test.*70%.*Banco Cliente.*poupança.*22-0.*pessoa@example.test/);
  assert.doesNotMatch(agreement, /<Teste>|undefined/);
  const old = { ...document, acceptance:{ accepted:true, version:'2026-12-16-contract-5', contract:{mode:'success',successFeePercent:30,costsCovered:true} } };
  const previous = buildLegalServicesAgreementHtml(old);
  assert.match(previous, /assume, com ou sem êxito, todas as custas judiciais/);
  assert.doesNotMatch(previous, /9\.6\.|CLIENTE será responsável pelo pagamento|Representante Exemplo|Banco Cliente/);
  assert.doesNotMatch(buildPowerOfAttorneyHtml(old), /Representante Exemplo/);
});

test('modelo privado do Itaú respeita vínculo, cadastro anterior e modalidade', t => {
  const folder = mkdtempSync(join(tmpdir(), 'audita-itau-test-'));
  const file = join(folder, 'office.json');
  const office = {lawyerEmail:'adv@example.test', firmName:'Sociedade Modelo', fullName:'Pessoa Modelo',
    document:'0000', oabUf:'DF', oabNumber:'123', email:'adv@example.test', address:'Rua Modelo',
    phone:'0000', nationality:'brasileira', maritalStatus:'solteira', payoutBank:'Banco Exemplo',
    payoutAgency:'0000', payoutAccount:'0000', payoutPix:'teste@example.test', city:'Cidade Exemplo'};
  writeFileSync(file,JSON.stringify(office));
  t.after(() => { unlinkSync(file); rmdirSync(folder); });
  const lawyer = {email:'adv@example.test'};
  const terms = {mode:'success'};
  assert.deepEqual(itauOfficeForCase(terms,lawyer,null,file),office);
  assert.equal(itauOfficeForCase(terms,{email:'outro@example.test'},null,file),null);
  assert.equal(itauOfficeForCase({...terms,otherBank:true},lawyer,null,file),null);
  assert.equal(itauOfficeForCase({mode:'fixed'},lawyer,null,file),null);
  const registered = {...office,payoutAccount:'1111'};
  assert.equal(itauOfficeForCase(terms,lawyer,registered,file).payoutAccount,'1111');
});
