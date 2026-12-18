const currency = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money = value => Number.isFinite(value) ? currency.format(value) : '[PENDENTE DE CONCILIAÇÃO]';
const field = (value,label) => String(value || '['+label+']').replace(/[\x00-\x1f]+/g,' ').trim();

// RTF editável no Word. Todo texto, inclusive o cadastro, é escapado como conteúdo.
function rtf(text) {
  return text.replace(/[\\{}]|[^\x20-\x7e]/g,c=>c.charCodeAt(0)<128
    ? '\\'+c : '\\u'+(c.charCodeAt(0)<<16>>16)+'?');
}

export function cardPetition(claimant) {
  const {analysisSummary:s}=claimant;
  const v=s.values, issuer=field(s.issuer || claimant.moduleLabel?.split(' · ').at(-1),'emissor');
  const paragraphs=[];
  const line=(text,bold=false)=>paragraphs.push('\\pard\\qj\\sa160 '+(bold?'\\b ':'')+rtf(text)+(bold?'\\b0':'')+'\\par');
  const place=field(claimant.judicialDistrict || claimant.city,'comarca')+' / '+field(claimant.uf,'UF');
  line('MINUTA PARA REVISÃO DO ADVOGADO'+(v.claim==null?' · CÁLCULO PARCIAL':''),true);
  line('AO JUÍZO [CONFERIR COMPETÊNCIA E UNIDADE] DE '+place,true);
  line(field(claimant.fullName,'nome')+', '+field(claimant.nationality,'nacionalidade')+', '+field(claimant.maritalStatus,'estado civil')+', '+field(claimant.profession,'profissão')+', RG '+field(claimant.rg,'RG')+', CPF '+field(claimant.document,'CPF')+', residente em '+field(claimant.address,'endereço')+', '+field(claimant.city,'cidade')+' / '+field(claimant.uf,'UF')+', CEP '+field(claimant.postalCode,'CEP')+', e-mail '+field(claimant.email,'e-mail')+', por seu advogado [nome, OAB, endereço e e-mail], conforme procuração anexa, propõe a presente');
  line('AÇÃO REVISIONAL DE CONTRATO DE CARTÃO DE CRÉDITO COM DECLARAÇÃO DE INEXIGIBILIDADE E REPETIÇÃO DE INDÉBITO',true);
  line('em face de [razão social, CNPJ e endereço de citação conforme contrato], instituição vinculada ao cartão '+issuer+', pelos motivos a seguir.');
  line('1. Fatos e delimitação da controvérsia',true);
  line('A parte autora apresenta '+s.invoiceCount+' faturas do cartão '+issuer+(s.period?' no período de '+s.period:'')+'. O Relatório de Auditoria anexo individualiza '+s.disputedCount+' lançamentos selecionados e discrimina as operações de crédito, com indicação da fatura de origem. [Descrever a contratação, as cobranças contestadas, pagamentos e eventual atendimento administrativo conforme as provas.]');
  line('Questionam-se os lançamentos especificados no relatório e os encargos incidentes sobre eles. O cálculo rateia juros, multa, mora e IOF e exclui os valores atribuídos antes de comparar as operações de rotativo e parcelamento. Em cada operação considera apenas o maior excesso entre o teto aplicável e a comparação com a média do Banco Central, incluindo neste segundo critério a parcela da multa acima de 2%. A comparação com a média depende de exame do contrato e das circunstâncias concretas.');
  line('2. Memória de cálculo e parcela incontroversa',true);
  line('Valor incontroverso da última fatura ('+money(v.undisputed)+'). A obrigação incontroversa deve ser mantida no tempo e modo contratados, nos termos do art. 330, §§ 2º e 3º, do CPC.');
  for(const item of s.items || []) line(item.label+' — simples ('+money(item.simple)+') e em dobro ('+money(item.double)+').');
  line((v.claim==null?'Subtotal em revisão':'Total geral')+' — simples ('+money(v.simple)+') e em dobro ('+money(v.double)+'). Os cenários são alternativos.',true);
  if(s.pendingCount) line('Operações sem excesso computado por pendência de conciliação — '+s.pendingCount+'.');
  if(s.missingMonths?.length) line('Faturas a obter — '+s.missingMonths.map(m=>m.split('-').reverse().join('/')).join(', ')+'.');
  line('3. Fundamentos e pedidos',true);
  line('Com fundamento nos arts. 6º, III e VIII, 42, parágrafo único, e 52, § 1º, do CDC, requer a parte autora que o juízo determine a citação da ré e a exibição do contrato, das autorizações, das faturas faltantes e da evolução de cada operação, com inversão do ônus da prova se presentes os requisitos legais.');
  line('Requer a revisão dos encargos discriminados no relatório e a declaração de inexigibilidade das cobranças sem respaldo contratual ou legal, com recálculo do saldo e dedução dos créditos já concedidos.');
  line('Quanto aos valores comprovadamente pagos em excesso, requer a restituição em dobro ('+money(v.double)+'), ressalvado o engano justificável, ou, subsidiariamente, simples ('+money(v.simple)+'), com correção monetária e juros legais. Excluem-se valores apenas faturados e quantias já compensadas, sem duplicidade com o recálculo do saldo.');
  line('Requer produzir prova documental e demais provas cabíveis. [Indicar opção sobre audiência de conciliação.]');
  line('4. Valor da causa',true);
  line('Atribui-se à causa o valor de ('+money(v.claim)+'), conforme o pedido principal e a memória anexa. [Conferir pagamentos, saldo não pago e proveito econômico antes do protocolo.]');
  line('Pede deferimento. '+field(claimant.city,'local')+', [data].');
  line('[Advogado e OAB]');
  return Buffer.from('{\\rtf1\\ansi\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\paperw11906\\paperh16838\\margl1600\\margr1400\\f0\\fs23 '+paragraphs.join('\n')+'}','ascii');
}
