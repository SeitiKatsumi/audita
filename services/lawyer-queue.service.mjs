import { cardPetition } from "./card-petition.mjs";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { sealIr, openIr } from "./ir-exemption-domain.mjs";
import { cardPetitionText, petitionRevision } from "./jec-petition-itau-final.mjs";
import { createJecPetitionPdf, appendJecPetitionAttachments } from "./jec-petition-pdf.service.mjs";

async function completeItauReport(row) {
  // Other modules own their report composition. Legacy Itaú jobs have no module.
  if (row.claimant?.module && !["itau","card"].includes(row.claimant.module)) return Buffer.from(row.pdf);
  if (!row.power_of_attorney_pdf?.length) throw queueError(422, "A procuração não está disponível neste atendimento. Solicite a conferência dos documentos.");
  const sources = row.source_documents || [];
  if (!Array.isArray(sources) || sources.some(source => !source?.base64)) {
    throw queueError(422, "Os documentos originais deste atendimento estão incompletos.");
  }
  if (Number(row.claimant?.analysisSummary?.documentCount || 0) > sources.length) {
    throw queueError(422, "Faltam extratos originais neste atendimento. Solicite a conferência dos documentos.");
  }
  return Buffer.from(await appendJecPetitionAttachments(row.pdf, [
    ...(row.petition?.length ? [{ label: "Petição revisada", name: "peticao.pdf", bytes: row.petition,
      prepend: true, preserveOriginal: true }] : []),
    ...(row.customerDraft?.length ? [{ label: "Minuta da petição inicial", bytes: row.customerDraft, insertAt: row.claimant.analysisSummary.reportPages?.count }] : []),
    { label: "Procuração", name: "procuracao.pdf", bytes: row.power_of_attorney_pdf, preserveOriginal: true },
    ...sources.map((source, index) => ({
      label: "Extrato ou fatura original", name: `extrato-${index + 1}-${source.name || "documento"}`,
      bytes: Buffer.from(source.base64, "base64"), preserveOriginal: true,
    })),
  ]));
}

export function queueError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function requireLawyer(user) {
  if (!user) throw queueError(401, "Entre na Audita para continuar.");
  if (user.role !== "lawyer") throw queueError(403, "Acesso exclusivo para advogados autorizados pela Audita.");
}

export function requireLawyerPanelAccess(user) {
  if (user?.role !== "super_admin") requireLawyer(user);
}

const canReviewJob = `(COALESCE(lawyer_id = $1, false) OR ($2::boolean AND user_id = $1 AND tenant_id = $3))`;
const reviewParams = user => [user.id, user.role === "super_admin", user.tenant_id];

// A suspensão da conta reabre a fila manual para novos pedidos.
export const activeLawyerRouting = `SELECT u.id FROM audita_lawyer_routing r
  JOIN audita_users u ON u.id=r.lawyer_id AND u.role='lawyer' AND u.status='active'`;

