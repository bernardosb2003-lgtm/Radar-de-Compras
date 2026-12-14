// Configurações do site.
window.CONFIG_SITE = {
  // Deixe vazio ("") para que cada visitante use a própria chave da API da Anthropic.
  // Se você publicar o servidor intermediário da pasta /worker (Cloudflare Worker),
  // cole aqui o endereço dele, por exemplo: "https://radar-compras.seunome.workers.dev".
  // Com isso, os visitantes não precisam de chave e o custo fica na sua conta.
  PROXY_URL: "",

  // Modelo padrão e opções exibidas no seletor.
  MODELO_PADRAO: "claude-sonnet-5-5",
  MODELOS: [
    { id: "claude-sonnet-5-5", nome: "Claude Sonnet 5.5 — equilibrado (recomendado)" },
    { id: "claude-opus-5-5", nome: "Claude Opus 5.5 — análise mais profunda, mais caro" },
    { id: "claude-haiku-5-5", nome: "Claude Haiku 5.5 — mais rápido e barato" }
  ],

  // Máximo de buscas na web por etapa da pesquisa e tamanho máximo do relatório.
  MAX_BUSCAS: 20,
  MAX_TOKENS: 16000
};
