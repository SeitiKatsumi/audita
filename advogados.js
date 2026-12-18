import {pisApi,pisPost,pisPanel,submitPisPanel} from './pis-pasep-panel.js';
const root=document.querySelector('#advogados');
const $=s=>root.querySelector(s);
const refreshClasses=()=>root.querySelectorAll('button:not([class]),a.download').forEach(el=>el.classList.add('secondary-action'));
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleDateString('pt-BR'):'—';
let user=null,cases=[],filter='available',pisConfig={},irConfig={},energyConfig={},pisCase=null,saving=false;
async function api(path,body){const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.message||data.error||'Não foi possível concluir a operação.'),{status:r.status});return data;}
const labels={itau:'Itaú / JEC',pis:'PIS/PASEP',ir:'Isenção de IR',energy:'Contas de luz'};
const isPetition = c => c.module === 'itau' && c.mine === true && c.status === 'claimed';
const pending=new Set(['documents_pending','documents','assistance','requirement','exigency','exigencia']);
const closed=new Set(['closed','filed']);
function normalized(c,module){
 const status=c.status,assigned=c.assigned_user_id??c.assignedUserId;
 const available=module==='energy'?!assigned:module==='itau'?status==='queued':module==='pis'?status==='queued'&&!assigned:!assigned&&!['triage','closed'].includes(status);
 const serviceLabel = module === 'itau' ? c.module_label || labels.itau : labels[module];
 const service = module === 'itau' && serviceLabel === 'Dívidas Bancárias Abusivas' ? 'bank_debt'
   : module === 'itau' && serviceLabel.startsWith('Cobranças indevidas · ') ? 'card' : module;
 return {...c,module,service,serviceLabel,key:module+':'+c.id,title:c.client_name||c.title||'Atendimento '+String(c.id).slice(0,8),updated:c.updatedAt||c.updated_at||c.filed_at||c.claimed_at||c.created_at,
  group:closed.has(status)?'closed':available?'available':'active',pending:pending.has(status),
  statusLabel:module==='itau'?({queued:'Aguardando advogado',claimed:'Em atendimento',filed:'Protocolo registrado'})[status]:(module==='energy'?energyConfig.statuses:module==='pis'?pisConfig.statuses:irConfig.statuses)?.[status]||status};
}


const statePortals = [
  ["AC", "Acre", "eproc", "https://www.tjac.jus.br/eproc/",true],
  ["AL", "Alagoas", "e-SAJ ou eproc", "https://www2.tjal.jus.br/pje", true],
  ["AP", "Amapá", "PJe ou eproc por unidade", "https://www.tjap.jus.br/portal/processo-eletronico", true],
  ["AM", "Amazonas", "Projudi", "https://projudi.tjam.jus.br/projudi/"],
  ["BA", "Bahia", "PJe ou Projudi por comarca", "https://www.tjba.jus.br/juizadosespeciais/",true],
  ["CE", "Ceará", "PJe 1º grau", "https://pje.tjce.jus.br/pje1grau/"],
  ["DF", "Distrito Federal", "PJe 1ª instância", "https://pje.tjdft.jus.br/pje/login.seam"],
  ["ES", "Espírito Santo", "PJe 1º grau", "https://pje.tjes.jus.br/pje/"],
  ["GO", "Goiás", "Projudi / PJD", "https://projudi.tjgo.jus.br/"],
  ["MA", "Maranhão", "PJe 1º grau", "https://pje.tjma.jus.br/pje/"],
  ["MT", "Mato Grosso", "PJe 1º grau", "https://pje.tjmt.jus.br/pje/"],
  ["MS", "Mato Grosso do Sul", "eproc ou e-SAJ", "https://www.tjms.jus.br/peticionamento-eletronico", true],
  ["MG", "Minas Gerais", "Portal do Processo Eletrônico", "https://pe.tjmg.jus.br/rupe/index.jsp",true],
  ["PA", "Pará", "PJe 1º grau", "https://pje.tjpa.jus.br/pje/"],
  ["PB", "Paraíba", "PJe", "https://www.tjpb.jus.br/pje/",true],
  ["PR", "Paraná", "Projudi", "https://projudi.tjpr.jus.br/projudi/"],
  ["PE", "Pernambuco", "PJe", "https://portal.tjpe.jus.br/web/processo-judicial-eletronico/pje-em-pernambuco",true],
  ["PI", "Piauí", "PJe 1º grau", "https://pje.tjpi.jus.br/1g/login.seam"],
  ["RJ", "Rio de Janeiro", "Cronograma do eproc por unidade", "https://www.tjrj.jus.br/pt/eproc/cronogramas",true],
  ["RN", "Rio Grande do Norte", "PJe 1º grau", "https://pje1g.tjrn.jus.br/pje/"],
  ["RS", "Rio Grande do Sul", "eproc 1º grau", "https://eproc1g.tjrs.jus.br/eproc/"],
  ["RO", "Rondônia", "PJe 1º grau", "https://pjepg.tjro.jus.br/pje/login.seam"],
  ["RR", "Roraima", "Projudi", "https://projudi.tjrr.jus.br/projudi/"],
  ["SC", "Santa Catarina", "eproc 1º grau", "https://www.tjsc.jus.br/web/processo-eletronico-eproc",true],
  ["SP", "São Paulo", "eproc 1º grau", "https://eproc1g.tjsp.jus.br/eproc/"],
  ["SE", "Sergipe", "eproc por unidade", "https://www.tjse.jus.br/portal/servicos/judiciais/eproc",true],
  ["TO", "Tocantins", "eproc 1º grau", "https://eproc1.tjto.jus.br/eprocV2_prod_1grau/"],
];