export function createLawyerQueueService({ getDb, renderDraft = createJecPetitionPdf }) {
  function db() {
    const { pool, dbReady } = getDb();
    if (!pool || !dbReady) throw queueError(503, "A fila está indisponível. Tente novamente; sua solicitação ainda não foi enviada.");
    return pool;
  }

  async function routing(actor, input) {
    if (actor?.role !== "super_admin") throw queueError(403, "Acesso restrito à administração.");
    if (input !== undefined) {
      const id = input?.lawyerId;
      if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw queueError(422, "Advogado inválido.");
      const result = await db().query(`INSERT INTO audita_lawyer_routing (lawyer_id, updated_by)
        SELECT $1::bigint, $2::bigint WHERE $1::bigint IS NULL OR EXISTS
          (SELECT 1 FROM audita_users WHERE id=$1 AND role='lawyer' AND status='active')
        ON CONFLICT (singleton) DO UPDATE SET lawyer_id=EXCLUDED.lawyer_id,
          updated_by=EXCLUDED.updated_by, updated_at=NOW() RETURNING lawyer_id`, [id, actor.id]);
      if (!result.rows.length) throw queueError(422, "Selecione um advogado ativo.");
    }
    const { rows } = await db().query(activeLawyerRouting);
    return { lawyerId: rows[0]?.id ?? null };
  }

  async function submit(user, { key, claimant, documents, acceptance, sources = [], legalProvider }) {
    if (!user) throw queueError(401, "Entre na Audita para concluir sua solicitação.");
    if (!key || !claimant?.fullName || !claimant?.uf || !acceptance?.id ||
        !["report", "powerOfAttorney", "agreement"].every(name => Buffer.isBuffer(documents?.[name]) && documents[name].length)) {
      throw queueError(422, "Documentos e assinatura precisam estar completos.");
    }
    // Não replicar as contas bancárias no resumo nem nos campos da extensão.
    const {payoutBank, payoutType, payoutAccount, payoutAgency, payoutPix, ...registration} = claimant;
    claimant = registration;
    if (registration.module === "card" && (legalProvider || payoutBank || payoutAccount || payoutPix)) {
      claimant.draftData = sealIr({payoutBank, payoutType, payoutAccount, payoutAgency, payoutPix, legalProvider},
        petitionKey(), `card-draft:${user.tenant_id}:${user.id}:${acceptance.id}`);
    }
    // ponytail: PDFs ficam no PostgreSQL para salvar o conjunto atomicamente; mover para armazenamento privado se o volume exigir.
    // A indicação em procuração anterior prevalece. Reenvios não mudam o responsável.
    const result = await db().query(`WITH destination AS (
        SELECT (${activeLawyerRouting}
          WHERE $4::jsonb->>'lawyerUserId' IS NULL OR u.id::text=$4::jsonb->>'lawyerUserId') AS id
      ) INSERT INTO audita_lawyer_jobs
      (tenant_id, user_id, submission_key, claimant, acceptance, report_pdf, power_of_attorney_pdf, agreement_pdf,
       source_documents, lawyer_id, status, claimed_at)
      SELECT $1,$2,$3,
        CASE WHEN needs_claim AND destination.id IS NOT NULL
          THEN $4::jsonb || jsonb_build_object('lawyerUserId', destination.id) ELSE $4::jsonb END,
        $5,$6,$7,$8,$9, CASE WHEN NOT needs_claim THEN destination.id END,
        CASE WHEN destination.id IS NULL OR needs_claim THEN 'queued' ELSE 'claimed' END,
        CASE WHEN destination.id IS NOT NULL AND NOT needs_claim THEN NOW() END FROM destination
        CROSS JOIN (SELECT COALESCE($4::jsonb->>'module'='card',false) AS needs_claim) route
      ON CONFLICT (user_id, submission_key) DO UPDATE SET submission_key = EXCLUDED.submission_key
      RETURNING id, status, created_at, claimant->'analysisSummary' AS "analysisSummary"`, [user.tenant_id, user.id,
      createHash("sha256").update(key).digest("hex"), claimant, acceptance,
      documents.report, documents.powerOfAttorney, documents.agreement, JSON.stringify(sources)]);
    return result.rows[0];
  }

  async function daily(user, day, modules = {}) {
    requireLawyerPanelAccess(user);
    const team = user.role === 'super_admin';
    const today = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'});
    day ??= today;
    const date = new Date(day + 'T00:00:00Z');
    if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(day) || day > today || !Number.isFinite(+date) || date.toISOString().slice(0,10) !== day) {
      throw Object.assign(queueError(400, 'Escolha uma data válida até hoje.'), {code:'invalid_date'});
    }
    const bounds = `WITH bounds AS (
      SELECT $1::date::timestamp AT TIME ZONE 'America/Sao_Paulo' AS start_at,
             ($1::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' AS end_at
    )`;
    // Um caso assumido amanhã ainda estava na fila no encerramento do dia consultado.
    const {rows} = await db().query(`${bounds}, entries AS (
      SELECT 'jobs' AS source, lawyer_id, created_at, claimed_at, claimed_at AS responded_at, filed_at AS finished
      FROM audita_lawyer_jobs
      UNION ALL
      SELECT 'chats', lawyer_id, created_at, claimed_at, first_reply_at,
             CASE WHEN status='closed' THEN COALESCE(closed_at,updated_at) END
      FROM audita_support_chats
    ), events AS (
      SELECT *, CASE WHEN claimed_at >= end_at THEN NULL ELSE lawyer_id END AS responsible
      FROM entries CROSS JOIN bounds
      WHERE created_at < end_at AND (finished IS NULL OR finished >= start_at)
        AND ($2::boolean OR (lawyer_id=$3 AND (claimed_at IS NULL OR claimed_at < end_at)))
    ), counts AS (
      SELECT source, responsible,
        count(*) FILTER (WHERE created_at >= start_at)::int AS received,
        count(*) FILTER (WHERE claimed_at >= start_at AND claimed_at < end_at)::int AS taken,
        count(*) FILTER (WHERE finished < end_at)::int AS closed,
        count(*) FILTER (WHERE finished IS NULL OR finished >= end_at)::int AS open,
        count(*) FILTER (WHERE (finished IS NULL OR finished >= end_at) AND claimed_at < start_at)::int AS carried,
        count(*) FILTER (WHERE (finished IS NULL OR finished >= end_at) AND claimed_at IS NOT NULL
          AND (responded_at IS NULL OR responded_at >= end_at))::int AS waiting,
        count(*) FILTER (WHERE responded_at >= start_at AND responded_at < end_at)::int AS answered,
        sum(extract(epoch FROM responded_at-created_at)) FILTER
          (WHERE responded_at >= start_at AND responded_at < end_at)::float8 AS seconds,
        bool_or(responsible IS NOT NULL AND claimed_at IS NULL) AS legacy
      FROM events GROUP BY source, responsible
    )
    SELECT u.name, c.* FROM counts c LEFT JOIN audita_users u ON u.id=c.responsible
    ORDER BY c.open DESC, c.taken DESC, u.name`, [day,team,user.id]);
    function summarize(source) {
      const all = rows.filter(row => row.source === source);
      const lawyers = all.filter(row => row.responsible != null);
      const total = key => lawyers.reduce((sum,row)=>sum+(row[key] || 0),0);
      const average = (seconds,n) => n ? Math.round(seconds / n) : null;
      return {
        ...(team && {received:all.reduce((n,row)=>n+row.received,0), queued:all.find(row=>row.responsible==null)?.open || 0}),
        taken:total('taken'), closed:total('closed'), open:total('open'),
        averageSeconds:average(total('seconds'),total('answered')),
        ...(source === 'chats' && {legacy:lawyers.some(row=>row.legacy)}),
        lawyers: lawyers.map(({name,taken,open,closed,waiting,answered,seconds,carried})=>({
          name,taken,open,closed,averageSeconds:average(seconds,answered),
          ...(source === 'chats' ? {waiting,answered} : {carried})
        }))
      };
    }
    // Os demais serviços registram eventos, mas nem todos registram a data de atribuição.
    const activity = [];
    for (const module of ['pis','ir','energy']) {
      if (!modules[module]) continue;
      const result = await db().query(`${bounds}
        SELECT count(DISTINCT e.case_id)::int AS cases, count(*)::int AS actions
        FROM audita_${module}_events e JOIN audita_${module}_cases c ON c.id=e.case_id CROSS JOIN bounds
        WHERE e.created_at>=start_at AND e.created_at<end_at AND e.actor_id=c.assigned_user_id
          AND e.actor_id<>c.user_id AND ($2::boolean OR e.actor_id=$3)`, [day,team,user.id]);
      activity.push({module,...result.rows[0]});
    }
    return {day,today,team,jobs:summarize('jobs'),chats:summarize('chats'),activity};
  }

  async function list(user) {
    requireLawyerPanelAccess(user);
    // ponytail: listagem integral; paginar quando o volume de atendimentos exigir.
    // A fila central mostra apenas localização até o advogado assumir o atendimento.
    const { rows } = await db().query(`SELECT id, status, created_at, claimed_at, filed_at, protocol_number,
      claimant->>'uf' AS uf, claimant->>'city' AS city,
      claimant->>'moduleLabel' AS module_label,
      CASE WHEN access.can_review AND claimant->>'module'='card' THEN claimant->'analysisSummary' END AS card_summary,
      CASE WHEN lawyer_id = $1 AND claimant->>'module'='card' THEN (
        SELECT jsonb_build_object('revision', p.revision, 'caseValue', p.case_value, 'createdAt', p.created_at)
        FROM audita_card_petitions p WHERE p.job_id=audita_lawyer_jobs.id AND p.lawyer_id=$1
        ORDER BY p.revision DESC LIMIT 1
      ) END AS card_petition,
      CASE WHEN access.can_review THEN claimant->>'fullName' END AS client_name,
      CASE WHEN access.can_review THEN (SELECT jsonb_agg(item->>'name' ORDER BY position)
        FROM jsonb_array_elements(source_documents) WITH ORDINALITY AS source(item, position)) END AS sources,
      lawyer_id = $1 AS mine, access.can_review
      FROM audita_lawyer_jobs
      CROSS JOIN LATERAL (SELECT ${canReviewJob} AS can_review) access
      WHERE $2::boolean OR (status = 'queued' AND (claimant->>'lawyerUserId' IS NULL OR claimant->>'lawyerUserId' = ($1::bigint)::text)) OR lawyer_id = $1
      ORDER BY created_at DESC`, reviewParams(user));
    // O agente 0.8 lê o título do caso diretamente desta lista.
    for (const job of rows) {
      if (job.mine && job.status === 'claimed' && job.card_summary && !job.card_petition)
        job.module_label = (job.module_label || 'Cobranças indevidas · Cartão') + ' · Petição pendente';
    }
    return rows;
  }

  async function claim(user, id) {
    requireLawyer(user);
    const result = await db().query(`UPDATE audita_lawyer_jobs
      SET lawyer_id = $2, status = 'claimed', claimed_at = NOW()
      WHERE id = $1 AND status = 'queued' AND lawyer_id IS NULL
      AND (claimant->>'lawyerUserId' IS NULL OR claimant->>'lawyerUserId' = ($2::bigint)::text)
      RETURNING id, status`, [id, user.id]);
    if (!result.rows[0]) throw queueError(409, "Esta solicitação já foi assumida. Atualize a fila.");
    return result.rows[0];
  }

  async function filingFields(user, id) {
    requireLawyer(user);
    const result = await db().query(`SELECT
      claimant->>'fullName' AS "fullName", claimant->>'document' AS document,
      claimant->>'email' AS email, claimant->>'phone' AS phone,
      claimant->>'postalCode' AS "postalCode", claimant->>'street' AS street,
      COALESCE(claimant->>'addressNumber', claimant->>'number') AS "addressNumber",
      COALESCE(claimant->>'addressComplement', claimant->>'complement') AS "addressComplement",
      COALESCE(claimant->>'district', claimant->>'neighborhood') AS district,
      claimant->>'city' AS city, claimant->>'uf' AS uf,
      CASE WHEN claimant->>'module'='card' THEN (
        SELECT to_jsonb(p.case_value) FROM audita_card_petitions p
        WHERE p.job_id=$1 AND p.lawyer_id=$2 ORDER BY p.revision DESC LIMIT 1
      ) ELSE claimant->'caseValue' END AS "caseValue"
      FROM audita_lawyer_jobs WHERE id = $1 AND lawyer_id = $2 AND status = 'claimed'`, [id, user.id]);
    if (!result.rows[0]) throw queueError(404, "Petição não encontrada entre seus atendimentos em aberto.");
    return result.rows[0];
  }

  function petitionKey() {
    const key = getDb().profileEncryptionKey;
    if (!key) throw queueError(503, "Armazenamento de petições indisponível.");
    return key;
  }

  const petitionContext = (id, lawyer, revision, value) =>
    `card-petition:${id.toLowerCase()}:${lawyer}:${revision}:${Number(value).toFixed(2)}`;

  async function currentPetition(user, id) {
    requireLawyer(user);
    const { rows:[piece] } = await db().query(`SELECT p.revision,p.case_value,p.petition_pdf
      FROM audita_card_petitions p JOIN audita_lawyer_jobs j ON j.id=p.job_id AND j.lawyer_id=p.lawyer_id
      WHERE p.job_id=$1 AND p.lawyer_id=$2 ORDER BY p.revision DESC LIMIT 1`, [id,user.id]);
    if (!piece) return null;
    return openIr(Buffer.from(piece.petition_pdf).toString('base64'), petitionKey(),
      petitionContext(id,user.id,piece.revision,piece.case_value),true);
  }

  async function saveCardPetition(user, id, { bytes, value, revision }) {
    requireLawyer(user);
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= 2147483647 ||
        typeof value !== "string" || !/^\d{1,12}\.\d{2}$/.test(value) || Number(value) <= 0) {
      throw queueError(422, "Confira o valor da causa e a versão da petição.");
    }
    if (!Buffer.isBuffer(bytes) || bytes.length > 12 * 1024 * 1024 || !bytes.subarray(0,5).equals(Buffer.from("%PDF-"))) {
      throw queueError(422, "Envie uma petição em PDF de até 12 MB.");
    }
    const pdf = await PDFDocument.load(bytes, {updateMetadata:false}).catch(() => null);
    if (!pdf?.getPageCount()) throw queueError(422, "Confira se a petição abre corretamente e se está sem senha.");
    const encrypted = sealIr(bytes,petitionKey(),petitionContext(id,user.id,revision+1,value));
    const result = await db().query(`WITH assigned AS (
        SELECT id FROM audita_lawyer_jobs WHERE id=$1 AND lawyer_id=$2 AND status='claimed'
          AND claimant->>'module'='card' FOR UPDATE
      )
      INSERT INTO audita_card_petitions (job_id, lawyer_id, revision, case_value, petition_pdf)
      SELECT id,$2,$3::integer+1,$4,$5 FROM assigned WHERE $3 = COALESCE((
        SELECT MAX(revision) FROM audita_card_petitions WHERE job_id=$1),0)
      ON CONFLICT DO NOTHING RETURNING revision`, [id, user.id, revision, value, Buffer.from(encrypted,"base64")]);
    if (!result.rows.length) throw queueError(409, "O atendimento ou a petição mudou. Atualize a fila antes de salvar.");
    return result.rows[0];
  }

  async function document(user, id, name) {
    requireLawyerPanelAccess(user);
    if (name === "draft") {
      requireLawyer(user);
      const {rows} = await db().query(`SELECT claimant,tenant_id,user_id,acceptance->>'id' AS receipt FROM audita_lawyer_jobs
        WHERE id=$1 AND lawyer_id=$2 AND claimant->>'module'='card' AND status='claimed'`, [id,user.id]);
      const claimant=rows[0]?.claimant;
      if (!Number.isFinite(claimant?.analysisSummary?.values?.simple)) throw queueError(404, "Minuta indisponível para este atendimento.");
      const row=rows[0];
      const {legalProvider,...payout}=claimant.draftData ? openIr(claimant.draftData,petitionKey(),
        `card-draft:${row.tenant_id}:${row.user_id}:${row.receipt}`) : {};
      return {bytes:cardPetition({...claimant,...payout},legalProvider),name:"minuta-cartao.rtf",type:"application/rtf"};
    }
    const params = [...reviewParams(user), id];
    const columns = { report: "report_pdf", powerOfAttorney: "power_of_attorney_pdf", agreement: "agreement_pdf" };
    if (/^source-\d+$/.test(name)) {
      const result = await db().query(`SELECT source_documents->$5::int AS document FROM audita_lawyer_jobs
        WHERE id = $4 AND ${canReviewJob}`, [...params, Number(name.slice(7))]);
      const source = result.rows[0]?.document;
      if (!source) throw queueError(404, "Documento não encontrado.");
      return { bytes: Buffer.from(source.base64, "base64"), name: source.name, type: source.type };
    }
    if (name === "petition") {
      const bytes = await currentPetition(user,id);
      if (!bytes) throw queueError(404, "Petição não encontrada.");
      return {bytes,name:"peticao.pdf",type:"application/pdf"};
    }
    if (name === "audit") columns.audit = "report_pdf";
    if (!Object.hasOwn(columns, name)) throw queueError(404, "Documento não encontrado.");
    const result = await db().query(`SELECT ${columns[name]} AS pdf, power_of_attorney_pdf, source_documents, claimant FROM audita_lawyer_jobs
      WHERE id = $4 AND ${canReviewJob}`, params);
    if (!result.rows[0]) throw queueError(404, "Documento não encontrado entre seus casos.");
    const row = result.rows[0];
    if (name === "audit" && row.claimant?.module !== "card") throw queueError(404, "Laudo não encontrado.");
    if (name === "report" && row.claimant?.module === "card" && user.role === "lawyer") {
      row.petition = await currentPetition(user,id);
    }
    const bytes = name === "report" || name === "audit" ? await completeItauReport(row) : row.pdf;
    return { bytes, name: `${name}.pdf`, type: "application/pdf" };
  }

  async function customerReport(user, id, compact = false) {
    if (!user?.id || !user.tenant_id) throw queueError(401, "Entre na Audita para acessar sua petição.");
    if (user.status && user.status !== 'active') throw queueError(403, "Acesso indisponível.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) throw queueError(404, "Documento não encontrado.");
    const result = await db().query(`SELECT report_pdf AS pdf, power_of_attorney_pdf, source_documents, claimant FROM audita_lawyer_jobs
      WHERE id = $1 AND user_id = $2 AND tenant_id = $3`, [id, user.id, user.tenant_id]);
    if (!result.rows[0]?.pdf) throw queueError(404, "Documento não encontrado.");
    const row = result.rows[0];
    const pages = row.claimant?.analysisSummary?.reportPages;
    // No fluxo Itaú original a peça já está gravada antes do laudo.
    const legacy = !row.claimant?.module || row.claimant.module === "itau";
    if (pages && (compact || (legacy && pages.start > 0))) {
      const { start, count } = pages;
      const source = await PDFDocument.load(row.pdf);
      if (!Number.isInteger(start) || start < 0 || !Number.isInteger(count) || count < 1 ||
          start + count > source.getPageCount()) throw queueError(422, "Relatório indisponível.");
      if (!compact) {
        const auditPages = source.getPages().slice(start, start + count);
        for (let i = 0; i < count; i++) source.removePage(start);
        auditPages.forEach((page, i) => source.insertPage(i, page));
        return completeItauReport({...row, pdf: Buffer.from(await source.save())});
      }
      const report = await PDFDocument.create();
      const selected = await report.copyPages(source, source.getPageIndices().slice(start, start + count));
      for (const page of selected) report.addPage(page);
      return Buffer.from(await report.save());
    }
    // O laudo de cartão é salvo sem a peça. A versão privada do advogado fica no painel.
    if (!compact && row.claimant?.module === "card") {
      const { draftData, ...claimant } = row.claimant;
      const summary = claimant.analysisSummary;
      if (!summary?.values || !claimant.fullName || !claimant.uf) {
        throw queueError(422, "Dados insuficientes para montar a petição. Solicite a conferência do atendimento.");
      }
      const draft = cardPetitionText(claimant);
      const customerDraft = await renderDraft({
        ready: true, claimant, draft,
        template: { revision: petitionRevision, label: "Minuta da petição inicial" },
      });
      if (!customerDraft?.length) throw queueError(422, "Não foi possível gerar a petição inicial.");
      return completeItauReport({...row, customerDraft});
    }
    return completeItauReport(row);
  }

  async function complete(user, id, protocol) {
    requireLawyer(user);
    const number = String(protocol || "").trim();
    if (number.length < 5 || number.length > 100 || /[\x00-\x1f]/.test(number)) throw queueError(422, "Informe o número do protocolo fornecido pelo tribunal.");
    const result = await db().query(`UPDATE audita_lawyer_jobs SET status = 'filed', protocol_number = $3, filed_at = NOW()
      WHERE id = $1 AND lawyer_id = $2 AND status = 'claimed' RETURNING id, status`, [id, user.id, number]);
    if (!result.rows[0]) throw queueError(409, "O caso não está disponível para conclusão por sua conta.");
    return result.rows[0];
  }
  return { routing, submit, list, daily, claim, filingFields, saveCardPetition, document, customerReport, complete };
}
