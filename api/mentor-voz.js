/* TM Engenharia — voz gerada humanizada do mentor (opcional).
   Com OPENAI_API_KEY (ou ELEVENLABS_API_KEY) nas variaveis da Vercel,
   devolve audio mp3 em pt-BR natural. Sem chave, responde 501 e o
   navegador usa a melhor voz local + transcricao (mentor-voz.js).
   O cliente guarda o audio em cache por texto/edital. */
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'metodo' });

  let corpo = req.body;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; } }
  const texto = String((corpo && corpo.texto) || '').replace(/\s+/g, ' ').trim().slice(0, 3500);
  if (!texto) return res.status(400).json({ erro: 'sem_texto' });

  const openai = process.env.OPENAI_API_KEY;
  const eleven = process.env.ELEVENLABS_API_KEY;
  if (!openai && !eleven) {
    return res.status(501).json({
      erro: 'sem_chave_tts',
      detalhe: 'Configure OPENAI_API_KEY ou ELEVENLABS_API_KEY na Vercel para voz gerada humanizada. Sem isso, o aparelho usa a melhor voz pt-BR local e a transcricao.'
    });
  }

  try {
    let r;
    if (openai) {
      r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + openai, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.TM_TTS_MODELO || 'gpt-4o-mini-tts',
          voice: process.env.TM_TTS_VOZ || 'onyx',
          input: texto,
          response_format: 'mp3',
          instructions: 'Fale em portugues brasileiro, voz masculina natural e fluida, como um mentor experiente conversando. Ritmo calmo, frases curtas, pausas naturais entre as ideias. Nada de voz robotica ou de tradutor.'
        })
      });
    } else {
      const voiceId = process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB';
      r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voiceId, {
        method: 'POST',
        headers: { 'xi-api-key': eleven, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({
          text: texto,
          model_id: process.env.ELEVENLABS_MODELO || 'eleven_multilingual_v2',
          voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true }
        })
      });
    }
    if (!r.ok) return res.status(502).json({ erro: 'tts_falhou', status: r.status });
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(502).json({ erro: 'tts_erro', detalhe: String(e && e.message || e) });
  }
};
