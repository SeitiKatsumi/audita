const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const uuid = () => crypto.randomUUID();
export function initExamConversation({getAuthState, subscription, requestLogin}) {
 const root=document.querySelector('#laudos-exames');
 if(!root)return;
 const form=root.querySelector('form'), filesInput=root.querySelector('[type=file]'), description=root.querySelector('textarea'), consent=root.querySelector('[type=checkbox]');
 const selected=root.querySelector('[data-exam-files]'), transcript=root.querySelector('[data-exam-messages]'), status=root.querySelector('[role=status]'), submit=form.querySelector('button[type=submit]');
 let files=[], documentIds=[], threadId=uuid(), busy=false, controller, revision=0, pendingRequest=null;
 const owner=()=>getAuthState()?.user?.id;
 const bubble=(role,text)=>{const row=document.createElement('div');row.className='charge-analysis-message '+role;row.innerHTML=(role==='assistant'?'<img class="exam-avatar" src="assets/audita-profile-assistant.png" alt="">':'')+'<div class="charge-analysis-bubble"></div>';row.lastElementChild.innerHTML=formatGeneralChat(text);transcript.append(row);row.scrollIntoView({block:'nearest',behavior:'auto'});return row.lastElementChild;};
 const renderFiles=()=>{selected.replaceChildren();files.forEach((file,index)=>{const item=document.createElement('li');item.textContent=file.name+' ';const remove=document.createElement('button');remove.type='button';remove.textContent='Remover';remove.disabled=busy;remove.addEventListener('click',()=>{files.splice(index,1);renderFiles();});item.append(remove);selected.append(item);});};
 const lock=value=>{busy=value;for(const el of form.elements)el.disabled=value;renderFiles();submit.textContent=value?'Analisando…':documentIds.length?'Enviar mensagem':'Enviar exames para análise';};
 const addExamFiles=next=>{
  if(busy||!next.length)return;
  if(next.some(f=>! /\.(pdf|png|jpe?g)$/i.test(f.name)||f.size>50*1024*1024)){status.textContent='Envie PDF, PNG ou JPEG, de até 50 MB por arquivo.';return;}
  files.push(...next);consent.checked=false;status.textContent='';renderFiles();
 };
 filesInput.addEventListener('change',()=>{addExamFiles([...filesInput.files]);filesInput.value='';});
 bindChatFileDrop(root,{addFiles:addExamFiles,isBusy:()=>busy});
 window.addEventListener('audita:auth-changed',()=>{revision++;controller?.abort();files=[];documentIds=[];threadId=uuid();pendingRequest=null;transcript.replaceChildren();description.value='';consent.checked=false;status.textContent='';lock(false);});
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  if(!files.length&&!documentIds.length){status.textContent='Anexe pelo menos um exame ou laudo.';filesInput.focus();return;}
  if(!consent.checked){status.textContent='Confirme a autorização para analisar os arquivos.';consent.focus();return;}
  if(!owner()){requestLogin('Entre na sua conta para analisar seus exames.');return;}
  const run=revision, account=owner();lock(true);
  let reply, userRow;
  try{
   if(!await subscription.ensureAccess('messages')||run!==revision||owner()!==account)return;
   controller=new AbortController();
   const text=description.value.trim();
   for(const file of [...files]){
    status.textContent='Lendo '+file.name+'…';
    const doc=await subscription.analyzeDocument(file);
    if(run!==revision||owner()!==account)return;
    if(!doc)throw new Error('Não foi possível ler o arquivo. Tente novamente.');
    if(!documentIds.includes(doc.id))documentIds.push(doc.id);
    files=files.filter(f=>f!==file);renderFiles();
   }
   const content=EXAM_ANALYSIS_PROMPT+(text?'\n\nMinha dúvida: '+text:'');
   const fingerprint=JSON.stringify([content,documentIds]);
   if(pendingRequest&&pendingRequest.fingerprint!==fingerprint)throw new Error('A resposta anterior foi interrompida. Reenvie a mesma descrição antes de começar outra análise.');
   pendingRequest ||= {fingerprint,id:uuid()};
   userRow=bubble('user',text||'Enviei meus exames para análise.');
   reply=bubble('assistant','Estou analisando seus arquivos…');
   status.textContent='Analisando seus exames…';
   const response=await fetch('/api/chat/stream',{method:'POST',credentials:'same-origin',signal:controller.signal,headers:{'content-type':'application/json'},body:JSON.stringify({threadId,requestId:pendingRequest.id,mode:'auto',documentIds,messages:[{role:'user',content}]})});
   if(!response.ok){const data=await response.json().catch(()=>({}));if(response.status<500)pendingRequest=null;throw new Error(data.message||'Não foi possível iniciar a análise.');}
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',answer='',completed=false;
   while(true){const {value,done}=await reader.read();if(done)break;if(run!==revision)return;buffer+=decoder.decode(value,{stream:true});let boundary;
    while((boundary=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);const line=block.split('\n').find(l=>l.startsWith('data: '));if(!line)continue;const message=JSON.parse(line.slice(6));
     if(message.type==='error'){if(message.quotaReleased)pendingRequest=null;throw new Error(message.message||'Não foi possível concluir a análise.');}
     if(message.type==='delta'){answer+=message.text;reply.innerHTML=formatGeneralChat(answer);}
     if(message.type==='status')status.textContent=message.message;
     if(message.type==='completed'){completed=true;reply.innerHTML=formatGeneralChat(message.result.answer);}
    }
   }
   if(!completed)throw new Error('Conexão interrompida. Reenvie a mesma descrição para recuperar a resposta.');
   pendingRequest=null;description.value='';status.textContent='Você pode tirar outra dúvida ou anexar mais exames.';
  }catch(error){if(run===revision){if(reply)reply.parentElement.remove();if(userRow)userRow.parentElement.remove();status.textContent=error.message||'Não foi possível analisar agora.';}}
  finally{if(run===revision){lock(false);void subscription.refresh();}}
 });
}
export const EXAM_ANALYSIS_PROMPT = 'Explique os exames anexados em linguagem simples, usando somente os dados legíveis dos documentos. Cite o arquivo e a página quando disponíveis, preserve valores, unidades, datas e referências do laboratório. Destaque resultados fora dessas referências sem concluir um diagnóstico. Não invente dados nem trate imagens médicas como diagnóstico radiológico. Indique limitações e perguntas para levar ao profissional de saúde. Não prescreva tratamentos ou mudanças de medicação. Esta é uma explicação informativa, não um laudo médico.';
export function examChatEntry(search = '') { return new URLSearchParams(search).get('service') === 'exames'; }
const recall=key=>{try{return sessionStorage.getItem(key);}catch{return null;}};
const remember=(key,value)=>{try{sessionStorage.setItem(key,value);}catch{/* History remains available from the server. */}};
const assistantAvatar='<span class="chat-message-avatar"><img src="assets/audita-logo-original.png" alt=""></span>';
const copyIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';
const retryIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.1 6.1A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.9 5.9"/></svg>';
const safeLink = value => {
  try {const url=new URL(value,location.origin);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}
};
export function formatGeneralChat(text) {
  const blocks=String(text||'').split(/(```[\s\S]*?```)/g);
  return blocks.map(block=>{
    if(block.startsWith('```'))return `<pre><code>${escape(block.replace(/^```[^\n]*\n?/,'').replace(/```$/,''))}</code></pre>`;
    return formatChatTables(block);
  }).join('');
}

