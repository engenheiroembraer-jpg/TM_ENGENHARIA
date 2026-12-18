/* TM Engenharia — Mentor: voz neural Antonio TRAVADA como única voz.
   pt-BR-AntonioNeural, rate -8%, pitch -2Hz (mesma do áudio pré-gerado
   aprovado pelo Tales), gerada dinamicamente da transcrição de CADA card
   (7, 10 ou mais), primeiro no navegador e depois via /api/mentor-voz —
   sempre a mesma voz Antonio. SEM Piper e SEM speechSynthesis nativo:
   se falhar, mostra erro e permite tentar de novo, nunca troca de voz.
   Cache versionado tm-mentor-voz-antonio-v3-20261218; caches antigos
   com áudio Piper são apagados na carga. */
(function () {
  'use strict';
  if (window.__tmMentorVoz) return;
  window.__tmMentorVoz = 'antonio-v3-20261218';
  var VOZ = 'pt-BR-AntonioNeural';
  var RATE = '-8%';
  var PITCH = '-2Hz';
  var VERSAO_CACHE = 'tm-mentor-voz-antonio-v3-20261218';
  var CRLF = String.fromCharCode(13, 10);
  var LUCRO_MINIMO_PADRAO = 2500;

  function lucroMinimo() {
    try { var v = parseFloat(localStorage.getItem('tm_lucro_minimo')); return isFinite(v) && v >= 0 ? v : LUCRO_MINIMO_PADRAO; }
    catch (e) { return LUCRO_MINIMO_PADRAO; }
  }
  function brl(v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }); }
  function parseBRL(t) {
    if (!t) return NaN;
    var m = String(t).replace(/\./g, '').match(/-?\d+(?:,\d+)?/);
    return m ? parseFloat(m[0].replace(',', '.')) : NaN;
  }
  var css = document.createElement('style');
  css.textContent =
    '.mv-panel{scroll-margin-top:12px}' +
    '[data-acao="mentor"],.btn-mentor{min-height:48px;touch-action:manipulation}' +
    '.mv-acoes button{min-height:48px;touch-action:manipulation}' +
    '.mv-lucro-min{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #334155;border-radius:10px}' +
    '.mv-lucro-min input{width:110px;min-height:44px;padding:6px 8px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#e2e8f0}' +
    '.mv-alerta-lucro{display:none;margin:10px 0;padding:12px;border-radius:10px;font-weight:700;line-height:1.45}' +
    '.mv-alerta-lucro.vermelho{display:block;background:#7f1d1d;border:2px solid #ef4444;color:#fee2e2}' +
    '.mv-alerta-lucro.ok{display:block;background:#052e16;border:1px solid #22c55e;color:#bbf7d0;font-weight:600}' +
    '.mv-voz-status{margin:8px 0;color:#93c5fd;font-size:13px;line-height:1.45}' +
    '.mv-panel details p{line-height:1.55;margin:8px 0}';
  document.head.appendChild(css);

  try {
    sessionStorage.removeItem('tm_voz_sem_chave');
    if (window.caches && caches.keys) {
      caches.keys().then(function (nomes) {
        nomes.forEach(function (nome) {
          if (nome.indexOf('tm-mentor-voz') === 0 && nome !== VERSAO_CACHE) caches.delete(nome);
        });
      }).catch(function () {});
    }
  } catch (e) {}

  function textoFalado(t) {
    var s = String(t || '');
    s = s.replace(/R\$\s*([0-9.]+)(?:,([0-9]{2}))?/g, function (_, inteiro, centavos) {
      var reais = inteiro.replace(/\./g, '');
      return reais + ' reais' + (centavos && centavos !== '00' ? ' e ' + parseInt(centavos, 10) + ' centavos' : '');
    });
    s = s.replace(/\bAVCB\b/g, 'A V C B').replace(/\bCLCB\b/g, 'C L C B')
      .replace(/\bPGR\b/g, 'P G R').replace(/\bPCMSO\b/g, 'P C M S O')
      .replace(/\bLTCAT\b/g, 'L T C A T').replace(/\bSPDA\b/g, 'S P D A')
      .replace(/\bINMETRO\b/gi, 'Inmetro').replace(/\bCREA\b/g, 'Créa')
      .replace(/\bSICAF\b/g, 'Sicaf').replace(/\bCNPJ\b/g, 'C N P J')
      .replace(/\bCAT\b/g, 'C A T').replace(/\bART\b/g, 'A R T')
      .replace(/\bPNCP\b/g, 'P N C P').replace(/\bME\/EPP\b/g, 'microempresa e empresa de pequeno porte')
      .replace(/\bkm\b/g, 'quilômetros').replace(/→/g, ' até ')
      .replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
    return s;
  }
  function frasesCurtas(texto) {
    var partes = textoFalado(texto).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
    var frases = [];
    partes.forEach(function (p) {
      var frase = p.trim();
      while (frase.length > 220) {
        var corte = frase.lastIndexOf(',', 220);
        if (corte < 80) corte = frase.lastIndexOf(' ', 220);
        if (corte < 80) break;
        frases.push(frase.slice(0, corte + 1).trim());
        frase = frase.slice(corte + 1).trim();
      }
      if (frase) frases.push(frase);
    });
    return frases;
  }
  function blocosDeFala(texto) {
    var frases = frasesCurtas(texto), blocos = [], atual = '';
    frases.forEach(function (frase) {
      if (atual && (atual.length + frase.length + 1) > 300) { blocos.push(atual); atual = frase; }
      else atual = atual ? atual + ' ' + frase : frase;
    });
    if (atual) blocos.push(atual);
    return blocos;
  }

  function roteiroTM(panel) {
    if (!panel) return '';
    if (panel._tmAnalise && panel._tmAnalise.transcricaoVoz) return panel._tmAnalise.transcricaoVoz;
    if (panel._mvResultado && panel._mvResultado.transcricaoVoz) return panel._mvResultado.transcricaoVoz;
    var transcricao = panel.querySelector('.mv-transcricao');
    if (transcricao && transcricao.textContent.trim()) return transcricao.textContent.trim();
    if (panel._mvAudio) return panel._mvAudio;
    return 'Tales, a varredura deste edital ainda não terminou. Aguarde a leitura dos documentos deste card e toque em Ouvir Mentor de novo.';
  }
  function aplicarRoteiro(panel) {
    if (!panel) return '';
    var texto = roteiroTM(panel);
    var det = panel.querySelector('details');
    if (det) {
      var p = det.querySelector('.mv-transcricao');
      if (!p || p.textContent.trim() !== texto.trim()) {
        det.innerHTML = '<summary>Transcrição da voz Antonio (gerada deste edital)</summary><p class="mv-transcricao"></p>';
        det.querySelector('.mv-transcricao').textContent = texto;
      }
    }
    return texto;
  }
  function status(panel, msg) {
    if (!panel) return;
    var el = panel.querySelector('.mv-voz-status');
    if (!el) {
      el = document.createElement('div');
      el.className = 'mv-voz-status';
      var acoes = panel.querySelector('.mv-acoes');
      if (acoes) acoes.insertAdjacentElement('afterend', el); else panel.appendChild(el);
    }
    el.textContent = msg;
  }

  function hashTexto(s) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }
  function chaveCache(texto) {
    return '/__tm-voz-antonio/' + VERSAO_CACHE + '/' + hashTexto(VOZ + '|' + RATE + '|' + PITCH + '|' + texto) + '.mp3';
  }
  function buscarCache(texto) {
    if (!window.caches) return Promise.resolve(null);
    return caches.open(VERSAO_CACHE).then(function (cache) { return cache.match(chaveCache(texto)); })
      .then(function (resposta) { return resposta ? resposta.blob() : null; })
      .catch(function () { return null; });
  }
  function guardarCache(texto, blob) {
    if (!window.caches) return Promise.resolve();
    return caches.open(VERSAO_CACHE).then(function (cache) {
      return cache.put(chaveCache(texto), new Response(blob, { headers: { 'Content-Type': 'audio/mpeg', 'X-TM-Voz': VOZ } }));
    }).catch(function () {});
  }

  function escXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function timestampEdge() {
    var d = new Date();
    var dias = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var meses = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var p = function (n) { return String(n).padStart(2, '0'); };
    return dias[d.getUTCDay()] + ' ' + meses[d.getUTCMonth()] + ' ' + p(d.getUTCDate()) + ' ' + d.getUTCFullYear() +
      ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' GMT+0000 (Coordinated Universal Time)';
  }
  function secMsGecBrowser() {
    var ticks = BigInt(Math.floor(Date.now() / 1000) + 11644473600) * 10000000n;
    ticks -= ticks % 3000000000n;
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(ticks) + '6A5AA1D4EAFF4E9FB37E23D68491D6F4'))
      .then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('').toUpperCase();
      });
  }
  function gerarViaEdgeBrowser(texto) {
    return secMsGecBrowser().then(function (gec) {
      return new Promise(function (resolve, reject) {
        var connId = crypto.randomUUID().replace(/-/g, '');
        var url = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
          '?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4' +
          '&Sec-MS-GEC=' + gec + '&Sec-MS-GEC-Version=1-143.0.3650.75&ConnectionId=' + connId;
        var ws = new WebSocket(url);
        ws.binaryType = 'arraybuffer';
        var partes = [], pronto = false;
        var timer = setTimeout(function () {
          try { ws.close(); } catch (e) {}
          reject(new Error('timeout Edge Antonio no navegador'));
        }, 20000);
        ws.onopen = function () {
          var config = { context: { synthesis: { audio: { metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'true' }, outputFormat: 'audio-24khz-48kbitrate-mono-mp3' } } } };
          ws.send('X-Timestamp:' + timestampEdge() + CRLF + 'Content-Type:application/json; charset=utf-8' + CRLF + 'Path:speech.config' + CRLF + CRLF + JSON.stringify(config));
          var ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='pt-BR'>" +
            "<voice name='" + VOZ + "'><prosody pitch='" + PITCH + "' rate='" + RATE + "' volume='+0%'>" +
            escXml(texto) + '</prosody></voice></speak>';
          ws.send('X-RequestId:' + connId + CRLF + 'Content-Type:application/ssml+xml' + CRLF + 'X-Timestamp:' + timestampEdge() + 'Z' + CRLF + 'Path:ssml' + CRLF + CRLF + ssml);
        };
        ws.onmessage = function (ev) {
          if (typeof ev.data === 'string') {
            if (ev.data.indexOf('Path:turn.end') >= 0) {
              pronto = true;
              clearTimeout(timer);
              try { ws.close(); } catch (e) {}
              var blob = new Blob(partes, { type: 'audio/mpeg' });
              if (blob.size > 1000) resolve(blob);
              else reject(new Error('áudio Antonio vazio no navegador'));
            }
          } else {
            var buffer = new Uint8Array(ev.data);
            var tamanho = (buffer[0] << 8) | buffer[1];
            var cabecalho = new TextDecoder().decode(buffer.slice(2, 2 + tamanho));
            if (/Path:\s*audio/i.test(cabecalho)) partes.push(buffer.slice(2 + tamanho));
          }
        };
        ws.onerror = function () { clearTimeout(timer); reject(new Error('Edge Antonio recusou no navegador')); };
        ws.onclose = function () {
          if (!pronto && partes.length) {
            var blob = new Blob(partes, { type: 'audio/mpeg' });
            if (blob.size > 1000) { clearTimeout(timer); resolve(blob); }
          }
        };
      });
    });
  }
  function gerarViaApi(texto) {
    return fetch('/api/mentor-voz?v=' + encodeURIComponent(VERSAO_CACHE), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto: texto, voz: VOZ, rate: RATE, pitch: PITCH })
    }).then(function (r) {
      var vozServidor = r.headers.get('x-tm-voz');
      if (vozServidor && vozServidor !== VOZ) throw new Error('servidor respondeu com outra voz: ' + vozServidor);
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ao gerar voz Antonio');
      return r.blob();
    });
  }
  function gerarBlocoAntonio(texto, tentativa) {
    tentativa = tentativa || 1;
    return buscarCache(texto).then(function (emCache) {
      if (emCache && emCache.size > 1000) return emCache;
      return gerarViaEdgeBrowser(texto).catch(function () { return gerarViaApi(texto); })
        .then(function (blob) {
          if (!blob || blob.size <= 1000) throw new Error('áudio Antonio vazio');
          return guardarCache(texto, blob).then(function () { return blob; });
        });
    }).catch(function (erro) {
      if (tentativa < 3) {
        return new Promise(function (resolve) { setTimeout(resolve, 700 * tentativa); })
          .then(function () { return gerarBlocoAntonio(texto, tentativa + 1); });
      }
      throw erro;
    });
  }

  var audioAtual = null, tocando = false, geracao = 0;
  function pararAudio() {
    geracao++;
    tocando = false;
    if (audioAtual) { try { audioAtual.pause(); } catch (e) {} audioAtual = null; }
  }
  function tocarBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var audio = new Audio(url);
      audioAtual = audio;
      audio.onended = function () { URL.revokeObjectURL(url); resolve(); };
      audio.onerror = function () { URL.revokeObjectURL(url); reject(new Error('falha ao tocar áudio Antonio')); };
      var promessa = audio.play();
      if (promessa && promessa.catch) promessa.catch(reject);
    });
  }
  function buscarAudioPreGerado(panel, texto) { var id = panel && ((panel._tmCard && panel._tmCard.id) || (panel._mvIds && panel._mvIds.chave)); if (!id) return Promise.resolve(null); return fetch('audio/manifest.json?v=' + encodeURIComponent(VERSAO_CACHE)).then(function (r) { return r.ok ? r.json() : null; }).then(function (manifest) { var item = manifest && manifest[id]; if (!item || item.voz !== VOZ || item.hash !== (hashTexto(texto)&&String(texto).indexOf(item.veredito||'__')!==0)) return null; return fetch(item.arquivo + '?v=' + encodeURIComponent(VERSAO_CACHE)).then(function (r) { return r.ok ? r.blob() : null; }); }).then(function (blob) { return blob && blob.size > 1000 ? blob : null; }).catch(function () { return null; }); } function falarHumanizado(texto, panel) { pararAudio(); var minhaGeracao = geracao; status(panel, '🎙️ Voz neural Antonio deste edital…'); return buscarAudioPreGerado(panel, texto).then(function (blob) { if (blob && minhaGeracao === geracao) { status(panel, '🎙️ Voz neural Antonio pré-gerada deste edital…'); return tocarBlob(blob).then(function () { status(panel, '✅ Voz Antonio concluída. Toque em Ouvir Mentor para repetir.'); }); } return falarDinamico(texto, panel); }); } function falarDinamico(texto, panel) {
    pararAudio();
    var minhaGeracao = geracao;
    var blocos = blocosDeFala(texto);
    if (!blocos.length) return Promise.resolve();
    tocando = true;
    status(panel, '🎙️ Gerando voz neural Antonio deste edital…');
    var i = 0;
    function proximo() {
      if (minhaGeracao !== geracao) return Promise.resolve();
      if (i >= blocos.length) {
        tocando = false;
        status(panel, '✅ Voz Antonio concluída. Toque em Ouvir Mentor para repetir.');
        return Promise.resolve();
      }
      var bloco = blocos[i++];
      status(panel, '🎙️ Voz neural Antonio — parte ' + i + ' de ' + blocos.length + '…');
      var prefetch = i < blocos.length ? gerarBlocoAntonio(blocos[i]).catch(function () { return null; }) : null;
      return gerarBlocoAntonio(bloco).then(function (blob) {
        if (minhaGeracao !== geracao) return null;
        return tocarBlob(blob);
      }).then(function () {
        return prefetch ? prefetch.then(function () { return proximo(); }) : proximo();
      });
    }
    return proximo().catch(function (erro) {
      tocando = false;
      console.warn('[Mentor voz Antonio]', erro);
      status(panel, '⚠️ Não consegui gerar a voz neural Antonio agora. Não vou trocar para voz ruim: confira a conexão e toque em Ouvir Mentor para tentar de novo.');
    });
  }

  function avaliarLucro(panel) {
    if (!panel || panel.querySelector('.mv-lucro-min')) return;
    var out = panel.querySelector('[data-mv-out="lucro"]');
    if (!out) return;
    var lucro = parseBRL(out.textContent);
    var minimo = lucroMinimo();
    var caixa = document.createElement('div');
    caixa.className = 'mv-lucro-min';
    caixa.innerHTML = '<label>Lucro mínimo (R$) <input type="number" step="100" min="0" value="' + minimo + '"></label>' +
      '<span>Lucro do cenário: <strong>' + (isFinite(lucro) ? brl(lucro) : '—') + '</strong></span>';
    var alerta = document.createElement('div');
    alerta.className = 'mv-alerta-lucro';
    function atualizar() {
      var min = parseFloat(caixa.querySelector('input').value);
      if (isFinite(min)) { try { localStorage.setItem('tm_lucro_minimo', String(min)); } catch (e) {} }
      if (!isFinite(lucro) || !isFinite(min)) { alerta.className = 'mv-alerta-lucro'; return; }
      if (lucro < min) {
        alerta.className = 'mv-alerta-lucro vermelho';
        alerta.textContent = '⛔ Lucro do cenário (' + brl(lucro) + ') abaixo do mínimo de ' + brl(min) + '. NÃO ENTRAR nestes números.';
      } else {
        alerta.className = 'mv-alerta-lucro ok';
        alerta.textContent = '✅ Lucro do cenário (' + brl(lucro) + ') fecha o mínimo de ' + brl(min) + ' — confirmar custos reais antes de propor.';
      }
    }
    caixa.querySelector('input').addEventListener('change', atualizar);
    var acoes = panel.querySelector('.mv-acoes');
    if (acoes) { acoes.insertAdjacentElement('beforebegin', caixa); caixa.insertAdjacentElement('afterend', alerta); }
    else { panel.appendChild(caixa); panel.appendChild(alerta); }
    atualizar();
  }
  function prepararPainel(panel) {
    if (!panel) return;
    avaliarLucro(panel);
    aplicarRoteiro(panel);
  }
  function varrerDom() { document.querySelectorAll('.mv-panel').forEach(prepararPainel); }

  document.addEventListener('click', function (ev) {
    var botao = ev.target.closest ? ev.target.closest('[data-mv]') : null;
    if (!botao) return;
    var panel = botao.closest('.mv-panel');
    if (!panel) return;
    var tipo = botao.getAttribute('data-mv');
    if (tipo === 'ouvir') {
      ev.preventDefault(); ev.stopImmediatePropagation();
      falarHumanizado(aplicarRoteiro(panel), panel);
    } else if (tipo === 'parar' || tipo === 'fechar' || tipo === 'refazer') {
      pararAudio();
      if (tipo === 'parar') { ev.preventDefault(); ev.stopImmediatePropagation(); status(panel, '⏹ Voz Antonio parada.'); }
    }
  }, true);

  try {
    var ss = window.speechSynthesis;
    if (ss && !ss.__tmAntonio) {
      ss.__tmAntonio = true;
      ss.speak = function (utterance) {
        var paineis = document.querySelectorAll('.mv-panel');
        var panel = paineis.length ? paineis[paineis.length - 1] : null;
        var texto = panel ? aplicarRoteiro(panel) : String((utterance && utterance.text) || '');
        falarHumanizado(texto, panel);
      };
      ss.cancel = function () { pararAudio(); };
    }
  } catch (e) {}

  varrerDom();
  if (window.MutationObserver) {
    new MutationObserver(function () { varrerDom(); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  window.TM_MENTOR_VOZ = { voz: VOZ, rate: RATE, pitch: PITCH, versaoCache: VERSAO_CACHE, falar: falarHumanizado, parar: pararAudio, roteiro: roteiroTM };
})();
