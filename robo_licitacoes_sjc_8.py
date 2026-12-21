import os
import re
import time
import json
import random
import hashlib
import unicodedata
import requests
import urllib3
from pathlib import Path
from datetime import datetime, timedelta, timezone

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

try:
    from stoplossmanager import StopLossManager
except ImportError:
    StopLossManager = None

BASE_DIR = Path(__file__).resolve().parent
ARQUIVO_JSON = BASE_DIR / "licitacoes.json"
ARQUIVO_DESCARTADOS = BASE_DIR / "descartados.json"; ARQUIVO_CANCELADOS = BASE_DIR / "cancelados.json"; carregar_ids_cancelados = lambda: {str(i.get("id")) for i in (json.loads(ARQUIVO_CANCELADOS.read_text(encoding="utf-8")) if ARQUIVO_CANCELADOS.exists() else []) if isinstance(i, dict) and i.get("id")} | {i for i in (json.loads(ARQUIVO_CANCELADOS.read_text(encoding="utf-8")) if ARQUIVO_CANCELADOS.exists() else []) if isinstance(i, str)}

exec("""try:
 IDS_CANCELADOS.update(requests.get('https://tm-engenharia-oficial.vercel.app/api/disputas?cancelados=1',timeout=15).json().get('ids') or [])
except Exception as e:
 print('cancelados servidor:',e)"""); URL_PNCP = "https://pncp.gov.br"
URL_QUERIDO_DIARIO = "https://api.queridodiario.ok.org.br/gazettes"

URL_PLANILHA_TM = os.getenv("URL_PLANILHA_TM", "")  # GitHub Secret URL_PLANILHA_TM
TELEGRAM_TOKEN = os.getenv("TELEGRAM_TOKEN", "")  # GitHub Secret TELEGRAM_TOKEN
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "")  # GitHub Secret TELEGRAM_CHAT_ID

# Foco no "meio do caminho" para construção de acervo (CAT) sem travas de patrimônio líquido gigante
TETO_MAXIMO_ABSOLUTO = float(os.getenv("TETO_MAXIMO_ABSOLUTO", "150000.0"))

# --- v8: estado da TM (não mudar sem confirmar com o Tales) ---
TM_TEM_CAT = False  # TM ainda NÃO tem Atestado de Capacidade Técnica (CAT)
TM_TEM_ATESTADO = False  # atualizar quando a TM conquistar atestados (dizer de quais serviços)
TM_ACEITA_CONSORCIO = False  # decisão do Wugen: construir a TM sozinho, sem consórcio
TM_CONSTITUICAO = "21/09/2026"  # empresa com ~3 meses em 10/12/2026
DRY_RUN = os.getenv("TM_DRY_RUN", "") == "1"  # 1 = teste sem Telegram/Sheets

# --- v8: termos que obrigam leitura do TR antes de chamar de VIÁVEL ---
# Lições Taboão da Serra (Dispensa 42/2026: teste hidrostático sem subcontratar)
# e Espírito Santo do Pinhal (Dispensa 227/2026: CAT + INMETRO, subcontratação proibida).
PADROES_REVISAR_TR = [
    (r"\bCAT\b", "CAT / atestado de capacidade técnica"),
    (r"ATESTADO.*CAPACIDADE TECNICA", "atestado de capacidade técnica"),
    (r"\bINMETRO\b", "credenciamento INMETRO"),
    (r"TESTE HIDROSTATICO", "teste hidrostático"),
    (r"HIDROSTATICO", "teste hidrostático"),
    (r"SUBCONTRATACAO.*(PROIBIDA|VEDADA|NAO PERMITIDA|NAO AUTORIZADA)", "subcontratação proibida"),
    (r"VEDADA.*SUBCONTRATACAO", "subcontratação proibida"),
    (r"CREDENCIAMENTO.*(EXTINTOR|OFICINA|MANUTENCAO)", "credenciamento de oficina/extintores"),
    (r"OFICINA.*CREDENCIADA", "oficina credenciada (INMETRO)"),
]

MODALIDADES_PNCP = [8, 6, 4, 5, 7]  # 8=dispensa, 6=pregão, 4, 5 e 7

MUNICIPIOS_IBGE = {
    "SAO JOSE DOS CAMPOS": "3549904",
    "TAUBATE": "3554102",
    "JACAREI": "3524402",
    "PINDAMONHANGABA": "3538006",
    "GUARATINGUETA": "3518404",
    "CACAPAVA": "3508504",
    "LORENA": "3527207",
    "CRUZEIRO": "3513405",
    "APARECIDA": "3502507",
    "TREMEMBE": "3554805",
    "CAMPOS DO JORDAO": "3509700",
    "CACHOEIRA PAULISTA": "3508603",
    "CARAGUATATUBA": "3510500",
    "UBATUBA": "3555406",
    "SAO SEBASTIAO": "3550704",
    "ILHABELA": "3520400",
    "SAO PAULO": "3550308",
    "GUARULHOS": "3518800",
    "MOGI DAS CRUZES": "3530607",
    "SUZANO": "3552502",
    "SANTOS": "3548500",
    "CAMPINAS": "3509502",
    "JUNDIAI": "3525904",
    "SOROCABA": "3552205",
    "INDAIATUBA": "3520509",
    "ATIBAIA": "3504107",
    "BRAGANCA PAULISTA": "3507605",
    "SANTO ANDRE": "3547809",
    "SAO BERNARDO DO CAMPO": "3548708",
    "SAO CAETANO DO SUL": "3548807",
    "DIADEMA": "3513801",
    "MAUA": "3529401",
    "OSASCO": "3534401",
}

CIDADES_ESCOPO = [
    "SAO JOSE DOS CAMPOS", "TAUBATE", "JACAREI", "PINDAMONHANGABA", "GUARATINGUETA",
    "UBATUBA", "SAO SEBASTIAO", "ILHABELA", "CARAGUATATUBA", "CACAPAVA", "LORENA",
    "CRUZEIRO", "APARECIDA", "TREMEMBE", "SAO LUIZ DO PARAITINGA", "CAMPOS DO JORDAO",
    "SANTO ANTONIO DO PINHAL", "SAO BENTO DO SAPUCAI", "SANTA BRANCA", "IGARATA",
    "PARAIBUNA", "JAMBEIRO", "REDENCAO DA SERRA", "NATIVIDADE DA SERRA", "SILVEIRAS",
    "CUNHA", "CACHOEIRA PAULISTA", "CANAS", "POTIM", "ROSEIRA", "LAGOINHA", "LAVRINHAS",
    "QUELUZ", "BANANAL", "ARAPEI", "SAO JOSE DO BARREIRO", "SAO PAULO", "SANTOS",
    "MOGI DAS CRUZES", "SUZANO", "ARUJA", "SANTA ISABEL", "POA", "FERRAZ DE VASCONCELOS",
    "ITAQUAQUECETUBA", "SALESOPOLIS", "GUARULHOS", "BERTIOGA",
    "CAMPINAS", "JUNDIAI", "SOROCABA", "INDAIATUBA", "ATIBAIA", "BRAGANCA PAULISTA",
    "SANTO ANDRE", "SAO BERNARDO DO CAMPO", "SAO CAETANO DO SUL", "DIADEMA", "MAUA",
    "RIBEIRAO PIRES", "OSASCO", "BARUERI", "COTIA", "TABOAO DA SERRA", "EMBU DAS ARTES"
]

ORGAOS_ESTRATEGICOS_REGIAO = [
    r"\bDCTA\b", r"DEPARTAMENTO DE CIENCIA E TECNOLOGIA AEROESPACIAL",
    r"\bITA\b", r"INSTITUTO TECNOLOGICO DE AERONAUTICA",
    r"\bINPE\b", r"INSTITUTO NACIONAL DE PESQUISAS ESPACIAIS",
    r"\bCEMADEN\b", r"\bIFSP\b", r"INSTITUTO FEDERAL.*SAO PAULO",
    r"\bIEAV\b", r"\bIAE\b", r"\bIFI\b", r"COMANDO DA AERONAUTICA"
]

