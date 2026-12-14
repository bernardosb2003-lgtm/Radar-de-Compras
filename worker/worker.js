// Servidor intermediário OPCIONAL (Cloudflare Worker) para o Radar de Compras.
// Ele guarda a sua chave da API em segredo, para que os visitantes do site não precisem de chave.
// ATENÇÃO: todo o custo de uso passa a ser seu. Mantenha ORIGENS_PERMITIDAS restrito ao seu site.
//
// Variáveis no painel da Cloudflare (Settings > Variables):
//   ANTHROPIC_API_KEY  (secret)  sua chave sk-ant-...
//   ORIGENS_PERMITIDAS (texto)   ex.: https://seuusuario.github.io

const MODELOS_PERMITIDOS = ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"];
const MAX_TOKENS = 16000;
const MAX_BUSCAS = 20;

export default {
  async fetch(request, env) {
    const origem = request.headers.get("Origin") || "";
    const permitidas = (env.ORIGENS_PERMITIDAS || "").split(",").map((s) => s.trim()).filter(Boolean);
    const origemOk = permitidas.includes(origem);
    const cors = {
      "Access-Control-Allow-Origin": origemOk ? origem : "null",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type, anthropic-version",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/v1/messages") return new Response("Não encontrado", { status: 404, headers: cors });
    if (!origemOk) return new Response("Origem não permitida", { status: 403, headers: cors });

    let corpo;
    try { corpo = await request.json(); } catch { return new Response("JSON inválido", { status: 400, headers: cors }); }

    // Limites de segurança: o visitante não consegue trocar modelo, tamanho ou ferramentas à vontade.
    if (!MODELOS_PERMITIDOS.includes(corpo.model)) corpo.model = MODELOS_PERMITIDOS[0];
    corpo.max_tokens = Math.min(Number(corpo.max_tokens) || MAX_TOKENS, MAX_TOKENS);
    corpo.tools = [{
      type: "web_search_20250305", name: "web_search", max_uses: MAX_BUSCAS,
      user_location: { type: "approximate", country: "BR", timezone: "America/Sao_Paulo" }
    }];
    corpo.stream = true;

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify(corpo)
    });

    const h = new Headers(cors);
    h.set("content-type", resp.headers.get("content-type") || "text/event-stream");
    return new Response(resp.body, { status: resp.status, headers: h });
  }
};
