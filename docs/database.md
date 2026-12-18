# Banco De Dados

## Petição revisada do cartão

A migração aditiva em `db/schema.sql` cria `audita_card_petitions` para o PDF original da peça, valor da causa confirmado, advogado, data e número da versão por atendimento. O PDF fica cifrado com a chave de perfil e vinculado ao atendimento, advogado, versão e valor. Inclua a tabela nos mesmos backups protegidos da fila e preserve a chave separadamente. Com migração automática desativada, aplique a criação da tabela antes da atualização. Os anexos recebidos do titular, valores estimados, contratos e aceites anteriores permanecem intactos.

O esquema base inclui a fila de conversas `audita_support_chats`, criada de forma aditiva e idempotente. A restrição por conta, usuário e conversa impede encaminhamentos duplicados. Consulte [Painel de advogados](lawyer-panel.md) para acesso e backup.

Antes de ativar **Gestão diária**, aplique `db/schema.sql`. A migração idempotente inclui `claimed_at`, `first_reply_at` e `closed_at` em `audita_support_chats`. Cada horário é gravado junto à ação correspondente. O histórico anterior permanece intacto. Conversas já encerradas usam a última atualização como data de encerramento. A consulta usa os horários existentes de `audita_lawyer_jobs` e os eventos de cada módulo habilitado, sem abrir conteúdo cifrado.

## Estrategia

Cada ambiente deve possuir banco separado:

- banco local;
- banco staging;
- banco producao.

O banco de producao nao deve ter porta exposta publicamente. O acesso deve acontecer pela rede interna do CapRover/Docker ou por tunel SSH temporario e controlado.

## Staging atual

Banco criado no CapRover:

- App: `audita-db-staging`
- Host interno: `srv-captain--audita-db-staging`
- Database: `audita_staging`
- Usuario da aplicacao: `audita_app_staging`
- Porta interna: `5432`

A aplicacao `audita-staging` deve receber a variavel `DATABASE_URL` no CapRover:

```text
postgres://audita_app_staging:SENHA@srv-captain--audita-db-staging:5432/audita_staging
```

Nao expor a porta do PostgreSQL publicamente.

## Desenvolvimento Local no Windows

Instale uma vez `npm install --prefix storage/dev-tools embedded-postgres` e execute
`npm run dev:local`. O inicializador reutiliza o banco local na porta 54329,
preserva contas/sessoes locais e cria `.env.local` somente se ausente. Banco e
segredos ficam ignorados pelo Git; nao apagar `.env.local` nem `storage/`.
O servidor atende em localhost:3000. Nao usar este comando para producao.
Verificacao local com dados ficticios e limpeza dos registros do teste:
`node --env-file=.env.local scripts/check-ir-local-storage.mjs`.

## Recuperação de Conexão do Servidor

O servidor verifica o PostgreSQL a cada 10 segundos e repete a inicialização
quando o banco volta após falha de DNS/conexão. Reutiliza um único pool e não
repete migrações após uma inicialização concluída. A conexão e a consulta de
saúde têm limite de 5 segundos. Erros em conexões ociosas também marcam o banco
como indisponível; os logs e a saúde expõem apenas o código do erro.

`/api/health` retorna HTTP 503 enquanto o banco está indisponível (ou ausente
fora do ambiente local), permitindo que o healthcheck existente detecte a falha.
Não é necessário reiniciar manualmente após uma interrupção temporária do banco.

## Multi-tenancy

O schema inicial cria:

- `audita_tenants`: organizacoes/clientes.
- `audita_users`: usuarios vinculados a um tenant.
- `audita_user_profiles`: perfil cadastral criptografado, isolado por usuario e tenant.
- `audita_sessions`: sessoes autenticadas.
- `audita_sources`: fontes por tenant.
- `audita_audit_events`: eventos/sinais por tenant.
- `audita_reports`: relatorios por tenant.
- `audita_billing_customers`, `audita_billing_subscriptions` e
  `audita_billing_events`: estado de cobranca recorrente e webhooks.
- `audita_billing_access_grants`: acessos tester ou complementares concedidos
  manualmente, separados de assinaturas Stripe.

Toda consulta operacional deve filtrar por `tenant_id`. Dados reais de clientes diferentes nao devem compartilhar consultas sem filtro de tenant.

O perfil cadastral reutilizado em formularios guarda um unico payload AES-256-GCM
por usuario. A chave fica exclusivamente no secret
`AUDITA_PROFILE_ENCRYPTION_KEY`; nome e e-mail basicos continuam em
`audita_users`. Valores de pedidos, analises e respostas do chat nao fazem parte
do perfil.

## Auditoria de importação

`db/import-audit.sql` adiciona casos e documentos criptografados. Atendimento
isolado por tenant e usuário, com revisão global exclusiva de super_admin.
Não aplicar ao banco compartilhado sem autorização. Configuração, limites,
metadados e verificação isolada em [import-audit.md](import-audit.md).

## ProcessOnline — pedidos e análise dos autos

