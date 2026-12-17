// Local UI + real collection/review services and PostgreSQL engine; fictitious providers only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { randomUUID, createHmac } from 'node:crypto';
import vm from 'node:vm';
import { PGlite } from '@electric-sql/pglite';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { createAuditService, validateCnpj } from '../services/audit.service.mjs';
import { normalizeDfSellerInput, normalizeSellerInput, buildDfSellerAuditRequest } from '../services/seller-analysis.service.mjs';
import { normalizePersonBirthDate,personNamesMatch } from '../services/direct-data-person.service.mjs';
import { planSellerDocuments, getSellerDocumentCoverage } from '../services/seller-documents.service.mjs';
import { planAutonomousCertificates } from '../services/state-court-autonomous.service.mjs';
import { createSellerReviewService } from '../services/seller-review.service.mjs';
import { extractPdfText } from '../services/pdf.service.mjs';
import {createCertificateOrderService,CERTIFICATE_PRICE_MULTIPLIER,certificateQuote} from '../services/certificate-order.service.mjs';
import {createStripeBillingService} from '../services/stripe-billing.service.mjs';
import {analysisSource,analysisQuote,billableStates} from '../analysis-segments.js';
import { sellerStatePlans,sellerQueriesForState } from '../services/seller-state-plan.mjs';

const serveOnly=process.argv.includes('--serve');
const sourceCoverage=getSellerDocumentCoverage({configured:true});sourceCoverage.queries=sourceCoverage.queries.filter(q=>['protestos','cndt','vinculos','cndt-company','fgts-company'].includes(q.id)||(serveOnly&&q.kind==='data'));
const courtCoverage={ufs:['ES','AP'],certificates:[{id:'ES:Cível',uf:'ES',type:'Cível',provider:'portal',documentTypes:['cpf']},{id:'AP:Cível',uf:'AP',type:'Cível',documentTypes:['cpf'],provider:'direct_data',requiredIdentityFields:['birthDate','motherName','rg','gender']}]};
const fixtureCoverage={aiReady:true,certificatePriceMultiplier:CERTIFICATE_PRICE_MULTIPLIER,certificateCheckoutReady:true,...courtCoverage,sellerSources:sourceCoverage};fixtureCoverage.states=sellerStatePlans(fixtureCoverage);fixtureCoverage.companyStates=sellerStatePlans(fixtureCoverage,'cnpj');
const planFixtureCertificates=(ufs,configuration={},ids)=>{
  if(!Array.isArray(ufs)||ufs.some(uf=>!courtCoverage.ufs.includes(uf)))throw Error('unsupported_autonomous_uf');
  const available=courtCoverage.certificates.filter(c=>ufs.includes(c.uf));
  if(ids!==undefined&&(!Array.isArray(ids)||!ids.length||ids.some(id=>!available.some(c=>c.id===id))))throw Error('invalid_autonomous_certificate_selection');
  const validated=planAutonomousCertificates(ufs,configuration,ids);
  const certificates=validated.certificates.filter(c=>available.some(item=>item.id===c.id)).map(c=>({...c,...available.find(item=>item.id===c.id)}));
  return {certificates,requiredIdentityFields:[...new Set(certificates.flatMap(c=>c.requiredIdentityFields||[]))],maxProviderCostBrl:certificates.filter(c=>c.provider==='direct_data').length*(configuration.pdfTotalCostBrl||.54)};
};
assert.equal(planFixtureCertificates(['ES']).certificates.length,1);
assert.deepEqual(planFixtureCertificates(['AP'],{configured:true,allowedUfs:['AP']}).requiredIdentityFields,['birthDate','motherName','rg','gender']);
assert.throws(()=>planFixtureCertificates(['ES'],{},['ES:Criminal']),/invalid_autonomous_certificate_selection/);
const companyFixture=async input=>({status:'success',dados:{cnpj:input.documento,razaoSocial:'Empresa Fictícia Ltda',uf:'AP',qsa:[{nome:'Sócio Fictício',qualificacao:'Administrador'}]}});

