import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {matchesService, initServicesCatalog, filterJurisprudence} from '../services-catalog.js';

test('jurisprudence reader searches original fields and renders within the app, without downloads', async () => {
 const records = [{ process: '001-22', decision: 'Seguro do Banco Fictício', notes: 'Revisão', amount: 'Não informado' }, { process: '003-44', decision: 'Tarifa', outcome: 'Desfavorável' }];
 assert.deepEqual(filterJurisprudence(records, 'BANCO revisao'), [records[0]]);
 assert.deepEqual(filterJurisprudence(records, '003-44'), [records[1]]);
 assert.equal(filterJurisprudence(records, 'ausente').length, 0);
 assert.equal(filterJurisprudence(records, '').length, 2);
 const script = await readFile(new URL('../services-catalog.js', import.meta.url), 'utf8');
 assert.match(script, /view=read/);
 assert.match(script, /node.textContent = text/);
 assert.doesNotMatch(script.slice(script.indexOf('function initJurisprudence(')), /innerHTML|createObjectURL|link.download/);
});

test('charge card exposes subscriber jurisprudence without inventing a collection size', async () => {
 const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
 const card = html.slice(html.indexOf('id="services-bancario"'), html.indexOf('href="#dividas-bancarias"'));
 assert.match(card, /Jurisprudências sobre cobranças bancárias/);
 assert.match(card, /data-jurisprudence-open aria-haspopup="dialog"/);
 assert.match(card, /plano ativo/);
 assert.doesNotMatch(card, /milhares/);
});

test('property analysis and certificate issuance have separate categories and destinations', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const group=id=>html.match(new RegExp(`<section[^>]*aria-labelledby="services-${id}"[\\s\\S]*?</section>`))[0];
 const properties=group('imoveis'),certificates=group('certidoes');
 assert.ok(!properties.includes('href="#consulta-cnib"'));
 for(const route of ['analise-vendedor','consulta-imoveis']) assert.ok(properties.includes(`href="#${route}"`));
 assert.match(properties,/<strong>Análise de Vendedor<\/strong>/);
 assert.match(properties,/data-categories="imoveis certidoes"/);
 assert.match(properties,/<h3 id="services-imoveis">Imóveis Análise Vendedor<\/h3>/);
 assert.ok(certificates.includes('href="#emissao-certidoes"'));
 assert.ok(!certificates.includes('href="#analise-vendedor"'));
 assert.match(certificates,/<h3 id="services-certidoes">Emissão de certidões<\/h3>/);
 assert.match(html,/data-service-category="imoveis"[^>]*><span class="service-full-label">Imóveis Análise Vendedor<\/span><span class="service-short-label">Imóveis<\/span>/);
 assert.equal((html.match(/class="service-card-entry" href="#consulta-imoveis"/g)||[]).length,1);
});

test('catalog keeps PIS, energy and IR visible without configured backends', () => {
 const cards = ['pis-pasep', 'contas-de-luz', 'isencao-ir'].map(text => ({
   textContent: text, dataset: {categories: 'beneficios'}, hidden: true
 }));
 const input = {value: '', addEventListener() {}};
 const count = {};
 const empty = {};
 const root = {
   querySelector(selector) {
     if (selector === '[data-service-count]') return count;
     if (selector === '[data-service-empty]') return empty;
     return input;
   },
   querySelectorAll(selector) { return selector === '[data-service-card]' ? cards : []; }
 };
 initServicesCatalog(root);
 assert.ok(cards.every(card => !card.hidden));
 assert.equal(count.textContent, '3 serviços encontrados');
 assert.equal(empty.hidden, true);
});

