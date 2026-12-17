// One registry for routes, catalog copy and trusted AI context. Collection and review stay shared.
export const analysisSegments = [
  { id: 'analise-vendedor', title: 'Análise de Vendedor', eyebrow: 'Compra e venda de imóveis', category: 'imoveis', categoryLabel: 'Imóveis', defaultDocumentType: 'cpf', question: 'Quem está vendendo o imóvel?', description: 'Confira os documentos e registros do vendedor antes de comprar um imóvel.', focus: 'Apresente conclusões sobre os registros documentais do vendedor e indique ações para as pendências concretas identificadas na compra de imóvel. Processo ou dívida não prova fraude nem impede automaticamente a venda.', scope: 'Não substitui matrícula atualizada, conferência de ônus, situação conjugal, poderes de representação ou débitos do imóvel.' },
  { id: 'analise-de-socios', title: 'Análise de futuros sócios', eyebrow: 'Sociedades e novos negócios', category: 'empresas', categoryLabel: 'Empresas e parcerias', defaultDocumentType: 'cpf', question: 'Quem será seu futuro sócio?', description: 'Conheça registros e vínculos empresariais antes de abrir uma sociedade ou admitir um sócio.', focus: 'Foque em vínculos societários, situação das empresas, pendências fiscais, judiciais e documentais expressas nas fontes, explicando os resultados para a constituição de sociedade ou admissão de sócio. Diferencie obrigações da pessoa e das empresas; não avalie caráter ou honestidade.', scope: 'Não substitui auditoria societária, análise do contrato social ou avaliação contábil. Vínculo não implica responsabilidade pessoal por dívida da empresa.' },
  { id: 'analise-de-fornecedores', title: 'Análise de fornecedores e prestadores', eyebrow: 'Contratação de fornecedores', category: 'empresas', categoryLabel: 'Empresas e parcerias', defaultDocumentType: 'cnpj', question: 'Qual fornecedor ou prestador você quer analisar?', description: 'Confira registros e pendências documentais antes de contratar um fornecedor ou prestador.', focus: 'Foque em situação cadastral, representação, regularidade documental, pendências fiscais, trabalhistas, judiciais e protestos identificados nas fontes para a contratação de fornecedor ou prestador. Indique tratamento das pendências concretas, sem afirmar capacidade de entrega a partir de certidões.', scope: 'Não comprova capacidade operacional, qualidade, capacidade financeira ou cumprimento futuro do contrato; não aprova automaticamente fornecedores.' },
  { id: 'analise-de-parceiros', title: 'Análise de parceiros comerciais', eyebrow: 'Parcerias comerciais', category: 'empresas', categoryLabel: 'Empresas e parcerias', defaultDocumentType: 'cnpj', question: 'Quem será seu parceiro comercial?', description: 'Analise registros e vínculos antes de iniciar uma parceria, representação ou distribuição.', focus: 'Foque em cadastro, representação, vínculos empresariais e apontamentos documentais expressos nas fontes para uma parceria, representação ou distribuição. Não deduza confiabilidade pessoal nem sucesso da parceria.', scope: 'Não substitui revisão do contrato ou diligência operacional e não garante o resultado da parceria.' },
  { id: 'analise-compra-de-empresa', title: 'Análise para compra de empresa', eyebrow: 'Aquisição de empresas', category: 'empresas', categoryLabel: 'Empresas e parcerias', defaultDocumentType: 'cnpj', question: 'Qual empresa você pretende adquirir?', description: 'Levante registros e possíveis pendências documentais antes de adquirir uma empresa.', focus: 'Apresente a situação documental para aquisição: situação cadastral e societária, passivos expressos nas fontes fiscais, trabalhistas, judiciais e de protestos; indique o tratamento dos passivos documentados antes da compra. Não some registros duplicados nem deduza sucessão de passivos ou valor da empresa.', scope: 'Não substitui auditoria contábil, valuation, revisão contratual ou investigação completa de passivos; não determina viabilidade da aquisição.' },
  { id: 'diagnostico-cpf-cnpj', title: 'Diagnóstico CPF/CNPJ', eyebrow: 'Diagnóstico documental', category: 'diagnostico', categoryLabel: 'Diagnóstico documental', defaultDocumentType: 'cpf', question: 'Qual CPF ou CNPJ você quer consultar?', description: 'Entenda os registros encontrados e organize providências para esclarecer sua situação documental.', focus: 'Explique os registros do próprio CPF ou CNPJ, distinguindo situação cadastral, ocorrências e vínculos; organize pendências e providências de regularização ou esclarecimento apoiadas nas evidências. Não infira score de crédito ou ausência geral de dívidas.', scope: 'Não é análise de crédito, certidão geral de regularidade ou quitação. Cada resultado se limita à fonte e data consultadas.' },
  { id: 'analise-para-locacao', title: 'Análise documental para locação', eyebrow: 'Locação de imóveis', category: 'imoveis', categoryLabel: 'Imóveis', defaultDocumentType: 'cpf', question: 'Quem participa da locação?', description: 'Organize a conferência documental dos envolvidos antes de assinar uma locação.', focus: 'Apresente a situação documental dos envolvidos na locação: identidade, representação e resultados dos documentos obtidos, indicando ações para as pendências concretas identificadas. Não avalie capacidade de pagar aluguel, elegibilidade habitacional ou idoneidade, nem recomende aprovar ou rejeitar a pessoa. Processos criminais não comprovam culpa.', scope: 'Não comprova renda, capacidade financeira, direito sobre o imóvel ou adequação do contrato; não aprova nem rejeita locatários.' },
  { id: 'documentos-para-licitacoes', title: 'Documentos para licitações', eyebrow: 'Preparação para licitações', category: 'licitacoes', categoryLabel: 'Licitações', defaultDocumentType: 'cnpj', question: 'Qual participante você quer consultar?', description: 'Reúna certidões e identifique providências documentais antes de participar de licitações.', focus: 'Foque na preparação documental: situação cadastral, certidões fiscais, trabalhistas e judiciais obtidas, validades expressas e pendências de documentos. Indique quais evidências precisam de atualização, sem declarar habilitação, inabilitação ou conformidade com edital não fornecido.', scope: 'Não verifica edital, SICAF ou todos os requisitos de habilitação; não garante participação ou aprovação em licitações.' },
  { id: 'reavaliacao-de-parceiros', title: 'Reavaliação de parceiros', eyebrow: 'Revisão de parcerias', category: 'empresas', categoryLabel: 'Empresas e parcerias', defaultDocumentType: 'cnpj', question: 'Qual parceiro você quer reavaliar?', description: 'Atualize o levantamento documental antes de renovar um contrato ou parceria.', focus: 'Foque na situação documental atual do parceiro e nas providências antes de renovar contrato ou parceria. Não afirme melhora, piora ou novos eventos sem evidências de duas datas; não invente comparação com relatórios anteriores.', scope: 'Cada reavaliação é uma nova consulta. Não inclui monitoramento contínuo, alertas automáticos ou comparação histórica sem evidência anterior.' },
];

