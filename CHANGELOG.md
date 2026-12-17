# Registro de alterações

Este arquivo documenta mudanças relevantes por versão. O formato segue os princípios do Keep a Changelog e usa SemVer (Semantic Versioning).

## Não lançado

_Nenhuma alteração pendente._

## [1.1.1] - 2026-12-17

### Adicionado

- **Ecossistema Intel Xeon completo no catálogo (`public.hardware_catalog`):** adiciona +164 modelos (elevando o catálogo para **1.101 modelos reais**), cobrindo processadores Xeon `LGA 775` (X3220/X3360/E5450/X5460), `LGA 1156` (X34xx), `LGA 1366` (E56xx/L5640/X56xx/W3xxx), `LGA 1155` (E3 v1/v2), `LGA 1150` (E3 v3), `LGA 1151` (E3 v5/v6 e E-2100/2200), `LGA 1200` (W-1200/1300), `LGA 2011` (E5-1600/2600 v1/v2), `LGA 2011-v3` (E5-1600/2600 v3/v4 até 22C/44T) e `LGA 2066` (W-2100/2200), além de 26 placas-mãe Xeon (`X58`/`X79`/`X99`/`C236`/`C246`/`W480`/`C422` de Machinist, Huananzhi, Qiyida, Kllisre, Atermiter, Soyo, Jingsha e ASUS WS, incluindo placas de 8 slots RAM), memórias `DDR3`/`DDR4` ECC REG e coolers de kit Xeon (`Snowman MT4`/`MT6`, `Aigo ICE400SE`, `Rise Mode G800`, `Wovibo`) via migration `20261217130000_seed_hardware_catalog_xeon_ecosystem.sql`.

### Corrigido

- **Consolidação automática de lotes sem identificação (`lot_code IS NULL`):** cria índice único parcial `component_lots_single_unidentified_idx`, consolida lotes `"Sem identificação"` duplicados já existentes (preservando vínculos em `build_components`) e atualiza `admin_receive_stock` para somar novas entradas sem código no mesmo lote único `"Sem identificação"` (migration `20261217131000_merge_unidentified_component_lots.sql`).

## [1.1.0] - 2026-12-17

### Adicionado

- **Catálogo de referência pronto no Supabase (`public.hardware_catalog`) e busca com autopreenchimento em `/estoque/novo`:** 938 modelos reais curados nas 8 categorias — cobrindo gerações atuais, gerações antigas/legado em todos os tipos de peça (CPUs, placas-mãe, memórias `DDR2`/`DDR3`/`DDR3L`/ECC/`DDR4` iniciais, HDs `SATA`/`SATA II`/`SATA III`, SSDs clássicos, GPUs `PCIe 1.0–5.0`/Quadro/FirePro, fontes `ATX`/`TFX`/`SFX`, gabinetes clássicos/office e coolers box/clássicos), plataformas workstation/HEDT e todos os 26 sockets Intel e AMD, com índice trigram GIN (`pg_trgm`) para busca multi-termo instantânea (`src/app/api/catalog/search/route.ts`, `src/lib/inventory/catalog.ts`, `src/lib/inventory/catalog.test.ts` e migrations `20261217100000_hardware_reference_catalog.sql`, `20261217100100_seed_hardware_catalog.sql`, `20261217110000_seed_hardware_catalog_legacy_and_full.sql` e `20261217120000_seed_hardware_catalog_legacy_components.sql`).
- **Confirmação para somar quantidade e prevenção de duplicidade em `/estoque/novo`:** adiciona detecção de duplicidade no banco (`admin_find_duplicate_components` via migrations `20261217121000_duplicate_component_detection.sql` e `20261217121500_duplicate_detection_security_invoker.sql`), confirmação interativa para somar unidades na peça existente (`quickAddStock` → `admin_receive_stock`) ao enviar o formulário e botão **Adicionar quantidade** inline ao lado de **Adicionar lote →** nos resultados de **Já cadastrado no seu estoque**.

### Alterado

- **Montador 2D reconstruído com precisão estrutural (`src/app/(protected)/builds/[id]/build-assembly.tsx`):** novo corte lateral técnico em escala proporcional aos formatos reais de placa-mãe (`XL-ATX`, `E-ATX`, `ATX`, `m-ATX`, `Mini-DTX`, `Mini-ITX`) e gabinete (`Full Tower`, `Mid Tower`, `Mini Tower`, `Compact SFF`), com espelho traseiro alinhado à parede do gabinete, ventoinhas frontais e traseira em perfil lateral real, GPU em perfil lateral real (backplate metálico, aletas do dissipador, bracket PCIe alinhado ao chassi, conector de energia e comprimento proporcional à classe), 4 geometrias de cooler (Box/Stock, Torre Air Cooler com heatpipes + fan lateral, Water Cooler AIO com radiador superior e Custom Loop), suporte visual a bancos quad-channel de 8 slots RAM, diferenciação física entre SSDs `M.2`, SSDs `2.5"` na bandeja e HDs `3.5"` na gaiola inferior, fontes `ATX`/`SFX`/`TFX` em escala, controles opcionais de **Cabeamento** e **Fluxo de ar** e linhas-guia sem cruzamento.
- **Aba de Estoque (`/estoque`) redesenhada com categorias, gráfico e lista de pesquisa:** substitui a grade fixa por um painel de categorias no padrão do Dashboard (`stock-category-card`); clicar em uma categoria abre o **gráfico de distribuição** (barras ranqueadas de quais modelos têm mais unidades em estoque + anel SVG de disponíveis vs. reservadas) e a lista clicável de peças da categoria; a pesquisa exibe instantaneamente uma **lista filtrada** cujo clique abre diretamente as especificações técnicas e lotes da peça (`src/app/(protected)/estoque/inventory-browser.tsx`, `src/app/(protected)/estoque/page.tsx` e `src/app/globals.css`).
- **Identidade visual equilibrada e modo escuro corrigido:** combina o padrão visual refinado com barra lateral verde-floresta mais compacta (`216px`), menu **Conta** centralizado na barra lateral, script anti-flash para tema escuro em todas as rotas (inclusive login e redefinição de senha), contraste ajustado em selects/modais/botões e **Dashboard** redesenhado com indicadores mais compactos, panorama visual por categoria com barras de saldo e lista de montagens recentes.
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
