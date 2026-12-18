/* TM Engenharia — Mentor / Varredura no próprio card.
   Ao clicar em Mentor no card: busca compra, itens e documentos na API do PNCP,
   lê TR/anexos disponíveis (PDF com texto; PDF digitalizado via OCR pt-BR),
   analisa CAT/atestado, INMETRO, hidrostático, subcontratação, médico/brigada,
   prazos, garantia, custos e ME/EPP, mostra veredito, piso/lucro editável,
   próximos passos e áudio (speechSynthesis pt-BR) dentro do card — sem abrir
   conversa/modal. Não altera Proposta, Precificação, PNCP, Documentos,
   cancelados nem o logo: só intercepta o clique data-acao="mentor". */
(function () {
  'use strict';
  var PDF_JS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var TESSERACT_JS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  var cache = new Map();
  var pdfPromise = null;
  var ocrPromise = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return String(s || '').split('').map(function (ch) {
      var base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return base.length ? base.charAt(0) : ' ';
    }).join('');
  }
  function brl(v) {
    var n = Number(v);
    if (!isFinite(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function dataBR(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }

  function injectStyle() {
    if (document.getElementById('mv-style')) return;
    var st = document.createElement('style');
    st.id = 'mv-style';
    st.textContent = [
      '.mv-panel{grid-column:1/-1;flex:1 1 100%;width:100%;box-sizing:border-box;margin-top:12px;padding:14px;border:1px solid #155e75;border-radius:14px;background:#0f2a43;color:#e2e8f0;font-size:14px;line-height:1.5;text-align:left}',
      '.mv-panel h3{margin:0 0 8px;font-size:17px;color:#7dd3fc}',
      '.mv-panel h4{margin:16px 0 6px;font-size:14px;color:#bae6fd;text-transform:uppercase;letter-spacing:.04em}',
      '.mv-panel p{margin:6px 0}.mv-panel ul,.mv-panel ol{margin:6px 0 6px 20px;padding:0}',
      '.mv-panel a{color:#7dd3fc;word-break:break-word}',
      '.mv-verdict{padding:12px;border-radius:12px;font-weight:800;font-size:18px;margin:10px 0}',
      '.mv-ok{background:#14532d;color:#bbf7d0}.mv-warn{background:#713f12;color:#fde68a}.mv-bad{background:#7f1d1d;color:#fecaca}',
      '.mv-topic{padding:8px 0;border-top:1px solid rgba(125,211,252,.25)}',
      '.mv-pill{display:inline-block;padding:1px 8px;border-radius:999px;background:#0c4a6e;color:#bae6fd;font-size:12px;font-weight:700;margin-left:6px}',
      '.mv-pill.bad{background:#7f1d1d;color:#fecaca}.mv-pill.good{background:#14532d;color:#bbf7d0}.mv-pill.warn{background:#713f12;color:#fde68a}',
      '.mv-evidence{color:#cbd5e1;font-size:13px;margin-top:3px}',
      '.mv-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}',
      '.mv-grid label{font-size:12px;color:#bae6fd;display:block}',
      '.mv-grid input{width:100%;box-sizing:border-box;margin-top:3px;padding:10px;border-radius:10px;border:1px solid #0369a1;background:#082f49;color:#fff;font-size:16px}',
      '.mv-btn{min-height:44px;padding:10px 14px;border-radius:999px;border:1px solid #0284c7;background:#0369a1;color:#fff;font-weight:700;cursor:pointer;margin:4px 4px 4px 0}',
      '.mv-btn.secondary{background:transparent;color:#7dd3fc}',
      '.mv-status{color:#fde68a;font-weight:700}',
      '.mv-small{font-size:12px;color:#a8bdd1}',
      '@media (max-width:560px){.mv-grid{grid-template-columns:1fr 1fr}.mv-verdict{font-size:16px}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function relabel() {
    document.querySelectorAll('[data-acao="mentor"]').forEach(function (b) {
      if (!/varredura/i.test(b.textContent || '')) {
        b.textContent = '🧭 Mentor / Varredura';
        b.title = 'Buscar documentos no PNCP, ler TR/anexos e ouvir o mentor neste card';
      }
    });
  }

  function fetchTimeout(url, ms, opts) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, ms || 30000);
    var o = Object.assign({}, opts || {}, { signal: ctrl.signal });
    return fetch(url, o).finally(function () { clearTimeout(t); });
  }
  async function fetchJSON(url) {
    var r = await fetchTimeout(url, 30000, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + url);
    return r.json();
  }
  async function fetchJSONFirst(urls) {
    var last = null;
    for (var i = 0; i < urls.length; i++) {
      try { return await fetchJSON(urls[i]); } catch (e) { last = e; }
    }
    throw last || new Error('Sem resposta do PNCP');
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Falha ao carregar ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfPromise) {
      pdfPromise = loadScript(PDF_JS).then(function () {
        if (!window.pdfjsLib) throw new Error('PDF.js não carregou');
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
        return window.pdfjsLib;
      });
    }
    return pdfPromise;
  }
  function loadOcr() {
    if (!ocrPromise) {
      ocrPromise = (window.Tesseract ? Promise.resolve() : loadScript(TESSERACT_JS)).then(function () {
        if (!window.Tesseract) throw new Error('OCR não carregou');
        return window.Tesseract.createWorker('por');
      });
    }
    return ocrPromise;
  }

  async function pdfText(buffer, onPage) {
    var pdfjs = await loadPdfJs();
    var pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
    var pages = Math.min(pdf.numPages, 80);
    var out = [];
    for (var p = 1; p <= pages; p++) {
      if (onPage) onPage(p, pdf.numPages);
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var line = '';
      tc.items.forEach(function (it) { line += it.str + (it.hasEOL ? '\n' : ' '); });
      out.push(line);
    }
    return { texto: out.join('\n'), paginas: pdf.numPages, pdf: pdf };
  }

  async function ocrPdf(pdf, titulo, onStatus, budget) {
    var worker = await loadOcr();
    var total = Math.min(pdf.numPages, budget && budget.restantes != null ? budget.restantes : pdf.numPages);
    var out = [];
    for (var p = 1; p <= total; p++) {
      if (onStatus) onStatus('OCR (PDF digitalizado) de ' + titulo + ' — página ' + p + ' de ' + pdf.numPages + '… pode demorar no celular.');
      var page = await pdf.getPage(p);
      var viewport = page.getViewport({ scale: 1.6 });
      var canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
      var res = await worker.recognize(canvas);
      out.push(res && res.data ? res.data.text : '');
      if (budget) budget.restantes--;
    }
    return out.join('\n');
  }

  function prioridadeDoc(d) {
    var t = norm((d.titulo || '') + ' ' + (d.tipoDocumentoNome || ''));
    if (/termo de referencia|\btr\b/.test(t)) return 0;
    if (/edital|aviso|dispensa/.test(t)) return 1;
    if (/especificac|anexo|planilha|orcamento/.test(t)) return 2;
    if (/minuta|contrato/.test(t)) return 3;
    return 4;
  }

  async function lerDocumento(ids, doc, indice, onStatus, opts) {
    opts = opts || {};
    var seqDoc = doc.sequencialDocumento || doc.sequencial || (indice + 1);
    var titulo = doc.titulo || doc.tipoDocumentoNome || ('Documento ' + seqDoc);
    var proxy = '/api/mentor-doc?cnpj=' + ids.cnpj + '&ano=' + ids.ano + '&seq=' + ids.seq + '&arquivo=' + seqDoc;
    var cacheKey = 'mv-ocr-' + ids.chave + '-' + seqDoc;
    if (!opts.forcar) {
      try {
        var salvo = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (salvo && salvo.texto && salvo.texto.length > 300) {
          return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: salvo.texto, paginas: salvo.paginas || 0, bytes: 0, ocr: true, cache: true };
        }
      } catch (e) {}
    }
    var urls = [proxy];
    if (doc.url) urls.push(doc.url);
    var buffer = null, lastErr = null;
    for (var i = 0; i < urls.length; i++) {
      try {
        var r = await fetchTimeout(urls[i], 60000);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        buffer = await r.arrayBuffer();
        break;
      } catch (e) { lastErr = e; }
    }
    if (!buffer) {
      return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, erro: String(lastErr && lastErr.message || lastErr), texto: '', paginas: 0, bytes: 0 };
    }
    var bytes = buffer.byteLength;
    var head = new Uint8Array(buffer.slice(0, 5));
    var isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    var isZip = head[0] === 0x50 && head[1] === 0x4b;
    try {
      if (isPdf) {
        var res = await pdfText(buffer, function (p, total) {
          if (onStatus) onStatus('Lendo ' + titulo + ' — página ' + p + ' de ' + total + '…');
        });
        var limpo = (res.texto || '').replace(/\s/g, '').length;
        if (limpo <= 300 && prioridadeDoc(doc) <= 2 && (!opts.budget || opts.budget.restantes > 0)) {
          var textoOcr = await ocrPdf(res.pdf, titulo, onStatus, opts.budget);
          if ((textoOcr || '').replace(/\s/g, '').length > limpo) {
            try { localStorage.setItem(cacheKey, JSON.stringify({ texto: textoOcr, paginas: res.paginas, ts: Date.now() })); } catch (e) {}
            return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: textoOcr, paginas: res.paginas, bytes: bytes, ocr: true };
          }
        }
        return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: res.texto, paginas: res.paginas, bytes: bytes };
      }
      if (isZip) {
        return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: '', paginas: 0, bytes: bytes, erro: 'Arquivo compactado/Office: baixar pelo link oficial para conferir.' };
      }
      var txt = new TextDecoder('utf-8').decode(buffer);
      if (/<html|<body/i.test(txt.slice(0, 500))) txt = txt.replace(/<[^>]+>/g, ' ');
      return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: txt, paginas: 0, bytes: bytes };
    } catch (e) {
      return { titulo: titulo, tipo: doc.tipoDocumentoNome || '', url: doc.url || proxy, texto: '', paginas: 0, bytes: bytes, erro: 'Não consegui extrair o texto: ' + String(e && e.message || e) };
    }
  }

  function trechos(textoOriginal, textoNorm, regex, max) {
    var out = [], seen = {}, m;
    var re = new RegExp(regex.source, 'gi');
    while ((m = re.exec(textoNorm)) && out.length < (max || 2)) {
      var ini = Math.max(0, m.index - 90);
      var fim = Math.min(textoOriginal.length, m.index + m[0].length + 180);
      var trecho = textoOriginal.slice(ini, fim).replace(/\s+/g, ' ').trim();
      var chave = trecho.slice(0, 90).toLowerCase();
      if (!seen[chave]) { seen[chave] = 1; out.push((ini > 0 ? '…' : '') + trecho + (fim < textoOriginal.length ? '…' : '')); }
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return out;
  }
  function tem(textoNorm, regex) { return regex.test(textoNorm); }

  function analisar(ctx) {
    var compra = ctx.compra || {}, itens = ctx.itens || [], docs = ctx.docs || [], local = ctx.local || {};
    var objeto = compra.objetoCompra || local.objeto || '';
    var itensTexto = itens.map(function (i) { return (i.descricao || '') + ' ' + (i.materialOuServicoNome || ''); }).join('\n');
    var docsTexto = docs.map(function (d) { return '\n[' + d.titulo + ']\n' + (d.texto || ''); }).join('\n');
    var texto = objeto + '\n' + itensTexto + '\n' + docsTexto;
    var n = norm(texto);
    var valor = Number(compra.valorTotalEstimado || local.valor || local.valor_estimado || 0) || 0;
    var encerramento = compra.dataEncerramentoProposta || local.prazo || local.data_sessao || null;
    var agora = new Date();
    var fimProposta = encerramento ? new Date(encerramento) : null;
    var expirado = !!(fimProposta && !isNaN(fimProposta) && fimProposta < agora);
    var diasRestantes = fimProposta && !isNaN(fimProposta) ? Math.ceil((fimProposta - agora) / 86400000) : null;
    var f = {
      cat: tem(n, /certidao de acervo|acervo tecnico|\bcat\b/), 
      atestado: tem(n, /atestado de capacidade|atestados? (que|de) comprov|capacidade tecnica|qualificacao tecnica|aptidao tecnica|comprovacao de experiencia/), 
      inmetro: tem(n, /inmetro|registro do objeto|organismo de inspecao|empresa registrada|certificado de conformidade/), 
      hidro: tem(n, /hidrostatic|ensaio de pressao|teste de pressao/), 
      extintor: tem(n, /extintor|recarga|mangueira de incendio|hidrante/), 
      medico: tem(n, /medico|medicina do trabalho|exame clinico|clinica|pcmso|\baso\b/), 
      brigada: tem(n, /brigada|brigadista|bombeiro civil|treinamento.*incendio|instrutor/), 
      avcb: tem(n, /avcb|clcb|auto de vistoria|corpo de bombeiros/), 
      visita: tem(n, /visita tecnica|vistoria previa|visita ao local/), 
      rt: tem(n, /responsavel tecnico|\bcrea\b|\bcau\b|\bart\b|registro.*conselho/), 
      garantia: tem(n, /garantia contratual|seguro[- ]garantia|caucao|garantia de execucao/), 
      garantiaMencao: tem(n, /garantia/), 
      amostra: tem(n, /amostra|prova de conceito/)
    };
    var subTrechos = trechos(texto, n, /subcontrat/, 3);
    var subNorm = norm(subTrechos.join(' '));
    f.subVedada = /vedada|proibida|nao sera admitida|nao e admitida|nao podera subcontratar|nao sera permitida/.test(subNorm);
    f.subPermitida = !f.subVedada && /admitida|permitida|podera subcontratar|sera permitida/.test(subNorm);
    f.subMencao = subTrechos.length > 0;
    var beneficioItens = itens.map(function (i) { return i.tipoBeneficioNome || ''; }).filter(Boolean);
    var beneficioTexto = beneficioItens.join('; ');
    f.meEppExclusivo = /exclusiv/i.test(beneficioTexto) || tem(n, /participacao exclusiva|exclusiva para micro|destinad[ao] a microempresa|exclusividade.*me\b/);
    f.meEpp = f.meEppExclusivo || tem(n, /microempresa|empresa de pequeno porte|me\/epp|lei complementar[^.]{0,20}123|\blc 123\b/);
    var prazos = [], prazoVisto = {}, pm;
    var rePrazo = /(\d{1,3})\s*(\([^)]{0,40}\)\s*)?(dias|dia|meses|mes|horas|hora)\b/g;
    while ((pm = rePrazo.exec(n)) && prazos.length < 8) {
      var janela = n.slice(Math.max(0, pm.index - 130), pm.index + 130);
      if (!/prazo|execu|entrega|vigencia|pagamento|assinatura|inicio|conclus|realiza|treinamento|vistoria/.test(janela)) continue;
      var trechoP = texto.slice(Math.max(0, pm.index - 110), pm.index + 150).replace(/\s+/g, ' ').trim();
      var chaveP = pm[1] + pm[3] + trechoP.slice(0, 50);
      if (!prazoVisto[chaveP]) { prazoVisto[chaveP] = 1; prazos.push(trechoP); }
    }
    var garantiaPct = null;
    var gm = n.match(/garantia[^.]{0,140}?(\d{1,2}(?:[.,]\d+)?)\s*%/);
    if (gm) garantiaPct = gm[1];
    var valoresDocs = [];
    var vm, reValor = /R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}/g;
    while ((vm = reValor.exec(texto)) && valoresDocs.length < 30) {
      if (valoresDocs.indexOf(vm[0]) < 0) valoresDocs.push(vm[0]);
    }
    var docsLidos = docs.filter(function (d) { return (d.texto || '').replace(/\s/g, '').length > 300; });
    var docsSemTexto = docs.filter(function (d) { return (d.texto || '').replace(/\s/g, '').length <= 300; });
    var frentes = [f.extintor, f.brigada, f.avcb, f.medico, f.hidro].filter(Boolean).length;
    var score = 100, motivos = [], condicoes = [];
    if (expirado) { score -= 100; motivos.push('Prazo de proposta já encerrado em ' + dataBR(encerramento) + '.'); }
    if (f.inmetro) { score -= 18; motivos.push('Há exigência/risco INMETRO ou registro: confirmar se a TM tem registro próprio; sem isso, só com parceiro registrado cotado antes do lance.'); condicoes.push('Cotar parceiro com registro INMETRO e pedir o certificado/registro antes de lançar.'); }
    if (f.hidro) { score -= 12; motivos.push('Aparece ensaio/teste hidrostático: confirmar quem executa, prazo e custo por unidade.'); condicoes.push('Confirmar execução e preço do teste hidrostático (próprio ou parceiro).'); }
    if (f.cat || f.atestado) { score -= (f.cat ? 14 : 0) + (f.atestado ? 10 : 0); motivos.push('Aparece CAT/atestado/capacidade técnica e o Cockpit registra que a TM ainda não tem atestado (CAT): se for exigência de habilitação, não entrar até ter o documento ou parceria formal aceita pelo edital.'); condicoes.push('Confirmar se CAT/atestado é exigência de habilitação e se o acervo disponível é aceito; sem isso, não lançar.'); }
    if (f.medico) { score -= 10; motivos.push('Aparece frente médica/clínica/exames: cotar clínica/médico e formalizar a parceria, não absorver no escuro.'); condicoes.push('Cotar clínica/médico do trabalho e exames, se o TR exigir, e formalizar a parceria.'); }
    if (f.brigada) { score -= 8; motivos.push('Há treinamento/brigada: confirmar carga horária, instrutor, local, material e nº de participantes.'); condicoes.push('Confirmar carga horária da brigada, instrutor habilitado, local e material.'); }
    if (f.avcb) { score -= 8; motivos.push('Há AVCB/CLCB/Corpo de Bombeiros: o risco é retrabalho e retorno para correção até a emissão.'); condicoes.push('Prever retorno(s) ao local e correções até a emissão do AVCB/CLCB; deixar claro o que é custo do órgão.'); }
    if (f.subVedada) { score -= 25; motivos.push('Subcontratação VEDADA nos trechos lidos: parceiro externo pode inabilitar — não entrar contando com subcontratação.'); }
    else if (f.subPermitida) { score += 5; motivos.push('Subcontratação aparece como admitida/permitida nos trechos lidos (conferir limite percentual no edital).'); }
    else if (!f.subMencao && (f.inmetro || f.hidro || f.medico)) { score -= 6; motivos.push('Subcontratação não localizada nos documentos lidos: confirmar no edital/TR antes de contar com parceiro.'); condicoes.push('Confirmar por escrito no edital/TR se pode subcontratar a parte INMETRO/hidrostático/médica.'); }
    if (f.garantia) { score -= 6; motivos.push('Há garantia contratual/caução' + (garantiaPct ? ' de ' + garantiaPct + '%' : '') + ': incluir custo financeiro no piso.'); }
    if (valor > 0 && valor < 10000 && frentes >= 3) { score -= 10; motivos.push('Valor estimado baixo (' + brl(valor) + ') para objeto com várias frentes (' + frentes + '): margem apertada, deslocamento e retorno comem o lucro.'); }
    if (f.meEppExclusivo) { score += 6; motivos.push('Benefício/exclusividade ME/EPP identificado: vantagem se a TM estiver enquadrada e com a declaração pronta.'); }
    if (docs.length && !docsLidos.length) { score -= 20; motivos.push('Nenhum documento teve texto extraível nem por OCR: veredito limitado ao objeto/itens — ler o TR manualmente antes de decidir.'); }
    else if (docsSemTexto.length) { score -= 6; motivos.push(docsSemTexto.length + ' documento(s) sem texto extraível ou não lido(s): conferir manualmente pelo link oficial.'); }
    var motivosLocais = local.verificacao_motivos || local.motivos || [];
    if (motivosLocais.length) motivos.push('Alerta já registrado no Cockpit: ' + motivosLocais.join(' | '));
    score = Math.max(0, Math.min(100, score));
    var veredito, classe;
    if (expirado) { veredito = 'NÃO ENTRAR — prazo encerrado'; classe = 'mv-bad'; }
    else if (f.subVedada && (f.inmetro || f.hidro || f.medico)) { veredito = 'NÃO ENTRAR SOZINHO'; classe = 'mv-bad'; }
    else if (score >= 75 && docsLidos.length && !f.cat && !f.atestado) { veredito = 'PODE ENTRAR'; classe = 'mv-ok'; }
    else if (score >= 42) { veredito = 'PODE ENTRAR COM CONDIÇÕES'; classe = 'mv-warn'; }
    else { veredito = 'NÃO ENTRAR'; classe = 'mv-bad'; }
    var passos = [];
    if (!expirado) passos.push('Travar a decisão até ' + dataBR(encerramento) + (diasRestantes != null ? ' (' + diasRestantes + ' dia(s))' : '') + ': não deixar a conferência para a véspera.');
    condicoes.forEach(function (c) { if (passos.indexOf(c) < 0) passos.push(c); });
    if (f.visita) passos.push('Agendar/registrar a visita ou vistoria técnica exigida e fotografar quantidades reais.');
    else passos.push('Confirmar quantidades reais no local/TR (extintores, participantes, áreas) antes de precificar.');
    passos.push('Precificar no piso/lucro abaixo com custo real: equipe, deslocamento, ART/taxas, peças/recarga, parceiro, retorno e impostos — não lançar abaixo do piso.');
    passos.push('Montar habilitação: certidões, contrato social, declaração ME/EPP (se aplicável), atestados/CAT e registros exigidos.');
    passos.push('Registrar proposta no portal da disputa e guardar o comprovante; conferir se o lance final ficou acima do piso.');
    function topico(nome, achou, regex, extra) {
      return { nome: nome, achou: !!achou, trechos: regex ? trechos(texto, n, regex, 2) : [], extra: extra || '' };
    }
    var topicos = [
      topico('CAT / acervo técnico', f.cat, /certidao de acervo|acervo tecnico|\bcat\b/), 
      topico('Atestado / capacidade técnica', f.atestado, /atestado de capacidade|atestados? (que|de) comprov|capacidade tecnica|qualificacao tecnica/), 
      topico('INMETRO / registro', f.inmetro, /inmetro|registro do objeto|organismo de inspecao|certificado de conformidade/), 
      topico('Teste hidrostático', f.hidro, /hidrostatic|ensaio de pressao|teste de pressao/), 
      { nome: 'Subcontratação', achou: f.subMencao, trechos: subTrechos, extra: f.subVedada ? 'VEDADA nos trechos lidos' : (f.subPermitida ? 'Admitida/permitida nos trechos lidos — conferir limite' : (f.subMencao ? 'Mencionada — conferir se é vedada ou admitida' : 'Não localizada nos documentos lidos')) },
      topico('Médico / clínica / exames', f.medico, /medico|medicina do trabalho|exame clinico|clinica|pcmso/), 
      topico('Brigada / treinamento', f.brigada, /brigada|brigadista|bombeiro civil|treinamento/), 
      topico('AVCB / CLCB / Bombeiros', f.avcb, /avcb|clcb|auto de vistoria|corpo de bombeiros/), 
      { nome: 'Prazos', achou: prazos.length > 0 || !!encerramento, trechos: prazos.slice(0, 4), extra: 'Encerramento da proposta: ' + dataBR(encerramento) + (diasRestantes != null ? ' (' + diasRestantes + ' dia(s))' : '') },
      topico('Garantia', f.garantia || f.garantiaMencao, /garantia/, (f.garantia ? 'Garantia contratual/caução localizada.' : 'Menção a garantia localizada (conferir se é contratual ou do serviço).') + (garantiaPct ? ' Percentual localizado: ' + garantiaPct + '%.' : '')), 
      { nome: 'Custos / valores', achou: valor > 0, trechos: [], extra: 'Valor total estimado: ' + brl(valor) + (valoresDocs.length ? ' · Valores citados nos documentos: ' + valoresDocs.slice(0, 8).join(' · ') : '') },
      { nome: 'ME/EPP', achou: f.meEpp, trechos: trechos(texto, n, /microempresa|empresa de pequeno porte|me\/epp|lei complementar/, 2), extra: (beneficioTexto ? 'Benefício nos itens (PNCP): ' + beneficioTexto + '. ' : '') + (f.meEppExclusivo ? 'Exclusividade ME/EPP identificada.' : 'Exclusividade ME/EPP não identificada nos dados/documentos lidos.') }
    ];
    return {
      compra: compra, itens: itens, docs: docs, local: local, objeto: objeto, valor: valor,
      encerramento: encerramento, diasRestantes: diasRestantes, expirado: expirado,
      flags: f, score: score, veredito: veredito, classe: classe, motivos: motivos,
      passos: passos, topicos: topicos, docsLidos: docsLidos, docsSemTexto: docsSemTexto,
      beneficioTexto: beneficioTexto, geradoEm: new Date()
    };
  }

  function pisoPadrao(r) {
    return {
      custo: Math.round(r.valor * 0.55),
      parceiro: (r.flags.inmetro || r.flags.hidro || r.flags.medico) ? Math.round(r.valor * 0.15) : 0,
      desloc: 500, imposto: 10, margem: 20
    };
  }
  function calcularPiso(r, v) {
    var custos = num(v.custo) + num(v.parceiro) + num(v.desloc);
    var imp = Math.min(60, Math.max(0, num(v.imposto))) / 100;
    var mar = Math.min(80, Math.max(0, num(v.margem))) / 100;
    var piso = (1 - imp) > 0 ? custos / (1 - imp) : 0;
    var alvo = (1 - imp - mar) > 0.05 ? custos / (1 - imp - mar) : 0;
    var lucroEstimado = r.valor * (1 - imp) - custos;
    var descontoMax = r.valor > 0 ? Math.max(0, (1 - piso / r.valor) * 100) : 0;
    return { custos: custos, piso: piso, alvo: alvo, lucroEstimado: lucroEstimado, descontoMax: descontoMax };
  }
  function textoAudio(r) {
    var p = calcularPiso(r, pisoPadrao(r));
    var partes = [];
    partes.push('Mentor TM. Veredito: ' + r.veredito + '. Nota de encaixe ' + r.score + ' de 100.');
    partes.push('Objeto: ' + String(r.objeto || '').slice(0, 260) + '.');
    partes.push('Valor estimado ' + brl(r.valor) + '. Encerramento da proposta em ' + dataBR(r.encerramento) + '.');
    partes.push('Documentos lidos no PNCP: ' + r.docsLidos.length + ' de ' + r.docs.length + '.');
    r.motivos.slice(0, 5).forEach(function (m) { partes.push(m); });
    partes.push('No cenário inicial editável, o piso sem lucro fica em ' + brl(p.piso) + ' e o preço alvo com margem fica em ' + brl(p.alvo) + '. Ajuste os custos reais no card antes de lançar e não lance abaixo do piso.');
    partes.push('Próximos passos: ' + r.passos.slice(0, 4).join(' '));
    return partes.join(' ');
  }
  function pararAudio(panel) {
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    if (panel) { var b = panel.querySelector('[data-mv="ouvir"]'); if (b) b.textContent = '▶ Ouvir mentor'; }
  }
  function falar(texto, panel) {
    if (!('speechSynthesis' in window)) {
      var st = panel && panel.querySelector('.mv-audio-status');
      if (st) st.textContent = 'Este navegador não tem speechSynthesis; leia a transcrição abaixo. No Chrome do celular o áudio toca neste card.';
      return;
    }
    pararAudio(panel);
    var frases = String(texto).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [texto];
    var voz = null;
    try {
      var vozes = window.speechSynthesis.getVoices() || [];
      voz = vozes.find(function (v) { return /^pt[-_]BR/i.test(v.lang); }) || vozes.find(function (v) { return /^pt/i.test(v.lang); }) || null;
    } catch (e) {}
    var btn = panel && panel.querySelector('[data-mv="ouvir"]');
    var status = panel && panel.querySelector('.mv-audio-status');
    if (btn) btn.textContent = '🔊 Mentor falando…';
    if (status) status.textContent = 'Áudio do mentor tocando neste card (pt-BR). Toque em Parar para interromper.';
    frases.forEach(function (frase, idx) {
      var u = new SpeechSynthesisUtterance(frase.trim());
      u.lang = 'pt-BR';
      if (voz) u.voice = voz;
      u.rate = 0.98;
      if (idx === frases.length - 1) {
        u.onend = function () {
          if (btn) btn.textContent = '▶ Ouvir mentor';
          if (status) status.textContent = 'Áudio concluído. Toque em Ouvir mentor para repetir.';
        };
      }
      window.speechSynthesis.speak(u);
    });
  }

  function renderResultado(panel, r, ids) {
    var compra = r.compra || {};
    var orgao = (compra.orgaoEntidade && compra.orgaoEntidade.razaoSocial) || (r.local && r.local.orgao) || '';
    var municipio = compra.unidadeOrgao ? ((compra.unidadeOrgao.municipioNome || '') + '/' + (compra.unidadeOrgao.ufSigla || '')) : ((r.local && (r.local.cidade || r.local.municipio)) || '');
    var padrao = pisoPadrao(r);
    var calc = calcularPiso(r, padrao);
    var audio = textoAudio(r);
    panel._mvResultado = r;
    panel._mvAudio = audio;
    panel._mvIds = ids;
    var docsHtml = r.docs.length ? '<ul>' + r.docs.map(function (d) {
      var chars = (d.texto || '').replace(/\s/g, '').length;
      return '<li><a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.titulo) + '</a>' +
        (d.tipo ? ' — ' + esc(d.tipo) : '') + (d.paginas ? ' · ' + d.paginas + ' pág.' : '') +
        ' · ' + (chars > 300 ? chars.toLocaleString('pt-BR') + ' caracteres lidos' + (d.ocr ? ' (OCR)' : '') : '<strong>sem texto extraível</strong>') +
        (d.erro ? '<br><span class="mv-small">' + esc(d.erro) + '</span>' : '') + '</li>';
    }).join('') + '</ul>' : '<p>Nenhum documento retornado pela API do PNCP para esta compra.</p>';
    var itensHtml = r.itens.length ? '<ul>' + r.itens.slice(0, 12).map(function (i) {
      return '<li>' + esc(i.descricao || ('Item ' + (i.numeroItem || ''))) +
        (i.quantidade ? ' — ' + esc(i.quantidade) + ' ' + esc(i.unidadeMedida || '') : '') +
        (i.valorTotal ? ' · ' + brl(i.valorTotal) : '') +
        (i.tipoBeneficioNome ? ' · benefício: ' + esc(i.tipoBeneficioNome) : '') + '</li>';
    }).join('') + '</ul>' : '<p class="mv-small">Itens não retornados pela API; conferir no PNCP.</p>';
    var topicosHtml = r.topicos.map(function (t) {
      var pill = t.nome === 'Subcontratação' && r.flags.subVedada ? '<span class="mv-pill bad">vedada</span>'
        : t.achou ? '<span class="mv-pill warn">encontrado</span>'
        : '<span class="mv-pill good">não localizado</span>';
      var corpo = '';
      if (t.extra) corpo += '<div class="mv-evidence">' + esc(t.extra) + '</div>';
      if (t.trechos && t.trechos.length) corpo += t.trechos.map(function (x) { return '<div class="mv-evidence">“' + esc(x) + '”</div>'; }).join('');
      else if (!t.extra) corpo += '<div class="mv-evidence">Não localizado nos documentos lidos — não significa que não exista; confirmar no TR/edital completo.</div>';
      return '<div class="mv-topic"><strong>' + esc(t.nome) + '</strong>' + pill + corpo + '</div>';
    }).join('');
    panel.innerHTML =
      '<h3>🧭 Mentor / Varredura</h3>' +
      '<p><strong>' + esc(orgao) + '</strong>' + (municipio ? ' · ' + esc(municipio) : '') + '</p>' +
      '<p>' + esc(r.objeto) + '</p>' +
      '<p>Valor estimado: <strong>' + brl(r.valor) + '</strong> · Encerramento: <strong>' + esc(dataBR(r.encerramento)) + '</strong>' +
      (compra.modalidadeNome ? ' · ' + esc(compra.modalidadeNome) : '') +
      (compra.modoDisputaNome ? ' · disputa ' + esc(compra.modoDisputaNome) : '') + '</p>' +
      '<div class="mv-verdict ' + r.classe + '">' + esc(r.veredito) + ' <span style="font-size:13px;font-weight:600">(encaixe ' + r.score + '/100)</span></div>' +
      '<div><button type="button" class="mv-btn" data-mv="ouvir">▶ Ouvir mentor</button>' +
      '<button type="button" class="mv-btn secondary" data-mv="parar">⏹ Parar áudio</button>' +
      '<button type="button" class="mv-btn secondary" data-mv="refazer">↻ Refazer varredura</button>' +
      '<button type="button" class="mv-btn secondary" data-mv="fechar">Fechar</button></div>' +
      '<p class="mv-audio-status mv-small">Áudio do mentor neste card, em pt-BR, sem abrir conversa.</p>' +
      '<h4>Por que esse veredito</h4>' +
      (r.motivos.length ? '<ul>' + r.motivos.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '<p>Sem bloqueios localizados nos documentos lidos. Ainda assim, conferir habilitação e custos reais.</p>') +
      '<h4>Documentos do PNCP lidos (' + r.docsLidos.length + '/' + r.docs.length + ')</h4>' + docsHtml +
      '<h4>Itens (PNCP)</h4>' + itensHtml +
      '<h4>Análise do TR / anexos</h4>' + topicosHtml +
      '<h4>Piso / lucro (editável)</h4>' +
      '<p class="mv-small">Cenário inicial automático (custo direto 55% do estimado' + ((r.flags.inmetro || r.flags.hidro || r.flags.medico) ? ' + parceiro 15%' : '') + ' + deslocamento R$ 500). <strong>Não é o custo real da TM</strong>: ajuste com cotações reais antes de lançar.</p>' +
      '<div class="mv-grid">' +
      '<label>Custo direto (equipe/material)<input data-mv-calc="custo" type="number" inputmode="decimal" min="0" step="10" value="' + padrao.custo + '"></label>' +
      '<label>Parceiro/subcontratado<input data-mv-calc="parceiro" type="number" inputmode="decimal" min="0" step="10" value="' + padrao.parceiro + '"></label>' +
      '<label>Deslocamento/diárias/retorno<input data-mv-calc="desloc" type="number" inputmode="decimal" min="0" step="10" value="' + padrao.desloc + '"></label>' +
      '<label>Impostos/taxas (%)<input data-mv-calc="imposto" type="number" inputmode="decimal" min="0" max="60" step="0.5" value="' + padrao.imposto + '"></label>' +
      '<label>Margem alvo (%)<input data-mv-calc="margem" type="number" inputmode="decimal" min="0" max="80" step="1" value="' + padrao.margem + '"></label>' +
      '</div>' +
      '<div class="mv-piso"><p>Custos totais: <strong data-mv-out="custos">' + brl(calc.custos) + '</strong><br>' +
      'Piso sem lucro (não lançar abaixo): <strong data-mv-out="piso">' + brl(calc.piso) + '</strong><br>' +
      'Preço alvo com margem: <strong data-mv-out="alvo">' + brl(calc.alvo) + '</strong><br>' +
      'Lucro se fechar no valor estimado: <strong data-mv-out="lucro">' + brl(calc.lucroEstimado) + '</strong><br>' +
      'Desconto máximo até o piso: <strong data-mv-out="desconto">' + calc.descontoMax.toFixed(1).replace('.', ',') + '%</strong></p>' +
      '<p class="mv-small" data-mv-out="alerta">' + (calc.alvo > r.valor && r.valor > 0 ? '⚠️ Preço alvo acima do valor estimado: só vale disputar se os custos reais caírem ou se aceitar margem menor — nunca abaixo do piso.' : 'Preço alvo dentro do valor estimado neste cenário.') + '</p></div>' +
      '<h4>Próximos passos</h4><ol>' + r.passos.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>' +
      '<details><summary>Transcrição do áudio do mentor</summary><p>' + esc(audio) + '</p></details>' +
      '<p class="mv-small">Fonte: API pública do PNCP (compra, itens e arquivos) + leitura dos documentos disponíveis (OCR quando digitalizado). Varredura em ' + esc(dataBR(r.geradoEm)) + '. Confira sempre o edital/TR oficial antes de lançar.</p>';
    ligarPainel(panel);
  }

  function ligarPainel(panel) {
    panel.querySelectorAll('[data-mv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var acao = b.getAttribute('data-mv');
        if (acao === 'ouvir') falar(panel._mvAudio || '', panel);
        if (acao === 'parar') { pararAudio(panel); var s = panel.querySelector('.mv-audio-status'); if (s) s.textContent = 'Áudio parado.'; }
        if (acao === 'fechar') { pararAudio(panel); panel.remove(); }
        if (acao === 'refazer') {
          var ids = panel._mvIds;
          if (ids) { cache.delete(ids.chave); executar(panel, ids, true); }
        }
      });
    });
    panel.querySelectorAll('[data-mv-calc]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var r = panel._mvResultado; if (!r) return;
        var v = {};
        panel.querySelectorAll('[data-mv-calc]').forEach(function (i) { v[i.getAttribute('data-mv-calc')] = i.value; });
        var c = calcularPiso(r, v);
        function set(nome, txt) { var el = panel.querySelector('[data-mv-out="' + nome + '"]'); if (el) el.textContent = txt; }
        set('custos', brl(c.custos)); set('piso', brl(c.piso)); set('alvo', brl(c.alvo));
        set('lucro', brl(c.lucroEstimado)); set('desconto', c.descontoMax.toFixed(1).replace('.', ',') + '%');
        set('alerta', c.alvo > r.valor && r.valor > 0 ? '⚠️ Preço alvo acima do valor estimado: só vale disputar se os custos reais caírem ou se aceitar margem menor — nunca abaixo do piso.' : 'Preço alvo dentro do valor estimado neste cenário.');
      });
    });
  }

  function idsDoBotao(btn, card) {
    var bruto = btn.getAttribute('data-id') || '';
    var m = bruto.match(/(\d{14})_(\d{4})_(\d+)/);
    if (!m && card) m = (card.textContent || '').match(/(\d{14})_(\d{4})_(\d+)/);
    if (!m) return null;
    return { cnpj: m[1], ano: m[2], seq: m[3], chave: m[1] + '_' + m[2] + '_' + m[3] };
  }
  function localDoCard(chave) {
    try {
      if (typeof licitacoesData !== 'undefined' && Array.isArray(licitacoesData)) {
        return licitacoesData.find(function (x) { return x && x.id === chave; }) || null;
      }
    } catch (e) {}
    return null;
  }
  async function executar(panel, ids, forcar) {
    injectStyle();
    if (!forcar && cache.has(ids.chave)) {
      renderResultado(panel, cache.get(ids.chave), ids);
      falar(panel._mvAudio, panel);
      return;
    }
    panel.innerHTML = '<h3>🧭 Mentor / Varredura</h3><p class="mv-status">Buscando compra, itens e documentos na API do PNCP…</p>' +
      '<p class="mv-small">PNCP ' + esc(ids.chave) + ' · sem abrir conversa. Se o TR for digitalizado, o OCR pode levar alguns minutos na primeira vez (depois fica em cache neste aparelho).</p>';
    function status(msg) { var el = panel.querySelector('.mv-status'); if (el) el.textContent = msg; }
    var baseConsulta = 'https://pncp.gov.br/api/consulta/v1/orgaos/' + ids.cnpj + '/compras/' + ids.ano + '/' + ids.seq;
    var baseApi = 'https://pncp.gov.br/pncp-api/v1/orgaos/' + ids.cnpj + '/compras/' + ids.ano + '/' + ids.seq;
    var resultados = await Promise.allSettled([
      fetchJSONFirst([baseConsulta, baseApi]),
      fetchJSONFirst([baseApi + '/itens', baseConsulta + '/itens']),
      fetchJSONFirst([baseApi + '/arquivos', 'https://pncp.gov.br/api/pncp/v1/orgaos/' + ids.cnpj + '/compras/' + ids.ano + '/' + ids.seq + '/arquivos'])
    ]);
    var compra = resultados[0].status === 'fulfilled' ? resultados[0].value : null;
    var itens = resultados[1].status === 'fulfilled' && Array.isArray(resultados[1].value) ? resultados[1].value : [];
    var arquivos = resultados[2].status === 'fulfilled' && Array.isArray(resultados[2].value) ? resultados[2].value : [];
    if (!compra && !arquivos.length) {
      panel.innerHTML = '<h3>🧭 Mentor / Varredura</h3><p><strong>Não consegui consultar o PNCP agora.</strong></p>' +
        '<p class="mv-small">' + esc(resultados.map(function (r) { return r.status === 'rejected' ? String(r.reason && r.reason.message || r.reason) : 'ok'; }).join(' · ')) + '</p>' +
        '<p><a href="https://pncp.gov.br/app/editais/' + ids.cnpj + '/' + ids.ano + '/' + ids.seq + '" target="_blank" rel="noopener">Abrir o edital no PNCP</a></p>' +
        '<button type="button" class="mv-btn" data-mv="refazer">↻ Tentar de novo</button>' +
        '<button type="button" class="mv-btn secondary" data-mv="fechar">Fechar</button>';
      panel._mvIds = ids;
      ligarPainel(panel);
      return;
    }
    arquivos = arquivos.slice().sort(function (a, b) { return prioridadeDoc(a) - prioridadeDoc(b); }).slice(0, 6);
    var budget = { restantes: 24 };
    var docs = [];
    for (var i = 0; i < arquivos.length; i++) {
      status('Lendo documento ' + (i + 1) + ' de ' + arquivos.length + ': ' + (arquivos[i].titulo || arquivos[i].tipoDocumentoNome || 'documento') + '…');
      docs.push(await lerDocumento(ids, arquivos[i], i, status, { forcar: !!forcar, budget: budget }));
    }
    status('Analisando CAT/atestado, INMETRO, hidrostático, subcontratação, médico, prazos, garantia, custos e ME/EPP…');
    var resultado = analisar({ compra: compra, itens: itens, docs: docs, local: localDoCard(ids.chave) });
    cache.set(ids.chave, resultado);
    renderResultado(panel, resultado, ids);
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    falar(panel._mvAudio, panel);
  }
  function aoClicarMentor(event) {
    var btn = event.target && event.target.closest ? event.target.closest('[data-acao="mentor"]') : null;
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    injectStyle();
    try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) {}
    var card = btn.closest('article') || btn.parentElement;
    var ids = idsDoBotao(btn, card);
    var existente = card ? card.querySelector('.mv-panel') : null;
    if (existente) { pararAudio(existente); existente.remove(); return; }
    var panel = document.createElement('section');
    panel.className = 'mv-panel';
    panel.setAttribute('aria-live', 'polite');
    if (card) card.appendChild(panel); else btn.insertAdjacentElement('afterend', panel);
    if (!ids) {
      panel.innerHTML = '<h3>🧭 Mentor / Varredura</h3><p>Não identifiquei o código PNCP (CNPJ_ano_sequencial) neste card.</p>' +
        '<button type="button" class="mv-btn secondary" data-mv="fechar">Fechar</button>';
      ligarPainel(panel);
      return;
    }
    executar(panel, ids, false).catch(function (e) {
      panel.innerHTML = '<h3>🧭 Mentor / Varredura</h3><p><strong>Falha na varredura:</strong> ' + esc(e && e.message || e) + '</p>' +
        '<button type="button" class="mv-btn" data-mv="refazer">↻ Tentar de novo</button>' +
        '<button type="button" class="mv-btn secondary" data-mv="fechar">Fechar</button>';
      panel._mvIds = ids;
      ligarPainel(panel);
    });
  }
  function iniciar() {
    injectStyle();
    relabel();
    document.addEventListener('click', aoClicarMentor, true);
    var timer = null;
    var obs = new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(relabel, 150); });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
