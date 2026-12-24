import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { checkCardDelivery } from '../services/card-delivery-check.mjs';
import { createLawyerQueueService, requireLawyer, requireLawyerPanelAccess } from "../services/lawyer-queue.service.mjs";
import { resolveUiRoute } from "../services/ui-routing.service.mjs";

test("lawyer access is explicit and queue refuses nonpersistent storage", async () => {
  for (const role of ["member", "owner", "admin", "super_admin"]) assert.throws(() => requireLawyer({ role }), { status: 403 });
  assert.throws(() => requireLawyer(null), { status: 401 });
  const queue = createLawyerQueueService({ getDb: () => ({}) });
  await assert.rejects(queue.list({ role: "lawyer" }), { status: 503 });
  await assert.rejects(queue.submit({ id: 1 }, {}), { status: 422 });
  for (const path of ["/advogados", "/advogados/", "/advogado", "/advogados.html"]) assert.deepEqual(resolveUiRoute(path), {type:"redirect",location:"/#advogados"});
});

// Run against isolated PostgreSQL in WASM: set TEST_PGLITE_MODULE to its installed dist/index.js.
test("queue persists, deduplicates, claims once and restricts documents and completion", { skip: !process.env.TEST_PGLITE_MODULE }, async () => {
  const { PGlite } = await import(process.env.TEST_PGLITE_MODULE);
  let db = new PGlite();
  const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
  await db.exec(schema.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""));
  await db.exec(`INSERT INTO audita_users (id,tenant_id,email,name,role,password_hash) VALUES
    (101,1,'client@example.test','Cliente','member','test'),
    (102,1,'lawyer@example.test','Advogado','lawyer','test'),
    (103,1,'other@example.test','Outro advogado','lawyer','test');`);
  const queue = createLawyerQueueService({ renderDraft: async prepared => {
    assert.match(prepared.draft,/EXCELENTÍSSIMO/);
    assert.match(prepared.draft,/Mercado Pago/);
    assert.doesNotMatch(JSON.stringify(prepared),/draftData|554433-2|789456-1/);
    const doc=await PDFDocument.create();
    doc.addPage([375,500]);
    return doc.save();
  }, getDb: () => ({ pool: db, dbReady: true, profileEncryptionKey:Buffer.alloc(32,7) }) });
  const client = { id: 101, tenant_id: 1, role: "member" };
  const lawyer = { id: 102, role: "lawyer" }, other = { id: 103, role: "lawyer" };
  const fixture = await PDFDocument.create();
  fixture.addPage([300, 400]);
  const pdf = Buffer.from(await fixture.save());
  const analysisSummary = { documentCount: 1, disputedCount: 2, totalDisputed: 80, documentaryCoverage: 'partial', values: { estimatedClaimValue: 4700 } };
  const fields = { fullName: "Cliente", uf: "SP", city: "Jundiaí", document: "00000000000", email: "client@example.test",
    phone: "00000000000", postalCode: "00000000", street: "Rua de Teste", addressNumber: "12",
    addressComplement: "Bloco A", district: "Centro", caseValue: 4700.25 };
  const input = { key: "same-case", claimant: { ...fields, analysisSummary },
    acceptance: { id: "acceptance", accepted: true }, documents: { report: pdf, powerOfAttorney: pdf, agreement: pdf },
    sources: [{ name: "extrato.pdf", type: "application/pdf", base64: pdf.toString("base64") }] };
  const mockDb = {pool:{connect:async()=>({query:db.query.bind(db),release(){}})},profileEncryptionKey:Buffer.alloc(32,7)};
  const preview = {documents:input.documents,sources:input.sources,legalProvider:{lawyerUserId:102},
    claimant:{...fields,module:'card',lawyerUserId:102,analysisSummary:{...analysisSummary,issuer:"Mercado Pago",
      invoiceCount:5,values:{simple:162.01,double:323.89,claim:4723.89,moralDamages:4400}}}};
  const reviewer={...lawyer,tenant_id:1};
  await assert.rejects(checkCardDelivery(mockDb,client,preview),{status:403});
  await assert.rejects(checkCardDelivery(mockDb,other,preview),{status:403});
  await assert.rejects(checkCardDelivery(mockDb,reviewer,{...preview,acceptance:input.acceptance}),{status:403});
  const checked=await checkCardDelivery(mockDb,reviewer,preview);
  assert.ok(checked.rolledBack && checked.canReview && checked.files.draft>0);
  assert.equal(checked.summary.values.claim,4723.89);
  await assert.rejects(checkCardDelivery(mockDb,reviewer,{...preview,sources:[]}));
  assert.equal((await db.query("SELECT count(*)::int AS n FROM audita_lawyer_jobs")).rows[0].n,0);
  const job = await queue.submit(client, input);
  assert.equal((await queue.submit(client, input)).id, job.id);
  assert.deepEqual(job.analysisSummary, analysisSummary);
  assert.equal((await PDFDocument.load(await queue.customerReport(client, job.id))).getPageCount(), 3);
  await assert.rejects(queue.customerReport(null, job.id), { status: 401 });
  await assert.rejects(queue.customerReport({ ...client, status: 'disabled' }, job.id), { status: 403 });
  await assert.rejects(queue.customerReport(client, '../other'), { status: 404 });
  await assert.rejects(queue.customerReport({ ...client, id: 103 }, job.id), { status: 404 });
  await assert.rejects(queue.customerReport({ ...client, tenant_id: 999 }, job.id), { status: 404 });
  await assert.rejects(queue.customerReport({ ...client, id: 103, role: 'super_admin' }, job.id), { status: 404 });
  const repeated = await queue.submit(client, { ...input, claimant: { ...input.claimant, analysisSummary: { totalDisputed: 999999 } }, documents: { ...input.documents, report: Buffer.from('%PDF-new') } });
  assert.deepEqual(repeated.analysisSummary, analysisSummary);
  assert.equal((await PDFDocument.load(await queue.customerReport(client, job.id))).getPageCount(), 3);
  assert.equal((await queue.list(lawyer)).length, 1);
  assert.equal((await queue.list(lawyer))[0].client_name, null);
  await assert.rejects(queue.document(lawyer, job.id, "report"), { status: 404 });
  await assert.rejects(queue.filingFields(lawyer, job.id), { status: 404 });
  const claims = await Promise.allSettled([queue.claim(lawyer, job.id), queue.claim(other, job.id)]);
  assert.equal(claims.filter(result => result.status === "fulfilled").length, 1);
  const winner = claims[0].status === "fulfilled" ? lawyer : other;
  const loser = winner === lawyer ? other : lawyer;
  assert.equal((await queue.list(loser)).length, 0);
  const supervisor = {id:999,role:'super_admin'};
  const overview = await queue.list(supervisor);
  assert.equal(overview.length,1);
  assert.equal(overview[0].client_name,null);
  assert.equal(overview[0].sources,null);
  await assert.rejects(queue.document(supervisor, job.id, "report"), { status: 404 });
  const owner = { ...client, role: "super_admin" };
  assert.equal((await queue.list(owner))[0].can_review, true);
  assert.deepEqual(Buffer.from((await queue.document(owner, job.id, "source-0")).bytes), pdf);
  await assert.rejects(queue.document({ ...owner, tenant_id: 999 }, job.id, "report"), { status: 404 });
  await assert.rejects(queue.filingFields(owner, job.id), { status: 403 });
  await assert.rejects(queue.claim(supervisor,job.id),{status:403});
  await assert.rejects(queue.list({id:101,role:'member'}),{status:403});
  await assert.rejects(queue.document(loser, job.id, "report"), { status: 404 });
  await assert.rejects(queue.filingFields(supervisor, job.id), { status: 403 });
  await assert.rejects(queue.filingFields(loser, job.id), { status: 404 });
  assert.deepEqual(await queue.filingFields(winner, job.id), fields);
  assert.equal((await PDFDocument.load((await queue.document(winner, job.id, "report")).bytes)).getPageCount(), 3);
  assert.deepEqual(Buffer.from((await queue.document(winner, job.id, "source-0")).bytes), pdf);
  await assert.rejects(queue.document(winner, job.id, "source-1"), { status: 404 });
  await assert.rejects(queue.complete(loser, job.id, "12345"), { status: 409 });
  await assert.rejects(queue.complete(winner, job.id, ""), { status: 422 });
  assert.equal((await queue.complete(winner, job.id, "12345")).status, "filed");
  await db.query(`UPDATE audita_lawyer_jobs SET created_at='2026-01-02 02:50Z',
    claimed_at='2026-01-02 03:00Z',filed_at='2026-01-03 03:00Z' WHERE id=$1`,[job.id]);
  const first = await queue.daily(supervisor,'2026-01-01');
  assert.deepEqual(first.jobs,{received:1,queued:1,taken:0,open:0,closed:0,averageSeconds:null,lawyers:[]});
  const active = await queue.daily(winner,'2026-01-02');
  assert.deepEqual([active.jobs.open,active.jobs.taken,active.jobs.closed],[1,1,0]);
  assert.equal(active.jobs.lawyers.length,1);
  assert.equal(active.jobs.averageSeconds,600);
  assert.equal(active.jobs.lawyers[0].averageSeconds,600);
  assert.equal(active.jobs.lawyers[0].carried,0);
  assert.equal(active.jobs.received,undefined);
  assert.equal(active.chats.lawyers.length,0);
  assert.equal((await queue.daily(loser,'2026-01-02')).jobs.lawyers.length,0);
  assert.equal((await queue.daily(supervisor,'2026-01-03')).jobs.closed,1);
  assert.equal((await queue.daily(supervisor,'2026-01-04')).jobs.closed,0);
  await db.query("UPDATE audita_lawyer_jobs SET filed_at='2026-01-04 03:00Z' WHERE id=$1",[job.id]);
  assert.equal((await queue.daily(winner,'2026-01-03')).jobs.lawyers[0].carried,1);
  assert.equal((await queue.daily(winner,'2026-01-04')).jobs.lawyers[0].carried,0);
  assert.doesNotMatch(JSON.stringify(active),/Cliente|protocol_number|12345|claimant|source_documents/);
  await assert.rejects(queue.daily(client),{status:403});
  for (const [module,schemaName] of [['pis','pis-pasep'],['ir','ir-exemption'],['energy','energy-audit']]) {
    await db.exec(await readFile(new URL(`../db/${schemaName}.sql`,import.meta.url),'utf8'));
    await db.query(`INSERT INTO audita_${module}_cases(id,tenant_id,user_id,assigned_user_id,encrypted_payload)
      VALUES ($1,1,101,$2,'test')`,[job.id,winner.id]);
    for (const actor of [winner.id,winner.id,client.id]) {
      await db.query(`INSERT INTO audita_${module}_events(case_id,actor_id,created_at,encrypted_payload
        ${module==='ir'?',id':''} ${module!=='energy'?',kind':''})
        VALUES ($1,$2,'2026-01-03 02:59Z','test' ${module==='ir'?',gen_random_uuid()':''} ${module!=='energy'?",'test'":''})`,[job.id,actor]);
    }
    const enabled = {[module]:true};
    assert.deepEqual((await queue.daily(supervisor,'2026-01-02',enabled)).activity,[{module,cases:1,actions:2}]);
    assert.equal((await queue.daily(loser,'2026-01-02',enabled)).activity[0].actions,0);
    assert.equal((await queue.daily(winner,'2026-01-03',enabled)).activity[0].cases,0);
  }
  await assert.rejects(queue.filingFields(winner, job.id), { status: 404 });
  assert.equal((await queue.submit(client, input)).status, "filed");
  const admin = { ...supervisor, id: 104 };
  await db.exec("INSERT INTO audita_users(id,tenant_id,email,name,role,password_hash) VALUES (104,1,'admin@example.test','Admin','super_admin','test')");
  assert.equal((await queue.routing(admin)).lawyerId, null);
  await assert.rejects(queue.routing(lawyer, { lawyerId: lawyer.id }), { status: 403 });
  await assert.rejects(queue.routing(client), { status: 403 });
  await assert.rejects(queue.routing(admin, { lawyerId: client.id }), { status: 422 });
  await assert.rejects(queue.routing(admin, {}), { status: 422 });
  const previous = await queue.submit(client, { ...input, key: "previous" });
  await queue.routing(admin, { lawyerId: loser.id });
  const saved = await db.dumpDataDir();
  await db.close();
  db = new PGlite({ loadDataDir: saved });
  assert.equal(Number((await queue.routing(admin)).lawyerId), loser.id);
  assert.equal((await queue.submit(client, { ...input, key: "previous" })).status, "queued");
  assert.equal((await queue.submit(client, input)).status, "filed");
  assert.equal((await queue.list(winner)).find(item => item.id === job.id).protocol_number, "12345");
  const next = await queue.submit(client, { ...input, key: "new" });
  assert.equal(next.status, "claimed");
  const mine = (await queue.list(loser)).filter(row => row.mine === true && row.status === "claimed");
  assert.deepEqual(mine.map(row => row.id), [next.id]);
  assert.ok(mine[0].claimed_at && mine[0].can_review);
  assert.deepEqual(await queue.filingFields(loser, next.id), fields);
  assert.ok(!(await queue.list(winner)).some(row => row.id === next.id));
  await assert.rejects(queue.document(winner, next.id, "report"), { status: 404 });
  await assert.rejects(queue.claim(winner, next.id), { status: 409 });
  assert.equal((await queue.submit(client, { ...input, key: "signed", claimant: { ...fields, lawyerUserId: winner.id } })).status, "queued");
  assert.equal((await queue.submit(client, { ...input, key: "matching", claimant: { ...fields, lawyerUserId: loser.id } })).status, "claimed");
  await queue.routing(admin, { lawyerId: winner.id });
  assert.equal((await queue.submit(client, { ...input, key: "new" })).id, next.id);
  assert.deepEqual(await queue.filingFields(loser, next.id), fields);
  await db.query("UPDATE audita_users SET status='disabled' WHERE id=$1", [winner.id]);
  await assert.rejects(queue.routing(admin, { lawyerId: winner.id }), { status: 422 });
  assert.equal((await queue.submit(client, { ...input, key: "inactive" })).status, "queued");
  await queue.routing(admin, { lawyerId: null });
  await db.query("UPDATE audita_users SET status='active' WHERE id=$1", [winner.id]);
  assert.equal((await queue.routing(admin)).lawyerId, null);
  assert.ok((await queue.list(loser)).some(row => row.id === previous.id && row.status === "queued"));
  assert.equal((await PDFDocument.load(await queue.customerReport(client, job.id))).getPageCount(), 3);
  assert.deepEqual((await queue.submit(client, input)).analysisSummary, analysisSummary);
  assert.deepEqual(Buffer.from((await queue.document(winner, job.id, "agreement")).bytes), pdf);
  const { addressNumber, addressComplement, district, caseValue, ...common } = fields;
  const debt = await queue.submit(client, { ...input, key: "debt", claimant: { ...common, module: "bank_debt",
    number: addressNumber, complement: addressComplement, neighborhood: district } });
  await queue.claim(winner, debt.id);
  assert.deepEqual(await queue.filingFields(winner, debt.id), { ...fields, caseValue: null });

  const cardSummary = {...analysisSummary,issuer:"Mercado Pago",invoiceCount:2,values:{simple:162.6,double:325.2,claim:325.2,undisputed:80}};
  const card = await queue.submit(client, { ...input, key: "card",
    legalProvider:{firmName:"Sociedade de teste", payoutBank:"Banco ABC",payoutAgency:"1234",payoutAccount:"554433-2"},
    claimant: { ...input.claimant, module: "card",analysisSummary:cardSummary,
      payoutBank:"Banco XYZ",payoutAgency:"1234",payoutType:"corrente",payoutAccount:"789456-1" } });
  const savedDraft = (await db.query("SELECT claimant FROM audita_lawyer_jobs WHERE id=$1",[card.id])).rows[0].claimant;
  assert.ok(savedDraft.draftData);
  assert.doesNotMatch(JSON.stringify(savedDraft), /789456-1|554433-2|Sociedade de teste|Banco XYZ/);
  await assert.rejects(queue.document(winner,card.id,"draft"),{status:404});
  const piece = await PDFDocument.create();
  piece.addPage([400, 500]);
  const initial = { bytes:Buffer.from(await piece.save()), revision:0, value:"325.20" };
  const save = (who, changes = {}) => queue.saveCardPetition(who, card.id, {...initial,...changes});
  await assert.rejects(save(winner), {status:409});
  await queue.claim(winner,card.id);
  await assert.rejects(queue.document(loser,card.id,"draft"),{status:404});
  await assert.rejects(queue.document(client,card.id,"draft"),{status:403});
  const draft=await queue.document(winner,card.id,"draft");
  assert.equal(draft.type,"application/rtf");
  for (const field of ["Mercado Pago","Cliente","325,20","162,60","80,00","789456-1","554433-2"]) assert.ok(draft.bytes.includes(field));
  await assert.rejects(save(client), {status:403});
  await assert.rejects(save(loser), {status:409});
  await assert.rejects(save(winner,{bytes:Buffer.from("%PDF-not-valid")}), {status:422});
  await assert.rejects(save(winner,{value:"0.00"}), {status:422});
  await assert.rejects(queue.saveCardPetition(winner,debt.id,initial), {status:409});
  assert.equal((await queue.filingFields(winner,card.id)).caseValue,null);
  assert.match((await queue.list(winner)).find(item=>item.id===card.id).module_label,/Petição pendente/);
  assert.deepEqual(await save(winner),{revision:1});
  const stored = (await db.query("SELECT petition_pdf FROM audita_card_petitions WHERE job_id=$1",[card.id])).rows[0];
  assert.equal(Buffer.from(stored.petition_pdf).includes(Buffer.from("%PDF-")),false);
  await assert.rejects(save(winner), {status:409});
  assert.equal((await queue.filingFields(winner,card.id)).caseValue,325.2);
  const cardListing = (await queue.list(winner)).find(item=>item.id===card.id);
  assert.equal(cardListing.card_petition.revision,1);
  assert.equal(cardListing.card_petition.caseValue,325.2);
  assert.deepEqual(cardListing.card_summary,cardSummary);
  assert.doesNotMatch(JSON.stringify([cardListing,await queue.filingFields(winner,card.id)]),/draftData|789456-1|554433-2|Sociedade de teste|Banco XYZ/);
  const packet=await PDFDocument.load((await queue.document(winner,card.id,"report")).bytes);
  assert.equal(packet.getPageCount(),4);
  assert.equal(packet.getPage(0).getWidth(),400);
  assert.equal((await PDFDocument.load((await queue.document(winner,card.id,"audit")).bytes)).getPageCount(),3);
  const customerPacket=await PDFDocument.load(await queue.customerReport(client,card.id));
  assert.equal(customerPacket.getPageCount(),4);
  assert.equal(customerPacket.getPage(1).getWidth(),375);
  assert.deepEqual((await queue.document(winner,card.id,"petition")).bytes,initial.bytes);
  await assert.rejects(queue.document(loser,card.id,"petition"),{status:404});
  await assert.rejects(queue.document(supervisor,card.id,"petition"),{status:403});
  assert.deepEqual(await save(winner,{revision:1,value:"410.57"}),{revision:2});
  assert.equal((await queue.filingFields(winner,card.id)).caseValue,410.57);
  await queue.complete(winner,card.id,"TESTE-123");
  await assert.rejects(save(winner,{revision:2}),{status:409});
  assert.equal((await db.query('SELECT count(*)::int AS n FROM audita_card_petitions WHERE job_id=$1',[card.id])).rows[0].n,2);
  await db.close();
});

