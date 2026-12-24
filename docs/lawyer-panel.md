# Painel de advogados

## Distribuição dos novos protocolos

Com a migração de `db/schema.sql` aplicada, o superadministrador consulta a regra global por GET em /api/super-admin/lawyer-routing. Para ativar, use PUT na mesma rota com JSON {"lawyerId":123} e o ID numérico de um advogado ativo. Para desativar, use {"lawyerId":null}. A configuração fica no banco de cada ambiente.

A atribuição ocorre na criação do pedido. Reenvios e casos existentes mantêm o responsável. Em Dívidas Bancárias, a revisão apresenta o advogado configurado antes da assinatura. Procurações anteriores com outro advogado mantêm o acesso restrito ao indicado. Se o responsável configurado estiver inativo ou perder o perfil, os novos pedidos voltam à fila manual. A regra não altera conversas nem envia documentos aos tribunais.

## Cobranças no cartão

Após assumir o atendimento, o responsável pode conferir o laudo por fatura e os documentos recebidos. Antes de protocolar, confira os poderes de representação, a qualificação profissional e os instrumentos assinados. A inclusão da peça não corrige nem altera os documentos recebidos do titular.

1. Em **Atendimentos**, abra o caso e consulte **Conferência das faturas**. Confira os documentos ausentes e o cálculo com o cliente.
2. Em **Anexar a petição inicial**, escolha a peça revisada em PDF de até 12 MB e digite o valor da causa conforme a petição. Selecione **Salvar para a extensão**. Somente o advogado responsável pode salvar enquanto o caso estiver em atendimento. Se a versão tiver mudado, atualize a fila antes de repetir.
3. Confira o PDF combinado, que começa pela peça e inclui laudo, identificação, comprovante, procuração e faturas. A petição original permanece disponível separadamente. Para documentos com assinatura digital, preserve sempre o arquivo original. O contrato permanece separado.
4. Na extensão, atualize **Minhas petições** e reabra o caso. Enquanto a peça não for salva, o título indica **Petição pendente** e o valor da causa fica vazio. Após a revisão, a extensão usa o valor informado pelo advogado. O PDF completo do cliente começa pelo laudo, seguido da minuta gerada a partir dos dados do atendimento e do modelo do banco, inclusive em solicitações anteriores. A peça privada salva pelo advogado permanece restrita ao responsável. O relatório resumido contém apenas o laudo.
5. Confira o processo e os anexos no tribunal. A assinatura e o protocolo são atos do advogado. Registre o número no painel somente depois de receber o comprovante.

## Audita Advocacia para Chrome no Windows

A aba **Extensão** na Área do advogado oferece o ZIP 0.9.0 para advogados e superadministradores em `/api/advogados/extensao`. A fila e os campos de cada caso continuam restritos ao advogado responsável. A distribuição inclui os arquivos da extensão na raiz, o instalador da ponte para Windows e as instruções de uso. Os ensaios automatizados ficam separados da extensão.

O endereço `/?aba=extensao#advogados` abre a guia depois da autenticação. A contagem considera somente as petições em aberto do próprio advogado. O botão leva aos casos atribuídos ou aos disponíveis quando a fila está vazia. Se a consulta falhar, a guia exibe o erro. O superadministrador pode baixar o ZIP, mas a fila da extensão exige o perfil de advogado.

No atendimento, **Preparar com o agente** mostra o código de oito caracteres usado em **Minhas petições** na extensão. O guia abre em outra aba para preservar a revisão. A navegação começa no painel lateral do Chrome. O filtro **Petições com documentos** reúne Itaú e Dívidas Bancárias. O nome do serviço vem de `module_label` e os casos antigos continuam identificados como Itaú / JEC.

Use Chrome 120+, Node.js 20+ e .NET Framework 4 no Windows. Extraia todo o ZIP em uma pasta vazia e permanente. Execute `1-INSTALAR-AUDITA.cmd`. Em `chrome://extensions`, ative o modo do desenvolvedor e clique em **Carregar sem compactação**. Selecione a mesma pasta do instalador e do `manifest.json`. É normal o seletor exibir apenas pastas. Em uma atualização, extraia em outra pasta, execute o instalador e remova a versão anterior no Chrome antes de carregar a nova.