QUERIES_DIARIO_OFICIAL = [
    '"NR-12" OR "NR 12" OR "segurança em máquinas"',
    '"NR-35" OR "NR 35" OR "linha de vida" OR "ancoragem"',
    '"LTCAT" OR "PGR" OR "engenharia de segurança do trabalho"',
    '"AVCB" OR "CLCB" OR "vistoria do corpo de bombeiros"',
    '"PMOC" OR "laudo técnico mecânico" OR "estrutura metálica"'
]

SESSAO_HTTP = requests.Session()


def remover_acentos(texto: str) -> str:
    if not texto:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(texto))
    return "".join([c for c in nfkd if not unicodedata.combining(c)]).upper()


CIDADES_CLEAN = [remover_acentos(c) for c in CIDADES_ESCOPO]

# ==============================================================================
# 2. BLOQUEIOS E EXCEÇÕES CIRÚRGICAS
# ==============================================================================
# Bloqueio absoluto, com excecao estreita abaixo p/ extintor/recarga/hidrante/mangueira com AVCB/CLCB/brigada/PPCI/treinamento incendio: mesmo que tenha AVCB/CLCB/PCMSO no título, descarta na hora!
BLOQUEIO_ABSOLUTO_INFRA_E_MATERIAL = [
    r"\bEXTINTOR", r"\bRECARGA\b", r"MANGUEIRA.*INCEND", r"\bHIDRANTE",
    r"DETECCAO.*ALARME", r"MONITORIZACAO.*ALARME", r"INSTALACAO.*ALARME",
    r"INSTALACAO.*PROTECAO CONTRA INCENDIO", r"MONTAGEM.*PROTECAO CONTRA INCENDIO",
    r"MANUTENCAO.*PROTECAO CONTRA INCENDIO", r"MANUTENCAO.*COMBATE A INCENDIO",
    r"INSTALACAO DE SISTEMA DE COMBATE A INCENDIO", r"MANUTENCAO DE SISTEMA DE COMBATE A INCENDIO",
    r"FORNECIMENTO DE MATERIAL", r"FORNECIMENTO DE EQUIPAMENTO",
    r"TODOS OS EQUIPAMENTOS", r"AQUISICAO DE EQUIPAMENTO",
    r"CLINICA PROPRIA", r"CLINICA MEDICA PROPRIA",
    r"CENTRO DE TREINAMENTO", r"CAMPO DE TREINAMENTO", r"PISTA DE TREINAMENTO",
    r"EXAME LABORATORIAL", r"CLINICA MEDICA", r"CONSULTA MEDICA", r"ATENDIMENTO MEDICO"
]

# Excecao estreita: extintor/recarga/hidrante/mangueira so descartam sem AVCB/CLCB/brigada/PPCI/treinamento de incendio; recarga pura continua fora; com contexto, REVISAR_TR.
BLOQUEIO_CONDICIONAL_MATERIAL_INCENDIO = [r"\bEXTINTOR", r"\bRECARGA\b", r"MANGUEIRA.*INCEND", r"\bHIDRANTE"]
PADROES_CONTEXTO_AVCB_BRIGADA = [r"\bAVCB\b", r"\bCLCB\b", r"\bPPCI\b", r"\bBRIGADA\b", r"AUTO DE VISTORIA DO CORPO DE BOMBEIROS", r"CERTIFICADO DE LICENCA DO CORPO DE BOMBEIROS", r"(TREINAMENTO|CAPACITACAO|CURSO|FORMACAO).{0,40}(BRIGADA|COMBATE A INCENDIO|INCENDIO)"]
_tem_contexto_avcb_brigada = lambda obj: any(re.search(p, obj) for p in PADROES_CONTEXTO_AVCB_BRIGADA); _tem_material_incendio = lambda obj: any(re.search(p, obj) for p in BLOQUEIO_CONDICIONAL_MATERIAL_INCENDIO)
TERMOS_PROIBIDOS_COMPRA = [r"\bAQUISICAO\b", r"\bCOMPRA DE\b", r"\bCOMPRAS DE\b", r"FORNECIMENTO DE PECAS", r"FORNECIMENTO DE INSUMO", r"FORNECIMENTO DE PRODUTO", r"FORNECIMENTO DE MOBILIARIO", r"FORNECIMENTO DE UNIFORME", r"FORNECIMENTO DE EPI",
    r"REGISTRO DE PRECOS PARA FUTURA AQUISICAO", r"REGISTRO DE PRECOS PARA AQUISICAO",
    r"EQUIPAMENTO[S]? DE LABORATORIO", r"REDE SEM FIO", r"\bWI[- ]?FI\b",
    r"\bROTEADOR", r"\bSWITCH\b", r"\bTECIDO[S]?\b", r"\bLONA[S]?\b",
    r"\bBANNER[S]?\b", r"PAINEL PERSONALIZADO", r"PAINEIS PERSONALIZADOS",
    r"\bSOFTWARE\b", r"\bLICENCA DE USO\b",
]

