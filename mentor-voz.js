/* TM Engenharia — Mentor: voz humanizada, lucro minimo e rolagem no celular.
   Carregar ANTES de mentor-varredura.js. Intercepta a fala robotica e
   relê com a melhor voz pt-BR natural/masculina do aparelho, frases
   curtas e pausas. Se houver chave de TTS no servidor (/api/mentor-voz),
   usa audio gerado humanizado com cache por texto/edital; sem chave, cai
   para a voz local e mantem a transcricao visivel. */
(function () {
  'use strict';
  if (window.__tmMentorVoz) return;
  window.__tmMentorVoz = 1;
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
    '.mv-lucro-min{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #334155;border-radius:10px;background:#0b1220;color:#e2e8f0;font-size:14px}' +
    '.mv-lucro-min input{width:110px;min-height:44px;padding:6px 8px;border-radius:8px;border:1px solid #475569;background:#020617;color:#fff;font-size:16px}' +
    '.mv-alerta-lucro{display:none;margin:10px 0;padding:12px;border-radius:10px;font-weight:700;line-height:1.45}' +
    '.mv-alerta-lucro.vermelho{display:block;background:#7f1d1d;border:2px solid #ef4444;color:#fee2e2}' +
    '.mv-alerta-lucro.ok{display:block;background:#052e16;border:1px solid #22c55e;color:#bbf7d0;font-weight:600}' +
    '.mv-voz-status{margin:8px 0;color:#93c5fd;font-size:13px;line-height:1.45}';
  document.head.appendChild(css);

  var ss = window.speechSynthesis || null;
  var origSpeak = ss ? ss.speak.bind(ss) : null;
  var origCancel = ss ? ss.cancel.bind(ss) : null;
  var audioEl = null, pararFlag = false, filaTimer = null, resumeTimer = null;

  function desbloquearAudio() {
    try {
      if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; audioEl.setAttribute('playsinline', ''); }
      audioEl.muted = true;
      var p = audioEl.play(); if (p && p.catch) p.catch(function () {});
      setTimeout(function () { try { audioEl.pause(); audioEl.muted = false; } catch (e) {} }, 60);
    } catch (e) {}
    try { if (ss) ss.getVoices(); } catch (e) {}
  }
  function pontuarVoz(v) {
    var n = (v.name + ' ' + v.lang).toLowerCase(), s = 0;
    if (/^pt[-_]br/i.test(v.lang)) s += 100;
    else if (/^pt/i.test(v.lang)) s += 35;
    else return -999;
    if (/natural|neural|premium|enhanced|online/.test(n)) s += 60;
    if (/antonio|antônio|francisco|daniel|ricardo|felipe|thiago|bruno|male|masculin/.test(n)) s += 45;
    if (/microsoft/.test(n)) s += 25;
    if (/siri/.test(n)) s += 20;
    if (v.localService === false) s += 10;
    if (/google/.test(n)) s -= 35;
    if (/francisca|maria|luciana|fernanda|female|femin/.test(n)) s -= 15;
    return s;
  }
  function melhorVoz() {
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
    var siglas = { PNCP:'P N C P', INMETRO:'Inmetro', AVCB:'A V C B', ART:'A R T', CAT:'C A T', TR:'termo de referência', CNPJ:'C N P J', CPF:'C P F', UASG:'U A S G', NBR:'N B R', ABNT:'A B N T', CREA:'Créa', MEI:'M E I', EPP:'empresa de pequeno porte', ME:'microempresa' };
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
      while (f.length > 150) {
        var corte = Math.max(f.lastIndexOf(',', 150), f.lastIndexOf(' ', 150));
        if (corte < 60) corte = 150;
        out.push(f.slice(0, corte).trim() + ',');
        f = f.slice(corte).replace(/^[,.\s]+/, '');
      }
      if (f) out.push(f);
    });
    return out;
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
  function audioGerado(texto, panel) {
    try { if (sessionStorage.getItem('tm_voz_sem_chave')) return Promise.resolve(null); } catch (e) {}
    var chave = '/__mentor-voz/' + hashTexto(texto);
    var doCache = ('caches' in window)
      ? caches.open('tm-mentor-voz-v1').then(function (c) { return c.match(chave); }).catch(function () { return null; })
      : Promise.resolve(null);
    return doCache.then(function (hit) {
      if (hit) return hit.blob();
      var ctrl = ('AbortController' in window) ? new AbortController() : null;
      var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 20000) : null;
      var titulo = panel ? ((panel.querySelector('.mv-head b') || {}).textContent || '') : '';
      return fetch('/api/mentor-voz', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: textoFalado(texto), edital: titulo }),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        if (to) clearTimeout(to);
        if (r.status === 501) { try { sessionStorage.setItem('tm_voz_sem_chave', '1'); } catch (e) {} return null; }
        return r.ok ? r.blob() : null;
      }).then(function (blob) {
        if (blob && 'caches' in window) {
          caches.open('tm-mentor-voz-v1').then(function (c) {
            c.put(chave, new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } }));
          }).catch(function () {});
        }
        return blob;
      }).catch(function () { if (to) clearTimeout(to); return null; });
    });
  }
  function falarHumanizado(texto, panel, aoFim) {
    panel = panel || painelAtual();
    pararInterno(); pararFlag = false;
    var btn = botaoOuvir(panel);
    if (btn) btn.textContent = '⏳ Preparando a voz…';
    statusVoz(panel, 'Preparando a voz do mentor… A transcrição está logo abaixo.');
    var terminou = false;
    function fim() {
      if (terminou) return; terminou = true;
      if (resumeTimer) { clearInterval(resumeTimer); resumeTimer = null; }
      var b = botaoOuvir(panel); if (b) b.textContent = '▶ Ouvir mentor';
      if (aoFim) { try { aoFim(); } catch (e) {} }
    }
    function falarLocal() {
      if (pararFlag || terminou) return fim();
      if (!ss || !origSpeak) { statusVoz(panel, 'Este aparelho não tem voz disponível. Leia a transcrição abaixo.'); return fim(); }
      aguardarVozes().then(function () {
        if (pararFlag) return fim();
        var voz = melhorVoz();
        if (!voz) { statusVoz(panel, 'Nenhuma voz em português neste aparelho. Leia a transcrição abaixo.'); return fim(); }
        var aviso = /google/i.test(voz.name)
          ? 'É a melhor voz em português deste aparelho; para voz gerada humanizada, configure a chave de TTS no servidor.'
          : 'Voz natural em português.';
        statusVoz(panel, '🔊 ' + voz.name + ' (' + voz.lang + '). ' + aviso + ' Transcrição abaixo.');
        if (btn) btn.textContent = '🔊 Ouvindo…';
        var frases = frasesCurtas(texto);
        resumeTimer = setInterval(function () { try { if (ss.speaking && !ss.paused) ss.resume(); } catch (e) {} }, 5000);
        (function proxima(i) {
          if (pararFlag || i >= frases.length) return fim();
          var u = new SpeechSynthesisUtterance(frases[i]);
          u.lang = 'pt-BR'; u.voice = voz; u.rate = i === 0 ? 0.92 : 0.95; u.pitch = 0.92; u.volume = 1;
          var avancou = false;
          var avancar = function () {
            if (avancou) return; avancou = true;
            filaTimer = setTimeout(function () { proxima(i + 1); }, /[.!?]$/.test(frases[i]) ? 430 : 260);
          };
          u.onend = avancar;
          u.onerror = function (ev) {
            if (ev && (ev.error === 'not-allowed' || ev.error === 'audio-busy')) {
              statusVoz(panel, 'Toque em “Ouvir mentor” para liberar o áudio neste celular. A transcrição está abaixo.');
              return fim();
            }
            avancar();
          };
          origSpeak(u);
        })(0);
      });
    }
    audioGerado(texto, panel).then(function (blob) {
      if (pararFlag) return fim();
      if (blob && blob.size > 0) {
        if (!audioEl) desbloquearAudio();
        audioEl.muted = false;
        audioEl.src = URL.createObjectURL(blob);
        audioEl.onended = fim;
        audioEl.onerror = function () { falarLocal(); };
        statusVoz(panel, '🔊 Voz gerada humanizada do mentor. Transcrição abaixo.');
        if (btn) btn.textContent = '🔊 Ouvindo…';
        var p = audioEl.play(); if (p && p.catch) p.catch(function () { falarLocal(); });
        return;
      }
      falarLocal();
    }).catch(function () { falarLocal(); });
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
    if (btn.matches('[data-mv="refazer"]')) { desbloquearAudio(); return; } if (btn.matches('[data-mv="ouvir"]')) { desbloquearAudio(); e.preventDefault(); e.stopPropagation(); var painel = btn.closest('.mv-panel'); var det = painel ? painel.querySelector('details') : null; var texto = det ? det.textContent.replace(/^[^A-Za-zÀ-ÿ]*/, '').replace(/Transcrição do áudio\s*/i, '') : ''; if (det) det.open = true; if (texto.trim()) falarHumanizado(texto, painel); else statusVoz(painel, 'Transcrição ainda não pronta. Aguarde a varredura terminar.'); return; }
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
