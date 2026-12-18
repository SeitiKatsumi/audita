import { payoutFields, readPayout, successNotice, payoutNotice, successVersion } from "./assets/jec-payout.js";
import { dfCourtField, updateDfCourt } from "./assets/jec-df.js";
import { ITAU_FAQ_ITEMS, ITAU_FAQ_LEGAL_NOTICE } from "./itau-faq.js?v=20261218-bancos";
import { buildChargeCalculationSnapshot } from "./charge-calculation.js?v=20261218-bancos";

export function bindRecoveryFileDrop(stage) {
  const zoneFor = event => event.target?.closest?.("[data-recovery-file-drop]");
  stage.addEventListener("dragover", event => {
    const zone = zoneFor(event);
    if (!zone || !Array.from(event.dataTransfer?.types || []).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    zone.classList.add("dragover");
  });
  stage.addEventListener("dragleave", event => {
    const zone = zoneFor(event);
    if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove("dragover");
  });
  stage.addEventListener("drop", event => {
    const zone = zoneFor(event);
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove("dragover");
    const input = zone.querySelector('input[type="file"]');
    const files = Array.from(event.dataTransfer?.files || []);
    if (!input || input.disabled || !files.length) return;
    input.setCustomValidity("");
    if (!input.multiple && files.length > 1) {
      input.setCustomValidity("Arraste apenas um arquivo para este campo.");
      input.reportValidity();
      return;
    }
    if (files.some(file => file.size > 12 * 1024 * 1024)) {
      input.setCustomValidity("Cada arquivo deve ter no máximo 12 MB.");
      input.reportValidity();
      return;
    }
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  stage.addEventListener("change", event => {
    const zone = zoneFor(event);
    if (!zone) return;
    event.target.setCustomValidity?.("");
    const names = zone.querySelector("[data-recovery-file-names]");
    if (names) names.textContent = Array.from(event.target.files || []).map(file => file.name).join(", ");
  });
}

export { buildChargeCalculationSnapshot } from "./charge-calculation.js?v=20261218-bancos";

function recoveryStep(form, step, focus = true) {
  const sections = [...form.querySelectorAll('[data-recovery-step]')];
  step = Math.max(0, Math.min(sections.length - 1, Number(step) || 0));
  form.dataset.step = String(step);
  sections.forEach((section, index) => { section.hidden = index !== step; });
  form.querySelector('[data-recovery-step-status]').textContent = `Etapa ${step + 1} de ${sections.length} · ${['Documentos', 'Seus dados', 'Endereço', 'Assinatura'][step]}`;
  form.querySelector('[data-recovery-previous]').hidden = step === 0;
  const back = form.querySelector('[data-charge-action="back-to-result"]');
  if (back) back.hidden = step !== 0;
  const next = form.querySelector('[data-recovery-next]');
  next.hidden = step === sections.length - 1;
  next.textContent = step === 0 && !form.dataset.read ? 'Ler com IA e continuar →' : 'Continuar →';
  const manual = form.querySelector('[data-recovery-manual]');
  if (manual) manual.hidden = step !== 0 || Boolean(form.dataset.read);
  form.querySelector('[data-recovery-submit]').hidden = step !== sections.length - 1;
  if (focus) sections[step].querySelector('legend').focus();
}

export function showRecoveryFieldErrors(form, errors = {}, focus = true) {
  for (const field of form.querySelectorAll('input[name], select[name]')) {
    if (field.type === 'hidden') continue;
    field.removeAttribute('aria-invalid');
    const id = `charge-field-${field.name}`;
    field.id ||= id;
    const errorId = `${id}-error`;
    const described = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(value => value && value !== errorId);
    form.querySelector(`#${errorId}`)?.remove();
    if (errors[field.name]) {
      field.setAttribute('aria-invalid', 'true');
      const note = document.createElement('small');
      note.id = errorId;
      note.className = 'charge-field-error';
      note.textContent = errors[field.name];
      field.closest('label').appendChild(note);
      described.push(errorId);
    }
    if (described.length) field.setAttribute('aria-describedby', described.join(' '));
    else field.removeAttribute('aria-describedby');
  }
  const summary = form.querySelector('[data-recovery-errors]');
  summary.replaceChildren();
  const names = Object.keys(errors);
  summary.hidden = !names.length;
  if (!names.length) return;
  const heading = document.createElement('strong');
  heading.textContent = `Revise ${names.length === 1 ? 'o campo indicado' : 'os campos indicados'} para continuar:`;
  summary.appendChild(heading);
  const list = document.createElement('ul');
  for (const [name, message] of Object.entries(errors)) {
    const field = form.elements.namedItem(name);
    const item = document.createElement('li');
    if (!field?.closest('[data-recovery-step]')) {
      item.textContent = message;
      list.appendChild(item);
      continue;
    }
    const link = document.createElement('a');
    link.href = `#${field.id}`;
    link.textContent = message;
    link.addEventListener('click', event => {
      event.preventDefault();
      recoveryStep(form, field.closest('[data-recovery-step]').dataset.recoveryStep, false);
      field.focus();
    });
    item.appendChild(link);
    list.appendChild(item);
  }
  summary.appendChild(list);
  const first = form.elements.namedItem(names[0]);
  if (!focus) return;
  if (first?.closest('[data-recovery-step]')) {
    recoveryStep(form, first.closest('[data-recovery-step]').dataset.recoveryStep, false);
    first.focus();
  } else summary.focus();
}

export function validateRecoveryForm(form, all = true, focus = true) {
  const errors = {};
  for (const field of form.querySelectorAll('input[name], select[name]')) {
    if (field.type === 'hidden' || field.disabled || (!all && field.closest('[data-recovery-step]')?.hidden)) continue;
    const label = ({identityDocument:'Documento de identidade',proofOfResidence:'Comprovante de residência'})[field.name] || field.closest('label')?.querySelector('span')?.textContent.replace(/\s+/g, ' ').trim() || field.name;
    if (field.type === 'file' && field.required && !field.files?.[0]?.size) errors[field.name] = `Anexe ${label.toLocaleLowerCase('pt-BR')} para continuar.`;
    else if (field.validity.valueMissing || (field.required && !['file', 'checkbox'].includes(field.type) && !field.value.trim())) errors[field.name] = `Preencha ${label.toLocaleLowerCase('pt-BR')}.`;
    else if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim())) errors[field.name] = 'Informe um e-mail completo (ex.: nome@exemplo.com).';
    else if (!field.validity.valid) errors[field.name] = field.validity.customError ? field.validationMessage : `Confira ${label.toLocaleLowerCase('pt-BR')}${field.type === 'email' ? ' (ex.: nome@exemplo.com)' : ''}.`;
    if (field.type === 'file' && field.files[0]?.size > 12 * 1024 * 1024) errors[field.name] = `${label}: envie um arquivo de até 12 MB.`;
  }
  const payout = form.elements.payoutBank;
  if (payout && (all || !payout.closest('[data-recovery-step]').hidden)) {
    const names = ['payoutBank', 'payoutAgency', 'payoutType', 'payoutAccount', 'payoutPix'];
    if (names.some(name => form.elements[name].value.trim())) {
      for (const name of names) {
        const value = form.elements[name].value.trim();
        if (!value && name !== 'payoutPix') errors[name] = 'Preencha este campo ou deixe todos os dados de recebimento em branco.';
        else if (/[\p{Cc}\p{Cf}<>]/u.test(value)) errors[name] = 'Remova os caracteres inválidos.';
        else if (['payoutAgency', 'payoutAccount'].includes(name) && !/^(?=.*\d)[\d .Xx/-]+$/.test(value)) {
          errors[name] = 'Confira o número e o dígito.';
        }
      }
    }
  }
  const acceptance = form.elements.powerOfAttorneyAccepted;
  if (all || !acceptance.closest('[data-recovery-step]').hidden) {
    if (!acceptance.checked) errors.powerOfAttorneyAccepted = 'Leia e aceite a procuração e o contrato para continuar.';
    const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const signer = form.elements.powerOfAttorneySignerName;
    if (signer.value.trim() && normalize(signer.value) !== normalize(form.elements.fullName.value)) errors.powerOfAttorneySignerName = 'A assinatura deve ter o mesmo nome completo informado no cadastro.';
  }
  showRecoveryFieldErrors(form, errors, focus);
  return !Object.keys(errors).length;
}

export function bindRecoveryForm(stage, readDocuments) {
  stage.addEventListener('click', event => {
    const button = event.target.closest('[data-recovery-next], [data-recovery-previous], [data-recovery-manual]');
    const form = button?.closest('#chargeRecoveryForm');
    if (!form) return;
    const step = Number(form.dataset.step);
    if (button.hasAttribute('data-recovery-previous')) return recoveryStep(form, step - 1);
    if (!validateRecoveryForm(form, false)) return;
    if (!step && readDocuments && button.hasAttribute('data-recovery-next') && !form.dataset.read) {
      void readDocuments(form);
      return;
    }
    recoveryStep(form, step + 1);
  });
  const correctField = event => {
    const form = event.target.form;
    if (form?.id !== 'chargeRecoveryForm' || event.target.getAttribute('aria-invalid') !== 'true') return;
    // Revalidate only after a failed attempt; untouched fields stay quiet.
    validateRecoveryForm(form, false, false);
  };
  stage.addEventListener('input', correctField);
  stage.addEventListener('change', correctField);
}

export function bindRecoveryPostalCode(stage, fetchAddress = fetch) {
  const forms = new WeakMap();
  const fields = { street: "logradouro", district: "bairro", city: "localidade", uf: "uf" };
  const lookup = async (event) => {
    const input = event.target;
    if (input.name !== "postalCode" || input.form?.id !== "chargeRecoveryForm") return;
    const form = input.form;
    const cep = input.value.replace(/\D/g, "");
    const previous = forms.get(form);
    if (previous?.cep === cep) return;
    previous?.controller.abort();
    const status = form.querySelector("[data-postal-status]");
    const controller = new AbortController();
    const request = { cep, controller, filled: previous?.filled || {} };
    forms.set(form, request);
    for (const [name, value] of Object.entries(request.filled)) {
      if (form.elements[name].value === value) form.elements[name].value = "";
    }
    request.filled = {};
    updateDfCourt(form);
    if (cep.length !== 8) {
      status.textContent = "Digite os 8 dígitos do CEP para buscar o endereço.";
      return;
    }
    const initial = Object.fromEntries(Object.keys(fields).map(name => [name, form.elements[name].value]));
    status.textContent = "Buscando endereço…";
    const timeout = setTimeout(() => controller.abort(), 8000);
    const current = () => forms.get(form) === request && form.isConnected && input.value.replace(/\D/g, "") === cep;
    try {
      const response = await fetchAddress(`https://viacep.com.br/ws/${cep}/json/`, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error("lookup_failed");
      const address = await response.json();
      if (!current()) return;
      if (address.erro || !address.localidade || !/^[A-Z]{2}$/.test(address.uf || "")) throw new Error("not_found");
      for (const [name, key] of Object.entries(fields)) {
        const field = form.elements[name];
        if (!field.disabled && field.value === initial[name] && typeof address[key] === "string") {
          field.value = address[key].slice(0, field.maxLength > 0 ? field.maxLength : 160);
          request.filled[name] = field.value;
        }
      }
      updateDfCourt(form);
      status.textContent = "Endereço consultado. Confira os dados e complete número e campos que faltarem.";
    } catch (error) {
      if (!current()) return;
      forms.delete(form);
      status.textContent = error.message === "not_found"
        ? "CEP não encontrado. Confira o CEP ou preencha o endereço manualmente."
        : "Não foi possível consultar o CEP. Preencha o endereço manualmente ou tente novamente ao sair do campo.";
    } finally {
      clearTimeout(timeout);
    }
  };
  stage.addEventListener("input", lookup);
  stage.addEventListener("change", lookup);
}

export const CHARGE_ANALYSIS_BRAND_GROUPS = Object.freeze([
  {
    name: "Varejo e departamentos",
    brands: [
      "Casas Bahia (FIC)",
      "Ponto Frio (FIC)",
      "LuizaCred / Magalu",
      "Marisa Itaucard",
      "Extra Hipermercados",
      "Pão de Açúcar (Mais)",
      "Assaí Atacadista",
      "Walmart / Big",
      "Sam's Club",
      "Bompreço",
      "TodoDia",
      "Maxxi Atacado",
      "Hipercard",
      "Passarela Calçados",
      "Polishop",
      "Pernambucanas",
      "C&A (parceria histórica)",
      "Lojas Americanas",
      "Shoptime",
      "Submarino",
      "Netshoes",
      "Zattini",
      "Dafiti",
      "Centauro",
      "Decathlon",
      "Riachuelo (FIC)",
      "Renner (co-branded)",
      "Leader Magazine",
      "Lojas Besni",
      "Lojas Koerich",
    ],
  },
  {
    name: "Automotivo e combustível",
    brands: [
      "Ipiranga / Km Vantagens",
      "Frotas Ipiranga",
      "Porto Seguro Cartões",
      "Fiat Itaucard",
      "Volkswagen Itaucard",
      "Mitsubishi Itaucard",
      "Ford Itaucard",
      "Chevrolet Itaucard",
      "Toyota Itaucard",
      "Hyundai Itaucard",
      "Renault Itaucard",
      "Nissan Itaucard",
      "Honda Itaucard",
      "Mercedes-Benz Itaucard",
      "BMW / Mini Itaucard",
      "Shell / Raízen",
      "BR Mania / Petrobras",
      "Localiza Rent a Car",
      "Unidas Aluguel",
      "Movida Aluguel",
      "Autozone",
      "DPaschoal",
      "Della Via Pneus",
      "Nokian Tyres",
      "Ticket Log / Fleet",
      "Sem Parar (Itaucard)",
      "ConectCar (Itaucard)",
      "Veloe (parceria)",
    ],
  },
  {
    name: "Aéreas, viagem e cartões Itaú",
    brands: [
      "Azul Linhas Aéreas",
      "Azul Internacional",
      "LATAM Pass Itaucard",
      "LATAM Pass Black",
      "Smiles / Gol",
      "TAP Miles&Go",
      "American Airlines",
      "United MileagePlus",
      "CVC Viagens",
      "Decolar.com Itaucard",
      "Booking.com",
      "Hoteis.com",
      "Hotel Urbano / Hurb",
      "Accor Live Limitless",
      "Mastercard Black",
      "Visa Infinite co-brand",
      "Amex Itaucard",
      "Diners Club Itaucard",
      "Credicard Zero",
      "Credicard Black",
      "Credicard Use",
      "Credicard Hall / Citi",
      "Citi Platinum",
      "Itaú Private Banking",
      "Itaú Personnalité",
      "Itaú Uniclass",
      "Itaú Agência (varejo)",
    ],
  },
  {
    name: "Supermercados, tecnologia e serviços",
    brands: [
      "Carrefour (FIC)",
      "Atacadão",
      "Angeloni",
      "Guanabara",
      "DB Supermercados",
      "Supermercado Condor",
      "Festval Supermercados",
      "Barbosa Supermercados",
      "Savegnago",
      "Zona Sul",
      "Super Nosso",
      "Yoki / General Mills",
      "Vivo Itaucard",
      "TIM Itaucard",
      "Claro / NET Itaucard",
      "Samsung Itaucard",
      "Apple / iPlace",
      "Sony Itaucard",
      "Uber / Uber Eats",
      "iFood Itaucard",
      "Rappi Itaucard",
      "Mercado Livre",
      "Shopee Itaucard",
      "PayPal Itaucard",
      "PagBank / PagSeguro",
      "Cartão Unik (FIC)",
      "BMG Itaucard",
      "Cartão Universitário",
    ],
  },
]);

export const CHARGE_ANALYSIS_BRANDS = Object.freeze(
  CHARGE_ANALYSIS_BRAND_GROUPS.flatMap((group) => group.brands),
);

export function mergeChargeAnalysisFiles(currentFiles = [], incomingFiles = []) {
  const uniqueFiles = new Map();
  [...currentFiles, ...incomingFiles].forEach((file) => {
    if (!file) return;
    const identity = [file.name, file.size, file.lastModified, file.type].join(":");
    if (!uniqueFiles.has(identity)) uniqueFiles.set(identity, file);
  });
  return [...uniqueFiles.values()];
}

const ITAU_INVOICE_CHANNELS_URL =
  "https://www.itau.com.br/atendimento-itau/para-voce/cartao-de-credito/onde-consigo-a-segunda-via-da-fatura-do-meu-cartao";
const ITAU_PHONE_CHANNELS_URL =
  "https://www.itau.com.br/atendimento-itau/para-voce/telefones";
const ITAU_OMBUDSMAN_URL =
  "https://www.itau.com.br/atendimento-itau/para-voce/ouvidoria";
const CDC_ARTICLE_42_URL = "https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm#art42";
const BCB_IPCA_URL =
  "https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=01/01/2011";
const BCB_IPCA_SOURCE_URL = "https://www.bcb.gov.br/controleinflacao/indicepreco";

export const ITAU_DOCUMENT_REQUEST_TEMPLATE = `SOLICITAÇÃO DE DOCUMENTOS, EXTRATOS E COMPROVAÇÃO DE AUTORIZAÇÃO

À ITAÚ UNIBANCO S.A. / instituição responsável pelo cartão

SOLICITANTE
Nome: [NOME COMPLETO]
CPF: [CPF]
RG: [RG]
Endereço: [ENDEREÇO COMPLETO]
Telefone: [TELEFONE]
E-mail: [E-MAIL]
Cartão: final [4 ÚLTIMOS DÍGITOS]
Bandeira ou emissor: [BANDEIRA OU EMISSOR]
Início aproximado da relação: [MÊS/ANO]

Solicito, para conferência da relação contratual e dos lançamentos:

1. cópia do contrato, proposta ou termo de adesão original do cartão;
2. cópia de proposta, termo, apólice ou registro que comprove minha autorização prévia e expressa para seguros, assistências, proteções, tarifas ou serviços vinculados;
3. cópia das faturas e/ou extratos completos de [MÊS/ANO INICIAL] a [MÊS/ANO FINAL], com todos os lançamentos;
4. histórico detalhado e segunda via de todas as faturas dos últimos 5 anos vinculadas ao meu CPF, inclusive de cartões antigos, cancelados ou de lojas parceiras administrados pelo Itaú;
5. número do protocolo, confirmação do período disponibilizado e indicação do canal de entrega.

Peço que os documentos sejam enviados para [E-MAIL] ou disponibilizados pelo canal oficial do atendimento.

[CIDADE/UF], [DATA]

[NOME COMPLETO]`;

const RECOVERY_UFS = Object.freeze([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

const RECOVERY_FIELD_LABELS = Object.freeze({
  fullName: "nome completo",
  document: "CPF válido",
  rg: "RG",
  nationality: "nacionalidade",
  maritalStatus: "estado civil",
  profession: "profissão",
  email: "e-mail válido",
  phone: "telefone",
  postalCode: "CEP",
  street: "logradouro",
  addressNumber: "número",
  district: "bairro",
  judicialDistrict: "a circunscrição judiciária do DF",
  city: "cidade",
  uf: "UF do endereço",
  address: "endereço completo",
  doubleRefundAmount: "valor estimado para restituição",
  payoutBank: "banco para recebimento", payoutType: "tipo de conta", payoutAgency: "agência para recebimento", payoutAccount: "conta com dígito", payoutPix: "chave Pix",
  caseValue: "valor da causa",
  disputedCharge: "cobrança não reconhecida",
  historicalDocumentsAvailable: "disponibilidade dos extratos",
});

function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

function escapeChargeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatChargeCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Não identificado";
  return amount.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function buildCardReviewForm(files, selected = [], pdf = false) {
  if (!files.length || files.length > 60) throw new Error("Escolha de 1 a 60 arquivos de um único cartão.");
  if (files.some(file => !/\.(pdf|txt|csv)$/i.test(file.name))) throw new Error("Use faturas em PDF com texto, TXT ou CSV. Retire imagens e outros formatos da seleção.");
  if (files.some(file => !file.size || file.size > 12 * 1024 * 1024)) throw new Error("Cada arquivo deve ter conteúdo e no máximo 12 MB.");
  if (files.reduce((total, file) => total + file.size, 0) > 25 * 1024 * 1024) throw new Error("A soma dos arquivos excede 25 MB. Retire uma ou mais faturas.");
  const form = new FormData();
  form.append("payload", JSON.stringify(pdf ? { selected, pdf } : { selected }));
  for (const file of files) form.append("sourceDocuments", file);
  return form;
}

function tierRangeLabel(tier) {
  if (tier?.id === "itau-cobrancas-faixa-1") return "R$ 2.999 e R$ 10 mil";
  if (tier?.id === "itau-cobrancas-faixa-2") return "R$ 10 mil e R$ 20 mil";
  if (tier?.id === "itau-cobrancas-faixa-3") return "R$ 20 mil e R$ 32 mil";
  const minimum = Number(tier.minimumClaimCents || 0) / 100;
  const maximum = Number(tier.maximumClaimCents || 0) / 100;
  return minimum > 0
    ? `${formatChargeCurrency(minimum)} a ${formatChargeCurrency(maximum)}`
    : `Até ${formatChargeCurrency(maximum)}`;
}

export function buildCardReviewMarkup({ audit, canExport, case: cardCase, issuer, tier, partial, adjusted }) {
  const { fees, operations = [], totals, adjustment, warnings, invoiceCount, missingMonths = [] } = audit;
  const operationCount = audit.operationCount ?? operations.length;
  const completed = audit.completed ?? operations.filter(op => !op.pending && op.excess != null).length;
  const picked = fees.filter(fee => fee.selected);
  const excluded = picked.filter(fee => fee.included === false).length;
  const money = value => value == null ? "Pendente" : formatChargeCurrency(value);
  const date = value => escapeChargeHtml(value?.split("-").reverse().join("/"));
  const metrics = entries => `<dl>${entries.map(([title, value]) => `<div><dt>${title}</dt><dd>${money(value)}</dd></div>`).join("")}</dl>`;
  const invoices = new Map();
  for (const fee of fees) {
    if (!invoices.has(fee.month)) invoices.set(fee.month, []);
    invoices.get(fee.month).push(fee);
  }
  return `
    <form id="chargeCardReview" class="charge-card-review">
      <header>
        <p class="eyebrow">${escapeChargeHtml(invoiceCount)} ${invoiceCount === 1 ? "fatura analisada" : "faturas analisadas"}</p>
        <h3 tabindex="-1">Seguros, tarifas e juros${issuer ? " · " + escapeChargeHtml(issuer) : ""}</h3>
        <dl class="charge-card-overview">
          <div><dt>Cobranças para conferir</dt><dd>${fees.length}</dd></div>
          <div><dt>Operações comparadas</dt><dd>${completed} de ${operationCount}</dd></div>
          <div><dt>Faturas ausentes</dt><dd>${missingMonths.length ? missingMonths.map(date).join(", ") : "Nenhuma lacuna detectada"}</dd></div>
        </dl>
        ${missingMonths.length ? `<button class="secondary-action" type="button" data-charge-action="edit-card-files">Adicionar faturas que faltam</button>
          <details><summary>Como pedir os documentos ao emissor</summary>
            <p>Use o atendimento oficial da instituição e guarde o protocolo. Você pode enviar este texto.</p>
            <p data-card-request>Solicito a segunda via das faturas de ${missingMonths.map(date).join(', ')} em PDF com texto pesquisável e o demonstrativo de evolução das operações de crédito do cartão. Preciso dos valores originais financiados, datas, taxas contratadas, parcelas, juros, multas, mora, IOF, pagamentos e abatimentos. Por favor, informe o protocolo e o prazo de resposta.</p>
            <button type="button" class="secondary-action" data-charge-action="copy-card-request">Copiar pedido</button>
            <span role="status"></span>
          </details>` : ''}
        <p>Confira os lançamentos com as faturas e o contrato. Os valores são estimativas e dependem dos documentos enviados. A análise não confirma irregularidade nem garante restituição.</p>
      </header>
      <section>
        <h4>Quais cobranças você não reconhece?</h4>
        ${fees.length ? `
          <p>Marque somente os seguros, as tarifas e os serviços que você não reconhece. Depois, recalcule os valores.</p>
          <label class="charge-card-all"><input type="checkbox" data-card-all ${fees.every(f => f.selected) ? "checked" : ""}> Marcar todas as cobranças</label>
          ${[...invoices].map(([month, items]) => `
            <fieldset>
              <legend>Fatura de ${date(month)}</legend>
              ${items.map(fee => `
                <label>
                  <input type="checkbox" name="fee" value="${escapeChargeHtml(fee.id)}" ${fee.selected ? "checked" : ""}>
                  <span>${escapeChargeHtml(fee.label)}
                    <small>${date(fee.date)} · Arquivo ${escapeChargeHtml(fee.file)} · Pág. ${escapeChargeHtml(fee.page)}</small>
                    ${fee.pending ? `<small class="charge-card-pending">${escapeChargeHtml(fee.pending)}</small>` : ""}
                    ${canExport && fee.selected && fee.included !== false ? `<small data-card-share>Juros ${money(fee.interest)} · Multa ${money(fee.fine)} · Mora ${money(fee.late)} · IOF ${money(fee.iof)}</small>` : ""}
                  </span>
                  <strong>${money(fee.amount)}</strong>
                </label>`).join("")}
            </fieldset>`).join("")}
          <button class="primary-action" type="submit" value="recalculate" disabled>Recalcular valores</button>`
          : "<p>Nenhum seguro, tarifa ou serviço para revisão nas faturas lidas.</p>"}
        <p role="status" data-card-status></p>
      </section>
      <div data-card-result tabindex="-1">
        ${warnings.length ? `<aside><details><summary>Pontos de atenção (${warnings.length})</summary><ul>${warnings.map(item => `<li>${escapeChargeHtml(item)}</li>`).join("")}</ul></details>
          <p>Os valores estão sujeitos à conferência das faturas e dos comprovantes de pagamento.</p></aside>` : ""}
        ${!canExport && cardCase?.id ? `<section class="charge-result-summary">
          <div class="charge-result-heading">
            <p class="eyebrow">${partial ? "Simulação parcial" : "Simulação concluída"}</p>
            <h3>${tier ? `Você pode ter entre <span class="charge-result-amount">${escapeChargeHtml(tierRangeLabel(tier))}</span> para receber.`
              : "O valor está fora das faixas da simulação automática."}</h3>
          </div>
          <div class="charge-audit-report">
            <h4>Como estimamos essa faixa</h4>
            <p>Consideramos as cobranças contestadas, os encargos proporcionais e os excessos apurados por operação. A projeção inclui o pedido em dobro, com IOF simples, e o dano moral sugerido.</p>
            <p>${adjusted ? "Inclui uma simulação de correção monetária e juros." : "Atualização monetária pendente. Usamos os valores nominais."} A estimativa depende de revisão e não garante recebimento.</p>
          </div>
        </section>` : ""}
        <section>
          <h4>Resumo da revisão</h4>
          ${excluded ? `<p class="charge-card-pending">Fora dos totais por possível duplicidade ou abatimento · ${excluded} de ${picked.length} cobranças marcadas.</p>` : ""}
          ${completed < operationCount ? `<p>Faltam dados para comparar ${operationCount - completed} de ${operationCount} operações. Os respectivos excessos ficam fora do cálculo.</p>` : ""}
          ${canExport ? `${metrics([["Cobranças marcadas", totals.fees], ["Encargos atribuídos a elas", totals.allocated], ["Excesso estimado", totals.excess], ["Cenário simples", totals.simple], ["Pedido principal com IOF simples", totals.double], ["Dano moral sugerido", totals.moralDamages], ["Valor estimado da causa", totals.claim], ["Saldo incontroverso da última fatura", totals.undisputed]])}
          <p>O saldo incontroverso considera apenas a última fatura após as contestações. Os cenários são alternativos. Confira os valores com um profissional antes de tomar decisões.</p>
          ${totals.claim == null ? "<p>Há pendências. Os subtotais ainda não definem o valor da causa.</p>" : ""}
          ${adjustment ? `<h4>Simulação de atualização para revisão · ${date(adjustment.asOf)}</h4>
            ${metrics([["Correção pelo IPCA", adjustment.monetaryAdjustment], ["Juros simples de 1% ao mês", adjustment.estimatedInterest], ["Projeção com dano moral sugerido", adjustment.projected]])}
            <p>Confira os comprovantes de pagamento e os critérios de atualização indicados no PDF. A projeção mantém a apuração nominal separada.</p>` : ""}
          <button class="primary-action" type="submit" value="pdf">Baixar PDF com faturas</button>`
          : `<p>${picked.length} de ${fees.length} cobranças marcadas. ${cardCase?.id ? "Confira sua seleção antes de continuar." : "Nenhum valor apurado até aqui. Confira os lançamentos e envie as faturas que faltam."}</p>`}
        </section>
        ${cardCase?.id ? `<section>
          <h4>Revisão pela rede de advogados</h4>
          <p>${successNotice} Leia o contrato e a procuração antes de assinar.</p>
          <p>Depois de conferir o cadastro e assinar, você envia os documentos para avaliação do advogado. Ele precisa verificar as pendências e a viabilidade do caso antes de qualquer protocolo. A revisão não garante que haverá ação ou pagamento.</p>
          <button type="button" class="primary-action" data-charge-action="card-recovery">Encaminhar para revisão do advogado</button>
        </section>` : ""}
        ${canExport ? `<section>
          <h4>Encargos por operação</h4>
          ${operations.length ? `<p>Comparações concluídas · ${completed} de ${operations.length}</p>` : ""}
          ${operations.length ? "<p>Abra uma operação para conferir os valores após o rateio dos encargos. O excesso estimado considera os critérios aplicáveis sem somar os dois resultados.</p>" : ""}
          ${operations.length ? operations.map(op => `
            <details>
              <summary>${date(op.month)} · ${op.type === "revolving" ? "Rotativo" : "Parcelamento"} · Juros ${money(op.interest)}<small class="${op.pending ? 'charge-card-pending' : ''}">${op.pending ? 'Revisão pendente' : 'Diferença estimada · ' + money(op.excess)}</small></summary>
              <p>Taxa média mensal de referência do Banco Central ${op.rate == null ? "não identificada" : Number(op.rate).toLocaleString("pt-BR", {maximumFractionDigits: 4}) + "%"}</p>
              ${metrics([["Principal", op.principal], ["Juros", op.interest], ["Multa", op.fine], ["Mora", op.late], ["IOF", op.iof], ["Juros de referência", op.expected], ["Excesso pelo limite", op.capExcess], ["Excesso pela taxa", op.rateExcess], ["Excesso estimado", op.excess]])}
              ${op.pending ? `<p>${escapeChargeHtml(op.pending)}</p>` : ""}
              ${op.iofInferred ? '<p>IOF estimado por conciliação com as demais parcelas. Confira o valor no contrato.</p>' : ''}
              ${op.entries?.length ? `<ul>${op.entries.map(item=>`<li>${date(item.month)} · ${escapeChargeHtml(item.part || 'Encargo')} · Arquivo ${escapeChargeHtml(item.file)}, pág. ${escapeChargeHtml(item.page)}</li>`).join('')}</ul>` : ''}
            </details>`).join("") : "<p>Não identificamos operações de rotativo ou parcelamento nos arquivos lidos.</p>"}
        </section>` : ""}
      </div>
      <footer>
        <button type="button" class="secondary-action" data-charge-action="edit-card-files">Revisar faturas</button>
        <button type="button" class="secondary-action" data-charge-action="restart">Nova análise</button>
      </footer>
    </form>`;
}

export function buildChargeCompletionMarkup(job = {}, card = false) {
  const id = String(job?.id || '');
  const pdfUrl = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? `/api/jec/petitions/${encodeURIComponent(id)}/pdf` : '';
  const summary = job?.analysisSummary;
  const documentTitle = card ? "Documentos para revisão" : "Sua petição completa";
  const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const metric = (label, value, money = false, emphasis = false) => typeof value === 'number' && Number.isFinite(value)
    ? `<div${emphasis ? ' class="charge-completion-total"' : ""}><dt>${escapeChargeHtml(label)}</dt><dd>${escapeChargeHtml(money ? formatChargeCurrency(value) : String(value))}</dd></div>` : '';
  return `<section class="charge-analysis-finish charge-recovery-complete">
    <header class="charge-completion-hero">
      <span class="charge-completion-success-icon">${icon("M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3")}</span>
      <div><h2>${card ? "Documentos enviados para revisão." : "Sua solicitação está completa."}</h2>
    <p>${card ? "O advogado responsável vai conferir as faturas, os cálculos e as pendências. O envio não abre uma ação judicial." : "O advogado responsável iniciará a análise da documentação gerada e, havendo concordância entre as partes, realizará o protocolo perante o Tribunal competente."}</p>
    <p class="charge-completion-id">Solicitação: <strong>${escapeChargeHtml(id)}</strong></p>
      </div>
    </header>
    <section class="charge-completion-summary" aria-label="Resumo da análise">
      <h3 class="charge-completion-section-title">${icon("M8 3h8v4H8zM8 5H5v16h14V5h-3M8 12h8M8 16h5")}Resumo da análise</h3>
      ${card ? `<p>Estimativas do cartão para conferência do advogado. Os resultados dependem da análise dos documentos.</p>
      <dl class="charge-completion-values">
        ${metric('Documentos analisados', summary?.documentCount)}
        ${metric('Cobranças marcadas', summary?.values?.fees, true)}
        ${metric('Encargos atribuídos a elas', summary?.values?.allocated, true)}
        ${metric('Excesso estimado', summary?.values?.excess, true)}
        ${metric('Cenário simples', summary?.values?.simple, true)}
        ${metric(summary?.values?.iof == null ? 'Cenário em dobro' : 'Pedido principal com IOF simples', summary?.values?.double, true)}
        ${metric('Dano moral sugerido', summary?.values?.moralDamages, true)}
        ${metric('Valor estimado da causa', summary?.values?.claim, true, true)}
        ${metric('Simulação de correção pelo IPCA', summary?.adjustment?.monetaryAdjustment, true)}
        ${metric('Juros simulados', summary?.adjustment?.estimatedInterest, true)}
        ${metric('Projeção para revisão com dano moral sugerido', summary?.adjustment?.projected, true)}
      </dl>` : summary ? `<p>${summary.documentaryCoverage === 'partial' ? 'Apuração parcial, limitada aos documentos enviados.' : 'Apuração baseada nos documentos enviados e nos lançamentos que você não reconheceu.'}</p>
      <dl class="charge-completion-values">
        ${metric('Documentos analisados', summary.documentCount)}
        ${metric('Lançamentos não reconhecidos', summary.disputedCount)}
        ${metric('Valor original identificado', summary.totalDisputed, true)}
        ${metric(summary.contract?.revision === successVersion ? 'Alternativa simples, fora da soma' : 'Principal atualizado', summary.values?.updatedPrincipal, true)}
        ${metric('Repetição em dobro com ajustes', summary.values?.doubleWithAdjustments, true)}
        ${metric('Perdas e danos — referência para revisão', summary.values?.damagesAmount, true)}
        ${metric('Valor estimado da causa', summary.values?.estimatedClaimValue, true, true)}
      </dl><p class="charge-completion-note">Os valores constam no documento encaminhado e estão sujeitos à revisão do advogado. Não representam garantia de restituição ou indenização.</p>`
      : '<p>Os detalhes desta solicitação estão disponíveis no PDF completo abaixo.</p>'}
    </section>
    ${pdfUrl ? `<section class="charge-completion-document" aria-label="${documentTitle} em PDF">
      <div class="charge-completion-document-heading">
      <div class="charge-completion-document-copy">
      <h3 class="charge-completion-section-title">${icon("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6")}${documentTitle}</h3>
      <p>${card ? "Consulte o PDF enviado ao advogado para conferência. Os valores são estimativas sujeitas a revisão." : `Consulte o mesmo PDF encaminhado ao advogado, com a petição, o relatório técnico, ${summary?.values ? 'a memória de cálculo e ' : ''}os anexos gerados.`}</p>
      </div>
      <div class="charge-completion-actions">
        <a class="primary-action" href="${pdfUrl}" target="_blank" rel="noopener noreferrer">${icon("M15 3h6v6M10 14 21 3M21 14v7H3V3h7")}Abrir PDF completo</a>
        <a class="secondary-action" href="${pdfUrl}?download=1" download="${card ? 'revisao-cartao.pdf' : 'peticao-completa-itau.pdf'}">${icon("M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4")}Baixar PDF</a>
      </div>
      </div>
      <iframe class="charge-completion-pdf" src="${pdfUrl}" title="${card ? 'Prévia dos documentos do cartão' : 'Prévia da petição completa e relatório técnico'}" loading="lazy"></iframe>
      <p class="charge-completion-note">Se a prévia não aparecer no seu navegador, use “Abrir PDF completo”. Este documento está sujeito à revisão do advogado; a solicitação ainda não é um protocolo judicial.</p>
    </section>` : ''}
    <footer class="charge-completion-footer"><button type="button" class="secondary-action" data-charge-action="restart">${icon("M12 5v14M5 12h14")}Iniciar nova análise</button></footer>
  </section>`;
}

export function buildChargeAuditSnapshot(caseData = {}) {
  const candidates = Array.isArray(caseData.candidates) ? caseData.candidates : [];
  const totalDetected = candidates.reduce(
    (total, candidate) =>
      total + (Number.isFinite(Number(candidate.amount)) ? Number(candidate.amount) : 0),
    0,
  );
  const disputed = candidates.filter(
    (candidate) => candidate.answer === "not_recognized",
  );
  const totalDisputed = disputed.reduce(
    (total, candidate) =>
      total + (Number.isFinite(Number(candidate.amount)) ? Number(candidate.amount) : 0),
    0,
  );
  const pendingCount = candidates.filter(
    (candidate) => !candidate.answer || candidate.answer === "pending",
  ).length;

  return {
    candidateCount: candidates.length,
    disputedCount: disputed.length,
    pendingCount,
    totalDetected: Number(totalDetected.toFixed(2)),
    totalDisputed: Number(totalDisputed.toFixed(2)),
    hypotheticalDouble: Number((totalDisputed * 2).toFixed(2)),
  };
}

export function buildChargeProgressSnapshot(flowState = {}) {
  const screen = String(flowState.screen || "triage");
  const documentAvailability = String(flowState.documentAvailability || "");
  const selectedFileCount = Array.isArray(flowState.selectedFiles)
    ? flowState.selectedFiles.filter(Boolean).length
    : flowState.selectedFile
      ? 1
      : 0;
  const caseData = flowState.caseData && typeof flowState.caseData === "object"
    ? flowState.caseData
    : null;
  const recovery = flowState.recovery && typeof flowState.recovery === "object"
    ? flowState.recovery
    : {};
  const audit = buildChargeAuditSnapshot(caseData || {});
  const calculation = buildChargeCalculationSnapshot(caseData || {});
  const authorizationComplete = Boolean(flowState.authorizationAnswer);
  const documentChoiceComplete = ["complete", "partial", "none"].includes(
    documentAvailability,
  );
  const analysisComplete = Boolean(caseData);
  const reviewComplete = analysisComplete && audit.candidateCount > 0 && audit.pendingCount === 0;
  const calculationOpened = ["paywall", "result", "recovery"].includes(screen) && reviewComplete;
  const recoveryStarted = Boolean(recovery.handoff);
  const documentPrepared = Boolean(recovery.prepared?.ready);
  const documentGenerated = Boolean(recovery.pdfGeneratedAt);

  let percent = 0;
  if (authorizationComplete) percent = 10;
  if (documentChoiceComplete) percent = 20;
  if (selectedFileCount > 0) percent = 30;
  if (analysisComplete) percent = 45;
  if (reviewComplete) percent = 55;
  if (calculationOpened) percent = 65;
  if (recoveryStarted) percent = 72;
  if (documentPrepared) percent = 80;
  if (documentGenerated) percent = 90;

  if (documentAvailability === "none") {
    percent = Math.min(percent, 20);
  }

  let activeStep = "authorization";
  if (["documents", "no-documents", "upload"].includes(screen)) {
    activeStep = "statements";
  } else if (["analyzing", "paywall"].includes(screen)) {
    activeStep = "analysis";
  } else if (screen === "review") {
    activeStep = "result";
  } else if (screen === "result") {
    activeStep = "recovery";
  } else if (screen === "recovery") {
    activeStep = recovery.phase === "guide"
      ? "tribunal"
      : recovery.phase === "report"
        ? "report"
        : "recovery";
  }

  let message = "Responda à triagem inicial para começar.";
  if (authorizationComplete) message = "Triagem registrada. Informe quais documentos estão disponíveis.";
  if (documentAvailability === "none") {
    message = "Faltam faturas ou extratos. Sem documentos, a análise e a preparação jurídica não avançam.";
  } else if (documentChoiceComplete && selectedFileCount === 0) {
    message = "Selecione os documentos para continuar.";
  } else if (screen === "paywall") {
    message = "Confira a estimativa e as opções disponíveis para seu caso.";
  } else if (selectedFileCount > 0 && !analysisComplete) {
    message = "Documentos selecionados. Falta concluir a análise dos anexos.";
  } else if (analysisComplete && !audit.candidateCount) {
    message = "Análise concluída, mas nenhuma ocorrência do catálogo foi localizada. Envie mais documentos para ampliar o período analisado.";
  } else if (calculationOpened && !calculation.itemCount) {
    message = "Análise concluída, mas nenhuma cobrança compatível com o catálogo pôde ser calculada.";
  } else if (calculationOpened && !recoveryStarted) {
    message = "Cálculo documental concluído. Falta iniciar e revisar a preparação dos documentos.";
  } else if (recoveryStarted && !documentPrepared) {
    message = "Preparação iniciada. Complete e revise os dados necessários para gerar o documento.";
  } else if (documentGenerated) {
    message = "Documento gerado. O protocolo final continua pendente e deve ser concluído por uma pessoa.";
  } else if (documentPrepared) {
    message = "Dados validados. Falta concluir a geração do PDF.";
  }

  if (documentAvailability === "partial" && selectedFileCount > 0) {
    message = `${message} A cobertura é parcial e ainda faltam documentos do período completo.`;
  }

  if (screen === "result" && flowState.access?.entitled && flowState.access.mode === "fixed") {
    activeStep = "report";
    message = "Seu relatório está disponível para download em PDF.";
  }

  if (screen === "brands") {
    message = "Confira as referências e informe se já teve um dos cartões apresentados.";
  }

  if (screen === "ended") {
    message = "Triagem encerrada. Esta hipótese específica tem baixa aderência à situação informada.";
  }

  return {
    percent,
    activeStep,
    message,
    evidenceCoverage:
      documentAvailability === "complete"
        ? "complete"
        : documentAvailability === "partial"
          ? "partial"
          : documentAvailability === "none"
            ? "absent"
            : "unknown",
    protocolStatus: "human_pending",
  };
}

export function buildChargeEstimate(input = {}) {
  const monthlyAmount = Math.max(0, Number(input.monthlyAmount) || 0);
  const durationValue = Math.max(0, Math.floor(Number(input.durationValue) || 0));
  const durationUnit = input.durationUnit === "years" ? "years" : "months";
  const months = durationUnit === "years" ? durationValue * 12 : durationValue;
  const estimatedPaid = monthlyAmount * months;

  return {
    monthlyAmount: Number(monthlyAmount.toFixed(2)),
    durationValue,
    durationUnit,
    months,
    estimatedPaid: Number(estimatedPaid.toFixed(2)),
    hypotheticalDouble: Number((estimatedPaid * 2).toFixed(2)),
  };
}

function formatChargeAmountInput(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return amount.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function buildChargeJecHandoff({
  caseData = {},
  documentAvailability = "",
  authorizationAnswer = "",
  selectedBrand = "",
  handoffId = "",
  calculation = null,
} = {}) {
  const historicalDocumentsAvailable = documentAvailability === "complete" ? "yes" : "no";
  const sourceCandidates = Array.isArray(caseData?.candidates)
    ? caseData.candidates
        .filter((candidate) => candidate.answer === "not_recognized")
        .map((candidate) => ({ ...candidate }))
    : [];
  const audit = buildChargeAuditSnapshot({ candidates: sourceCandidates });
  const candidates = sourceCandidates;
  const disputedCount = candidates.length;
  const pendingCount = (Array.isArray(caseData?.candidates) ? caseData.candidates : []).filter(
    (candidate) => !candidate.answer || candidate.answer === "pending",
  ).length;
  const hasRequiredDocuments = documentAvailability !== "none";
  const ready = hasRequiredDocuments && disputedCount > 0;
  const suggestedDouble =
    Number(calculation?.doubleWithAdjustments) > 0
      ? Number(calculation.doubleWithAdjustments)
      : audit.totalDisputed > 0
      ? audit.hypotheticalDouble
      : 0;
  const suggestedMoralDamages = Number(calculation?.moralDamagesAmount) > 0
    ? Number(calculation.moralDamagesAmount)
    : 0;
  const suggestedCaseValue = Number(calculation?.estimatedClaimValue) > 0
    ? Number(calculation.estimatedClaimValue)
    : suggestedDouble;
  const normalizedId = String(handoffId || caseData?.id || "estimate")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 120);
  const historicalEvidence =
    historicalDocumentsAvailable === "yes"
      ? "yes"
      : String(caseData?.answers?.historicalEvidence || "unknown");
  const suggestionSource = !hasRequiredDocuments
    ? "charge_analysis_documents_required"
    : "charge_analysis_documentary_evidence";

  return {
    ready,
    reason:
      !hasRequiredDocuments
        ? "Anexe ao menos uma fatura ou extrato antes de preparar a documentação jurídica."
        : disputedCount === 0
        ? pendingCount > 0
          ? "Os lançamentos ainda não foram classificados. Revise os documentos antes de prosseguir."
          : "Nenhuma cobrança compatível com o catálogo foi localizada nos documentos."
        : "",
    pendingCount,
    caseData: {
      ...caseData,
      id: `guided-jec-${normalizedId}`,
      status: ready ? "evaluated" : caseData?.status || "review_required",
      candidates,
      ...(Number(calculation?.itemCount) > 0 ? { calculation } : {}),
      answers: {
        ...(caseData?.answers || {}),
        historicalDocumentsAvailable,
        historicalEvidence,
        wantsJec: "yes",
        authorizationAnswer,
        selectedBrand,
        documentAvailability,
      },
    },
    suggestion: {
      source: suggestionSource,
      reviewRequired: true,
      evidencedPrincipal: audit.totalDisputed,
      disputedCount,
      knownAmountCount: audit.totalDisputed > 0 ? audit.disputedCount : 0,
      values: {
        doubleRefundAmount: formatChargeAmountInput(suggestedDouble),
        lostProfitsAmount: "",
        moralDamagesAmount: formatChargeAmountInput(suggestedMoralDamages),
        caseValue: formatChargeAmountInput(suggestedCaseValue),
      },
      notes: [
        ...(pendingCount > 0 ? ["Lançamentos pendentes de classificação foram excluídos deste encaminhamento e dos valores calculados."] : []),
        !hasRequiredDocuments
          ? "Nenhum cálculo ou encaminhamento jurídico deve ser preparado sem ao menos uma fatura ou extrato."
          : "A apuração usa somente cobranças documentadas compatíveis com as cinco famílias configuradas.",
      ],
      disclaimer:
        "A repetição em dobro, os danos e o valor da causa dependem de revisão jurídica e decisão judicial.",
    },
    journey:
      historicalDocumentsAvailable === "yes"
        ? "with_historical_documents"
        : "without_historical_documents",
  };
}

const stage =
  typeof document === "undefined"
    ? null
    : document.querySelector("#chargeAnalysisStage");

if (stage) {
  const shell = stage.closest(".charge-analysis-shell");
  const faqButton = document.querySelector("#chargeAnalysisHelpButton");
  const faqDialog = document.querySelector("#chargeAnalysisFaqDialog");
  const tutorial = document.querySelector("#chargeTutorial");
  const tutorialVideo = tutorial?.querySelector("video");
  tutorial?.addEventListener("close", () => tutorialVideo.pause());
  const faqSearch = document.querySelector("#chargeFaqSearch");
  const faqList = document.querySelector("#chargeFaqList");
  const faqCount = document.querySelector("#chargeFaqCount");
  const faqNotice = document.querySelector("#chargeFaqNotice");
  const status = document.querySelector("#chargeAnalysisStatus");
  const errorBox = document.querySelector("#chargeAnalysisError");
  const progressItems = document.querySelectorAll("[data-charge-progress]");
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let messageSequenceId = 0;
  let triageStarted = false;

  function renderFaq(query = "") {
    if (!faqList || !faqCount) return;
    const normalizedQuery = String(query).trim().toLocaleLowerCase("pt-BR");
    const visibleItems = ITAU_FAQ_ITEMS.filter((item) => {
      if (!normalizedQuery) return true;
      const decoder = document.createElement("div");
      decoder.innerHTML = `${item.question} ${item.answer}`;
      return decoder.textContent.toLocaleLowerCase("pt-BR").includes(normalizedQuery);
    });

    faqList.innerHTML = visibleItems.length
      ? visibleItems.map((item, index) => `
          <details class="charge-faq-item">
            <summary>
              <span>${item.question}</span>
              <span class="charge-faq-chevron" aria-hidden="true">+</span>
            </summary>
            <div class="charge-faq-answer">${item.answer}</div>
          </details>
        `).join("")
      : `<div class="charge-faq-empty"><strong>Nenhuma pergunta encontrada.</strong><p>Tente buscar por outra palavra.</p></div>`;
    faqCount.textContent = `${visibleItems.length} ${visibleItems.length === 1 ? "pergunta encontrada" : "perguntas encontradas"}`;
  }

  function openFaq() {
    if (!faqDialog) return;
    renderFaq("");
    if (faqSearch) faqSearch.value = "";
    if (faqNotice) faqNotice.innerHTML = ITAU_FAQ_LEGAL_NOTICE;
    if (typeof faqDialog.showModal === "function") faqDialog.showModal();
    else faqDialog.setAttribute("open", "");
    window.requestAnimationFrame(() => faqSearch?.focus());
  }

  function closeFaq() {
    if (!faqDialog) return;
    if (typeof faqDialog.close === "function") faqDialog.close();
    else faqDialog.removeAttribute("open");
    faqButton?.focus();
  }

  faqButton?.addEventListener("click", openFaq);
  faqSearch?.addEventListener("input", () => renderFaq(faqSearch.value));
  faqDialog?.addEventListener("click", (event) => {
    if (event.target === faqDialog || event.target.closest("[data-charge-faq-close]")) closeFaq();
  });
  faqDialog?.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeFaq();
  });
  faqDialog?.addEventListener("close", () => faqButton?.focus());

  const state = {
    screen: "triage",
    route: "consumer",
    authorizationAnswer: "",
    selectedBrand: "",
    brandHistoryAnswer: "",
    brandSearch: "",
    documentAvailability: "",
    selectedFile: null,
    selectedFiles: [],
    cardReview: null,
    cardSelections: [],
    caseData: null,
    caseBatches: [],
    access: null,
    billingCatalog: null,
    ipcaRates: [],
    calculationAsOf: "",
    calculationWarning: "",
    lawyerKit: {
      loading: false,
      access: { entitled: false, source: "none" },
      documents: [],
      uf: "",
      checkoutStatus: "",
      error: "",
    },
    directedSearch: {
      open: false,
      query: "",
      busy: false,
      message: "",
      error: "",
    },
    recovery: {
      formStep: 0,
      phase: "report",
      handoff: null,
      claimant: {},
      prepared: null,
      attachments: null,
      powerOfAttorneyAcceptance: { accepted: false, signerName: "" },
      portals: [],
      guideUf: "",
      loading: false,
      busy: false,
      pdfGeneratedAt: "",
      error: "",
    },
    busy: false,
    error: "",
  };

  function resetRecovery() {
    state.recovery.reading?.abort();
    state.recovery = {
      formStep: 0,
      phase: "report",
      handoff: null,
      claimant: {},
      prepared: null,
      attachments: null,
      powerOfAttorneyAcceptance: { accepted: false, signerName: "" },
      portals: [],
      guideUf: "",
      loading: false,
      busy: false,
      pdfGeneratedAt: "",
      error: "",
    };
  }

  let recoveryOwner;
  window.addEventListener('audita:auth-changed', event => {
    const user = event.detail?.user;
    const owner = user ? `${user.tenant?.id || user.tenant_id || ''}:${user.id}` : '';
    if (recoveryOwner !== undefined && owner !== recoveryOwner) {
      resetRecovery();
      if (state.screen === 'recovery' || state.route === "card" || state.screen === "analyzing") {
        state.access = null;
        state.route = "consumer";
        state.cardReview = null;
        state.cardSelections = [];
        state.screen = 'triage';
        state.caseData = null;
        state.caseBatches = [];
        state.selectedFiles = [];
        state.selectedFile = null;
      }
      render();
    }
    recoveryOwner = owner;
  });

  const assistantAvatarAsset = "assets/audita-profile-assistant.png";
  const assistantAvatarPreload = new Image();
  assistantAvatarPreload.src = assistantAvatarAsset;
  let floatingAssistantAvatar = null;

  function assistantAvatarAnchor() {
    return '<span class="charge-analysis-avatar-anchor" aria-hidden="true"></span>';
  }

  function ensureFloatingAssistantAvatar() {
    if (!floatingAssistantAvatar) {
      floatingAssistantAvatar = document.createElement("span");
      floatingAssistantAvatar.className = "charge-analysis-avatar charge-analysis-floating-avatar";
      floatingAssistantAvatar.setAttribute("aria-hidden", "true");
      floatingAssistantAvatar.innerHTML = `<img src="${assistantAvatarAsset}" alt="" loading="eager" decoding="async" />`;
    }
    if (!stage.contains(floatingAssistantAvatar)) stage.appendChild(floatingAssistantAvatar);
    return floatingAssistantAvatar;
  }

  function moveAssistantAvatar(conversation, { immediate = false } = {}) {
    const avatar = ensureFloatingAssistantAvatar();
    const assistantMessages = conversation?.querySelectorAll(".charge-analysis-message.assistant");
    const target = assistantMessages?.[assistantMessages.length - 1];
    const anchor = target?.querySelector(".charge-analysis-avatar-anchor");
    if (!anchor) {
      avatar.classList.remove("is-ready");
      return;
    }

    const positionAvatar = () => {
      const stageRect = stage.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();
      avatar.style.setProperty("--charge-avatar-x", `${Math.round(anchorRect.left - stageRect.left + stage.scrollLeft)}px`);
      avatar.style.setProperty("--charge-avatar-y", `${Math.round(anchorRect.top - stageRect.top + stage.scrollTop)}px`);
      avatar.classList.add("is-ready");
    };

    if (immediate || !avatar.classList.contains("is-ready")) {
      avatar.classList.add("is-positioning");
      positionAvatar();
      avatar.getBoundingClientRect();
      avatar.classList.remove("is-positioning");
      return;
    }
    window.requestAnimationFrame(positionAvatar);
  }

  function syncFloatingAssistantAvatar({ immediate = false } = {}) {
    const conversation = stage.querySelector(".charge-analysis-conversation");
    moveAssistantAvatar(conversation, { immediate });
  }

  function assistantMessage(content, label = "IA AUDITA · Triagem guiada", className = "") {
    return `
      <div class="charge-analysis-message assistant ${className}">
        ${assistantAvatarAnchor()}
        <div class="charge-analysis-bubble">
          <small>${escapeChargeHtml(label)}</small>
          ${content}
        </div>
      </div>
    `;
  }

  function userMessage(content) {
    return `
      <div class="charge-analysis-message user">
        <div class="charge-analysis-bubble"><p>${escapeChargeHtml(content)}</p></div>
      </div>
    `;
  }

  function typingMessage() {
    return `
      <div class="charge-analysis-message assistant charge-analysis-message-typing" role="status">
        ${assistantAvatarAnchor()}
        <div class="charge-analysis-typing">IA AUDITA est&aacute; digitando&hellip;</div>
      </div>
    `;
  }

  function messageDelay(milliseconds) {
    if (prefersReducedMotion) return Promise.resolve();
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function typingDelayFor(message) {
    const visibleLength = String(message || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim().length;
    return Math.min(2800, Math.max(1500, visibleLength * 8));
  }

  function scrollLatestMessage(container) {
    window.requestAnimationFrame(() => {
      if (document.body.dataset.activePage !== "analise-cobrancas") return;
      const latestPanel = [...stage.querySelectorAll(":scope > :not(.charge-analysis-floating-avatar)")].at(-1);
      const target = state.screen === "analyzing"
        ? stage.querySelector(".charge-analysis-processing")
        : latestPanel?.matches(".charge-analysis-conversation")
          ? latestPanel.lastElementChild
          : latestPanel || container?.lastElementChild;
      if (!target?.isConnected) return;
      const behavior = prefersReducedMotion ? "auto" : "smooth";
      if (window.innerHeight < 700 && target.matches?.(".charge-analysis-intro-message")) {
        target.querySelector(".charge-tutorial-button").scrollIntoView({ behavior, block: "start" });
        return;
      }
      target.scrollIntoView?.({
        behavior,
        block: state.screen === "analyzing" ? "center" : ["result", "paywall", "card-review"].includes(state.screen) ? "start" : "end",
      });
    });
  }

  async function revealTriageMessages(sequenceId, conversation, messages) {
    if (!conversation) return;
    conversation.insertAdjacentHTML("beforeend", messages[0]);
    moveAssistantAvatar(conversation, { immediate: true });

    for (const message of messages.slice(1)) {
      await messageDelay(1000);
      if (sequenceId !== messageSequenceId) return;
      conversation.insertAdjacentHTML("beforeend", typingMessage());
      moveAssistantAvatar(conversation);
      scrollLatestMessage(conversation);
      await messageDelay(typingDelayFor(message));
      if (sequenceId !== messageSequenceId) return;
      conversation.lastElementChild?.remove();
      conversation.insertAdjacentHTML("beforeend", message);
      moveAssistantAvatar(conversation);
      scrollLatestMessage(conversation);
    }
  }

  async function continueFromTriage(reply, updateState) {
    const sequenceId = ++messageSequenceId;
    const conversation = stage.querySelector(".charge-analysis-conversation");
    stage.querySelectorAll("[data-charge-action]").forEach((action) => {
      action.disabled = true;
    });
    conversation?.querySelectorAll(".charge-analysis-actions").forEach((actions) => {
      actions.hidden = true;
      actions.setAttribute("aria-hidden", "true");
    });
    conversation?.insertAdjacentHTML("beforeend", userMessage(reply));
    scrollLatestMessage(conversation);
    await messageDelay(900);
    if (sequenceId !== messageSequenceId) return;
    conversation?.insertAdjacentHTML("beforeend", typingMessage());
    moveAssistantAvatar(conversation);
    scrollLatestMessage(conversation);
    await messageDelay(1500);
    if (sequenceId !== messageSequenceId) return;
    updateState();
    render();
  }

  function setError(message = "") {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.classList.toggle("hidden", !message);
  }

  function currentJecHandoff() {
    return buildChargeJecHandoff({
      caseData: state.caseData || {},
      documentAvailability: state.documentAvailability,
      authorizationAnswer: state.authorizationAnswer,
      selectedBrand: state.selectedBrand,
      calculation: currentCalculation(),
    });
  }

  function documentationActionMarkup() {
    const handoff = currentJecHandoff();
    return `
      <button
        type="button"
        class="primary-action"
        data-charge-action="start-recovery"
        ${handoff.ready ? "" : "disabled"}
        ${handoff.reason ? 'aria-describedby="chargeRecoveryBlockedReason"' : ""}
      >Prosseguir para recupera&ccedil;&atilde;o</button>
      ${handoff.reason ? `<p id="chargeRecoveryBlockedReason" role="status">${escapeChargeHtml(handoff.reason)}</p>` : handoff.pendingCount > 0 ? '<p role="status">Você pode prosseguir com as cobranças já classificadas. Os lançamentos pendentes não serão incluídos no relatório.</p>' : ""}
    `;
  }

  async function loadRecoveryDependencies() {
    if (state.recovery.loading) return;
    const recovery = state.recovery;
    state.recovery.loading = true;
    render();

    try {
      const [profileResponse, portalsResponse] = await Promise.all([
        fetch("/api/user/profile", { headers: { accept: "application/json" } }),
        fetch("/api/jec/portals", { headers: { accept: "application/json" } }),
      ]);
      if (profileResponse.ok) {
        const profileData = await profileResponse.json().catch(() => ({}));
        if (state.recovery !== recovery) return;
        state.recovery.claimant = {
          ...(profileData.profile || {}),
          ...state.recovery.claimant,
        };
      }
      if (portalsResponse.ok) {
        const portalsData = await portalsResponse.json().catch(() => ({}));
        if (state.recovery !== recovery) return;
        state.recovery.portals = Array.isArray(portalsData.portals)
          ? portalsData.portals
          : [];
      }
    } catch {
      // O preenchimento manual continua disponivel se perfil ou catalogo falharem.
    } finally {
      if (state.recovery === recovery) { state.recovery.loading = false; render(); }
    }
  }

  function startRecoveryFlow() {
    const handoff = state.route === "card" ? {
      ready: Boolean(state.cardReview?.case?.id && state.selectedFiles.length),
      reason: "Revise as faturas do cartão antes de prosseguir.",
      caseData: state.caseData,
    } : buildChargeJecHandoff({
      caseData: state.caseData || {},
      documentAvailability: state.documentAvailability,
      authorizationAnswer: state.authorizationAnswer,
      selectedBrand: state.selectedBrand,
      calculation: currentCalculation(),
      handoffId:
        globalThis.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    });
    if (!handoff.ready) {
      setError(handoff.reason);
      return;
    }
    resetRecovery();
    state.recovery.handoff = handoff;
    state.recovery.claimant = {
      historicalDocumentsAvailable:
        handoff.caseData.answers?.historicalDocumentsAvailable || "",
      ...(handoff.suggestion?.values || {}),
    };
    state.recovery.phase = "report";
    state.screen = "recovery";
    void loadRecoveryDependencies();
  }

  function syncProgress() {
    const order = [
      "authorization",
      "statements",
      "analysis",
      "result",
      "recovery",
      "report",
      "tribunal",
    ];
    const labels = {
      authorization: "Identificação",
      statements: "Anexos",
      analysis: "Análise",
      result: "Revisão",
      recovery: "Cálculo",
      report: "Documento",
      tribunal: "Protocolo",
    };
    const snapshot = buildChargeProgressSnapshot(state);
    const progressState = state.screen === "card-review" ? "result" : snapshot.activeStep;
    const currentIndex = order.indexOf(progressState);

    progressItems.forEach((item) => {
      const index = order.indexOf(item.dataset.chargeProgress);
      item.classList.toggle("active", index === currentIndex);
      item.classList.toggle("complete", index < currentIndex);
      item.classList.toggle("locked", index > currentIndex);
      if (index === currentIndex) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });

    if (status && state.route === "card") {
      status.textContent = state.screen === "recovery" ? "Documentação para análise do advogado." :
        state.screen === "upload" ? "Anexe as faturas do cartão." :
        state.screen === "analyzing" ? "Analisando faturas." : "Confira os juros e as tarifas do cartão.";
    } else if (status) {
      status.textContent = `${snapshot.percent}% concluído · Etapa ${currentIndex + 1} de ${order.length} · ${labels[progressState]}. ${snapshot.message}`;
    }
    if (shell) {
      shell.dataset.flowStage = progressState;
      shell.dataset.evidenceCoverage = snapshot.evidenceCoverage;
      shell.dataset.protocolStatus = snapshot.protocolStatus;
    }
  }

  function chargeAnalysisIntroMarkup() {
    return `
      <p><strong>Confira seguros, tarifas e juros no seu cartão</strong></p>
      <p>Você encontrou uma cobrança que não reconhece? Vou ajudar a verificar possíveis cobranças de seguros e serviços em cartões Itaú, Itaucard e <button type="button" class="charge-analysis-inline-link" data-charge-action="open-brand-references" aria-label="Abrir 113 refer&ecirc;ncias nominais das 133 bandeiras de cart&otilde;es de parceiras">133 parceiras</button> (Casas Bahia, Magalu, Ponto, Marisa etc.).</p>
      <p>Se o cartão for de outro banco, inclusive do Mercado Pago, escolha <strong>Analisar outros bancos</strong>. Em ambos os casos, confira os seguros, as tarifas e os juros do rotativo e do parcelamento em um único laudo por cartão.</p>
      <button type="button" class="charge-tutorial-button" data-charge-action="watch-tutorial" aria-haspopup="dialog" aria-controls="chargeTutorial">
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="14" fill="currentColor"/>
          <path d="M11 8.5 20 14l-9 5.5z" fill="#071a2b"/>
        </svg>
        Assistir ao tutorial
        <span>2min45s</span>
      </button>
    `;
  }

  function renderTriage() {
    const sequenceId = ++messageSequenceId;
    const responseButtons = `
      <div class="charge-analysis-actions" aria-label="Respostas da primeira etapa">
        <button type="button" data-charge-action="not-authorized">
          <strong>Sim, tenho um desses cart&otilde;es</strong>
        </button>
        <button type="button" data-charge-action="verify-statement">
          <strong>N&atilde;o sei, quais s&atilde;o todas as bandeiras?</strong>
        </button>
        <button type="button" data-charge-action="card-upload">
          <strong>Analisar outros bancos</strong>
        </button>
        <button type="button" data-charge-action="lawyer">
          <strong>Sou advogado(a)</strong>
        </button>
      </div>
    `;
    const messages = [
      assistantMessage(`
        ${chargeAnalysisIntroMarkup()}
        <p class="charge-analysis-intro-question"><strong>Voc&ecirc; possui ou possuiu algum cart&atilde;o dessas bandeiras?</strong></p>
        ${responseButtons}
      `, "IA AUDITA", "charge-analysis-intro-message"),
    ];

    stage.innerHTML = `
      <div class="charge-analysis-conversation" data-charge-conversation></div>
    `;
    revealTriageMessages(
      sequenceId,
      stage.querySelector("[data-charge-conversation]"),
      messages,
    );
  }

  function renderBrands() {
    const query = normalizeSearch(state.brandSearch);
    const groups = CHARGE_ANALYSIS_BRAND_GROUPS.map((group) => ({
      ...group,
      brands: group.brands.filter((brand) => normalizeSearch(brand).includes(query)),
    })).filter((group) => group.brands.length);
    const resultCount = groups.reduce((total, group) => total + group.brands.length, 0);
    const selected = state.selectedBrand;

    stage.innerHTML = `
      <div class="charge-analysis-conversation compact">
        ${userMessage("Não sei, gostaria de mais informações.")}
        ${assistantMessage(`
          <p><strong>Para investigarmos melhor, confira a lista de bandeiras e cartões parceiros do Itaú.</strong></p>
          <p>Se você teve um desses cartões entre 2011 e 2026, pode haver cobranças de seguros ou serviços que mereçam investigação. Esse tema foi levantado na Ação Civil Coletiva promovida pelo Ministério Público contra o Itaú, no TJMG.</p>
          <p>Você pode pesquisar pelo nome que aparece na fatura ou no cartão. A lista serve como apoio à triagem: encontrar uma referência não comprova, por si só, que houve cobrança indevida.</p>
        `, "Lista de referência")}
      </div>

      <section class="charge-brand-panel" aria-label="Lista ampliada de marcas">
        <label class="charge-brand-search">
          <span>Buscar entre 113 referências</span>
          <input
            id="chargeBrandSearch"
            type="search"
            value="${escapeChargeHtml(state.brandSearch)}"
            placeholder="Ex.: Magalu, Hipercard, Azul"
            autocomplete="off"
          />
        </label>
        <div class="charge-brand-summary">
          <span>${resultCount} ${resultCount === 1 ? "resultado" : "resultados"}</span>
          ${selected ? `<strong>Selecionado: ${escapeChargeHtml(selected)}</strong>` : ""}
        </div>
        <div class="charge-brand-list" id="chargeBrandList">
          ${
            groups.length
              ? groups
                  .map(
                    (group) => `
                      <section>
                        <h3>${escapeChargeHtml(group.name)}</h3>
                        <div>
                          ${group.brands
                            .map(
                              (brand) => `
                                <button
                                  type="button"
                                  class="${selected === brand ? "selected" : ""}"
                                  data-charge-action="select-brand"
                                  data-charge-brand="${escapeChargeHtml(brand)}"
                                >${escapeChargeHtml(brand)}</button>
                              `,
                            )
                            .join("")}
                        </div>
                      </section>
                    `,
                  )
                  .join("")
              : `<p class="charge-analysis-empty">Nenhuma referência encontrada. Ajuste a busca ou responda abaixo considerando os cartões que já teve.</p>`
          }
        </div>
        <div class="charge-brand-actions">
          <button type="button" class="secondary-action" data-charge-action="back-triage">Voltar</button>
          <button type="button" class="secondary-action" data-charge-action="brand-history-no">Não, nunca tive um desses cartões</button>
          <button type="button" class="primary-action" data-charge-action="brand-history-yes">Sim, já tive ou tenho um desses cartões</button>
        </div>
      </section>
    `;
    requestAnimationFrame(() => document.querySelector("#chargeBrandSearch")?.focus());
  }

  function routeIdentityMessage() {
    if (state.route === "lawyer") {
      return "Sou advogado(a) e quero auditar para um cliente.";
    }
    if (state.authorizationAnswer === "denied") {
      return "Acredito que tenho alguma cobrança indevida no meu cartão ou conta Itaú.";
    }
    if (state.authorizationAnswer === "confirmed") {
      return "Acredito que não tenho nenhuma cobrança indevida.";
    }
    if (state.authorizationAnswer === "uncertain") {
      if (state.brandHistoryAnswer === "yes") {
        return state.selectedBrand
          ? `Sim, já tive ou tenho um desses cartões. Selecionei ${state.selectedBrand} como referência.`
          : "Sim, já tive ou tenho um desses cartões.";
      }
      return state.selectedBrand
        ? `Não sei se há cobrança indevida; selecionei ${state.selectedBrand} apenas como referência para a triagem.`
        : "Não sei se há cobrança indevida e gostaria de mais informações.";
    }
    if (state.selectedBrand) return `Meu cartão pode ser ${state.selectedBrand}.`;
    return "Possuo ou já possuí cartão Itaú ou de marca parceira.";
  }

  function earlyJourneyMarkup({ documentChoice = false, documentSelected = false } = {}) {
    if (state.route === "card") return `
      <div class="charge-analysis-conversation compact" data-charge-conversation>
        ${assistantMessage(`
          <p><strong>Envie as faturas de um único cartão</strong></p>
          <p>Inclua os meses anteriores e posteriores ao parcelamento. Use PDF com texto selecionável, TXT ou CSV. Até 60 arquivos de 12 MB cada, com limite total de 25 MB.</p>
          <p>Confira os seguros e as tarifas e marque somente o que você não reconhece. A análise compara os juros por operação. Ela não contrata serviços nem inicia um processo.</p>
        `, "IA AUDITA · Faturas do cartão")}
      </div>`;
    const isCompleteHistory = state.documentAvailability === "complete";
    const documentReply = isCompleteHistory
      ? "Tenho todos ou a maior parte dos extratos."
      : "Tenho apenas alguns documentos ou um print recente.";
    const documentPrompt = isCompleteHistory
      ? "Anexe todas as faturas ou extratos dispon&iacute;veis para uma an&aacute;lise documental mais completa."
      : "Envie uma ou mais faturas, extratos ou prints recentes para localizar a poss&iacute;vel cobran&ccedil;a.";
    const documentDetail = isCompleteHistory
      ? "Os documentos ser&atilde;o analisados individualmente e reunidos em uma &uacute;nica vis&atilde;o, preservando a origem de cada lan&ccedil;amento."
      : "A triagem considerar&aacute; somente os arquivos enviados. Documentos parciais n&atilde;o comprovam integralmente o per&iacute;odo e n&atilde;o ser&atilde;o apresentados como hist&oacute;rico completo.";
    const routeCopy = state.route === "lawyer"
      ? "Os documentos do cliente ser&atilde;o processados somente para esta an&aacute;lise."
      : state.selectedBrand
        ? `Marca informada: ${escapeChargeHtml(state.selectedBrand)}.`
        : "A pr&oacute;pria fatura ser&aacute; usada para confirmar o emissor e os lan&ccedil;amentos.";

    return `
      <div class="charge-analysis-conversation compact" data-charge-conversation>
        ${userMessage(routeIdentityMessage())}
        ${assistantMessage(`
          <p><strong>Voc&ecirc; possui as faturas ou os extratos de todo o per&iacute;odo em que acredita ter recebido essa cobran&ccedil;a?</strong></p>
          <p class="charge-analysis-choice-hint">Documentos parciais permitem uma triagem inicial, mas n&atilde;o comprovam integralmente todo o per&iacute;odo.</p>
          ${documentChoice ? `
            <div class="charge-analysis-actions charge-document-actions" aria-label="Disponibilidade dos extratos">
              <button type="button" data-charge-action="documents-complete"><strong>Tenho todos ou a maior parte</strong></button>
              <button type="button" data-charge-action="documents-partial"><strong>Tenho apenas alguns ou um print recente</strong></button>
              <button type="button" class="secondary" data-charge-action="documents-none"><strong>N&atilde;o tenho nenhum extrato</strong></button>
            </div>
          ` : ""}
        `, "Disponibilidade dos documentos", documentChoice ? "question" : "")}
        ${documentSelected ? userMessage(documentReply) : ""}
        ${documentSelected ? assistantMessage(`
          <p><strong>${documentPrompt}</strong></p>
          <p>${documentDetail}</p>
          <p>${routeCopy}</p>
        `, "IA AUDITA &middot; An&aacute;lise", "question") : ""}
      </div>
    `;
  }

  function renderDocumentAvailability() {
    stage.innerHTML = earlyJourneyMarkup({ documentChoice: true });
  }

  function resetDirectedSearch() {
    state.directedSearch = {
      open: false,
      query: "",
      busy: false,
      message: "",
      error: "",
    };
  }

  function renderNoDocuments() {
    stage.innerHTML = `
      <div class="charge-analysis-conversation compact">
        ${userMessage("Não tenho nenhum extrato disponível.")}
        ${assistantMessage(`
          <p><strong>As faturas ou os extratos são necessários para continuar.</strong></p>
          <p>A IA AUDITA não consegue substituir documentos por estimativas. Sem ao menos um documento, não há base para calcular valores, gerar relatório técnico ou preparar uma eventual medida jurídica.</p>
          <p>Solicite os documentos ao Itaú pelos canais oficiais e retorne quando receber ao menos parte do período.</p>
        `, "Documentos necessários")}
      </div>
      <section class="charge-no-documents" aria-labelledby="chargeNoDocumentsTitle">
        <header>
          <p class="eyebrow">Como solicitar ao Itaú</p>
          <h3 id="chargeNoDocumentsTitle">Peça os extratos, o contrato e as autorizações</h3>
          <p>Além das faturas, solicite o contrato do cartão e os registros que comprovem a autorização de seguros ou serviços. Comece pelos canais digitais e peça o protocolo quando precisar registrar o atendimento.</p>
        </header>
        <ol class="charge-no-documents-channels">
          <li>
            <strong>Aplicativo Itaú ou Itaú Cartões</strong>
            <span>Procure Cartões → Faturas → Faturas anteriores. Escolha o mês e baixe o PDF. Para extratos, abra a conta e selecione o período. Os menus e os meses disponíveis podem variar conforme o aplicativo e a situação do cartão.</span>
            <a href="${ITAU_INVOICE_CHANNELS_URL}" target="_blank" rel="noreferrer">Ver orientação oficial do Itaú</a>
          </li>
          <li>
            <strong>Internet banking do Itaú</strong>
            <span>No site do Itaú, procure Cartões → Faturas → Faturas anteriores e baixe os PDFs disponíveis, mês a mês. Para extratos, acesse Conta corrente. Se faltarem meses ou o cartão já estiver encerrado, solicite o histórico pelo SAC.</span>
          </li>
          <li>
            <strong>Agência bancária</strong>
            <span>Solicite ao gerente os extratos históricos completos. Para uma conta encerrada, informe a agência, a conta e o período desejado. Se usar o caixa eletrônico, confira o período disponível; peça ao gerente os meses que faltarem. Guarde o protocolo e o prazo informado pelo banco.</span>
          </li>
          <li>
            <strong>WhatsApp Itaú: 11 4004-4828</strong>
            <span>Envie a palavra “fatura” e confirme quais meses podem ser fornecidos.</span>
            <a href="${ITAU_INVOICE_CHANNELS_URL}" target="_blank" rel="noreferrer">Confirmar canal oficial</a>
          </li>
          <li>
            <strong>SAC Itaú · 24 horas<br><a href="tel:08007280728">0800 728 0728</a></strong>
            <span>Peça o histórico detalhado e a segunda via de todas as faturas dos últimos 5 anos vinculadas ao seu CPF. Inclua cartões antigos, cancelados e de lojas parceiras administrados pelo Itaú. Anote o número do protocolo.</span>
            <a href="${ITAU_PHONE_CHANNELS_URL}" target="_blank" rel="noreferrer">Consultar telefones oficiais</a>
          </li>
          <li>
            <strong>Ouvidoria: 0800 570 0011</strong>
            <span>Use somente se uma solicitação anterior não tiver sido resolvida; tenha o protocolo em mãos.</span>
            <a href="${ITAU_OMBUDSMAN_URL}" target="_blank" rel="noreferrer">Abrir página oficial da Ouvidoria</a>
          </li>
        </ol>
        <div class="charge-document-request">
          <label for="chargeDocumentRequestTemplate">Carta completa para copiar e preencher</label>
          <textarea id="chargeDocumentRequestTemplate" rows="18" readonly>${escapeChargeHtml(ITAU_DOCUMENT_REQUEST_TEMPLATE)}</textarea>
          <p>Preencha apenas no canal oficial escolhido. A IA AUDITA não envia esta solicitação em seu nome.</p>
          <button type="button" class="secondary-action" data-charge-action="copy-document-request">Copiar carta</button>
          <span id="chargeDocumentRequestCopyStatus" role="status" aria-live="polite"></span>
        </div>
        <section class="charge-insurance-contacts" aria-labelledby="chargeInsuranceTitle">
          <h4 id="chargeInsuranceTitle">Acordo Itaú, MPMG e Idec sobre seguros</h4>
          <p>Para pedir o ressarcimento de seguros não contratados ou cobrados após o cancelamento, confira as condições do acordo. Para solicitar faturas antigas, use os canais acima.</p>
          <p>Telefone do acordo <a href="tel:30048428">3004-8428</a></p>
          <p>E-mail indicado pelo Itaú<br><a href="mailto:evidenciascontratacaoseguros@itau-unibanco.com.br">evidenciascontratacaoseguros@<wbr>itau-unibanco.com.br</a></p>
          <p>Endereço também divulgado pelo MPMG<br><a href="mailto:evidenciascontratacaoseguros@correio.itau.com.br">evidenciascontratacaoseguros@<wbr>correio.itau.com.br</a></p>
          <a href="https://factopoles.itau.com.br/tac-mpmg-e-idec-cartoes/" target="_blank" rel="noreferrer">Conferir o acordo e os canais atuais no Itaú</a>
        </section>
        <p class="charge-no-documents-warning"><strong>Guarde os protocolos e os arquivos recebidos.</strong> Esta orientação não promete restituição nem define uma tese jurídica.</p>
      </section>
      <div class="charge-result-actions charge-no-documents-actions">
        <button type="button" class="secondary-action" data-charge-action="back-documents">Voltar e revisar</button>
        <button type="button" class="primary-action" data-charge-action="resume-document-upload">Já tenho documentos para anexar</button>
      </div>
    `;
  }

  async function copyDocumentRequestTemplate() {
    const field = document.querySelector("#chargeDocumentRequestTemplate");
    const statusElement = document.querySelector("#chargeDocumentRequestCopyStatus");
    if (!field || !statusElement) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ITAU_DOCUMENT_REQUEST_TEMPLATE);
      } else {
        field.focus();
        field.select();
        if (!document.execCommand("copy")) throw new Error("copy_failed");
      }
      statusElement.textContent = "Carta copiada.";
    } catch {
      field.focus();
      field.select();
      statusElement.textContent = "Selecione o texto e copie manualmente.";
    }
  }

  function renderUpload() {
    const card = state.route === "card";
    const files = state.selectedFiles.length
      ? state.selectedFiles
      : state.selectedFile
        ? [state.selectedFile]
        : [];
    const fileName = files.length === 1
      ? files[0].name
      : files.length > 1
        ? `${files.length} documentos selecionados`
        : "";
    const isCompleteHistory = state.documentAvailability === "complete";

    stage.innerHTML = `
      ${earlyJourneyMarkup({ documentSelected: true })}
      <form class="charge-upload-panel" id="chargeAnalysisUploadForm">
        <input
          class="charge-analysis-visually-hidden"
          id="chargeAnalysisFile"
          type="file"
          multiple
          accept="${card ? ".pdf,.txt,.csv" : ".pdf,.png,.jpg,.jpeg,.csv,.txt,application/pdf,image/png,image/jpeg,text/csv,text/plain"}"
        />
        <label class="charge-upload-dropzone ${fileName ? "has-file" : ""}" for="chargeAnalysisFile" data-charge-upload-drop>
          <span class="charge-upload-icon" aria-hidden="true">
            <img src="assets/audita-logo-original.png" alt="" />
          </span>
          <strong>${fileName ? escapeChargeHtml(fileName) : card ? "Anexar faturas do cartão" : isCompleteHistory ? "Anexar faturas ou extratos" : "Anexar documentos ou prints"}</strong>
          <small>${fileName ? "Clique para adicionar mais documentos" : card ? "PDF com texto, TXT ou CSV · até 25 MB no total" : "PDF, imagem, CSV ou TXT · até 12 MB por arquivo · seleção múltipla"}</small>
        </label>

        ${
          files.length
            ? `<ul class="charge-upload-file-list">${files
                .map((file, index) => `
                  <li>
                    <span>${escapeChargeHtml(file.name)}</span>
                    <small>${Math.max(1, Math.round(file.size / 1024))} KB</small>
                    <button
                      type="button"
                      data-charge-action="remove-upload-file"
                      data-charge-file-index="${index}"
                      aria-label="Remover ${escapeChargeHtml(file.name)}"
                    >Remover</button>
                  </li>
                `)
                .join("")}</ul>`
            : ""
        }

        <p class="charge-upload-privacy">${card ? "Envie faturas do mesmo cartão. Se você concluir o encaminhamento, a equipe jurídica receberá o laudo e os arquivos originais. Acrescentar arquivos mantém suas marcações. Remover um arquivo reinicia a seleção." : "Os arquivos são processados para esta análise e não ficam armazenados por este módulo. Dados sensíveis são mascarados antes da leitura automatizada quando aplicável."}</p>

        <div class="charge-upload-actions">
          <button type="button" class="secondary-action" data-charge-action="${card ? "back-triage" : "back-documents"}">Voltar</button>
          <button type="submit" class="primary-action" ${!fileName ? "disabled" : ""}>
            ${files.length > 1 ? `Analisar ${files.length} documentos` : "Analisar documento"}
          </button>
        </div>
      </form>
    `;
  }

  function renderAnalyzing() {
    const files = state.selectedFiles.length ? state.selectedFiles : [state.selectedFile].filter(Boolean);
    stage.innerHTML = `
      ${earlyJourneyMarkup({ documentSelected: true })}
      <div class="charge-analysis-processing" role="status" aria-live="polite" aria-busy="true">
        <span class="charge-analysis-loader" aria-hidden="true"></span>
        <p class="eyebrow">Análise em andamento</p>
        <h3>${state.route === "card" ? "Estamos analisando suas faturas" : "Estamos analisando seus extratos"}</h3>
        <p>${files.length > 1 ? `${files.length} documentos estão sendo processados.` : `${escapeChargeHtml(files[0]?.name || "O documento")} está sendo processado.`} Isso pode levar alguns instantes.</p>
      </div>
    `;
  }

  function currentCalculation() {
    return buildChargeCalculationSnapshot(state.caseData || {}, {
      ipcaRates: state.ipcaRates,
      asOf: state.calculationAsOf,
    });
  }

  async function loadCalculationIndices() {
    if (state.ipcaRates.length) return;
    const response = await fetch(BCB_IPCA_URL, { headers: { accept: "application/json" } });
    const rates = await response.json().catch(() => []);
    if (!response.ok || !Array.isArray(rates) || !rates.length) {
      throw new Error("O índice IPCA não pôde ser consultado agora.");
    }
    state.ipcaRates = rates;
    state.calculationAsOf = new Date().toISOString().slice(0, 10);
  }

  async function openCalculation() {
    if (state.busy) return;
    state.busy = true;
    state.error = "";
    state.calculationWarning = "";
    renderAnalyzing();
    try {
      await loadCalculationIndices();
    } catch (error) {
      state.calculationWarning = error?.message || "Não foi possível calcular a correção monetária.";
    } finally {
      state.busy = false;
      state.screen = "result";
      render();
    }
  }

  function itauServiceTiers() {
    return state.billingCatalog?.itauChargeService?.tiers || [];
  }

  function selectedItauServiceTier(calculation) {
    const claimCents = Math.round(Number(calculation?.estimatedClaimValue || 0) * 100);
    return itauServiceTiers().find(
      (tier) => claimCents >= tier.minimumClaimCents && claimCents <= tier.maximumClaimCents,
    ) || null;
  }


  function fixedItauPrice() {
    const pricing = state.billingCatalog.itauChargeService;
    return state.access?.subscriber ? pricing.subscriberPrice.cents : pricing.fullPrice.cents;
  }

  function renderPaywall() {
    const pricing = state.billingCatalog?.itauChargeService;
    const money = cents => escapeChargeHtml(formatChargeCurrency(cents / 100));
    const handoff = currentJecHandoff();
    stage.innerHTML = `
      <div class="charge-paywall">
        <section class="charge-paywall-result" role="status">
          <span class="charge-analysis-mark" aria-hidden="true"><img src="assets/audita-logo-original.png" alt="" /></span>
          <div>
            <p class="eyebrow">Opções de contratação</p>
            <h3 tabindex="-1">Como você prefere seguir?</h3>
          </div>
        </section>

          <section id="chargePaywallPlans" class="charge-paywall-plans" aria-label="Escolha uma forma de contratação">
            <article>
              <h3>Comprar só o relatório</h3>
              <strong class="charge-tier-price">${money(fixedItauPrice())} <small>uma única vez</small></strong>
              <p>A IA Audita prepara o relatório técnico com as cobranças e os cálculos. Você baixa o PDF e pode levá-lo ao seu advogado.</p>
              <p class="charge-tier-discount">${pricing.discountPercent}% de desconto ${state.access?.subscriber
                ? `já aplicado. De ${money(pricing.fullPrice.cents)} por ${money(pricing.subscriberPrice.cents)}.`
                : `para assinantes da IA Audita. Com a assinatura, você paga ${money(pricing.subscriberPrice.cents)}.`}</p>
              <button type="button" class="primary-action" data-charge-action="continue-itau-service" ${state.busy || !pricing.checkoutAvailable ? "disabled" : ""}>${pricing.checkoutAvailable ? "Comprar relatório no cartão" : "Pagamento indisponível"}</button>
            </article>
            <article>
              <h3>Contratar um advogado da rede</h3>
              <strong class="charge-tier-price">${pricing.successFeePercent}% <small>somente se você receber</small></strong>
              <p>Um advogado credenciado pela IA Audita avalia o caso e, se for viável, entra com a ação e acompanha o processo.</p>
              <p>Você não precisa comprar o relatório nem pagar entrada.</p>
              <p class="charge-tier-discount">Honorários de ${pricing.successFeePercent}% sobre o que receber. Despesas autorizadas ficam a seu cargo.</p>
              <button type="button" class="primary-action" data-charge-action="continue-itau-success" ${state.busy || !handoff.ready ? "disabled" : ""}>Seguir com advogado</button>
              ${handoff.reason ? `<p role="status">${escapeChargeHtml(handoff.reason)}</p>` : ""}
            </article>
          </section>
          <details class="charge-inclusions">
            <summary>Como usar o relatório e o que a rede cobre</summary>
            <ul>
              <li><strong>Relatório Técnico de Auditoria Financeira.</strong> Mostra os lançamentos mês a mês, com juros, correção monetária, repetição do indébito e perdas e danos para revisão. A compra não inclui advogado nem cobrança sobre o resultado.</li>
              <li><strong>Revisão profissional.</strong> Apresente o relatório e os comprovantes a um advogado ou à Defensoria Pública para avaliar as medidas cabíveis.</li>
              <li><strong>Rede credenciada.</strong> Você pode ter de pagar despesas autorizadas, custas e sucumbência mesmo sem receber valores. Você pode ler a procuração e o contrato antes de assinar.</li>
            </ul>
          </details>
        <div class="charge-result-actions"><button type="button" class="secondary-action" data-charge-action="back-to-result" ${state.busy ? "disabled" : ""}>Voltar à simulação</button></div>
      </div>
    `;
  }

  async function purchaseItauService(mode) {
    if (state.busy || state.screen !== "paywall" || state.access?.entitled) return;
    const caseIds = state.caseBatches.map((item) => item.id).filter(Boolean);
    state.busy = true;
    state.error = "";
    render();
    try {
      const response = await fetch("/api/itau-refund/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          caseIds, mode,
          expectedAmountCents: mode === "fixed" ? fixedItauPrice() : 0,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (mode === "success") {
        if (!response.ok || !data.access?.entitled || data.access.mode !== mode) {
          throw new Error(data.message || "Não foi possível selecionar a modalidade de êxito. Tente novamente.");
        }
        state.access = data.access;
        startRecoveryFlow();
        return;
      }
      if (!response.ok || !data.url) throw new Error(data.message || "Não foi possível abrir o pagamento. Sua análise foi mantida. Tente novamente.");
      sessionStorage.setItem("audita:itau-checkout-cases", JSON.stringify({
        caseIds, documentAvailability: state.documentAvailability,
        authorizationAnswer: state.authorizationAnswer, selectedBrand: state.selectedBrand,
        brandHistoryAnswer: state.brandHistoryAnswer,
      }));
      window.location.assign(data.url);
    } catch (error) {
      state.error = error?.message || "Não foi possível abrir o pagamento.";
    } finally {
      state.busy = false;
      render();
    }
  }

  function renderLawyerKit() {
    const product = state.billingCatalog?.itauLawyerKit;
    const documents = state.lawyerKit.documents.length
      ? state.lawyerKit.documents
      : [
          { title: "Processo completo", available: true },
          { title: "Sentença", available: true },
          { title: "Homologação do acordo", available: true },
          { title: "Decisão de suspensão do processo", available: true },
        ];
    const entitled = Boolean(state.lawyerKit.access?.entitled);
    const selectedUf = entitled && !state.lawyerKit.access?.unlimited
      ? String(state.lawyerKit.access?.uf || "")
      : state.lawyerKit.uf;
    const price = Number(product?.price?.cents || 39999) / 100;
    stage.innerHTML = `
      <div class="charge-analysis-conversation compact">
        ${userMessage("Sou advogado(a).")}
        ${assistantMessage(`
          <p><strong>Kit profissional do caso Itaú</strong></p>
          <p>Acesse as peças judiciais reunidas para estudo do processo nº 5085307-63.2016.8.13.0024.</p>
        `, "IA AUDITA")}
      </div>
      <section class="charge-lawyer-kit" aria-labelledby="chargeLawyerKitTitle">
        <div class="charge-lawyer-kit-heading">
          <div>
            <p class="eyebrow">${state.lawyerKit.access?.unlimited ? 'Acesso sem cobrança' : 'Pagamento único'}</p>
            <h3 id="chargeLawyerKitTitle">Kit profissional Itaú</h3>
            <p>Material documental para consulta e apoio à análise jurídica.</p>
          </div>
          <strong>${formatChargeCurrency(price)}${state.lawyerKit.access?.unlimited ? '<small>Valor de referência · pagamento dispensado</small>' : ''}</strong>
        </div>
        ${entitled && !state.lawyerKit.access?.unlimited
          ? `<p class="charge-lawyer-kit-note">Estado das jurisprudências: <strong>${escapeChargeHtml(selectedUf || "não definido")}</strong></p>`
          : `<div class="charge-recovery-form-grid">
              <label class="wide"><span>Estado das jurisprudências</span><select id="lawyerKitUf" required ${state.lawyerKit.loading ? 'disabled' : ''}><option value="">Selecione</option>${RECOVERY_UFS.map((uf) => `<option value="${uf}" ${selectedUf === uf ? "selected" : ""}>${uf}</option>`).join("")}</select></label>
            </div>`}
        <ul class="charge-lawyer-kit-documents">
          ${documents.map((document) => `
            <li>
              <div>
                <strong>${escapeChargeHtml(document.title)}</strong>
                <small>${document.included === false ? "Não incluído" : "Documento incluído"}</small>
              </div>
              ${entitled && document.downloadUrl
                ? `<a class="secondary-action" href="${escapeChargeHtml(document.downloadUrl)}">Baixar PDF</a>`
                : `<span class="${document.available === false || document.included === false ? "pending" : "ready"}">${document.included === false ? "Não incluído" : document.available === false ? "Indisponível" : "Incluído"}</span>`}
            </li>
          `).join("")}
        </ul>
        <p class="charge-lawyer-kit-note">O processo completo foi otimizado para carregamento progressivo sem reduzir a resolução. O material não substitui a conferência das peças no processo oficial.</p>
        ${state.lawyerKit.checkoutStatus === "success" && entitled
          ? `<p class="charge-lawyer-kit-success" role="status">Pagamento confirmado. Seus documentos estão liberados.</p>`
          : ""}
        ${state.lawyerKit.checkoutStatus === "cancelled"
          ? `<p class="charge-paywall-demo" role="status">Compra cancelada. Nenhum pagamento foi concluído.</p>`
          : ""}
        ${state.lawyerKit.error
          ? `<p class="charge-analysis-error" role="alert">${escapeChargeHtml(state.lawyerKit.error)}</p>`
          : ""}
        <div class="charge-result-actions">
          <button type="button" class="secondary-action" data-charge-action="back-triage">Voltar</button>
          ${entitled
            ? ""
            : `<button type="button" class="primary-action" data-charge-action="purchase-lawyer-kit" ${state.lawyerKit.loading || !product?.checkoutAvailable || !selectedUf ? "disabled" : ""}>${state.lawyerKit.loading ? "Carregando..." : "Comprar kit"}</button>`}
        </div>
        ${!entitled && product && !product.checkoutAvailable
          ? `<p class="charge-paywall-demo" role="note">O checkout está temporariamente indisponível.</p>`
          : ""}
      </section>
    `;
  }

  async function loadLawyerKit() {
    state.lawyerKit.loading = true;
    state.lawyerKit.error = "";
    renderLawyerKit();
    try {
      const [catalogResponse, kitResponse] = await Promise.all([
        fetch("/api/billing/plans", { headers: { accept: "application/json" } }),
        fetch(`/api/itau-lawyer-kit?uf=${encodeURIComponent(state.lawyerKit.uf || '')}`, { headers: { accept: "application/json" } }),
      ]);
      const catalog = await catalogResponse.json().catch(() => ({}));
      const kit = await kitResponse.json().catch(() => ({}));
      if (!catalogResponse.ok || !kitResponse.ok) {
        throw new Error("Não foi possível carregar o kit agora.");
      }
      state.billingCatalog = catalog;
      state.lawyerKit.access = kit.access || { entitled: false, source: "none" };
      if (state.lawyerKit.access.uf) state.lawyerKit.uf = state.lawyerKit.access.uf;
      state.lawyerKit.documents = Array.isArray(kit.documents) ? kit.documents : [];
    } catch (error) {
      state.lawyerKit.error = error?.message || "Não foi possível carregar o kit agora.";
    } finally {
      state.lawyerKit.loading = false;
      renderLawyerKit();
    }
  }

  async function purchaseLawyerKit() {
    if (state.lawyerKit.loading) return;
    if (!RECOVERY_UFS.includes(state.lawyerKit.uf)) {
      state.lawyerKit.error = "Selecione o estado das jurisprudências.";
      renderLawyerKit();
      return;
    }
    state.lawyerKit.loading = true;
    state.lawyerKit.error = "";
    renderLawyerKit();
    try {
      const response = await fetch("/api/itau-lawyer-kit/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ requestId: crypto.randomUUID(), uf: state.lawyerKit.uf }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        document.querySelector("#loginButton")?.click();
        throw new Error("Entre na IA AUDITA para comprar o kit.");
      }
      if (!response.ok || !data.url) {
        throw new Error(data.message || "A compra ainda não está disponível.");
      }
      window.location.assign(data.url);
    } catch (error) {
      state.lawyerKit.error = error?.message || "Não foi possível iniciar a compra.";
      state.lawyerKit.loading = false;
      renderLawyerKit();
    }
  }

  function clearLawyerKitCheckoutQuery() {
    const url = new URL(window.location.href);
    url.searchParams.delete("lawyer_kit_checkout");
    url.searchParams.delete("session_id");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }

  async function resumeLawyerKitCheckout() {
    const checkoutStatus = new URLSearchParams(window.location.search).get("lawyer_kit_checkout");
    if (!checkoutStatus) return false;
    triageStarted = true;
    state.route = "lawyer";
    state.authorizationAnswer = "professional";
    state.screen = "lawyer-kit";
    state.lawyerKit.checkoutStatus = checkoutStatus;
    clearLawyerKitCheckoutQuery();
    await loadLawyerKit();
    return true;
  }

  function clearItauCheckoutQuery() {
    const url = new URL(window.location.href);
    url.searchParams.delete("itau_checkout");
    url.searchParams.delete("session_id");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }

  async function resumeItauCheckout() {
    const checkoutStatus = new URLSearchParams(window.location.search).get("itau_checkout");
    if (!checkoutStatus) return false;
    triageStarted = true;
    if (checkoutStatus === "cancelled") {
      sessionStorage.removeItem("audita:itau-checkout-cases");
      clearItauCheckoutQuery();
      state.error = "A contratação foi cancelada. Nenhum pagamento foi concluído.";
      state.screen = "triage";
      render();
      return true;
    }

    let saved = {};
    try {
      const parsed = JSON.parse(sessionStorage.getItem("audita:itau-checkout-cases") || "{}");
      saved = Array.isArray(parsed) ? { caseIds: parsed } : parsed;
    } catch {
      saved = {};
    }
    const caseIds = Array.isArray(saved.caseIds) ? saved.caseIds.map(String).filter(Boolean) : [];
    if (!caseIds.length) {
      state.error = "Não foi possível localizar o caso desta contratação. Retome a análise pelos documentos.";
      state.screen = "triage";
      render();
      return true;
    }

    Object.assign(state, {
      documentAvailability: String(saved.documentAvailability || ""),
      authorizationAnswer: String(saved.authorizationAnswer || ""),
      selectedBrand: String(saved.selectedBrand || ""),
      brandHistoryAnswer: String(saved.brandHistoryAnswer || ""),
      busy: true,
      screen: "analyzing",
      error: "",
    });
    render();

    try {
      let cases = [];
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const responses = await Promise.all(
          caseIds.map(async (caseId) => {
            const response = await fetch(`/api/itau-refund/cases/${encodeURIComponent(caseId)}`, {
              headers: { accept: "application/json" },
            });
            return { response, data: await response.json().catch(() => ({})) };
          }),
        );
        if (responses.every(({ response, data }) => response.ok && data.case)) {
          cases = responses.map(({ data }) => data.case);
          state.access = responses.find(({ data }) => data.access?.entitled)?.data.access;
          state.billingCatalog = responses[0].data.billing;
          break;
        }
        if (!responses.every(({ response }) => response.status === 402)) {
          throw new Error("Não foi possível reabrir a análise contratada.");
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }
      if (!cases.length) {
        throw new Error("O pagamento foi recebido pela Stripe, mas a liberação ainda está sendo confirmada. Atualize esta página em alguns instantes.");
      }
      state.caseBatches = cases;
      state.caseData = aggregateChargeCases(cases);
      if (!state.access?.entitled) throw new Error("Aguarde a confirmação do pagamento.");
      try {
        await loadCalculationIndices();
      } catch (error) {
        state.calculationWarning = error?.message || "Não foi possível atualizar a correção monetária.";
      }
      state.screen = "result";
      sessionStorage.removeItem("audita:itau-checkout-cases");
      clearItauCheckoutQuery();
    } catch (error) {
      state.screen = "triage";
      state.error = error?.message || "Não foi possível confirmar a contratação agora.";
    } finally {
      state.busy = false;
      render();
    }
    return true;
  }

  function aggregateChargeCases(cases = []) {
    const validCases = cases.filter(Boolean);
    const candidates = validCases.flatMap((caseData) =>
      (Array.isArray(caseData.candidates) ? caseData.candidates : []).map((candidate) => ({
        ...candidate,
        sourceCaseId: caseData.id,
        sourceFileName: caseData.document?.fileName || "",
      })),
    );
    const pending = candidates.some(
      (candidate) => !candidate.answer || candidate.answer === "pending",
    );
    const disputed = candidates.some((candidate) => candidate.answer === "not_recognized");
    const recognized = candidates.length > 0 && candidates.every(
      (candidate) => candidate.answer === "recognized",
    );
    const classification = !candidates.length
      ? "no_candidate_found"
      : pending
        ? "review_required"
        : disputed
          ? "possible_unauthorized"
          : recognized
            ? "recognized_charges"
            : "review_required";

    return {
      id: validCases[0]?.id || "",
      cases: validCases,
      candidates,
      document: {
        fileName: validCases.length > 1
          ? `${validCases.length} documentos analisados`
          : validCases[0]?.document?.fileName || "Documento analisado",
      },
      evaluation: { classification },
    };
  }

  function downloadChargePdf(blob, filename) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  async function requestCardReview(files, selected = [], pdf = false) {
    const owner = recoveryOwner;
    state.route = "card";
    const response = await fetch("/api/itau-refund/card-review", {
      method: "POST",
      body: buildCardReviewForm(files, selected, pdf),
    });
    if (response.status === 401) document.querySelector("#loginButton")?.click();
    if (!response.ok || (pdf && !response.headers.get("content-type")?.startsWith("application/pdf"))) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || "Não foi possível revisar o cartão. Confira os arquivos e tente de novo.");
    }
    const result = pdf ? await response.blob() : await response.json();
    if (owner !== recoveryOwner || state.route !== "card") return;
    if (pdf) return downloadChargePdf(result, "audita-cartao-com-faturas.pdf");
    state.cardReview = result;
    state.screen = "card-review";
  }

  async function submitCardReview(form, pdf) {
    if (state.busy || !state.cardReview || (pdf && !state.cardReview.canExport)) return;
    const selected = new FormData(form).getAll("fee");
    const controls = form.querySelectorAll("input:enabled, button:enabled");
    const message = form.querySelector("[data-card-status]");
    state.busy = true;
    controls.forEach(item => item.disabled = true);
    message.textContent = pdf ? "Preparando o PDF…" : "Recalculando os valores…";
    try {
      await requestCardReview(state.selectedFiles, selected, pdf);
      if (!form.isConnected) return;
      if (pdf) message.textContent = "PDF preparado.";
      else {
        stage.innerHTML = buildCardReviewMarkup(state.cardReview);
        stage.querySelector("[data-card-result]").focus();
      }
    } catch (error) {
      message.textContent = error.message || "Tente novamente.";
    } finally {
      state.busy = false;
      controls.forEach(item => item.disabled = false);
    }
  }

  async function downloadPaidReport(button) {
    if (button.disabled || !state.access?.entitled || state.access.mode !== "fixed") return;
    button.disabled = true;
    button.textContent = "Preparando relatório…";
    try {
      const priorError = stage.querySelector("[data-report-error]");
      if (priorError) priorError.textContent = "";
      const response = await fetch("/api/itau-refund/report.pdf", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/pdf" },
        body: JSON.stringify({ caseIds: state.caseBatches.map(item => item.id) }),
      });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) {
        throw new Error("itau_report_unavailable");
      }
      downloadChargePdf(await response.blob(), "relatorio-audita.pdf");
    } catch {
      const alert = stage.querySelector("[data-report-error]");
      if (alert) alert.textContent = "Não foi possível baixar o PDF. Tente novamente sem repetir o pagamento.";
    } finally {
      button.disabled = false;
      button.textContent = "Baixar relatório em PDF";
    }
  }

  function renderResult() {
    if (state.access?.entitled && state.access.mode === "fixed") {
      stage.innerHTML = `
        <section class="charge-result-summary" aria-label="Relatório disponível">
          <div class="charge-result-heading">
            <div>
              <p class="eyebrow">Pagamento confirmado</p>
              <h3 tabindex="-1">Seu relatório está disponível</h3>
              <p>Baixe o PDF com as cobranças e a memória de cálculo.</p>
            </div>
          </div>
          <section class="charge-audit-report">
            <footer>
              <h4>Como usar o relatório</h4>
              <p>Leve o PDF e os comprovantes ao seu advogado para avaliar os próximos passos.</p>
            </footer>
          </section>
          <div class="charge-result-actions">
            <button type="button" class="secondary-action" data-charge-action="new-document">Nova análise</button>
            <button type="button" class="primary-action" data-charge-action="download-paid-report">Baixar relatório em PDF</button>
            <p role="alert" data-report-error></p>
          </div>
        </section>`;
      return;
    }
    const calculation = currentCalculation();
    const tiers = itauServiceTiers();
    const selectedTier = calculation.itemCount ? selectedItauServiceTier(calculation) : null;
    const showOptions = selectedTier && !state.access?.entitled;
    const claimCents = Math.round(Number(calculation.estimatedClaimValue || 0) * 100);
    const minimumClaimCents = Math.min(...tiers.map((tier) => Number(tier.minimumClaimCents || 0)));
    const belowMinimum = Number.isFinite(minimumClaimCents) && claimCents < minimumClaimCents;
    const isPartialHistory = state.documentAvailability === "partial";
    const reportFooter = isPartialHistory
      ? "A estimativa considera apenas os documentos enviados. Os meses sem faturas ou extratos ficaram de fora."
      : "Esta apuração usa somente os lançamentos presentes nos documentos enviados e compatíveis com as cinco famílias analisadas.";

    stage.innerHTML = `
      <section class="charge-result-summary" aria-label="Resultado da simulação">
      <div class="charge-result-heading">
        <div>
          <p class="eyebrow">Simulação concluída</p>
          <h3 tabindex="-1">${selectedTier ? `Você pode ter entre <span class="charge-result-amount">${escapeChargeHtml(tierRangeLabel(selectedTier))}</span> para receber.` : belowMinimum ? "Esta simulação ficou abaixo da faixa atendida pela IA AUDITA." : "Esta simulação ficou fora das faixas atendidas automaticamente."}</h3>
          <p>${selectedTier ? "A simulação inclui a possível devolução em dobro, correção monetária, juros e uma estimativa de danos morais." : belowMinimum ? `No momento, atendemos casos a partir de ${escapeChargeHtml(formatChargeCurrency(minimumClaimCents / 100))}.` : "O contato com o time IA AUDITA será disponibilizado em breve."}</p>
        </div>
      </div>

      <section class="charge-audit-report" aria-label="Resumo da simulação">
        <footer>
          <h4>Sobre esta estimativa</h4>
          <p>${reportFooter} Essa faixa não garante que você receberá o valor. O relatório técnico detalha os cálculos para revisão.</p>
          ${state.calculationWarning ? `<p>${escapeChargeHtml(state.calculationWarning)}</p>` : ""}
        </footer>
      </section>

      <div class="charge-result-actions">
        ${selectedTier ? `<div class="charge-result-next"><strong>Próximo passo</strong><p>${showOptions ? "Compare as duas formas de seguir com o seu caso." : "Confira seus documentos antes de prosseguir."}</p></div>` : ""}
        <button type="button" class="secondary-action" data-charge-action="new-document">Revisar documentos</button>
        ${showOptions ? '<button type="button" class="primary-action" data-charge-action="view-itau-options">Ver opções de contratação</button>' : selectedTier ? documentationActionMarkup() : ""}
      </div>
      </section>
    `;
  }

  function formatRecoveryCpf(value) {
    const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }

  function formatRecoveryPhone(value) {
    const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 2) return digits ? `(${digits}` : "";
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }

  function formatRecoveryPostalCode(value) {
    const digits = String(value || "").replace(/\D/g, "").slice(0, 8);
    return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  }

  function normalizeRecoveryText(value) {
    return String(value || "").normalize("NFC").replace(/\s+/g, " ").trim();
  }

  function recoveryUfOptions(selectedUf = "") {
    return RECOVERY_UFS.map(
      (uf) => `<option value="${uf}" ${selectedUf === uf ? "selected" : ""}>${uf}</option>`,
    ).join("");
  }

  function recoveryReportFormMarkup() {
    const card = state.route === "card";
    const claimant = state.recovery.claimant || {};
    const attachments = state.recovery.attachments || {};
    const powerOfAttorneyAcceptance = state.recovery.powerOfAttorneyAcceptance || {};
    const calculatedValues = state.recovery.handoff?.suggestion?.values || {};
    const historicalDocumentsAvailable =
      claimant.historicalDocumentsAvailable ||
      state.recovery.handoff?.caseData?.answers?.historicalDocumentsAvailable ||
      "";
    const reportButtonLabel = "Concluir e encaminhar ao advogado";
    const fixed = state.access?.mode === "fixed";
    const contractQuery = fixed ? `?mode=fixed&amp;priceCents=${Number(state.access.paidCents)}`
      : "?mode=success";
    return `
      <form class="charge-recovery-form" id="chargeRecoveryForm" novalidate aria-busy="${state.recovery.busy}">
        ${state.recovery.error ? `<p class="charge-recovery-form-error" role="alert">${escapeChargeHtml(state.recovery.error)}</p>` : ""}
        <div class="charge-recovery-form-heading">
          <div>
            <p class="eyebrow">Relatório Técnico de Auditoria</p>
            <h3>Vamos concluir sua solicitação</h3>
          </div>
          <span data-recovery-step-status role="status" aria-live="polite">Etapa 1 de 4 · Documentos</span>
        </div>
        <p class="charge-recovery-form-intro">Revise as informações do titular. Os campos opcionais estão identificados.</p>

        <div class="charge-recovery-form-error" data-recovery-errors role="alert" tabindex="-1" hidden></div>
        <fieldset data-recovery-step="0"><legend tabindex="-1">1. Documentos</legend>
        <p class="charge-recovery-form-intro">Anexe a identidade e o comprovante de residência. Ao escolher a leitura por IA, você envia os dois arquivos para preencher o cadastro. Confira os dados antes de assinar.</p>
        <div class="charge-recovery-form-grid">
          <label class="charge-recovery-file-drop" data-recovery-file-drop>
            <span class="charge-recovery-upload-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="26" height="22" rx="3"/><circle cx="11" cy="13" r="3"/><path d="M6 22c0-5 10-5 10 0M21 11h4m-4 5h4m-4 5h3"/></svg></span>
            <span class="charge-recovery-upload-title">Documento de identidade <small class="charge-required-badge">Obrigatório</small></span>
            <small class="charge-recovery-upload-help">Envie uma cópia legível do seu RG ou CNH.</small>
            <input type="file" name="identityDocument" aria-label="Anexar documento de identidade (obrigatório)" aria-required="true" ${attachments.identityDocument?.size > 0 ? "" : "required"} />
            <span class="charge-recovery-file-button"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/></svg>Selecionar arquivo</span>
            <small class="charge-recovery-drop-hint">ou arraste e solte o arquivo nesta área</small>
            <small class="charge-recovery-upload-limit">Até 12 MB por arquivo</small>
            <span data-recovery-file-names aria-live="polite">${escapeChargeHtml(attachments.identityDocument?.name || "")}</span>
          </label>
          <label class="charge-recovery-file-drop" data-recovery-file-drop>
            <span class="charge-recovery-upload-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3 15 13-11 13 11M6 13v15h20V13M13 28V18h6v10"/></svg></span>
            <span class="charge-recovery-upload-title">Comprovante de residência <small class="charge-required-badge">Obrigatório</small></span>
            <small class="charge-recovery-upload-help">Envie uma conta ou documento com seu endereço.</small>
            <input type="file" name="proofOfResidence" aria-label="Anexar comprovante de residência (obrigatório)" aria-required="true" ${attachments.proofOfResidence?.size > 0 ? "" : "required"} />
            <span class="charge-recovery-file-button"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/></svg>Selecionar arquivo</span>
            <small class="charge-recovery-drop-hint">ou arraste e solte o arquivo nesta área</small>
            <small class="charge-recovery-upload-limit">Até 12 MB por arquivo</small>
            <span data-recovery-file-names aria-live="polite">${escapeChargeHtml(attachments.proofOfResidence?.name || "")}</span>
          </label>
        </div>
        <p class="charge-recovery-form-intro">A IA lê PDF, JPG ou PNG. Para outros formatos, escolha o preenchimento manual. Os anexos serão mantidos até o envio.</p>
        </fieldset>
        <fieldset data-recovery-step="1" hidden><legend tabindex="-1">2. Seus dados</legend>
        <p class="charge-recovery-form-intro" data-recovery-result role="status"></p>
        <div class="charge-recovery-form-grid">
          <label class="wide"><span>Nome completo</span><input name="fullName" required maxlength="160" autocomplete="name" value="${escapeChargeHtml(claimant.fullName || "")}" /></label>
          <label><span>CPF</span><input name="document" required pattern="[0-9]{3}\\.[0-9]{3}\\.[0-9]{3}-[0-9]{2}" inputmode="numeric" maxlength="14" autocomplete="off" data-recovery-mask="cpf" placeholder="000.000.000-00" value="${escapeChargeHtml(formatRecoveryCpf(claimant.document || ""))}" /></label>
          <label><span>RG</span><input name="rg" required maxlength="40" autocomplete="off" value="${escapeChargeHtml(claimant.rg || "")}" /></label>
          <label><span>Nacionalidade</span><select name="nationality" required><option value="">Selecione</option><option value="Brasileiro(a)" ${String(claimant.nationality || "").toLowerCase().startsWith("brasileir") ? "selected" : ""}>Brasileiro(a)</option><option value="Estrangeiro(a)" ${String(claimant.nationality || "").toLowerCase().startsWith("estrangeir") ? "selected" : ""}>Estrangeiro(a)</option></select></label>
          <label><span>Estado civil</span><select name="maritalStatus" required><option value="">Selecione</option>${["Solteiro(a)", "Casado(a)", "Divorciado(a)", "Viúvo(a)", "Separado(a)", "União estável"].map((value) => `<option value="${value}" ${String(claimant.maritalStatus || "").toLowerCase().startsWith(value.replace("(a)", "").slice(0, 5).toLowerCase()) ? "selected" : ""}>${value}</option>`).join("")}</select></label>
          <label><span>Profissão</span><input name="profession" required maxlength="120" autocomplete="organization-title" value="${escapeChargeHtml(claimant.profession || "")}" /></label>
          <label><span>E-mail</span><input name="email" required type="email" maxlength="160" autocomplete="email" value="${escapeChargeHtml(claimant.email || "")}" /></label>
          <label><span>Telefone</span><input name="phone" required pattern="\\([0-9]{2}\\) [0-9]{4,5}-[0-9]{4}" inputmode="tel" maxlength="15" autocomplete="tel" data-recovery-mask="phone" placeholder="(00) 00000-0000" value="${escapeChargeHtml(formatRecoveryPhone(claimant.phone || ""))}" /></label>
          ${card ? "" : `<label><span>Agência Itaú <small>opcional</small></span><input name="bankAgency" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="Ex.: 1234" value="${escapeChargeHtml(claimant.bankAgency || "")}" /></label>`}
          ${payoutFields(claimant, escapeChargeHtml)}
        </div>

        </fieldset>
        <fieldset data-recovery-step="2" hidden><legend tabindex="-1">3. Seu endereço</legend>
        <p class="charge-recovery-form-intro">Confira o endereço do comprovante e complete o que faltar. Você também pode buscar pelo CEP.</p>
        <div class="charge-recovery-form-grid">
          <label><span>CEP</span><input name="postalCode" required pattern="[0-9]{5}-[0-9]{3}" inputmode="numeric" maxlength="9" autocomplete="postal-code" data-recovery-mask="postalCode" aria-describedby="chargePostalStatus" placeholder="00000-000" value="${escapeChargeHtml(formatRecoveryPostalCode(claimant.postalCode || ""))}" /><small id="chargePostalStatus" data-postal-status role="status" aria-live="polite">Digite os 8 dígitos do CEP para buscar o endereço.</small></label>
          <label><span>Bairro</span><input name="district" required maxlength="80" autocomplete="address-level3" value="${escapeChargeHtml(claimant.district || "")}" /></label>
          <label class="wide"><span>Logradouro</span><input name="street" required maxlength="160" autocomplete="address-line1" value="${escapeChargeHtml(claimant.street || "")}" /></label>
          <label><span>Número</span><input name="addressNumber" required maxlength="20" autocomplete="address-line2" value="${escapeChargeHtml(claimant.addressNumber || "")}" /></label>
          <label><span>Complemento <small>opcional</small></span><input name="addressComplement" maxlength="80" autocomplete="address-line3" value="${escapeChargeHtml(claimant.addressComplement || "")}" /></label>
          <label><span>UF do seu endereço</span><select name="uf" required><option value="">Selecione</option>${recoveryUfOptions(String(claimant.uf || "").toUpperCase())}</select></label>
          <label><span>Cidade</span><input name="city" required maxlength="100" autocomplete="address-level2" value="${escapeChargeHtml(claimant.city || "")}" /></label>
          ${dfCourtField(claimant)}
        </div>

        </fieldset>
        <fieldset data-recovery-step="3" hidden><legend tabindex="-1">4. Assinatura eletrônica</legend>
        <div class="charge-power-of-attorney">
          <strong>Procuração e contrato</strong>
          ${fixed ? `<p><strong>Preço fixo de ${escapeChargeHtml(formatChargeCurrency(state.access.paidCents / 100))}, sem percentual sobre o resultado.</strong></p>`
            : `<p><strong>${successNotice}</strong></p><p>${payoutNotice}</p>`}
          <p><a href="${fixed ? "/assets/documents/procuracao-ad-judicia-et-extra.pdf" : "/api/jec/power-of-attorney/preview"}" target="_blank" rel="noopener noreferrer">Ler a procuração</a> e <a href="/api/jec/legal-services-contract/preview${contractQuery}" target="_blank" rel="noopener noreferrer">ler o contrato</a>. Seus dados serão preenchidos automaticamente. Cada documento terá um PDF separado.</p>
          <label class="jec-confirmation">
            <input type="checkbox" name="powerOfAttorneyAccepted" ${powerOfAttorneyAcceptance.accepted ? "checked" : ""} />
            <span>Declaro que li e aceito integralmente a Procuração Ad Judicia et Extra e o Contrato de Prestação de Serviços Advocatícios com Honorários ${fixed ? "Fixos" : "de Êxito"}, e que a digitação do meu nome completo representa minha assinatura eletrônica e manifestação de vontade.</span>
          </label>
          <div class="charge-recovery-form-grid">          <label class="wide"><span>Nome completo — assinatura eletrônica</span><input name="powerOfAttorneySignerName" required maxlength="160" autocomplete="off" value="${escapeChargeHtml(powerOfAttorneyAcceptance.signerName || "")}" /></label>
          </div>
          <p>Digite o mesmo nome do titular informado no cadastro. Não é necessário desenhar sua assinatura.</p>
        </div>
        </fieldset>

        ${card ? "" : `<input type="hidden" name="historicalDocumentsAvailable" value="${escapeChargeHtml(historicalDocumentsAvailable)}" />
        <input type="hidden" name="doubleRefundAmount" value="${escapeChargeHtml(calculatedValues.doubleRefundAmount ?? claimant.doubleRefundAmount ?? "")}" />
        <input type="hidden" name="caseValue" value="${escapeChargeHtml(calculatedValues.caseValue ?? claimant.caseValue ?? "")}" />
        <input type="hidden" name="lostProfitsAmount" value="${escapeChargeHtml(calculatedValues.lostProfitsAmount ?? claimant.lostProfitsAmount ?? "")}" />
        <input type="hidden" name="moralDamagesAmount" value="${escapeChargeHtml(calculatedValues.moralDamagesAmount ?? claimant.moralDamagesAmount ?? "")}" />`}


        <div class="charge-recovery-form-actions">
          <button type="button" class="secondary-action" data-charge-action="back-to-result">Voltar à análise</button>
          <button type="button" class="secondary-action" data-recovery-previous hidden>Etapa anterior</button>
          <button type="button" class="secondary-action" data-recovery-manual>Preencher manualmente</button>
          <button type="button" class="primary-action" data-recovery-next>Ler com IA e continuar →</button>
          <button type="submit" class="primary-action" data-recovery-submit="prepare" hidden ${state.recovery.busy ? "disabled" : ""}>${state.recovery.busy ? "Processando..." : reportButtonLabel}</button>
        </div>
      </form>
    `;
  }

  function renderRecoveryReport() {
    const previous = stage.querySelector('#chargeRecoveryForm');
    if (previous) captureRecoveryDraft(previous);
    if (state.recovery.loading) {
      stage.innerHTML = '<p role="status">Carregando o cadastro do titular…</p>';
      return;
    }
    if (state.recovery.busy) {
      stage.innerHTML = `
        <dialog class="app-boot charge-recovery-loading" aria-label="Processando solicitação" aria-busy="true">
          <img src="assets/audita-logo-original.png" alt="" />
          <div role="status" aria-live="polite">
            <strong>Processando solicitação…</strong>
            <span>Estamos preparando seus documentos. Aguarde um instante.</span>
          </div>
          <i aria-hidden="true"></i>
        </dialog>
      `;
      const loading = stage.querySelector('.charge-recovery-loading');
      loading.addEventListener('cancel', event => event.preventDefault());
      loading.showModal();
      return;
    }
    stage.innerHTML = `
      <div class="charge-analysis-conversation charge-recovery-conversation compact">
        ${assistantMessage(`
          <p><strong>Falta pouco para encaminhar sua solicitação.</strong></p>
          <p>${state.route === "card" ? "As faturas selecionadas serão enviadas com a documentação do titular. Confira o cadastro e os termos da contratação antes de assinar." : "Comece pelos documentos do titular. A IA organizará a apresentação dos fatos com base na análise já realizada, sem novas perguntas."}</p>
        `, "IA AUDITA · Relatório")}
      </div>
      ${recoveryReportFormMarkup()}
    `;
    const form = stage.querySelector('#chargeRecoveryForm');
    if (state.recovery.prefill) showRegistration(form, state.recovery);
    recoveryStep(form, state.recovery.formStep, false);
    if (state.recovery.prepared?.missingFields?.length) {
      const errors = Object.fromEntries(state.recovery.prepared.missingFields.map(name => [name, `Confira ${RECOVERY_FIELD_LABELS[name] || 'os dados da análise'}.`]));
      showRecoveryFieldErrors(form, errors);
    }
  }

  function renderRecoveryGuide() {
    stage.innerHTML = buildChargeCompletionMarkup(state.recovery.job, state.route === "card");
  }

  function renderRecovery() {
    if (state.recovery.phase === "guide") renderRecoveryGuide();
    else if (state.recovery.phase === "report") renderRecoveryReport();
    else renderRecoveryReport();
  }

  function readRecoveryClaimant(form) {
    const data = new FormData(form);
    return {
      uf: String(data.get("uf") || "").trim().toUpperCase(),
      city: normalizeRecoveryText(data.get("city")),
      fullName: normalizeRecoveryText(data.get("fullName")),
      document: String(data.get("document") || "").replace(/\D/g, "").slice(0, 11),
      rg: normalizeRecoveryText(data.get("rg")).toLocaleUpperCase("pt-BR"),
      nationality: normalizeRecoveryText(data.get("nationality")),
      maritalStatus: normalizeRecoveryText(data.get("maritalStatus")),
      profession: normalizeRecoveryText(data.get("profession")),
      email: normalizeRecoveryText(data.get("email")).toLocaleLowerCase("pt-BR"),
      phone: String(data.get("phone") || "").replace(/\D/g, "").slice(0, 11),
      bankAgency: normalizeRecoveryText(data.get("bankAgency")),
      ...readPayout(data),
      postalCode: String(data.get("postalCode") || "").replace(/\D/g, "").slice(0, 8),
      street: normalizeRecoveryText(data.get("street")),
      addressNumber: normalizeRecoveryText(data.get("addressNumber")),
      addressComplement: normalizeRecoveryText(data.get("addressComplement")),
      district: normalizeRecoveryText(data.get("district")),
      judicialDistrict: normalizeRecoveryText(data.get("judicialDistrict")),
      ...(state.route === "card" ? {} : {
        historicalDocumentsAvailable: String(data.get("historicalDocumentsAvailable") || "").trim(),
        doubleRefundAmount: String(data.get("doubleRefundAmount") || "").trim(),
        lostProfitsAmount: String(data.get("lostProfitsAmount") || "").trim(),
        moralDamagesAmount: String(data.get("moralDamagesAmount") || "").trim(),
        caseValue: String(data.get("caseValue") || "").trim(),
      }),
    };
  }

  function clearRecoverySignature(form) {
    form.elements.powerOfAttorneyAccepted.checked = false;
    form.elements.powerOfAttorneySignerName.value = '';
  }

  function showRegistration(form, recovery) {
    const {fields,message} = recovery.prefill;
    const result = form.querySelector('[data-recovery-result]');
    result.textContent = message;
    if (!Object.keys(fields).length) return;
    form.dataset.read = 'true';
    if (fields.postalCode && form.elements.postalCode.value === fields.postalCode) {
      form.querySelector('[data-postal-status]').textContent = 'Confira o CEP e o endereço do comprovante.';
    }
    for (const [name, value] of Object.entries(fields)) {
      const field = form.elements.namedItem(name);
      if (!field || !value || !field.closest('[data-recovery-step="1"],[data-recovery-step="2"]')) continue;
      const label = field.closest('label');
      if (field.value === value) {
        if (recovery.autofilled?.[name]) {
          const note = document.createElement('small');
          note.className = 'registration-source';
          note.textContent = 'Lido do documento';
          label.querySelector('span').append(note);
        }
      } else {
        const accept = document.createElement('button');
        accept.type = 'button';
        accept.className = 'registration-suggestion';
        accept.textContent = 'Usar dado do documento · ' + value;
        accept.addEventListener('click', () => {
          field.value = value;
          recovery.autofilled[name] = value;
          updateDfCourt(form, name);
          clearRecoverySignature(form);
          captureRecoveryDraft(form);
          accept.remove();
          field.focus();
          if (field.hasAttribute('aria-invalid')) validateRecoveryForm(form, false, false);
        });
        const group = document.createElement('div');
        group.className = 'registration-choice';
        label.before(group);
        group.append(label,accept);
      }
    }
    if (form.querySelector('.registration-suggestion')) {
      result.textContent += ' Mantivemos seus dados anteriores onde houve diferença. Você pode escolher o valor do documento.';
    }
  }

  async function readRegistration(form) {
    const recovery = state.recovery;
    if (recovery.reading || recovery.busy) return;
    const attachments = readRecoveryPdfAttachments(form);
    recovery.attachments = attachments;
    const data = new FormData();
    const {caseIds,contractMode} = recoveryPayload();
    data.append('payload',JSON.stringify({caseIds,contractMode}));
    for (const name of ['identityDocument','proofOfResidence']) data.append(name,attachments[name]);
    const next = form.querySelector('[data-recovery-next]');
    const controls = form.querySelectorAll('button,input[type="file"]');
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),55000);
    recovery.reading = controller;
    form.setAttribute('aria-busy','true');
    next.textContent = 'Lendo documentos…';
    form.querySelector('[data-recovery-step-status]').textContent = 'Lendo identidade e comprovante…';
    controls.forEach(el=>{ el.disabled=true; });
    const fields = {};
    let message = 'Não foi possível ler os documentos. Os arquivos estão anexados. Volte para tentar de novo ou complete o cadastro manualmente.';
    try {
      const response = await fetch('/api/itau-refund/registration',{method:'POST',body:data,signal:controller.signal});
      if (response.ok) {
        const { fields: values } = await response.json();
        for (const name of ['fullName','document','rg','nationality','maritalStatus','profession','postalCode','street','addressNumber','addressComplement','district','city','uf']) {
          const value = values?.[name];
          if (typeof value !== 'string' || !value.trim()) continue;
          const field = form.elements.namedItem(name);
          if (field.options && !Array.from(field.options).some(option=>option.value===value)) continue;
          fields[name] = name==='document' ? formatRecoveryCpf(value) : name==='postalCode' ? formatRecoveryPostalCode(value) : value;
        }
        const identity = fields.fullName && fields.document;
        const address = fields.street && fields.city && fields.uf && fields.postalCode;
        message = identity && address
          ? 'Confira os dados da identidade e do comprovante. Complete os campos em branco.'
          : !Object.keys(fields).length
            ? 'Não encontramos dados legíveis. Volte e tente fotos mais nítidas ou preencha os campos manualmente.'
            : 'Leitura parcial. Confira ' + (!identity && !address ? 'a identidade e o endereço' : !identity ? 'o nome e o CPF' : 'o endereço') + ' e complete os campos em branco.';
      } else if (response.status === 401 || response.status === 403) {
        message = 'Não foi possível confirmar o acesso à análise. Entre novamente e reabra a análise para ler os documentos.';
      } else if (response.status === 422 || response.status === 413) {
        message = 'Confira os dois anexos. Para a leitura, use PDF, JPG ou PNG de até 12 MB por arquivo.';
      }
    } catch {
      // A revisão manual continua disponível quando a leitura não responde.
    } finally {
      clearTimeout(timeout);
      delete recovery.reading;
    }
    if (state.recovery !== recovery || !form.isConnected) return;
    controls.forEach(el=>{ el.disabled=false; });
    form.setAttribute('aria-busy','false');
    recovery.prefill = {fields,message};
    recovery.autofilled = {};
    if (Object.keys(fields).length) clearRecoverySignature(form);
    for (const [name,value] of Object.entries(fields)) {
      const field = form.elements.namedItem(name);
      if (!field.value.trim()) {
        field.value = value;
        recovery.autofilled[name] = value;
      }
    }
    updateDfCourt(form);
    showRegistration(form,recovery);
    recoveryStep(form,1);
    captureRecoveryDraft(form);
  }

  function recoveryPayload(claimant = state.recovery.claimant) {
    const caseData = state.recovery.handoff?.caseData || {};
    return {
      caseData,
      caseIds: state.caseBatches.map(item => item.id),
      contractMode: state.access?.mode || state.access?.source,
      contractVersion: successVersion,
      claimant,
      uf: claimant?.uf || "",
      city: claimant?.city || "",
      powerOfAttorneyAcceptance: state.recovery.powerOfAttorneyAcceptance,
    };
  }

  function recoveryApiError(data = {}, fallback = "Não foi possível concluir esta etapa.") {
    if (Array.isArray(data.missingFields) && data.missingFields.length) {
      return `Revise: ${data.missingFields
        .map((field) => RECOVERY_FIELD_LABELS[field] || field)
        .join(", ")}.`;
    }
    return data.message || fallback;
  }

  function readRecoveryPdfAttachments(form) {
    const data = new FormData(form);
    const previous = state.recovery.attachments || {};
    const readPdf = (field, label) => {
      const selected = data.get(field);
      const file = selected?.size ? selected : previous[field];
      if (!file?.size || typeof file.arrayBuffer !== "function") {
        throw new Error(`Envie ${label} para continuar.`);
      }
      if (file.size > 12 * 1024 * 1024) throw new Error(`${label} deve ter no máximo 12 MB.`);
      return file;
    };
    const attachments = {
      identityDocument: readPdf("identityDocument", "o documento de identidade"),
      proofOfResidence: readPdf("proofOfResidence", "o comprovante de residência"),
    };
    const sources = data.getAll("sourceDocuments").filter(file => file?.size);
    attachments.sourceDocuments = sources.length ? sources : previous.sourceDocuments || state.selectedFiles || [];
    return attachments;
  }

  function validateRecoveryPowerOfAttorneyAcceptance(claimant, acceptance) {
    const comparableName = (value) => normalizeRecoveryText(value)
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase("pt-BR");
    if (!acceptance.accepted || !acceptance.signerName) {
      throw new Error("Aceite a procuração e o contrato e digite seu nome completo para continuar.");
    }
    if (comparableName(acceptance.signerName) !== comparableName(claimant.fullName)) {
      throw new Error("O nome digitado na assinatura deve ser igual ao nome completo informado acima.");
    }
  }

  function captureRecoveryDraft(form) {
    state.recovery.claimant = readRecoveryClaimant(form);
    state.recovery.formStep = Number(form.dataset.step) || 0;
    state.recovery.powerOfAttorneyAcceptance = {
      accepted: Boolean(form.elements.powerOfAttorneyAccepted?.checked),
      signerName: normalizeRecoveryText(form.elements.powerOfAttorneySignerName?.value),
    };
    const saved = state.recovery.attachments ||= {};
    for (const name of ['identityDocument', 'proofOfResidence']) {
      const file = form.elements[name]?.files?.[0];
      if (file?.size && file.size <= 12 * 1024 * 1024) saved[name] = file;
    }
  }

  async function prepareRecoveryReport(form) {
    if (state.recovery.busy) return;
    state.recovery.formStep = Number(form.dataset.step) || 0;
    captureRecoveryDraft(form);
    const claimant = state.recovery.claimant;
    const powerOfAttorneyAcceptance = {
      accepted: Boolean(form.elements.powerOfAttorneyAccepted?.checked),
      signerName: normalizeRecoveryText(form.elements.powerOfAttorneySignerName?.value),
    };
    state.recovery.powerOfAttorneyAcceptance = powerOfAttorneyAcceptance;
    if (!validateRecoveryForm(form)) return;
    let attachments;
    try {
      attachments = readRecoveryPdfAttachments(form);
      validateRecoveryPowerOfAttorneyAcceptance(claimant, powerOfAttorneyAcceptance);
    } catch (error) {
      state.recovery.error = error?.message || "Revise os documentos e a assinatura eletrônica.";
      renderRecoveryReport();
      return;
    }
    state.recovery.claimant = claimant;
    state.recovery.attachments = attachments;
    state.recovery.busy = true;
    state.recovery.error = "";
    state.recovery.prepared = null;
    render();

    const recovery = state.recovery;
    let shouldGenerate = false;
    try {
      const response = await fetch("/api/jec/petitions/prepare", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(recoveryPayload(claimant)),
      });
      const data = await response.json().catch(() => ({}));
      if (state.recovery !== recovery) return;
      if (response.status === 401) {
        document.querySelector("#loginButton")?.click();
        throw new Error("Entre na IA AUDITA para preparar o Relatório Técnico.");
      }
      if (!response.ok || !data.prepared) {
        if (Array.isArray(data.missingFields)) state.recovery.prepared = { missingFields: data.missingFields };
        throw new Error(recoveryApiError(data, "Não foi possível preparar o relatório agora."));
      }
      state.recovery.prepared = data.prepared;
      state.recovery.error = data.prepared.ready
        ? ""
        : recoveryApiError(data.prepared, "Revise os campos indicados.");
      state.recovery.phase = "report";
      shouldGenerate = data.prepared.ready;
    } catch (error) {
      if (state.recovery === recovery) state.recovery.error = error?.message || "Falha ao preparar o Relatório Técnico.";
    } finally {
      if (state.recovery === recovery) state.recovery.busy = false;
    }
    if (state.recovery !== recovery) return;
    if (shouldGenerate) await downloadRecoveryReport(claimant, attachments);
    else render();
  }

  async function downloadRecoveryReport(
    claimant = state.recovery.claimant,
    attachments = state.recovery.attachments,
  ) {
    if (state.recovery.busy || !state.recovery.prepared?.ready || !attachments) return;
    const recovery = state.recovery;
    state.recovery.busy = true;
    state.recovery.error = "";
    render();

    try {
      const payload = {
        ...recoveryPayload(claimant),
        reviewConfirmed: true,
      };
      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      formData.append("identityDocument", attachments.identityDocument);
      formData.append("proofOfResidence", attachments.proofOfResidence);
      for (const file of attachments.sourceDocuments || []) formData.append("sourceDocuments", file);
      const response = await fetch("/api/jec/petitions/submit", {
        method: "POST",
        headers: { accept: "application/json" },
        body: formData,
      });
      if (response.status === 401) {
        document.querySelector("#loginButton")?.click();
        throw new Error("Entre na IA AUDITA para gerar o Relatório Técnico.");
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(recoveryApiError(data, "Não foi possível gerar o PDF agora."));
      }
      const result = await response.json();
      if (state.recovery !== recovery) return;
      if (!result.job?.id) throw new Error("A solicitação não foi confirmada. Tente novamente.");
      state.recovery.job = result.job;
      state.recovery.pdfGeneratedAt = new Date().toISOString();
      state.recovery.guideUf = claimant.uf || state.recovery.guideUf || "";
      state.recovery.phase = "guide";
    } catch (error) {
      if (state.recovery === recovery) {
        state.recovery.error = error?.message || "Falha ao gerar o Relatório Técnico.";
        state.recovery.phase = "report";
      }
    } finally {
      if (state.recovery === recovery) { state.recovery.busy = false; render(); }
    }
  }

  function renderEnded() {
    stage.innerHTML = `
      <div class="charge-analysis-finish">
        <span class="charge-analysis-mark" aria-hidden="true">
          <img src="assets/audita-logo-original.png" alt="" />
        </span>
        <p class="eyebrow">Triagem encerrada</p>
        <h3>Este fluxo é específico para cartões Itaú, Itaucard e possíveis marcas parceiras.</h3>
        <p>Como você informou que nunca teve nenhum dos cartões apresentados, é pouco provável que a hipótese investigada neste fluxo explique cobranças indevidas nas suas faturas.</p>
        <p>Para cartões do Mercado Pago e de outros bancos, envie as faturas de um cartão por vez.</p>
        <button type="button" class="primary-action" data-charge-action="card-upload">Analisar outros bancos</button>
        <button type="button" class="secondary-action" data-charge-action="restart">Revisar minha resposta</button>
      </div>
    `;
  }

  function render() {
    syncProgress();
    if (state.screen !== "triage") messageSequenceId += 1;
    if (state.screen === "brands") renderBrands();
    else if (state.screen === "documents") renderDocumentAvailability();
    else if (state.screen === "no-documents") renderNoDocuments();
    else if (state.screen === "upload") renderUpload();
    else if (state.screen === "analyzing") renderAnalyzing();
    else if (state.screen === "card-review") stage.innerHTML = buildCardReviewMarkup(state.cardReview);
    else if (state.screen === "paywall") renderPaywall();
    else if (state.screen === "lawyer-kit") renderLawyerKit();
    else if (state.screen === "result") renderResult();
    else if (state.screen === "recovery") renderRecovery();
    else if (state.screen === "ended") renderEnded();
    else if (triageStarted) renderTriage();
    else stage.innerHTML = '<div class="charge-analysis-conversation" data-charge-conversation></div>';
    syncFloatingAssistantAvatar();
    if (!state.busy && ["result", "paywall", "card-review"].includes(state.screen)) {
      stage.querySelector('h3[tabindex="-1"]')?.focus({ preventScroll: true });
    }
    if (state.screen !== "recovery") scrollLatestMessage(stage.querySelector(".charge-analysis-conversation"));
    setError(state.error);
  }

  function startTriageWhenOpened() {
    if (document.body.dataset.activePage !== "analise-cobrancas") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("bandeiras") === "1") {
      url.searchParams.delete("bandeiras");
      window.history.replaceState(window.history.state, "", url);
      state.route = "consumer";
      state.authorizationAnswer = "uncertain";
      state.screen = "brands";
      render();
      return;
    }
    if (triageStarted || state.screen !== "triage") {
      scrollLatestMessage(stage.querySelector(".charge-analysis-conversation"));
      return;
    }
    triageStarted = true;
    render();
  }

  function inferDocumentType(file) {
    if (file?.type) return file.type;
    const extension = String(file?.name || "").toLocaleLowerCase("pt-BR").split(".").pop();
    return {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      csv: "text/csv",
      txt: "text/plain",
    }[extension] || "application/octet-stream";
  }

  async function analyzeDocuments() {
    const files = state.selectedFiles.length
      ? state.selectedFiles
      : state.selectedFile
        ? [state.selectedFile]
        : [];
    if (!files.length || state.busy) return;
    const owner = recoveryOwner;
    state.busy = true;
    state.error = "";
    state.screen = "analyzing";
    render();

    try {
      if (state.route === "card") return await requestCardReview(files,state.cardSelections);
      const analyzedCases = [];
      for (const file of files) {
        const params = new URLSearchParams({ filename: file.name });
        const response = await fetch(`/api/itau-refund/analyze?${params.toString()}`, {
          method: "POST",
          headers: {
            "content-type": inferDocumentType(file),
            accept: "application/json",
          },
          body: file,
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
          state.screen = "upload";
          document.querySelector("#loginButton")?.click();
          throw new Error("Entre na IA AUDITA para analisar os documentos.");
        }
        if (owner !== recoveryOwner) return;
        if (data.cardReviewRequired) return await requestCardReview(files);
        if (!response.ok) {
          const messages = {
            document_too_large: `${file.name} excede o limite de 12 MB.`,
            unsupported_document_type: `${file.name} não está em um formato aceito.`,
            empty_document: `${file.name} está vazio.`,
          };
          throw new Error(messages[data.error] || data.message || `Não foi possível analisar ${file.name}.`);
        }
        if (data.case) analyzedCases.push(data.case);
        if (data.access) state.access = data.access;
        if (data.billing) state.billingCatalog = data.billing;
      }
      state.caseBatches = analyzedCases;
      state.caseData = aggregateChargeCases(analyzedCases);
      resetDirectedSearch();
      state.busy = false;
      await openCalculation();
    } catch (error) {
      if (owner !== recoveryOwner) return;
      state.screen = "upload";
      state.error = error?.message || "Falha ao analisar o documento.";
    } finally {
      state.busy = false;
      render();
    }
  }

  bindRecoveryFileDrop(stage);
  bindRecoveryForm(stage, readRegistration);

  stage.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-charge-action]");
    if (!button) return;
    const action = button.dataset.chargeAction;
    if (action === "watch-tutorial") {
      tutorial.showModal();
      // If playback is blocked, the native controls remain available.
      tutorialVideo.play().catch(() => {});
      return;
    }
    state.error = "";

    if (action === "copy-card-request") {
      const message = button.parentElement.querySelector("[data-card-request]");
      const status = button.nextElementSibling;
      try {
        await navigator.clipboard.writeText(message.textContent);
        status.textContent = "Pedido copiado.";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(message);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = "Use Copiar no texto selecionado.";
      }
      return;
    }
    if (action === "open-brand-references") {
      event.preventDefault();
      state.route = "consumer";
      state.authorizationAnswer = "uncertain";
      state.screen = "brands";
      render();
      return;
    } else if (action === "card-recovery") {
      if (state.busy || !state.cardReview?.case?.id || button.closest("[data-card-result]")?.hidden !== false) return;
      state.caseBatches = [state.cardReview.case];
      state.caseData = aggregateChargeCases(state.caseBatches);
      state.access = { entitled: true, mode: "success" };
      startRecoveryFlow();
      return;
    } else if (action === "card-upload" || action === "edit-card-files") {
      if (state.busy) return;
      state.cardSelections = action === "edit-card-files" ? new FormData(button.form).getAll("fee") : [];
      state.route = "card";
      state.cardReview = null;
      state.screen = "upload";
    } else if (action === "not-authorized") {
      continueFromTriage("Sim, tenho um desses cartões.", () => {
        state.route = "consumer";
        state.authorizationAnswer = "denied";
        state.screen = "documents";
      });
      return;
    } else if (action === "authorized") {
      continueFromTriage("Acredito que não tenho nenhuma cobrança indevida.", () => {
        state.route = "consumer";
        state.authorizationAnswer = "confirmed";
        state.screen = "documents";
      });
      return;
    } else if (action === "verify-statement") {
      continueFromTriage("Não sei, quais são todas as bandeiras?", () => {
        state.route = "consumer";
        state.authorizationAnswer = "uncertain";
        state.screen = "brands";
      });
      return;
    } else if (action === "lawyer") {
      continueFromTriage("Sou advogado(a).", () => {
        state.route = "lawyer";
        state.authorizationAnswer = "professional";
        state.screen = "lawyer-kit";
        void loadLawyerKit();
      });
      return;
    } else if (action === "back-triage" || action === "restart") {
      if (state.route === "card") state.access = null;
      state.cardReview = null;
      state.cardSelections = [];
      state.screen = "triage";
      state.route = "consumer";
      state.authorizationAnswer = "";
      state.selectedBrand = "";
      state.brandHistoryAnswer = "";
      state.documentAvailability = "";
      state.selectedFile = null;
      state.selectedFiles = [];
      state.caseData = null;
      state.caseBatches = [];
      resetDirectedSearch();
      resetRecovery();
    } else if (action === "select-brand") {
      state.selectedBrand = button.dataset.chargeBrand || "";
      render();
      return;
    } else if (action === "brand-history-yes") {
      state.brandHistoryAnswer = "yes";
      state.screen = "documents";
    } else if (action === "brand-history-no") {
      state.brandHistoryAnswer = "no";
      state.screen = "ended";
    } else if (action === "documents-complete") {
      continueFromTriage("Tenho todos ou a maior parte dos extratos.", () => {
        state.documentAvailability = "complete";
        state.screen = "upload";
      });
      return;
    } else if (action === "documents-partial") {
      continueFromTriage("Tenho apenas alguns documentos ou um print recente.", () => {
        state.documentAvailability = "partial";
        state.screen = "upload";
      });
      return;
    } else if (action === "documents-none") {
      continueFromTriage("Não tenho nenhum extrato.", () => {
        state.documentAvailability = "none";
        state.screen = "no-documents";
      });
      return;
    } else if (action === "copy-document-request") {
      void copyDocumentRequestTemplate();
      return;
    } else if (action === "resume-document-upload") {
      state.selectedFile = null;
      state.selectedFiles = [];
      state.caseData = null;
      state.caseBatches = [];
      resetDirectedSearch();
      resetRecovery();
      state.documentAvailability = "partial";
      state.screen = "upload";
    } else if (action === "back-documents") {
      state.selectedFile = null;
      state.selectedFiles = [];
      state.caseData = null;
      state.caseBatches = [];
      resetDirectedSearch();
      resetRecovery();
      state.documentAvailability = "";
      state.screen = "documents";
    } else if (action === "remove-upload-file") {
      const fileIndex = Number(button.dataset.chargeFileIndex);
      if (Number.isInteger(fileIndex) && fileIndex >= 0) {
        state.cardSelections = [];
        state.selectedFiles.splice(fileIndex, 1);
        state.selectedFile = state.selectedFiles[0] || null;
      }
      renderUpload();
      return;
    } else if (action === "new-document") {
      state.selectedFile = null;
      state.selectedFiles = [];
      state.caseData = null;
      state.caseBatches = [];
      resetDirectedSearch();
      resetRecovery();
      state.documentAvailability = "";
      state.screen = "documents";
    } else if (action === "view-itau-options") {
      if (state.busy || state.screen !== "result" || state.access?.entitled) return;
      const calculation = currentCalculation();
      if (!calculation.itemCount || !selectedItauServiceTier(calculation)) return;
      state.screen = "paywall";
    } else if (action === "continue-itau-service") {
      void purchaseItauService("fixed");
      return;
    } else if (action === "continue-itau-success") {
      void purchaseItauService("success");
      return;
    } else if (action === "purchase-lawyer-kit") {
      void purchaseLawyerKit();
      return;
    } else if (action === "download-paid-report") {
      void downloadPaidReport(button);
      return;
    } else if (action === "start-recovery") {
      if (!state.access?.entitled || state.access.mode === "fixed") return;
      startRecoveryFlow();
      return;
    } else if (action === "back-to-result") {
      if (state.route === "card") {
        resetRecovery();
        state.caseBatches = [];
        state.caseData = null;
        state.access = null;
        state.screen = "card-review";
      } else state.screen = "result";
    } else if (action === "back-to-recovery-report") {
      state.recovery.phase = "report";
    } else if (action === "download-report-again") {
      void downloadRecoveryReport();
      return;
    }

    render();
  });

  stage.addEventListener("input", (event) => {
    if (event.target.form?.id === 'chargeRecoveryForm') {
      updateDfCourt(event.target.form, event.target.name);
      captureRecoveryDraft(event.target.form);
    }
    if (event.target.id === "chargeBrandSearch") {
      state.brandSearch = event.target.value;
      renderBrands();
    }
    if (event.target.matches("[data-recovery-mask]")) {
      const formatters = {
        cpf: formatRecoveryCpf,
        phone: formatRecoveryPhone,
        postalCode: formatRecoveryPostalCode,
      };
      const formatter = formatters[event.target.dataset.recoveryMask];
      if (formatter) event.target.value = formatter(event.target.value);
    }
  });

  bindRecoveryPostalCode(stage);

  stage.addEventListener("change", (event) => {
    const form = event.target.form;
    if (form?.id === "chargeCardReview") {
      const boxes = [...form.querySelectorAll('input[name="fee"]')];
      const all = form.querySelector("[data-card-all]");
      if (event.target === all) boxes.forEach(box => box.checked = all.checked);
      const count = boxes.filter(box => box.checked).length;
      all.checked = count === boxes.length;
      all.indeterminate = count > 0 && !all.checked;
      const changed = boxes.some(box => box.checked !== box.defaultChecked);
      form.querySelectorAll("[data-card-result], [data-card-share]").forEach(item => item.hidden = changed);
      form.querySelector('button[value="recalculate"]').disabled = !changed;
      form.querySelector("[data-card-status]").textContent = changed ? `${count} de ${boxes.length} selecionadas. Recalcule para atualizar o resumo.` : "";
      return;
    }
    if (form?.id === 'chargeRecoveryForm') {
      const recovery = state.recovery;
      if (event.target.type === 'file') {
        for (const [key,value] of Object.entries(recovery.autofilled || {})) {
          if (form.elements[key].value === value) form.elements[key].value = '';
        }
        delete recovery.autofilled;
        delete recovery.prefill;
        delete form.dataset.read;
        form.querySelectorAll('.registration-source').forEach(node=>node.remove());
        form.querySelectorAll('.registration-choice').forEach(node=>node.replaceWith(node.querySelector('label')));
        form.querySelector('[data-recovery-result]').textContent = '';
        form.querySelector('[data-postal-status]').textContent = 'Digite os 8 dígitos do CEP para buscar o endereço.';
        updateDfCourt(form);
        recoveryStep(form,0,false);
      } else if (recovery.autofilled?.[event.target.name]) {
        delete recovery.autofilled[event.target.name];
        event.target.closest('label').querySelector('.registration-source')?.remove();
      }
      if (!event.target.closest('[data-recovery-step="3"]')) clearRecoverySignature(form);
      captureRecoveryDraft(form);
    }
    if (event.target.id === "lawyerKitUf") {
      state.lawyerKit.uf = String(event.target.value || "").toUpperCase();
      state.lawyerKit.error = "";
      if (state.lawyerKit.access?.unlimited) void loadLawyerKit();
      else renderLawyerKit();
    }
    if (event.target.id === "chargeAnalysisFile") {
      const files = Array.from(event.target.files || []);
      state.selectedFiles = mergeChargeAnalysisFiles(state.selectedFiles, files);
      state.selectedFile = state.selectedFiles[0] || null;
      renderUpload();
    }
  });

  stage.addEventListener("submit", (event) => {
    if (event.target.id === "chargeCardReview") {
      event.preventDefault();
      const pdf = event.submitter?.value === "pdf";
      if (pdf && event.target.querySelector("[data-card-result]").hidden) return;
      void submitCardReview(event.target, pdf);
      return;
    }
    if (event.target.id === "chargeRecoveryForm") {
      event.preventDefault();
      const form = event.target;
      if (Number(form.dataset.step || 0) < 3) {
        form.querySelector('[data-recovery-next]').click();
        return;
      }
      void prepareRecoveryReport(event.target);
      return;
    }

    if (event.target.id !== "chargeAnalysisUploadForm") return;
    event.preventDefault();
    if (!state.selectedFiles.length && !state.selectedFile) {
      setError("Selecione pelo menos um documento para continuar.");
      return;
    }
    analyzeDocuments();
  });

  stage.addEventListener("dragover", (event) => {
    const dropzone = event.target.closest("[data-charge-upload-drop]");
    if (!dropzone) return;
    event.preventDefault();
    dropzone.classList.add("dragover");
  });

  stage.addEventListener("dragleave", (event) => {
    event.target.closest("[data-charge-upload-drop]")?.classList.remove("dragover");
  });

  stage.addEventListener("drop", (event) => {
    const dropzone = event.target.closest("[data-charge-upload-drop]");
    if (!dropzone) return;
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files || []);
    state.selectedFiles = mergeChargeAnalysisFiles(state.selectedFiles, files);
    state.selectedFile = state.selectedFiles[0] || null;
    renderUpload();
  });

  document.addEventListener("audita:pagechange", (event) => {
    if (event.detail?.page === "analise-cobrancas") {
      startTriageWhenOpened();
      return;
    }
    if (tutorial?.open) tutorial.close();
    messageSequenceId += 1;
  });

  window.queueMicrotask(async () => {
    if (!(await resumeItauCheckout()) && !(await resumeLawyerKitCheckout())) {
      startTriageWhenOpened();
    }
  });
  render();
}