TERMOS_PROIBIDOS_OBRA_E_BRACAL = [
    r"ENGENHARIA CIVIL", r"OBRA[S]? PUBLICA", r"EXECUCAO DE OBRA", r"SERVICOS DE ENGENHARIA CIVIL",
    r"\bREFORMA\b", r"\bAMPLIACAO\b", r"\bCONSTRUCAO\b",
    r"\bPAVIMENTACAO\b", r"\bRECAPEAMENTO\b", r"ASFALT", r"\bDRENAGEM\b", r"\bTERRAPLENAGEM\b",
    r"\bALVENARIA\b", r"\bFUNDACAO\b", r"CONCRETO ARMADO", r"PROJETO ARQUITETONICO",
    r"PROJETO HIDROSSANITARIO", r"LAUDO ESTRUTURAL.*CONCRETO", r"\bPATOLOGIA\b", r"\bFACHADA\b",
    r"\bTOPOGRAFIA\b", r"\bSONDAGEM\b", r"\bGEOTECNIA\b", r"\bIMPERMEABILIZACAO\b",
    r"\bTELHADO\b", r"PINTURA PREDIAL", r"\bCALCADA\b", r"\bMURO\b", r"\bCRECHE\b",
    r"QUADRA POLIESPORTIVA", r"\bPONTE\b", r"\bVIADUTO\b", r"\bSANEAMENTO\b",
    r"REDE DE ESGOTO", r"REDE DE AGUA", r"\bSINAPI\b", r"\bBDI\b", r"TAMPAS DE BUEIRO",
    r"OBRA.*CIVIL", r"INSTALACAO ELETRICA", r"SUBESTACAO", r"\bSPDA\b",
    r"\bTUBULACAO\b", r"\bTUBULACOES\b", r"\bESCAVACAO\b", r"REDE ENTERRADA",
    r"MANUTENCAO HIDRAULICA", r"INSTALACAO HIDRAULICA", r"\bENCANAMENTO\b",

    r"TERCEIRIZACAO DE MAO DE OBRA", r"POSTO[S]? DE TRABALHO", r"MAO DE OBRA RESIDENTE",
    r"DEDICACAO EXCLUSIVA", r"LOCACAO DE MAO DE OBRA", r"CESSAO DE MAO DE OBRA",
    r"PROFISSIONAL RESIDENTE", r"POSTO.*BOMBEIRO", r"BOMBEIRO.*CIVIL",
    r"CONTRATACAO DE BRIGADISTA", r"\bRECEPCIONISTA\b", r"\bPORTEIRO\b",
    r"\bMOTORISTA\b", r"\bCOPEIRA\b", r"SERVICOS GERAIS", r"\bAUXILIAR DE\b",
    r"\bAJUDANTE\b", r"\bPEDREIRO\b", r"\bSERVENTE\b", r"\bSOLDADOR\b", r"\bCALDEIREIRO\b",

    r"\bNR[- ]?13\b", r"\bCALDEIRA[S]?\b", r"VASO[S]? DE PRESSAO",

    r"MANUTENCAO PREVENTIVA E CORRETIVA", r"MANUTENCAO CORRETIVA",
    r"REPOSICAO DE PECAS", r"TROCA DE PECAS",
    r"INSTALACAO DE AR[- ]?CONDICIONADO", r"MANUTENCAO.*AR[- ]?CONDICIONADO",
    r"CONSERTO.*AR[- ]?CONDICIONADO", r"REPARO.*AR[- ]?CONDICIONADO",
    r"INSTALACAO.*REFRIGERACAO", r"MONTAGEM.*REFRIGERACAO", r"MANUTENCAO.*REFRIGERACAO",
    r"HIGIENIZACAO.*AR", r"LIMPEZA.*AR[- ]?CONDICIONADO", r"LIMPEZA DE DUTOS",
    r"GAS REFRIGERANTE", r"APARELHO.*SPLIT",
    r"LOCACAO DE PLATAFORMA", r"ALUGUEL DE PLATAFORMA",
    r"MANUTENCAO DE MAQUINA", r"CONSERTO DE MAQUINA", r"REPARO DE MAQUINA",
    r"MANUTENCAO DE VEICULO", r"\bFROTA\b", r"MECANICA AUTOMOTIVA", r"AUTO MECANICA",
    r"\bPNEU[S]?\b", r"OLEO LUBRIFICANTE",
    r"MANUTENCAO DE ELEVADOR", r"CONSERVACAO DE ELEVADOR", r"MODERNIZACAO.*ELEVADOR",

    r"\bTENIS\b", r"\bSAPATO\b", r"\bBOTINA\b", r"\bUNIFORME", r"\bCAFE\b", r"\bACUCAR\b",
    r"ALIMENTIC", r"GENEROS", r"HOSPITALAR", r"MEDICAMENTO", r"\bSERINGA", r"\bIMPRESSORA",
    r"\bCOMPUTADOR", r"\bNOTEBOOK\b", r"\bCADEIRA", r"\bMOBILIARIO\b", r"\bVEICULO", r"\bTRATOR",
    r"\bSUCATA", r"\bPISCINA", r"\bZELADORIA\b", r"\bJARDINAGEM\b", r"SEGURANCA ARMADA",
    r"\bVIGILANCIA\b", r"\bGASOLINA\b", r"\bDIESEL\b", r"\bCOMBUSTIVEL\b",
    r"\bROCAGEM\b", r"\bVARRECAO\b", r"COLETA DE LIXO", r"\bDEDETIZACAO\b", r"\bLIMPEZA PREDIAL\b",
    r"\bODONTOLOG", r"\bENFERMAGEM\b", r"\bFISIOTERAPIA\b",
    r"\bBUFFET\b", r"\bCOFFEE BREAK\b", r"\bPALESTRANTE\b", r"\bCONGRESSO\b", r"\bSONORIZACAO\b",
    r"TRANSPORTE.*(ESTUDANTE|ESCOLAR|ALUNO|DOCENTE|PASSAGEIRO)",
    r"\bDIRF\b", r"\bEFD[- ]?REINF\b", r"\bCONTABIL", r"\bTRIBUTAR", r"\bFOLHA DE PAGAMENTO\b",
    r"ASSESSORIA JURIDICA", r"CONSULTORIA JURIDICA", r"\bADVOCACIA\b",
    r"LINK DE INTERNET", r"TELEFONIA", r"ENERGIA NUCLEAR", r"\bRADIOLOGIA\b"
]

EXCECOES_OBRA_SEGURANCA = [
    r"\bNR[- ]?10\b", r"\bNR[- ]?11\b", r"\bNR[- ]?12\b", r"\bNR[- ]?35\b", r"\bNR[- ]?18\b", r"\bPCMAT\b",
    r"\bAVCB\b", r"\bCLCB\b", r"CORPO DE BOMBEIROS", r"PREVENCAO.*INCENDIO", r"\bPPCI\b", r"BRIGADA DE INCENDIO",
    r"\bLTCAT\b", r"\bPGR\b", r"\bPCMSO\b", r"INSALUBRIDADE", r"PERICULOSIDADE",
    r"PLATAFORMA[S]? ELEVATORIA[S]?", r"\bPEMT\b",
    r"LINHA DE VIDA", r"PONTO[S]? DE ANCORAGEM", r"TESTE DE ARRANCAMENTO",
    r"PLANO DE RIGGING", r"PLANO DE ICAMENTO",
    r"PONTE ROLANTE"
]

