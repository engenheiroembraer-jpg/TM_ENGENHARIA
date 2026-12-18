import { get, put } from "@vercel/blob";

const ARQUIVO = "disputas.json"; const ARQUIVO_CANCELADOS = "cancelados.json"; function idsCancelados(dados) { return [...new Set(((dados && dados.excluidos) || []).map((x) => String((x && x.id) || "")).filter(Boolean))]; } async function salvarCancelados(dados) { const ids = idsCancelados(dados); const conteudo = JSON.stringify({ ids, atualizadoEm: new Date().toISOString() }, null, 2); await put(ARQUIVO_CANCELADOS, conteudo, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 }); const token = process.env.GITHUB_TOKEN || process.env.TM_GITHUB_TOKEN; if (!token) return; try { const url = "https://api.github.com/repos/engenheiroembraer-jpg/TM_ENGENHARIA/contents/cancelados.json"; const cab = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" }; const atual = await fetch(url, { headers: cab }); let sha; let existentes = []; if (atual.ok) { const info = await atual.json(); sha = info.sha; try { existentes = JSON.parse(Buffer.from(info.content || "", "base64").toString("utf8")).ids || []; } catch (e) {} } const todos = [...new Set([...existentes.map(String), ...ids])]; await fetch(url, { method: "PUT", headers: cab, body: JSON.stringify({ message: "Atualiza cancelados.json pelo Cockpit TM", content: Buffer.from(JSON.stringify({ ids: todos }, null, 2)).toString("base64"), sha }) }); } catch (e) { console.error("cancelados github", e); } }

function texto(v, max = 2000) {
  return String(v ?? "").slice(0, max);
}

function numero(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function limparAnalise(a) {
  if (!a || typeof a !== "object" || !a.id) return null;
  return {
    id: texto(a.id, 120),
    orgao: texto(a.orgao, 300),
    objeto: texto(a.objeto, 2000),
    cidade: texto(a.cidade, 160),
    categoria: texto(a.categoria, 300),
    valorEstimado: numero(a.valorEstimado),
    prazoCadastro: texto(a.prazoCadastro, 80),
    linkEdital: texto(a.linkEdital, 600),
    status: a.status === "pronta" ? "pronta" : "solicitada",
    resumo: texto(a.resumo, 6000),
    audio: Boolean(a.audio),
    solicitadaEm: texto(a.solicitadaEm, 80) || new Date().toISOString(),
    concluidaEm: texto(a.concluidaEm, 80),
  };
}

function limparDisputa(d) {
  if (!d || typeof d !== "object" || !d.id) return null;
  return {
    id: texto(d.id, 120),
    orgao: texto(d.orgao, 300),
    objeto: texto(d.objeto, 2000),
    cidade: texto(d.cidade, 160),
    categoria: texto(d.categoria, 300),
    valorEstimado: numero(d.valorEstimado),
    valorEntrada: numero(d.valorEntrada),
    prazoCadastro: texto(d.prazoCadastro, 80),
    dataSessao: texto(d.dataSessao, 80),
    linkEdital: texto(d.linkEdital, 600),
    linkSistemaOrigem: texto(d.linkSistemaOrigem, 600),
    aceitoEm: texto(d.aceitoEm, 80) || new Date().toISOString(),
    status: d.status === "cancelada" ? "cancelada" : "aguardando_cadastro",
    atualizadoEm: new Date().toISOString(),
  };
}

async function lerEstado() {
  try {
    const resultado = await get(ARQUIVO, { access: "private" });
    if (!resultado || resultado.statusCode !== 200 || !resultado.stream) {
      return { disputas: [], excluidos: [], analises: [] };
    }
    const bruto = await new Response(resultado.stream).text();
    const estado = JSON.parse(bruto || "{}");
    return {
      disputas: Array.isArray(estado.disputas)
        ? estado.disputas.map(limparDisputa).filter(Boolean)
        : [],
      excluidos: Array.isArray(estado.excluidos)
        ? estado.excluidos
            .filter((x) => x && x.id)
            .map((x) => ({
              id: texto(x.id, 120),
              orgao: texto(x.orgao, 300),
              cidade: texto(x.cidade, 160),
              excluidoEm: texto(x.excluidoEm, 80) || new Date().toISOString(),
            }))
        : [],
      analises: Array.isArray(estado.analises)
        ? estado.analises.map(limparAnalise).filter(Boolean)
        : [],
    };
  } catch (e) {
    if (e && (e.name === "BlobNotFoundError" || /not found/i.test(String(e.message || e)))) {
      return { disputas: [], excluidos: [], analises: [] };
    }
    throw e;
  }
}

async function salvarEstado(estado) {
  const limpo = {
    disputas: estado.disputas.map(limparDisputa).filter(Boolean),
    excluidos: estado.excluidos,
    analises: (estado.analises || []).map(limparAnalise).filter(Boolean),
    atualizadoEm: new Date().toISOString(),
  };
  await put(ARQUIVO, JSON.stringify(limpo), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
  });
  await salvarCancelados(limpo); return limpo;
}

function pinConfere(recebido, esperado) {
  if (!recebido || !esperado || recebido.length !== esperado.length) return false;
  let diferente = 0;
  for (let i = 0; i < recebido.length; i++) {
    diferente |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  }
  return diferente === 0;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const pinFamilia = process.env.TM_FAMILIA_PIN || "";
  const pinMatriz = process.env.TM_MATRIZ_PIN || "";
  const tokenMentor = process.env.TM_MENTOR_TOKEN || "";
  if (!pinFamilia || !pinMatriz) {
    return res.status(503).json({
      ok: false,
      erro: "PINs ainda não configurados pela matriz.",
      configuracaoPendente: true,
    });
  }

  const pin = String(req.headers["x-tm-pin"] || "");
  const tipoPin = String(req.headers["x-tm-pin-tipo"] || "familia");
  const ehFamilia = pinConfere(pin, pinFamilia);
  const ehMatriz = pinConfere(pin, pinMatriz);
  const ehMentor = Boolean(tokenMentor) && pinConfere(pin, tokenMentor);

  try {
    if (req.method === "GET") {
      if (req.query && req.query.cancelados) { const estadoCancelados = await lerEstado(); return res.status(200).json({ ok: true, ids: idsCancelados(estadoCancelados) }); }       if (!ehFamilia && !ehMatriz && !ehMentor) {
        return res.status(401).json({ ok: false, erro: "PIN incorreto." });
      }
      const audioId = texto(req.query?.audio, 120);
      if (audioId) {
        const arquivo = await get(`analises/${audioId}.mp3`, { access: "private" });
        if (!arquivo || arquivo.statusCode !== 200 || !arquivo.stream) {
          return res.status(404).json({ ok: false, erro: "Áudio ainda não disponível." });
        }
        const buffer = Buffer.from(await new Response(arquivo.stream).arrayBuffer());
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Content-Length", String(buffer.length));
        return res.status(200).send(buffer);
      }
      const estado = await lerEstado();
      return res.status(200).json({ ok: true, ...estado });
    }

    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, erro: "Método não permitido." });
    }

    const corpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const acao = texto(corpo.acao, 40);
    const id = texto(corpo.id || corpo.disputa?.id, 120);
    if (!id) return res.status(400).json({ ok: false, erro: "Edital não informado." });

    const acoesFamilia = ["aceitar", "cancelar", "reativar", "arquivar", "solicitar_analise"];
    const acoesMatriz = ["excluir", "restaurar", "concluir_analise"];
    if (acoesFamilia.includes(acao) && !ehFamilia && !ehMatriz) {
      return res.status(401).json({ ok: false, erro: "PIN da família incorreto." });
    }
    if (acoesMatriz.includes(acao) && !ehMatriz && !(acao === "concluir_analise" && ehMentor)) {
      return res.status(401).json({ ok: false, erro: "Só a matriz pode excluir ou restaurar." });
    }
    if (!acoesFamilia.includes(acao) && !acoesMatriz.includes(acao)) {
      return res.status(400).json({ ok: false, erro: "Ação desconhecida." });
    }

    const estado = await lerEstado();

    if (acao === "aceitar") {
      const disputa = limparDisputa(corpo.disputa);
      if (!disputa || !(disputa.valorEntrada > 0)) {
        return res.status(400).json({ ok: false, erro: "Informe o valor de entrada aceito." });
      }
      disputa.status = "aguardando_cadastro";
      estado.disputas = [disputa, ...estado.disputas.filter((d) => d.id !== id)];
      estado.excluidos = estado.excluidos.filter((x) => x.id !== id);
    } else if (acao === "cancelar" || acao === "reativar") {
      const disputa = estado.disputas.find((d) => d.id === id);
      if (!disputa) return res.status(404).json({ ok: false, erro: "Disputa não encontrada." });
      disputa.status = acao === "cancelar" ? "cancelada" : "aguardando_cadastro";
      disputa.atualizadoEm = new Date().toISOString();
    } else if (acao === "arquivar") {
      const disputa = estado.disputas.find((d) => d.id === id);
      if (!disputa) return res.status(404).json({ ok: false, erro: "Disputa não encontrada." });
      if (disputa.status !== "cancelada") {
        return res.status(400).json({ ok: false, erro: "Cancele a disputa antes de fechar o card." });
      }
      // Fecha o card cancelado da área Disputando em todos os aparelhos,
      // sem excluir o edital da lista principal.
      estado.disputas = estado.disputas.filter((d) => d.id !== id);
    } else if (acao === "excluir") {
      const disputa = estado.disputas.find((d) => d.id === id);
      estado.disputas = estado.disputas.filter((d) => d.id !== id);
      if (!estado.excluidos.some((x) => x.id === id)) {
        estado.excluidos.unshift({
          id,
          orgao: texto(corpo.orgao || disputa?.orgao, 300),
          cidade: texto(corpo.cidade || disputa?.cidade, 160),
          excluidoEm: new Date().toISOString(),
        });
      }
    } else if (acao === "solicitar_analise") {
      const analise = limparAnalise(corpo.analise);
      if (!analise) return res.status(400).json({ ok: false, erro: "Edital não informado." });
      analise.status = "solicitada";
      analise.resumo = "";
      analise.concluidaEm = "";
      estado.analises = [analise, ...(estado.analises || []).filter((a) => a.id !== id)];
    } else if (acao === "concluir_analise") {
      const analise = (estado.analises || []).find((a) => a.id === id);
      if (!analise) return res.status(404).json({ ok: false, erro: "Análise não encontrada." });
      analise.status = "pronta";
      analise.resumo = texto(corpo.resumo, 6000);
      analise.concluidaEm = new Date().toISOString();
      if (corpo.audioBase64) {
        const audio = Buffer.from(String(corpo.audioBase64), "base64");
        if (audio.length > 3500000) {
          return res.status(413).json({ ok: false, erro: "Áudio muito grande." });
        }
        await put(`analises/${id}.mp3`, audio, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "audio/mpeg",
          cacheControlMaxAge: 0,
        });
        analise.audio = true;
      }
    } else if (acao === "restaurar") {
      estado.excluidos = estado.excluidos.filter((x) => x.id !== id);
    }

    const salvo = await salvarEstado(estado);
    return res.status(200).json({ ok: true, ...salvo });
  } catch (e) {
    console.error("Erro em /api/disputas", e);
    return res.status(500).json({ ok: false, erro: "Não foi possível sincronizar agora." });
  }
}
