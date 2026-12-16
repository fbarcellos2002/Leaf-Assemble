# Registro de alterações

Este arquivo documenta mudanças relevantes por versão. O formato segue os princípios do Keep a Changelog e usa SemVer (Semantic Versioning).

## Não lançado

## [1.0.0] - 2026-12-16

### Adicionado

- Linha de base oficial `v1.0.0` do **Leaf Assemble**, com fonte única de versão em `package.json` (`src/lib/app-version.ts`), processo documentado de release (`docs/release-process.md`) e exibição da versão no rodapé lateral e na tela de login.
- Identidade visual unificada com o padrão **Leaf Quality**: barra lateral clara, barra superior com breadcrumbs e menu de conta, tipografia e superfícies refinadas, cards de indicadores, tabelas, pílulas de status semânticas e tema escuro harmonizado.
- Aviso modal interativo de expiração de sessão por inatividade (2 minutos antes do encerramento em 30 minutos) com contagem regressiva e opção de continuar trabalhando, mantendo múltiplas abas funcionando normalmente.
- Link de **Planejar builds** (`/what-can-i-build`) reintegrado à navegação lateral.
- Cobertura ampliada de testes unitários para compatibilidade, cálculo de capacidade e política de senhas.

### Alterado

- Cookies de autenticação passam a operar como cookies de sessão (encerrando o acesso ao fechar o navegador sem depender de `sessionStorage` por aba).
- Unifica a política de senha (mínimo de 8 caracteres, letra maiúscula, minúscula, número e caractere especial) entre cadastro administrativo, troca de senha própria e redefinição por link.
- Otimiza `calculateBuildCapacity` para executar o cenário hipotético de compras apenas quando solicitado (`includePurchaseScenario`), reduzindo custo computacional em `/what-can-i-build`.
- Restaura a opção de informar lote/observações opcionais no cadastro inicial para categorias que aceitam lote opcional (`CPU`, `MOTHERBOARD`, `GPU`, `STORAGE`).
- Atualiza `supabase/test-fixtures.sql` para compatibilidade com os requisitos atuais de `MOTHERBOARD` (`storageInterfaceCounts`) e `PSU` (`activePfc`).

### Corrigido

- Permite acesso autenticado à rota `/reset-password` no proxy SSR para que links de recuperação de senha funcionem corretamente.
- Corrige o encerramento indevido de sessão ao abrir links internos do aplicativo em novas abas.
- Restaura a validação completa de especificações obrigatórias e limites de interfaces de armazenamento de `MOTHERBOARD` no banco via nova migration (`20261216100000_restore_motherboard_spec_validation.sql`).
- Exibe alertas de redirecionamento (`?error=forbidden`, `?notice=password-updated`) na página inicial (`/dashboard`).
- Substitui `.parse()` por `.safeParse()` em `releaseBuildComponent`, `cancelBuild` e `completeBuild` para evitar exceções não tratadas com UUID inválido.
- Remove `supabase/.temp/` do rastreamento Git e adiciona a pasta ao `.gitignore`.

### Segurança

- Mantém RLS restritivo em todas as tabelas e operações de estoque, reservas atômicas e gestão de usuários exclusivamente por funções RPC `security definer` com trilha em `audit_logs`.
- Preserva a proteção do administrador protegido e a exigência de ao menos um administrador ativo no banco.