# ==============================================================================
# 3. REGRAS DE INCLUSÃO ESTRITAS
# ==============================================================================
REGRAS_INCLUSAO = {
    "1. Laudos, Programas & Gestão SST": [
        r"\bLTCAT\b", r"\bPGR\b", r"\bGRO\b", r"\bPCMSO\b", r"\bPPP\b", r"\bAET\b",
        r"LAUDO.*INSALUBRIDADE", r"LAUDO.*PERICULOSIDADE",
        r"ADICIONAL DE INSALUBRIDADE", r"ADICIONAL DE PERICULOSIDADE",
        r"ANALISE ERGONOMICA", r"LAUDO ERGONOMICO",
        r"DOSIMETRIA DE RUIDO", r"AVALIACAO DE RUIDO", r"AVALIACAO AMBIENTAL.*TRABALHO",
        r"HIGIENE OCUPACIONAL",
        r"(ELABORACAO|ATUALIZACAO|REVISAO|GESTAO|ASSESSORIA|CONSULTORIA|PRESTACAO DE SERVICO).*SEGURANCA DO TRABALHO",
        r"(ELABORACAO|ATUALIZACAO|REVISAO|GESTAO|ASSESSORIA|CONSULTORIA|PRESTACAO DE SERVICO).*SAUDE OCUPACIONAL",
        r"ENGENHARIA DE SEGURANCA DO TRABALHO",
        r"SEGURANCA E MEDICINA DO TRABALHO", r"SEGURANCA E SAUDE DO TRABALHO",
        r"\bS-2210\b", r"\bS-2220\b", r"\bS-2240\b",
        r"(SST|SEGURANCA|SAUDE).*(ESOCIAL|E-SOCIAL)"
    ],
    "2. NR-18, Plataforma Elevatória (PEMT/PTA) & Treinamentos Técnicos": [
        r"\bNR[- ]?18\b", r"\bPCMAT\b", r"PGR.*CONSTRUCAO",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO|OPERACAO).*PLATAFORMA[S]? ELEVATORIA[S]?",
        r"\bPEMT\b",
        r"\bPTA\b.*(PLATAFORMA|TRABALHO EM ALTURA|NR[- ]?18|OPERADOR)",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?18",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?35",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?11",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?12",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?10",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?33",
        r"(TREINAMENTO|CAPACITACAO|CURSO|RECICLAGEM|HABILITACAO).*NR[- ]?23",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*TRABALHO EM ALTURA",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*ESPACO CONFINADO",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*EMPILHADEIRA",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*PONTE ROLANTE",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*MUNCK",
        r"(TREINAMENTO|CAPACITACAO|CURSO).*BRIGADA DE INCENDIO",
        r"(LAUDO|INSPECAO|PROJETO|DIMENSIONAMENTO|ART).*ANDAIME[S]?",
        r"(LAUDO|INSPECAO|PROJETO|DIMENSIONAMENTO|ART).*BALANCIM",
        r"(LAUDO|INSPECAO|PROJETO|ART).*GRUA[S]?",
        r"PLANO DE RIGGING", r"PLANO DE ICAMENTO"
    ],
    "3. AVCB / CLCB & Projetos de Incêndio": [
        r"\bAVCB\b", r"\bCLCB\b",
        r"AUTO DE VISTORIA DO CORPO DE BOMBEIROS",
        r"CERTIFICADO DE LICENCA DO CORPO DE BOMBEIROS",
        r"REGULARIZACAO.*CORPO DE BOMBEIROS",
        r"PROJETO TECNICO.*INCENDIO",
        r"(PROJETO|LAUDO|VISTORIA|REGULARIZACAO).*PREVENCAO.*INCENDIO"
    ],
    "4. PMOC & Engenharia Mecânica (Laudos / NR-12 / Ancoragem)": [
        r"(ELABORACAO|IMPLEMENTACAO|ATUALIZACAO|GESTAO|LAUDO|ART|RESPONSABILIDADE TECNICA).*\bPMOC\b",
        r"\bPMOC\b",
        r"PLANO DE MANUTENCAO.*OPERACAO.*CONTROLE",
        r"(ADEQUACAO|LAUDO|INVENTARIO|APRECIACAO DE RISCO|ANALISE DE RISCO|DIAGNOSTICO|INSTALACAO).*NR[- ]?12",
        r"\bNR[- ]?12\b",
        r"(INSPECAO|LAUDO|VISTORIA|PERICIA|ART).*(TALHA ELETRICA|PONTE ROLANTE|EMPILHADEIRA)",
        r"(INSPECAO|LAUDO|VISTORIA|PERICIA|ART).*EQUIPAMENTO[S]? DE ICAMENTO",
        r"(INSPECAO|LAUDO|VISTORIA|PERICIA|ART).*MOVIMENTACAO DE CARGA",
        r"\bNR[- ]?11\b",
        r"(LAUDO|INSPECAO|VISTORIA|PERICIA|DIAGNOSTICO).*MAQUINA[S]? E EQUIPAMENTO[S]?",
        r"(LAUDO|INSPECAO|PERICIA|VISTORIA|PROJETO|ART).*ENGENHARIA MECANICA",
        r"(INSPECAO|LAUDO|PERICIA|VISTORIA|ART).*MECANIC[OA]",
        r"(INSPECAO|LAUDO|TESTE|PROJETO|DIMENSIONAMENTO|INSTALACAO).*LINHA DE VIDA",
        r"(INSPECAO|LAUDO|TESTE|PROJETO|DIMENSIONAMENTO|INSTALACAO).*PONTO[S]? DE ANCORAGEM",
        r"(INSPECAO|LAUDO|TESTE|PROJETO|INSTALACAO).*ANCORAGEM.*NR[- ]?35",
        r"TESTE DE ARRANCAMENTO",
        r"(LAUDO|INSPECAO|VISTORIA).*PLAYGROUND",
        r"(LAUDO|INSPECAO|VISTORIA).*BRINQUEDO[S]?"
    ],
    "5. Projetos & Laudos de Estrutura Metálica": [
        r"(PROJETO|CALCULO|LAUDO|INSPECAO|VISTORIA|PERICIA|DIAGNOSTICO|REFORCO).*ESTRUTURA[S]? METALICA[S]?",
        r"ESTRUTURA[S]? METALICA[S]?.*(PROJETO|CALCULO|LAUDO|INSPECAO|VISTORIA|PERICIA)"
    ]
}

USER_AGENT_PADRAO = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36"


def gerar_id_deterministico(cnpj: str, ano, seq, objeto: str, municipio: str) -> str:
    if cnpj and ano and seq:
        return f"{cnpj}_{ano}_{seq}"
    chave_base = f"{remover_acentos(municipio)}|{remover_acentos(objeto)[:250]}"
    digest = hashlib.sha256(chave_base.encode("utf-8")).hexdigest()[:16]
    return f"PNCP_{digest}"


def validar_regiao(municipio_orgao: str, nome_orgao: str, objeto_texto: str = "") -> tuple[bool, str]:
    mun_clean = remover_acentos(municipio_orgao).strip()
    org_clean = remover_acentos(nome_orgao).strip()
    obj_clean = remover_acentos(objeto_texto).strip()

    if mun_clean:
        for cid in CIDADES_CLEAN:
            if cid == mun_clean or cid in mun_clean:
                return True, cid
        return False, ""

    for cid in CIDADES_CLEAN:
        if cid in org_clean:
            return True, cid

    texto_org_obj = f"{org_clean} {obj_clean}"
    if any(re.search(padrao, texto_org_obj, re.IGNORECASE) for padrao in ORGAOS_ESTRATEGICOS_REGIAO):
        for cid in CIDADES_CLEAN:
            if cid in texto_org_obj:
                return True, cid
        if any(sigla in org_clean for sigla in ["DCTA", "ITA", "INPE", "CEMADEN", "IEAV", "IAE", "IFI"]):
            return True, "SAO JOSE DOS CAMPOS"

    return False, ""


def classificar_objeto(objeto_texto: str) -> tuple[bool, str]:
    obj_clean = remover_acentos(objeto_texto).strip()
    if not obj_clean:
        return False, ""

    # 1. Bloqueio absoluto, com excecao estreita abaixo p/ extintor/recarga/hidrante/mangueira com AVCB/CLCB/brigada/PPCI/treinamento incendio (barra venda de extintor/equipamento de incêndio e clínica própria)
    for bloqueio in BLOQUEIO_ABSOLUTO_INFRA_E_MATERIAL:
        if re.search(bloqueio, obj_clean, re.IGNORECASE) and not (bloqueio in BLOQUEIO_CONDICIONAL_MATERIAL_INCENDIO and _tem_contexto_avcb_brigada(obj_clean)):
            return False, ""

    tem_excecao_seguranca = any(
        re.search(exc, obj_clean, re.IGNORECASE) for exc in EXCECOES_OBRA_SEGURANCA
    )

    if not tem_excecao_seguranca:
        for termo_compra in TERMOS_PROIBIDOS_COMPRA:
            if re.search(termo_compra, obj_clean, re.IGNORECASE):
                return False, ""

    for termo_proibido in TERMOS_PROIBIDOS_OBRA_E_BRACAL:
        if re.search(termo_proibido, obj_clean, re.IGNORECASE):
            if tem_excecao_seguranca and not any(
                k in obj_clean for k in ["TUBULACAO", "ESCAVACAO", "NR-13", "NR 13", "CALDEIRA", "POSTO DE TRABALHO"]
            ):
                continue
            return False, ""

    for categoria, padroes in REGRAS_INCLUSAO.items():
        for padrao in padroes:
            if re.search(padrao, obj_clean, re.IGNORECASE):
                return True, categoria

    return False, ""


def _parse_data_segura(data_str: str):
    if not data_str:
        return None
    try:
        dt = datetime.fromisoformat(str(data_str).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone(timedelta(hours=-3)))
        return dt
    except Exception:
        return None


