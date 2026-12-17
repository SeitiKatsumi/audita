# Painel de advogados

## Distribuição dos novos protocolos

Com a migração de `db/schema.sql` aplicada, o superadministrador consulta a regra global por GET em /api/super-admin/lawyer-routing. Para ativar, use PUT na mesma rota com JSON {"lawyerId":123} e o ID numérico de um advogado ativo. Para desativar, use {"lawyerId":null}. A configuração fica no banco de cada ambiente.

A atribuição ocorre na criação do pedido. Reenvios e casos existentes mantêm o responsável. Em Dívidas Bancárias, a revisão apresenta o advogado configurado antes da assinatura. Procurações anteriores com outro advogado mantêm o acesso restrito ao indicado. Se o responsável configurado estiver inativo ou perder o perfil, os novos pedidos voltam à fila manual. A regra não altera conversas nem envia documentos aos tribunais.

## Audita · Assistente jurídico para Chrome (Windows)

### Piloto do PJe de primeiro grau do TJDFT

Na versão 0.7.0, **PJe · Brasília e DF** ou `/pje` abre o piloto. O agente visual requer a ponte atualizada do Codex para Windows. O roteiro manual funciona sem ela. **Explicar esta etapa** repete a orientação local no DF. Uma pergunta ao Codex inclui o nome fixo da etapa. Não digite informações de clientes.