export function getAnalysisSegment(id = 'analise-vendedor') { return analysisSegments.find(segment => segment.id === id); }

// Cada oferta inclui uma UF. As fontes avulsas mantêm a tabela por consulta.
const markets = {
  'diagnostico-cpf-cnpj':       [179, 'pgfn estadual cadin protestos resumo'],
  'analise-para-locacao':      [179, 'civel federal'],
  'analise-de-fornecedores':   [199, 'estadual cndt fgts protestos cadin falencia'],
  'analise-de-parceiros':      [199, 'vinculos protestos resumo federal'],
  'reavaliacao-de-parceiros':  [199, 'pgfn cadin cndt resumo'],
  'documentos-para-licitacoes':[199, 'estadual municipal cadin cndt fgts falencia'],
  'analise-vendedor':          [249, 'estadual municipal cndt protestos vinculos civel federal processos'],
  'analise-de-socios':         [249, 'vinculos protestos cndt civel federal falencia processos'],
  'analise-compra-de-empresa': [249, 'vinculos protestos cndt civel federal falencia processos estadual municipal cadin fgts trt'],
};
export const analysisPacks = Object.freeze({50:11900,100:9900});
export function analysisQuote(segment, states, subscriber, pricing, pack=0) {
  if (!Object.hasOwn(markets,segment) || !Number.isInteger(states) || states<1 || states>27 ||
      ![0,1,50,100].includes(pack) || (pack && states!==1)) throw Error('invalid_analysis_selection');
  // 1 é resgate explícito de uma análise já paga. A reserva é feita no banco pelo servidor.
  const baseCents = pack===1 ? 0 : pack ? pack*analysisPacks[pack] : markets[segment][0]*100+(states-1)*3900;
  const discountCents = !pack && subscriber ? Math.round(baseCents*(pricing?.subscriberDiscountPercent??30)/100) : 0;
  return {baseCents,discountCents,amountCents:baseCents-discountCents,subscriber,pack};
}
const groups = {
  'pgfn-lista-devedores':'pgfn', 'cndt-company':'cndt', 'fgts-company':'fgts',
  'processos-agrupados':'resumo', 'processos-completos':'processos',
  cndt:'cndt', vinculos:'vinculos', protestos:'protestos',
};
export function analysisSource(segment, item, rural=false) {
  if (item.id==='agrolitics-imoveis-rurais') return rural===true && segment==='analise-vendedor';
  if(item.manualOnly || !Object.hasOwn(markets,segment)) return false;
  const id=item.id;
  if(id==='rfb-pgfn-cpf'||id==='rfb-pgfn-cnpj')return true;
  const group = item.type==='Cível' ? 'civel' : /^(falência|concordata)/i.test(item.type) ? 'falencia'
    : /^trf\d+-civel/.test(id) ? 'federal' : /^trt\d+/.test(id) ? 'trt'
    : id.startsWith('cnd-') ? 'estadual' : id.startsWith('cadin-') ? 'cadin'
    : id.startsWith('municipal-') ? 'municipal' : groups[id];
  return markets[segment][1].split(' ').includes(group);
}

// UFs com o mesmo conjunto nacional ou regional não geram valor adicional.
export function billableStates(states, plans, queries, courts) {
  const seen=new Set(), selected=new Set(queries.map(q=>q.id));
  let count=0;
  for(const uf of states){
    const ids=(plans.find(p=>p.uf===uf)?.queryIds||[]).filter(id=>selected.has(id));
    if(ids.some(id=>!seen.has(id))||courts.some(c=>c.uf===uf))count++;
    ids.forEach(id=>seen.add(id));
  }
  return Math.max(1,count);
}
