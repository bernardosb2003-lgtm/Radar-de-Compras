# Radar de Compras

Site que pesquisa qualquer produto na internet e entrega uma análise completa: preços em várias lojas, cupons, frete e custo final, avaliações reais, reputação da marca, segurança do vendedor, pontuação ponderada e veredito final.

A análise segue o prompt do arquivo `prompt.js` e usa a IA Claude (Anthropic) com pesquisa na web em tempo real.

## Como publicar no GitHub Pages

1. Entre em [github.com/new](https://github.com/new) e crie um repositório público, por exemplo `radar-de-compras`.
2. Na página do repositório, clique em **Add file > Upload files**, arraste **todos os arquivos desta pasta** (inclusive a pasta `worker`) e clique em **Commit changes**.
3. Vá em **Settings > Pages**. Em *Source*, escolha **Deploy from a branch**, selecione a branch **main** e a pasta **/ (root)**, e clique em **Save**.
4. Em 1 ou 2 minutos o site estará no ar em `https://SEU-USUARIO.github.io/radar-de-compras/`.

## Como o site funciona

- O site é 100% estático: não há servidor, e nada é guardado fora do navegador do visitante.
- Cada visitante informa a própria chave da API da Anthropic, criada em [console.anthropic.com](https://console.anthropic.com/settings/keys), na área de créditos pré-pagos. A chave vai direto do navegador para a API da Anthropic.
- Quem não tiver chave pode clicar em **"copiar prompt"** e colar o prompt pronto no claude.ai, com a pesquisa na web ativada.

## Opcional: visitantes sem chave (o custo fica com você)

A pasta `worker/` tem um servidor intermediário para a Cloudflare (plano gratuito) que guarda a sua chave em segredo.

1. Crie uma conta em [dash.cloudflare.com](https://dash.cloudflare.com) e vá em **Workers & Pages > Create > Create Worker**.
2. Clique em **Edit code**, apague o código de exemplo, cole o conteúdo de `worker/worker.js` e clique em **Deploy**.
3. Em **Settings > Variables and Secrets**, crie:
   - `ANTHROPIC_API_KEY` (tipo *Secret*): a sua chave `sk-ant-...`
   - `ORIGENS_PERMITIDAS` (tipo *Text*): `https://SEU-USUARIO.github.io`
4. Copie o endereço do Worker (algo como `https://radar.seunome.workers.dev`) e cole em `PROXY_URL` no arquivo `config.js`.

Com o `PROXY_URL` preenchido, o campo de chave some do site. Atenção: qualquer pessoa que acessar o site vai gastar os seus créditos. Defina um limite de gastos em console.anthropic.com > Billing.

## Personalizar

- **Prompt:** edite o texto em `prompt.js`.
- **Modelos, limite de buscas e tamanho do relatório:** edite `config.js`.
- **Visual e textos da página:** edite `index.html`.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | Página e visual |
| `app.js` | Pesquisa, chamada à IA e exibição do relatório |
| `prompt.js` | Prompt do agente de pesquisa |
| `config.js` | Configurações (modelo, servidor intermediário) |
| `worker/worker.js` | Servidor intermediário opcional para Cloudflare |