test('complete Itau download appends saved power and all statement pages, preserving exact originals', async () => {
  const makePdf = async sizes => { const doc = await PDFDocument.create(); sizes.forEach(size => doc.addPage(size)); return Buffer.from(await doc.save()); };
  const report = await makePdf([[300,400]]);
  const power = await makePdf([[310,410]]);
  const statement = await makePdf([[320,420],[330,430]]);
  let row = { pdf: report, power_of_attorney_pdf: power, source_documents: [{name:'extrato.pdf',type:'application/pdf',base64:statement.toString('base64')}], claimant:{analysisSummary:{documentCount:1}} };
  const queue = createLawyerQueueService({getDb:()=>({dbReady:true,pool:{query:async()=>({rows:[row]})}})});
  const user={id:1,tenant_id:1}, id='00000000-0000-4000-8000-000000000001';
  const bytes = await queue.customerReport(user,id);
  const doc = await PDFDocument.load(bytes);
  assert.deepEqual(doc.getPages().map(p=>[p.getWidth(),p.getHeight()]), [[300,400],[310,410],[320,420],[330,430]]);
  const names=doc.catalog.lookup(PDFName.of('Names')).lookup(PDFName.of('EmbeddedFiles')).lookup(PDFName.of('Names'));
  const originals=[];
  for(let i=0;i<names.size();i+=2){const spec=names.lookup(i+1); const stream=spec.lookup(PDFName.of('EF')).lookup(PDFName.of('F'),PDFRawStream); originals.push(Buffer.from(decodePDFRawStream(stream).decode()));}
  assert.deepEqual(originals,[power,statement]);
  assert.equal((await PDFDocument.load(await queue.customerReport(user,id))).getPageCount(),4);
  assert.deepEqual(row.pdf, report);
  const legacy={...row,pdf:await makePdf([[360,400],[300,400],[301,400],[350,400]]),
    claimant:{analysisSummary:{reportPages:{start:1,count:2}}}};
  const legacyQueue=createLawyerQueueService({getDb:()=>({dbReady:true,pool:{query:async()=>({rows:[legacy]})}})});
  const ordered=await PDFDocument.load(await legacyQueue.customerReport(user,id));
  assert.deepEqual(ordered.getPages().map(p=>p.getWidth()),[300,301,360,350,310,320,330]);
  const card = {...row,pdf:await makePdf([[300,400],[345,410]]),claimant:{module:"card",fullName:"Pessoa de teste",uf:"SP",city:"São Paulo",
    analysisSummary:{issuer:"Itaú",invoiceCount:1,values:{simple:10,claim:20},reportPages:{start:0,count:1}}}};
  const cardQueue=createLawyerQueueService({
    getDb:()=>({dbReady:true,pool:{query:async()=>({rows:[card]})}}),
    renderDraft:async ({draft})=>{
      assert.match(draft,/EXCELENTÍSSIMO/);
      assert.match(draft,/grupo Itaú/);
      return makePdf([[380,420],[390,430]]);
    }
  });
  const packet=await PDFDocument.load(await cardQueue.customerReport(user,id));
  assert.deepEqual(packet.getPages().map(p=>p.getWidth()),[300,380,390,345,310,320,330]);
  assert.equal((await PDFDocument.load(await cardQueue.customerReport(user,id,true))).getPageCount(),1);
  delete card.claimant.analysisSummary.values;
  await assert.rejects(cardQueue.customerReport(user,id),{status:422});
  row={...row,source_documents:[]};
  await assert.rejects(queue.customerReport(user,id),{status:422});
  row={...row,power_of_attorney_pdf:null};
  await assert.rejects(queue.customerReport(user,id),{status:422});
  row={...row,claimant:{module:'bank_debt'}};
  assert.deepEqual(await queue.customerReport(user,id),report);
});

