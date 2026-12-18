#!/usr/bin/env python3
"""Extrai textos dos documentos PNCP de cada card para pré-gerar a voz Antonio.
Vale para 7, 10 ou quantos cards houver em licitacoes.json."""
import io, json, re, subprocess, sys, tempfile, urllib.request
from pathlib import Path

try:
    from pypdf import PdfReader
except ImportError:
    from PyPDF2 import PdfReader

ROOT = Path(__file__).resolve().parent.parent

def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": "TM-Engenharia-Mentor/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def baixar_json(url):
    return json.loads(baixar(url).decode("utf-8"))

def ocr_pdf(dados, orcamento):
    textos = []
    with tempfile.TemporaryDirectory() as tmp:
        pdf = Path(tmp) / "doc.pdf"
        pdf.write_bytes(dados)
        try:
            subprocess.run(["pdftoppm", "-png", "-r", "200", str(pdf), str(Path(tmp) / "pagina")],
                           check=True, timeout=180, capture_output=True)
        except Exception as e:
            print(f"OCR indisponível: {e}", file=sys.stderr)
            return ""
        for imagem in sorted(Path(tmp).glob("pagina*.png")):
            if orcamento[0] <= 0:
                break
            orcamento[0] -= 1
            try:
                saida = subprocess.run(["tesseract", str(imagem), "stdout", "-l", "por"],
                                       check=True, timeout=120, capture_output=True, text=True)
                textos.append(saida.stdout)
            except Exception as e:
                print(f"OCR falhou em {imagem.name}: {e}", file=sys.stderr)
    return "\n".join(textos)

def texto_pdf(dados, orcamento):
    try:
        leitor = PdfReader(io.BytesIO(dados))
    except Exception:
        return dados.decode("utf-8", "ignore")
    paginas = []
    for pagina in leitor.pages:
        try:
            paginas.append(pagina.extract_text() or "")
        except Exception:
            paginas.append("")
    texto = "\n".join(paginas)
    if len(re.sub(r"\s", "", texto)) < 500:
        ocr = ocr_pdf(dados, orcamento)
        if len(ocr) > len(texto):
            texto = ocr
    return texto

def prioridade(titulo):
    t = titulo.lower()
    if "termo de refer" in t: return 0
    if "especifica" in t: return 1
    if "aviso" in t or "edital" in t: return 2
    if "anexo" in t: return 3
    return 4

def main():
    dados = json.loads((ROOT / "licitacoes.json").read_text(encoding="utf-8"))
    cards = dados if isinstance(dados, list) else dados.get("licitacoes", [])
    resultado = {}
    for card in cards:
        card_id = str(card.get("id") or "")
        m = re.search(r"editais/(\d+)/(\d{4})/(\d+)", str(card.get("link_pncp") or card.get("link_edital") or ""))
        if not m and "_" in card_id:
            partes = card_id.split("_")
            if len(partes) >= 3:
                m = re.match(r"(\d+)_(\d{4})_(\d+)", card_id)
        if not m:
            print(f"Card sem PNCP, pulando: {card_id}", file=sys.stderr)
            continue
        cnpj, ano, seq = m.groups()
        if not card_id:
            card_id = f"{cnpj}_{ano}_{seq}"
        bases = [
            f"https://pncp.gov.br/api/consulta/v1/orgaos/{cnpj}/compras/{ano}/{seq}",
            f"https://pncp.gov.br/pncp-api/v1/orgaos/{cnpj}/compras/{ano}/{seq}",
        ]
        arquivos = []
        for base in bases:
            try:
                arquivos = baixar_json(base + "/arquivos")
                if arquivos:
                    break
            except Exception as e:
                print(f"Arquivos {base}: {e}", file=sys.stderr)
        documentos = []
        for i, arq in enumerate(arquivos if isinstance(arquivos, list) else []):
            documentos.append({
                "seq": arq.get("sequencialDocumento") or arq.get("sequencial") or i + 1,
                "titulo": arq.get("titulo") or arq.get("nome") or f"Documento {i + 1}",
            })
        documentos.sort(key=lambda d: prioridade(d["titulo"]))
        textos, orcamento = [], [24]
        for doc in documentos:
            url = f"https://pncp.gov.br/pncp-api/v1/orgaos/{cnpj}/compras/{ano}/{seq}/arquivos/{doc['seq']}"
            try:
                conteudo = baixar(url)
                texto = texto_pdf(conteudo, orcamento) if conteudo[:4] == b"%PDF" else conteudo.decode("utf-8", "ignore")
            except Exception as e:
                print(f"Documento não lido {card_id} {doc['titulo']}: {e}", file=sys.stderr)
                texto = ""
            textos.append({"titulo": doc["titulo"], "texto": texto})
            print(f"{card_id} · {doc['titulo']}: {len(texto)} caracteres")
        resultado[card_id] = textos
    saida = ROOT / "audio" / "textos-mentor.json"
    saida.parent.mkdir(exist_ok=True)
    saida.write_text(json.dumps(resultado, ensure_ascii=False), encoding="utf-8")
    print(f"Textos extraídos de {len(resultado)} card(s).")

if __name__ == "__main__":
    main()
