import { itauContractParagraphs, resolveItauContract, hasOfficeTerms, SUCCESS_CONTRACT_VERSION } from './itau-contract-text.mjs';

const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

export function buildItauContractPreviewHtml({ claimant = {}, legalProvider, acceptance = {}, contract, report = {} } = {}) {
  const value = input => input || "Não informado";
  const city = [claimant.city, claimant.uf].filter(Boolean).join('/');
  const terms = acceptance.accepted ? acceptance.contract : resolveItauContract(contract);
  const current = terms?.revision === SUCCESS_CONTRACT_VERSION;
  const address = claimant.address || [claimant.street, claimant.addressNumber, claimant.complement || (current && claimant.addressComplement), claimant.district, city, claimant.postalCode].filter(Boolean).join(', ');
  let signatureOwner = '';
  const revised = hasOfficeTerms(terms?.revision);
  const provider = revised ? legalProvider : null;
  const date = acceptance.acceptedAt && new Date(acceptance.acceptedAt);
  const reportDate = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString('pt-BR', {timeZone:'America/Sao_Paulo'}) : '[data]';
  const content = itauContractParagraphs(terms).map((original, index) => {
    let text = original;
    if (claimant.fullName && text.startsWith('CLIENTE/CONTRATANTE:')) {
      text = `CLIENTE/CONTRATANTE: ${claimant.fullName}, ${value(claimant.nationality)}, ${value(claimant.maritalStatus)}, ${value(claimant.profession)}, portador(a) do RG nº ${value(claimant.rg)} e inscrito(a) no CPF nº ${value(claimant.document)}, residente e domiciliado(a) em ${value(address)}, telefone ${value(claimant.phone)}, e-mail ${value(claimant.email)};`;
    }
    if (provider && text.startsWith('ADVOGADO(A)/CONTRATADO(A):')) {
      text = `ADVOGADO(A)/CONTRATADO(A): ${provider.firmName}, neste ato, representada por ${provider.fullName}, inscrito na OAB/${provider.oabUf} sob n° ${provider.oabNumber}, CPF/CNPJ nº ${provider.document}, com endereço profissional em ${provider.address}, telefone ${provider.phone} e e-mail ${provider.email};`;
    }
    if (revised && report.issuer) {
      if (text.startsWith('1.1.')) text = text.replace('[título/número]', () => report.reference || acceptance.caseId || 'Relatório Técnico de Auditoria Financeira')
        .replace('[data]', () => report.date || reportDate).replace('[banco, empresa, contrato, operação ou cobrança]', () => report.issuer);
      if (text.startsWith('- Parte contrária:')) text = `- Parte contrária: ${report.issuer};`;
      if (text.startsWith('- Contrato, conta ou operação:')) text = `- Contrato, conta ou operação: ${report.reference || 'lançamentos identificados no relatório'};`;
      if (text.startsWith('- Período discutido:')) text = `- Período discutido: ${report.period || 'conforme documentos anexos'};`;
      if (text.startsWith('- Tema da controvérsia:')) text = '- Tema da controvérsia: revisão de cobranças e encargos discriminados no relatório;';
      if (text.startsWith('- Valor estimado no relatório:')) text = Number.isFinite(report.value)
        ? `- Valor estimado no relatório: ${report.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}, sujeito à apuração.`
        : '- Valor estimado no relatório: pendente de apuração.';
    }
    if (text.startsWith('9.6.')) {
      const bank = provider ? `${provider.payoutBank}, Agência ${provider.payoutAgency}, Conta ${provider.payoutAccount}, ${provider.payoutPix} (PIX), de titularidade de ${provider.payoutHolder || provider.firmName}` : '[dados do escritório a confirmar]';
      const customer = claimant.payoutAccount
        ? `Banco ${value(claimant.payoutBank)}, Agência ${value(claimant.payoutAgency)}, Conta ${claimant.payoutType || 'corrente'} nº ${claimant.payoutAccount}${claimant.payoutPix ? ', Pix ' + claimant.payoutPix : ''}`
        : '[banco, agência e conta do cliente]';
      if (/poupan/i.test(claimant.payoutType)) text = text.replace('conta corrente', 'conta poupança');
      text = text.replace('[conta do advogado]', () => bank).replace('[conta do cliente]', () => customer);
    }
    if (text === 'CLIENTE/CONTRATANTE') signatureOwner = 'client';
    if (text === 'ADVOGADO(A)/CONTRATADO(A)') signatureOwner = 'lawyer';
    if (text.startsWith('TESTEMUNHA ')) signatureOwner = 'other';
    if (signatureOwner === 'lawyer' && provider) {
      if (text.startsWith('Nome:')) text = `Nome: ${provider.fullName}`;
      if (text.startsWith('OAB/[UF]:')) text = `OAB/${provider.oabUf}: ${provider.oabNumber}`;
    }
    if (signatureOwner === 'client' && claimant.fullName) {
      if (text.startsWith('Nome:')) text = `Nome: ${claimant.fullName}`;
      if (text.startsWith('CPF:')) text = `CPF: ${value(claimant.document)}`;
      if (text.startsWith('Assinatura:') && acceptance.accepted) text = `Assinado eletronicamente pelo contratante: ${value(acceptance.signerName)}. Data: ${value(acceptance.acceptedAt)}. ID ${value(acceptance.id)}. Identificador de integridade: ${value(acceptance.fingerprint)}.`;
    }
    if (current && text.startsWith('E, por estarem de acordo,')) text = text.replace('em [número] vias', 'em vias');
    if (city && text.startsWith('15.2.')) text = text.replace('[cidade/UF]', city);
    if (city && acceptance.acceptedAt && text.startsWith('[Cidade/UF],')) text = city + ', ' + (current ? reportDate : acceptance.acceptedAt) + '.';
    const tag = index === 0 ? 'h1' : text.startsWith('CLÁUSULA ') ? 'h2' : 'p';
    const paragraph = `<${tag}>${escapeHtml(text)}</${tag}>`;
    if (!current) return paragraph;
    if (['CLIENTE/CONTRATANTE', 'ADVOGADO(A)/CONTRATADO(A)', 'TESTEMUNHA 1', 'TESTEMUNHA 2'].includes(original)) {
      return '<section class="signer">' + paragraph;
    }
    return original.startsWith('Assinatura:') ? paragraph + '</section>' : paragraph;
  }).join('\n');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contrato de serviços advocatícios</title><style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #fff; color: #111; font: 11pt/1.5 Arial, sans-serif; }
    main { max-width: 800px; margin: auto; padding: 28px; }
    h1 { font-size: 16pt; line-height: 1.3; text-align: center; margin: 0 0 24px; }
    h2 { font-size: 12pt; margin: 24px 0 10px; break-after: avoid; }
    p { margin: 0 0 10px; overflow-wrap: anywhere; orphans: 3; widows: 3; }
    ${current ? 'h1 { text-align:left; } p { text-align:justify; } .signer { break-inside:avoid; } .signer p { text-align:left; } .signer p:first-child { font-weight:bold; }' : ''}
    @media print { main { max-width: none; padding: 0; } }
    @media (max-width: 480px) { main { padding: 20px; } }
  </style></head><body><main>${content}</main></body></html>`;
}
