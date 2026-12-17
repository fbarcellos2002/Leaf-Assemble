# Registro de alterações

Este arquivo documenta mudanças relevantes por versão. O formato segue os princípios do Keep a Changelog e usa SemVer (Semantic Versioning).

## Não lançado

### Adicionado

- **Catálogo de referência pronto no Supabase (`public.hardware_catalog`) e busca com autopreenchimento em `/estoque/novo`:** 938 modelos reais curados nas 8 categorias — cobrindo gerações atuais, gerações antigas/legado em todos os tipos de peça (CPUs, placas-mãe, memórias `DDR2`/`DDR3`/`DDR3L`/ECC/`DDR4` iniciais, HDs `SATA`/`SATA II`/`SATA III`, SSDs clássicos, GPUs `PCIe 1.0–5.0`/Quadro/FirePro, fontes `ATX`/`TFX`/`SFX`, gabinetes clássicos/office e coolers box/clássicos), plataformas workstation/HEDT e todos os 26 sockets Intel e AMD, com índice trigram GIN (`pg_trgm`) para busca multi-termo instantânea (`src/app/api/catalog/search/route.ts`, `src/lib/inventory/catalog.ts`, `src/lib/inventory/catalog.test.ts` e migrations `20261217100000_hardware_reference_catalog.sql`, `20261217100100_seed_hardware_catalog.sql`, `20261217110000_seed_hardware_catalog_legacy_and_full.sql` e `20261217120000_seed_hardware_catalog_legacy_components.sql`).
- **Confirmação para somar quantidade e prevenção de duplicidade em `/estoque/novo`:** adiciona detecção de duplicidade no banco (`admin_find_duplicate_components` via migrations `20261217121000_duplicate_component_detection.sql` e `20261217121500_duplicate_detection_security_invoker.sql`), confirmação interativa para somar unidades na peça existente (`quickAddStock` → `admin_receive_stock`) ao enviar o formulário e botão **Adicionar quantidade** inline ao lado de **Adicionar lote →** nos resultados de **Já cadastrado no seu estoque**.

### Alterado

- **Identidade visual equilibrada e modo escuro corrigido:** combina o padrão visual refinado com barra lateral verde-floresta mais compacta (`216px`), menu **Conta** centralizado na barra lateral, script anti-flash para tema escuro em todas as rotas (inclusive login e redefinição de senha), contraste ajustado em selects/modais/botões e **Dashboard** redesenhado com indicadores mais compactos, panorama visual por categoria com barras de saldo e lista de montagens recentes.
- **Montador 2D redesenhado e responsivo:** novo diagrama interativo estilo Gunsmith (inspirado em Arena Breakout) com gabinete em corte anatômico, placa-mãe escalada por formato (`XL-ATX` a `Mini-ITX`), diferenciação visual de Air Cooler e Water Cooler AIO, slots DIMM/M.2/SATA/PCIe reais, linhas-guia sem cruzamento e layout mobile dedicado.
- **Cadastros de componentes simplificados:** corrige rótulos duplicados ou confusos (`VRAM (GB)`, `Capacidade (GB)`, `Tipo de memória` em RAM, `Frequência máxima de memória` em placa-mãe e `Micro-ATX (m-ATX)` em gabinetes), separa especificações opcionais em bloco recolhível, inclui `DDR2` em CPUs, remove opções fora de escopo desktop (`LPDDR*`, `USB` em armazenamento interno) e exibe contagens por interface na ficha técnica da placa-mãe.

### Corrigido

- **Compatibilidade NVMe / PCIe x4:** alinha o motor TypeScript e as funções SQL (`build_slot_conflict` e `build_selection_conflict` via migration `20261216120000_align_storage_and_ram_compatibility.sql`) para reconhecer `M.2 NVMe` / `NVMe` e `PCIe 3.0/4.0/5.0 x4` como slots compatíveis entre si, emitindo alerta de geração PCIe quando o SSD excede o slot.
- **Formato físico de RAM (`SO-DIMM` / `CAMM2`):** passa a bloquear memórias `SO-DIMM` e `CAMM2` em placas-mãe desktop (`ATX`, `m-ATX`, `E-ATX`, `XL-ATX`) no motor e no banco, e emitir alerta em placas compactas (`Mini-ITX`/`Mini-DTX`).
- **Validação de fonte (PSU):** elimina falsos `"Dados insuficientes"` quando o campo opcional `TDP` da CPU fica vazio mas a GPU já informa `recommendedPsuW`, e valida fontes em sistemas com gráficos integrados.
- **Alertas extras de compatibilidade e cadastro:** alerta para geração PCIe da GPU acima da placa-mãe, pentes de RAM com frequências distintas ou mistura ECC/não-ECC, além de impedir `threads < núcleos` e `clock boost < clock base` no cadastro de CPUs.

### Removido

- Remove a tela **O que posso montar?** (`/what-can-i-build`), o módulo `src/lib/inventory/capacity.ts` e os respectivos atalhos de navegação, mantendo o foco em **Visão geral**, **Estoque**, **Montar**, **Usuários** e **Auditoria**.
- Remove definitivamente os resquícios históricos da integração Icecat do repositório (`20260928010000_component_source_data.sql`, `20260928020000_icecat_catalog_search.sql` e `20260929100000_remove_icecat_integration.sql`).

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
