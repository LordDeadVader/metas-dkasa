# Metas DKasa

PWA de finanças do casal: dívidas, ralos no orçamento, poupança no automático, fontes de renda, renda extra e patrimônio. Os dados sincronizam entre os dois celulares, o app funciona offline e pode ser instalado na tela inicial.

**App:** https://lorddeadvader.github.io/metas-dkasa/

- Vite + React + TypeScript + Tailwind CSS + Recharts
- Supabase (Auth por magic link/código, Postgres com RLS, Realtime e Edge Function), no plano gratuito
- GitHub Pages com deploy automático (GitHub Actions)
- Todos os cálculos rodam no aparelho (`src/lib/finance/`), sem custo e sem internet. A IA é opcional.

> Sem as variáveis do Supabase o app abre em **modo local**: tudo fica salvo só no aparelho, sem login. Serve para testar.

---

## 1. Criar o projeto no Supabase

1. Entre em https://supabase.com, crie uma conta e clique em **New project** (plano Free). Guarde a senha do banco.
2. Em **Project Settings → API** (ou **Data API / API Keys**), copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / publishable key** → `VITE_SUPABASE_ANON_KEY` (é pública por natureza; a proteção vem do RLS)
   - Nunca use a `service_role` key no app.

## 2. Rodar as migrations

**Pelo painel (mais simples):** abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/migrations/20261130000000_init.sql`](supabase/migrations/20261130000000_init.sql) e clique em **Run**.

**Ou pela CLI:**

```powershell
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

### Liberar os 2 e-mails (allowlist)

Copie `supabase/seed.example.sql` para `supabase/seed.local.sql` (esse arquivo é ignorado pelo git), coloque os dois e-mails e rode no **SQL Editor**. Só esses e-mails conseguem criar conta; qualquer outro é bloqueado no banco.

```sql
insert into public.allowed_emails (email, display_name) values
  ('voce@exemplo.com', 'Você'),
  ('parceira@exemplo.com', 'Parceira')
on conflict (email) do update set display_name = excluded.display_name;
```

## 3. Configurar o login (Supabase → Authentication)

1. **URL Configuration**
   - Site URL: `https://lorddeadvader.github.io/metas-dkasa/`
   - Redirect URLs: `https://lorddeadvader.github.io/metas-dkasa/**` e `http://localhost:5173/metas-dkasa/**`
2. **Sign In / Providers → Email**: deixe **Email** ativo. O cadastro precisa continuar permitido (a allowlist do banco bloqueia os outros e-mails).
3. **Emails → Magic link or OTP** (só editável com SMTP próprio, ver abaixo): inclua o código no modelo, para entrar pelo app instalado no iPhone (o link abre no Safari, fora do app). Exemplo de corpo:

   ```html
   <h2>Entrar no Metas DKasa</h2>
   <p>Seu código: <strong>{{ .Token }}</strong></p>
   <p>Ou toque no link: <a href="{{ .ConfirmationURL }}">Entrar</a></p>
   ```

   Faça o mesmo no modelo **Confirm signup** (usado no 1º acesso de cada e-mail).

> **SMTP próprio (recomendado):** o servidor de e-mail padrão do Supabase só envia para e-mails da equipe da organização no Supabase, tem limite de poucos envios por hora e não deixa editar os modelos (sem o código de 6 dígitos). Para a Kauane receber o e-mail e para o código aparecer, configure em **Authentication → Emails → SMTP Settings**. Opção simples com Gmail: crie uma *senha de app* em https://myaccount.google.com/apppasswords (exige verificação em 2 etapas) e use host `smtp.gmail.com`, porta `465`, usuário = seu Gmail, senha = a senha de app, remetente = seu Gmail.
>
> Sem o código, o login funciona pelo link do e-mail em qualquer navegador. No iPhone, o link abre no Safari (fora do app instalado): use o app pelo Safari ou configure o SMTP para ter o código.

## 4. Publicar no GitHub Pages

Hoje o site é publicado pela branch `gh-pages` (Pages → Source: *Deploy from a branch*). Para atualizar:

1. Crie o arquivo `.env.local` com as duas variáveis do Supabase (modelo em `.env.example`). Ele é ignorado pelo git.
2. Rode:

```powershell
npm run deploy
```

O script roda os testes, gera o build com as variáveis do `.env.local` e envia para a branch `gh-pages`. Em 1 ou 2 minutos o site atualiza.

> A anon key acaba dentro do JavaScript publicado (isso é normal no Supabase: ela é pública e o RLS protege os dados), mas nunca entra no código-fonte da `main`.

### Opcional: deploy automático a cada push (GitHub Actions)

O workflow já está pronto em `.github/workflows/deploy.yml` (fora do repositório por enquanto, porque o login do `gh` não tem a permissão `workflow`). Para ativar:

```powershell
gh auth refresh -h github.com -s workflow
```

```powershell
git add .github; git commit -m "Deploy via GitHub Actions"; git push
```

```powershell
gh secret set VITE_SUPABASE_URL --repo LordDeadVader/metas-dkasa
```

```powershell
gh secret set VITE_SUPABASE_ANON_KEY --repo LordDeadVader/metas-dkasa
```

```powershell
gh api -X PUT repos/LordDeadVader/metas-dkasa/pages -f build_type=workflow
```

### Acesso sem depender do e-mail

Quem já está logado pode ir em **Configurações → Acesso sem depender do e-mail** e gerar um código de 6 dígitos (e um link) para a outra pessoa ou para si mesmo, e mandar pelo WhatsApp. Na tela de login, a pessoa digita o e-mail, toca em **Já tenho um código** e digita o código. Isso usa a Edge Function `access-code` (a chave administrativa fica só no servidor):