function formatChatText(block) {
    return escape(block).replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g,(_,title,url)=>{
      const href=safeLink(url.replace(/&amp;/g,'&'));return href?`<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${title}</a>`:title;
    }).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`\n]+)`/g,'<code>$1</code>')
      .replace(/^#{1,4} (.+)$/gm,'<h3>$1</h3>').replace(/\n/g,'<br>');
}

function tableCells(line) {
  if (!line?.includes('|')) return [];
  const cells = line.trim().split(/(?<!\\)\|/);
  if (!cells[0]) cells.shift();
  if (!cells.at(-1)) cells.pop();
  return cells.map(cell => cell.trim().replace(/\\\|/g,'|'));
}

function formatChatTables(block) {
  const lines = block.split(/\r?\n/);
  const parts = [];
  let start = 0;
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i+1].includes('---')) continue;
    const rules = tableCells(lines[i+1]);
    if (rules.length < 2 || !rules.every(rule => /^:?-{3,}:?$/.test(rule))) continue;
    const header = tableCells(lines[i]);
    if (header.length !== rules.length) continue;
    const rows = [];
    let next = i + 2;
    while (next < lines.length) {
      const cells = tableCells(lines[next]);
      if (cells.length !== header.length) break;
      rows.push(cells);
      next++;
    }
    const align = rules.map((rule,col) => {
      if (rule.endsWith(':')) return rule.startsWith(':') ? 'center' : 'right';
      if (rule.startsWith(':')) return 'left';
      const values = rows.map(row => row[col].replace(/\*\*/g,'')).filter(Boolean);
      return values.length && values.every(v => /^(?:R\$\s*)?[+-]?\d[\d.,]*%?$/.test(v)) ? 'right' : 'left';
    });
    const rowHtml = (cells,tag) => '<tr>' + cells.map((cell,col) =>
      `<${tag}${tag==='th'?' scope="col"':''} data-align="${align[col]}">${formatChatText(cell)}</${tag}>`
    ).join('') + '</tr>';
    if (i > start) parts.push(formatChatText(lines.slice(start,i).join('\n')));
    parts.push(`<div class="chat-table-scroll" role="region" aria-label="Tabela da resposta" tabindex="0"><table><thead>${rowHtml(header,'th')}</thead><tbody>${rows.map(row=>rowHtml(row,'td')).join('')}</tbody></table></div>`);
    start = next;
    i = next - 1;
  }
  if (start < lines.length) parts.push(formatChatText(lines.slice(start).join('\n')));
  return parts.join('\n');
}

export function bindChatFileDrop(area, {addFiles, isBusy}) {
 let depth=0;
 const isFileDrag=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 const reset=()=>{depth=0;area.classList.remove('chat-file-dragging');};
 area.addEventListener('dragenter',e=>{if(!isFileDrag(e))return;e.preventDefault();depth++;if(!isBusy())area.classList.add('chat-file-dragging');});
 area.addEventListener('dragover',e=>{if(!isFileDrag(e))return;e.preventDefault();e.dataTransfer.dropEffect=isBusy()?'none':'copy';});
 area.addEventListener('dragleave',e=>{if(!isFileDrag(e)&&!depth)return;e.preventDefault();if(--depth<=0)reset();});
 area.addEventListener('drop',e=>{
   if(!isFileDrag(e)&&!e.dataTransfer?.files?.length)return;
   e.preventDefault();e.stopPropagation();reset();
   if(!isBusy())addFiles(Array.from(e.dataTransfer?.files||[]));
 });
 area.addEventListener('dragend',reset);
 area.addEventListener('keydown',e=>{if(e.key==='Escape')reset();});
}

export function bindChatImagePaste(input, {addFiles, isBusy, onUnsupported}) {
 input.addEventListener('paste',e=>{
   const images=Array.from(e.clipboardData?.files||[]).filter(file=>file.type.startsWith('image/'));
   if(!images.length)return;
   e.preventDefault();
   if(isBusy())return;
   if(images.some(file=>!['image/png','image/jpeg'].includes(file.type))){
     onUnsupported();
     return;
   }
   addFiles(images.map(file=>/\.(png|jpe?g)$/i.test(file.name)?file:
     new File([file],file.type==='image/png'?'imagem-colada.png':'imagem-colada.jpg',{type:file.type})));
 });
}