function portalLink(portal, label) {
  const [uf, name, , url] = portal;
  return `<a class="lawyer-button" href="${url}" target="_blank" rel="noopener noreferrer"
    aria-label="${label} de ${escape(name)} (${uf}), abre em nova aba">${label} <span aria-hidden="true">↗</span></a>`;
}

function renderStates() {
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
  const query = normalize($('#lawyer-stateSearch').value.trim());
  const exactState = statePortals.find(([uf]) => uf.toLowerCase() === query);
  const matches = exactState ? [exactState] : statePortals.filter(([uf, name]) => normalize(`${name} ${uf}`).includes(query));
  $('#lawyer-stateList').innerHTML = matches.map(portal => {
    const [uf, name, system, , guidance] = portal;
    return `<li class="lawyer-state-row">
      <span class="lawyer-state-code" aria-hidden="true">${uf}</span>
      <div><strong>${name}</strong><small>${system}</small></div>
      ${portalLink(portal, guidance ? 'Ver orientações' : 'Abrir portal')}
    </li>`;
  }).join('');
  $('#lawyer-stateCount').textContent = matches.length === 1 ? '1 UF' : `${matches.length} UFs`;
  $('#lawyer-stateList').hidden = matches.length === 0;
  $('#lawyer-stateEmpty').hidden = matches.length !== 0;
}

const daily = $('#lawyer-daily'), dailyDate = $('#daily-date'), report = $('#daily-report');
let dailyVersion = 0, dailyTimer;
function stopDaily() {
  ++dailyVersion;
  clearTimeout(dailyTimer);
  report.replaceChildren();
  $('#daily-status').textContent = '';
  daily.removeAttribute('aria-busy');
}

function responseTime(seconds) {
  if (seconds == null) return '—';
  if (seconds < 60) return seconds + ' s';
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min';
}

function dailySection(data, team, chat) {
  const title = chat ? 'Conversas encaminhadas pela IA' : 'Casos com documentos';
  const metrics = [
    ...(team ? [[chat?'Recebidas':'Recebidos',data.received],['Na fila',data.queued]] : []),
    [chat?'Assumidas':'Assumidos',data.taken],['Em atendimento',data.open],
    [chat?'Encerradas':'Protocolados',data.closed],
    [chat?'Média até a 1ª resposta':'Média até assumir',responseTime(data.averageSeconds)]
  ];
  const columns = chat
    ? [['taken','Assumidas'],['open','Em andamento'],['waiting','Sem 1ª resposta'],
       ['answered','Respondidas¹'],['closed','Encerradas'],['averageSeconds','Tempo médio¹']]
    : [['taken','Assumidos'],['open','Em atendimento'],['carried','Pendências anteriores'],
       ['closed','Protocolados'],['averageSeconds','Espera média']];
  return `<section class="daily-section" aria-label="${title}">
    <h3>${title}</h3>
    <dl class="daily-metrics">${metrics.map(([name,value])=>
      `<div class="lawyer-surface"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="lawyer-surface lawyer-list daily-team">
      ${data.lawyers.length ? `<table aria-label="${title} por advogado">
        <thead><tr><th scope="col">Advogado</th>${columns.map(([,label])=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${data.lawyers.map(row=>`<tr><td><strong>${escape(row.name)}</strong></td>
          ${columns.map(([key,label])=>`<td data-label="${label}">${key==='averageSeconds' ? responseTime(row[key]) : row[key]}</td>`).join('')}
        </tr>`).join('')}</tbody></table>` : `<p>${chat?'Nenhuma conversa atribuída':'Nenhum caso atribuído'} neste dia.</p>`}
    </div>
  </section>`;
}

function dailyMarkup(data) {
  return `${dailySection(data.jobs,data.team,false)}
    <p class="daily-notes">A espera vai do recebimento até o advogado assumir o caso. Pendências anteriores são casos assumidos em outros dias que continuam sem protocolo.</p>
    ${dailySection(data.chats,data.team,true)}
    <div class="daily-notes">
      <p>¹ A média vai do encaminhamento pela IA até a primeira resposta do advogado. Entram no cálculo as conversas respondidas pela primeira vez no dia.</p>
      <p>Os saldos em aberto incluem dias anteriores e refletem ${data.day===data.today?'a última atualização':'o fim do dia escolhido'}.</p>
      ${data.chats.legacy ? '<p>Há conversas antigas sem horário de atribuição ou resposta. Os saldos históricos podem estar incompletos. Horários ausentes ficam fora das médias.</p>' : ''}
    </div>
    ${data.activity.length ? `<section class="daily-section">
      <h3>Atividade nos outros serviços</h3>
      <div class="lawyer-surface lawyer-list daily-team">
        <table aria-label="Atividade por serviço">
          <thead><tr><th scope="col">Serviço</th><th scope="col">Casos movimentados</th><th scope="col">Ações registradas</th></tr></thead>
          <tbody>${data.activity.map(row=>`<tr><td><strong>${labels[row.module]}</strong></td>
            <td data-label="Casos movimentados">${row.cases}</td><td data-label="Ações registradas">${row.actions}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="daily-notes">Cada caso conta uma vez por dia. São consideradas as ações registradas pelo responsável atual no dia escolhido.</p>
    </section>` : ''}`;
}

async function loadDaily(day='', automatic=false) {
  if (daily.hidden || !user) return;
  const version = ++dailyVersion;
  clearTimeout(dailyTimer);
  const status = $('#daily-status');
  if (!automatic) {
    report.replaceChildren();
    status.textContent = 'Consultando atendimentos…';
  }
  daily.setAttribute('aria-busy','true');
  $('#daily-scope').textContent = (user.role==='super_admin' ? 'Toda a equipe' : 'Somente seus atendimentos') + ' · Horário de Brasília';
  try {
    const data = await api('/api/advogados/daily' + (day ? '?date='+encodeURIComponent(day) : ''));
    if (version !== dailyVersion) return;
    dailyDate.max = data.today;
    dailyDate.value = data.day;
    report.innerHTML = dailyMarkup(data);
    status.textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}) +
      (data.day===data.today ? ' · Atualização automática a cada minuto' : '');
    if (data.day===data.today) dailyTimer=setTimeout(()=>loadDaily('',true),60000);
  } catch (error) {
    if (version !== dailyVersion) return;
    report.replaceChildren();
    status.textContent = error.status===400 ? error.message : 'Não foi possível carregar a gestão diária. Confira seu acesso e tente novamente.';
  } finally {
    if (version === dailyVersion) daily.removeAttribute('aria-busy');
  }
}
dailyDate.addEventListener('change',()=>{
  if (dailyDate.reportValidity()) void loadDaily(dailyDate.value);
  else stopDaily();
});
$('#daily-today').addEventListener('click',()=>void loadDaily());
$('#daily-refresh').addEventListener('click',()=>void loadDaily(dailyDate.value));

