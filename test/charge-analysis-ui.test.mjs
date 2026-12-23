import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";

import {
  buildChargeCompletionMarkup,
  buildCardReviewForm,
  buildCardReviewMarkup,
  buildChargeAuditSnapshot,
  buildChargeCalculationSnapshot,
  buildChargeEstimate,
  buildChargeJecHandoff,
  buildChargeProgressSnapshot,
  CHARGE_ANALYSIS_BRANDS,
  ITAU_DOCUMENT_REQUEST_TEMPLATE,
  mergeChargeAnalysisFiles,
} from "../charge-analysis.js";
import { ITAU_FAQ_ITEMS, ITAU_FAQ_LEGAL_NOTICE } from "../itau-faq.js";
import { resolveItauChargeServiceTier } from "../services/billing-catalog.service.mjs";

const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const plansHtml = readFileSync(new URL("../plans.html", import.meta.url), "utf8");
const appJs = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const stylesCss = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");
const chargeAnalysisJs = readFileSync(
  new URL("../charge-analysis.js", import.meta.url),
  "utf8",
);
const serverJs = readFileSync(new URL("../server.mjs", import.meta.url), "utf8");
const powerOfAttorneyTemplate = readFileSync(
  new URL("../assets/documents/procuracao-ad-judicia-et-extra.pdf", import.meta.url),
);

