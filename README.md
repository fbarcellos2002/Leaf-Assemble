# Leaf Assemble

Aplicação web em português para controlar estoque real de peças de computador (com rastreabilidade por lote) e planejar/montar workstations compatíveis.

- **Versão atual:** `1.0.0` (fonte única em `package.json`, refletida em `src/lib/app-version.ts`).
- **Histórico de mudanças:** consulte [CHANGELOG.md](CHANGELOG.md).
- **Processo de versionamento e release:** consulte [docs/release-process.md](docs/release-process.md).

## Stack

- Next.js 16 App Router, React 19 e TypeScript
- Tailwind CSS v4 e Zod 4
- Supabase Auth, PostgreSQL, RLS, Storage e migrations versionadas
- Vitest para testes de domínio
- GitHub Actions para lint, typecheck, testes e build

## Desenvolvimento local

Requisitos: Node.js 24 e npm.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Preencha `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL` no `.env.local` ao conectar um projeto Supabase. A chave publishable pode ser usada no cliente com RLS. `SUPABASE_SECRET_KEY` (ou a chave antiga `SUPABASE_SERVICE_ROLE_KEY`) é necessária para cadastrar usuários e deve ficar somente no servidor, como variável sensível; nunca a exponha com o prefixo `NEXT_PUBLIC_`.

O cadastro administrativo cria a conta com e-mail confirmado e senha inicial definida pelo administrador; esse fluxo não envia e-mail. Para fluxos que enviem e-mails de autenticação (como recuperação de senha), configure um servidor SMTP próprio em **Authentication → Emails → SMTP Settings**.

Para o Supabase local, instale a Supabase CLI e execute:

```bash
npx supabase start
npx supabase db reset
```

As migrations versionadas ficam em `supabase/migrations/`. Elas criam perfis e papéis, administração de usuários e auditoria, estoque por categoria/lote, catálogo de sockets e builds com reservas atômicas. O fluxo de imagens já tem tabela (`component_images`), bucket privado (`component-images`) e políticas no banco; o formulário de envio e visualização de fotos ainda está pendente.

> **Nota sobre ambientes novos:** a migration histórica `20260929170000_test_inventory_seed.sql` foi mantida no histórico para preservar a compatibilidade com bancos que já a aplicaram. Em ambientes novos de produção, remova os itens marcados com `TESTE -` caso sejam semeados ou não utilize fixtures de teste (`supabase/test-fixtures.sql`) fora de desenvolvimento.

Para o primeiro acesso, crie o usuário pelo Supabase Auth e promova seu perfil no SQL Editor. Depois, administradores podem cadastrar contas pela aplicação. Não existe cadastro público.

```sql
update public.profiles
set role = 'ADMIN', is_protected = true
where email = 'email-do-administrador@exemplo.com';
```

## Verificações

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Escopo implementado (v1.0.0)

- Login, recuperação e redefinição de senha, cookies de sessão, aviso de inatividade (30 min com alerta 2 min antes), perfis, papéis e proteção do administrador protegido e do último administrador ativo.
- Gestão de usuários e trilha de auditoria para operações administrativas, estoque e builds.
- Catálogo com especificações padronizadas por categoria, catálogo canônico de sockets, lotes, entrada e baixa de estoque e controle de unidades disponíveis, reservadas e usadas.
- Motor de compatibilidade centralizado (`src/lib/compatibility/engine.ts`) com estados compatível, alerta, incompatível e informação insuficiente.
- Criação e edição de builds, bancada visual interativa em 2D com slots dinâmicos derivados da placa-mãe, reserva/liberação atômica com cascata de dependências, cancelamento e conclusão no banco.
- Dashboard com distribuição por categoria e tela **O que posso montar?** (`/what-can-i-build`) com capacidade real, gargalos e montagens a uma peça de completar.
- Identidade visual alinhada ao padrão **Leaf Quality**, com tema claro padrão e alternador de tema escuro.

## Próximos passos planejados

- Formulário de upload e visualização de fotos dos componentes (tabela `component_images` e bucket privado já configurados no banco).
- Expansão contínua de testes de integração contra o banco Supabase.

A estimativa de builds depende da qualidade e completude das especificações cadastradas. Dados desconhecidos não são tratados como confirmação de compatibilidade; buscas que atinjam o limite computacional são identificadas na tela.

O acesso de usuários e cada operação de estoque são validados no servidor e no banco (RLS + funções RPC `security definer`). A interface não é a única camada de segurança.
