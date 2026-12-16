# Versionamento e publicação

## Versões

O **Leaf Assemble** usa **Semantic Versioning (`MAJOR.MINOR.PATCH`)** a partir da versão `1.0.0`:

- **MAJOR** (`X.0.0`): alteração incompatível de banco, contratos ou fluxo operacional.
- **MINOR** (`1.X.0`): nova funcionalidade compatível com versões anteriores.
- **PATCH** (`1.0.X`): correção de bug, ajuste de segurança ou melhoria incremental compatível.

A versão oficial fica centralizada em `package.json` e é lida automaticamente pela aplicação via `src/lib/app-version.ts` (exibida na tela de login e no rodapé da barra lateral). Toda release publicada deve manter sincronizados:

1. `package.json`
2. `package-lock.json`
3. `CHANGELOG.md`
4. Tag Git anotada `vX.Y.Z`

## Branches e commits

- Mantenha `main` sempre pronta para publicação.
- Crie branches curtas como `feat/upload-fotos`, `fix/reserva-lote` ou `chore/atualiza-versao`.
- Use mensagens no padrão **Conventional Commits** (ex.: `feat(estoque): adiciona upload de imagens`, `fix(auth): libera rota de redefinição de senha`).
- Garanta que a pipeline de CI passe integralmente antes do merge:
  - `npm run lint`
  - `npm run typecheck`
  - `npm run test`
  - `npm run build`

## Fluxo para publicar uma nova versão

1. Atualize a versão em `package.json` e sincronize `package-lock.json` (`npm install --package-lock-only` ou ajuste equivalente).
2. Mova os itens de `## Não lançado` no `CHANGELOG.md` para uma nova seção `## [X.Y.Z] - AAAA-MM-DD`.
3. Revise eventuais novas migrations em `supabase/migrations/` (RLS, constraints, triggers e RPCs).
4. Execute `npm run lint`, `npm run typecheck`, `npm run test` e `npm run build`.
5. Faça merge na `main` e aplique as migrations no projeto Supabase conforme o procedimento aprovado.
6. Crie e publique a tag anotada apontando para o commit da release:

```powershell
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```

## Banco de dados e migrations

- Cada alteração de schema, constraint ou função SQL deve ser uma **nova migration datada** em `supabase/migrations/`.
- Nunca edite uma migration que já foi aplicada em produção/homologação; corrija com uma nova migration progressiva.
- Nunca versione `.env.local`, chaves de serviço (`SUPABASE_SECRET_KEY`) ou a pasta `supabase/.temp/`.
- Não inclua dados fictícios de estoque em migrations futuras; mantenha fixtures exclusivamente em arquivos separados (como `supabase/test-fixtures.sql`), apenas para ambientes locais de teste.