function showLawyerView(view) {
  closeDetail(false);
  const showStates = view === 'states';
  stopDaily();
  daily.hidden = view !== 'daily';
  $('#lawyer-extension').hidden = view !== 'extension';
  $('#lawyer-queue').hidden = view !== 'queue';
  $('#lawyer-states').hidden = !showStates;
  for (const button of root.querySelectorAll('[data-lawyer-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lawyerView === view));
  }
  if (showStates) renderStates();
  if (!daily.hidden) void loadDaily();
}

function matchesFilter(c) {
  return filter === 'pending' ? c.pending : c.group === filter;
}

const emptyStates = {
  available: ['Nenhum atendimento disponível', 'Novas solicitações prontas para assumir aparecem aqui.'],
  active: ['Nenhum atendimento em andamento', 'Consulte os disponíveis para assumir um novo caso.'],
  pending: ['Nenhuma pendência sinalizada', 'Atendimentos que precisam de atenção aparecem aqui.'],
  closed: ['Nenhum atendimento finalizado', 'Os casos concluídos ou com protocolo registrado aparecem aqui.'],
};

function render() {
  const query = $('#lawyer-search').value.trim().toLocaleLowerCase('pt-BR');
  const service = $('#lawyer-service').value;
  const scoped = cases.filter(c => {
    if (service !== 'petitions') return service === 'all' || c.service === service;
    if (user.role === 'lawyer' && c.group === 'active') return isPetition(c);
    return c.module === 'itau';
  });
  for (const button of root.querySelectorAll('[data-filter]')) {
    const group = button.dataset.filter;
    button.setAttribute('aria-pressed', String(group === filter));
    button.lastElementChild.textContent = scoped.filter(c => group === 'pending' ? c.pending : c.group === group).length;
  }
  const visible = scoped.filter(c => matchesFilter(c) &&
    [c.title, c.id, c.city, c.uf, c.serviceLabel].join(' ').toLocaleLowerCase('pt-BR').includes(query));
  $('#lawyer-caseRows').innerHTML = visible.map(c => {
    const canReview = c.can_review ?? c.mine;
    let action = 'Revisar caso';
    if (c.group === 'closed') action = 'Ver registro';
    else if (c.group === 'available' && !canReview) action = 'Ver solicitação';
    else if (c.module === 'itau' && !canReview) action = 'Ver detalhes';
    return `<tr role="row">
      <td role="cell"><strong>${escape(c.title)}</strong><small>${escape([String(c.id).slice(0, 8), [c.city, c.uf].filter(Boolean).join(' / '), date(c.updated)].filter(Boolean).join(' · '))}</small></td>
      <td role="cell" data-label="Serviço">${escape(c.serviceLabel)}</td>
      <td role="cell" data-label="Situação"><span class="badge ${c.pending ? 'pending' : c.group === 'closed' ? 'closed' : ''}">${escape(c.statusLabel)}</span></td>
      <td role="cell">${c.module === 'energy' && c.assigned_user_id ? `<a class="lawyer-button" href="/?energyCase=${encodeURIComponent(c.id)}#contas-de-luz">${action}</a>` :
        c.module === 'ir' ? `<a class="lawyer-button" href="/?case=${encodeURIComponent(c.id)}#isencao-ir">${action}</a>` :
        `<button type="button" class="lawyer-button" data-open="${escape(c.key)}">${c.module === 'energy' ? 'Assumir atendimento' : action}<span aria-hidden="true"> →</span></button>`}</td>
    </tr>`;
  }).join('');
  $('#lawyer-table').hidden = !visible.length;
  const empty = $('#lawyer-empty');
  empty.hidden = Boolean(visible.length);
  const [title, description] = query || service !== 'all'
    ? ['Nenhum resultado com esses filtros', 'Altere a busca, o serviço ou a situação para encontrar o atendimento.']
    : emptyStates[filter];
  empty.querySelector('strong').textContent = title;
  empty.querySelector('p').textContent = description;
  $('#lawyer-results').textContent = visible.length === 1 ? '1 atendimento' : `${visible.length} atendimentos`;
}
let loadVersion = 0;
async function load(){
 const version = ++loadVersion;
 const me=await api('/api/auth/me');
 if (version !== loadVersion) return;
 if(user?.id !== me.user?.id || user?.role !== me.user?.role) {
   const guide = new URLSearchParams(location.search).get('aba') === 'extensao';
   showLawyerView(guide ? 'extension' : 'queue');
   $('#lawyer-petitions').hidden = true;
   $('#lawyer-petition-status').textContent = '';
 }
 user=me.user;
 if(user?.role==='lawyer'&&location.hash==='#advogados')void updateInbox();
 else clearInbox();
 const allowed=['lawyer','super_admin'].includes(user?.role);
 $('#lawyer-dashboard').hidden=!allowed;$('#lawyer-login').hidden=allowed;
 if(!allowed){cases=[];closeDetail(false);$('#lawyer-caseRows').innerHTML='';$('#lawyer-dashboard').setAttribute('aria-busy','false');return;}
 $('#lawyer-dashboard').setAttribute('aria-busy','true');
 $('#lawyer-results').textContent='Carregando atendimentos…';
 $('#lawyer-activeLabel').textContent=user.role==='super_admin'?'Em atendimento':'Meus atendimentos';
 $('#lawyer-queueDescription').textContent = user.role === 'super_admin'
   ? 'Os totais mostram a fila da equipe. Nas petições com documentos, você pode revisar os documentos dos casos que solicitou ou que estão atribuídos à sua conta.'
   : 'Escolha um atendimento para consultar os detalhes e seguir com a revisão.';
 const errors=[];
 const results=await Promise.allSettled([
  api('/api/advogados/jobs').then(d=>d.jobs.map(c=>normalized(c,'itau'))),
  pisApi('/config').then(async config=>{pisConfig=config;if(!config.enabled)return [];if(!config.ready)throw Error('PIS/PASEP indisponível no momento.');return (await pisApi('/queue')).cases.map(c=>normalized(c,'pis'));}),
  api('/api/energy-audit/config').then(async config=>{energyConfig=config;if(!config.enabled)return [];if(!config.storageReady)throw Error('Contas de luz indisponível no momento.');return (await api('/api/energy-audit/queue')).cases.map(c=>normalized(c,'energy'));}),
  api('/api/ir-exemption/config').then(async config=>{irConfig=config;if(!config.enabled||!config.operator)return [];if(!config.ready)throw Error('IR indisponível no momento.');return (await api('/api/ir-exemption/cases')).cases.filter(c=>user.role==='super_admin'||String(c.assignedUserId)===String(user.id)).map(c=>normalized(c,'ir'));})
 ]);
 if (version !== loadVersion) return;
 cases=[];
 results.forEach((r,i)=>{if(r.status==='fulfilled')cases.push(...r.value);else errors.push(`${['Petições','PIS/PASEP','Contas de luz','IR'][i]}: ${r.reason.message}`);});
 const count = cases.filter(isPetition).length;
 const failed = results[0].status === 'rejected';
 $('#lawyer-petition-status').textContent = user.role !== 'lawyer'
   ? 'A fila da extensão exige o perfil de advogado responsável pelo caso.'
   : failed ? 'Não foi possível consultar as petições. Atualize a fila em Atendimentos.'
   : !count ? 'Nenhuma petição em aberto. Assuma um caso disponível em Atendimentos.'
   : count === 1 ? '1 petição em aberto atribuída a você.' : count + ' petições em aberto atribuídas a você.';
 $('#lawyer-petitions').hidden = user.role !== 'lawyer' || failed;
 $('#lawyer-petitions').textContent = count ? 'Ver minhas petições' : 'Ver disponíveis';
 $('#lawyer-message').textContent=errors.join('\n');render();$('#lawyer-dashboard').setAttribute('aria-busy','false');
}

let detailKey;
let previewRequest;
let previewUrl;

function clearPreview() {
  previewRequest?.abort();
  previewRequest = undefined;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
}

function closeDetail(restoreFocus = true) {
  clearPreview();
  const key = detailKey;
  detailKey = undefined;
  pisCase = null;
  $('#lawyer-details').hidden = true;
  $('#lawyer-detailBody').innerHTML = '';
  $('#lawyer-detailMessage').textContent = '';
  $('#lawyer-queue').hidden = !$('#lawyer-states').hidden || !daily.hidden || !$('#lawyer-extension').hidden;
  if (restoreFocus) {
    const trigger = [...root.querySelectorAll('[data-open]')].find(button => button.dataset.open === key);
    (trigger || $('#lawyer-queueTitle')).focus();
  }
}

function detail(html, key = detailKey) {
  clearPreview();
  detailKey = key;
  $('#lawyer-queue').hidden = true;
  $('#lawyer-details').hidden = false;
  $('#lawyer-detailMessage').textContent = '';
  $('#lawyer-detailBody').innerHTML = html;
  refreshClasses();
  $('#lawyer-closeDetails').focus();
}

function cardReview(c, canRegister) {
  const summary = c.card_summary;
  const saved = c.card_petition;
  const money = v => Number.isFinite(v) ? v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) : 'Pendente';
  const missing = (summary?.missingMonths || []).map(m=>m.split('-').reverse().join('/')).join(', ');
  const totals = summary?.values || {};
  const values = [['Tarifas e seguros',totals.fees],['Encargos proporcionais',totals.allocated],['Excesso estimado',totals.excess],
    ['Cenário simples',totals.simple],[totals.iof != null ? 'Pedido principal com IOF simples' : 'Cenário em dobro',totals.double],['Saldo incontroverso',totals.undisputed],
    ...(totals.moralDamages != null ? [['Dano moral sugerido',totals.moralDamages],['Valor estimado da causa',totals.claim]] : [])];
  return `<section class="lawyer-surface lawyer-step lawyer-card-review">
    <h3>Conferência das faturas</h3>
    ${summary?.invoiceCount ? `<p>Faturas analisadas · ${escape(summary.invoiceCount)} &nbsp; | &nbsp; Cobranças consideradas · ${escape(summary.disputedCount)}</p>` : ''}
    <dl>${values.map(([label,value])=>`<div><dt>${label}</dt><dd>${money(value)}</dd></div>`).join('')}</dl>
    ${missing ? `<p><strong>Faturas ausentes</strong> · ${escape(missing)}</p>` : ''}
    ${summary?.pendingCount ? `<p>Operações a conciliar · ${escape(summary.pendingCount)}. O laudo detalha as pendências por operação.</p>` : ''}
    <p>Os cenários são alternativos. Confira os comprovantes de pagamento, a incidência de dano moral e o valor da causa antes de anexar a peça.</p>
    ${saved ? `<p class="lawyer-protocol-number" role="status">Petição v${escape(saved.revision)} · Valor confirmado de ${money(saved.caseValue)}</p>` : ''}
    ${canRegister ? `<details ${saved ? '' : 'open'}>
      <summary>${saved ? 'Adicionar versão revisada' : 'Anexar a petição inicial'}</summary>
      <p>Baixe a minuta editável na lista de documentos. Confira a instituição, os poderes para receber valores, as contas de destino, os cálculos e os pedidos. Se houver destaque judicial, evite nova retenção de honorários. Anexe a peça deste caso. A extensão usará o valor informado abaixo e a versão mais recente.</p>
      <form class="protocol" data-card-petition="${escape(c.id)}" data-revision="${escape(saved?.revision || 0)}">
        <label>Petição revisada em PDF · até 12 MB<input name="petition" type="file" required accept=".pdf,application/pdf"></label>
        <label>Valor da causa na petição (R$)<input name="value" type="text" inputmode="decimal" required maxlength="19" value="${Number.isFinite(saved?.caseValue ?? totals.claim) ? (saved?.caseValue ?? totals.claim).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) : ''}" placeholder="Ex. 1.234,56" autocomplete="off"></label>
        <button type="submit" class="lawyer-button lawyer-primary">Salvar para a extensão</button>
        <span role="status"></span>
      </form>
      <p>Salvar não protocola a ação. Para preservar a assinatura de um PDF já assinado, use o arquivo original separado.</p>
    </details>` : ''}
  </section>`;
}