test('import tax has a matching top filter, category label and searchable keywords', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html, /data-service-category="importacao" aria-pressed="false">Imposto de Importação<\/button>/);
 assert.ok(html.includes('<h3 id="services-importacao">Imposto de Importação</h3>'));
 const cards=[...html.matchAll(/<article[^]*?<\/article>/g)].map(m=>m[0]);
 const card=cards.find(c=>c.includes('href="#auditoria-importacao"'));
 assert.ok(card.includes('>Imposto de Importação · Tributos</small>'));
 const service={text:card.match(/data-keywords="([^"]+)"/)[1],categories:card.match(/data-categories="([^"]+)"/)[1].split(' ')};
 assert.equal(matchesService(service,'imposto de importacao','importacao'),true);
 assert.equal(matchesService(service,'','beneficios'),true);
 assert.equal(matchesService(service,'','bancario'),false);
 assert.equal(cards.filter(c=>/data-categories="[^"]*\bimportacao\b/.test(c)).length,1);
});

test('catalog search combines accents, words, category and feature availability', () => {
  const service={text:'Isenção e restituição de IR imposto renda',categories:['beneficios']};
  assert.equal(matchesService(service,'  ISENCAO   renda ','all'),true);
  assert.equal(matchesService(service,'restituicao','beneficios'),true);
  assert.equal(matchesService(service,'isenção','bancario'),false);
  assert.equal(matchesService(service,'imovel','all'),false);
  assert.equal(matchesService({...service,enabled:false},'','all'),false);
});

test('catalog links keep existing services and collapse only their sidebar entries', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const sidebar=html.slice(html.indexOf('<nav class="nav-list">'),html.indexOf('</nav>'));
 const catalog=html.slice(html.indexOf('<section class="services-page'),html.indexOf('<section class="home-hero"'));
 for(const route of ['analise-vendedor','processos-judiciais','consulta-imoveis','isencao-ir','pis-pasep','analise-cobrancas','dividas-bancarias','auditoria-importacao']){
  assert.ok(catalog.includes(`href="#${route}"`));
 }
 for(const route of ['isencao-ir','pis-pasep','analise-cobrancas','dividas-bancarias','analise-vendedor']) assert.ok(!sidebar.includes(`href="#${route}"`));
 assert.ok(sidebar.includes('href="#central-servicos"'));
 assert.ok(catalog.includes('data-service-pis hidden'));
 assert.ok(sidebar.includes('class="nav-ai" href="/chat"'));
 assert.ok(!catalog.includes('services-help'));
});


test('glosas has a dedicated catalog filter and matching destination', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/data-service-category="saude"[^>]*><span class="service-full-label">Glosas/);
 const card=html.match(/<article[^>]*data-categories="saude laudos"[^]*?<\/article>/)[0];
 assert.ok(card.includes('href="#auditoria-glosas"'));
 assert.equal(matchesService({text:card,categories:['saude','laudos']},'','saude'),true);
});

test('every service destination includes the shared return navigation', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const nav=html.match(/<nav class="service-return[^]*?<\/nav>/)[0];
 const pages=nav.match(/data-page="([^"]+)"/)[1].split(' ');
 const catalog=html.slice(html.indexOf('<section class="services-page'),html.indexOf('<section class="home-hero"'));
 for(const [,route] of catalog.matchAll(/class="service-card-entry" href="#([^"]+)"/g)) assert.ok(pages.includes(route));
 assert.ok(nav.includes('href="#central-servicos"'));
 assert.ok(!pages.includes('central-servicos'));
});

