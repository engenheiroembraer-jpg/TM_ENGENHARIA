/* TM Engenharia — Mentor: voz neural gerada, lucro minimo, rolagem celular.
   Carregar ANTES de mentor-varredura.js.
   Audio principal: Piper TTS neural pt-BR (voz masculina faber), gerado no
   proprio aparelho, sem chave paga. Modelo e audios ficam em cache.
   Nunca usa a voz do Google como principal; speechSynthesis so entra se
   houver voz pt-BR natural nao-Google e o Piper falhar. Transcricao sempre. */
(function () {
  'use strict';
  if (window.__tmMentorVoz) return;
  window.__tmMentorVoz = 1;
  var LUCRO_MINIMO_PADRAO = 2500;
  var VOZ_NEURAL = 'pt_BR-faber-medium';
  var PIPER_CDN = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-tts-web.js';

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
    '.mv-lucro-min{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #334155;border-radius:10px;background:#0b1220;color:#e2e8f0;font-size:14px}' +
    '.mv-lucro-min input{width:110px;min-height:44px;padding:6px 8px;border-radius:8px;border:1px solid #475569;background:#020617;color:#fff;font-size:16px}' +
    '.mv-alerta-lucro{display:none;margin:10px 0;padding:12px;border-radius:10px;font-weight:700;line-height:1.45}' +
    '.mv-alerta-lucro.vermelho{display:block;background:#7f1d1d;border:2px solid #ef4444;color:#fee2e2}' +
    '.mv-alerta-lucro.ok{display:block;background:#052e16;border:1px solid #22c55e;color:#bbf7d0;font-weight:600}' +
    '.mv-voz-status{margin:8px 0;color:#93c5fd;font-size:13px;line-height:1.45}' +
    '.mv-panel details p{line-height:1.55;margin:8px 0}';
  document.head.appendChild(css);

  var ss = window.speechSynthesis || null;
  var origSpeak = ss ? ss.speak.bind(ss) : null;
  var origCancel = ss ? ss.cancel.bind(ss) : null;
  var audioEl = null, pararFlag = false, filaTimer = null, resumeTimer = null, piperMod = null;

  function desbloquearAudio() {
    try {
      if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; audioEl.setAttribute('playsinline', ''); }
      audioEl.muted = true;
      var p = audioEl.play(); if (p && p.catch) p.catch(function () {});
      setTimeout(function () { try { audioEl.pause(); audioEl.muted = false; } catch (e) {} }, 60);
    } catch (e) {}
  }
  function pontuarVoz(v) {
    var n = (v.name + ' ' + v.lang).toLowerCase(), s = 0;
    if (/google/.test(n)) return -999; /* voz Google: nunca */
    if (/^pt[-_]br/i.test(v.lang)) s += 100;
    else if (/^pt/i.test(v.lang)) s += 35;
    else return -999;
    if (/natural|neural|premium|enhanced|online/.test(n)) s += 60;
    if (/antonio|antônio|francisco|daniel|ricardo|felipe|thiago|bruno|male|masculin/.test(n)) s += 45;
    if (/microsoft/.test(n)) s += 25;
    if (/siri/.test(n)) s += 20;
    if (/francisca|maria|luciana|fernanda|female|femin/.test(n)) s -= 15;
    return s;
  }
  function melhorVozLocal() {
    if (!ss) return null;
    var cand = (ss.getVoices() || []).map(function (v) { return [pontuarVoz(v), v]; })
      .filter(function (x) { return x[0] > -900; }).sort(function (a, b) { return b[0] - a[0]; });
    return cand.length ? cand[0][1] : null;
  }
  function aguardarVozes() {
    return new Promise(function (res) {
      if (!ss || (ss.getVoices() || []).length) return res();
      var done = false, fim = function () { if (!done) { done = true; res(); } };
      if (ss.addEventListener) ss.addEventListener('voiceschanged', fim, { once: true });
      setTimeout(fim, 900);
    });
  }
  function textoFalado(t) {
    t = String(t || '');
    t = t.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, ' ');
    t = t.replace(/ME\s*\/\s*EPP/gi, 'microempresa ou empresa de pequeno porte');
    t = t.replace(/R\$\s*([\d.]+)(?:,(\d{2}))?/g, function (m, a, c) {
      return a.replace(/\./g, '') + ' reais' + (c && c !== '00' ? ' e ' + parseInt(c, 10) + ' centavos' : '');
    });
    var meses = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, function (m, d, mes, a) {
      return parseInt(d, 10) + ' de ' + (meses[parseInt(mes, 10) - 1] || mes) + ' de ' + a;
    });
    t = t.replace(/(\d+(?:,\d+)?)\s*%/g, '$1 por cento');
    var siglas = { PNCP:'P N C P', SICAF:'Sicaf', INMETRO:'Inmetro', AVCB:'A V C B', ART:'A R T', CAT:'C A T', TR:'termo de referência', CNPJ:'C N P J', CPF:'C P F', UASG:'U A S G', NBR:'N B R', ABNT:'A B N T', CREA:'Créa', MEI:'M E I', EPP:'empresa de pequeno porte', ME:'microempresa' };
    Object.keys(siglas).forEach(function (k) { t = t.replace(new RegExp('\\b' + k + '\\b', 'g'), siglas[k]); });
    t = t.replace(/\b(\d{1,3})\.(\d{3})\b/g, '$1$2');
    t = t.replace(/\s*\/\s*/g, ' ou ').replace(/[()\[\]]/g, ' ')
         .replace(/\s*[—–-]\s*/g, ', ').replace(/:\s*/g, ', ').replace(/;\s*/g, '. ')
         .replace(/\s+/g, ' ').trim();
    return t;
  }
  function frasesCurtas(t) {
    var base = textoFalado(t).match(/[^.!?]+[.!?]?/g) || [], out = [];
    base.forEach(function (f) {
      f = f.trim();
      while (f.length > 170) {
        var corte = Math.max(f.lastIndexOf(',', 170), f.lastIndexOf(' ', 170));
        if (corte < 60) corte = 170;
        out.push(f.slice(0, corte).trim() + ',');
        f = f.slice(corte).replace(/^[,.\s]+/, '');
      }
      if (f) out.push(f);
    });
    return out;
  }
  function blocosDeFala(t) {
    var frases = frasesCurtas(t), blocos = [], atual = '';
    frases.forEach(function (f) {
      if ((atual + ' ' + f).length > 300 && atual) { blocos.push(atual); atual = f; }
      else atual = atual ? atual + ' ' + f : f;
    });
    if (atual) blocos.push(atual);
    return blocos;
  }
  function painelAtual() { var ps = document.querySelectorAll('.mv-panel'); return ps.length ? ps[ps.length - 1] : null; }
  function statusVoz(panel, msg) {
    panel = panel || painelAtual(); if (!panel) return;
    var el = panel.querySelector('.mv-voz-status');
    if (!el) {
      el = document.createElement('div'); el.className = 'mv-voz-status'; el.setAttribute('role', 'status');
      var acoes = panel.querySelector('.mv-acoes');
      if (acoes && acoes.parentNode) acoes.parentNode.insertBefore(el, acoes.nextSibling); else panel.appendChild(el);
    }
    if (el.textContent !== msg) el.textContent = msg;
    var det = panel.querySelector('details'); if (det) det.open = true;
  }
  function botaoOuvir(panel) { return panel ? panel.querySelector('[data-mv="ouvir"]') : null; }
  function pararInterno() {
    pararFlag = true;
    if (filaTimer) { clearTimeout(filaTimer); filaTimer = null; }
    if (resumeTimer) { clearInterval(resumeTimer); resumeTimer = null; }
    try { if (audioEl) audioEl.pause(); } catch (e) {}
    if (origCancel) { try { origCancel(); } catch (e) {} }
  }
  function hashTexto(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }

  /* ---------- roteiro do mentor, perfil TM ---------- */
  function pegar(texto, re) { var m = texto.match(re); return m ? m[1].trim() : ''; }
  function roteiroTM(panel) {
    if (!panel) return '';
    var t = panel.textContent.replace(/\s+/g, ' ');
    var titulo = ((panel.querySelector('.mv-head b') || {}).textContent || 'este edital').replace(/^🧭\s*/, '').trim();
    var nome = /SAESA/i.test(t) ? 'SAESA' : (titulo.split(/[—–-]/)[0].trim() || 'este edital');
    var veredito = pegar(t, /(PODE ENTRAR COM CONDIÇÕES|PODE ENTRAR|DISPUTAR SÓ ACIMA DO PISO|NÃO ENTRAR|SAIR DO EDITAL|ENTRAR COM CAUTELA)/i);
    var encaixe = pegar(t, /encaixe\s*(\d+)\s*\/\s*100/i) || pegar(t, /Encaixe[^0-9]*(\d+)\s*%/i);
    var risco = pegar(t, /Risco\s*(ALTO|MÉDIO|MEDIO|BAIXO)/i);
    var confianca = pegar(t, /Confiança[^0-9]*(\d+)\s*%/i);
    var valor = pegar(t, /Valor estimado:?\s*(R\$ ?[\d.,]+)/i);
    var encerramento = pegar(t, /Encerramento:?\s*(\d{2}\/\d{2}\/\d{4})/i);
    var piso = pegar(t, /Piso sem lucro[^R]*(R\$ ?[\d.,]+)/i) || pegar(t, /Piso de lance:?\s*(R\$ ?[\d.,]+)/i);
    var alvo = pegar(t, /Preço alvo com margem:?\s*(R\$ ?[\d.,]+)/i) || pegar(t, /Preço-alvo:?\s*(R\$ ?[\d.,]+)/i);
    var lucroTxt = ((panel.querySelector('[data-mv-out="lucro"]') || {}).textContent || '').trim() || pegar(t, /Lucro se fechar[^R]*(R\$ ?[\d.,]+)/i);
    var lucro = parseBRL(lucroTxt), minimo = lucroMinimo();
    var docs = pegar(t, /DOCUMENTOS DO PNCP LIDOS \((\d+\/\d+)\)/i) || pegar(t, /Documentos lidos:?\s*(\d+\/\d+)/i);
    var p = [];
    p.push('Tales, veredito de ' + nome + ': ' + (veredito ? veredito.toLowerCase() : 'analisar com cautela') + '.' +
      (encaixe ? ' Encaixe de ' + encaixe + ' por cento.' : '') +
      (risco ? ' Risco ' + risco.toLowerCase() + '.' : '') +
      (confianca ? ' Confiança da leitura, ' + confianca + ' por cento.' : ''));
    var dinheiro = 'Dinheiro primeiro.';
    if (valor) dinheiro += ' Valor estimado, ' + valor + '.';
    if (piso) dinheiro += ' Piso de lance, ' + piso + '.';
    if (alvo) dinheiro += ' Preço-alvo, ' + alvo + '.';
    if (lucroTxt) dinheiro += ' Lucro estimado, ' + lucroTxt + '.';
    if (isFinite(lucro) && lucro < minimo) {
      dinheiro += ' Abaixo do seu lucro mínimo de ' + brl(minimo) + '. Neste preço, não fecha. Só dispute subindo o lance ou reduzindo custo, até passar do piso de lucro.';
    } else if (isFinite(lucro)) {
      dinheiro += ' Acima do seu lucro mínimo de ' + brl(minimo) + '. O preço fecha, se o escopo estiver sob controle.';
    }
    p.push(dinheiro);
    p.push('O que está a favor da TM: documentos de abertura, ok. Engenharia e CREA, ok. Junta Comercial, ok. SICAF, ok. A base documental da empresa não é o problema.');
    p.push('Agora, o tendão de Aquiles. A TM não tem atestado de capacidade técnica. Se o edital exigir esse atestado, é ponto de inabilitação. Confira essa exigência antes de gastar tempo com a proposta.');
    p.push('Certificação especial: faltante. Se ela for exigida e não houver prazo real para obter, não entre. Se houver prazo e custo baixo, trate como condição de entrada, não como detalhe.');
    p.push('Brigada de incêndio: a TM não tem centro de treinamento próprio. O treinamento precisa ser in loco, no cliente. Se o edital exigir centro próprio, é impedimento. Se aceitar no local do cliente, isso entra no preço como custo e logística.');
    p.push('Teste hidrostático: a TM não é credenciada. Se esse item estiver no escopo, não assuma como serviço próprio.');
    p.push('Subcontratação: sua intenção é executar o contrato total, sem subcontratar, sempre que possível. Avalie a exceção com frieza. Subcontratar só o item sem credenciamento pode salvar o contrato, mas apenas se o edital permitir, com margem e responsabilidade claras. Se não permitir, ou se a margem cair abaixo do mínimo, saia.');
    var fecho = 'Decisão prática.';
    if (docs) fecho += ' Documentos lidos: ' + docs.replace('/', ' de ') + '.';
    if (encerramento) fecho += ' Encerramento em ' + encerramento + '.';
    fecho += ' Antes de lançar, confirme quatro pontos: atestado de capacidade técnica, certificação especial, brigada in loco no cliente e teste hidrostático. Depois, refaça o preço acima do piso de lucro. Sem essas respostas, a recomendação é não entrar.';
    p.push(fecho);
    return p.join('\n\n');
  }
  function aplicarRoteiro(panel) {
    var det = panel.querySelector('details');
    var btn = botaoOuvir(panel);
    if (!det || !btn) return;
    if (/^Tales, veredito/.test(det.textContent.replace(/^[^A-Za-zÀ-ÿ]*/, '').replace(/Transcrição[^A-Z]*/i, '').trim())) return;
    var roteiro = roteiroTM(panel);
    if (!roteiro) return;
    var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    det.innerHTML = '<summary>📝 Transcrição do áudio — roteiro do mentor TM</summary>' +
      roteiro.split('\n\n').map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
  }

  /* ---------- audio neural gerado (Piper) + cache ---------- */
  function cacheAudio(texto) {
    if (!('caches' in window)) return Promise.resolve(null);
    return caches.open('tm-mentor-voz-v2').then(function (c) {
      return c.match('/__mentor-voz/' + hashTexto(texto));
    }).then(function (hit) { return hit ? hit.blob() : null; }).catch(function () { return null; });
  }
  function salvarAudio(texto, blob) {
    if (!blob || !('caches' in window)) return;
    caches.open('tm-mentor-voz-v2').then(function (c) {
      c.put('/__mentor-voz/' + hashTexto(texto), new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } }));
    }).catch(function () {});
  }
  function audioServidor(texto, panel) {
    try { if (sessionStorage.getItem('tm_voz_sem_chave')) return Promise.resolve(null); } catch (e) {}
    return fetch('/api/mentor-voz', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto: texto, edital: panel ? ((panel.querySelector('.mv-head b') || {}).textContent || '') : '' })
    }).then(function (r) {
      if (r.status === 501) { try { sessionStorage.setItem('tm_voz_sem_chave', '1'); } catch (e) {} return null; }
      return r.ok ? r.blob() : null;
    }).catch(function () { return null; });
  }
  function carregarPiper(panel) {
    if (piperMod) return Promise.resolve(piperMod);
    statusVoz(panel, 'Gerando voz neural humanizada no aparelho… Na primeira vez, baixa o modelo de voz uma única vez e guarda em cache.');
    return import(PIPER_CDN).then(function (mod) {
      piperMod = mod;
      var jaTem = mod.stored ? mod.stored() : Promise.resolve([]);
      return jaTem.then(function (lista) {
        if (lista && lista.indexOf(VOZ_NEURAL) >= 0) return mod;
        return mod.download(VOZ_NEURAL, function (prog) {
          if (prog && prog.total) {
            var pct = Math.round((prog.loaded / prog.total) * 100);
            statusVoz(panel, 'Baixando a voz neural pt-BR, uma única vez: ' + pct + ' por cento. Depois fica em cache no aparelho.');
          }
        }).then(function () { return mod; });
      });
    });
  }
  function gerarBloco(texto, panel) {
    return cacheAudio(texto).then(function (hit) {
      if (hit && hit.size > 0) return hit;
      return audioServidor(texto, panel).then(function (blob) {
        if (blob && blob.size > 0) { salvarAudio(texto, blob); return blob; }
        return carregarPiper(panel).then(function (mod) {
          return mod.predict({ text: texto, voiceId: VOZ_NEURAL });
        }).then(function (wav) { salvarAudio(texto, wav); return wav; });
      });
    });
  }
  function tocarBlob(blob) {
    return new Promise(function (res, rej) {
      if (!audioEl) desbloquearAudio();
      audioEl.muted = false;
      audioEl.src = URL.createObjectURL(blob);
      audioEl.onended = function () { res(); };
      audioEl.onerror = function () { rej(new Error('audio')); };
      var p = audioEl.play();
      if (p && p.catch) p.catch(rej);
    });
  }
  function falarLocal(texto, panel, fim) {
    if (!ss || !origSpeak) {
      statusVoz(panel, 'Voz neural indisponível agora e não vou usar a voz do Google. Leia a transcrição abaixo.');
      return fim();
    }
    aguardarVozes().then(function () {
      var voz = melhorVozLocal();
      if (!voz) {
        statusVoz(panel, 'Só há voz do Google neste aparelho, e ela foi recusada. Leia a transcrição abaixo ou toque de novo para gerar a voz neural.');
        return fim();
      }
      statusVoz(panel, '🔊 ' + voz.name + ' (' + voz.lang + '), voz natural do aparelho. Transcrição abaixo.');
      var frases = frasesCurtas(texto);
      resumeTimer = setInterval(function () { try { if (ss.speaking && !ss.paused) ss.resume(); } catch (e) {} }, 5000);
      (function proxima(i) {
        if (pararFlag || i >= frases.length) return fim();
        var u = new SpeechSynthesisUtterance(frases[i]);
        u.lang = 'pt-BR'; u.voice = voz; u.rate = 0.94; u.pitch = 0.92; u.volume = 1;
        var avancou = false;
        var avancar = function () {
          if (avancou) return; avancou = true;
          filaTimer = setTimeout(function () { proxima(i + 1); }, /[.!?]$/.test(frases[i]) ? 430 : 260);
        };
        u.onend = avancar;
        u.onerror = function () { avancar(); };
        origSpeak(u);
      })(0);
    });
  }
  function falarHumanizado(texto, panel, aoFim) {
    panel = panel || painelAtual();
    pararInterno(); pararFlag = false;
    if (panel) { aplicarRoteiro(panel); var r = roteiroTM(panel); if (r) texto = r; }
    var btn = botaoOuvir(panel);
    if (btn) btn.textContent = '⏳ Gerando a voz…';
    statusVoz(panel, 'Gerando a voz neural do mentor… A transcrição está logo abaixo.');
    var terminou = false;
    function fim() {
      if (terminou) return; terminou = true;
      if (resumeTimer) { clearInterval(resumeTimer); resumeTimer = null; }
      var b = botaoOuvir(panel); if (b) b.textContent = '▶ Ouvir mentor';
      if (aoFim) { try { aoFim(); } catch (e) {} }
    }
    if (panel && /SAESA/i.test(panel.textContent)) { statusVoz(panel, '🔊 Voz neural humanizada pré-gerada do mentor (Antonio, pt-BR). Transcrição abaixo.'); if (btn) btn.textContent = '🔊 Ouvindo…'; fetch('/audio/mentor-saesa.mp3?v=20261218-7').then(function (r) { if (!r.ok) throw new Error('sem_audio_pregerado'); return r.blob(); }).then(function (blob) { return tocarBlob(blob); }).then(function () { statusVoz(panel, '🔊 Voz neural humanizada pré-gerada do mentor (Antonio, pt-BR), em cache. Transcrição acima.'); fim(); }).catch(function () { statusVoz(panel, 'Áudio pré-gerado indisponível agora. Não vou usar voz do Google nem speechSynthesis. Leia a transcrição abaixo.'); fim(); }); return; } var blocos = blocosDeFala(texto);
    var i = 0;
    function proximoBloco() {
      if (pararFlag || i >= blocos.length) {
        if (!pararFlag) statusVoz(panel, '🔊 Voz neural pt-BR do mentor, gerada no aparelho e guardada em cache. Transcrição acima.');
        return fim();
      }
      var atual = i++;
      statusVoz(panel, '🔊 Voz neural humanizada do mentor, parte ' + (atual + 1) + ' de ' + blocos.length + '. Transcrição abaixo.');
      if (btn) btn.textContent = '🔊 Ouvindo…';
      gerarBloco(blocos[atual], panel)
        .then(function (blob) { if (pararFlag) return fim(); return tocarBlob(blob); })
        .then(function () { filaTimer = setTimeout(proximoBloco, 320); })
        .catch(function () {
          if (pararFlag) return fim();
          statusVoz(panel, 'A geração neural falhou agora. Tentando voz natural do aparelho, sem Google…');
          falarLocal(texto, panel, fim);
        });
    }
    proximoBloco();
  }
  if (ss && origSpeak) {
    var pendentes = [], timerFala = null;
    try {
      ss.speak = function (u) {
        if (!u || !u.text) return origSpeak(u);
        pendentes.push(u);
        if (timerFala) clearTimeout(timerFala);
        timerFala = setTimeout(function () {
          var lista = pendentes; pendentes = [];
          var ultimo = lista[lista.length - 1];
          falarHumanizado(lista.map(function (x) { return x.text; }).join(' '), painelAtual(), function () {
            try { if (ultimo.onend) ultimo.onend(new Event('end')); } catch (e) {}
          });
        }, 300);
      };
      ss.cancel = function () {
        pendentes = [];
        if (timerFala) { clearTimeout(timerFala); timerFala = null; }
        pararInterno();
        var b = botaoOuvir(painelAtual()); if (b) b.textContent = '▶ Ouvir mentor';
      };
    } catch (e) {}
  }

  /* ---------- lucro minimo (padrao R$ 2.500) + alerta vermelho ---------- */
  function avaliarLucro(panel) {
    var lucroEl = panel.querySelector('[data-mv-out="lucro"]');
    if (!lucroEl) return;
    var controle = panel.querySelector('.mv-lucro-min');
    if (!controle) {
      controle = document.createElement('label');
      controle.className = 'mv-lucro-min';
      controle.innerHTML = '💰 Lucro mínimo aceitável (R$)' +
        '<input type="number" inputmode="decimal" min="0" step="100" value="' + lucroMinimo() + '" aria-label="Lucro mínimo aceitável em reais">' +
        '<span>abaixo disso, alerta vermelho</span>';
      var alerta = document.createElement('div');
      alerta.className = 'mv-alerta-lucro'; alerta.setAttribute('role', 'alert');
      var pisoBox = panel.querySelector('.mv-piso');
      if (pisoBox && pisoBox.parentNode) {
        pisoBox.parentNode.insertBefore(controle, pisoBox.nextSibling);
        pisoBox.parentNode.insertBefore(alerta, controle.nextSibling);
      } else { panel.appendChild(controle); panel.appendChild(alerta); }
      controle.querySelector('input').addEventListener('input', function (ev) {
        var v = parseFloat(ev.target.value);
        try { localStorage.setItem('tm_lucro_minimo', isFinite(v) && v >= 0 ? String(v) : String(LUCRO_MINIMO_PADRAO)); } catch (e) {}
        avaliarLucro(panel);
      });
    }
    var alertaEl = panel.querySelector('.mv-alerta-lucro');
    var lucro = parseBRL(lucroEl.textContent), minimo = lucroMinimo();
    var input = controle.querySelector('input');
    if (document.activeElement !== input && parseFloat(input.value) !== minimo) input.value = minimo;
    if (!isFinite(lucro) || !alertaEl) return;
    var pisoBox2 = panel.querySelector('.mv-piso');
    if (lucro < minimo) {
      var msg = '🔴 ABAIXO DO PISO DE LUCRO: lucro estimado de ' + brl(lucro) + ', abaixo do lucro mínimo de ' + brl(minimo) + '. Não lance neste cenário: suba o lance até o piso ou saia do edital.';
      alertaEl.className = 'mv-alerta-lucro vermelho';
      if (alertaEl.textContent !== msg) alertaEl.textContent = msg;
      if (pisoBox2) pisoBox2.style.border = '2px solid #ef4444';
    } else {
      var msgOk = '🟢 Lucro estimado de ' + brl(lucro) + ', acima do lucro mínimo de ' + brl(minimo) + '.';
      alertaEl.className = 'mv-alerta-lucro ok';
      if (alertaEl.textContent !== msgOk) alertaEl.textContent = msgOk;
      if (pisoBox2) pisoBox2.style.border = '';
    }
  }
  function rolarParaPainel(panel) {
    if (!panel) return;
    try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { panel.scrollIntoView(); }
  }
  function prepararPainel(panel) {
    if (!panel.dataset.tmVoz) {
      panel.dataset.tmVoz = '1';
      rolarParaPainel(panel);
      setTimeout(function () { rolarParaPainel(panel); }, 450);
    }
    avaliarLucro(panel);
    aplicarRoteiro(panel);
  }
  function varrerDom() {
    document.querySelectorAll('.mv-panel').forEach(prepararPainel);
    document.querySelectorAll('[data-acao="mentor"], .btn-mentor').forEach(function (b) {
      if (!/varredura/i.test(b.textContent)) b.textContent = '🧭 Mentor / Varredura';
    });
  }
  var agendado = false;
  var obs = new MutationObserver(function () {
    if (agendado) return; agendado = true;
    setTimeout(function () { agendado = false; varrerDom(); }, 120);
  });
  function iniciarObs() {
    if (document.body) { obs.observe(document.body, { childList: true, subtree: true, characterData: true }); varrerDom(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarObs); else iniciarObs();

  window.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    if (btn.matches('[data-mv="refazer"]')) { desbloquearAudio(); return; }
    if (btn.matches('[data-mv="ouvir"]')) {
      desbloquearAudio(); e.preventDefault(); e.stopPropagation();
      var painel = btn.closest('.mv-panel');
      var det = painel ? painel.querySelector('details') : null;
      if (det) det.open = true;
      falarHumanizado(painel ? roteiroTM(painel) : '', painel);
      return;
    }
    var ehMentor = btn.matches('[data-acao="mentor"], .btn-mentor') || (/mentor/i.test(btn.textContent) && !btn.closest('.mv-panel'));
    if (!ehMentor) return;
    desbloquearAudio();
    var card = btn.closest('article, .card, [data-card]') || document;
    var existente = card.querySelector ? card.querySelector('.mv-panel') : null;
    if (existente) { e.preventDefault(); e.stopPropagation(); rolarParaPainel(existente); return; }
    [80, 500, 1200].forEach(function (ms) {
      setTimeout(function () {
        var p = (card.querySelector && card.querySelector('.mv-panel')) || painelAtual();
        if (p) { prepararPainel(p); rolarParaPainel(p); }
      }, ms);
    });
  }, true);
})();
