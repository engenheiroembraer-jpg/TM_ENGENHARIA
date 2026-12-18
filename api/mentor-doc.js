// Proxy restrito para ler documentos oficiais do PNCP no próprio card.
// Só aceita CNPJ/ano/sequencial/arquivo numéricos e monta a URL no servidor,
// para o navegador não depender de CORS nem de download forçado do PNCP.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ erro: 'Método não permitido' });
  }
  const cnpj = String(req.query.cnpj || '').replace(/\D/g, '');
  const ano = String(req.query.ano || '').replace(/\D/g, '');
  const seq = String(req.query.seq || '').replace(/\D/g, '');
  const arquivo = String(req.query.arquivo || '').replace(/\D/g, '');
  if (!/^\d{14}$/.test(cnpj) || !/^\d{4}$/.test(ano) || !/^\d{1,7}$/.test(seq) || !/^\d{1,5}$/.test(arquivo)) {
    return res.status(400).json({ erro: 'Parâmetros inválidos: informe cnpj, ano, seq e arquivo do PNCP.' });
  }
  const url = `https://pncp.gov.br/pncp-api/v1/orgaos/${cnpj}/compras/${ano}/${seq}/arquivos/${arquivo}`;
  try {
    const upstream = await fetch(url, {
      headers: {
        Accept: 'application/pdf,application/octet-stream,*/*',
        'User-Agent': 'TM-Engenharia-Cockpit/1.0 (+mentor-varredura)',
      },
      signal: AbortSignal.timeout(45000),
    });
    if (!upstream.ok) {
      return res.status(upstream.status === 404 ? 404 : 502).json({
        erro: `PNCP respondeu ${upstream.status} ao baixar o documento.`,
      });
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.length > 25 * 1024 * 1024) {
      return res.status(413).json({ erro: 'Documento maior que 25 MB; abra pelo link oficial do PNCP.' });
    }
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(buffer);
  } catch (e) {
    return res.status(502).json({ erro: 'Falha ao baixar documento do PNCP: ' + String(e && e.message || e) });
  }
}