test('all catalog cards have details and preserve destinations and searchable audiences', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const cards=[...html.matchAll(/<article class="home-module-action service-card service-card-explained"[^]*?<\/article>/g)].map(m=>m[0]);
 assert.equal(cards.length,14);
 for(const card of cards) {
  assert.ok(card.includes('<summary class="service-toggle">'));
  assert.ok(card.includes('Para quem é'));
  assert.ok(card.includes('service-note'));
  assert.ok(card.includes('class="service-card-entry" href="#'));
 }
 for(const [route,title,action,query,category] of [
  ['pis-pasep','PIS/Pasep: valores de cotas antigas','Verificar meu caso','herdeiros','beneficios'],
  ['isencao-ir','Imposto de Renda: isenção e restituição','Avaliar meu caso','aposentado imposto','beneficios'],
  ['contas-de-luz','Conta de luz: revisão de cobranças','Analisar minhas contas','conta de energia','energia']
 ]) {
  const card=cards.find(c=>c.includes(`href="#${route}"`));
  for(const text of [title,action,'Para quem é','Como podemos ajudar','service-note']) assert.ok(card.includes(text));
  assert.equal(card.includes('<button'), route === 'isencao-ir');
  assert.ok(card.includes('<summary class="service-toggle">'));
  assert.ok(card.includes(`class="service-card-entry" href="#${route}"`));
  assert.ok(card.includes('Mais informações'));
  assert.ok(card.includes('Menos informações'));
  assert.ok(!card.slice(0,card.indexOf('>')).includes(' open'));
  assert.ok(!card.match(/<summary[^>]*>([^]*?)<\/summary>/)[1].includes('<a '));
  const service={text:card.replace(/<[^>]*>/g,' ')+' '+card.match(/data-keywords="([^"]+)"/)[1],categories:[category]};
  assert.equal(matchesService(service,query,'all'),true);
  assert.equal(matchesService(service,query,category),true);
  assert.equal(matchesService(service,query,'bancario'),false);
 }
});

test('judicial report card links to the existing report generator', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const card=[...html.matchAll(/<article[^]*?<\/article>/g)].map(m=>m[0]).find(c=>c.includes('Laudo para atualização de processos judiciais'));
 assert.ok(card.includes('class="service-card-entry" href="#dividas-bancarias"'));
 assert.ok(card.includes('class="service-action" href="#dividas-bancarias"'));
 assert.ok(!card.includes('Em desenvolvimento'));
 const page=html.match(/<section[^>]*id="dividas-bancarias"[^]*?id="judicialReportModule"/);
 assert.ok(page);
});

test('charge card highlights the requested period without removing the qualification', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const card=[...html.matchAll(/<article class="home-module-action service-card service-card-explained"[^]*?<\/article>/g)].map(m=>m[0]).find(c=>c.includes('href="#analise-cobrancas"'));
 for(const text of ['debitadas em 133 bandeiras de cartões','2011 até 2026','Veja se você tem valores a receber.','Uma cobrança identificada não comprova irregularidade.','Mais informações']) assert.ok(card.includes(text));
 assert.ok(card.includes('href="?bandeiras=1#analise-cobrancas"'));
 assert.ok(card.indexOf('Confira as 133 bandeiras no chat') > card.indexOf('Para quem é'));
 assert.ok(card.indexOf('Confira as 133 bandeiras no chat') < card.indexOf('Como podemos ajudar'));
});

test('catalog initialization preserves the manual certificate order while sorting other groups', async () => {
 const {runInNewContext}=await import('node:vm');
 const source=await readFile(new URL('../services-catalog.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const section=html.match(/<section[^>]*aria-labelledby="services-certidoes"[\s\S]*?<\/section>/)[0];
 assert.match(section,/data-service-order="manual"/);
 const titles=[...section.matchAll(/<strong>(.*?)<\/strong>/g)].map(m=>m[1]);
 const makeGroup=(label,names,manual)=>{
  const cards=names.map(text=>({querySelector:()=>({textContent:text})}));
  const grid={append(card){cards.splice(cards.indexOf(card),1);cards.push(card);}};
  return {dataset:{serviceOrder:manual?'manual':''},cards,querySelector:s=>s==='h3'?{textContent:label}:grid,querySelectorAll:()=>cards};
 };
 const certificates=makeGroup('Emissão de certidões',titles,true), other=makeGroup('Outro',['Zebra','Alfa'],false);
 const root={querySelectorAll:s=>s==='[data-service-group]'?[certificates,other]:[],querySelector:()=>({append(){}})};
 const functionSource=source.slice(source.indexOf('function addAnalysisServices'),source.indexOf('export function matchesService'));
 runInNewContext(functionSource+';addAnalysisServices(root);',{root,analysisSegments:[]});
 assert.match(certificates.cards[0].querySelector().textContent,/Emissão de certidões diversas/);
 assert.match(certificates.cards[1].querySelector().textContent,/Certidão Nacional/);
 assert.deepEqual(other.cards.map(c=>c.querySelector().textContent),['Alfa','Zebra']);
});