export function plainChatResponse(body) {
 const copy=body.cloneNode(true);
 for(const br of copy.querySelectorAll('br'))br.replaceWith('\n');
 for(const link of copy.querySelectorAll('a[href]')){
   const url=link.getAttribute('href');
   if(link.textContent!==url)link.append(' ('+url+')');
 }
 for(const table of copy.querySelectorAll('.chat-table-scroll table')){
   table.replaceWith(Array.from(table.rows,row=>Array.from(row.cells,cell=>cell.textContent).join('\t')).join('\n'));
 }
 return copy.textContent;
}

export function copyChatSelection(event,messages,selection=window.getSelection()) {
 if(!event.clipboardData||!selection||selection.isCollapsed)return;
 const anchor=selection.anchorNode;
 const row=(anchor?.nodeType===1?anchor:anchor?.parentElement)?.closest('.chat-message-row.assistant');
 if(!row||!messages.contains(row)||!messages.contains(selection.focusNode))return;
 const text=selection.toString();
 if(!text)return;
 event.clipboardData.clearData();
 event.clipboardData.setData('text/plain',text);
 event.preventDefault();
}

export async function copyChatText(text,container=document.body) {
 try {
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return;}
 } catch { /* The browser can deny clipboard permission even when the API exists. */ }
 // ponytail: use the browser's legacy copy command for HTTP or denied permissions, then offer manual selection.
 const field=document.createElement('textarea');
 const focused=document.activeElement;
 field.value=text;
 field.readOnly=true;
 field.tabIndex=-1;
 field.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;font-size:16px';
 container.append(field);
 try {
   field.focus({preventScroll:true});
   field.select();
   field.setSelectionRange(0,text.length);
   if(document.execCommand?.('copy'))return;
 } catch { /* Manual copy is still available on the response itself. */ }
 finally {field.remove();focused?.focus?.({preventScroll:true});}
 throw new Error('Toque e segure a resposta para selecionar e copiar o texto.');
}

export function bindChatDictation({button,input,status,canStart,transcribe}) {
 let session;
 const setRecording=value=>{
   button.setAttribute('aria-pressed',String(value));
   button.title=value?'Parar e enviar mensagem':'Toque para ditar';
   button.setAttribute('aria-label',button.title);
 };
 const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());
 function cancel(message='') {
   const current=session;session=null;
   clearTimeout(current?.timer);
   current?.controller.abort();
   if(current?.recorder && current.recorder.state!=='inactive')current.recorder.stop();
   stopTracks(current?.stream);
   setRecording(false);status.textContent=message;
 }
 function finish(send=true) {
   if(!session || session.released)return;
   if(!session.recorder)return;
   session.send=send;
   session.released=true;
   clearTimeout(session.timer);
   setRecording(false);status.textContent='Transcrevendo…';
   if(session.recorder.state!=='inactive')session.recorder.stop();
 }
 async function start() {
   if(session||button.disabled||!canStart())return;
   const mimeType=['audio/webm;codecs=opus','audio/mp4'].find(type=>globalThis.MediaRecorder?.isTypeSupported(type));
   if(!mimeType||!navigator.mediaDevices?.getUserMedia){status.textContent='O microfone não está disponível neste navegador.';return;}
   const current={controller:new AbortController()};
   session=current;status.textContent='Abrindo microfone…';
   try {
     const stream=await navigator.mediaDevices.getUserMedia({audio:true});
     if(session!==current){stopTracks(stream);return;}
     current.stream=stream;
     const recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:32000});
     current.recorder=recorder;
     const chunks=[];
     recorder.addEventListener('dataavailable',event=>{if(event.data.size)chunks.push(event.data);});
     recorder.addEventListener('error',()=>{if(session===current)cancel('Não foi possível gravar. Tente novamente.');});
     recorder.addEventListener('stop',async()=>{
       stopTracks(stream);
       if(session!==current)return;
       if(!current.released||!chunks.length){cancel('Nenhum áudio gravado. Toque para gravar novamente.');return;}
       try {
         const audio=new Blob(chunks,{type:mimeType.split(';')[0]});
         const text=await transcribe(audio,current.controller.signal);
         if(session!==current)return;
         if(!text?.trim()){cancel('Nenhuma fala identificada. Tente novamente.');return;}
         input.value+=(input.value&&!/\s$/.test(input.value)?' ':'')+text;
         input.dispatchEvent(new Event('input',{bubbles:true}));
         cancel(current.send?'':'Limite de 1 minuto. Confira o texto e toque em enviar.');
         if(current.send)input.form.requestSubmit();
       } catch(error) {
         if(session===current)cancel(error.message||'Não foi possível transcrever o ditado.');
       }
     },{once:true});
     recorder.start();
     setRecording(true);status.textContent='Gravando… Toque novamente para enviar.';
     current.timer=setTimeout(()=>finish(false),60000);
   } catch(error) {
     if(session===current)cancel(error.name==='NotAllowedError'?'Permita o acesso ao microfone no navegador.':'Não foi possível abrir o microfone.');
   }
 }
 button.addEventListener('click',()=>{if(session)finish();else void start();});
 button.addEventListener('keydown',event=>{
   if(event.repeat&&['Enter',' '].includes(event.key))event.preventDefault();
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&session){event.preventDefault();cancel();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
 window.addEventListener('pagehide',()=>cancel());
 return {cancel,finish,isActive:()=>Boolean(session)};
}

export function initSupportChat(options) {
 const panel=document.getElementById('supportPanel'),launcher=document.getElementById('supportLauncher');
 // Clone before the main chat restores private history or starts an exam flow.
 for(const selector of ['#chatThreads','#chat .chat-main'])panel.append(document.querySelector(selector).cloneNode(true));
 panel.querySelectorAll('.chat-quota-inline,.chat-browser-activity,#chatBrowserMobileOpen,#chatSubscriptionButton').forEach(el=>el.remove());
 for(const attr of ['id','aria-controls','aria-labelledby']){
   panel.querySelectorAll('['+attr+']').forEach(el=>el.setAttribute(attr,'support-'+el.getAttribute(attr)));
 }
 const header=panel.querySelector('.chat-header-actions');
 header.insertAdjacentHTML('beforeend','<button type="button" class="chat-icon-button" aria-label="Fechar atendimento" title="Fechar atendimento">×</button>');
 header.lastElementChild.addEventListener('click',()=>panel.close());
 const identity=panel.querySelector('.chat-assistant-identity');
 identity.removeAttribute('href');identity.removeAttribute('aria-label');
 identity.querySelector('div').insertAdjacentHTML('beforeend','<small>Atendimento</small>');
 const empty=panel.querySelector('#support-chatEmptyState');
 empty.className='support-intro';
 empty.innerHTML=`<div class="support-greeting">${assistantAvatar}<div class="chat-message-body">Olá, você tem alguma dúvida sobre a Audita?</div></div>
   <div class="support-suggestions"><button type="button">O que é a Audita?</button><button type="button">Quais ferramentas posso usar?</button><button type="button">Como funcionam os planos?</button></div>`;
 const input=panel.querySelector('textarea');
 input.value='';
 input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,116)+'px';});
 panel.querySelector('.chat-attach-button').addEventListener('click',()=>panel.querySelector('input[type=file]').click());
 const mobile=matchMedia('(max-width: 680px)');
 const updateIndicator=on=>{
   launcher.classList.toggle('has-update',on);
   launcher.setAttribute('aria-label',on?'Ver atualização do atendimento':'Conversar com a IA Audita');
 };
 let chat;
 function fit(){
   if(!panel.open)return;
   panel.style.height=mobile.matches && window.visualViewport ? window.visualViewport.height+'px' : '';
   panel.style.top=mobile.matches && window.visualViewport ? window.visualViewport.offsetTop+'px' : '';
 }
 window.visualViewport?.addEventListener('resize',fit);
 window.visualViewport?.addEventListener('scroll',fit);
 launcher.addEventListener('click',()=>{
   chat??=initGeneralChat({...options,panel,updateIndicator});
   updateIndicator(false);
   if(mobile.matches)panel.showModal();else panel.show();
   launcher.setAttribute('aria-expanded','true');
   fit();chat.resume();
   if(!mobile.matches)input.focus({preventScroll:true});
 });
 panel.addEventListener('close',()=>{
   chat.pause();launcher.setAttribute('aria-expanded','false');launcher.focus({preventScroll:true});
 });
 window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.defaultPrevented&&panel.open&&!document.querySelector('dialog:modal'))panel.close();
 });
 panel.addEventListener('cancel',e=>{if(chat.recording())e.preventDefault();});
 empty.addEventListener('click',e=>{if(e.target.matches('button'))void chat.send(e.target.textContent);});
 launcher.hidden=false;
}