test("charge analysis module is available from the dashboard sidebar", () => {
  assert.match(indexHtml, /href="#analise-cobrancas"/);
  assert.match(indexHtml, /id="analise-cobrancas" data-page="analise-cobrancas"/);
  assert.match(appJs, /"analise-cobrancas":\s*\{/);
});

test("sidebar groups service modules and preserves adaptive navigation", () => {
  const chargeMainLink = indexHtml.match(
    /<a href="#central-servicos"[\s\S]*?Central de Serviços[\s\S]*?<\/a>/,
  )?.[0];
  const accountLink = indexHtml.match(
    /<a href="#meus-dados">[\s\S]*?<\/a>/,
  )?.[0];

  assert.ok(chargeMainLink);
  assert.match(chargeMainLink, /assets\/nav-icons\/tool\.svg/);
  assert.ok(accountLink);
  assert.match(accountLink, /Meus Dados/);
  assert.match(indexHtml, /href="#planos"/);
  const sidebar = indexHtml.slice(indexHtml.indexOf('<nav class="nav-list">'), indexHtml.indexOf('</nav>'));
  assert.doesNotMatch(sidebar, /#historico|#meu-painel|#admin-planos|#admin-consumo/);
  assert.doesNotMatch(indexHtml, /Ferramentas de Consulta \(Dev\)/);
  for (const route of ["consulta-tjdft", "consulta-tjdft-pf", "consulta-tjdft-pj", "consulta-cnib"]) {
    assert.ok(chargeMainLink.includes(route));
    if(route!=="consulta-cnib")assert.ok(indexHtml.includes(`class="service-card-entry" href="#${route.startsWith("consulta-tjdft") ? "analise-vendedor" : route}"`));
  }
  assert.ok(indexHtml.indexOf(accountLink) > indexHtml.indexOf("#central-servicos"));
  assert.match(indexHtml, /id="sidebarToggleIcon"[\s\S]*?assets\/nav-icons\/chevron-left\.svg/);
  assert.match(indexHtml, /id="sidebarScrim"/);
  assert.match(appJs, /classList\.add\("has-active-child"\)/);
  assert.match(stylesCss, /body\.sidebar-collapsed \.nav-group\.has-active-child > summary/);
  assert.match(stylesCss, /body\.sidebar-collapsed \.nav-label\s*\{[\s\S]*?position:\s*absolute/);
});

test("Audita AI uses a generic AI icon and standard sidebar colors", () => {
  const aiLink = indexHtml.match(
    /<a class="nav-ai" href="\/chat"[\s\S]*?<\/a>/,
  )?.[0];

  assert.ok(aiLink);
  assert.match(aiLink, /assets\/nav-icons\/sparkles\.svg/);
  assert.doesNotMatch(aiLink, /assets\/nav-icons\/audita-ai\.svg/);
  assert.doesNotMatch(aiLink, /square-rounded-letter-a\.svg/);
  assert.doesNotMatch(stylesCss, /\.nav-list a\.nav-ai \.nav-icon/);
  assert.doesNotMatch(stylesCss, /\.nav-list a\.nav-ai\s*\{/);
});

test("every Audita surface uses the official logo asset", () => {
  const surfaces = [indexHtml, plansHtml, appJs];
  for (const surface of surfaces) {
    assert.doesNotMatch(surface, /audita-logo-white\.svg/);
  }
  assert.match(indexHtml, /assets\/audita-logo-original\.png/);
  assert.match(plansHtml, /assets\/audita-logo-original\.png/);
  assert.match(appJs, /assets\/audita-logo-original\.png/);
});

test("charge analysis messages use the Audita profile avatar", () => {
  assert.match(chargeAnalysisJs, /assets\/audita-profile-assistant\.png/);
  assert.match(stylesCss, /\.charge-analysis-avatar\s*\{[\s\S]*?border-radius:\s*50%/);
  assert.match(stylesCss, /\.charge-analysis-avatar img\s*\{[\s\S]*?transform:\s*scale\(2\.1\)/);
});

test("sidebar keeps expanded groups scrollable and collapsed icons centered", () => {
  assert.match(stylesCss, /\.nav-list\s*\{[\s\S]*?grid-auto-rows:\s*max-content/);
  assert.match(
    stylesCss,
    /body\.sidebar-collapsed \.nav-list (?:a|summary),[\s\S]*?width:\s*100%[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\)/,
  );
  assert.match(appJs, /function keepNavGroupVisible\(group\)/);
  assert.match(appJs, /group\.addEventListener\("toggle", \(\) => keepNavGroupVisible\(group\)\)/);
  assert.match(appJs, /navList\.scrollBy\(\{/);
});

test("sidebar stays in compact desktop mode until the true mobile breakpoint", () => {
  assert.match(stylesCss, /@media \(max-width: 960px\)\s*\{[\s\S]*?\.mobile-menu-button/);
  assert.match(
    stylesCss,
    /@media \(min-width: 961px\) and \(max-width: 1280px\)\s*\{[\s\S]*?--sidebar-width:\s*300px/,
  );
  assert.match(stylesCss, /@media \(max-width: 1120px\)\s*\{[\s\S]*?\.hero-grid/);
  assert.ok((appJs.match(/max-width: 960px/g) || []).length >= 2);
  assert.doesNotMatch(appJs, /max-width: 1120px/);
});

test("home links to the service catalog without duplicate module shortcuts", () => {
  const homeStart = indexHtml.indexOf('<section class="home-hero"');
  const homeEnd = indexHtml.indexOf('<section class="seller-analysis-page"', homeStart);
  const homeMarkup = indexHtml.slice(homeStart, homeEnd);

  assert.ok(homeStart >= 0 && homeEnd > homeStart);
  assert.doesNotMatch(homeMarkup, /class="home-module-action"|href="#analise-cobrancas"|href="#analise-vendedor"/);
  assert.match(homeMarkup, /href="#central-servicos"/);
  assert.match(homeMarkup, /href="\/chat">Conversar com a IA AUDITA<\/a>/);
  assert.doesNotMatch(homeMarkup, /Consultas hoje|Fontes conectadas|Alertas cr&iacute;ticos|Tempo m&eacute;dio/);
  assert.doesNotMatch(homeMarkup, /home-hero-features|class="metrics"/);
  assert.match(stylesCss, /\.home-module-actions\s*\{/);
  assert.match(stylesCss, /\.home-module-action:hover/);
  assert.match(
    stylesCss,
    /\.home-module-icon img\s*\{[\s\S]*?filter:\s*brightness\(0\)[\s\S]*?hue-rotate\(85deg\)/,
  );
  assert.match(
    stylesCss,
    /\.home-module-chevron\s*\{[\s\S]*?filter:\s*brightness\(0\)[\s\S]*?hue-rotate\(85deg\)/,
  );
  assert.doesNotMatch(appJs, /metricCards|consultationsToday|connectedSources|criticalAlerts/);
});

test("charge analysis exposes a guided flow without an open chat input", () => {
  const moduleStart = indexHtml.indexOf('<section class="charge-analysis-page" id="analise-cobrancas"');
  const moduleEnd = indexHtml.indexOf('<section class="assistant-workbench"', moduleStart);
  const moduleMarkup = indexHtml.slice(moduleStart, moduleEnd);

  assert.ok(moduleStart >= 0 && moduleEnd > moduleStart);
  assert.match(moduleMarkup, /Fluxo guiado/);
  assert.match(moduleMarkup, /sem conversa aberta com IA/);
  assert.match(moduleMarkup, /id="chargeAnalysisStage"/);
  assert.match(indexHtml, /charge-analysis\.js/);
  assert.doesNotMatch(moduleMarkup, /textarea|contenteditable|chatInput/);
});

test("charge analysis keeps progress internal without rendering the step rail", () => {
  const moduleStart = indexHtml.indexOf('<section class="charge-analysis-page" id="analise-cobrancas"');
  const moduleEnd = indexHtml.indexOf('<section class="assistant-workbench"', moduleStart);
  const moduleMarkup = indexHtml.slice(moduleStart, moduleEnd);

  assert.doesNotMatch(moduleMarkup, /chargeAnalysisProgress|data-charge-progress=/);
  assert.match(indexHtml, /class="charge-analysis-workspace"/);
  assert.match(indexHtml, /class="charge-analysis-content"/);
  assert.match(chargeAnalysisJs, /buildChargeProgressSnapshot\(state\)/);
  assert.doesNotMatch(chargeAnalysisJs, /charge-recovery-progress/);
  assert.match(stylesCss, /grid-template-rows: minmax\(0, 1fr\)/);
});

test("charge analysis exposes a searchable accessible FAQ dialog", () => {
  assert.equal(ITAU_FAQ_ITEMS.length, 34);
  assert.ok(ITAU_FAQ_ITEMS.some(item => item.answer.includes("Seguir com advogado") && item.answer.includes("Despesas autorizadas e comprovadas")));
  assert.ok(ITAU_FAQ_ITEMS.some(item => item.answer.includes("Analisar outros bancos")));
  assert.doesNotMatch(JSON.stringify(ITAU_FAQ_ITEMS), /sem advogado|por conta própria/i);
  assert.doesNotMatch(chargeAnalysisJs, /Assine o Standard para acessar os detalhes/);
  assert.match(ITAU_FAQ_ITEMS[0].question, /ressarcimento/);
  assert.match(ITAU_FAQ_ITEMS.at(-1).question, /indeniza&ccedil;&atilde;o ou restitui&ccedil;&atilde;o/);
  assert.match(ITAU_FAQ_LEGAL_NOTICE, /n&atilde;o presta servi&ccedil;os de advocacia/);
  assert.match(indexHtml, /id="chargeAnalysisHelpButton"/);
  assert.match(indexHtml, /aria-haspopup="dialog"/);
  assert.match(indexHtml, /id="chargeAnalysisFaqDialog" aria-labelledby="chargeFaqTitle"/);
  assert.match(indexHtml, /id="chargeFaqSearch" type="search"/);
  assert.match(chargeAnalysisJs, /ITAU_FAQ_ITEMS\.filter/);
  assert.match(chargeAnalysisJs, /faqDialog\.showModal/);
  assert.match(chargeAnalysisJs, /faqButton\?\.focus\(\)/);
  assert.match(stylesCss, /\.charge-faq-dialog::backdrop/);
  assert.match(stylesCss, /@media \(max-width: 520px\)[\s\S]*?\.charge-faq-dialog/);
  assert.match(dockerfile, /COPY[^\n]*itau-faq\.js[^\n]*server\.mjs/);
});

test("charge progress is evidence-based and never treats document generation as filing", () => {
  assert.deepEqual(
    buildChargeProgressSnapshot({
      screen: "no-documents",
      authorizationAnswer: "denied",
      documentAvailability: "none",
    }),
    {
      percent: 20,
      activeStep: "statements",
      message: "Faltam faturas ou extratos. Sem documentos, a análise e a preparação jurídica não avançam.",
      evidenceCoverage: "absent",
      protocolStatus: "human_pending",
    },
  );

  const partial = buildChargeProgressSnapshot({
    screen: "result",
    authorizationAnswer: "denied",
    documentAvailability: "partial",
    selectedFiles: [{ name: "julho.pdf" }],
    caseData: {
      candidates: [{ amount: 39.9, answer: "not_recognized" }],
    },
  });
  assert.equal(partial.percent, 65);
  assert.equal(partial.activeStep, "recovery");
  assert.equal(partial.evidenceCoverage, "partial");
  assert.match(partial.message, /cobertura é parcial/);

  const generated = buildChargeProgressSnapshot({
    screen: "recovery",
    authorizationAnswer: "denied",
    documentAvailability: "complete",
    selectedFiles: [{ name: "historico.pdf" }],
    caseData: {
      candidates: [{ amount: 39.9, answer: "not_recognized" }],
    },
    recovery: {
      phase: "guide",
      handoff: { ready: true },
      prepared: { ready: true },
      pdfGeneratedAt: "2026-08-06T12:00:00.000Z",
    },
  });
  assert.equal(generated.percent, 90);
  assert.equal(generated.activeStep, "tribunal");
  assert.equal(generated.protocolStatus, "human_pending");
  assert.match(generated.message, /protocolo final continua pendente/);
});

test("charge analysis reveals agent messages before moving to the selected path", () => {
  assert.match(chargeAnalysisJs, /revealTriageMessages/);
  assert.match(chargeAnalysisJs, /IA AUDITA est&aacute; digitando/);
  assert.match(chargeAnalysisJs, /continueFromTriage/);
  assert.match(chargeAnalysisJs, /prefers-reduced-motion: reduce/);
  assert.match(chargeAnalysisJs, /function typingDelayFor\(message\)/);
  assert.match(chargeAnalysisJs, /Math\.min\(2800, Math\.max\(1500, visibleLength \* 8\)\)/);
  assert.match(chargeAnalysisJs, /await messageDelay\(1000\)/);
  assert.match(chargeAnalysisJs, /await messageDelay\(1500\)/);
  assert.match(chargeAnalysisJs, /function startTriageWhenOpened\(\)/);
  assert.match(chargeAnalysisJs, /document\.body\.dataset\.activePage !== "analise-cobrancas"/);
  assert.match(appJs, /new CustomEvent\("audita:pagechange"/);
});

test("charge analysis reuses one avatar and moves it to the latest assistant message", () => {
  assert.match(chargeAnalysisJs, /let floatingAssistantAvatar = null/);
  assert.match(chargeAnalysisJs, /function assistantAvatarAnchor\(\)/);
  assert.match(chargeAnalysisJs, /function ensureFloatingAssistantAvatar\(\)/);
  assert.match(chargeAnalysisJs, /function moveAssistantAvatar\(conversation/);
  assert.match(chargeAnalysisJs, /querySelectorAll\("\.charge-analysis-message\.assistant"\)/);
  assert.match(chargeAnalysisJs, /stage\.appendChild\(floatingAssistantAvatar\)/);
  assert.match(chargeAnalysisJs, /moveAssistantAvatar\(conversation\);/);
  assert.match(stylesCss, /\.charge-analysis-floating-avatar\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?transform 460ms/);
  assert.match(stylesCss, /\.charge-analysis-floating-avatar\.is-positioning\s*\{[\s\S]*?transition:\s*none/);
});

test("charge analysis starts with Itaú, card review and lawyer paths", () => {
  assert.match(chargeAnalysisJs, /data-charge-action="card-upload"/);
  assert.match(chargeAnalysisJs, /if \(data.cardReviewRequired\) return await requestCardReview\(files\)/);
  assert.match(
    chargeAnalysisJs,
    /Voc&ecirc; possui ou possuiu algum cart&atilde;o dessas bandeiras/,
  );
  assert.match(chargeAnalysisJs, /data-charge-action="not-authorized"/);
  assert.match(chargeAnalysisJs, /data-charge-action="verify-statement"/);
  assert.match(chargeAnalysisJs, /Sim, tenho um desses cart&otilde;es/);
  assert.match(chargeAnalysisJs, /N&atilde;o sei, quais s&atilde;o todas as bandeiras/);
  assert.doesNotMatch(chargeAnalysisJs, /<button[^>]+data-charge-action="authorized"/);
  assert.match(chargeAnalysisJs, /<button[^>]+data-charge-action="lawyer"/);
  assert.match(chargeAnalysisJs, /Sou advogado\(a\)/);
  assert.doesNotMatch(chargeAnalysisJs, /Seguro Perda e Roubo \/ Cart&atilde;o Protegido/);
  assert.doesNotMatch(chargeAnalysisJs, /Seguro Prestamista/);
});

test("charge analysis keeps identification, attachments and analysis in one continuous journey", () => {
  assert.match(chargeAnalysisJs, /function earlyJourneyMarkup\(/);
  assert.match(chargeAnalysisJs, /stage\.innerHTML = earlyJourneyMarkup\(\{ documentChoice: true \}\)/);
  assert.match(chargeAnalysisJs, /\$\{earlyJourneyMarkup\(\{ documentSelected: true \}\)\}/);
  assert.match(chargeAnalysisJs, /await openCalculation\(\)/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderReview\(\)/);
  assert.doesNotMatch(chargeAnalysisJs, /state\.screen = "review"/);
});

test("the first card question offers the explanatory video on demand", () => {
  const intro = chargeAnalysisJs.split("function chargeAnalysisIntroMarkup()")[1].split("function renderTriage()")[0];
  assert.match(intro, /data-charge-action="watch-tutorial"[^>]*aria-controls="chargeTutorial"/);
  assert.match(intro, /Assistir ao vídeo explicativo/);
  assert.match(indexHtml, /aria-label="Fechar vídeo explicativo"/);
  const video = indexHtml.match(/<dialog[^>]*id="chargeTutorial"[^>]*>[\s\S]*?<video ([^>]+)>/)?.[1];
  assert.match(video, /controls playsinline preload="none"/);
  assert.doesNotMatch(video, /autoplay/);
  const source = video.match(/src="(assets\/[^"]+\.mp4)"/)[1];
  assert.ok(statSync(new URL("../" + source, import.meta.url)).size > 0);
});

test("charge analysis introduction links the historical card scope to the searchable references", () => {
  assert.match(chargeAnalysisJs, /function chargeAnalysisIntroMarkup\(\)/);
  assert.equal(
    (chargeAnalysisJs.match(/Confira seguros, tarifas e juros no seu cartão/g) || []).length,
    1,
  );
  assert.match(chargeAnalysisJs, /133 parceiras/);
  assert.match(chargeAnalysisJs, /Casas Bahia, Magalu, Ponto, Marisa/);
  assert.match(chargeAnalysisJs, /data-charge-action="open-brand-references"/);
  assert.match(chargeAnalysisJs, /Abrir 113 refer&ecirc;ncias nominais das 133 bandeiras/);
  assert.match(chargeAnalysisJs, /\$\{chargeAnalysisIntroMarkup\(\)\}/);
  assert.doesNotMatch(
    chargeAnalysisJs,
    /assistantMessage\(chargeAnalysisIntroMarkup\(\), "IA AUDITA", "charge-analysis-intro-message"\)/,
  );
  assert.match(
    chargeAnalysisJs,
    /action === "open-brand-references"[\s\S]*?state\.screen = "brands";/,
  );
  assert.doesNotMatch(chargeAnalysisJs, /Conte&uacute;do atualizado em julho de 2026/);
  assert.doesNotMatch(chargeAnalysisJs, /Para entender melhor o seu caso, vou fazer algumas perguntas r&aacute;pidas/);
  assert.match(stylesCss, /\.charge-analysis-inline-link[\s\S]*?text-underline-offset:\s*3px/);
});

test("the initial question aligns with the standard assistant message width", () => {
  assert.match(
    stylesCss,
    /\.charge-analysis-message\.question \.charge-analysis-bubble\s*\{[\s\S]*?max-width:\s*590px/,
  );
});

test("assistant messages use a visual speech-bubble tail", () => {
  assert.match(
    stylesCss,
    /\.charge-analysis-message\.assistant \.charge-analysis-bubble::before\s*\{[\s\S]*?left:\s*-7px;[\s\S]*?transform:\s*rotate\(45deg\)/,
  );
});

test("charge analysis keeps previous messages stable while loading the next step", () => {
  assert.match(
    chargeAnalysisJs,
    /querySelectorAll\("\.charge-analysis-actions"\)[\s\S]*?actions\.hidden = true;[\s\S]*?insertAdjacentHTML\("beforeend", userMessage\(reply\)\)/,
  );
  assert.doesNotMatch(
    chargeAnalysisJs,
    /querySelector\("\.charge-analysis-message\.question"\)\?\.remove\(\)/,
  );
  assert.match(
    stylesCss,
    /\.charge-analysis-message-typing\s*\{[\s\S]*?animation:\s*charge-message-in 220ms ease-out both;/,
  );
  assert.doesNotMatch(
    stylesCss,
    /\.charge-analysis-message\s*\{[^}]*animation:\s*charge-message-in/,
  );
});

test("charge analysis uses the full available desktop workspace", () => {
  assert.match(
    stylesCss,
    /@media \(min-width: 1081px\)[\s\S]*?\.charge-analysis-shell\s*\{[\s\S]*?width:\s*100%;[\s\S]*?max-width:\s*none;/,
  );
  assert.match(
    stylesCss,
    /\.charge-analysis-content \.charge-analysis-message\.assistant\s*\{[\s\S]*?width:\s*min\(70%, 980px\);[\s\S]*?align-self:\s*flex-start;/,
  );
  assert.match(
    stylesCss,
    /\.charge-analysis-content \.charge-analysis-bubble,[\s\S]*?max-width:\s*none;/,
  );
  assert.match(
    stylesCss,
    /\.charge-analysis-content \.charge-brand-panel,[\s\S]*?\.charge-analysis-content \.charge-result-actions\s*\{[\s\S]*?width:\s*calc\(100% - 62px\);/,
  );
});

test("the information path opens the searchable reference list before documents", () => {
  assert.equal(
    buildChargeProgressSnapshot({
      screen: "brands",
      authorizationAnswer: "uncertain",
    }).message,
    "Confira as referências e informe se já teve um dos cartões apresentados.",
  );
  assert.match(
    chargeAnalysisJs,
    /action === "verify-statement"[\s\S]*?authorizationAnswer = "uncertain";[\s\S]*?state\.screen = "brands";/,
  );
  assert.match(chargeAnalysisJs, /Buscar entre 113 referências/);
  assert.match(chargeAnalysisJs, /data-charge-action="select-brand"/);
  assert.match(chargeAnalysisJs, /data-charge-action="brand-history-yes"/);
  assert.match(chargeAnalysisJs, /data-charge-action="brand-history-no"/);
  assert.match(chargeAnalysisJs, /Sim, já tive ou tenho um desses cartões/);
  assert.match(chargeAnalysisJs, /Não, nunca tive um desses cartões/);
  assert.match(chargeAnalysisJs, /encontrar uma referência não comprova, por si só, que houve cobrança indevida/);
  assert.match(
    chargeAnalysisJs,
    /action === "brand-history-yes"[\s\S]*?state\.screen = "documents";/,
  );
  assert.match(
    chargeAnalysisJs,
    /action === "brand-history-no"[\s\S]*?state\.screen = "ended";/,
  );
});

test("charge analysis removes the agreement context from the triage opening", () => {
  assert.match(chargeAnalysisJs, /charge-analysis-intro-message/);
  assert.doesNotMatch(chargeAnalysisJs, /Em 2026, o MPMG e o Idec divulgaram um acordo/);
  assert.doesNotMatch(chargeAnalysisJs, /Instrumento de Transa&ccedil;&atilde;o/);
  assert.doesNotMatch(chargeAnalysisJs, /Memorando explicativo e v&iacute;deo/);
  assert.doesNotMatch(chargeAnalysisJs, /youtube-nocookie\.com\/embed\/rzxDS0cbdlc/);
});

test("charge analysis keeps the initial triage focused on the card question", () => {
  assert.doesNotMatch(chargeAnalysisJs, /Seguros e servi&ccedil;os considerados/);
  assert.doesNotMatch(chargeAnalysisJs, /charge-analysis-insurance-details/);
});

test("charge analysis separates complete, partial and no-document journeys", () => {
  assert.match(chargeAnalysisJs, /documents-complete/);
  assert.match(chargeAnalysisJs, /documents-partial/);
  assert.match(chargeAnalysisJs, /documents-none/);
  assert.match(chargeAnalysisJs, /Tenho todos ou a maior parte/);
  assert.match(chargeAnalysisJs, /Tenho apenas alguns ou um print recente/);
  assert.match(chargeAnalysisJs, /Não tenho nenhum extrato/);
  assert.match(chargeAnalysisJs, /state\.screen = "no-documents"/);
  assert.match(chargeAnalysisJs, /multiple/);
  assert.match(chargeAnalysisJs, /aggregateChargeCases/);
});

test("the no-document path requests evidence without calculation or legal handoff", () => {
  assert.match(chargeAnalysisJs, /A IA AUDITA não consegue substituir documentos por estimativas/);
  assert.match(chargeAnalysisJs, /Sem ao menos um documento, não há base para calcular valores, gerar relatório técnico ou preparar uma eventual medida jurídica/);
  assert.match(chargeAnalysisJs, /data-charge-action="copy-document-request"/);
  assert.match(chargeAnalysisJs, /Carta copiada\./);
  assert.doesNotMatch(chargeAnalysisJs, /itau-solicitacao-extratos-e-autorizacao-debito\.docx/);
  assert.match(chargeAnalysisJs, /data-charge-action="resume-document-upload"/);
  assert.match(chargeAnalysisJs, /0800 728 0728/);
  assert.match(chargeAnalysisJs, /Cartões → Faturas → Faturas anteriores/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /últimos 5 anos vinculadas ao meu CPF/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /cartões antigos, cancelados ou de lojas parceiras/);
  for (const domain of ["itau-unibanco.com.br","correio.itau.com.br"]) {
    assert.ok(chargeAnalysisJs.includes("mailto:evidenciascontratacaoseguros@"+domain));
  }
  assert.ok(chargeAnalysisJs.includes("tel:30048428"));
  assert.match(chargeAnalysisJs, /0800 570 0011/);
  assert.match(chargeAnalysisJs, /www\.itau\.com\.br\/atendimento-itau/);
  assert.doesNotMatch(ITAU_DOCUMENT_REQUEST_TEMPLATE, /\d{3}\.\d{3}\.\d{3}-\d{2}/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /\[NOME COMPLETO\]/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /\[MÊS\/ANO INICIAL\]/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /contrato, proposta ou termo de adesão/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /autorização prévia e expressa/);
  assert.match(ITAU_DOCUMENT_REQUEST_TEMPLATE, /número do protocolo/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderEstimate\(/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderEstimateResult\(/);
  assert.doesNotMatch(chargeAnalysisJs, /state\.screen = "estimate-result"/);
});

test("card results lead directly to contracting without a selection or a review step", () => {
  const file = new File(["fatura"], "cartao.txt");
  const initial = buildCardReviewForm([file]);
  assert.deepEqual(JSON.parse(initial.get("payload")), { selected: [], automatic:true, pdf:false });
  assert.equal(initial.get("sourceDocuments").name, "cartao.txt");
  const pdf = buildCardReviewForm([file], ["1-1-0"], true);
  assert.deepEqual(JSON.parse(pdf.get("payload")), { selected: ["1-1-0"], automatic:false, pdf: true });
  assert.equal(buildCardReviewForm(Array(60).fill(file)).getAll("sourceDocuments").length,60);
  assert.throws(() => buildCardReviewForm(Array(61).fill(file)), /60/);
  assert.throws(() => buildCardReviewForm([{ name: "x.pdf", size: 13 * 1024 * 1024 }]), /12 MB/);
  assert.throws(() => buildCardReviewForm(Array(3).fill({ name: "x.pdf", size: 10 * 1024 * 1024 })), /25 MB/);
  assert.throws(() => buildCardReviewForm([new File(["x"], "x.png")]), /PDF/);
  const audit = {
    invoiceCount: 1, warnings: ["<alert>"], totals: { simple: 0, claim: null, undisputed: null },
    fees: [{ id: "1-1-0", label: "<img>", amount: 19.9, month: "2026-02", date: "2026-01-20", file: 1, page: 1 }],
    operations: [{ type: "revolving", month: "2026-02", interest: 12.55, pending: "<saldo>" }],
  };
  const html = buildCardReviewMarkup({ audit, canExport: false });
  assert.match(html, /Ainda não foi possível estimar/);
  assert.doesNotMatch(html, /name="fee"|card-pdf|<img>|<alert>|<saldo>|view-itau-options/);
  const revised = buildCardReviewMarkup({ audit, canExport: true });
  assert.doesNotMatch(revised, /type="checkbox"|Recalcular valores/);
  assert.match(revised, /Rotativo · Juros R\$\s*12,55/);
  assert.match(revised, /Saldo incontroverso da última fatura<\/dt><dd>Pendente/);
  assert.match(revised, /data-charge-action="card-pdf"/);
  const gap = buildCardReviewMarkup({audit:{...audit,missingMonths:['2025-11','2026-04']}});
  assert.match(gap,/Solicito a segunda via das faturas de 11\/2025, 04\/2026/);
  assert.match(gap,/data-charge-action="edit-card-files"/);
  assert.doesNotMatch(revised, /card-recovery/);
  const id = "00000000-0000-4000-8000-000000000001";
  const eligible = buildCardReviewMarkup({ audit:{ ...audit, operations:undefined, totals:undefined, completed:0, operationCount:1 },
    canExport: false, case: { id }, tier: {id:"itau-cobrancas-faixa-1"}, partial:true, adjusted:true });
  assert.match(eligible,/R\$ 2\.999 e R\$ 10 mil/);
  assert.match(eligible,/Simulação parcial/);
  assert.doesNotMatch(eligible, /Pontos de atenção|Sobre a estimativa|sujeitos à conferência|Faltam dados para comparar|&lt;alert&gt;|<details|charge-card-review/i);
  assert.match(revised, /&lt;alert&gt;/);
  assert.match(eligible, /data-charge-action="view-itau-options">Ver opções de contratação/);
  assert.doesNotMatch(eligible, /card-pdf|card-recovery|Revisão pela rede|type="checkbox"|Recalcular|encaminhar para revisão/i);
  assert.ok(eligible.indexOf("R$ 2.999") < eligible.indexOf("view-itau-options"));
  const resume = buildCardReviewMarkup({ audit, case: { id }, tier: {id:"itau-cobrancas-faixa-1"}, access: {mode:"success",entitled:true} });
  assert.match(resume, /data-charge-action="start-recovery">Continuar contratação/);
  assert.doesNotMatch(resume, /view-itau-options/);
  const completion = buildChargeCompletionMarkup({ id, analysisSummary: { values: { simple: 21.5, damagesAmount: 4400 } } }, true);
  assert.match(completion, /Sua solicitação está completa/);
  assert.match(completion, /Valor principal.*R\$\s*21,50/);
  assert.doesNotMatch(completion, /Resumo da análise|Cenário simples|Itaú|itau|danos|petição completa|4\.400/i);
});

test("charge analysis accepts and manages multiple documents in every upload journey", () => {
  assert.match(chargeAnalysisJs, /id="chargeAnalysisFile"[\s\S]*?multiple/);
  assert.doesNotMatch(chargeAnalysisJs, /files\.slice\(0, 1\)/);
  assert.match(chargeAnalysisJs, /data-charge-action="remove-upload-file"/);
  assert.match(chargeAnalysisJs, /Clique para adicionar mais documentos/);

  const first = { name: "janeiro.pdf", size: 120, lastModified: 1, type: "application/pdf" };
  const duplicate = { ...first };
  const second = { name: "fevereiro.pdf", size: 160, lastModified: 2, type: "application/pdf" };
  assert.deepEqual(mergeChargeAnalysisFiles([first], [duplicate, second]), [first, second]);
});

test("document analysis starts without a confirmation checkbox and shows progress", () => {
  assert.doesNotMatch(chargeAnalysisJs, /chargeAnalysisConsent|charge-upload-consent/);
  assert.doesNotMatch(chargeAnalysisJs, /titularidade ou autorização para processar/);
  assert.doesNotMatch(chargeAnalysisJs, /Selecione e autorize o processamento/);
  assert.doesNotMatch(chargeAnalysisJs, /Confirme que possui autoriza/);
  assert.match(chargeAnalysisJs, /aria-busy="true"/);
  assert.match(chargeAnalysisJs, /Estamos analisando seus extratos/);
  assert.match(stylesCss, /\.charge-analysis-loader[\s\S]*?animation:\s*charge-analysis-spin 800ms linear infinite/);
});

test("charge analysis keeps the 113 supplied brand references as triage data", () => {
  assert.equal(CHARGE_ANALYSIS_BRANDS.length, 113);
  assert.equal(new Set(CHARGE_ANALYSIS_BRANDS).size, 113);
  assert.ok(CHARGE_ANALYSIS_BRANDS.includes("LuizaCred / Magalu"));
  assert.ok(CHARGE_ANALYSIS_BRANDS.includes("Cartão Universitário"));
});

test("preliminary audit calculates only evidenced and user-disputed amounts", () => {
  assert.deepEqual(
    buildChargeAuditSnapshot({
      candidates: [
        { amount: 19, answer: "not_recognized" },
        { amount: 12.5, answer: "recognized" },
        { amount: null, answer: "pending" },
      ],
    }),
    {
      candidateCount: 3,
      disputedCount: 1,
      pendingCount: 1,
      totalDetected: 31.5,
      totalDisputed: 19,
      hypotheticalDouble: 38,
    },
  );
});

test("closed catalog analysis proceeds directly to documentary calculation", () => {
  assert.doesNotMatch(chargeAnalysisJs, /state\.screen = "review"/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderReview\(\)/);
  assert.doesNotMatch(chargeAnalysisJs, /data-charge-action="confirm-review"/);
  assert.doesNotMatch(chargeAnalysisJs, /answer-candidate|data-charge-answer|Você reconhece esta contratação/);
  assert.match(chargeAnalysisJs, /await openCalculation\(\)/);
  assert.match(chargeAnalysisJs, /compatíveis com as cinco famílias analisadas/);
  assert.doesNotMatch(chargeAnalysisJs, /id="chargeEstimateForm"/);
  assert.doesNotMatch(chargeAnalysisJs, /Complemento estimado aos documentos parciais/);
});

test("automatic analysis precedes the choice between fixed price and success fees", () => {
  assert.doesNotMatch(chargeAnalysisJs, /state\.screen = "review"/);
  assert.match(chargeAnalysisJs, /await openCalculation\(\)/);
  const analysis = chargeAnalysisJs.slice(chargeAnalysisJs.indexOf("async function openCalculation()"), chargeAnalysisJs.indexOf("function itauServiceTiers()"));
  assert.match(analysis, /state\.screen = "result"/);
  assert.doesNotMatch(analysis, /paywall|checkout/);
  const result = chargeAnalysisJs.slice(chargeAnalysisJs.indexOf("function renderResult()"), chargeAnalysisJs.indexOf("function formatRecoveryCpf"));
  assert.match(result, /const selectedTier = calculation.itemCount \? selectedItauServiceTier\(calculation\) : null/);
  assert.match(result, /const showOptions = selectedTier && !state.access\?\.entitled/);
  assert.match(result, /Você pode ter entre <span class="charge-result-amount">.*tierRangeLabel.*para receber/);
  assert.match(result, /data-charge-action="view-itau-options">Ver opções de contratação/);
  assert.doesNotMatch(result, /charge-tier-price|continue-itau-service|continue-itau-success/);
  assert.match(chargeAnalysisJs, /action === "view-itau-options"[\s\S]*?state\.screen = "paywall"/);
  assert.match(chargeAnalysisJs, /Voltar à simulação/);
  assert.match(chargeAnalysisJs, /state\.access = data\.access;\s+startRecoveryFlow\(\);/);
  assert.match(chargeAnalysisJs, /No momento, atendemos casos a partir de \$\{escapeChargeHtml\(formatChargeCurrency\(minimumClaimCents \/ 100\)\)\}/);
  for (const [id, range] of [[1, "R$ 2.999 e R$ 10 mil"], [2, "R$ 10 mil e R$ 20 mil"], [3, "R$ 20 mil e R$ 32 mil"]]) {
    const standard = buildCardReviewMarkup({ audit: {}, case: { id: "teste" }, tier: { id: `itau-cobrancas-faixa-${id}` } });
    assert.ok(standard.includes(`<span class="charge-result-amount">${range}</span>`));
  }
  assert.doesNotMatch(chargeAnalysisJs, /Sua simulação documental indica \$\{formatChargeCurrency\(calculation\.estimatedMaterialClaim\)\}/);
  assert.doesNotMatch(chargeAnalysisJs, /Contratação única por caso/);
  assert.match(chargeAnalysisJs, /data-charge-action="continue-itau-service"/);
  assert.doesNotMatch(chargeAnalysisJs, /Standard mensal/);
  assert.doesNotMatch(chargeAnalysisJs, /Standard anual/);
  assert.doesNotMatch(chargeAnalysisJs, /Comparativo ilustrativo/);
  assert.doesNotMatch(chargeAnalysisJs, /552%/);
  assert.doesNotMatch(chargeAnalysisJs, /Transparência antes de contratar/);
  assert.doesNotMatch(chargeAnalysisJs, /charge-paywall-reference" role="group"/);
  assert.doesNotMatch(chargeAnalysisJs, /DevoluÃ§Ã£o em DOBRO automÃ¡tica|garantindo a reparaÃ§Ã£o integral|sem riscos financeiros/i);
  assert.doesNotMatch(chargeAnalysisJs, /Continue seu caso com a IA AUDITA/);
  assert.doesNotMatch(chargeAnalysisJs, /charge-audit-table-wrap/);
  assert.doesNotMatch(chargeAnalysisJs, /Não é assinatura: você paga uma única vez para continuar este caso/);
  assert.doesNotMatch(chargeAnalysisJs, /Como o relatório gerou um provável valor a receber/);
  assert.doesNotMatch(chargeAnalysisJs, /A simulação é preliminar e não garante restituição/);
  assert.match(chargeAnalysisJs, /Comprar relatório no cartão/);
  assert.match(chargeAnalysisJs, /A IA Audita prepara o relatório técnico/);
  assert.match(chargeAnalysisJs, /levá-lo ao seu advogado/);
  assert.doesNotMatch(chargeAnalysisJs, /sem advogado|Protocolo por conta própria/i);
  assert.match(chargeAnalysisJs, /advogado credenciado pela IA Audita/);
  assert.match(chargeAnalysisJs, /Despesas autorizadas ficam a seu cargo/);
  assert.doesNotMatch(chargeAnalysisJs, /Se não receber nada, não paga nada|O advogado assume os custos do processo/);
  assert.doesNotMatch(chargeAnalysisJs, /O que está incluído nas duas opções/);
  assert.match(chargeAnalysisJs, /Baixar relatório em PDF/);
  assert.match(result, /state.access.mode === "fixed"[\s\S]*download-paid-report[\s\S]*return;[\s\S]*: selectedTier \? documentationActionMarkup/);
  assert.match(serverJs, /resolveItauSubmission\(\{ caseIds, contractMode: "fixed" \}, auth, \{ reportOnly: true \}\)/);
  assert.match(serverJs, /if \(\(mode === "fixed"\) !== reportOnly\) invalid/);
  assert.doesNotMatch(chargeAnalysisJs, /primeira compra|10x no cartão|estão isentos deste pagamento|no laudo/i);
  assert.match(chargeAnalysisJs, /subscriberPrice\.cents/);
  assert.match(chargeAnalysisJs, /desconto.*assinantes/s);
  assert.match(chargeAnalysisJs, /data-charge-action="continue-itau-success"/);
  assert.match(chargeAnalysisJs, /purchaseItauService\("success"\)/);
  assert.match(chargeAnalysisJs, /purchaseItauService\("fixed"\)/);
  const purchaseFlow = chargeAnalysisJs.slice(
    chargeAnalysisJs.indexOf("async function purchaseItauService(mode)"),
    chargeAnalysisJs.indexOf("function renderLawyerKit()"),
  );
  assert.doesNotMatch(purchaseFlow, /temporary_validation|entitled: true/);
  assert.match(purchaseFlow, /sessionStorage\.setItem\("audita:itau-checkout-cases"/);
  assert.match(purchaseFlow, /fetch\("\/api\/itau-refund\/checkout"/);
  assert.match(purchaseFlow, /window\.location\.assign\(data.url\)/);
  assert.match(serverJs, /resolveItauChargeServiceTier/);
  assert.match(serverJs, /stripeBillingService\.createCheckoutSession\(authContext/);
  assert.match(serverJs, /case: result\.case/);
  assert.match(serverJs, /contractRequired: locked/);
  assert.match(serverJs, /const reviewOnly =/);
  assert.match(serverJs, /connect-src 'self' https:\/\/api\.bcb\.gov\.br/);
});

test("lawyer route sells a protected one-time document kit", () => {
  assert.match(chargeAnalysisJs, /data-charge-action="lawyer"/);
  assert.match(chargeAnalysisJs, /Kit profissional Itaú/);
  assert.match(chargeAnalysisJs, /Processo completo/);
  assert.match(serverJs, /fileName: "processo-completo\.pdf"/);
  assert.doesNotMatch(chargeAnalysisJs, /Acordo integral/);
  assert.match(chargeAnalysisJs, /39999/);
  assert.match(chargeAnalysisJs, /document\.included === false/);
  assert.match(serverJs, /included: true/);
  assert.match(chargeAnalysisJs, /\/api\/itau-lawyer-kit\/checkout/);
  assert.match(chargeAnalysisJs, /id="lawyerKitUf"/);
  assert.match(chargeAnalysisJs, /body: JSON\.stringify\(\{ requestId: crypto\.randomUUID\(\), uf: state\.lawyerKit\.uf \}\)/);
  assert.match(serverJs, /\/api\/itau-lawyer-kit\/documents/);
  assert.match(serverJs, /itauLawyerKitAccessState/);
  assert.match(serverJs, /directusLawyerKitService\.listJurisprudence\(access\.uf\)/);
  assert.match(serverJs, /private-documents/);
  assert.match(serverJs, /itau_lawyer_kit_purchase_required/);
  assert.doesNotMatch(chargeAnalysisJs, /Sou advogado ou advogada — disponível em breve/);
});

test("calculation uses only confirmed non-recognized documentary occurrences", () => {
  const calculation = buildChargeCalculationSnapshot(
    {
      candidates: [
        { id: "auto", amount: 100, date: "2026-01-15", answer: "not_recognized", origin: "auto_detected", sourceFileName: "janeiro.pdf" },
        { id: "directed", amount: 50, date: "2026-02-15", answer: "not_recognized", origin: "directed_search", sourceFileName: "fevereiro.pdf" },
        { id: "known", amount: 12, answer: "recognized", sourceFileName: "julho.pdf" },
        { id: "pending", amount: 10, answer: "pending", sourceFileName: "agosto.pdf" },
      ],
    },
    {
      asOf: "2026-03-15",
      ipcaRates: [
        { data: "01/01/2026", valor: "1.00" },
        { data: "01/02/2026", valor: "2.00" },
        { data: "01/03/2026", valor: "3.00" },
      ],
    },
  );
  assert.equal(calculation.itemCount, 2);
  assert.equal(calculation.principal, 150);
  assert.equal(calculation.hypotheticalDouble, 300);
  assert.equal(calculation.monetaryAdjustment, 8.64);
  assert.equal(calculation.estimatedInterest, 2.4);
  assert.equal(calculation.updatedPrincipal, 161.04);
  assert.equal(calculation.doubleWithAdjustments, 311.04);
  assert.equal(calculation.estimatedMaterialClaim, 311.04);
  assert.equal(calculation.moralDamagesAmount, 4_400);
  assert.equal(calculation.estimatedClaimValue, 4_711.04);
  assert.equal(calculation.correctionAvailable, true);
  assert.equal(calculation.excludedWithoutAmount, 0);
});

test("minimum service tier uses the full simulation including default moral damages", () => {
  const calculation = buildChargeCalculationSnapshot(
    { candidates: [{ amount: 1_500, date: "2026-03-15", answer: "not_recognized" }] },
    { asOf: "2026-03-15", ipcaRates: [{ data: "01/03/2026", valor: "0" }] },
  );

  assert.equal(calculation.updatedPrincipal, 1_500);
  assert.equal(calculation.doubleWithAdjustments, 3_000);
  assert.equal(calculation.estimatedMaterialClaim, 3_000);
  assert.equal(calculation.moralDamagesAmount, 4_400);
  assert.equal(calculation.estimatedClaimValue, 7_400);
  assert.equal(
    resolveItauChargeServiceTier(Math.round(calculation.estimatedClaimValue * 100))?.id,
    "itau-cobrancas-faixa-1",
  );
  assert.match(chargeAnalysisJs, /calculation\?\.estimatedClaimValue/);
  assert.match(serverJs, /calculation\.estimatedClaimValue \* 100/);
});

test("automatic catalog flow has no manual candidate insertion or confirmation", () => {
  assert.doesNotMatch(chargeAnalysisJs, /Indicar uma cobrança para procurar nos meus anexos/);
  assert.doesNotMatch(chargeAnalysisJs, /\/api\/itau-refund\/cases\/search/);
  assert.doesNotMatch(chargeAnalysisJs, /Adicionar cobrança que não apareceu/);
  assert.doesNotMatch(chargeAnalysisJs, /name="(?:amount|date)"/);
  assert.doesNotMatch(chargeAnalysisJs, /answer-candidate|confirm-review/);
});

test("guided documentary journey hands evidenced charges to JEC model 1", () => {
  const handoff = buildChargeJecHandoff({
    handoffId: "documented-case",
    documentAvailability: "complete",
    authorizationAnswer: "confirmed",
    caseData: {
      candidates: [
        {
          id: "charge-1",
          label: "Seguro Fatura Protegida",
          amount: 19,
          answer: "not_recognized",
        },
      ],
    },
  });

  assert.equal(handoff.ready, true);
  assert.equal(handoff.journey, "with_historical_documents");
  assert.equal(handoff.caseData.id, "guided-jec-documented-case");
  assert.equal(handoff.caseData.answers.historicalDocumentsAvailable, "yes");
  assert.equal(handoff.caseData.answers.authorizationAnswer, "confirmed");
  assert.equal(handoff.suggestion.values.doubleRefundAmount, "38,00");
  assert.equal(handoff.caseData.candidates[0].amount, 19);
});

test("guided no-document journey blocks estimates and JEC preparation", () => {
  const estimate = {
    description: "Proteção do cartão",
    ...buildChargeEstimate({
      monthlyAmount: 19,
      durationValue: 15,
      durationUnit: "years",
    }),
  };
  const handoff = buildChargeJecHandoff({
    handoffId: "declared-case",
    documentAvailability: "none",
    authorizationAnswer: "confirmed",
    estimate,
  });

  assert.equal(handoff.ready, false);
  assert.equal(handoff.journey, "without_historical_documents");
  assert.equal(handoff.caseData.answers.historicalDocumentsAvailable, "no");
  assert.equal(handoff.caseData.answers.authorizationAnswer, "confirmed");
  assert.equal(handoff.caseData.answers.declaredEstimate, undefined);
  assert.deepEqual(handoff.caseData.candidates, []);
  assert.equal(handoff.suggestion.values.doubleRefundAmount, "");
  assert.equal(handoff.suggestion.values.caseValue, "");
  assert.match(handoff.reason, /Anexe ao menos uma fatura ou extrato/);
});

test("guided results continue through recovery without redirecting to chat", () => {
  assert.match(chargeAnalysisJs, /data-charge-action="start-recovery"/);
  assert.match(chargeAnalysisJs, /Prosseguir para recupera&ccedil;&atilde;o/);
  assert.doesNotMatch(chargeAnalysisJs, /A análise terminou\. Agora vamos organizar o caminho/);
  assert.doesNotMatch(chargeAnalysisJs, /Agora você pode preparar a documentação para avaliar o Juizado Especial Cível/);
  assert.doesNotMatch(chargeAnalysisJs, /Comece pelos canais administrativos/);
  assert.doesNotMatch(chargeAnalysisJs, /Consumidor\.gov\.br ou no Procon/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderRecoveryIntro\(\)/);
  assert.match(chargeAnalysisJs, /state\.recovery\.phase = "report";[\s\S]*state\.screen = "recovery"/);
  assert.match(chargeAnalysisJs, /data-charge-action="back-to-result">Voltar à análise<\/button>/);
  assert.match(chargeAnalysisJs, /function renderRecoveryReport\(\)/);
  assert.doesNotMatch(chargeAnalysisJs, /function renderRecoveryTestimony\(\)/);
  assert.match(chargeAnalysisJs, /function renderRecoveryGuide\(\)/);
  assert.doesNotMatch(chargeAnalysisJs, /\/api\/jec\/testimony\/refine/);
  assert.match(chargeAnalysisJs, /\/api\/jec\/petitions\/prepare/);
  assert.match(chargeAnalysisJs, /\/api\/jec\/petitions\/submit/);
  assert.doesNotMatch(chargeAnalysisJs, /id="chargeRecoveryGuideUf"/);
  assert.doesNotMatch(chargeAnalysisJs, /audita:open-jec/);
  assert.doesNotMatch(appJs, /function openGuidedChargeJec\(event\)/);
  assert.doesNotMatch(appJs, /window\.history\.pushState\(\{\}, "", "\/chat"\)/);
});

test("app hides the one-page shell until the initial route is ready", () => {
  assert.match(indexHtml, /<html lang="pt-BR" class="app-booting">/);
  assert.match(indexHtml, /class="app-boot" id="appBoot" role="status"/);
  assert.match(indexHtml, /Preparando seu ambiente/);
  assert.match(stylesCss, /html\.app-booting \.shell,[\s\S]*?visibility:\s*hidden/);
  assert.match(stylesCss, /html:not\(\.app-booting\) \.app-boot/);
  assert.match(appJs, /function finishAppBoot\(\)/);
  assert.ok(
    appJs.lastIndexOf("setActivePage(getActivePage());") <
      appJs.lastIndexOf("await loadStateCourtCatalog();"),
  );
  assert.ok(
    appJs.lastIndexOf("finishAppBoot();") >
      appJs.lastIndexOf("const authState = await loadAuthState();"),
  );
  assert.match(indexHtml, /styles\.css\?v=[\w-]+/);
  assert.match(indexHtml, /charge-analysis\.js\?v=[\w-]+/);
  assert.match(indexHtml, /app\.js\?v=[^"\s]+/);
});

test("recovery uses one electronic acceptance for the contract and power of attorney", () => {
  assert.equal(powerOfAttorneyTemplate.subarray(0, 5).toString(), "%PDF-");
  assert.ok(powerOfAttorneyTemplate.length > 1000);
  assert.doesNotMatch(chargeAnalysisJs, /Relatório pronto para revisão|Revisar conteúdo do PDF|Avisos importantes|Continuar para o depoimento/);
  assert.doesNotMatch(chargeAnalysisJs, /RECOVERY_TESTIMONY_TOPICS|chargeRecoveryTestimonyForm|testimonyAnswer|refinedTestimony|testimonyReviewed|consumerTestimony/);
  assert.doesNotMatch(chargeAnalysisJs, /name="identityDocument" accept=/);
  assert.doesNotMatch(chargeAnalysisJs, /name="proofOfResidence" accept=/);
  assert.match(chargeAnalysisJs, /name="powerOfAttorneyAccepted"/);
  assert.match(chargeAnalysisJs, /name="powerOfAttorneySignerName"/);
  assert.equal((chargeAnalysisJs.match(/name="powerOfAttorneyAccepted"/g) || []).length, 1);
  assert.doesNotMatch(chargeAnalysisJs, /name="(?:contract|agreement)Accepted"/i);
  assert.match(chargeAnalysisJs, /a digitação do meu nome completo representa minha assinatura eletrônica/);
  assert.match(chargeAnalysisJs, /\/api\/jec\/legal-services-contract\/preview/);
  assert.doesNotMatch(chargeAnalysisJs, /name="signedPowerOfAttorney"|assinatura-eletronica" target|href="https:\/\/www\.gov\.br/);
  assert.match(chargeAnalysisJs, /file\.size > 12 \* 1024 \* 1024/);
  assert.match(chargeAnalysisJs, /const formData = new FormData\(\)/);
  assert.match(chargeAnalysisJs, /formData\.append\("identityDocument", attachments\.identityDocument\)/);
  assert.match(chargeAnalysisJs, /formData\.append\("proofOfResidence", attachments\.proofOfResidence\)/);
  assert.doesNotMatch(chargeAnalysisJs, /formData\.append\("signedPowerOfAttorney"/);
  assert.doesNotMatch(chargeAnalysisJs, /autoGenerateTestimony/);
  assert.match(chargeAnalysisJs, /headers: \{ accept: "application\/json" \}/);
  assert.match(chargeAnalysisJs, /if \(shouldGenerate\) await downloadRecoveryReport\(claimant, attachments\)/);
  assert.doesNotMatch(chargeAnalysisJs, /data-recovery-submit="pdf"/);
  assert.match(serverJs, /readJecPetitionPdfRequest\(request\)/);
  assert.match(serverJs, /if \(attachments\.length !== 2\)/);
  assert.doesNotMatch(serverJs, /autoGenerateTestimony/);
  assert.match(serverJs, /generateFromCaseData\(\{[\s\S]*caseData: \{ \.\.\.caseData, calculation \}/);
  assert.match(serverJs, /appendJecPetitionAttachments\(basePdf, attachments\)/);
  assert.doesNotMatch(appJs, /originalTestimony|refinedTestimony|testimonyReviewed|data-jec-action="testimony"|\/api\/jec\/testimony\/refine/);
  assert.match(appJs, /name="identityDocument" type="file" accept="\.pdf,application\/pdf"/);
  assert.match(appJs, /name="proofOfResidence" type="file" accept="\.pdf,application\/pdf"/);
  assert.match(appJs, /name="powerOfAttorneyAccepted" type="checkbox"/);
  assert.match(appJs, /name="powerOfAttorneySignerName"/);
  assert.equal((appJs.match(/name="powerOfAttorneyAccepted" type="checkbox"/g) || []).length, 1);
  assert.doesNotMatch(appJs, /name="(?:contract|agreement)Accepted"/i);
  assert.match(appJs, /\/api\/jec\/legal-services-contract\/preview/);
  assert.doesNotMatch(appJs, /name="signedPowerOfAttorney"|formData\.append\("signedPowerOfAttorney"|href="https:\/\/www\.gov\.br/);
  assert.doesNotMatch(appJs, /autoGenerateTestimony/);
  assert.match(appJs, /data-jec-action="prepare" formnovalidate/);
  assert.match(appJs, /data-jec-action="browser" formnovalidate/);
  assert.match(appJs, /for \(const field of \["identityDocument", "proofOfResidence"\]\)/);
  assert.match(stylesCss, /\.jec-document-attachments/);
  assert.match(stylesCss, /\.jec-power-of-attorney,[\s\S]*?\.charge-power-of-attorney/);
  assert.doesNotMatch(stylesCss, /\.jec-testimony-section|\.charge-testimony-/);
});

test("recovery report reuses calculated values without asking for another review", () => {
  assert.doesNotMatch(chargeAnalysisJs, /Valores para revisão/);
  assert.doesNotMatch(chargeAnalysisJs, /Restituição em dobro \(R\$\)<\/span><input/);
  assert.doesNotMatch(chargeAnalysisJs, /Valor da causa \(R\$\)<\/span><input/);
  assert.match(chargeAnalysisJs, /const calculatedValues = state\.recovery\.handoff\?\.suggestion\?\.values \|\| \{\}/);
  assert.match(chargeAnalysisJs, /type="hidden" name="doubleRefundAmount"/);
  assert.match(chargeAnalysisJs, /type="hidden" name="caseValue"/);
  assert.match(chargeAnalysisJs, /name="bankAgency"/);
  assert.match(appJs, /name="bankAgency"/);
  assert.match(chargeAnalysisJs, /bankAgency: normalizeRecoveryText/);
  assert.match(appJs, /bankAgency: normalizeJecText/);
  assert.doesNotMatch(chargeAnalysisJs, /name="reviewConfirmed"/);
  assert.doesNotMatch(chargeAnalysisJs, /event\.target\.elements\.reviewConfirmed/);
  assert.match(chargeAnalysisJs, /A IA organizará a apresentação dos fatos com base na análise já realizada, sem novas perguntas/);
  assert.match(chargeAnalysisJs, /action === "back-to-recovery-report"[\s\S]*state\.recovery\.phase = "report"/);
});

test("completed recovery goes to the lawyer instead of client filing instructions", () => {
  assert.match(chargeAnalysisJs, /Sua solicitação está completa/);
  assert.match(chargeAnalysisJs, /O advogado responsável iniciará a análise da documentação gerada e, havendo concordância entre as partes, realizará o protocolo perante o Tribunal competente/);
  assert.doesNotMatch(chargeAnalysisJs, />Abrir portal oficial<\/a>/);
  assert.match(appJs, /if \(state\.lawyerJob\?\.id\)/);
});

test('recovery proceeds with classified charges while excluding pending entries',()=>{
 const handoff=buildChargeJecHandoff({documentAvailability:'partial',caseData:{candidates:[
 {id:'confirmed',amount:19,answer:'not_recognized'},
 {id:'pending',amount:999,answer:'pending'},
 {id:'recognized',amount:50,answer:'recognized'}]}});
 assert.equal(handoff.ready,true);assert.equal(handoff.pendingCount,1);
 assert.deepEqual(handoff.caseData.candidates.map(c=>c.id),['confirmed']);
 assert.equal(handoff.suggestion.values.doubleRefundAmount,'38,00');
 assert.match(handoff.suggestion.notes.join(' '),/excluídos/);
 const blocked=buildChargeJecHandoff({documentAvailability:'partial',caseData:{candidates:[{amount:10,answer:'pending'}]}});
 assert.equal(blocked.ready,false);assert.match(blocked.reason,/Revise os documentos/);
 assert.match(chargeAnalysisJs,/id="chargeRecoveryBlockedReason" role="status"/);
});
