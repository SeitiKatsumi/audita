## Instalação da extensão do advogado 0.9.0

O comando `python scripts/package-lawyer-extension.py` gera `distribuicao/Audita-Peticoes-0.9.0.zip` a partir de `extensao-advogado`. Use `--check` para conferir os arquivos sem escrever. O pacote traz o conteúdo de chrome na raiz, ao lado do instalador para Windows. O ID e a origem da ponte permanecem os mesmos. Extraia o pacote antes de testar. Na pasta extraída, `node ponte/instalar.mjs --verificar` valida os requisitos sem instalar. Confira no Chrome o carregamento da pasta que contém manifest.json e a opção **Configurar API**. A instalação requer Node.js 20+ e o compilador do .NET Framework 4 do Windows. A ponte usa a API da OpenAI e a DPAPI do usuário local. Atualize a ponte e a extensão juntas. Conferir também um cartão com e sem a petição revisada.

O painel, a rota autenticada e os dois builds devem referenciar o mesmo ZIP. Conferir o download com perfil de advogado, bloqueio anônimo e ausência de acesso estático. Sem mudança de banco ou ambiente. Para reverter, restaurar o painel e o pacote 0.8.1 juntos. Se já atualizou o conector local, reinstalar também a ponte da versão anterior.

## Revisão de 18/12 e conferência da entrega de cartão

O servidor compara o e-mail do advogado ativo com o cadastro privado. Em produção a segunda opção, após o arquivo configurado por AUDITA_LEGAL_PROVIDER_FILE, é a leitura do registro cifrado em /audita-private/legal-providers. Preservar o volume e a chave. O endpoint de instalação da etapa anterior sai de serviço. Manter os termos e PDFs já aceitos.

A conferência autenticada em /api/jec/petitions/check-delivery é exclusiva do responsável e do conjunto de cinco faturas fictícias da entrega. Recusa dados de aceite. A geração usa prévias sem assinatura. A inclusão, listagem, atribuição e leitura passam pela mesma fila dos demais atendimentos em uma transação revertida antes da resposta. A listagem comum não recebe esse ensaio. O endpoint de envio continua a exigir aceite. Ao validar, conferir a fila do painel, o valor após leitura e o resultado da reversão. Nenhuma chamada ao PJe.

## Provisionamento privado do escritório em 18/12

Preparar a configuração antes da ativação dos termos. O perfil é selado com a chave de perfis do ambiente, em volume privado fora da raiz pública, com identificação vinculada ao advogado selecionado na distribuição. A primeira gravação exige sessão do advogado ativo, a mesma origem e o conteúdo integral aprovado na entrega. O procedimento não aceita substituição. A rota de instalação é retirada na segunda etapa. Preservar o volume e a chave nas atualizações. Não versionar o documento de configuração, os arquivos do titular ou as credenciais.

# Painel do agente de 17/12/2026

O atalho `/?aba=extensao#advogados` requer a mesma sessão do painel. A alteração é de interface, com atualização das referências de advogados.js e advogados.css. O ZIP permanece na versão 0.8.0. Conferir os três arquivos públicos, o acesso do advogado, o download autenticado e a recusa sem sessão. Não há migrações, alterações de ambiente ou volumes. Em caso de regressão do painel, retornar a 7c604af.

# Agente do advogado 0.8.0

A rota autenticada /api/advogados/extensao e o guia no painel usam distribuicao/Audita-Peticoes-0.8.0.zip. O Dockerfile e o captain-definition copiam apenas esse pacote da extensão. Mantida a imagem base do CapRover e a verificação do kit privado. A atualização dispensa mudanças de banco, volumes e variáveis. Verificar download com perfil de advogado, bloqueio sem sessão e integridade do ZIP. Em caso de regressão, retornar à versão c9e0265 da aplicação.

# Publicação de 16/12/2026 pelo Git do CapRover

A entrega de canais e petição Itaú usa a imagem local `img-captain-audita:206` como base do `captain-definition`. Os arquivos da aplicação vêm do Git. Os quatro PDFs privados vêm da imagem e são verificados por SHA-256 durante a montagem, pois o clone automático pode trazer apenas ponteiros LFS. Para atualizar o kit ou trocar de servidor, faça o build completo pelo Dockerfile com LFS hidratado e atualize a base e os hashes. O Dockerfile continua sendo usado pelo CI. Sem alteração de banco, ambiente ou volumes.

# Deploy

## Publicação consolidada de 14/12/2026