export function initGeneralChat({getAuthState,subscription,requestLogin,getLegacyThreads=()=>[],panel,updateIndicator}) {
 const support=Boolean(panel);
 const item=id=>document.getElementById((support?'support-':'')+id);
 const form=item('chatForm'),input=item('chatInput'),messages=item('chatMessages');
 const list=item('chatThreadList'),empty=item('chatEmptyState'),error=item('chatError');
 const fileInput=item('chatAttachment'),attach=item('chatAttachmentButton'),pending=item('chatAttachmentPreview');
 const send=item('chatSendButton'),stop=item('chatStopButton');
 const mic=item('chatDictationButton');
 const history=item('chatThreads'),historyButton=item('chatHistoryButton');
 const exams=!support&&examChatEntry(location.search);
 const historyKey=accountId=>(support?'audita:support-chat:':exams?'audita:exam-chat:':'audita:general-chat:')+accountId;
 const blankThread=()=>({id:uuid(),title:'Nova conversa',messages:[],support});
 let examConsent;
 if(exams){
   empty.innerHTML='<span class="chat-welcome-logo"><img src="assets/audita-logo-original.png" alt="IA AUDITA" /></span><p class="eyebrow">Análise de exames</p><h2>Vamos analisar seus exames?</h2><p>Anexe um ou mais arquivos em PDF ou fotos legíveis. Depois, clique em enviar. Se quiser, escreva também sua dúvida.</p><p>A IA explica os resultados, mas não emite laudo médico nem substitui a avaliação de um profissional de saúde.</p><a href="/#central-servicos">Voltar à Central de Serviços</a>';
   input.placeholder='Escreva sua dúvida sobre os exames (opcional)...';
   fileInput.accept='.pdf,.png,.jpg,.jpeg';
   form.querySelector('small').textContent='PDF, PNG ou JPEG. Você pode anexar vários exames. Até 50 MB por arquivo.';
   const consentLabel=document.createElement('label');
   consentLabel.className='chat-privacy-note exam-chat-consent';
   consentLabel.innerHTML='<input type="checkbox" id="examChatConsent"> Autorizo o envio destes exames à IA da OpenAI para análise e tenho autorização para compartilhar estes dados de saúde.';
   form.prepend(consentLabel);examConsent=consentLabel.querySelector('input');
 }
 function closeHistory(){if(history.open)history.close();historyButton.setAttribute('aria-expanded','false');}
 historyButton.addEventListener('click',()=>{history.showModal();historyButton.setAttribute('aria-expanded','true');});
 item('chatHistoryClose').addEventListener('click',closeHistory);
 history.addEventListener('close',()=>historyButton.setAttribute('aria-expanded','false'));
 history.addEventListener('click',e=>{if(e.target!==history)return;const r=history.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeHistory();});
 document.addEventListener('audita:pagechange',e=>{if(e.detail.page!=='chat')closeHistory();});
 const preview=document.createElement('dialog');preview.className='general-chat-preview';preview.innerHTML='<header><strong>Prévia do arquivo</strong><button type="button" aria-label="Fechar prévia">×</button></header><section></section>';document.body.append(preview);
 let threads=[],thread=blankThread(),files=[],active=null,owner='',version=0,previewUrl=null,monitor=null;
 const account=()=>{const a=getAuthState();return a?.user?.id?`${a.tenantId||a.user.tenant?.id||''}:${a.user.id}`:'';};
 const current=()=>getAuthState()?.user?.id;
 async function request(url,options={}) {
   const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});const data=await r.json().catch(()=>({}));
   if(!r.ok)throw Object.assign(new Error(r.status===401?'Entre na sua conta para continuar.':data.message||'Não foi possível concluir. Tente novamente.'),{status:r.status,code:data.error});return data;
 }
 function showError(text=''){error.textContent=text;error.classList.toggle('hidden',!text);}
 const dictation=bindChatDictation({button:mic,input,status:item('chatDictationStatus'),
   canStart:()=>{
     if(current())return true;
     requestLogin('Entre na sua conta para ditar uma mensagem.');
     return false;
   },
   transcribe:async(audio,signal)=>{
     try {
       const result=await request('/api/chat/dictation',{method:'POST',headers:{'content-type':audio.type},body:audio,signal});
       return result.text;
     } catch(error) {
       const notices={chat_access_required:'É preciso ter acesso ao chat para usar o ditado.',chat_cost_budget_exceeded:'Limite de processamento atingido.',dictation_busy:'Já há um ditado em andamento.',ai_incomplete:'Não consegui entender o áudio. Tente novamente.'};
       throw new Error(notices[error.code]||(error.status===413?'O ditado ficou longo demais. Grave em trechos menores.':'Não foi possível transcrever o ditado. Tente novamente.'));
     }
   }});
 document.addEventListener('audita:pagechange',e=>{if(e.detail.page!=='chat')dictation.cancel();});
 function artifactHtml(a){
   const url=/^\/api\/chat\/artifacts\/[0-9a-f-]{36}$/i.test(a.url)?a.url:'';if(!url)return '';
   return `<div class="general-chat-artifact">${a.mime.startsWith('image/')&&a.mime!=='image/svg+xml'?`<img src="${url}" alt="${escape(a.name)}" loading="lazy">`:''}
     <strong>${escape(a.name)}</strong><div><a href="${url}" download>Baixar</a>${['application/pdf','text/html'].includes(a.mime)||a.mime.startsWith('image/')?`<button type="button" data-preview="${escape(a.id)}">Visualizar</button>`:''}</div></div>`;
 }
 function render(){
   if(!messages)return;
   const busy=Boolean(active)||thread.processing?.status==='running';
   const composerFocused=document.activeElement===send||document.activeElement===stop;
   const handoff=thread.handoff;
   if(support){
     empty.querySelector('.support-suggestions').hidden=thread.messages.length>0;
     form.classList.toggle('support-human',Boolean(handoff));
     form.hidden=handoff?.status==='closed';
     input.placeholder=handoff?'Mensagem para o advogado…':'Pergunte à IA Audita…';
     input.setAttribute('aria-label',handoff?'Mensagem para o advogado':'Mensagem para a IA Audita');
   }else empty.classList.toggle('hidden',thread.messages.length>0);
   messages.querySelectorAll('.chat-message-row,.support-notice').forEach(n=>n.remove());
   messages.insertAdjacentHTML('beforeend',thread.messages.map((m,index)=>`<article class="chat-message-row ${m.role==='user'?'user':'assistant'}">${m.role==='assistant'?assistantAvatar:''}<div class="chat-message-content">
     ${m.role==='assistant'?'<strong>IA AUDITA</strong>':''}<div class="chat-message-body">${formatGeneralChat(m.role==='user'&&m.content.startsWith(EXAM_ANALYSIS_PROMPT)?m.content.slice(EXAM_ANALYSIS_PROMPT.length).replace(/^\s*Minha dúvida:\s*/,'').trim()||'Analise meus exames anexados.':m.content)}</div>
     ${m.fileNames?.length?`<small>${m.fileNames.map(escape).join(' · ')}</small>`:m.documentIds?.length?'<small>Documentos vinculados a esta conversa</small>':''}
     ${(m.artifacts||[]).map(artifactHtml).join('')}
     ${m.sources?.length?`<details class="general-chat-sources"><summary>Fontes consultadas</summary>${m.sources.map(s=>safeLink(s.url)?`<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.name)}</a>`:'').join('')}</details>`:''}
     ${m.role==='assistant'?`<div class="general-chat-message-actions"><button type="button" data-copy="${index}" aria-label="Copiar resposta" title="Copiar resposta">${copyIcon}</button><button type="button" data-retry="${index}" aria-label="Tentar novamente" title="Tentar novamente" ${busy||handoff||thread.sending?'disabled':''}>${retryIcon}</button></div>`:''}
   </div></article>`).join(''));
   if(thread.processing&&!active)messages.insertAdjacentHTML('beforeend',`<article class="chat-message-row assistant">${assistantAvatar}<div class="chat-message-content"><small role="status" ${busy?'class="general-chat-thinking"':''}>${escape(thread.processing.message|| (thread.processing.status==='running'?'Continuando a tarefa...':'A tarefa foi interrompida. Tente novamente.'))}</small></div></article>`);
   if(active)messages.insertAdjacentHTML('beforeend',`<article class="chat-message-row assistant">${assistantAvatar}<div class="chat-message-content"><small role="status" class="general-chat-thinking">${escape(active.status)}</small><div class="chat-message-body" data-stream>${formatGeneralChat(active.text)}</div></div></article>`);
   list.innerHTML=threads.length?threads.map(t=>`<div class="chat-thread-item ${t.id===thread.id?'active':''}"><button type="button" data-general-thread="${escape(t.id)}">${escape(t.title)}</button><button type="button" data-general-delete="${escape(t.id)}" aria-label="Excluir conversa">×</button></div>`).join(''):'<p class="chat-privacy-note">Nenhuma conversa salva ainda.</p>';
   pending.classList.toggle('hidden',!files.length);pending.innerHTML=files.map((f,i)=>`<span class="general-chat-pending-file"><strong title="${escape(f.name)}">${escape(f.name)}</strong><button class="general-chat-remove-file" type="button" data-remove-file="${i}" aria-label="Remover ${escape(f.name)}" ${busy?'disabled':''}>Remover <span aria-hidden="true">×</span></button></span>`).join('');
   if(handoff){
     const label={queued:'Na fila do advogado. A resposta aparecerá aqui.',claimed:'Em atendimento com o advogado',closed:'Atendimento encerrado'}[handoff.status];
     messages.insertAdjacentHTML('beforeend',`<div class="support-notice">${label}</div>`+
       handoff.replies.map(m=>`<article class="chat-message-row ${m.role}"><div class="chat-message-content">${m.role==='lawyer'?'<strong>Advogado</strong>':''}<div class="chat-message-body">${escape(m.content).replace(/\n/g,'<br>')}</div></div></article>`).join(''));
     if(handoff.status==='closed')messages.insertAdjacentHTML('beforeend','<button class="support-notice chat-tools-button" data-support-new>Nova conversa com a IA</button>');
   }else if(support&&!busy&&thread.offer&&thread.offer===thread.messages.at(-1)?.id){
     messages.insertAdjacentHTML('beforeend',`<div class="support-notice">Se houver risco imediato, procure ajuda sem esperar pela fila. Ao confirmar, você compartilha o texto desta conversa com o advogado responsável. Os anexos ficam de fora.
       <button type="button" class="chat-tools-button" data-support-refer ${thread.sending||files.length?'disabled':''}>Compartilhar com um advogado</button></div>`);
   }
   send.disabled=busy||Boolean(thread.sending);send.hidden=busy;attach.disabled=busy||Boolean(handoff);fileInput.disabled=attach.disabled;stop.hidden=!busy;mic.disabled=attach.disabled;
   if(composerFocused)(busy?stop:input).focus();
   requestAnimationFrame(()=>{messages.scrollTop=messages.scrollHeight;});
 }
 async function reload(){
   dictation.cancel();
   if(examConsent)examConsent.checked=false;
   if(support&&owner!==account()){input.value='';updateIndicator(false);showError();closeHistory();}
   const run=++version;clearTimeout(monitor);owner=account();active?.controller.abort();active=null;files=[];thread=blankThread();threads=[];render();
   const initial=thread;
   if(!owner)return;
   try{let data=await request('/api/chat/threads');
     const legacy=getLegacyThreads().filter(t=>t.messages?.length).slice(0,16);
     if(!data.threads?.length&&legacy.length&&!recall('audita:chat-imported:'+owner)){
       await request('/api/chat/threads',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({threads:legacy.map(t=>({title:t.title,messages:t.messages.slice(-40).map(m=>({role:m.role,content:String(m.content).slice(0,3000)}))}))})});
       remember('audita:chat-imported:'+owner,'1');data=await request('/api/chat/threads');
     }if(run!==version||owner!==account()||active)return;threads=(data.threads||[]).filter(t=>Boolean(t.support)===support);
     if(thread!==initial){render();return;}
     const saved=recall(historyKey(owner));if(saved&&threads.some(t=>t.id===saved)){const restored=(await request('/api/chat/threads/'+saved)).thread;if(run!==version||owner!==account()||thread!==initial||active)return;thread=restored;thread.documentIds=[...new Set(thread.messages.flatMap(m=>m.documentIds||[]))];}
     if(run===version&&owner===account()){render();watch();}
   }catch(e){if(run===version)showError(e.message);}
 }
 function watch(){
   clearTimeout(monitor);
   if(thread.handoff){
     if(thread.handoff.status!=='closed')monitor=setTimeout(()=>syncSupport('read'),panel.open?4000:15000);
     return;
   }
   if(thread.processing?.status!=='running')return;
   const id=thread.id,run=version;
   monitor=setTimeout(async()=>{try{const data=await request('/api/chat/threads/'+id);if(run!==version||thread.id!==id)return;thread=data.thread;thread.documentIds=[...new Set(thread.messages.flatMap(m=>m.documentIds||[]))];render();watch();}catch(e){if(run===version)showError(e.message);}},2000);
 }
 async function syncSupport(action,content){
   const local=thread,reading=action==='read',previous=thread.handoff;
   if(local.sending||active||dictation.isActive()||!current()||(!reading&&action==='refer'&&files.length))return;
   if(reading&&document.hidden){watch();return;}
   clearTimeout(monitor);
   if(!reading){local.sending=true;showError();render();}
   try{
     const refer=action==='refer';
     const url='/api/chat/support/'+(refer?local.id:local.handoff.id);
     const body=reading?null:refer?{consent:true,replyId:local.offer}:{content,requestId:local.retry?.content===content?local.retry.requestId:uuid()};
     if(action==='reply')local.retry=body;
     const data=await request(reading?url:url+'/'+action,reading?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
     if(local!==thread||owner!==account()||(reading&&(local.sending||previous!==local.handoff)))return;
     if(reading&&data.updatedAt===local.handoff.updatedAt){if(local.disconnected){showError();delete local.disconnected;}return;}
     local.handoff=data;
     if(reading&&!panel.open)updateIndicator(true);
     if(action==='reply'){delete local.retry;if(input.value.trim()===content){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}}
     showError();render();
   }catch(e){
     if(thread===local){if(reading)local.disconnected=true;showError(e.message);}
   }finally{
     if(local===thread){
       if(!reading){local.sending=false;render();if(panel.open)input.focus();}
       watch();
     }
   }
 }
 function newThread(){if(active||thread.sending)return;dictation.cancel();closeHistory();clearTimeout(monitor);thread=blankThread();files=[];if(support){input.value='';remember(historyKey(owner),'');}if(examConsent)examConsent.checked=false;showError();render();input.focus();}
 async function sendMessage(raw=input.value){
   const text=String(raw||'').trim();if(active||dictation.isActive()||thread.processing?.status==='running'||(!text&&!files.length))return;
   if(thread.sending)return;
   if(thread.handoff){if(thread.handoff.status!=='closed')await syncSupport('reply',text);return;}
   if(exams&&!files.length&&!thread.documentIds?.length){showError('Anexe pelo menos um exame para começar.');attach.focus();return;}
   if(exams&&!examConsent.checked){showError('Confirme a autorização para analisar seus exames.');examConsent.focus();return;}
   if(!current()){requestLogin('Entre para conversar com a IA AUDITA.',()=>sendMessage(raw));return;}
   const startingAccount=account(),startingVersion=version,startingThread=thread;
   if(!await subscription.ensureAccess('messages')||active||thread.sending||thread.handoff||startingThread!==thread||dictation.isActive()||thread.processing?.status==='running'||startingAccount!==account()||startingVersion!==version)return;
   const accountId=account(),run=version,localThread=thread,controller=new AbortController();
   const content=exams ? (text.includes(EXAM_ANALYSIS_PROMPT)?text:EXAM_ANALYSIS_PROMPT+(text?'\n\nMinha dúvida: '+text:'')) : text||'Analise os arquivos anexados.';
   const userMessage={id:uuid(),role:'user',content,createdAt:new Date().toISOString()};
   const submittedFiles=[...files];let remainingFiles=[...submittedFiles],submitted=false;
   userMessage.fileNames=submittedFiles.map(file=>file.name);
   localThread.messages.push(userMessage);files=[];fileInput.value='';input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
   active={controller,status:'Preparando conversa',text:'',threadId:thread.id,requestId:userMessage.id};showError();render();
   try {
     const docIds=[...(localThread.documentIds||[])];
     for(const file of submittedFiles){active.status=`Lendo ${file.name}`;render();const doc=await subscription.analyzeDocument(file);if(!doc)throw Object.assign(new Error('Leitura cancelada.'),{cancelled:true});if(!docIds.includes(doc.id))docIds.push(doc.id);localThread.documentIds=[...docIds];remainingFiles=remainingFiles.filter(f=>f!==file);}
     if(run!==version||accountId!==account())return;
     localThread.documentIds=docIds;userMessage.documentIds=docIds;
     const fingerprint=JSON.stringify([userMessage.content,docIds,'auto']);
     if(localThread.pendingRequest?.fingerprint===fingerprint){
       localThread.messages=localThread.messages.filter(m=>m===userMessage||m.id!==localThread.pendingRequest.id);
       userMessage.id=localThread.pendingRequest.id;
     }
     localThread.pendingRequest={fingerprint,id:userMessage.id};
     active.requestId=userMessage.id;remember(historyKey(accountId),localThread.id);
     submitted=true;
     active.status='Preparando resposta';render();
     const r=await fetch('/api/chat/stream',{method:'POST',credentials:'same-origin',signal:controller.signal,headers:{'content-type':'application/json'},
       body:JSON.stringify({requestId:userMessage.id,threadId:localThread.id,support:localThread.support===true,mode:'auto',documentIds:docIds,messages:[{role:'user',content:userMessage.content}]})});
     if(!r.ok){const data=await r.json().catch(()=>({}));throw Object.assign(new Error(data.message||'Não foi possível responder.'),{status:r.status,code:data.error,quotaReleased:data.quotaReleased});}
     const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='',result;
     while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});
       let boundary;while((boundary=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);const line=block.split('\n').find(l=>l.startsWith('data: '));if(!line)continue;
         const event=JSON.parse(line.slice(6));if(event.type==='error')throw Object.assign(new Error(event.message),{code:event.error,quotaReleased:event.quotaReleased});
         if(event.type==='completed')result=event.result;
         if(run!==version||accountId!==account())return;
         if(event.type==='status')active.status=event.message;
         if(event.type==='delta')active.text+=event.text;
         const streamNode=messages.querySelector('[data-stream]');if(streamNode)streamNode.innerHTML=formatGeneralChat(active.text);
         const status=messages.querySelector('[role="status"]');if(status)status.textContent=active.status;
         messages.scrollTop=messages.scrollHeight;
       }
     }
     if(!result)throw new Error('Conexão interrompida. Abra a conversa novamente para conferir o resultado salvo.');
     if(run!==version||accountId!==account())return;
     delete localThread.pendingRequest;delete localThread.processing;
     localThread.offer=result.offer;
     localThread.messages.push({id:userMessage.id+'-reply',role:'assistant',content:result.answer,artifacts:result.artifacts||[],sources:result.sources||[],model:result.model,createdAt:new Date().toISOString()});
     if(localThread.title==='Nova conversa')localThread.title=userMessage.content.slice(0,65);
     localThread.updatedAt=new Date().toISOString();
     threads=[{id:localThread.id,title:localThread.title,updatedAt:localThread.updatedAt},...threads.filter(t=>t.id!==localThread.id)];
     remember(historyKey(accountId),localThread.id);
   }catch(e){if(run!==version||accountId!==account())return;
     if(!submitted){localThread.messages=localThread.messages.filter(m=>m!==userMessage);files=[...remainingFiles,...files];}
     if(e.quotaReleased||e.code==='chat_reservation_finalized'){delete localThread.pendingRequest;localThread.messages=localThread.messages.filter(m=>m.id!==userMessage.id);}
     if(e.name==='AbortError')showError('Geração interrompida. Você pode tentar novamente.');
     else if(!e.cancelled&&!subscription.handleAccessError(e.status))showError(e.message);
     if(!input.value){input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}
   }finally{if(run===version&&accountId===account()){active=null;render();void subscription.refresh();}}
 }
 function submitMessage(){if(dictation.isActive())dictation.finish();else void sendMessage();}
 form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();submitMessage();},true);
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();submitMessage();}},true);
 stop.addEventListener('click',async()=>{
   if(!active&&thread.processing?.status!=='running')return;const task=active||{threadId:thread.id,requestId:thread.processing.requestId};
   try{await request('/api/chat/cancel',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({threadId:task.threadId,requestId:task.requestId})});if(task.controller)task.controller.abort();else watch();}
   catch(e){showError(e.message);}
 });
 function addFiles(next){
   if(active||thread.sending||thread.handoff||thread.processing?.status==='running'||!next.length)return;
   if(exams&&next.some(f=>!(/\.(pdf|png|jpe?g)$/i.test(f.name)))){showError('Envie exames em PDF, PNG ou JPEG.');return;}
   if(examConsent)examConsent.checked=false;
   if(next.some(f=>f.size>50*1024*1024)){showError('Cada arquivo pode ter até 50 MB.');return;}
   files.push(...next);showError();render();
 }
 fileInput.addEventListener('change',e=>{e.stopImmediatePropagation();addFiles([...fileInput.files]);fileInput.value='';},true);
 const isBusy=()=>Boolean(active||thread.handoff||thread.sending)||thread.processing?.status==='running';
 bindChatImagePaste(input,{addFiles,isBusy,onUnsupported:()=>showError('Cole uma imagem em PNG ou JPEG.')});
 bindChatFileDrop(form.closest('.chat-main'),{addFiles,isBusy});
 pending.addEventListener('click',e=>{const b=e.target.closest('[data-remove-file]');if(b){e.stopImmediatePropagation();if(active||thread.processing?.status==='running')return;const index=Number(b.dataset.removeFile);files.splice(index,1);render();(pending.querySelector(`[data-remove-file="${Math.min(index,files.length-1)}"]`)||attach).focus();}},true);
 for(const id of ['chatNewButton','chatMobileNewButton'])item(id)?.addEventListener('click',e=>{e.stopImmediatePropagation();newThread();},true);
 list.addEventListener('click',async e=>{const button=e.target.closest('[data-general-thread],[data-general-delete]');if(!button)return;e.stopImmediatePropagation();if(active||thread.sending)return;
   dictation.cancel();
   const run=version;
   try{if(button.dataset.generalDelete){await request('/api/chat/threads/'+button.dataset.generalDelete,{method:'DELETE'});if(run!==version)return;threads=threads.filter(t=>t.id!==button.dataset.generalDelete);if(thread.id===button.dataset.generalDelete)newThread();render();}
     else{const data=await request('/api/chat/threads/'+button.dataset.generalThread);if(run!==version||active||thread.sending)return;thread=data.thread;thread.documentIds=[...new Set(thread.messages.flatMap(m=>m.documentIds||[]))];files=[];if(support)input.value='';if(examConsent)examConsent.checked=false;remember(historyKey(owner),thread.id);closeHistory();showError();render();watch();}
   }catch(e){if(run===version){closeHistory();showError(e.code==='support_open'?'A conversa só pode ser excluída após o encerramento pelo advogado.':e.message);}}
 },true);
 if(support)messages.addEventListener('click',e=>{
   if(e.target.closest('[data-support-refer]'))void syncSupport('refer');
   if(e.target.closest('[data-support-new]'))newThread();
   const a=e.target.closest('a');
   if(a&&a.origin===location.origin&&a.pathname==='/'&&a.hash){e.preventDefault();panel.close();location.hash=a.hash;}
 });
 document.addEventListener('copy',event=>copyChatSelection(event,messages));
 messages.addEventListener('click',async e=>{const b=e.target.closest('[data-copy],[data-retry],[data-preview]');if(!b)return;e.stopImmediatePropagation();
   try{
     if(b.dataset.copy!=null){await copyChatText(plainChatResponse(b.closest('.chat-message-row').querySelector('.chat-message-body')),panel);b.setAttribute('aria-label','Resposta copiada');b.title='Resposta copiada';b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';setTimeout(()=>{if(b.isConnected){b.innerHTML=copyIcon;b.setAttribute('aria-label','Copiar resposta');b.title='Copiar resposta';}},2000);}
     if(b.dataset.retry!=null){const previous=thread.messages.slice(0,Number(b.dataset.retry)).findLast(m=>m.role==='user');if(previous)void sendMessage(previous.content);}
     if(b.dataset.preview){const a=thread.messages.flatMap(m=>m.artifacts||[]).find(a=>a.id===b.dataset.preview);if(!a)return;
       const r=await fetch(a.url);if(!r.ok)throw new Error('Arquivo indisponível.');const bytes=await r.blob();preview.querySelector('strong').textContent=a.name;const target=preview.querySelector('section');target.replaceChildren();
       if(a.mime==='text/html'){const frame=document.createElement('iframe');frame.setAttribute('sandbox','');frame.title=a.name;
         frame.srcdoc=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data: blob:; form-action 'none'">`+await bytes.text();target.append(frame);
       }else{previewUrl=URL.createObjectURL(bytes);const element=document.createElement(a.mime.startsWith('image/')?'img':'iframe');element.src=previewUrl;element.title=a.name;if(element.tagName==='IMG')element.alt=a.name;target.append(element);}
       preview.showModal();
     }
   }catch(e){showError(e.message);}
 },true);
 preview.querySelector('button').addEventListener('click',()=>preview.close());preview.addEventListener('close',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;preview.querySelector('section').replaceChildren();});
 window.addEventListener('audita:auth-changed',()=>{if(!support||account()!==owner)void reload();});
 void reload();return {render,send:sendMessage,newThread,recording:dictation.isActive,
   pause(){dictation.cancel();closeHistory();clearTimeout(monitor);if(thread.handoff)watch();},
   resume(){render();if(thread.handoff)void syncSupport('read');else watch();}
 };
}