A ponte usa [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) somente com o ID da Audita. O instalador compila o utilitário de proteção com o .NET Framework. No rodapé da extensão, abra **Configurar API**, cole sua [chave do projeto](https://platform.openai.com/api-keys) e clique em **Validar e salvar**. A validação consulta o modelo `gpt-5.4-mini` sem enviar conteúdo dos casos. O projeto precisa de leitura de modelos, criação de respostas e saldo disponível. **OpenAI** permite testar, substituir ou remover a chave.

A chave é transmitida à ponte por mensagem nativa, sem armazenamento no Chrome. A ponte guarda o segredo em `openai.dpapi`, protegido pela DPAPI do usuário atual. Use um usuário do Windows por advogado, pois os perfis do navegador desse usuário compartilham a ponte. O botão de remoção e a desinstalação da ponte apagam a cópia local. A revogação é feita na OpenAI. Na pasta extraída, use `node .\ponte\instalar.mjs --verificar` para conferir os pré-requisitos sem instalar ou `node .\ponte\instalar.mjs --remover` para remover a ponte.

Nos casos de cartão com petição pendente, o advogado pode consultar o laudo e os anexos. Para iniciar, revise a minuta no atendimento, anexe a petição inicial em PDF e informe o valor da causa em **Salvar para a extensão**. Atualize **Minhas petições**. Se a revisão mudar durante a sessão, reabra o caso e confira o novo documento.

### Operação pelo agente

- **Minhas petições** consulta a Audita online no mesmo perfil do Chrome. A extensão lista somente pedidos atribuídos em aberto. Confira o atendimento, o tribunal sugerido pela UF e o sistema da comarca. Nos tribunais fora do DF a IA escolhe entre controles identificados na página e o advogado confirma preenchimento e avanço.
- **Nova ação no PJe** inicia o agente visual do TJDFT com documentos do escritório. Em casos da fila do DF, use **Iniciar no PJe** e confira os dados antes de autorizar o preenchimento. Confira a [circunscrição](https://www.tjdft.jus.br/pje/consulta-de-circunscricoes-judiciarias), a classe, os assuntos, as partes e o valor. O PDF completo pode incluir contratos privados, procuração e originais.
- **Juntar documentos** segue a referência do advogado em autos existentes. O agente reutiliza a aba ativa oficial de primeiro grau ou abre o portal. Após o login, o advogado localiza o processo e confere partes, número e vara. O agente pode abrir a seção de juntada, selecionar Petição e Arquivo PDF. O advogado usa Adicionar para a peça e o outro Adicionar em Anexos para arquivos complementares. **Classificar um anexo do PJe** permite buscar nomes localmente, selecionar o arquivo e autorizar tipo e descrição. A extensão confere a linha e os campos vazios antes de aplicar.
- **Alt+Shift+V**, com a aba do PJe ativa, concede [acesso temporário à captura](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) e prepara a prévia. Se o PJe abrir outra aba, confira o processo antes de retomar nessa aba. O atalho pode ser configurado em `chrome://extensions/shortcuts`.
- **Compartilhar e iniciar** autoriza até 12 imagens em seis minutos. Cada decisão da [API da OpenAI](https://developers.openai.com/api/docs/guides/images-vision) considera a imagem tratada da área visível, coordenadas, modo, chaves dos campos disponíveis e ações anteriores. A ocultação pode falhar. Não autorize se houver conteúdo que não possa ser compartilhado com a OpenAI. A ponte processa a imagem em memória. O chat e o agente usam a Responses API com `store:false`, diretamente do computador. O projeto da chave paga pelo uso. Não há fallback para o Codex. A extensão valida aba, documento, ação e alvo e evita substituir dados preenchidos.
- **Pausar** interrompe novas ações. Uma consulta já iniciada pode terminar. Ações já aplicadas podem ficar gravadas. Em caso de mudanças no portal, login, CAPTCHA, certificado ou controle ambíguo, o advogado deve conferir a tela. O agente não escolhe competência, não anexa arquivos reais, não assina e não protocola. Confira o sigilo, o teor das peças, o resultado nos autos e o recibo. Registre o número pessoalmente.
- O chat envia à API da OpenAI a pergunta, contexto de navegação e até sete mensagens anteriores. Não digite senhas nem dados de clientes. Use `/petições`, `/pje`, `/pausar` e `/retomar` como comandos separados. **Nova conversa** encerra a navegação e limpa o histórico do painel.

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