function itauDetail(c) {
  const location = [c.city, c.uf].filter(Boolean).join(' / ');
  const portal = statePortals.find(([uf]) => uf === String(c.uf || '').trim().toUpperCase());
  const canReview = c.can_review ?? c.mine;
  const canRegister = isPetition(c) && user.role === 'lawyer';
  const header = `<header class="lawyer-case-heading">
    <p class="lawyer-kicker">${escape(c.serviceLabel)} · ${escape(String(c.id).slice(0, 8))}</p>
    <h2>${escape(c.title)}</h2>
    <div><span class="badge ${c.status === 'filed' ? 'closed' : ''}">${escape(c.statusLabel)}</span>${location ? `<span>${escape(location)}</span>` : ''}</div>
  </header>`;
  if (c.status === 'queued' && !canReview) {
    const lawyer = user.role === 'lawyer';
    return header + `<section class="lawyer-surface lawyer-step">
      <h3>Atribuição do atendimento</h3>
      <p>${lawyer ? 'Ao assumir este caso, você poderá revisar os documentos e registrar o protocolo.' : 'Um advogado autorizado pode assumir o caso e revisar os documentos.'}</p>
      ${lawyer ? `<button type="button" class="lawyer-button lawyer-primary" data-claim="${escape(c.id)}">Assumir atendimento</button>` : ''}
    </section>`;
  }
  if (!canReview) return header + `<section class="lawyer-surface lawyer-step"><h3>Documentos do atendimento</h3><p>Este caso está atribuído a outro advogado. A revisão dos documentos é restrita ao responsável e, para Super Admin, aos casos da própria conta.</p></section>`;

  const card = c.service === 'card';
  const documents = [
    ...(card && c.mine && c.status === 'claimed' && user.role === 'lawyer' && Number.isFinite(c.card_summary?.values?.simple) ? [
      { key:'draft', name:'Minuta da petição inicial', description:'Word editável (.rtf) · Confira as partes, os pagamentos e os campos entre colchetes.' },
    ] : []),
    ...(card && c.card_petition ? [
      { key:'petition', name:'Petição inicial revisada', description:'PDF original do advogado', pdf:true },
      { key:'audit', name:'Laudo do cartão, faturas e anexos', description:'Documentos do titular', pdf:true },
    ] : []),
    { key: 'report', name: card ? (c.card_petition ? 'Petição, laudo e anexos' : 'Laudo do cartão, faturas e anexos') : 'Petição, relatório e anexos', description: card && !c.card_petition ? 'Documentos do titular · sem petição' : 'PDF completo do atendimento', pdf: true },
    { key: 'powerOfAttorney', name: 'Procuração', description: 'Documento de representação', pdf: true },
    { key: 'agreement', name: 'Contrato', description: 'Contrato do atendimento', pdf: true },
    ...(c.sources || []).map((name, index) => ({ key: `source-${index}`, name, description: 'Arquivo de origem', pdf: /\.pdf$/i.test(name) })),
  ];
  const rows = documents.map(document => {
    const href = `/api/advogados/jobs/${encodeURIComponent(c.id)}/documents/${document.key}`;
    return `<li class="lawyer-document">
      <span class="lawyer-file-icon" aria-hidden="true"><img src="/assets/nav-icons/file-dollar.svg" alt=""></span>
      <div><strong>${escape(document.name)}</strong><small>${document.description}</small></div>
      <div class="lawyer-document-actions">
        ${document.pdf ? `<button type="button" class="lawyer-button" data-preview="${href}" data-preview-name="${escape(document.name)}" aria-label="Visualizar ${escape(document.name)}">Visualizar</button>` : ''}
        <a class="lawyer-button" href="${href}" aria-label="Baixar ${escape(document.name)}">Baixar</a>
      </div>
    </li>`;
  }).join('');
  return header + `<section class="lawyer-surface lawyer-step">
    <div class="lawyer-step-heading"><span aria-hidden="true">01</span><div>
      <h3>Revisar documentos</h3><p>${card ? 'Confira o laudo e a petição. Os modelos de procuração e contrato exigem a qualificação do advogado. Providencie os instrumentos completos e as assinaturas antes de protocolar.' : 'Abra ou baixe a petição e os arquivos do atendimento.'}</p>
    </div></div>
    <ul class="lawyer-documents">${rows}</ul>
    <section id="lawyer-preview" class="lawyer-preview" aria-labelledby="lawyer-previewTitle" hidden>
      <div class="lawyer-preview-heading"><h4 id="lawyer-previewTitle" tabindex="-1"></h4><button type="button" class="lawyer-button" data-close-preview>Fechar visualização</button></div>
      <p id="lawyer-previewStatus" role="status"></p>
      <iframe id="lawyer-previewFrame" title="Visualização do PDF" hidden></iframe>
    </section>
  </section>` + (card ? cardReview(c,canRegister) : '') + (canRegister ? `
  <section class="lawyer-surface lawyer-step">
    <div class="lawyer-step-heading"><span aria-hidden="true">02</span><div>
      <h3>Preparar com o agente</h3>
      ${card ? (c.card_petition ? '<p>Atualize a lista da extensão e confira se o PDF começa com a petição correta. Se já tiver iniciado o atendimento, reabra-o antes de preencher o valor.</p>' : '<p><strong>Petição pendente.</strong> O PDF contém apenas o laudo e os anexos. Adicione a peça acima para disponibilizar o conjunto e o valor da causa à extensão.</p>') : ''}
      <p>Abra a Audita na barra do Chrome e selecione <strong>Minhas petições</strong>. Localize <strong>#${escape(c.id.slice(0, 8))}</strong>${location ? ' em ' + escape(location) : ''} e confira o tribunal.</p>
      <p>${portal?.[0] === 'DF'
        ? 'Clique em <strong>Iniciar no PJe</strong>. Revise os dados e, após o login no TJDFT, use <kbd>Alt + Shift + V</kbd> para conferir a prévia antes de compartilhar.'
        : 'Confirme o sistema da comarca e clique em <strong>Iniciar</strong>. Confira as ações sugeridas antes de preencher ou avançar.'}</p>
    </div></div>
    <div class="lawyer-filing-link">
      <a class="lawyer-button" href="/?aba=extensao#advogados" target="_blank" rel="noopener noreferrer">Guia da extensão <span aria-hidden="true">↗</span></a>
      ${portal ? portalLink(portal, portal[4] ? 'Ver orientações do tribunal' : 'Abrir portal do tribunal') : ''}
    </div>
  </section>` : '') + (canRegister || c.status === 'filed' ? `
  <section class="lawyer-surface lawyer-step">
    <div class="lawyer-step-heading"><span aria-hidden="true">${canRegister ? '03' : '02'}</span><div>
      <h3>${c.status === 'claimed' ? 'Registrar protocolo' : 'Protocolo registrado'}</h3>
      <p>${c.status === 'claimed' ? 'Após protocolar no tribunal, informe o número para finalizar este atendimento.' : 'Número informado pelo advogado responsável.'}</p>
    </div></div>
    ${c.status === 'claimed' ? `<form class="protocol" data-complete="${escape(c.id)}">
      <label>Número do protocolo ou processo<input name="protocol" required minlength="5" maxlength="100" /></label>
      <button class="lawyer-button lawyer-primary">Registrar protocolo</button>
    </form>` : `<p class="lawyer-protocol-number">${escape(c.protocol_number)}</p>`}
  </section>` : '');
}

