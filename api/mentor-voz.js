/* TM Engenharia — voz neural Antonio TRAVADA como única voz.
   Microsoft Edge TTS pt-BR-AntonioNeural, rate -8%, pitch -2Hz — mesma voz
   do áudio pré-gerado aprovado pelo Tales. Sem OpenAI, sem outra voz:
   se a geração falhar, responde erro; o cliente nunca troca para voz ruim. */
import crypto from 'node:crypto';
import WebSocket from 'ws';

const VOZ = 'pt-BR-AntonioNeural';
const RATE = '-8%';
const PITCH = '-2Hz';
const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const VERSAO = '1-143.0.3650.75';

function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function secMsGec(offsetSeg) {
  let ticks = BigInt(Math.floor(Date.now() / 1000) + (offsetSeg || 0) + 11644473600) * 10000000n;
  ticks -= ticks % 3000000000n;
  return crypto.createHash('sha256').update(String(ticks) + TOKEN).digest('hex').toUpperCase();
}
function timestampEdge() {
  const d = new Date();
  const dias = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const meses = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (n) => String(n).padStart(2, '0');
  return dias[d.getUTCDay()] + ' ' + meses[d.getUTCMonth()] + ' ' + p(d.getUTCDate()) + ' ' + d.getUTCFullYear() +
    ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' GMT+0000 (Coordinated Universal Time)';
}
function edgeTts(texto, offsetSeg, tentativa) {
  return new Promise((resolve, reject) => {
    const connId = crypto.randomUUID().replace(/-/g, '');
    const url = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1' +
      '?TrustedClientToken=' + TOKEN +
      '&Sec-MS-GEC=' + secMsGec(offsetSeg) +
      '&Sec-MS-GEC-Version=' + VERSAO +
      '&ConnectionId=' + connId;
    const ws = new WebSocket(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9',
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'Cookie': 'muid=' + crypto.randomBytes(16).toString('hex').toUpperCase() + ';'
      }
    });
    const partes = [];
    let pronto = false;
    const timer = setTimeout(() => {
      try { ws.terminate(); } catch (e) {}
      reject(new Error('timeout ao gerar voz Antonio'));
    }, 25000);
    function falhar(erro) {
      clearTimeout(timer);
      reject(erro instanceof Error ? erro : new Error(String(erro)));
    }
    ws.on('open', () => {
      const config = {
        context: { synthesis: { audio: { metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'true' }, outputFormat: 'audio-24khz-48kbitrate-mono-mp3' } } }
      };
      ws.send('X-Timestamp:' + timestampEdge() + '\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n' + JSON.stringify(config));
      const ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='pt-BR'>" +
        "<voice name='" + VOZ + "'><prosody pitch='" + PITCH + "' rate='" + RATE + "' volume='+0%'>" +
        escXml(texto) + '</prosody></voice></speak>';
      ws.send('X-RequestId:' + connId + '\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:' + timestampEdge() + 'Z\r\nPath:ssml\r\n\r\n' + ssml);
    });
    ws.on('message', (dados, binario) => {
      if (binario) {
        const buffer = Buffer.from(dados);
        const tamanhoCabecalho = buffer.readUInt16BE(0);
        const cabecalho = buffer.slice(2, 2 + tamanhoCabecalho).toString('utf8');
        if (/Path:\s*audio/i.test(cabecalho)) partes.push(buffer.slice(2 + tamanhoCabecalho));
        return;
      }
      const textoMsg = String(dados);
      if (textoMsg.includes('Path:turn.end')) {
        pronto = true;
        clearTimeout(timer);
        try { ws.close(); } catch (e) {}
        const audio = Buffer.concat(partes);
        if (audio.length > 1000) resolve(audio);
        else reject(new Error('áudio Antonio vazio'));
      }
    });
    ws.on('unexpected-response', (req, res) => {
      const dataServidor = res && res.headers ? Date.parse(res.headers.date || '') : NaN;
      try { ws.terminate(); } catch (e) {}
      if (!tentativa && isFinite(dataServidor)) {
        const skew = Math.round(dataServidor / 1000 - Date.now() / 1000);
        clearTimeout(timer);
        edgeTts(texto, skew, 1).then(resolve, reject);
        return;
      }
      falhar(new Error('Edge TTS respondeu HTTP ' + (res ? res.statusCode : '?')));
    });
    ws.on('error', falhar);
    ws.on('close', () => {
      if (!pronto && partes.length) {
        const audio = Buffer.concat(partes);
        if (audio.length > 1000) { clearTimeout(timer); resolve(audio); }
      }
    });
  });
}

export default async function handler(req, res) {
  try {
    let texto = '';
    if (req.method === 'POST') {
      const corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      texto = String(corpo.texto || '').trim();
    } else {
      texto = String((req.query && req.query.texto) || '').trim();
    }
    if (!texto) return res.status(400).json({ erro: 'texto obrigatório' });
    if (texto.length > 1200) texto = texto.slice(0, 1200);
    const audio = await edgeTts(texto, 0, 0);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TM-Voz', VOZ);
    res.setHeader('X-TM-Voz-Rate', RATE);
    res.setHeader('X-TM-Voz-Pitch', PITCH);
    res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');
    return res.status(200).send(audio);
  } catch (erro) {
    return res.status(502).json({ erro: 'não foi possível gerar a voz Antonio agora', detalhe: String(erro && erro.message || erro) });
  }
}