def edital_esta_aberto(edital: dict) -> tuple[bool, str]:
    mod_id = edital.get("modalidadeId") or edital.get("codigoModalidadeContratacao")
    if mod_id is not None:
        try:
            if int(mod_id) in [9, 10, 11, 12]:
                return False, ""
        except (ValueError, TypeError):
            pass

    if mod_id is not None and str(mod_id) == "8":
        if edital.get("dispensaComDisputa") is False:
            return False, ""

    situacao_id = edital.get("situacaoCompraId")
    if situacao_id is not None:
        try:
            if int(situacao_id) != 1:
                return False, ""
        except (ValueError, TypeError):
            pass

    situacao_nome = remover_acentos(str(edital.get("situacaoCompraNome") or edital.get("status") or ""))
    termos_encerrados = [
        "CONCLUIDA", "CONCLUIDO", "HOMOLOGADA", "HOMOLOGADO",
        "ANULADA", "ANULADO", "REVOGADA", "REVOGADO",
        "ENCERRADA", "ENCERRADO", "CANCELADA", "CANCELADO",
        "SUSPENSA", "SUSPENSO", "DESERTA", "FRACASSADA", "ADJUDICADA"
    ]
    if any(termo in situacao_nome for termo in termos_encerrados):
        return False, ""

    agora = datetime.now(timezone(timedelta(hours=-3)))

    dt_fim_prop = _parse_data_segura(
        edital.get("dataFimRecebimentoProposta") or edital.get("dataEncerramentoProposta")
    )
    dt_abertura = _parse_data_segura(edital.get("dataAberturaProposta"))

    # Trava estrita: para Dispensa (mod 8), exige data de encerramento de proposta futura
    if mod_id is not None and str(mod_id) == "8":
        if not dt_fim_prop or dt_fim_prop <= (agora + timedelta(minutes=15)):
            return False, ""
        return True, dt_fim_prop.isoformat()

    if dt_fim_prop:
        if dt_fim_prop <= (agora + timedelta(minutes=15)):
            return False, ""
        return True, dt_fim_prop.isoformat()

    if dt_abertura:
        if dt_abertura <= (agora + timedelta(minutes=15)):
            return False, ""
        return True, dt_abertura.isoformat()

    dt_pub = _parse_data_segura(edital.get("dataPublicacaoPncp") or edital.get("dataInclusao"))
    if dt_pub and (agora - dt_pub).days <= 25:
        return True, ""

    return False, ""


def carregar_historico_e_ids() -> tuple[list[dict], set[str]]:
    historico = []
    ids_conhecidos = carregar_ids_cancelados()

    if ARQUIVO_DESCARTADOS.exists():
        try:
            ids_conhecidos.update(json.loads(ARQUIVO_DESCARTADOS.read_text(encoding="utf-8")))
        except Exception:
            pass

    if ARQUIVO_JSON.exists():
        try:
            historico = json.loads(ARQUIVO_JSON.read_text(encoding="utf-8"))
            for item in historico:
                if item.get("id"):
                    ids_conhecidos.add(item["id"])
        except Exception:
            historico = []

    return historico, ids_conhecidos


def faxinar_base_json() -> int:
    ids_descartados = carregar_ids_cancelados()
    if ARQUIVO_DESCARTADOS.exists():
        try:
            ids_descartados.update(json.loads(ARQUIVO_DESCARTADOS.read_text(encoding="utf-8")))
        except Exception:
            pass

    historico = []
    if ARQUIVO_JSON.exists():
        try:
            historico = json.loads(ARQUIVO_JSON.read_text(encoding="utf-8"))
        except Exception:
            historico = []

    agora = datetime.now(timezone(timedelta(hours=-3)))
    lista_limpa = []
    ids_vistos = set()

    for item in historico:
        id_lic = item.get("id")
        if not id_lic or id_lic in ids_descartados or id_lic in ids_vistos:
            continue

        if str(id_lic).startswith("QD_"):
            dt_cap = _parse_data_segura(item.get("data_captura") or "")
            if dt_cap and (agora - dt_cap).days <= 15:
                ids_vistos.add(id_lic)
                lista_limpa.append(item)
            continue

        # v8: aceita campos legados (objeto/cidade/orgao) e novos (titulo/municipio/orgao_nome)
        _obj = item.get("objeto") or item.get("titulo", "")
        _cid = item.get("cidade") or item.get("municipio", "")
        _org = item.get("orgao") or item.get("orgao_nome", "")
        valido, categoria = classificar_objeto(_obj)
        eh_regiao, _ = validar_regiao(_cid, _org, _obj)
        if not (valido and eh_regiao):
            continue

        dt_fim = _parse_data_segura(item.get("data_fim") or item.get("data_sessao") or "")
        if dt_fim:
            if dt_fim <= (agora + timedelta(minutes=15)):
                continue
        else:
            dt_cap = _parse_data_segura(item.get("data_captura") or "")
            if not dt_cap or (agora - dt_cap).days > 10:
                continue

        item["categoria"] = categoria
        ids_vistos.add(id_lic)
        lista_limpa.append(item)

    ARQUIVO_JSON.write_text(
        json.dumps(lista_limpa, ensure_ascii=False, indent=4),
        encoding="utf-8",
    )
    return len(lista_limpa)


def enviar_planilha(orgao: str, valor: float, objeto: str, link: str):
    if DRY_RUN or not URL_PLANILHA_TM:
        return  # v8: sem URL configurada (ou dry-run) não dispara nada
    try:
        SESSAO_HTTP.get(
            URL_PLANILHA_TM,
            params={
                "tipo": "sheet", "orgao": orgao, "valor": str(valor),
                "objeto": objeto, "escopo": objeto, "pncp": link
            },
            timeout=4.0
        )
    except Exception:
        pass


def enviar_telegram(mensagem: str):
    if DRY_RUN or not TELEGRAM_TOKEN or not TELEGRAM_CHAT_ID:
        return  # v8: sem credencial configurada (ou dry-run) não dispara nada
    if not TELEGRAM_TOKEN:
        return
    try:
        SESSAO_HTTP.post(
            f"https://api.telegram.org/bot{TELEGRAM_TOKEN}/sendMessage",
            json={"chat_id": TELEGRAM_CHAT_ID, "text": mensagem, "parse_mode": "Markdown"},
            timeout=4.0
        )
    except Exception:
        pass


def fazer_requisicao_humana(url: str, params=None, max_tentativas: int = 4, timeout_req: float = 20.0):
    usar_verify = True
    for tentativa in range(1, max_tentativas + 1):
        headers = {
            "User-Agent": USER_AGENT_PADRAO,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
            "Connection": "keep-alive",
        }
        try:
            resp = SESSAO_HTTP.get(url, params=params, headers=headers, timeout=timeout_req, verify=usar_verify)
            if resp.status_code in [200, 204]:
                return resp
            elif resp.status_code == 429:
                tempo_espera = (12.0 * tentativa) + random.uniform(2.0, 5.0)
                print(f"   ⏳ [Anti-429] Pausa de {tempo_espera:.1f}s (tentativa {tentativa}/{max_tentativas})...", flush=True)
                time.sleep(tempo_espera)
            else:
                print(f"   ⚠️ HTTP {resp.status_code} em {url}", flush=True)
                break
        except requests.exceptions.SSLError:
            usar_verify = False
            if tentativa < max_tentativas:
                time.sleep(1.5)
        except Exception:
            if tentativa < max_tentativas:
                time.sleep(random.uniform(2.0, 4.0))
    return None



def detectar_risco_tr(objeto_texto: str) -> list:
    """v8: devolve a lista de riscos de TR encontrados no objeto (vazia = sem sinal)."""
    obj_clean = remover_acentos(objeto_texto or "")
    riscos = []
    riscos = (["Extintor/recarga/hidrante/mangueira junto a AVCB/CLCB/brigada/PPCI - revisar TR"] if _tem_material_incendio(obj_clean) and _tem_contexto_avcb_brigada(obj_clean) else []) + [rotulo for padrao, rotulo in PADROES_REVISAR_TR
        if re.search(padrao, obj_clean, re.IGNORECASE)]
            # rotulos PADROES_REVISAR_TR acima; material + AVCB/CLCB/brigada/PPCI marca REVISAR_TR
    return riscos