async function previewPdf(button) {
  clearPreview();
  const request = new AbortController();
  previewRequest = request;
  const panel = $('#lawyer-preview');
  const heading = $('#lawyer-previewTitle');
  const status = $('#lawyer-previewStatus');
  const frame = $('#lawyer-previewFrame');
  frame.removeAttribute('src');
  frame.hidden = true;
  panel.hidden = false;
  heading.textContent = button.dataset.previewName;
  heading.focus();
  if (navigator.pdfViewerEnabled === false) {
    status.textContent = 'Seu navegador não oferece leitura de PDF nesta tela. Use Baixar na lista de documentos.';
    return;
  }
  status.textContent = 'Carregando PDF…';
  try {
    const response = await fetch(button.dataset.preview, { signal: request.signal, cache: 'no-store' });
    if (!response.ok) throw Error('PDF indisponível');
    const file = await response.blob();
    const header = await file.slice(0, 1024).text();
    if (!header.includes('%PDF-')) throw Error('Formato incompatível');
    if (request.signal.aborted) return;
    previewUrl = URL.createObjectURL(file.slice(0, file.size, 'application/pdf'));
    frame.title = `PDF: ${button.dataset.previewName}`;
    frame.src = previewUrl;
    frame.hidden = false;
    status.textContent = 'Se o leitor do navegador não exibir o PDF, use Baixar na lista de documentos.';
  } catch {
    if (!request.signal.aborted) status.textContent = 'Não foi possível visualizar o PDF. Tente novamente ou use Baixar.';
  }
}

