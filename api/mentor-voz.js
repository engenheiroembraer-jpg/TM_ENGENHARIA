/* TM Engenharia — voz neural gerada do mentor, sem chave paga do usuario.
   Principal: Microsoft Edge TTS, voz pt-BR-AntonioNeural (masculina natural),
   gerada no servidor e guardada em cache pelo cliente, por texto/edital.
   Nunca usa a voz do Google, nunca speechSynthesis como solucao. */
import crypto from 'node:crypto';
import WebSocket from 'ws';

function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function secMsGec(token, offsetSeg) {
  let ticks = BigInt(Math.floor(Date.now() / 1000) + (offsetSeg || 0) + 11644473600) * 10000000n;
  ticks -= ticks % 3000000000n;
  return crypto.createHash('sha256').update(String(ticks) + token).digest('hex').toUpperCase();
}
function edgeTts(texto, offsetSeg, tentativa) {
  return new Promise((resolve, reject) => {
    const token = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
    const connId = crypto.randomUUID().replace(/-/g, '');
    const url = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
      '?TrustedClientToken=' + token +
      '&Sec-MS-GEC=' + secMsGec(token, offsetSeg) +
      '&Sec-MS-GEC-Version=1-143.0.3650.75' +
      '&ConnectionId=' + connId;
    const ws = new WebSocket(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.3650.75 Safari/537.36 Edg/143.0.3650.75',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9',
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache'
      }
    });
    const partes = [];
    let pronto = false;
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} if (!pronto) reject(new Error('edge_tts_timeout')); }, 45000);
    const concluir = () => {
      if (pronto) return; pronto = true; clearTimeout(timer);
      try { ws.close(); } catch (e) {}
      const buf = Buffer.concat(partes);
      if (buf.length > 1000) resolve(buf); else reject(new Error('edge_tts_vazio'));
    };
    ws.on('unexpected-response', (req, res) => {
      const dataServidor = res.headers && res.headers.date ? Date.parse(res.headers.date) : NaN;
      try { ws.close(); } catch (e) {}
      if (!pronto && !tentativa && isFinite(dataServidor)) {
        pronto = true; clearTimeout(timer);
        const skew = Math.round(dataServidor / 1000 - Date.now() / 1000);
        edgeTts(texto, skew, 1).then(resolve, reject);
      }
    });
    ws.on('error', (e) => { if (!pronto) { pronto = true; clearTimeout(timer); reject(e); } });
    ws.on('open', () => {
      const ts = new Date().toISOString();
      ws.send('X-Timestamp:' + ts + '\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n' +
        JSON.stringify({ context: { synthesis: { audio: { metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false }, outputFormat: 'audio-24khz-48kbitrate-mono-mp3' } } } }));
      const comPausas = escXml(texto).replace(/([.!?])\s+/g, '$1<break time="380ms"/> ');
      const ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="pt-BR">' +
        '<voice name="' + (process.env.TM_TTS_VOZ_EDGE || 'pt-BR-AntonioNeural') + '">' +
        '<prosody rate="-8%" pitch="-2Hz">' + comPausas + '</prosody></voice></speak>';
      ws.send('X-RequestId:' + connId + '\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:' + ts + 'Z\r\nPath:ssml\r\n\r\n' + ssml);
    });
    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        if (data.toString().includes('Path:turn.end')) concluir();
        return;
      }
      const buf = Buffer.from(data);
      const marcador = Buffer.from('Path:audio\r\n');
      const idx = buf.indexOf(marcador);
      if (idx >= 0) partes.push(buf.slice(idx + marcador.length));
    });
    ws.on('close', () => { if (partes.length) concluir(); });
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST' && req.method !== 'GET') return res.status(405).json({ erro: 'metodo' });
  let corpo = req.body;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; } }
  const texto = String((corpo && corpo.texto) || (req.query && req.query.texto) || '').replace(/\s+/g, ' ').trim().slice(0, 1800);
  if (!texto) return res.status(400).json({ erro: 'sem_texto' });
  try {
    let buf = null, provedor = 'edge-neural';
    if (process.env.OPENAI_API_KEY) {
      const r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.TM_TTS_MODELO || 'gpt-4o-mini-tts',
          voice: process.env.TM_TTS_VOZ || 'onyx', input: texto, response_format: 'mp3',
          instructions: 'Fale em portugues brasileiro, voz masculina natural e fluida, como um mentor experiente conversando. Ritmo calmo, frases curtas, pausas naturais. Nada de voz robotica ou de tradutor.'
        })
      });
      if (r.ok) { buf = Buffer.from(await r.arrayBuffer()); provedor = 'openai'; }
    }
    if (!buf) buf = await edgeTts(texto, 0, 0);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TM-Voz', provedor + ' pt-BR-AntonioNeural');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(502).json({ erro: 'tts_erro', detalhe: String(e && e.message || e) });
  }
}
export const config = { maxDuration: 60 };