test("lawyer panel download uses a packaged ZIP and restricted roles", async () => {
  assert.throws(() => requireLawyerPanelAccess(null), { status: 401 });
  for (const role of ["member", "owner", "admin"]) assert.throws(() => requireLawyerPanelAccess({ role }), { status: 403 });
  for (const role of ["lawyer", "super_admin"]) requireLawyerPanelAccess({ role });
  const source = await readFile(new URL("../server.mjs", import.meta.url), "utf8");
  const [, file] = source.match(/filename = "(Audita-Peticoes-[\d.]+\.zip)"/);
  const zip = await readFile(new URL("../distribuicao/" + file, import.meta.url));
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const manifest = JSON.parse(await readFile(new URL("../extensao-advogado/chrome/manifest.json", import.meta.url)));
  assert.equal(file, "Audita-Peticoes-" + manifest.version + ".zip");
  const guide = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(guide.includes("Versão " + manifest.version));
  assert.ok(guide.includes("1-INSTALAR-AUDITA.cmd") && guide.includes("manifest.json"));
  const entries = [];
  // Diretório central do ZIP gerado pelo empacotador (sem comentário ou ZIP64).
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  for (let i = zip.readUInt32LE(end + 16); i < end;) {
    assert.equal(zip.readUInt32LE(i), 0x02014b50);
    const size = zip.readUInt16LE(i + 28);
    entries.push(zip.toString("utf8", i + 46, i + 46 + size));
    i += 46 + size + zip.readUInt16LE(i + 30) + zip.readUInt16LE(i + 32);
  }
  assert.deepEqual(entries.filter(name => name.endsWith("manifest.json")), ["manifest.json"]);
  for (const name of [manifest.background.service_worker, manifest.side_panel.default_path, manifest.action.default_icon,
    "1-INSTALAR-AUDITA.cmd", "ponte/instalar.mjs", "ponte/host.mjs"]) assert.ok(entries.includes(name), name);
  assert.equal(entries.some(name => name.endsWith(".ps1")), false);
  for (const build of ["Dockerfile", "captain-definition"]) {
    assert.ok((await readFile(new URL("../" + build, import.meta.url), "utf8")).includes("COPY distribuicao/" + file));
  }
});