let opening = false;
async function run(fn, button) {
  if (button) button.disabled = true;
  const message = $(detailKey ? '#lawyer-detailMessage' : '#lawyer-message');
  message.textContent = '';
  try {
    await fn();
  } catch (error) {
    if (error.status === 401) {
      clearInbox();
      closeDetail(false);
      $('#lawyer-dashboard').hidden = true;
      $('#lawyer-login').hidden = false;
    } else {
      message.textContent = error.message;
    }
  } finally {
    if (button) button.disabled = false;
  }
}

for (const button of root.querySelectorAll('[data-lawyer-view]')) {
  button.addEventListener('click', () => showLawyerView(button.dataset.lawyerView));
}
$('#lawyer-stateSearch').addEventListener('input', renderStates);

$('#lawyer-petitions').addEventListener('click', () => {
  filter = cases.some(isPetition) ? 'active' : 'available';
  $('#lawyer-service').value = 'petitions';
  $('#lawyer-search').value = '';
  showLawyerView('queue');
  render();
  $('#lawyer-service').focus();
});

$('#lawyer-refresh').addEventListener('click', event => void run(load, event.currentTarget));
$('#lawyer-search').addEventListener('input', render);
$('#lawyer-service').addEventListener('change', render);
for (const button of root.querySelectorAll('[data-filter]')) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    render();
  });
}
$('#lawyer-closeDetails').addEventListener('click', () => closeDetail());
$('#lawyer-caseRows').addEventListener('click', event => {
  const button = event.target.closest('[data-open]');
  if (!button || opening) return;
  opening = true;
  void run(async () => {
    try {
      const c = cases.find(c => c.key === button.dataset.open);
      if (!c) return;
      if (c.module === 'energy') {
        await api('/api/energy-audit/cases/' + c.id + '/claim', {});
        location.href = '/?energyCase=' + encodeURIComponent(c.id) + '#contas-de-luz';
        return;
      }
      if (c.module === 'itau') {
        detail(itauDetail(c), c.key);
        return;
      }
      if (c.status === 'queued' && !c.assigned_user_id) {
        detail(`<section class="lawyer-surface lawyer-step"><h2>PIS/PASEP · ${escape(String(c.id).slice(0, 8))}</h2><p>Assuma o atendimento para conferir os documentos.</p><button type="button" class="lawyer-button lawyer-primary" data-pis-claim="${escape(c.id)}">Assumir atendimento</button></section>`, c.key);
      } else {
        const actor = user.id;
        const next = (await pisApi('/cases/' + c.id)).case;
        if (location.hash !== '#advogados' || user?.id !== actor) return;
        pisCase = next;
        detail(pisPanel(pisCase, pisConfig, { withAnswers: true }), c.key);
      }
    } finally {
      opening = false;
    }
  }, button);
});

