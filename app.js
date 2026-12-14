(function () {
  "use strict";

  var CFG = window.CONFIG_SITE || {};
  var API_URL = CFG.PROXY_URL ? CFG.PROXY_URL.replace(/\/+$/, "") + "/v1/messages" : "https://api.anthropic.com/v1/messages";
  var USA_PROXY = !!CFG.PROXY_URL;
  var MAX_ETAPAS = 8; // limite de continuações (pause_turn) por pesquisa

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    form: $("form"), produto: $("produto"), cep: $("cep"), orcamento: $("orcamento"), detalhes: $("detalhes"),
    chave: $("chave"), lembrar: $("lembrar"), modelo: $("modelo"), blocoChave: $("blocoChave"), detChave: $("detChave"),
    btn: $("btnPesquisar"), status: $("status"), statusTxt: $("statusTxt"), log: $("log"), parar: $("btnParar"),
    resultado: $("resultado"), relatorio: $("relatorio"), fontes: $("fontes"),
    copiar: $("btnCopiar"), baixar: $("btnBaixar"), imprimir: $("btnImprimir"),
    copiarPrompt: $("btnCopiarPrompt"), copiado: $("copiado")
  };

  // ---------- armazenamento local (protegido contra navegadores que bloqueiam) ----------
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  // ---------- inicialização ----------
  (CFG.MODELOS || []).forEach(function (m) {
    var o = document.createElement("option"); o.value = m.id; o.textContent = m.nome; el.modelo.appendChild(o);
  });
  el.modelo.value = lsGet("rc_modelo") || CFG.MODELO_PADRAO || "claude-sonnet-5-5";
  var chaveSalva = lsGet("rc_chave");
  if (chaveSalva) { el.chave.value = chaveSalva; el.detChave.open = false; }
  var cepSalvo = lsGet("rc_cep"); if (cepSalvo) el.cep.value = cepSalvo;
  if (USA_PROXY) { el.blocoChave.classList.add("hidden"); el.copiarPrompt.parentNode.classList.add("hidden"); }

  document.querySelectorAll("[data-ex]").forEach(function (b) {
    b.addEventListener("click", function () { el.produto.value = b.getAttribute("data-ex"); el.produto.focus(); });
  });
  el.cep.addEventListener("input", function () {
    var d = el.cep.value.replace(/\D/g, "").slice(0, 8);
    el.cep.value = d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
  });

  if (window.marked) marked.setOptions({ gfm: true, breaks: false });

  // ---------- montagem do pedido ----------
  function agora() {
    return new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" });
  }

  function montarSistema() {
    return window.PROMPT_AGENTE + "\n\n## 14. CONTEXTO DE EXECUÇÃO (site)\n\n" +
      "- Data e horário da pesquisa (horário de Brasília): " + agora() + ".\n" +
      "- Você está respondendo dentro de um site, em uma única resposta, sem possibilidade de diálogo. Não faça perguntas ao usuário nem peça confirmação: execute a pesquisa completa agora.\n" +
      "- Se o CEP não tiver sido informado, não o solicite: apresente frete e prazo como estimativas ou faixas e deixe claro que dependem do CEP.\n" +
      "- Use a ferramenta de busca na web quantas vezes forem necessárias, cobrindo lojas, avaliações, Reclame Aqui e cupons.\n" +
      "- Você não consegue testar cupons em um carrinho: classifique cada cupom como \"divulgado, não testado\" ou \"confirmado pela página oficial da loja\".\n" +
      "- Escreva o relatório final em português do Brasil, em Markdown, com títulos (##), tabelas em Markdown e links clicáveis no formato [texto](url). Não escreva comentários sobre o andamento da pesquisa antes do relatório: comece diretamente pelo título do relatório.";
  }

  function montarPedidoUsuario(produto, cep, orcamento, detalhes) {
    var t = "Produto a pesquisar: " + produto + "\n";
    t += "CEP de entrega: " + (cep || "não informado") + "\n";
    if (orcamento) t += "Orçamento máximo: " + orcamento + "\n";
    if (detalhes) t += "Detalhes e preferências: " + detalhes + "\n";
    t += "\nFaça a pesquisa completa conforme as instruções e entregue o relatório final.";
    return t;
  }

  // ---------- estado da pesquisa ----------
  var controle = null;
  var textoRelatorio = "";
  var fontes = {}; // url -> título
  var renderPendente = false;

  function render() {
    if (renderPendente) return;
    renderPendente = true;
    requestAnimationFrame(function () {
      renderPendente = false;
      var html = window.marked ? marked.parse(textoRelatorio) : textoRelatorio.replace(/</g, "&lt;");
      el.relatorio.innerHTML = window.DOMPurify ? DOMPurify.sanitize(html) : html;
      el.relatorio.querySelectorAll("a").forEach(function (a) { a.target = "_blank"; a.rel = "noopener nofollow"; });
    });
  }

  function addLog(txt) {
    var li = document.createElement("li"); li.textContent = txt; el.log.appendChild(li); el.log.scrollTop = el.log.scrollHeight;
  }
  function setStatus(txt, done) {
    el.statusTxt.innerHTML = '<span class="pulse"></span>' + escapeHtml(txt);
    el.status.classList.toggle("done", !!done);
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function renderFontes() {
    var urls = Object.keys(fontes);
    if (!urls.length) { el.fontes.classList.add("hidden"); return; }
    var h = "<h3>Páginas consultadas na pesquisa (" + urls.length + ")</h3><ol>";
    urls.forEach(function (u) {
      var safe = /^https?:\/\//i.test(u) ? u : "#";
      h += '<li><a href="' + escapeHtml(safe) + '" target="_blank" rel="noopener nofollow">' + escapeHtml(fontes[u] || u) + "</a></li>";
    });
    el.fontes.innerHTML = h + "</ol>";
    el.fontes.classList.remove("hidden");
  }

  // ---------- chamada à API com streaming ----------
  async function chamarAPI(corpo, sinal) {
    var headers = { "content-type": "application/json", "anthropic-version": "2023-06-01" };
    if (!USA_PROXY) {
      headers["x-api-key"] = el.chave.value.trim();
      headers["anthropic-dangerous-direct-browser-access"] = "true";
    }
    var resp = await fetch(API_URL, { method: "POST", headers: headers, body: JSON.stringify(corpo), signal: sinal });
    if (!resp.ok) {
      var msg = "";
      try { var j = await resp.json(); msg = (j.error && j.error.message) || JSON.stringify(j); } catch (e) { msg = resp.statusText; }
      var erro = new Error(msg); erro.status = resp.status; throw erro;
    }
    return resp;
  }

  // Lê o stream SSE de uma etapa e devolve { blocos, stopReason }
  async function lerStream(resp) {
    var leitor = resp.body.getReader();
    var dec = new TextDecoder();
    var buffer = "";
    var blocos = [];
    var jsonParcial = {};
    var stopReason = null;

    function processarEvento(dados) {
      var ev;
      try { ev = JSON.parse(dados); } catch (e) { return; }
      switch (ev.type) {
        case "content_block_start": {
          var b = JSON.parse(JSON.stringify(ev.content_block));
          blocos[ev.index] = b;
          if (b.type === "text") {
            if (b.text) { textoRelatorio += b.text; render(); }
          } else if (b.type === "server_tool_use" || b.type === "tool_use") {
            jsonParcial[ev.index] = "";
          } else if (b.type === "web_search_tool_result") {
            if (Array.isArray(b.content)) {
              b.content.forEach(function (r) { if (r.url) fontes[r.url] = r.title || r.url; });
              addLog("Resultados recebidos (" + b.content.length + " páginas)");
            } else if (b.content && b.content.error_code) {
              addLog("Busca falhou: " + b.content.error_code);
            }
          }
          break;
        }
        case "content_block_delta": {
          var blk = blocos[ev.index], d = ev.delta;
          if (!blk) break;
          if (d.type === "text_delta") { blk.text = (blk.text || "") + d.text; textoRelatorio += d.text; render(); }
          else if (d.type === "input_json_delta") { jsonParcial[ev.index] += d.partial_json || ""; }
          else if (d.type === "citations_delta") { (blk.citations = blk.citations || []).push(d.citation); }
          else if (d.type === "thinking_delta") { blk.thinking = (blk.thinking || "") + d.thinking; }
          else if (d.type === "signature_delta") { blk.signature = d.signature; }
          break;
        }
        case "content_block_stop": {
          var bb = blocos[ev.index];
          if (bb && (bb.type === "server_tool_use" || bb.type === "tool_use")) {
            try { bb.input = jsonParcial[ev.index] ? JSON.parse(jsonParcial[ev.index]) : (bb.input || {}); } catch (e) { bb.input = bb.input || {}; }
            if (bb.name === "web_search" && bb.input && bb.input.query) {
              addLog("Buscando: " + bb.input.query);
              setStatus("Pesquisando: " + bb.input.query);
            }
          }
          break;
        }
        case "message_delta":
          if (ev.delta && ev.delta.stop_reason) stopReason = ev.delta.stop_reason;
          break;
        case "error":
          throw new Error((ev.error && ev.error.message) || "Erro no stream");
      }
    }

    while (true) {
      var r = await leitor.read();
      if (r.done) break;
      buffer += dec.decode(r.value, { stream: true });
      var partes = buffer.split(/\r?\n\r?\n/);
      buffer = partes.pop();
      partes.forEach(function (evento) {
        var linhas = evento.split(/\r?\n/).filter(function (l) { return l.indexOf("data:") === 0; });
        if (linhas.length) processarEvento(linhas.map(function (l) { return l.slice(5).trim(); }).join("\n"));
      });
    }
    return { blocos: blocos.filter(Boolean), stopReason: stopReason };
  }

  async function pesquisar(produto) {
    var cep = el.cep.value.trim(), orc = el.orcamento.value.trim(), det = el.detalhes.value.trim();
    var mensagens = [{ role: "user", content: montarPedidoUsuario(produto, cep, orc, det) }];
    var corpoBase = {
      model: el.modelo.value,
      max_tokens: CFG.MAX_TOKENS || 16000,
      stream: true,
      system: montarSistema(),
      tools: [{
        type: "web_search_20250305", name: "web_search", max_uses: CFG.MAX_BUSCAS || 20,
        user_location: { type: "approximate", country: "BR", timezone: "America/Sao_Paulo" }
      }]
    };

    controle = new AbortController();
    textoRelatorio = ""; fontes = {}; el.log.innerHTML = ""; el.relatorio.innerHTML = ""; renderFontes();
    el.status.classList.add("on"); el.resultado.classList.add("on");
    el.btn.disabled = true; el.parar.classList.remove("hidden");
    setStatus("Iniciando pesquisa sobre “" + produto + "”…");
    var inicio = Date.now();

    try {
      for (var etapa = 0; etapa < MAX_ETAPAS; etapa++) {
        var corpo = Object.assign({}, corpoBase, { messages: mensagens });
        var resp = await chamarAPI(corpo, controle.signal);
        var res = await lerStream(resp);
        if (res.stopReason === "pause_turn") {
          // A pesquisa é longa: devolve a mensagem pausada sem alterações para continuar.
          mensagens = mensagens.concat([{ role: "assistant", content: res.blocos }]);
          addLog("Continuando a pesquisa…");
          continue;
        }
        if (res.stopReason === "max_tokens") {
          textoRelatorio += "\n\n> ⚠️ O relatório atingiu o tamanho máximo e pode estar incompleto.";
          render();
        }
        break;
      }
      var seg = Math.round((Date.now() - inicio) / 1000);
      setStatus("Pesquisa concluída em " + Math.floor(seg / 60) + "min " + (seg % 60) + "s · " + Object.keys(fontes).length + " páginas consultadas", true);
      renderFontes();
    } catch (e) {
      if (e.name === "AbortError") {
        setStatus("Pesquisa interrompida.", true);
      } else {
        setStatus("Não foi possível concluir a pesquisa.", true);
        var msg = traduzirErro(e);
        el.relatorio.insertAdjacentHTML("beforeend", '<p class="error">' + escapeHtml(msg) + "</p>");
      }
      renderFontes();
    } finally {
      el.btn.disabled = false; el.parar.classList.add("hidden"); controle = null;
    }
  }

  function traduzirErro(e) {
    var s = e.status;
    if (s === 401) return "Chave de API inválida. Confira a chave e tente de novo.";
    if (s === 403) return "Acesso negado pela API (" + e.message + ").";
    if (s === 400 && /credit|balance/i.test(e.message)) return "Sua conta da Anthropic está sem créditos. Adicione créditos em console.anthropic.com.";
    if (s === 404) return "Modelo não encontrado. Escolha outro modelo nas opções.";
    if (s === 429) return "Limite de uso atingido. Aguarde um minuto e tente de novo.";
    if (s === 529 || s === 503) return "A API está sobrecarregada no momento. Tente de novo em instantes.";
    if (e instanceof TypeError) return "Falha de conexão com a API. Verifique sua internet e tente de novo.";
    return "Erro: " + e.message;
  }

  // ---------- eventos ----------
  el.form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var produto = el.produto.value.trim();
    if (!produto) return;
    if (!USA_PROXY && !el.chave.value.trim()) {
      el.detChave.open = true; el.chave.focus();
      el.copiado.textContent = "Informe sua chave da API ou use o botão para copiar o prompt.";
      return;
    }
    if (!USA_PROXY) {
      if (el.lembrar.checked) lsSet("rc_chave", el.chave.value.trim()); else lsDel("rc_chave");
    }
    lsSet("rc_modelo", el.modelo.value);
    if (el.cep.value.trim()) lsSet("rc_cep", el.cep.value.trim());
    el.copiado.textContent = "";
    pesquisar(produto);
    el.status.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  el.parar.addEventListener("click", function () { if (controle) controle.abort(); });

  function copiarTexto(t, ok) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(ok);
    var ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); ok(); } catch (e) {} document.body.removeChild(ta);
    return Promise.resolve();
  }

  el.copiar.addEventListener("click", function () {
    copiarTexto(textoRelatorio, function () { el.copiar.textContent = "Copiado!"; setTimeout(function () { el.copiar.textContent = "Copiar relatório"; }, 1600); });
  });
  el.baixar.addEventListener("click", function () {
    var nome = "pesquisa-" + (el.produto.value.trim() || "produto").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) + ".md";
    var extra = Object.keys(fontes).length ? "\n\n---\n\n## Páginas consultadas\n\n" + Object.keys(fontes).map(function (u) { return "- [" + (fontes[u] || u) + "](" + u + ")"; }).join("\n") : "";
    var blob = new Blob([textoRelatorio + extra], { type: "text/markdown;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  el.imprimir.addEventListener("click", function () { window.print(); });

  el.copiarPrompt.addEventListener("click", function () {
    var produto = el.produto.value.trim();
    if (!produto) { el.copiado.textContent = "Digite o produto primeiro."; el.produto.focus(); return; }
    var t = montarSistema() + "\n\n---\n\n" + montarPedidoUsuario(produto, el.cep.value.trim(), el.orcamento.value.trim(), el.detalhes.value.trim());
    copiarTexto(t, function () {
      el.copiado.innerHTML = 'Prompt copiado! Cole em <a href="https://claude.ai/new" target="_blank" rel="noopener">claude.ai</a> com a pesquisa na web ativada.';
    });
  });
})();