- **Iniciar pela Audita** usa a fila no mesmo perfil do Chrome. Em um caso do DF clique em **Iniciar no PJe**. Confira os dados, o PDF completo, a procuração e os originais. O PDF pode incluir anexos privados. Prepare a peça adequada e confira as assinaturas. O painel não separa automaticamente as páginas.
- **Iniciar com PDF próprio** usa o cadastro de processo novo, sem consultar casos da Audita. Revise a jurisdição, classe, assuntos, partes e características no PJe. A sugestão por bairro da fila, quando disponível, é uma referência. Compare a peça com o comprovante e a [consulta de circunscrições do TJDFT](https://www.tjdft.jus.br/pje/consulta-de-circunscricoes-judiciarias). Não há seleção automática de competência.
- **Juntar em processo existente** segue a demonstração de 16 de dezembro. Confira o processo e abra **Juntar documentos** nos autos. Confira o tipo **Petição** e o modo **Arquivo PDF**. O primeiro **Adicionar** recebe a peça. O de **Anexos** recebe os documentos complementares. Confira o tipo, a descrição e o sigilo de cada arquivo. A assinatura pode efetivar a juntada. Verifique o resultado nos autos antes de repetir qualquer operação.
- **Treinar a juntada** abre uma página interna. Use o roteiro para selecionar o tipo e o PDF. Os dois botões **Adicionar** simulam arquivos. Aplique o tipo e a descrição da certidão. **Conferir treino** verifica os campos sem acesso ao tribunal, envio ou assinatura.

No uso real, autentique-se no PJe e clique em **Vincular aba ativa do PJe** no painel. O acesso opcional se limita a `https://pje.tjdft.jus.br/pje/` para as ações do DF. Repita se o PJe abrir outra aba. A recusa de permissão mantém as instruções manuais. A navegação do roteiro só altera o painel. No roteiro manual, cada ação exige um comando separado. Confira a confirmação antes de preencher. O portal pode gravar imediatamente.

**Agente visual.** Com a aba vinculada ou o treino em primeiro plano, pressione **Alt+Shift+V** para conceder [acesso temporário](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) à [captura da área visível](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab). Se necessário, configure o atalho em `chrome://extensions/shortcuts` ou clique no ícone da Audita. Selecione **Iniciar agente visual**, verifique a prévia local e use **Compartilhar e iniciar** somente se puder compartilhar imagens da aba com a OpenAI. Revise o caso antes de permitir o uso dos dados na inicial. Em **Definir tipo e descrição de um anexo**, indique o arquivo e os campos antes de iniciar uma rodada para esse anexo.

O [Codex CLI](https://developers.openai.com/codex/cli/reference/) recebe uma imagem tratada a cada decisão, com etiquetas de coordenadas, modo, nomes das chaves disponíveis e histórico de ações e posições. Os valores para preencher vêm do painel e são aplicados localmente. A extensão tenta ocultar textos desconhecidos, valores, documentos e imagens antes do envio. A máscara pode falhar. Feche documentos e use o roteiro manual se houver dados sigilosos. A ponte usa arquivos temporários para a imagem e o esquema de resposta, com limpeza ao fim de cada chamada. Uma rodada permite até 12 imagens em seis minutos. **Pausar** impede novas ações. Uma imagem já enviada ainda pode ser processada.

O Codex escolhe uma ação por imagem. O Chrome confere a aba, a marca da captura, o estado do documento, a posição e o controle real antes de executar. Acompanhe o cursor virtual e o histórico no painel. O agente pode rolar, abrir menus e seções reconhecíveis, selecionar o tipo e o modo PDF, preencher campos autorizados vazios e parar para revisão. Botões de envio, scripts de página não reconhecidos, controles ambíguos, outros quadros, certificados e decisões jurídicas exigem intervenção. No treino, os dois botões de adicionar e a conferência são fictícios. No PJe, o advogado escolhe e junta os arquivos, verifica o resultado e decide se assina ou protocola. Após uma pausa, confira a tela e inicie outra rodada.

Use **Ler nomes dos anexos desta aba** para escolher um arquivo já anexado. A extensão compara posição e nome antes de alterar campos vazios. Nenhum documento é enviado ao chat. Se o controle não for reconhecido, continue manualmente. A extensão não seleciona arquivos, não assina, não protocola, não cadastra o Push e não marca o atendimento como protocolado. Confira o recibo e registre o número na Área do advogado. O piloto ainda exige validação pelo advogado na sessão autenticada. A gravação mostra uma juntada e não demonstra a distribuição inicial.

### Conversa e navegação

A versão 0.7.0 abre no chat. Digite uma pergunta e pressione **Enter**. **Shift+Enter** insere uma linha. O botão **+** reúne os atalhos. Durante uma navegação, use **Explicar esta etapa** para perguntar ao Codex o que aconteceu e o que falta. Expanda o histórico da atividade para rever os passos e as justificativas curtas baseadas nos controles reconhecidos.

Os comandos individuais são `/petições`, `/tjsp`, `/simular`, `/pausar` e `/retomar`. Respostas do chat nunca executam ações. O cursor virtual identificado como Audita destaca os controles antes de agir. Você mantém o controle do mouse. Clicar, digitar ou rolar a página enquanto a Audita avalia um alvo interrompe essa ação. Com redução de movimento, o cursor aparece diretamente no alvo.

**Nova conversa** encerra a navegação e limpa a conversa do painel. **Parar resposta** descarta a resposta pendente. A chamada já iniciada pode consumir a cota do Codex.

### Testar com as petições fictícias

Em **Minhas petições**, abra **Petições fictícias** e use o filtro **Estado** para selecionar uma das 27 minutas, uma por UF. Campinas (TJSP), Belo Horizonte (TJMG) e Brasília (TJDFT) continuam no início da lista. **Simular** preenche os campos do exemplo em uma aba interna sem conexão com o tribunal. Fora do teste público do TJSP, os links externos abrem o sistema indicado sem automação. Confirme a competência e o portal adequado antes de qualquer uso real. Não entre para continuar o teste. Os exemplos ficam fora da contagem e do banco da Audita.

Os atalhos de teste funcionam sem entrar na Audita. **Ver petição fictícia** abre a demonstração DEMO-SP-001 de Campinas com valor de R$ 250,00. O exemplo fica no pacote da extensão, separado da fila de clientes.

- **Navegar no TJSP** solicita permissão apenas para `www.tjsp.jus.br`. O Codex identifica o acesso cível do JEC na [página oficial do eproc](https://www.tjsp.jus.br/eproc). A única navegação permitida nesse modo é abrir o endereço público do eproc de primeiro grau, sem parâmetros. A extensão encerra a automação nessa transição. Não entre no tribunal para continuar a demonstração.
- **Simular preenchimento** ou **Continuar no simulador** abre uma página interna. O Codex escolhe as ações, a extensão preenche somente os valores de exemplo e para na revisão. A página não possui formulário de envio. O botão **Protocolar** fica desativado. O simulador não reproduz a área autenticada do TJSP.
- **Pausar** interrompe o fluxo. Clique em **Encerrar** e escolha outro teste em **+**. Se houver atualização da ponte, reinstale-a e recarregue a extensão antes de iniciar.

### Instalar e usar com a fila documental

1. Para o chat e os atalhos que dependem do Codex, use Node.js 20+ e o Codex atualizado, com sua própria conta conectada. Execute `.\instalar.ps1` em `extensao-advogado/codex` pelo PowerShell. Para atualizar a ponte após uma mudança do executável do Codex, repita a instalação. Para remover, use `.\instalar.ps1 -Remover`.
2. No Chrome 120+, abra `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione `extensao-advogado/chrome`. Clique no ícone da Audita para abrir o painel lateral.
3. Entre na [Área do advogado](https://app.auditainteligente.com.br/#advogados) com o mesmo perfil do Chrome. O padrão é **Audita online**. Em **Minhas petições**, clique em **Trocar servidor** para consultar o ambiente local na porta 3000. Cada ambiente exige sua própria sessão.
4. Abra **Minhas petições** na extensão. Os pedidos atribuídos automaticamente já aparecem ao carregar ou atualizar a lista. Para pedidos da fila manual, assuma o atendimento na Audita primeiro. Ela mostra as petições da fila documental (Itaú e Dívidas Bancárias) em `claimed` atribuídas a você. Confira o identificador, o PDF, a competência e o sistema da comarca antes de clicar em **Iniciar**. O tribunal é uma sugestão pela UF do cadastro. Autorize o domínio escolhido no Chrome.
5. No DF, siga o roteiro acima. Nos demais destinos, a extensão abre uma aba e opera somente nela. Autentique-se pessoalmente e clique em **Retomar navegação**. **Pausar** descarta decisões pendentes. Intervenção no formulário, troca de aba, campos ambíguos, CAPTCHA e assinatura exigem conferência. A extensão trabalha com controles HTML visíveis do quadro principal. Em telas não reconhecidas, avance manualmente e retome na mesma aba.
6. Para preenchimento, a rota privada `GET /api/advogados/jobs/:id/filing-fields` exige o advogado responsável e o caso em aberto. Revise o destino e os campos no painel. Confirmar o preenchimento insere dados no portal, que pode gravá-los imediatamente. Confira os valores no próprio formulário. Classe, competência, anexos, assinatura e protocolo são manuais. O PDF pode conter contrato de honorários e documentos pessoais. Selecione apenas os arquivos revisados. Após o envio, registre o número na Área do advogado.

A ponte [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) aceita apenas o ID desta extensão e executa [Codex CLI](https://developers.openai.com/codex/noninteractive/) por ação com sessão efêmera. Consome a cota da conta local. Na navegação geral fora do agente visual, o Codex recebe o sistema e códigos de ações disponíveis e já realizadas. O Chrome valida e executa a escolha. O compartilhamento de capturas fica restrito ao agente visual autorizado do DF.

No chat, o Codex recebe a pergunta, até sete mensagens anteriores e indicadores de modo, etapa, ação atual ou motivo de pausa e até doze ações concluídas. Não digite dados pessoais, sigilosos ou credenciais. A conversa fica na memória do painel até você fechá-lo, trocar de servidor ou iniciar outra conversa.

Os endereços de primeiro grau em `tribunais.js` têm permissão opcional por domínio. O [catálogo do PJe](https://www.pje.jus.br/navegador/), as páginas estaduais, incluindo [TJSP](https://www.tjsp.jus.br/eproc), [TJBA](https://www.tjba.jus.br/portal/pje-do-tjba/), [TJES](https://www.tjes.jus.br/pje/1o-grau/) e o [cronograma do TJRJ](https://www.tjrj.jus.br/pt/eproc/cronogramas), orientam a seleção. A disponibilidade de um endereço não comprova a habilitação da comarca nem a automação do portal autenticado. As validações usaram páginas e casos fictícios.

## Conversas encaminhadas pela IA

O chat flutuante oferece o encaminhamento apenas após uma resposta da IA a um relato pessoal de risco jurídico imediato. O cliente confirma o compartilhamento do texto da conversa. Anexos, arquivos gerados e outras conversas ficam fora da caixa de entrada. A fila não é plantão nem protocolo judicial.

Aplicar `db/schema.sql` para criar `audita_support_chats`. O registro mantém o texto encaminhado e as mensagens posteriores cifrados com a chave do chat. Preservar a chave e o banco no backup. A fila central mostra ao advogado apenas código, situação e horário até a atribuição atômica. Só o cliente de origem e o advogado responsável acessam a conversa. Encerrar bloqueia novas mensagens.

## Gestão diária

A aba **Gestão diária** abre no dia atual de Brasília e atualiza a cada minuto. Use a data para consultar dias anteriores e **Hoje** para voltar ao acompanhamento atual. O superadministrador vê a equipe e a fila. O advogado vê seus próprios atendimentos. A consulta `GET /api/advogados/daily?date=AAAA-MM-DD` não fornece textos, dados de clientes, arquivos nem números de protocolo.

- **Casos com documentos** conta recebimentos, atribuições e protocolos registrados no dia. A espera média mede o tempo do recebimento à atribuição, para casos assumidos no dia. Pendências anteriores são os casos assumidos em dias anteriores que seguem sem protocolo. Os saldos consideram o fim do dia escolhido ou a última atualização de hoje.
- **Conversas encaminhadas pela IA** separa a fila de chat dos casos com documentos. A média considera o intervalo do encaminhamento à primeira resposta do advogado, para as primeiras respostas dadas no dia. Conversas anteriores à migração podem ter atribuição ou tempo de resposta desconhecidos. Horários ausentes ficam fora da média.
- **Atividade nos outros serviços** conta eventos do responsável atual e casos distintos movimentados no dia em PIS/PASEP, isenção de IR e contas de luz, conforme disponibilidade e acesso ao módulo. Mudanças de responsável podem afetar esse recorte. Eventos do cliente e do sistema ficam de fora.

## Atendimentos com documentos

- `/advogados` usa o login existente. O superadministrador atribui o perfil **Advogado** a uma conta cadastrada; cadastro público não concede esse acesso.
- A fila central abrange clientes de diferentes contas. Só o advogado responsável pode consultar os documentos de um caso atribuído a ele. O superadministrador pode acompanhar a fila e abrir documentos de casos que ele próprio enviou na mesma conta. Essa permissão não dá acesso às conversas da caixa de entrada nem ao preenchimento da extensão.
- `POST /api/jec/petitions/submit` valida cadastro, revisão, aceite eletrônico, identidade, residência e presença dos documentos de origem indicados na análise. Gera e salva o conjunto em uma única operação no PostgreSQL antes de confirmar ao cliente.
- Repetir o mesmo envio pelo mesmo usuário conserva a solicitação e seus documentos originais. O número exibido ao cliente é o identificador interno; ainda não é protocolo judicial.
- Estados: `queued` → `claimed` → `filed`. A atribuição é atômica. A conclusão registra o número informado pelo advogado, sem verificação automática no tribunal.
- Aplicar `db/schema.sql` antes de ativar a interface. Sem PostgreSQL disponível, o envio falha explicitamente; não há fila temporária em memória. PDFs, aceites e anexos ficam na tabela `audita_lawyer_jobs` e devem integrar o backup do banco.
- A representação nos documentos e o protocolo continuam sujeitos à revisão do advogado. Esta alteração não automatiza acesso, assinatura ou envio nos tribunais.
- Conclusao Itau: o cliente ve resumo salvo junto ao PDF e pode visualizar/abrir/baixar a peticao completa em `GET /api/jec/petitions/:id/pdf` (`?download=1` para baixar). A consulta exige simultaneamente usuario e tenant proprietarios; administrador nao recebe acesso cruzado. O download compõe o report_pdf com a procuração e os documentos de origem já salvos, para cliente e advogado, sem nova IA/encaminhamento. PDFs e imagens são incluídos como páginas; os originais ficam também incorporados como anexos. Atendimentos antigos usam os mesmos documentos persistidos; dados ausentes ou inválidos não são substituídos por documentos inventados. Continua disponivel depois de o advogado assumir/protocolar. Resumo salvo no JSON claimant, sem migracao; reenvio idempotente preserva valores e arquivo originais. Solicitacoes antigas sem resumo mantem o PDF sem valores inventados.

## Verificação

`node --test` executa os testes existentes e as regras de acesso. O teste SQL de `test/lawyer-queue.test.mjs` também roda quando `TEST_PGLITE_MODULE` aponta para a URL de arquivo de `@electric-sql/pglite/dist/index.js`, instalado em um diretório temporário fora do projeto. Ele verifica persistência após reabertura, idempotência, disputa pela atribuição e acesso aos documentos. Não usar banco de produção para testes.

Na conclusao Itaú, a previa embutida fica no desktop; em telas pequenas, Abrir PDF completo e Baixar PDF acessam o mesmo arquivo. Sair/trocar de conta remove a previa e o resumo da tela; respostas antigas de preparacao/envio nao restauram documentos do usuario anterior.