$('#lawyer-detailBody').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.preview) {
    void previewPdf(button);
  } else if (button.hasAttribute('data-close-preview')) {
    const name = $('#lawyer-previewTitle').textContent;
    clearPreview();
    $('#lawyer-previewFrame').removeAttribute('src');
    $('#lawyer-preview').hidden = true;
    [...root.querySelectorAll('[data-preview]')].find(trigger => trigger.dataset.previewName === name)?.focus();
  } else if (button.dataset.claim) {
    const key = detailKey;
    void run(async () => {
      await api('/api/advogados/jobs/' + button.dataset.claim + '/claim', {});
      filter = 'active';
      await load();
      const next = cases.find(c => c.key === key);
      if (detailKey !== key) return;
      if (next) detail(itauDetail(next));
      else closeDetail();
    }, button);
  } else if (button.dataset.pisClaim) {
    const key = detailKey;
    void run(async () => {
      const next = (await pisPost('/cases/' + button.dataset.pisClaim + '/claim')).case;
      await load();
      if (detailKey !== key) return;
      pisCase = next;
      detail(pisPanel(pisCase, pisConfig, { withAnswers: true }));
    }, button);
  }
});

$('#lawyer-detailBody').addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('[data-complete],[data-pis-form],[data-card-petition]')) return;
  event.preventDefault();
  if (saving) return;
  saving = true;
  const key = detailKey;
  void run(async () => {
    try {
      if (form.dataset.cardPetition) {
        const status = form.querySelector('[role="status"]');
        const file = form.elements.petition.files[0];
        const amount = form.elements.value.value.trim();
        if (!file?.size || file.size > 12 * 1024 * 1024) {
          status.textContent = 'Selecione um PDF de até 12 MB.';
          return;
        }
        if (!/^(?:\d{1,12}|\d{1,3}(?:\.\d{3}){1,3})(?:,\d{1,2})?$/.test(amount)) {
          status.textContent = 'Use vírgula para os centavos, como em 1.234,56.';
          return;
        }
        status.textContent = 'Salvando petição…';
        try {
          const value = Number(amount.replaceAll('.','').replace(',','.')).toFixed(2);
          const response = await fetch('/api/advogados/jobs/' + form.dataset.cardPetition + '/card-petition',{
            method:'POST',body:file,headers:{'content-type':'application/pdf','x-case-value':value,'x-petition-revision':form.dataset.revision}
          });
          const result = await response.json();
          if (!response.ok) throw Object.assign(new Error(result.message || 'Não foi possível salvar a peça.'),{status:response.status});
          status.textContent = 'Petição salva. Atualizando o atendimento…';
          await load();
          if (detailKey !== key) return;
          const next = cases.find(c => c.key === key);
          if (!next) return closeDetail();
          detail(itauDetail(next));
          $('#lawyer-detailMessage').textContent = 'Petição salva. Confira o conjunto antes de iniciar no tribunal.';
        } catch (error) {
          status.textContent = error.message;
          throw error;
        }
      } else if (form.dataset.complete) {
        await api('/api/advogados/jobs/' + form.dataset.complete + '/complete', { protocolNumber: new FormData(form).get('protocol') });
        filter = 'closed';
        await load();
        const next = cases.find(c => c.key === key);
        if (detailKey !== key) return;
        if (next) detail(itauDetail(next));
        else closeDetail();
      } else {
        let next;
        try {
          next = (await submitPisPanel(form, pisCase)).case;
        } catch (error) {
          if (error.code === 'case_conflict') {
            next = (await pisApi('/cases/' + pisCase.id)).case;
            if (detailKey === key) {
              pisCase = next;
              detail(pisPanel(pisCase, pisConfig, { withAnswers: true }));
              $('#lawyer-detailMessage').textContent = error.message;
              return;
            }
          }
          throw error;
        }
        await load();
        if (detailKey !== key) return;
        pisCase = next;
        detail(pisPanel(pisCase, pisConfig, { withAnswers: true }));
      }
    } finally {
      saving = false;
    }
  }, form.querySelector('button'));
});
const inbox=$('#lawyer-inbox'),inboxList=$('#inbox-list'),log=$('#inbox-messages'),reply=$('#inbox-reply'),draft=reply.querySelector('textarea');
const endpoint='/api/advogados/support',speaker={user:'Cliente',assistant:'IA Audita',lawyer:'Você'};
const inboxLabels={queued:'Na fila',claimed:'Em atendimento',closed:'Encerrada'};
const when=value=>new Date(value).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
let inboxVersion=0,inboxTimer,selected=null,writing=false,retry=null,inboxHtml='';
function clearInbox(){
 inboxVersion++;clearTimeout(inboxTimer);selected=null;retry=null;writing=false;inboxHtml='';
 inbox.hidden=true;inboxList.replaceChildren();log.replaceChildren();draft.value='';reply.querySelector('button').disabled=false;
 $('#inbox-conversation').hidden=true;$('#inbox-error').textContent='';$('#inbox-count').textContent='';
}
function showConversation(chat){
 if(selected?.id!==chat.id){draft.value='';retry=null;}
 selected=chat;
 $('#inbox-conversation').hidden=false;
 $('#inbox-title-chat').textContent='Conversa '+chat.id.slice(0,8);
 reply.hidden=$('#inbox-close').hidden=chat.status==='closed';
 log.innerHTML=[...chat.transcript,...chat.replies].map(m=>`<div class="inbox-line ${m.role}"><strong>${speaker[m.role]}</strong> <time>${when(m.createdAt)}</time><p>${escape(m.content)}</p></div>`).join('');
 log.scrollTop=log.scrollHeight;
}
async function updateInbox(id,action,body){
 if(location.hash!=='#advogados'||user?.role!=='lawyer'||writing)return;
 const run=++inboxVersion;
 clearTimeout(inboxTimer);inbox.hidden=false;
 const current=()=>run===inboxVersion&&location.hash==='#advogados';
 try{
   if(id){
     writing=true;reply.querySelector('button').disabled=true;
     const chat=await api(endpoint+'/'+id+(action?'/'+action:''),body);
     if(!current())return;
     if(action==='reply'){if(draft.value.trim()===body.content)draft.value='';retry=null;}
     showConversation(chat);
   }
   const {chats}=await api(endpoint);
   if(!current())return;
   const count=chats.filter(c=>c.status!=='closed').length;
   $('#inbox-count').textContent=count===1?'1 aberta':count+' abertas';
   const html=chats.map(c=>`<button type="button" class="inbox-item" data-id="${escape(c.id)}" aria-pressed="${selected?.id===c.id}" ${c.status==='queued'?'data-take':''}>
       <strong>${inboxLabels[c.status]} · ${escape(c.id.slice(0,8))}</strong><span>${when(c.updatedAt)} · ${c.status==='queued'?'Assumir':'Abrir'}</span></button>`).join('')||'<p>Nenhuma conversa encaminhada.</p>';
   if(inboxHtml!==html){inboxList.innerHTML=html;inboxHtml=html;}
   const latest=chats.find(c=>c.id===selected?.id);
   if(latest&&latest.updatedAt!==selected.updatedAt){
     const chat=await api(endpoint+'/'+latest.id);
     if(current())showConversation(chat);
   }
   if(current())$('#inbox-error').textContent='';
 }catch(e){
   if(!current())return;
   if(e.status===401||e.status===403){clearInbox();return;}
   $('#inbox-error').textContent=e.message;
 }finally{
   if(current()){
     reply.querySelector('button').disabled=false;writing=false;
     if(id&&!reply.hidden)draft.focus();
     inboxTimer=setTimeout(()=>{if(!document.hidden)void updateInbox();},selected?.status==='claimed'?4000:10000);
   }
 }
}
inboxList.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');
 if(!b||b.dataset.id===selected?.id||writing)return;
 if(draft.value.trim()&&!confirm('Descartar a resposta em edição para abrir outra conversa?'))return;
 if(b.hasAttribute('data-take'))void updateInbox(b.dataset.id,'claim',{});
 else void updateInbox(b.dataset.id);
});
reply.addEventListener('submit',e=>{
 e.preventDefault();
 const content=draft.value.trim();
 if(!content||!selected||writing)return;
 if(retry?.content!==content)retry={content,requestId:crypto.randomUUID()};
 void updateInbox(selected.id,'reply',retry);
});
$('#inbox-close').addEventListener('click',()=>{
 if(selected&&!writing&&confirm('Encerrar a conversa? Nenhuma nova mensagem poderá ser enviada.'))void updateInbox(selected.id,'close',{replyCount:selected.replies.length});
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!inbox.hidden)void updateInbox();});

function activate() {
 if (location.hash === '#advogados') void run(load);
}
window.addEventListener('hashchange', () => {
 if (location.hash !== '#advogados') {clearInbox();showLawyerView('queue');}
 else void activate();
});
window.addEventListener('audita:auth-changed', event => {
 const nextUser = event.detail?.user;
 if (nextUser?.id === user?.id && nextUser?.role === user?.role) return;
 ++loadVersion;
 clearInbox();
 showLawyerView('queue');
 cases = [];
 $('#lawyer-petition-status').textContent = '';
 $('#lawyer-caseRows').replaceChildren();
 user = null;
 $('#lawyer-dashboard').hidden = true;
 activate();
});
void activate();