`db/process-online.sql` cria as tabelas privadas
`audita_process_online_requests` e `audita_process_online_events`. A primeira
registra dono (`tenant_id` e `user_id`), operação idempotente, pedido do fornecedor,
estado da cópia, débito/estorno e leases de conciliação. A unicidade por
tenant/usuário/operação impede reaproveitar uma operação para outro conteúdo.
A segunda deduplica eventos assinados por pedido/evento e registra sua conclusão.
As referências a tenants e usuários usam `ON DELETE RESTRICT`.

O conteúdo do pedido, CPF/CNPJ/CNJ, finalidade, dados e manifesto ficam no payload
AES-256-GCM, com a chave existente `AUDITA_PROFILE_ENCRYPTION_KEY` e AAD
`process-online:<id>`. PDFs são arquivos privados; URLs assinadas e caminhos não
fazem parte da resposta pública. O acesso operacional filtra também pelo usuário,
além do tenant. O webhook encontra o pedido pelo identificador do fornecedor
somente após conferir sua assinatura.

A análise mantém `analysis_status`, `analysis_token`, `analysis_updated_at` e
`analysis_payload` separados do coletor. O JSONB contém `{encrypted: "..."}`, com
AAD `process-online-analysis:<id>`; checkpoints, objetivo e relatório não ficam
em texto aberto. Claim atômico e lease de dez minutos com heartbeat protegem a
retomada entre processos. O SHA256 do arquivo detecta mudança de evidência.

O servidor lê esse script quando a migração automática está habilitada. Ambientes
com `AUDITA_AUTO_MIGRATE=false` exigem aplicação controlada antes de habilitar o
provedor; não alterar essa configuração ou o banco compartilhado apenas para um
teste. O script é aditivo, sem remoção de registros existentes. Homologação local
usa somente PGlite e dados fictícios. Configuração, limites e pendências B2B em
[process-online.md](process-online.md).

## Usuarios

Criar usuarios separados por finalidade:

- `audita_app`: usado pela aplicacao.
- `audita_migration`: usado para migracoes controladas.
- `audita_readonly`: usado para diagnostico excepcional.
- usuario administrativo: uso restrito.

## Directus administrativo

O Directus de producao deve ser um app separado no CapRover e usar somente a
rede interna para falar com o PostgreSQL. A porta 5432 permanece privada.

- As tabelas internas `directus_*` ficam sob um usuario/schema proprio.
- As tabelas operacionais `audita_*` sao disponibilizadas para visualizacao
  administrativa com privilegio minimo.
- A conta administrativa do Directus e independente da autenticacao da Audita.
- Uploads e extensoes usam volumes persistentes proprios do app Directus.
- Credenciais e chaves ficam apenas nas variaveis do CapRover.
- Mudancas de schema da Audita continuam versionadas em `db/schema.sql`; o
  Directus nao substitui as migracoes da aplicacao.

## Regras

- Nunca usar credencial administrativa na aplicacao.
- Nunca commitar dumps.
- Nunca usar dados reais em desenvolvimento sem anonimizacao.
- Nunca compartilhar credenciais em conversa, issue ou README.
- Nunca salvar CPF, RG, telefone ou endereco em texto aberto.
- Nunca registrar o payload descriptografado do perfil em logs ou eventos.
- Toda mudanca de schema deve ser versionada por migracao.
- Backups devem ser criptografados e testados periodicamente.

## Backups

Rotina minima recomendada:

- Backup diario automatico.
- Retencao curta diaria.
- Retencao semanal.
- Copia fora da VPS.
- Teste mensal de restore.

## LGPD

O projeto pode lidar com dados sensiveis. Qualquer dado pessoal deve ter base legal, finalidade documentada, controle de acesso, retencao definida e rastreabilidade.

## Teste local conectado à produção (17/09/2026)
Por solicitação explícita do usuário, a configuração privada local usa um túnel SSH temporário em loopback para o banco efetivamente usado pelo app publicado. Não há porta PostgreSQL pública. AUDITA_AUTO_MIGRATE=false, AUDITA_BACKGROUND_JOBS_ENABLED=false e bootstrap vazio impedem alterações automáticas; autenticação permanece obrigatória. Ações do usuário gravam no banco compartilhado. Os volumes de arquivos continuam separados. A configuração anterior está em arquivo privado ignorado pelo Git. O túnel precisa estar ativo durante os testes.

## Preços globais de consultas (19/10/2026)

Migração aditiva em db/schema.sql: audita_certificate_pricing, singleton global (id=TRUE), JSON pricing, revisão inteira, updated_by_user_id e updated_at. Ausência de registro usa a tabela padrão versionada com exceções de R$199 para processos agrupados/completos. Não há atualização de pedidos antigos: o JSON certificateOrder mantém amountCents e pricingSnapshot. Deploy deve aplicar o schema antes de liberar o editor; ambientes com AUDITA_AUTO_MIGRATE=false exigem aplicação operacional da criação da tabela. Banco indisponível bloqueia gravação; não substitua configuração ou dados para testar. Testes desta alteração usam PGlite isolado.