def calcular_pontuacao(cidade_identificada: str, valor_estimado: float,
                       data_limite_iso: str, modalidade: str) -> int:
    """v8: pontuação cockpit — SJC +40, cidade-alvo +30; valor até 50k +20,
    50-100k +15, 100-150k +10; urgência até 3 dias +15, até 7 dias +10,
    até 15 dias +5; modalidade pregão/concorrência/dispensa +10."""
    pontos = 0
    if cidade_identificada == "SAO JOSE DOS CAMPOS":
        pontos += 40
    elif cidade_identificada:
        pontos += 30
    if 0 < valor_estimado <= 50000:
        pontos += 20
    elif valor_estimado <= 100000:
        pontos += 15
    elif valor_estimado <= 150000:
        pontos += 10
    try:
        dt = _parse_data_segura(data_limite_iso or "")
        if dt:
            dias = (dt - datetime.now(timezone(timedelta(hours=-3)))).days
            if dias <= 3:
                pontos += 15
            elif dias <= 7:
                pontos += 10
            elif dias <= 15:
                pontos += 5
    except Exception:
        pass
    if str(modalidade) in ("6", "8", "4", "5", "7"):
        pontos += 10
    return pontos


def classificar_pontuacao(pontos: int, riscos_tr: list) -> str:
    """v8: REVISAR_TR tem prioridade sobre VIÁVEL — nunca viável automático com risco."""
    if riscos_tr:
        return "REVISAR_TR"
    if pontos < 30:
        return "DESCARTADO"
    if pontos < 50:
        return "ANALISAR"
    return "VIAVEL"


def verificar_alerta_tr_pncp(cnpj: str, ano, seq, objeto: str) -> str:
    """Verifica metadados dos anexos no PNCP e adiciona alerta preventivo caso haja risco de clínica própria/material."""
    obj_clean = remover_acentos(objeto)
    avisos = []
    if any(k in obj_clean for k in ["PCMSO", "EXAME", "ASO", "MEDICINA", "SAUDE OCUPACIONAL"]):
        avisos.append("⚠️ Conferir no TR se aceita REDE CREDENCIADA (descartar se exigir 'clínica própria').")
    if any(k in obj_clean for k in ["AVCB", "CLCB", "BOMBEIRO", "INCENDIO"]):
        avisos.append("⚠️ Conferir no TR se é apenas assessoria/ART (descartar se exigir venda/recarga de extintor).")
    # v8 — lições Taboão (42/2026) e Pinhal (227/2026): CAT/INMETRO/hidrostático matam a viabilidade.
    riscos = detectar_risco_tr(objeto)
    if riscos:
        avisos.append("🛑 REVISAR_TR — TR pode exigir: " + "; ".join(riscos) +
                      ". TM NÃO tem CAT. Não entrar sem ler o TR/anexos.")


    if cnpj and ano and seq:
        url_arq = f"{URL_PNCP}/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/arquivos"
        resp = fazer_requisicao_humana(url_arq, max_tentativas=2, timeout_req=8.0)
        if resp and resp.status_code == 200:
            try:
                arquivos = resp.json()
                if isinstance(arquivos, list) and arquivos:
                    titulos = [a.get("titulo") or a.get("nomeArquivo") or "" for a in arquivos[:3]]
                    avisos.append(f"📎 Anexos: {', '.join(t for t in titulos if t)}")
            except Exception:
                pass

    return ("\n" + "\n".join(avisos)) if avisos else ""



# --- v9: filtro anti-falsa-promessa -------------------------------------------
# Só entra no aplicativo o que a TM pode disputar HOJE, sem atestado e sem
# consórcio. O robô baixa os documentos do PNCP e lê o texto antes de publicar.
PADROES_BLOQUEIO_TM = [
    (r"(CAPACIDADE TECNICO-OPERACIONAL|CAPACIDADE OPERACIONAL|APTIDAO DA PROPONENTE|"
     r"ATESTADO\(S\) FORNECIDO\(S\)|ATESTADOS? DE CAPACIDADE|"
     r"ATESTADO\(S\) DE CAPACIDADE|ATESTADOS? DE QUALIFICACAO|"
     r"APRESENTACAO DE ATESTADO|CERTIDOES E/OU ATESTADOS|"
     r"COMPROVACAO DE APTIDAO.{0,140}ATESTADO|"
     r"COMPROVACAO DE CAPACIDADE OPERACIONAL)", "exige atestado de capacidade técnica/operacional"),
    (r"(ALVARA SANITARIO.{0,40}LICITANTE|COPIA DO CNES|CADASTRO NACIONAL DE ESTABELECIMENTO DE SAUDE)",
     "exige alvará sanitário/CNES da empresa"),
    (r"REGISTRO OU INSCRICAO DO LICITANTE NO CONSELHO REGIONAL DE MEDICINA|"
     r"REGISTRO.{0,40}CONSELHO REGIONAL DE MEDICINA \(CRM\)", "exige registro da empresa no CRM"),
    (r"(CREDENCIAMENTO|REGISTRO|CERTIFICACAO).{0,60}INMETRO|INMETRO.{0,60}(CREDENCIAD|REGISTRAD)",
     "exige credenciamento/certificação INMETRO"),
]
PADRAO_SUBCONTRATACAO_PROIBIDA = (
    r"(NAO SERA ADMITIDA A SUBCONTRATACAO|NAO PODERA SUBCONTRATAR|"
    r"VEDADA A SUBCONTRATACAO|SUBCONTRATACAO PROIBIDA)"
)
MODALIDADES_NOMES = {"8": "Dispensa", "6": "Pregão Eletrônico", "4": "Concorrência",
                    "5": "Concurso", "7": "Leilão"}


def _texto_documentos_pncp(cnpj, ano, seq):
    """Baixa até 6 documentos do PNCP e devolve o texto extraído (PDF/ZIP)."""
    import io
    import zipfile
    url_arq = f"{URL_PNCP}/pncp-api/v1/orgaos/{cnpj}/compras/{ano}/{seq}/arquivos"
    resp = fazer_requisicao_humana(url_arq, max_tentativas=2, timeout_req=15.0)
    if not resp or resp.status_code != 200:
        return ""
    try:
        arquivos = resp.json()
    except Exception:
        return ""
    if not isinstance(arquivos, list) or not arquivos:
        return ""
    try:
        from pypdf import PdfReader
    except Exception:
        return ""
    textos = []
    for arq in arquivos[:6]:
        url = arq.get("url") or arq.get("uri") or ""
        if not url:
            continue
        try:
            r = SESSAO_HTTP.get(url, timeout=60)
            if r.status_code != 200 or not r.content:
                continue
            dados = r.content
            if dados[:4] == b"%PDF":
                leitor = PdfReader(io.BytesIO(dados))
                textos.append("\n".join((pg.extract_text() or "") for pg in leitor.pages))
            elif dados[:2] == b"PK":
                with zipfile.ZipFile(io.BytesIO(dados)) as z:
                    for nome in z.namelist():
                        if nome.lower().endswith(".pdf"):
                            leitor = PdfReader(io.BytesIO(z.read(nome)))
                            textos.append("\n".join((pg.extract_text() or "") for pg in leitor.pages))
        except Exception:
            continue
    return "\n".join(textos)


def verificar_documentos_tm(cnpj, ano, seq, objeto):
    """
    Retorna (status, motivos):
    - "bloqueado": documento exige o que a TM não tem hoje (atestado/CRM/INMETRO).
      Não publica: é falsa promessa para a TM.
    - "sem_atestado": documentos lidos e nenhum bloqueio encontrado.
    - "a_conferir": não deu para ler os documentos, ou há ponto que o mentor
      precisa confirmar (ex.: subcontratação proibida em objeto com médico).
    """
    if not (cnpj and ano and seq):
        return "a_conferir", ["sem identificação PNCP para ler os documentos"]
    texto = _texto_documentos_pncp(cnpj, ano, seq)
    if len(texto.strip()) < 500:
        return "a_conferir", ["documentos não lidos automaticamente"]
    t = " ".join(remover_acentos(texto).split())
    motivos = []
    if not TM_TEM_ATESTADO:
        for padrao, rotulo in PADROES_BLOQUEIO_TM:
            if re.search(padrao, t):
                motivos.append(rotulo)
    if motivos:
        return "bloqueado", motivos
    obj = remover_acentos(objeto or "")
    if re.search(PADRAO_SUBCONTRATACAO_PROIBIDA, t) and any(
            k in obj for k in ["PCMSO", "EXAME", "MEDICO", "MEDICINA", "CLINICA", "ASO"]):
        return "a_conferir", ["subcontratação proibida em objeto com médico/exames: confirmar vínculo formal"]
    return "sem_atestado", []