let base=process.env.AUDITA_BASE_URL||'http://localhost:3000';
const appBase=base; let httpServer;
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const pg=new PGlite(); let browser;
const auth={tenantId:1,user:{id:811,name:'Pessoa Fictícia',role:'member'}};
let providerCalls=0,aiCalls=0,identityCalls=0,lastId,subscriber=false;
const issuedPdf=await PDFDocument.create();issuedPdf.addPage().drawText('CERTIDAO FICTICIA - Nada consta no escopo consultado.');const issuedBytes=Buffer.from(await issuedPdf.save({useObjectStreams:false}));
const source=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
const paths=['/api/seller-analysis','/api/seller-analysis/coverage'];
try {
 await pg.exec((await readFile(new URL('../db/schema.sql',import.meta.url),'utf8')).replace('CREATE EXTENSION IF NOT EXISTS pgcrypto;',''));
 await pg.exec("INSERT INTO audita_users(id,tenant_id,email,name,password_hash) VALUES(811,1,'ui-seller@example.test','Pessoa Fictícia','disabled')");
 let review;
 const audit=createAuditService({getDb:()=>({pool:pg,dbReady:true}),getAuthContext:async()=>auth,customCollectors:{seller_documents:{collectCompany:companyFixture},tjdft:{collect:async input=>{providerCalls++;return {fonte:'tjdft',status:'success',resultado:'nada_consta',dados:{certidoes:[{tipo:(input.extraFields.autonomousCertificates?.[0]||'ES:Cível').replace(':',' · '),status:'success',resultado:'nada_consta',pdfPath:'/private/ficticio.pdf'}]},rawText:''};}}},
   getSellerDocumentConfiguration:()=>({configured:true}),
   querySellerDocument:async input=>{providerCalls++;await new Promise(r=>setTimeout(r,600));if(input.endpoint==='VinculosSocietarios')return {result:{status:'success',payload:{retorno:{documentoConsultado:'52998224725',relacionamentos:[]}}}};if(input.endpoint!=='ProtestosOnline')return {reason:'provider_timeout'};return {result:{status:'success',queriedAt:new Date().toISOString(),providerReference:'fixture',payload:{retorno:{documentoConsultado:'52998224725',constamProtestos:true,numeroTotalProtestos:1,valorTotalProtestos:'R$ 1.250,00'}}}};},
   onSellerCollected:(id,a,request)=>review.start(id,a,request,true),logError:()=>{},
 });
 review=createSellerReviewService({getDb:()=>({pool:pg,dbReady:true}),auditService:audit,readPdf:async()=>issuedBytes,getAnalysisAccess:async()=>subscriber,ai:{ready:()=>true,read:async source=>{aiCalls++;await new Promise(r=>setTimeout(r,2500));const company=source.title.includes('cadastro e QSA'),links=source.title.includes('Vínculos'),certificate=source.title.includes('Cível');return {summary:certificate?'Nada consta no escopo consultado.':company?'Cadastro empresarial e QSA obtidos.':links?'Não foram identificadas empresas vinculadas no retorno.':'Há um protesto informado pela fonte.',identity:'compatible',outcome:certificate?'no_occurrence_in_scope':company||links?'informational':'occurrences',issuedAt:null,validUntil:null,limitations:[],findings:company||links||certificate?[]:[{category:'credit',priority:'high',title:'Protesto informado',description:'Conferir valor e eventual baixa com o cartório.',quote:'R$ 1.250,00',amount:'R$ 1.250,00',date:null,recommendation:'Solicitar a certidão atualizada e o comprovante de baixa.'}]};}}});
 const paymentEnv={AUDITA_CERTIFICATE_TEST_BYPASS_ENABLED:process.env.AUDITA_CERTIFICATE_TEST_BYPASS_ENABLED||'false',AUDITA_PROFILE_ENCRYPTION_KEY:'fictional-ui-certificate-key-at-least-32-characters',AUDITA_BILLING_ENABLED:'true',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',APP_URL:base};
 let orderService;
 const stripe=createStripeBillingService({env:paymentEnv,getDb:()=>({pool:pg,dbReady:true}),onCertificatePaymentEvent:event=>orderService.paymentEvent(event),fetchImpl:async()=>new Response(JSON.stringify({id:'cs_ui_fixture',url:'https://checkout.stripe.com/c/pay/fictional-ui-fixture'}),{status:200})});
 orderService=createCertificateOrderService({getDb:()=>({pool:pg,dbReady:true}),env:paymentEnv,checkout:(a,o)=>stripe.createCertificateCheckoutSession(a,o),startAudit:(r,o)=>audit.startAudit(r,o)});
 const sandbox=vm.createContext({certificateOrderService:orderService,CERTIFICATE_PRICE_MULTIPLIER,certificateQuote,chatAccessService:{getAccess:async(_,options)=>{assert.equal(options.includeTestAccess,false);return {source:subscriber?'entitlement':'test',active:true};}},billingConfiguration:()=>({checkoutReady:true,webhookReady:true}),URL,crypto:{randomUUID},sellerReviewService:review,auditService:audit,normalizeDfSellerInput,normalizeSellerInput,normalizePersonBirthDate,personNamesMatch,collectSellerCompany:companyFixture,buildDfSellerAuditRequest,planSellerDocuments,planAutonomousCertificates:planFixtureCertificates,validateCnpj,
   getSellerDocumentCoverage:()=>sourceCoverage,getAutonomousCertificateCoverage:()=>courtCoverage,sellerStatePlans,sellerQueriesForState,analysisSource,analysisQuote,billableStates,
   directDataPersonService:{lookup:async input=>{identityCalls++;return {result:{document:input.cpf,fullName:'Vendedor Fictício',motherName:'Mãe Fictícia',birthDate:'1980-01-01',gender:'Masculino',rg:''}};}},directDataCertificatesService:{getStatus:()=>({configured:true,allowedUfs:['AP']})},directDataSellerService:{getStatus:()=>({configured:true})},getTenantIdForRequest:async()=>auth,
   readJsonBody:async req=>req.body,sendJson:(res,status,body)=>Object.assign(res,{status,body}),
 });
 const start=source.slice(source.indexOf('  if (["/api/seller-analysis/df"'),source.indexOf('  const publicAuditEvidenceMatch ='));
 vm.runInContext(`${source.slice(source.indexOf('async function certificateBenefits('),source.indexOf('const chatDocumentsService ='))} async function handle(pathname,request,response){${start}}`,sandbox);
 async function confirmCertificateOrder(id){
   const order=await orderService.get(auth,id),event={id:'evt-ui-'+id,type:'checkout.session.completed',data:{object:{id:'cs_ui_fixture',mode:'payment',currency:'brl',amount_total:order.amountCents,payment_status:'paid',metadata:{purchase_kind:'certificate_order',audita_tenant_id:'1',audita_user_id:'811',certificate_order_id:id}}}};
   const raw=Buffer.from(JSON.stringify(event)),time=Math.floor(Date.now()/1000),signature=createHmac('sha256',paymentEnv.STRIPE_WEBHOOK_SECRET).update(time+'.').update(raw).digest('hex');
   await stripe.handleWebhook(raw,'t='+time+',v1='+signature);lastId=id;
 }
 const routeHandler=async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   if(url.origin!==new URL(base).origin)return route.abort();
   if(path==='/api/auth/me')return route.fulfill({json:{authRequired:true,user:auth.user}});
   if(serveOnly&&path==='/api/test/seller-metrics')return route.fulfill({json:{providerCalls,identityCalls,aiCalls,lastId,subscriber}});
   if(serveOnly&&path==='/api/test/certificate-payment'&&req.method()==='POST') {await confirmCertificateOrder(req.postDataJSON().orderId||lastId);return route.fulfill({json:{ok:true}});}
   if(serveOnly&&path==='/api/test/subscription'&&req.method()==='POST'){subscriber=!subscriber;return route.fulfill({json:{subscriber}});}
   if(path==='/api/seller-analysis/coverage')return route.fulfill({json:{...fixtureCoverage,certificateSubscriber:subscriber,certificateComplimentary:false}});
   if(['/', '/index.html','/app.js','/styles.css','/certificate-selection.js','/analysis-segments.js','/assets/jec-df.js'].includes(path)){
     const file=path==='/'?'index.html':path.slice(1);let text=await readFile(new URL('../'+file,import.meta.url),'utf8');
     if(serveOnly&&file==='index.html')text=text.replace('</body>',`<aside style="position:fixed;right:8px;top:8px;z-index:99999;background:#17283d;padding:8px;border:1px solid #ffcf60;font-size:12px"><strong>TESTE — provedores fictícios</strong> <button type="button" id="fixtureSubscription">${subscriber?'Simular não assinante':'Simular assinante'}</button> <button type="button" id="fixturePayment">Confirmar pagamento fictício</button></aside><script>document.getElementById('fixtureSubscription').onclick=async()=>{await fetch('/api/test/subscription',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});location.reload()};document.getElementById('fixturePayment').onclick=async()=>{const response=await fetch('/api/test/certificate-payment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orderId:sessionStorage.getItem('auditaCertificateOrder')})});if(response.ok)location.reload()};</script></body>`);
     return route.fulfill({status:200,headers:{'content-type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':'text/javascript'},body:text});
   }
   if(path.startsWith('/api/seller-analysis')||path.startsWith('/api/certificate-orders')){
     const res={setHeader(){},writeHead(status,headers){Object.assign(this,{status,headers});},end(buffer){this.buffer=buffer;}};
     await sandbox.handle(path,{url:req.url(),method:req.method(),body:req.method()==='POST'?req.postDataJSON():{},headers:{'content-type':'application/json',host:new URL(base).host,origin:base}},res);
     if(res.body?.consultaId||res.body?.orderId)lastId=res.body.consultaId||res.body.orderId;
     if(res.buffer)return route.fulfill({status:res.status,headers:Object.fromEntries(Object.entries(res.headers).map(([k,v])=>[k,String(v)])),body:res.buffer});
     return route.fulfill({status:res.status||500,json:res.body||{}});
   }
   if(path==='/audit')return route.fulfill({json:await audit.listAuditHistory({})});
   if(path.includes('/documents/tjdft/'))return route.fulfill({status:200,headers:{'content-type':'application/pdf'},body:issuedBytes});
   if(path.startsWith('/audit/'))return route.fulfill({json:await audit.findAudit(path.split('/')[2],{})});
   if(path.startsWith('/api/'))return route.fulfill({json:path.endsWith('/cases')?{cases:[]}:{}});
   if(serveOnly&&/^\/[\w/.-]+\.(js|css|svg|png)$/.test(path)&&!path.includes('..'))return route.fulfill({status:200,headers:{'content-type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'image/png'},body:await readFile(new URL('../'+path.slice(1),import.meta.url))});
   return route.continue();
 };
 httpServer=createServer(async(req,res)=>{
  let data='';for await(const chunk of req)data+=chunk;
  const adapter={request:()=>({url:()=>base+req.url,method:()=>req.method,postDataJSON:()=>JSON.parse(data||'{}')}),abort:()=>{res.writeHead(403);res.end();},fulfill:async options=>{const headers={...(options.headers||{})};let body=options.body;if(options.json!==undefined){headers['content-type']='application/json';body=JSON.stringify(options.json);}res.writeHead(options.status||200,headers);res.end(body);},continue:async()=>{const r=await fetch(appBase+req.url);res.writeHead(r.status,{'content-type':r.headers.get('content-type')||'text/plain'});res.end(Buffer.from(await r.arrayBuffer()));}};
  try{await routeHandler(adapter);}catch(e){res.writeHead(500);res.end('Test fixture failed');console.error(e.message);}
 });
 await new Promise(resolve=>httpServer.listen(serveOnly?3012:0,'127.0.0.1',resolve));base='http://127.0.0.1:'+httpServer.address().port;
 if(serveOnly){console.log(JSON.stringify({fixtureUrl:base,fictionalProviders:true}));await new Promise(()=>{});}
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await mkdir('output/playwright',{recursive:true});
 await page.goto(base+'/#analise-vendedor');
 await page.locator('#sellerAnalysisCpf').fill('52998224725');
 await page.locator('#sellerAnalysisState').selectOption('SP');
 await page.locator('#sellerAnalysisAuthorization').check();
 await page.screenshot({path:'output/playwright/seller-input-desktop.png',fullPage:true});
 await page.locator('#sellerAnalysisSubmit').click();
 await page.getByRole('heading',{name:'Pagamento da análise',exact:true}).waitFor();
 assert.equal(providerCalls,0,'analysis waits for confirmed payment');await confirmCertificateOrder(lastId);
 await page.locator('#sellerReviewPanel').waitFor();
 await page.screenshot({path:'output/playwright/seller-progress-desktop.png',fullPage:true});
 const download=page.getByRole('link',{name:'Baixar relatório completo em PDF'});
 await download.waitFor();
 assert.equal(providerCalls,3);assert.equal(aiCalls,2);
 await page.getByText('Ver pendências e próximos passos',{exact:true}).click();
 await page.screenshot({path:'output/playwright/seller-report-desktop.png',fullPage:true});
 const downloadEvent=page.waitForEvent('download');await download.click();const file=await downloadEvent;
 await file.saveAs('output/playwright/seller-ui-report.pdf');
 assert.match(await extractPdfText(await readFile('output/playwright/seller-ui-report.pdf')),/R\$ 1\.250,00/);
 await page.reload();await download.waitFor();assert.equal(aiCalls,2,'reload must not rerun AI');
 await page.setViewportSize({width:390,height:844}); await page.reload(); await download.waitFor(); await page.waitForFunction(()=>{const r=document.querySelector('#sellerAnalysisResult').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;});
 await page.screenshot({path:'output/playwright/seller-report-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');
 await page.evaluate(()=>sessionStorage.removeItem('audita:lastSellerAnalysisDfAuditId')); await page.reload(); await page.locator('#sellerReviewHistory > summary').click(); await page.locator('[data-seller-history]').first().click(); await download.waitFor(); assert.equal(providerCalls,3); assert.equal(aiCalls,2);
 await page.locator('#sellerChangeData').click();await page.locator('#sellerAnalysisCpf').waitFor({state:'visible'});
 await page.screenshot({path:'output/playwright/seller-return-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'form mobile overflow');
 await page.goto(base+'/#central-servicos');
 await page.getByRole('button',{name:'Emissão de certidões',exact:true}).click();
 await page.locator('.service-card-entry[href="#emissao-certidoes"]').click();
 await page.getByRole('heading',{name:'Emissão de certidões diversas',exact:true}).first().waitFor();
 await page.locator('#sellerAnalysisUfs input[value="AP"]').waitFor();
 assert.equal(await page.locator('#sellerAiConsentLabel').isVisible(),false);
 assert.equal(await page.locator('#sellerAnalysisAiConsent').isDisabled(),true);
 assert.equal(await page.locator('#sellerAnalysisPaid').count(),0);
 assert.equal(await page.locator('#sellerAnalysisAuthorization').isVisible(),false);
 assert.equal(await page.locator('#sellerAnalysisAuthorization').isDisabled(),true);
 assert.equal(await page.locator('#sellerAnalysisAuthorization').evaluate(input=>input.required),false);
 await page.locator('#sellerAnalysisCpf').fill('52998224725');
 await page.locator('#sellerAnalysisUfs input[value="ES"]').check();
 for(const input of await page.locator('#sellerAnalysisQueries input:not([data-certificate-court])').all())await input.uncheck();
 await page.getByRole('button',{name:'Continuar para pagamento',exact:true}).click();
 await page.getByRole('heading',{name:'Pagamento da emissão',exact:true}).waitFor();assert.equal(providerCalls,3);await confirmCertificateOrder(lastId);
 await page.locator('#sellerCollectionDetails > summary').click();
 await page.getByRole('link',{name:'Abrir PDF',exact:true}).waitFor();
 const pdfLink=await page.getByRole('link',{name:'Abrir PDF',exact:true}).getAttribute('href');
 await page.locator('[data-seller-open-analysis]').click();
 await page.locator('#certificateAnalysisTitle').waitFor();
 assert.equal(aiCalls,2,'issuance does not call AI');assert.equal(providerCalls,4);
 assert.match(await extractPdfText(Buffer.from(await (await fetch(base+pdfLink)).arrayBuffer())),/CERTIDAO FICTICIA/);
 const state=await review.get(lastId,auth);assert.equal(state.status,'not_started');
 const refusal={};await sandbox.handle(`/api/seller-analysis/${lastId}/review`,{method:'POST',body:{consent:true},headers:{'content-type':'application/json',host:new URL(base).host,origin:base}},refusal);assert.equal(refusal.status,402);
 await page.screenshot({path:'output/playwright/certificates-mobile.png',fullPage:true});
 await page.reload();await page.locator('#certificateAnalysisTitle').waitFor();
 await page.locator('[data-seller-stage="2"]').click();
 await page.locator('#sellerCollectionDetails > summary').click();await page.getByRole('link',{name:'Abrir PDF',exact:true}).waitFor();assert.equal(providerCalls,4);assert.equal(aiCalls,2);
 await page.locator('#sellerReviewHistory > summary').click();await page.locator('[data-seller-history]').first().waitFor();assert.equal(await page.locator('[data-seller-history]').count(),1);
 await page.goto(base+'/#analise-vendedor');await download.waitFor();
 await page.locator('#sellerReviewHistory > summary').click();await page.locator('[data-seller-history]').first().waitFor();assert.equal(await page.locator('[data-seller-history]').count(),1);
 assert.equal(aiCalls,2);assert.equal(providerCalls,4);
 assert.deepEqual(errors,[]);
 console.log('PASS: desktop/mobile, inputs, collection, automatic AI, progress, partial results, PDF download, reload without queries, return to form; PGlite and fictitious providers.');
}finally{await browser?.close();await new Promise(resolve=>httpServer?httpServer.close(resolve):resolve());await pg.close();}
