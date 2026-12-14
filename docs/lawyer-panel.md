# Painel de advogados

## Extensão Audita · Petições (Windows)

### Testar com a petição fictícia

Na versão 0.2.0, o cartão **Teste · TJSP** funciona sem entrar na Audita. **Ver PDF** abre a demonstração DEMO-SP-001 de Campinas com valor de R$ 250,00. O exemplo fica no pacote da extensão, separado da fila de clientes.

- **Testar acesso ao TJSP** solicita permissão apenas para `www.tjsp.jus.br`. O Codex identifica o acesso cível do JEC na [página oficial do eproc](https://www.tjsp.jus.br/eproc). A única navegação permitida nesse modo é abrir o endereço público do eproc de primeiro grau, sem parâmetros. A extensão encerra a automação nessa transição. Não entre no tribunal para continuar a demonstração.
- **Simular preenchimento** ou **Continuar no simulador** abre uma página interna. O Codex escolhe as ações, a extensão preenche somente os valores de exemplo e para na revisão. A página não possui formulário de envio. O botão **Protocolar** fica desativado. O simulador não reproduz a área autenticada do TJSP.
- **Assumir controle** interrompe o fluxo e **Voltar às petições** permite repetir o teste. Se houver atualização da ponte, reinstale-a e recarregue a extensão antes de iniciar.

### Instalar e usar com a fila documental

1. Use Node.js 20+ e o Codex atualizado, com sua própria conta conectada. Execute `.\instalar.ps1` em `extensao-advogado/codex` pelo PowerShell. Para atualizar a ponte após uma mudança do executável do Codex, repita a instalação. Para remover, use `.\instalar.ps1 -Remover`.
2. No Chrome 120+, abra `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione `extensao-advogado/chrome`. Clique no ícone da Audita para abrir o painel lateral.
3. Entre na [Área do advogado local](http://localhost:3000/#advogados) no mesmo perfil do Chrome. Em **Local**, a extensão consulta a porta 3000. O seletor **Audita** destina-se ao servidor publicado e requer a rota nova para preencher dados. O acesso usa a sessão da Audita, sem copiar cookies ou senhas.
4. Assuma o atendimento na Audita e atualize a fila da extensão. Ela mostra as petições da fila documental (Itaú e Dívidas Bancárias) em `claimed` atribuídas a você. Confira o identificador, o PDF, a competência e o sistema da comarca antes de clicar em **Iniciar**. O tribunal é uma sugestão pela UF do cadastro. Autorize o domínio escolhido no Chrome.
5. A extensão abre uma aba e opera somente nela. Autentique-se pessoalmente e clique em **Retomar com Codex**. **Assumir controle** descarta decisões pendentes. Intervenção no formulário, troca de aba, campos ambíguos, CAPTCHA e assinatura exigem conferência. A extensão trabalha com controles HTML visíveis do quadro principal. Em telas não reconhecidas, avance manualmente e retome na mesma aba.
6. Para preenchimento, a rota privada `GET /api/advogados/jobs/:id/filing-fields` exige o advogado responsável e o caso em aberto. Revise o destino e os campos no painel. Confirmar o preenchimento insere dados no portal, que pode gravá-los imediatamente. Confira os valores no próprio formulário. Classe, competência, anexos, assinatura e protocolo são manuais. O PDF pode conter contrato de honorários e documentos pessoais. Selecione apenas os arquivos revisados. Após o envio, registre o número na Área do advogado.

A ponte [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) aceita apenas o ID desta extensão e executa [Codex CLI](https://developers.openai.com/codex/noninteractive/) por ação com sessão efêmera. Consome a cota da conta local. O modelo recebe o sistema e códigos de ações disponíveis e já realizadas. O Chrome valida e executa a escolha. Não enviamos ao modelo HTML, capturas, textos de documentos, valores ou credenciais. O histórico visível dura apenas durante a sessão do painel.

Os endereços de primeiro grau em `tribunais.js` têm permissão opcional por domínio. O [catálogo do PJe](https://www.pje.jus.br/navegador/), as páginas estaduais, incluindo [TJSP](https://www.tjsp.jus.br/eproc), [TJBA](https://www.tjba.jus.br/portal/pje-do-tjba/), [TJES](https://www.tjes.jus.br/pje/1o-grau/) e o [cronograma do TJRJ](https://www.tjrj.jus.br/pt/eproc/cronogramas), orientam a seleção. A disponibilidade de um endereço não comprova a habilitação da comarca nem a automação do portal autenticado. As validações usaram páginas e casos fictícios.

## Conversas encaminhadas pela IA

O chat flutuante oferece o encaminhamento apenas após uma resposta da IA a um relato pessoal de risco jurídico imediato. O cliente confirma o compartilhamento do texto da conversa. Anexos, arquivos gerados e outras conversas ficam fora da caixa de entrada. A fila não é plantão nem protocolo judicial.

Aplicar `db/schema.sql` para criar `audita_support_chats`. O registro mantém o texto encaminhado e as mensagens posteriores cifrados com a chave do chat. Preservar a chave e o banco no backup. A fila central mostra ao advogado apenas código, situação e horário até a atribuição atômica. Só o cliente de origem e o advogado responsável acessam a conversa. Encerrar bloqueia novas mensagens.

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