def processar_edital(edital, ids_processados, stop_loss, oportunidades_novas, origem_tag=""):
    aberto, data_limite_iso = edital_esta_aberto(edital)
    if not aberto:
        return

    orgao_info = edital.get("orgaoEntidade", {})
    unidade_info = edital.get("unidadeOrgao", {})
    orgao_nome = str(orgao_info.get("razaoSocial") or edital.get("orgaoRazaoSocial") or "ÓRGÃO PÚBLICO").upper()
    municipio_orgao = str(
        unidade_info.get("municipioNome")
        or orgao_info.get("municipioNome")
        or edital.get("municipioNome")
        or ""
    ).upper()
    objeto = edital.get("objetoCompra") or edital.get("objetoContratacao") or edital.get("objeto") or ""

    eh_da_regiao, cidade_identificada = validar_regiao(municipio_orgao, orgao_nome, objeto)
    if not eh_da_regiao:
        return

    cnpj = re.sub(r"\D", "", str(orgao_info.get("cnpj") or edital.get("cnpjOrgao") or ""))
    ano = edital.get("anoCompra") or edital.get("anoContratacao")
    seq = edital.get("sequencialCompra") or edital.get("sequencialContratacao")

    id_unico = gerar_id_deterministico(cnpj, ano, seq, objeto, cidade_identificada)
    if id_unico in ids_processados:
        return
    ids_processados.add(id_unico)

    valido, categoria = classificar_objeto(objeto)
    if not valido:
        return

    valor_estimado = float(edital.get("valorTotalEstimado") or edital.get("valorEstimado") or 0.0)

    if TETO_MAXIMO_ABSOLUTO > 0 and valor_estimado > TETO_MAXIMO_ABSOLUTO:
        print(f"   ⏭️ Ignorado (acima do teto CAT R$ {TETO_MAXIMO_ABSOLUTO:,.0f}): {orgao_nome[:35]} (R$ {valor_estimado:,.2f})", flush=True)
        return

    if stop_loss and hasattr(stop_loss, "validar_lance") and valor_estimado > 0:
        if not stop_loss.validar_lance(valor_estimado):
            return

    mod_id = str(edital.get("modalidadeId") or edital.get("codigoModalidadeContratacao") or "")
    if mod_id == "8":
        selo_oportunidade = "⚡ DISPENSA ELETRÔNICA (Entrada Rápida / Ideal p/ CAT)"
    elif 0 < valor_estimado <= 80000:
        selo_oportunidade = "🟢 EXCLUSIVO ME/EPP (Até R$ 80k)"
    elif 80000 < valor_estimado <= TETO_MAXIMO_ABSOLUTO:
        selo_oportunidade = "🟡 FAIXA MÉDIA (Verificar Atestado)"
    else:
        selo_oportunidade = "🔵 VALOR SOB CONSULTA (Conferir Edital)"

    link_direto = f"https://pncp.gov.br/app/editais/{cnpj}/{ano}/{seq}" if (cnpj and ano and seq) else "https://pncp.gov.br"
    txt_valor = f"R$ {valor_estimado:,.2f}" if valor_estimado > 0 else "Sob Consulta em Edital"
    alerta_tr = verificar_alerta_tr_pncp(cnpj, ano, seq, objeto)
    # v8: risco de TR (CAT/INMETRO/hidrostático/subcontratação) — nunca VIÁVEL automático.
    riscos_tr = detectar_risco_tr(objeto)
    pontuacao = calcular_pontuacao(cidade_identificada, valor_estimado, data_limite_iso, mod_id)
    classificacao = classificar_pontuacao(pontuacao, riscos_tr)
    if riscos_tr:
        selo_oportunidade = "🛑 REVISAR_TR (CAT/INMETRO/hidrostático?) — ler TR antes de entrar"

    # v9: anti-falsa-promessa — lê os documentos antes de publicar.
    verificacao_tm, verificacao_motivos = verificar_documentos_tm(cnpj, ano, seq, objeto)
    if verificacao_tm == "bloqueado":
        print(f"   🚫 Descartado (falsa promessa p/ TM sem atestado): {orgao_nome[:35]} | {'; '.join(verificacao_motivos)}", flush=True)
        return
    if verificacao_tm == "sem_atestado":
        selo_oportunidade = "✅ SEM ATESTADO (documentos lidos) — " + selo_oportunidade
    else:
        selo_oportunidade = "⏳ A CONFERIR DOCUMENTOS — " + selo_oportunidade

    print(f"   🎯 [{categoria}] ({cidade_identificada}): {orgao_nome[:35]} | {txt_valor} | {selo_oportunidade}", flush=True)

    enviar_planilha(orgao_nome, valor_estimado, f"[{categoria}] [{selo_oportunidade}] {objeto}", link_direto)
    enviar_telegram(
        f"🔥 *OPORTUNIDADE ABERTA — {categoria.upper()}*{origem_tag}\n"
        f"{selo_oportunidade}\n"
        f"📌 *Classificação:* {classificacao} ({pontuacao} pts)\n\n"
        f"🏢 *Órgão:* {orgao_nome}\n"
        f"📍 *Cidade:* {cidade_identificada}\n"
        f"💰 *Valor Estimado:* {txt_valor}\n"
        f"⏳ *Encerramento:* {data_limite_iso[:16] if data_limite_iso else 'Ver prazo no edital'}\n"
        f"📝 *Objeto:* _{objeto[:220]}_{alerta_tr}\n\n"
        f"🔗 [Acessar Edital]({link_direto})"
    )

    oportunidades_novas.append({
        # --- campos legados (v7, mantidos para compatibilidade) ---
        "id": id_unico,
        "categoria": categoria,
        "orgao": orgao_nome,
        "valor": valor_estimado,
        "objeto": objeto,
        "cidade": cidade_identificada,
        "link_edital": link_direto,
        "data_fim": data_limite_iso,
        "data_captura": datetime.now(timezone(timedelta(hours=-3))).isoformat(),
        # --- v8: campos do cockpit (index1.html) ---
        "numero": str(seq or ""),
        "titulo": objeto[:220],
        "valor_estimado": valor_estimado,
        "data_sessao": data_limite_iso,
        "orgao_nome": orgao_nome,
        "uf": "SP",
        "municipio": cidade_identificada,
        "link_pncp": link_direto,
        "classificacao": classificacao,
        "status": "ABERTA",
        "pontuacao": pontuacao,
        "motivo": selo_oportunidade + (" | Riscos TR: " + "; ".join(riscos_tr) if riscos_tr else ""),
        "riscos_tr": riscos_tr,
        "verificacao_tm": verificacao_tm,
        "verificacao_motivos": verificacao_motivos,
        "modalidade_id": mod_id,
        "modalidade_nome": MODALIDADES_NOMES.get(mod_id, "Licitação"),
    })


