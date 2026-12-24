# Chat geral generativo

O chat conversa e usa ferramentas gerais. Para os serviços Audita, explica o caminho e oferece links para os módulos. A IA não coleta dados cadastrais, emite certidões, protocola nem contrata serviços.

## Atendimento flutuante

O botão no canto inferior direito usa o mesmo chat, autenticação, planos, anexos e ditado. O histórico de atendimento fica separado da conversa principal. A saudação inicial é local e não consome mensagem. No chat até 1300 px, o botão fica na linha de anexos para manter o envio livre. Em telas até 680 px, o atendimento abre em tela cheia.

O contexto da IA combina os módulos e segmentos da Central, preços e cotas de \`CHAT_PLANS\`, uso da interface e informações do [site institucional](https://auditainteligente.com.br/#sobre), [termos](https://auditainteligente.com.br/termos-de-uso) e [privacidade](https://auditainteligente.com.br/politica-de-privacidade). Rever os textos ao alterar serviços e contatos.

O servidor busca, na mensagem do usuário, situações pessoais com risco jurídico imediato, como audiência, despejo ou prazo para recurso nas próximas horas. Uma solicitação genérica de advogado não basta. A opção só aparece após a resposta da IA. O botão confirma o compartilhamento da conversa salva em texto. A fila do [painel do advogado](lawyer-panel.md) assume a continuação por texto, sem chamadas adicionais à IA. Enquanto o atendimento estiver aberto, a conversa fica protegida contra exclusão. Após o encerramento, excluir o histórico pessoal não apaga o registro do atendimento encaminhado.

## Modelos e ferramentas

- Escolha sempre automática: `gpt-6-luna` para mensagens simples, `gpt-6.1-sol` para documentos, cálculos, pesquisa e criação. Não há seletor; a API também normaliza o modo para automático.
- Variáveis opcionais: `AUDITA_CHAT_MAIN_MODEL`, `AUDITA_CHAT_QUICK_MODEL`, `AUDITA_CHAT_DOCUMENT_MODEL`, `AUDITA_CHAT_IMAGE_MODEL`. Padrão de imagens: `gpt-image-2.5-flare`.
- Responses API com `web_search`, `code_interpreter` em contêiner hospedado e `image_generation`. Nenhuma ferramenta executa código ou fluxo no servidor Audita. Saudações e pedidos simples de tradução/revisão dispensam ferramentas.
- Respostas transmitidas por SSE, com indicação animada da atividade real e fontes. Copiar e tentar novamente usam icones discretos com rotulos acessiveis; nao ha editar mensagem nem nome do modelo. Durante a execucao, parar substitui enviar no compositor, inclusive ao retomar uma conversa em andamento. A animacao respeita reducao de movimento. Geração de PDF, HTML, CSV, XLSX, DOCX, PPTX e imagens conforme pedido; só há download quando a ferramenta efetivamente entrega um arquivo.
- Anexos sem limite de quantidade ou páginas: PDF, PNG/JPEG, TXT/MD/CSV/JSON/HTML, DOCX, XLSX e áudio WAV/MP3/WEBM/M4A/MP4 (25 MB por áudio, transcrito para resposta textual). O envio inicia a leitura sem confirmação adicional por arquivo. Mantida validação de conteúdo e 50 MB/arquivo; texto até 2 MB e Office expandido até 128 MB. PDFs são lidos integralmente em partes de até 20 páginas, com numeração original preservada e validação de completude de cada parte. Quando a resposta é incompleta, apenas o lote afetado é subdividido, em até três níveis, sem repetir lotes concluídos. Lotes de uma ou duas páginas não são subdivididos. Páginas são registradas como uso, sem cota ou desconto; mensagens continuam vinculadas ao plano. PDFs com mais de 20 páginas e lotes acima de 40 MB usam originais no code_interpreter hospedado, sem inflar o input de arquivos da resposta. Falha em qualquer parte não publica leitura completa.

## Persistência e segurança

O microfone do compositor grava enquanto o botão estiver pressionado, por até um minuto. Ao soltar, o áudio é transcrito pela integração OpenAI existente e o texto é acrescentado ao rascunho. O Audita processa o áudio em memória e contabiliza o uso da transcrição. A mensagem só entra no chat quando o usuário a envia.

`general-chat.js` usa APIs autenticadas de conversa, documento e arquivo. Histórico/artefatos ficam sob `getPdfRoot()/chat`, no volume privado de PDFs existente, com criptografia autenticada vinculada a tenant, usuário e identificador. Resultados de reserva também são criptografados, preservando replay sem outra chamada. A migração documental existente remove o teto de 20 páginas da restrição SQL, preservando os registros criptografados. Em instalações com migração automática desativada, aplicar essa migração antes da publicação.

Chave: `AUDITA_CHAT_DOCUMENTS_ENCRYPTION_KEY`, com fallback para IR, importação e perfil. Preservar a chave e o volume nos reinícios/deploys. A ausência de chave bloqueia armazenamento; não há fallback em texto puro. Anexos originais continuam criptografados na tabela documental existente. Arquivos Office enviados temporariamente à OpenAI são removidos após a resposta; `store:false` é usado em Responses.

Anexos e páginas web são tratados como dados não confiáveis. HTML da resposta é escapado; prévias HTML usam iframe com sandbox e scripts/envios/rede desabilitados. Artefatos são acessíveis apenas ao dono, com `no-store`, `nosniff` e download de conteúdos ativos. Arquivos privados não entram na lista estática.

Histórico acessível em desktop e celular, incluindo importação do histórico local vinculado à conta. Excluir conversa remove o histórico e os artefatos gerados ligados às mensagens retidas; não equivale a apagar anexos originais ou registros contábeis de consumo.

## Limites e recuperação

Máximo de 100 mensagens salvas por conversa. Até 40 mensagens anteriores seguem no contexto do modelo, com até 12.000 caracteres por mensagem histórica. O chat envia o texto da mensagem nova inteiro, sujeito ao limite HTTP de 3 MiB por requisição e à capacidade de contexto do modelo. Texto anexo até 80.000 caracteres por arquivo no contexto. Resposta até 10.000 tokens, oito chamadas de ferramenta e oito artefatos de até 20 MB.

Reservas e cotas de mensagens permanecem. Uma resposta concluída consome uma mensagem; páginas da leitura inicial são registradas sem limite ou desconto de saldo. Documentos textuais têm leitura local; PDF/imagem/Office têm leitura inicial Luna e o original é disponibilizado ao modelo para a tarefa. Prompts estáveis aproveitam cache do provedor; tokens e tipos de ferramenta entram no registro de uso. As tarifas novas e as cobranças específicas de ferramentas precisam de cadastro no painel para apuração financeira completa; mensagens não representam custo fixo de inferência.

Sair/recarregar não cancela a tarefa: ela continua neste processo e o histórico permite acompanhar o resultado. Parar cancela explicitamente apenas a tarefa do dono. Falhas conhecidas liberam a reserva; resultado persistido com conclusão contábil incerta permanece reservado para reconciliação, sem repetir automaticamente. Após reinício do servidor, tarefa em execução aparece interrompida; não há fila durável que retome chamadas automaticamente. Exclusão de conversa em execução é bloqueada.

Uma instância de aplicação é o limite atual do controle de tarefas em memória e do volume. Para múltiplas réplicas, usar armazenamento compartilhado e coordenação durável antes de escalar.

## Validação

`node --test test/general-chat.test.mjs test/chat-documents.test.mjs test/chat-request.test.mjs` e `node scripts/check-general-chat-ui.mjs` usam armazenamento temporário/PGlite e SDK fictício. O segundo serve a interface e os handlers reais; valida desktop/mobile, modelos, SSE, anexos, downloads, sandbox, fontes, imagem, links sem fluxo, cancelamento, retomada e isolamento. `AUDITA_UI_ASSET_ROOT` permite repetir com os arquivos consolidados da main; `--serve` disponibiliza a mesma fixture para validacao pelo navegador conectado, sem lancar outro navegador.

Chamadas reais de teste, com dados fictícios e sem banco de produção: modelos Sol/Luna, busca web, geração/edição de imagem, Word/Excel, cálculo e PDF/HTML/CSV. PDF comparativo renderizado e conferido. Publicação no GitHub/produção é uma etapa separada.

## Entrega da reunião de 08/10

Consulte [meeting-20261008.md](meeting-20261008.md) para decisões, testes, limite estimado de processamento e dependências externas. Transcrição usa AUDITA_CHAT_AUDIO_MODEL (padrão gpt-transcribe), com registro de duração e custo. Sem voz em tempo real.

## Entrada para exames
- O card de exames abre `#laudos-exames`, uma conversa própria no serviço, sem abrir o chat geral. Reutiliza somente autenticação, acesso à IA e processamento de documentos; não cria outra chave.
- Aceita vários PDFs, PNGs e JPEGs; exige um exame inicial e confirmação de autorização para enviar dados de saúde à OpenAI. O aceite é renovado para novos arquivos ou conversa.
- A orientação solicita explicação informativa, referências do documento e limitações, sem diagnóstico ou prescrição. Não é laudo médico.
- O formulário aceita descrição opcional e perguntas posteriores. Dados em tela são limpos na mudança de sessão; respostas continuam persistidas pelo backend da conta.

## Anexos por arrastar e soltar
- Arquivos podem ser soltos na area da conversa; destaque visual indica o destino. Ficam na lista de anexos para revisao antes de enviar, pelo mesmo fluxo do seletor. Durante processamento, novos anexos ficam bloqueados. Arrastar texto nao e interceptado.
- Cada arquivo pendente tem botao Remover individual; ao excluir, o foco vai ao proximo anexo ou ao seletor. Remocao bloqueada durante processamento.

## Retorno imediato no envio
- A mensagem e os nomes dos anexos aparecem na conversa assim que o acesso e confirmado, antes da leitura; o campo e limpo e a rolagem existente acompanha a atividade.
- Falhas na leitura recuperam o texto se o campo estiver vazio e devolvem somente os arquivos ainda nao processados; documentos ja lidos permanecem vinculados. Novo rascunho digitado durante a operacao e preservado.
- Erros documentais exibem uma orientacao por codigo conhecido e o codigo seguro de diagnostico, sem revelar mensagens internas do servidor.
