import { createHash } from "node:crypto";
import { appendJecPetitionAttachments } from "./jec-petition-pdf.service.mjs";

async function completeItauReport(row) {
  // Other modules own their report composition. Legacy Itaú jobs have no module.
  if (row.claimant?.module && row.claimant.module !== "itau") return Buffer.from(row.pdf);
  if (!row.power_of_attorney_pdf?.length) throw queueError(422, "A procuração não está disponível neste atendimento. Solicite a conferência dos documentos.");
  const sources = row.source_documents || [];
  if (!Array.isArray(sources) || sources.some(source => !source?.base64)) {
    throw queueError(422, "Os documentos originais deste atendimento estão incompletos.");
  }
  if (Number(row.claimant?.analysisSummary?.documentCount || 0) > sources.length) {
    throw queueError(422, "Faltam extratos originais neste atendimento. Solicite a conferência dos documentos.");
  }
  return Buffer.from(await appendJecPetitionAttachments(row.pdf, [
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

export function createLawyerQueueService({ getDb }) {
  function db() {
    const { pool, dbReady } = getDb();
    if (!pool || !dbReady) throw queueError(503, "A fila está indisponível. Tente novamente; sua solicitação ainda não foi enviada.");
    return pool;
  }

  async function submit(user, { key, claimant, documents, acceptance, sources = [] }) {
    if (!user) throw queueError(401, "Entre na Audita para concluir sua solicitação.");
    if (!key || !claimant?.fullName || !claimant?.uf || !acceptance?.id ||
        !["report", "powerOfAttorney", "agreement"].every(name => Buffer.isBuffer(documents?.[name]) && documents[name].length)) {
      throw queueError(422, "Documentos e assinatura precisam estar completos.");
    }
    // ponytail: PDFs ficam no PostgreSQL para salvar o conjunto atomicamente; mover para armazenamento privado se o volume exigir.
    const result = await db().query(`INSERT INTO audita_lawyer_jobs
      (tenant_id, user_id, submission_key, claimant, acceptance, report_pdf, power_of_attorney_pdf, agreement_pdf, source_documents)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (user_id, submission_key) DO UPDATE SET submission_key = EXCLUDED.submission_key
      RETURNING id, status, created_at, claimant->'analysisSummary' AS "analysisSummary"`, [user.tenant_id, user.id,
      createHash("sha256").update(key).digest("hex"), claimant, acceptance,
      documents.report, documents.powerOfAttorney, documents.agreement, JSON.stringify(sources)]);
    return result.rows[0];
  }

  async function list(user) {
    requireLawyerPanelAccess(user);
    // ponytail: listagem integral; paginar quando o volume de atendimentos exigir.
    // A fila central mostra apenas localização até o advogado assumir o atendimento.
    return (await db().query(`SELECT id, status, created_at, claimed_at, filed_at, protocol_number,
      claimant->>'uf' AS uf, claimant->>'city' AS city,
      claimant->>'moduleLabel' AS module_label,
      CASE WHEN access.can_review THEN claimant->>'fullName' END AS client_name,
      CASE WHEN access.can_review THEN (SELECT jsonb_agg(item->>'name' ORDER BY position)
        FROM jsonb_array_elements(source_documents) WITH ORDINALITY AS source(item, position)) END AS sources,
      lawyer_id = $1 AS mine, access.can_review
      FROM audita_lawyer_jobs
      CROSS JOIN LATERAL (SELECT ${canReviewJob} AS can_review) access
      WHERE $2::boolean OR (status = 'queued' AND (claimant->>'lawyerUserId' IS NULL OR claimant->>'lawyerUserId' = ($1::bigint)::text)) OR lawyer_id = $1
      ORDER BY created_at DESC`, reviewParams(user))).rows;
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
      claimant->>'city' AS city, claimant->>'uf' AS uf, claimant->'caseValue' AS "caseValue"
      FROM audita_lawyer_jobs WHERE id = $1 AND lawyer_id = $2 AND status = 'claimed'`, [id, user.id]);
    if (!result.rows[0]) throw queueError(404, "Petição não encontrada entre seus atendimentos em aberto.");
    return result.rows[0];
  }

  async function document(user, id, name) {
    requireLawyerPanelAccess(user);
    const params = [...reviewParams(user), id];
    const columns = { report: "report_pdf", powerOfAttorney: "power_of_attorney_pdf", agreement: "agreement_pdf" };
    if (/^source-\d+$/.test(name)) {
      const result = await db().query(`SELECT source_documents->$5::int AS document FROM audita_lawyer_jobs
        WHERE id = $4 AND ${canReviewJob}`, [...params, Number(name.slice(7))]);
      const source = result.rows[0]?.document;
      if (!source) throw queueError(404, "Documento não encontrado.");
      return { bytes: Buffer.from(source.base64, "base64"), name: source.name, type: source.type };
    }
    if (!Object.hasOwn(columns, name)) throw queueError(404, "Documento não encontrado.");
    const result = await db().query(`SELECT ${columns[name]} AS pdf, power_of_attorney_pdf, source_documents, claimant FROM audita_lawyer_jobs
      WHERE id = $4 AND ${canReviewJob}`, params);
    if (!result.rows[0]) throw queueError(404, "Documento não encontrado entre seus casos.");
    return { bytes: name === "report" ? await completeItauReport(result.rows[0]) : result.rows[0].pdf, name: `${name}.pdf`, type: "application/pdf" };
  }

  async function customerReport(user, id) {
    if (!user?.id || !user.tenant_id) throw queueError(401, "Entre na Audita para acessar sua petição.");
    if (user.status && user.status !== 'active') throw queueError(403, "Acesso indisponível.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) throw queueError(404, "Documento não encontrado.");
    const result = await db().query(`SELECT report_pdf AS pdf, power_of_attorney_pdf, source_documents, claimant FROM audita_lawyer_jobs
      WHERE id = $1 AND user_id = $2 AND tenant_id = $3`, [id, user.id, user.tenant_id]);
    if (!result.rows[0]?.pdf) throw queueError(404, "Documento não encontrado.");
    return completeItauReport(result.rows[0]);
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
  return { submit, list, claim, filingFields, document, customerReport, complete };
}