# ==============================================================================
# 4. ETAPA 1/2: PNCP FATIAMENTO POR JANELA DE DATA (FURA TETO DE 500 SEM 429)
# ==============================================================================
def buscar_pncp_propostas_abertas(ids_processados, stop_loss, oportunidades_novas):
    hoje = datetime.now()
    url = f"{URL_PNCP}/api/consulta/v1/contratacoes/proposta"
    modalidades = MODALIDADES_PNCP  # v8: 8=dispensa, 6=pregão, 4, 5 e 7 (modelo PNCP da TM)

    janelas_dias = [
        ("Curto Prazo (até 5 dias)", 5),
        ("Médio Prazo (até 15 dias)", 15),
        ("Longo Prazo (até 60 dias)", 60),
    ]

    for mod in modalidades:
        janelas = janelas_dias if mod in [8, 6] else [("Geral (até 60 dias)", 60)]
        for nome_janela, dias in janelas:
            dt_fim_busca = (hoje + timedelta(days=dias)).strftime("%Y%m%d")
            print(f"\n🔍 [ETAPA 1/2 - PNCP PROPOSTAS] Mod. {mod} | {nome_janela}...", flush=True)
            pagina = 1
            total_paginas = 1

            while pagina <= total_paginas:
                params = {
                    "dataFinal": dt_fim_busca,
                    "codigoModalidadeContratacao": mod,
                    "uf": "SP",
                    "pagina": pagina,
                    "tamanhoPagina": 50,
                }

                resp = fazer_requisicao_humana(url, params)
                if not resp or resp.status_code == 204:
                    # v8 FALLBACK: se /proposta não devolve nada, tenta /publicacao
                    # (mesma janela, dataInicial/dataFinal em AAAAMMDD).
                    url_pub = f"{URL_PNCP}/api/consulta/v1/contratacoes/publicacao"
                    params_pub = {
                        "dataInicial": datetime.now().strftime("%Y%m%d"),
                        "dataFinal": dt_fim_busca,
                        "codigoModalidadeContratacao": mod,
                        "uf": "SP",
                        "pagina": pagina,
                        "tamanhoPagina": 50,
                    }
                    resp = fazer_requisicao_humana(url_pub, params=params_pub)
                    if not resp or resp.status_code == 204:
                        break

                dados = resp.json()
                lista = dados.get("data", []) if isinstance(dados, dict) else []
                if isinstance(dados, dict) and "totalPaginas" in dados:
                    total_paginas = int(dados.get("totalPaginas") or 1)
                if not lista:
                    break

                print(f"   ↳ Mod. {mod} [{nome_janela}] (Pág. {pagina}/{total_paginas}): {len(lista)} editais...", flush=True)
                for edital in lista:
                    processar_edital(edital, ids_processados, stop_loss, oportunidades_novas, " [PNCP]")

                pagina += 1
                time.sleep(random.uniform(1.0, 1.8))


# ==============================================================================
# 5. ETAPA 2/2: QUERIDO DIÁRIO (DIÁRIOS OFICIAIS MUNICIPAIS — 15 DIAS)
# ==============================================================================
def buscar_querido_diario(ids_processados, oportunidades_novas):
    print("\n📰 [ETAPA 2/2 - QUERIDO DIÁRIO] Varrendo Diários Oficiais Municipais (15 dias)...", flush=True)
    hoje = datetime.now()
    dt_inicio = (hoje - timedelta(days=15)).strftime("%Y-%m-%d")
    dt_fim = hoje.strftime("%Y-%m-%d")

    codigos_ibge = list(MUNICIPIOS_IBGE.values())

    for query_str in QUERIES_DIARIO_OFICIAL:
        params = [
            ("published_since", dt_inicio),
            ("published_until", dt_fim),
            ("querystring", query_str),
            ("excerpt_size", 350),
            ("number_of_excerpts", 1),
            ("size", 30)
        ]
        for ibge in codigos_ibge:
            params.append(("territory_ids", ibge))

        resp = fazer_requisicao_humana(URL_QUERIDO_DIARIO, params=params)
        if not resp or resp.status_code != 200:
            continue

        dados = resp.json()
        gazettes = dados.get("gazettes", [])

        for doc in gazettes:
            cidade = remover_acentos(doc.get("territory_name", "MUNICÍPIO SP"))
            data_pub = doc.get("date", "")
            url_pdf = doc.get("url", "")
            trechos = doc.get("excerpts", [])
            trecho_limpo = re.sub(r"<[^>]+>", "", trechos[0]).strip() if trechos else ""

            trecho_upper = remover_acentos(trecho_limpo)
            if any(ruido in trecho_upper for ruido in ["APOSENTADORIA", "EXONERACAO", "LICENCA PREMIO", "AUTO DE INFRACAO"]):
                continue

            if not any(ctx in trecho_upper for ctx in ["PREGAO", "DISPENSA", "LICITACAO", "EDITAL", "CONTRATACAO", "TOMADA DE PRECOS", "CONCORRENCIA", "COTACAO"]):
                continue

            hash_id = hashlib.sha256(f"QD|{cidade}|{data_pub}|{trecho_upper[:120]}".encode()).hexdigest()[:16]
            id_unico = f"QD_{hash_id}"

            if id_unico in ids_processados:
                continue
            ids_processados.add(id_unico)

            print(f"   🎯 [DIÁRIO OFICIAL] ({cidade} - {data_pub}): {trecho_limpo[:80]}...", flush=True)

            enviar_planilha(f"DIÁRIO OFICIAL - {cidade}", 0.0, f"[DIÁRIO OFICIAL] {trecho_limpo[:250]}", url_pdf)
            enviar_telegram(
                f"📰 *ALERTA DIÁRIO OFICIAL — {cidade}*\n\n"
                f"📅 *Publicado em:* {data_pub}\n"
                f"🔍 *Busca:* `{query_str}`\n"
                f"📝 *Trecho:* _{trecho_limpo[:300]}..._\n\n"
                f"🔗 [Abrir PDF do Diário Oficial]({url_pdf})"
            )

            oportunidades_novas.append({
                "id": id_unico,
                "categoria": "Diário Oficial (Querido Diário)",
                "orgao": f"PREFEITURA / DIÁRIO DE {cidade}",
                "valor": 0.0,
                "objeto": trecho_limpo[:400],
                "cidade": cidade,
                "link_edital": url_pdf,
                "data_fim": "",
                "data_captura": datetime.now(timezone(timedelta(hours=-3))).isoformat(),
                "numero": "",
                "titulo": trecho_limpo[:220],
                "valor_estimado": 0.0,
                "data_sessao": "",
                "orgao_nome": f"PREFEITURA / DIÁRIO DE {cidade}",
                "uf": "SP",
                "municipio": cidade,
                "link_pncp": url_pdf,
                "classificacao": "ANALISAR",
                "status": "ABERTA",
                "pontuacao": 30,
                "motivo": "Diário Oficial — conferir edital no PDF",
                "riscos_tr": [],
            })

        time.sleep(random.uniform(1.0, 1.8))


# ==============================================================================
# EXECUÇÃO PRINCIPAL
# ==============================================================================
def executar():
    print("==================================================================")
    print("🚀 MINERADOR TM ENGENHARIA (PENTE-FINO): PNCP & BEC/SP + QUERIDO DIÁRIO")
    print("==================================================================")

    stop_loss = StopLossManager() if StopLossManager else None
    oportunidades_novas = []
    historico_existente, ids_processados = carregar_historico_e_ids()

    print(f"📂 Histórico carregado: {len(ids_processados)} editais já conhecidos (sem alertas duplicados).")

    buscar_pncp_propostas_abertas(ids_processados, stop_loss, oportunidades_novas)
    buscar_querido_diario(ids_processados, oportunidades_novas)

    mapa_licitacoes = {item["id"]: item for item in historico_existente if item.get("id")}
    for op in oportunidades_novas:
        mapa_licitacoes[op["id"]] = op

    ARQUIVO_JSON.write_text(
        json.dumps(list(mapa_licitacoes.values()), ensure_ascii=False, indent=4),
        encoding="utf-8",
    )

    total_limpo = faxinar_base_json()

    print("\n==================================================================")
    print("✅ PROCESSAMENTO CONCLUÍDO!")
    print(f"📌 Novas Oportunidades Encontradas Hoje: {len(oportunidades_novas)}")
    print(f"🏆 Total de Oportunidades Ativas no Cockpit: {total_limpo}")
    print("==================================================================")


if __name__ == "__main__":
    executar()