O commit [56f6f78](https://github.com/SeitiKatsumi/audita/commit/56f6f78f3de2f36d997e2009ea6f19cfc16bc4f9) foi publicado na imagem 204. Backup prévio `20261214-consolidado/audita.pgdump` no volume privado de backups, com 293.008.871 bytes e 652 entradas. Leitura completa conferida pelo pg_restore. A migração automática estava habilitada. O teste de produção confirmou versão, banco pronto e autenticação. Apenas a versão e o histórico de imagens mudaram na configuração final. O serviço temporário de conferência foi removido preservando o volume.

Durante o envio manual com LFS, conferir a branch monitorada antes do push e restaurá-la ao concluir. O CapRover conservou o token original mesmo ao receber um valor diferente. Houve HTTP 502 temporário nos reinícios. A verificação final retornou HTTP 200.

O novo atendimento usa `audita_support_chats` e o índice `audita_support_inbox` de `db/schema.sql`. Aplicar a criação aditiva quando a migração automática estiver desabilitada. Preservar as chaves do chat, autenticação, volumes e configuração do checkout. Conservar os quatro PDFs LFS reais no pacote privado. A imagem anterior 203 pode voltar a operar mantendo a nova tabela intacta. O aplicativo entrega a API da extensão, cuja instalação é individual conforme [o guia dos advogados](lawyer-panel.md).

## Ampliação estadual CPF/CNPJ — 16/10/2026

Publicação autorizada pelo usuário, PR29. Cobertura homologada de35 opções CPF/12UFs e14 CNPJ/6UFs;27 portais oficiais complementares, sem promessa de emissão automática nacional.612 testes Node/PGlite aprovados, Chrome desktop/mobile com provedores fictícios e revisão independente concluída. Sem migração, dependência ou mudança de env/volumes. ProcessOnline permanece desativado. Backup atual, imagem de rollback, CI e verificação de saúde/banco/auth/cobertura/ativos pendentes de registro antes da entrega.

Publicado em16/10: PR29/CI38955975049 e main/CI38956390530 aprovados, runtime4367354 e imagem169. Backup PostgreSQL55.593.467bytes/628entradas e configuração verificados em /captain/data/audita-backups/20261016-certificates-release; rollback168.62variáveis/dois volumes preservados e hook temporário removido. Pacote inclui os quatro PDFs LFS reais, com hashes conferidos no container; webhook Git simples não garante esses arquivos. Health200/banco pronto/auth, cobertura35CPF/14CNPJ/27portais, sete assets normalizados e endpoints privados401 aprovados. Chrome autenticado confirmou ES/CNPJ sem consulta/cobrança real. Container healthy; houve No such container/paused no task antigo e recuperação HTTP200; completed posterior não comprovado. Localhost3000 com o mesmo código; túnel do banco local15432 continua indisponível. [Interface conferida](qa/certificates-production-169.png). Registro documental posterior não altera a imagem funcional.

## Publicação final consolidada — 13/10/2026

Usuário autorizou publicar tudo que falta. A versão inclui a soma visível nas contas com liberação individual, preservando descontos e preço de referência, com **Continuar sem pagar** quando a dispensa é válida no servidor. Reúne CPF/CNPJ automático, resultados em texto, bypass de teste e etapa3 de Análise IA já publicados. Sem migração, dependência ou mudança de ambiente/volumes; backup PostgreSQL/config obrigatório e rollback pela imagem159. Verificar CI, serviço saudável/concluído, versão/ativos, banco/autenticação e interface antes da entrega. Em publicação.

Publicado em13/10,21h37 BRT: PR27/CI38490963576 aprovado, runtime8e29f4b e imagem160, Docker completed/healthy e building=false/failed=false. Backup atual em20261013-consolidated-release verificado por pg_restore --list/SHA256, detalhes no STATUS.62variáveis/2volumes preservados, hook temporário removido, bypass habilitado. Smoke/health/banco/auth aprovados, nove assets iguais ao Git e rotas privadas401.23testes pertinentes passaram; Chrome autenticado confirmou seleção/total e três etapas sem buscar dados reais. Todos os arquivos funcionais pendentes agora na main e produção; localhost3000 consolidada e configuração privada preservada. Registro documental não altera a imagem funcional.

## Etapa3 — Análise IA das certidões — 13/10/2026

Continuação autorizada do módulo publicado: etapa própria, análise geral ou de uma fonte concluída (PDF/texto), orientação opcional e relatórios salvos por escopo. Servidor resolve fontes da consulta privada; assinatura, consentimento, orçamento e claim continuam obrigatórios. Sem migração, dependência ou alteração de env/volumes.582 testes Node/PGlite aprovados; Chrome com provedores/IA fictícios confirmou geral, documento PDF, resultado em texto, histórico após recarga e celular390px sem overflow. Verificar backup/config atual, CI, imagem concluída, health/banco/auth e assets antes de concluir. Rollback por imagem158; preservar JSON/banco/documentos. Em publicação.

Publicado em13/10,21h25 BRT: PR25/CI38489881416 aprovado, runtime23e58d8 e imagem159; Docker completed/healthy, building=false/failed=false. Backup PostgreSQL/config verificado (diretório20261013-certificate-ai, detalhes no STATUS);62 variáveis e dois volumes preservados, script temporário removido. Smoke/health/banco/auth aprovados, nove assets iguais ao Git, bypass segue habilitado e endpoints privados401. Chrome autenticado confirmou etapa3 em coleta salva, sem IA ou consulta real. Main local/localhost3000 conciliada com a correção paralela de valor visível, que permanece apenas local fora deste deploy;22 testes pertinentes passaram. Registro documental não altera a imagem funcional.

## Resultados em texto das consultas — 13/10/2026

Continuacao autorizada da emissao publicada: botao Ver resultado em consultas concluidas sem PDF, com dados salvos, abertura no proprio item e status explicito. Mudanca apenas de interface/documentacao/teste, sem migracao, dependencia, chaves ou volumes novos.23 testes pertinentes e Chrome ficticio aprovados. Conferir backup/config atual, CI, imagem concluida, health/banco/auth e assets antes de declarar implantacao; rollback por imagem157, sem restauracao de banco necessaria para esta mudanca. Publicacao em andamento.

Publicado em13/10,21h01 BRT: PR23/CI38487465049 aprovado, runtime3430274, imagem158; Docker completed/healthy e building=false. Backup PostgreSQL/config atual validado por pg_restore --list/SHA256, detalhes em STATUS;62 variaveis e dois volumes preservados, hook temporario removido. Smoke, banco e autenticacao aprovados, nove assets identicos ao Git, bypassReady=true e rotas privadas401. Chrome autenticado confirmou Ver resultado nos dados anteriores e abertura do texto salvo, sem nova busca. Main local/localhost3000 consolidada. Registro documental posterior nao altera o artefato funcional.

## Publicacao consolidada de certidoes — 13/10/2026

Publicacao autorizada de todas as mudancas locais/main: enriquecimento CPF/CNPJ, formulario sem checkboxes duplicados e opcao Continuar sem pagar — teste, incluindo as atualizacoes de links/menu e anexos do chat ja enviadas. Suite Node/PGlite579/579 e Chrome com fornecedores ficticios aprovados. Sem migracoes ou dependencias novas. Backup PostgreSQL/config obrigatorio antes da alteracao; preservar chaves/volumes e adicionar somente AUDITA_CERTIFICATE_TEST_BYPASS_ENABLED=true ao ambiente do app, conforme pedido de testes. Manter imagem/versao anterior para rollback; desligar o flag revoga novas liberacoes. Verificacao final deve confirmar CI, imagem concluida, saude/banco/auth, assets e disponibilidade do bypass sem realizar consulta ou cobranca real.

Publicado em13/10,20h39 BRT: PR21/CI38470103042 aprovado, runtime8fc89f7, imagem157; rollback156/54b915f. Backup privado PostgreSQL/config verificado por pg_restore --list e SHA256, detalhes em STATUS. Preservadas61 variaveis e dois volumes, adicionado apenas o flag de bypass solicitado; script temporario de operacao removido. Swarm retomado sem force apos No such container; completed/healthy, building=false. Smoke aprovado, health200/banco pronto/auth obrigatoria, nove assets iguais ao Git, bypassReady=true e rotas privadas401 sem sessao. Nenhuma cobranca ou consulta externa real de QA. Registro documental posterior nao altera a imagem funcional.

## Reunião de 08/10 — publicada em 09/10/2026

PR19, código/runtime `8fffb98`, CapRover `audita:152`; imagem anterior `151`. 575 testes Node/PGlite aprovados, CI da branch/main verde, Chrome com provedores fictícios até relatório/PDF e mobile sem overflow. Smoke, banco pronto, nove assets iguais ao Git e endpoints privados401 sem sessão. Main local/localhost3000 consolidada. Website68 preservado.

Sem dependências ou migração. Backup PostgreSQL/config validado antes do deploy em diretório privado do servidor, manifest `meeting-20261009-manifest.json`; comparação posterior confirmou env/volumes preservados. Padrões opcionais: `AUDITA_CHAT_AUDIO_MODEL=gpt-transcribe`, `AUDITA_CHAT_USD_BRL=6`; configuração existente não substituída. Nginx suporta corpo de 68 MB. Retorno: selecionar imagem151, preservando banco/chaves/volume.

O primeiro task do Swarm repetiu `No such container`, enquanto o substituto152 já estava healthy. Retomada nativa com `docker service update srv-captain--audita`, sem force, terminou em completed; 502 transitório resolvido e smoke aprovado. Causa recorrente da falha de task ainda merece investigação na infraestrutura; não foi feita alteração global de Docker, rede ou outros apps.

Decisões, orçamento estimado e dependências administrativas/VPS/documento real para custo em [meeting-20261008.md](meeting-20261008.md). Evidência de interface, apenas dados fictícios: [mobile](qa/meeting-certificates-mobile.png).

## Publicacao da reuniao de07/10 -08/10/2026

Publicacao autorizada de app/site: conciliar main6847c3 e trabalho local preservado. Regras30x/10x porfonte, zero10/gratis assinante, desconto30%, dois protestos/dossie, analisesmultiUF com checkout e retorno ao segmento. Reusa JSON criptografado, assinatura/acesso e checkout; sem migracao, novas dependencias, chaves ou volumes. Pedidos antigos mantem preco salvo. Antes/depois: backup PostgreSQL/config, env/volumes, CI, testes/PGlite, Chrome ficticio ate PDF, SHA/assets/health/autenticacao. Sem cobranca/emissao real como teste. Fonte gratuita somente para beneficio vigente validado no servidor, bypass nao qualifica; acesso individual existente preservado. Custos de empresas vinculadas inclusos no pacote, nao adicionar cobranca silenciosa. Sponsor/chaves Audita e franquia cincoCPF dependem de especificacao.

## Publicacao dos encaminhamentos de 06/10 - 07/10/2026

Usuario autorizou publicar app e site consolidados. Codigo77d53d4: selecao de certidoes por UF/Brasil, custo configurado20x, checkout Stripe antes da coleta e retorno com PDF privado; nenhuma migracao, dependencia, chave ou volume novo. Site bcc719e: CTAs das dez paginas encaminham aos modulos correspondentes. Validacao previa:560 testes Node/PGlite,15 do site, typecheck/build e Chrome ficticio ate PDF. Registrar backup, imagens anteriores, CI, SHA/health/assets e paginas publicas depois do deploy. Conferir eventos checkout.session.async_payment_succeeded, async_payment_failed e expired no endpoint existente; nao efetuar cobranca real para teste. Desconto40/50 e recarga Direct Data continuam sem regra/integracao confirmada.


## Publicacao dos segmentos comerciais - 06/10/2026

Usuario autorizou publicar todos os oito novos segmentos e a versao consolidada.
Reutilizam o fluxo de vendedor, com catalogo publico analysis-segments.js incluído
no Dockerfile e na lista publica, finalidade da IA salva por consulta e historicos
separados. Sem migracao, dependencia nova ou alteracao de chaves/volumes. Suite
completa:540 testes aprovados em PGlite; Chrome validou CPF/CNPJ ate PDF com
provedores ficticios. Conferir SHA servido, saude, catalogo/filtros e oito destinos
em producao, preservando o acesso autenticado dos resultados. Imagem anterior
audita:141 (5b7c0d1); rollback pela imagem anterior, sem restaurar banco.

## Publicacao de vendedor CPF/CNPJ - 05/10/2026

Usuario autorizou publicar a entrada por CNPJ e o enriquecimento cadastral por
CPF. Preservar a correcao ca214fd do checkout de teste, configuracao de provedores,
autenticacao e volumes privados. Sem nova dependencia ou migracao. Validar a
versao servida, cobertura empresarial, formulario e acesso privado apos deploy;
os testes completos usam dados e provedores ficticios, sem consultas pagas.

## Publicacao da analise documental - 29/09/2026

Usuario autorizou publicar o fluxo consolidado de IA e PDF do vendedor. Reutiliza
chave/modelo OpenAI existentes e volume privado de PDFs; nenhuma migracao nova.
Conferir `aiReady`, acesso autenticado ao historico e botao de analise das consultas
anteriores, sem repetir consultas pagas. Preservar banco, chaves e volumes; registrar
backup verificado, imagem anterior, SHA servido e validacao apos deploy no STATUS.
Testes de IA usam dados ficticios; publicar nao autoriza iniciar analise externa dos
documentos reais de uma consulta que ainda nao tem consentimento registrado.

## Publicacao da analise do vendedor - 28/09/2026

Publicacao autorizada pelo usuario. O app de producao existente e `audita`, em
`https://app.auditainteligente.com.br`. Preservar banco, chaves, autenticacao e
volumes. Nao ha migracao nova nesta entrega. Configurar
`DIRECT_DATA_SELLER_ENABLED` e conferir `DIRECT_DATA_TOKEN` no ambiente privado,
sem registrar seus valores. Confirmar armazenamento persistente de `storage/pdfs`.

Registrar backup e imagem anterior antes do deploy. Validar saude, versao servida,
catalogo de cobertura e o fluxo autenticado SP ate resultados, PDFs e historico.
Os 13 itens de SP sao sete certidoes, um comprovante PDF e cinco consultas de
dados. A analise consolidada por IA permanece pendente.

Publicado em 28/09: commit8d26f395, CapRover release129, imagem anterior128.
Health/banco/autenticacao verificados. O volume captain--audita-pdfs preserva
/app/storage/pdfs. Uma CNDT real passou pelo app, download e restauracao apos
recarregar; arquivo conferido no volume. O lote completo SP continua pendente
de saldo Direct Data. Consultar docs/STATUS.md antes de anunciar homologacao.

## Plataforma

O deploy sera realizado via CapRover/Docker em VPS propria.

Para portais governamentais que bloqueiam acessos fora do Brasil, o backend e o
Playwright devem rodar em uma VPS com IP brasileiro. O operador pode acessar a
interface de qualquer pais, mas as consultas saem do Chromium do servidor. Veja
o runbook completo em [Deploy Brasil](deployment-brasil.md).

## Estrategia recomendada

```text
feature/* -> Pull Request
develop   -> staging
main      -> producao
```

## CapRover

Criar apps separados:

- `audita-staging`
- `audita-production`

Cada app deve ter:

- variaveis proprias;
- dominio proprio;
- banco proprio;
- logs separados;
- health check;
- deploy rastreavel por commit.

O painel administrativo de dados usa um app Directus separado, com imagem
oficial fixada por versao, porta interna `8055`, HTTPS e volumes persistentes
para `/directus/uploads` e `/directus/extensions`. Ele se conecta ao mesmo
PostgreSQL somente pela rede interna do CapRover e com credencial propria de
menor privilegio.

## Deploy Docker atual

O projeto possui uma primeira versao estatica pronta para build Docker via CapRover:
O projeto possui uma primeira versao web com API Node.js e PostgreSQL pronta para build Docker via CapRover:

- `Dockerfile`
- `captain-definition`
- `.dockerignore`

O container usa Node.js e escuta internamente na porta `8080`.

No CapRover, configurar o app para usar:

- Repository: `https://github.com/SeitiKatsumi/audita`
- Branch de staging: `develop`
- Branch de producao: `main`
- Container HTTP Port: `8080`

Variaveis de staging recomendadas:

```text
APP_ENV=staging
APP_URL=https://SEU_DOMINIO_DE_STAGING
PORT=8080
HOST=0.0.0.0
DATABASE_URL=postgres://audita_app_staging:SENHA@srv-captain--audita-db-staging:5432/audita_staging
AUDITA_AUTO_MIGRATE=true
DB_POOL_MAX=5
DB_SSL=false
AUDITA_AUTH_REQUIRED=true
AUDITA_BOOTSTRAP_ADMIN_EMAIL=admin@seudominio.com
AUDITA_BOOTSTRAP_ADMIN_PASSWORD=SENHA_FORTE
AUDITA_BOOTSTRAP_ADMIN_NAME=Audita Admin
COOKIE_SECURE=true
```

O valor real de `DATABASE_URL` deve ficar somente no CapRover/GitHub secrets, nunca no repositorio.

As variaveis `AUDITA_BOOTSTRAP_ADMIN_*` criam o primeiro usuario administrador. Elas nao devem ser versionadas e precisam usar uma senha forte.

## CI/CD

Pipeline minima:

1. instalar dependencias;
2. validar formatacao;
3. rodar lint;
4. rodar testes;
5. buildar imagem Docker;
6. publicar/deployar conforme ambiente.

## Rollback

Antes de cada deploy em producao:

- confirmar backup recente;
- registrar versao atual;
- validar migracoes;
- definir caminho de rollback;
- executar smoke test pos-deploy.

Smoke test recomendado:

```bash
AUDITA_BASE_URL=https://audita.seudominio.com.br npm run smoke:production
```

Depois de provisionar ou atualizar o Directus, validar tambem:

- `GET /server/health` retorna estado operacional;
- login administrativo funciona via HTTPS;
- as colecoes `audita_*` aparecem sem expor acesso publico anonimo;
- reiniciar o app preserva metadados e uploads;
- nenhuma porta PostgreSQL foi publicada.

## Arquivos esperados

- `Dockerfile`
- `captain-definition`
- `.env.example`
- workflow GitHub Actions em `.github/workflows`

Esses arquivos devem ser criados quando a stack tecnica for definida.

## Publicação consolidada — 20/10/2026

Autorizada pelo usuário. Inclui preços/admin, PGFN com comprovante, expansão estadual validada, processos200, integração ProcessOnline preparada e sidebar compartilhada no chat. Tabelas aditivas audita_certificate_pricing e audita_process_online_*; auto-migração existente da produção preservada. ProcessOnline permanece desativado sem acesso B2B; nenhuma mudança Pix/Stripe. Preservar62variáveis, dois volumes privados, backup PostgreSQL/config, rollback img-captain-audita:172 e os quatro PDFs LFS reais do pacote. Conferir CI, saúde/banco/auth, catálogo36CPF/20CNPJ, preço199 e interface publicada. Em andamento.

Concluída: PR31, imagem173/runtime4c09b55,672/672testes, saúde200/banco pronto/auth obrigatória, backup PostgreSQL validado e retorno172.62variáveis/2volumes/portas/webhook preservados; quatro PDFs privados reais com hashes conferidos. Evidências sanitizadas em S:/CodexBuilds/Audita-release-20261020. ProcessOnline desativado e Pix inalterado. Registro documental não exige reconstruir a imagem.

## 2026-10-21 — Publicação de certidões conjuntas e ajustes locais
Autorizada pelo usuário. Base main8933a1f preservada; inclui catálogo federal CPF/CNPJ em emissão e nove análises, correções sandbox ProcessOnline e versão Itaú mais recente. Sem migração/dependência nova de produção. ProcessOnline segue desativado e credencial test permanece exclusivamente local. Backup atual validado em /captain/data/audita-backups/20261021-rfb-release, pg_dump158264499bytes/644entradas; imagem de retorno176. Snapshot das62variáveis e dois volumes preservado. Publicação e verificações finais em andamento.
Concluída em21/10: PR33/CI39666311293 e main/CI39666555004 aprovados,691/691testes. Imagem177/runtime813ed47; saúde200/banco pronto/auth e catálogo federal CPF/CNPJ nas27UFs conferidos.62variáveis/2volumes/hooks preservados e backup atual verificado. Os quatro PDFs LFS originais foram recuperados da imagem173 com hashes exatos; o177 corrige ponteiros incompletos da imagem176. Nunca publicar GitLFS pointers como PDFs: empacotar objetos reais ou reutilizar somente imagem previamente verificada, com reconferência no contêiner. Não houve homologação paga real das novas certidões.

## 2026-10-22 — Produto de processos completos
Publicacao autorizada, base maincf17e58 e producao180. Mudancas: ofertas por CNJ nas fontes existentes, consulta DirectData Completa para selecao, pedidos de1–20copias por checkout ProcessOnline e valores/custos configuraveis no admin. Schema de pagamentos recebe request_ids e permite valores positivos sem reprecificar pedidos. Preservar env/volumes/Stripe/ProcessOnline conforme snapshot atual, sem chave ou ativacao nova. Suite713/713 e revisao independente aprovadas. Backup PostgreSQL e PDFs LFS reais devem ser verificados antes/depois; CI baixa LFS para nao copiar ponteiros. Deploy e validacao externa em andamento.

Concluida: PR34/main65290fa, CI39826218369 e39827117967 aprovados;713/713 testes. CapRover181, saude200/banco pronto/auth obrigatoria;10assets iguais ao Git e7checagens de privacidade aprovadas apos restauracao final.62variaveis/2volumes/portas/hooks preservados. Backup158545019bytes/652entradas em /captain/data/audita-backups/20261022-processos-release. Pacote full398049280bytes com4PDFsLFS reais locais conferidos por SHA256; Dockerfile original, sem imagem antiga como origem. A imagem180 tinha pointers invalidos, corrigidos no181. Manifesto registrouSwarmcompleted/healthy antes da limpeza do hook;502transitorio de reaplicacao recuperado e smoke final aprovado. ProcessOnline permanece desativado e nenhuma cobranca/consulta real foi feita. Evidencias privadas em S:/CodexBuilds/Audita-release-20261022-processos. Registro final documental local.

Publicacao UI22/10 concluida: PR35/main7ba5b81, CapRover182,21testes/CI aprovados, Chrome e smoke/10assets/7rotas verificados.65variaveis/2volumes/4PDFs preservados. Backup em /captain/data/audita-backups/20261022-ui-release, retorno181. Sem ativacao ProcessOnline ou consultas pagas; evidencias S:/CodexBuilds/Audita-release-20261022-ui.

## 2026-10-26 — PWA e acesso de administradores
Publicacao da versao local autorizada: manifest/icones/instalacao PWA e dispensa de cobranca para perfis admin/super_admin, preservando permissoes e consentimentos. Base de producao190/30eb7e5; rollback190. Preflight detectou quatro pointers LFS invalidos no190 e189; imagem181 ja indisponivel. Usar pacote completo do commit com Dockerfile original e substituir somente pointers pelos quatro objetos LFS locais conferidos por hash. Nao herdar os PDFs quebrados das imagens atuais nem substituir volumes/configuracoes. Registrar backup PostgreSQL/restaurabilidade, testes, commit exato, CI e verificacao HTTPS/manifest/worker/admin anonimo bloqueado. Nenhuma chave, pagamento, consulta externa ou perfil real sera criado/alterado pela publicacao.

Concluida: CapRover191/main44b94e5, CI40382612181 aprovado; pacote completo comprimido362717974bytes com Dockerfile original. Backup159531834bytes/652entradas em /captain/data/audita-backups/20261026-release.758/759 testes aprovados, falha antiga de seletor charge-analysis-ui comprovada na base.14assets e5rotas privadas conferidos; Chrome HTTPS desktop/mobile com PWA instalavel, manifest sem erros, worker ativo e nenhum cache privado.65env/2volumes/portas/hooks preservados; quatro PDFs LFS reais conferidos por hash no191. ProcessOnline continua desativado, sem consulta paga. HTTP200/banco/auth reconferidos apos restauracao de configuracoes; Swarmpaused preexistente nao e declarado como completed. Registro final documental local; sem novo deploy documental.

## 2026-10-26 — PDF da conclusao Itau
Publicacao autorizada: mesma peticao completa salva na fila para o titular autenticado, resumo persistido dos valores e texto de revisao pelo advogado. GET privado exige usuario+tenant; nao muda protocolo profissional. Sem migracao/dependencia/configuracao nova. Base producao191/44b94e5; preservar env/volumes/Stripe/ProcessOnline e PDFs LFS reais, com backup/rollback191. Demais alteracoes locais da coleta ficam fora deste pacote. Validacao HTTPS e publicacao em andamento.

Concluida: CapRover192/runtime248f34d, main248f34dbd9c49aa95e9df604df9cdea1d33fac90/CI40389652747 aprovado;89testes pertinentes e verificacao HTTPS14assets/7rotas privadas aprovados. Backup178122737bytes/652entradas em /captain/data/audita-backups/20261026-itau-release;65env/2volumes/portas/hooks e4PDFs reais preservados. Chrome confirmou modulo publicado; sem dados reais/processamento pago nos testes. Recuperado502transitorio apos restauracao de config, saude final200/banco/auth; Swarm paused preexistente/containerhealthy. Mudancas paralelas da coleta ficaram fora do pacote. Registro final documental local.

## 2026-10-29 — Publicacao consolidada autorizada
- Codex; usuario autorizou publicar a versao mais recente consolidada da main. Escopo: diagnostico TJDFT/DF, coleta paralela e conclusoes documentais ja integradas localmente; manter os ajustes Itau recebidos da main. Sem migracao, nova dependencia de producao ou nova consulta paga. Preservar banco, configuracoes, volumes, documentos e arquivos locais fora do pacote; snapshot/backup, testes em checkout limpo, commit exato e verificacao HTTPS em andamento. Base origin/main4fe6806 e producao195; rollback195. Registro e artefatos em S:/CodexBuilds/Audita-release-20261029.- Preflight: backup PostgreSQL273764264bytes/SHA256 conferido e652entradas restauraveis em /captain/data/audita-backups/20261029-release;65variaveis/2volumes preservados. Imagem195 herdou quatro PDFs LFS como pointers; pacote desta publicacao usara os quatro objetos locais reais com tamanho/SHA256 conferidos. Estado Swarmpaused/No such container preexistente observado; nao declarar convergencia sem nova verificacao. Webhook temporariamente pausado para evitar deploy automatico do Git sem os objetos LFS.
- Validacao inicial em checkout isolado:773testes,772aprovados, uma falha preexistente no teste de interface Itau. Corrigido apenas o seletor do teste, que capturava a secao PIS/PASEP por compartilhar a classe CSS;44/44 testes de interface passaram e suite completa final em andamento. Nenhuma mudanca funcional Itau por essa correcao de teste. Artefatos privados/temporarios fora do commit e pacote.- Publicacao concluida em29/10/2026: main045baaba2d77b38652cbe15a7a9f01e0e0c27426 enviada ao GitHub, CI40928365114 aprovado, CapRover196. Suite final773/773, zero skips; pacote362743186bytes gerado do commit exato, Dockerfile original e quatro PDFs LFS reais. Backup PostgreSQL273764264bytes/652entradas restauraveis, rollback195 e snapshot privado preservados.
- HTTPS apos restauracao final das configuracoes: saude200/runtime045baab/banco pronto/auth obrigatoria;16assets publicos identicos ao pacote, oito arquivos backend identicos no container, quatro PDFs reais com tamanho/header/SHA256 aprovados e sete rotas privadas401/404. Smoke aprovado.65variaveis/2volumes/portas/hooks/webhook originais restaurados sem drift; ProcessOnline segue desativado como antes. Manifesto verificou service completed/containerhealthy; falha transitoria No such container/502 recuperada, origem recorrente de infraestrutura segue fora desta correcao.
- Chrome confirmou formulario publicado com selecao DF, custo/acesso e botao continuar, sem enviar documento/consulta. Main e localhost3000 no mesmo SHA, saude200/banco pronto e configuracao privada local com hash preservado. Nenhuma nova consulta paga, cobranca, migracao ou alteracao de atendimento real. Evidencias S:/CodexBuilds/Audita-release-20261029. Registro final documental local nao altera codigo servido nem exige nova imagem.
- Limites: esta versao preserva diagnostico novo do TJDFT; nao reconstrui motivo apagado da falha DF anterior. Conciliacao tardia de consultas async, recuperacao do PDF TRF1 no atendimento salvo e rotulo de pedidos expirados continuam pendentes da auditoria. Deploy automatico Git do CapRover tem risco comprovado de empacotar pointers LFS; novas publicacoes devem manter pacote completo com objetos reais verificados.

## 2026-10-29 — Reuniao16h05: formulario Itau e limpeza de interface
Publicacao expressamente autorizada.777/777 testes com PGlite aprovados, zero skips; Chrome desktop/mobile e cenarios ficticios de erro/correcao aprovados. Tres etapas no formulario Itau, preservacao de dados/anexos, mensagens por campo e assinatura eletronica identificada. Checkout Itau reconectado e isencao anual/perfis aplicada no servidor; removidos atalhos de teste/custos internos das telas. SP somente orientacao oficial separada, sem nova automacao. Sem migracao/dependencia/preco/env/volume alterados. Backup novo em /captain/data/audita-backups/20261029-meeting-release:273772290bytes,652entradas restauraveis,rollback196. Pacote deve conter quatro PDFs LFS reais; bloquear deploy Git durante push e verificar objetos, backend, HTTPS, auth/banco e assets antes de concluir.

- Publicado e conferido: main4427b96948789edc7edc092e231a53e9873e59f2 enviada ao GitHub/CI40982891821 aprovado, CapRover197, pacote362751707bytes do commit exato com quatro PDFs LFS reais.777/777 testes Node/PGlite, zero skips. localhost3000 serve o mesmo SHA, banco local pronto/auth obrigatoria e cinco assets identicos; configuracao privada com hash preservado.
- HTTPS apos restaurar hooks/webhook originais:200/runtime4427b96/banco pronto/auth obrigatoria,17assets identicos ao pacote, oito arquivos no container e quatro PDFs com tamanho/header/SHA256 validados; sete rotas privadas retornam401/404. Smoke aprovado.65variaveis/dois volumes/portas/hook/webhook mantidos. Nenhuma consulta paga, pagamento, assinatura juridica real ou protocolo. Chrome confirmou modulo Itau e limpeza do custo/atalhos na emissao, aviso SP/link oficial e botao Continuar, sem enviar consulta.
- Limites: validacao do preenchimento/erros/assinatura feita com dados ficticios em formulario extraido do codigo real; nenhuma solicitacao juridica real criada em producao. SP permanece solicitacao separada no portal oficial, nao emissao automatica nova. Precificacao B2B/recarga ProcessOnline e novo preco Stripe do Standard anual dependem alinhamento/configuracao; ProcessOnline continua desativado como antes. Houve502 transitorio durante atualizacoes do Swarm, recuperado no teste HTTPS final; erro recorrente preexistente No such container observado, sem diagnostico estrutural nesta entrega. Registro final documental local, sem novo push/deploy por nao alterar runtime.

## 2026-10-30 — Publicacao consolidada da UI
Usuario autorizou publicar todos os ajustes locais: Central com filtros/icones/cards, largura dos22modulos, resultado Itau/anexos visuais e validacao antecipada do email. Base main4427b96/producao197, rollback197; sem migracao/dependencia ou alteracao de valores. Preservar configuracao de producao, banco, volumes e quatro PDFs LFS reais. Isencao individual configurada anteriormente somente no ambiente local permanece privada e nao integra o pacote. Backup novo, suite completa, commit exato, CI e verificacao HTTPS em andamento. Artefatos S:/CodexBuilds/Audita-ui-release-20261030.

- Publicacao concluida: main707a2f8e61011ab2f75da7e779f4f37876ad6f80 enviada ao GitHub, CapRover198;778/778 testes no pacote limpo, zero skips. Pacote362760716bytes do commit exato com4PDFsLFS reais. Backup289938829bytes/SHA256 e652entradas restauraveis em /captain/data/audita-backups/20261030-ui-release; rollback197.65variaveis/2volumes/portas/hooks/webhook originais preservados.
- Conferencia final apos reinicializacao: HTTPS200, runtime707a2f8, banco pronto/auth obrigatoria;36assets publicos identicos,8arquivos internos e4PDFs com tamanho/header/SHA aprovados;7rotas privadas401/404. localhost3000 mesmoSHA e6assets identicos; configuracao privada local preservada, incluindo dispensa individual somente local. Nenhuma consulta paga/assinatura/protocolo real.502 transitorio de reconfiguracao recuperado, falha No such container preexistente ainda observada historicamente. GitHub CI41111189661 em andamento no momento do registro; build CapRover concluido. Chrome indisponivel para nova prova visual nesta publicacao; verificacao HTTP/contêiner e testes concluidos. Registro documental local, sem novo push/deploy.

## 2026-11-03 — Publicacao autorizada: finalizacao Itau
Codex, base main707a2f8/producao198. Publicar loading, conclusao reorganizada e anexos obrigatorios com indicacao visual, preservando alteracoes anteriores. Sem migracao, dependencia ou mudanca de preco/configuracao/perfil. Backup/rollback198 e pacote com4PDFsLFS reais; suite versionada em execucao e verificacao final HTTPS obrigatoria. Artefatos S:/CodexBuilds/Audita-itau-release-20261103.

- Publicado e conferido: mainfd3fb1de37b9374d3a6ce2616d89ce6e7a00fbd9 enviada ao GitHub, CI41685027447 aprovado, CapRover199.780/780 testes versionados com PGlite, zero skips. Pacote362764837bytes do commit exato com4PDFsLFS reais. Backup290092518bytes/SHA256 e652entradas restauraveis em /captain/data/audita-backups/20261103-itau-release, rollback198.65variaveis/2volumes/portas/hooks/webhook originais preservados; ProcessOnline desativado como antes.
- Conferencia HTTPS apos restauracao final:200/runtimefd3fb1d/banco pronto/auth obrigatoria,36assets identicos ao pacote,8arquivos internos e4PDFs com header/tamanho/SHA256 verificados,7rotas privadas401/404. Local3000 mesmoSHA/3assets, banco/auth/configuracao privada preservados. Anexos obrigatorios, loading e conclusao atualizados. Sem consulta paga, assinatura juridica ou protocolo real nos testes. Reinicializacao teve502 transitorio recuperado; erro antigo No such container observado no historico do Swarm, servico completed/healthy na verificacao. Registro final documental local, sem novo push/deploy.