```powershell
npx supabase functions deploy access-code --project-ref SEU_PROJECT_REF
```

## 5. IA opcional (Claude)

O botão **"Analisar com IA"** só aparece quando a Edge Function está publicada com a chave. Sem ela, o app continua 100% funcional e o botão **"Copiar prompt com meus dados"** monta o prompt para colar no Claude.

1. Crie uma chave em https://console.anthropic.com → **API Keys** (exige créditos na conta).
2. Publique a função e guarde a chave como secret do Supabase (ela nunca vai para o front-end):

```powershell
npx supabase functions deploy analyze --project-ref SEU_PROJECT_REF
```

```powershell
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-SUA-CHAVE --project-ref SEU_PROJECT_REF
```

- Modelo padrão: `claude-opus-5-5` (US$ 4 / US$ 20 por milhão de tokens de entrada/saída; uma análise típica custa alguns centavos de dólar). Para gastar menos: `npx supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-5`.
- A função só atende usuários logados que são membros da casa e envia apenas os números resumidos do módulo (sem e-mails).
- Se o modelo recusar por política de segurança, a API tenta automaticamente um modelo alternativo (fallback do servidor).

## 6. Instalar no celular

- **Android (Chrome):** abra o link, toque em **Instalar app** no Início (ou menu ⋮ → **Instalar app**).
- **iPhone (Safari):** abra o link no Safari → botão **Compartilhar** → **Adicionar à Tela de Início**. A tela **Mais → Instalar app** mostra o passo a passo.
- No 1º acesso pelo app instalado no iPhone, digite o **código de 6 dígitos** do e-mail.

---

## Desenvolvimento

```powershell
npm install
```

```powershell
copy .env.example .env.local
```

```powershell
npm run dev
```

Abra http://localhost:5173/metas-dkasa/

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor local |
| `npm test` | testes dos cálculos (Vitest) |
| `npm run build` | checagem de tipos + build de produção |
| `npm run icons` | gera ícones e splash screens a partir de `public/brand/logo.png` |

### Trocar a marca

- Nome, cores, fonte e logo: [`src/config/brand.ts`](src/config/brand.ts)
- Logo: coloque `public/brand/logo.png` (1024×1024) e rode `npm run icons` para gerar `public/icons/*` (192, 512, maskable, apple-touch-icon e splash do iPhone). Se quiser trocar também o ícone que aparece no app, atualize `logo` em `brand.ts` para `brand/logo.png`.

### Estrutura

```
src/
  lib/finance/      cálculos puros + testes (dívidas, juros, poupança, ralos, renda, ideias)
  data/             banco local offline-first, sincronização Supabase/Realtime, backup
  modules/          as 6 ferramentas
  pages/            início, gastos, cadastro, configurações, login, instalar
  components/       UI, gráficos, painel de IA
supabase/
  migrations/       schema, RLS, allowlist, casa com 2 membros, realtime
  functions/analyze Edge Function da IA (chave só no servidor)
  functions/_shared prompts usados pelo app e pela função
```

### Como funciona a sincronização

- Toda alteração vai primeiro para o armazenamento local do aparelho e entra numa fila.
- Com internet, a fila é enviada ao Supabase e o app baixa as mudanças. Sem internet, o app continua funcionando e envia depois.
- O Realtime avisa o outro celular na hora. Em conflito, vale a última edição de cada registro.
- Exclusões são lógicas (`deleted = true`), para o outro celular também saber que o item sumiu.
- **Configurações → Exportar backup** gera um JSON com tudo; **Importar backup** restaura.

### Observações do plano gratuito

- O Supabase pausa projetos gratuitos depois de ~7 dias sem uso. Basta abrir o painel e clicar em **Restore** (os dados ficam salvos). O app continua abrindo offline com os dados do aparelho.
- Lembretes de transferência: o app mostra a notificação quando é aberto no dia do pagamento. Para lembrete garantido mesmo com o app fechado, use **Poupança → Adicionar ao calendário** (evento mensal).

---

## Checklist para testar no celular

- [ ] Abrir o link no celular e ver a tela de login
- [ ] Entrar com o e-mail do Davi (link ou código de 6 dígitos)
- [ ] Testar um e-mail fora da lista e ver a mensagem de acesso negado
- [ ] Preencher o cadastro guiado (ou pular e completar em Configurações)
- [ ] Instalar o app (Android: botão Instalar · iPhone: Compartilhar → Adicionar à Tela de Início)
- [ ] Abrir pelo ícone: abre em tela cheia, sem barra do navegador
- [ ] Entrar com o e-mail da Kauane no outro celular e preencher "Sobre você"
- [ ] Criar uma dívida em um celular e ver aparecer no outro em segundos
- [ ] Alternar a visão Davi / Kauane / Casa no topo
- [ ] Modo avião: lançar um gasto, voltar a conexão e ver sincronizar no outro celular
- [ ] Dívidas: comparar as 3 estratégias e registrar um pagamento
- [ ] Ralos: lançar gastos (ou importar CSV/OFX do banco) e marcar tarefas do plano de 30 dias
- [ ] Poupança: ativar lembretes e adicionar ao calendário
- [ ] Renda extra: avaliar 2 ideias, escolher uma e ver o plano de 30 dias
- [ ] Patrimônio: cadastrar um ativo e uma meta com prazo
- [ ] Copiar prompt com meus dados e colar no Claude
- [ ] (Se configurou a IA) Analisar com IA em um módulo e ver no histórico
- [ ] Exportar backup em Configurações
- [ ] Trocar para o tema claro
