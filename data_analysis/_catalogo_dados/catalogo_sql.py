"""Gera SQL do catálogo de conjuntos tratados. Não conecta ao banco ou RustFS."""
from pathlib import Path
from datetime import date, datetime
import hashlib
import json
import re

IDENT = re.compile(r'^[a-z0-9]+(_[a-z0-9]+)*$')
USUARIO = "current_setting('portal.catalogo_usuario_id')::bigint"
CATALOGO_CAMPOS = set('CO_IDENTIFICADOR NO_CONJUNTO_DADO DS_DESCRICAO CO_TP_DADO CO_TEMA NO_FONTE DS_ORIGEM DS_IDENTIFICADOR_ORIGEM DS_URL_FONTE DS_URL_ACESSO DS_LICENCA CO_PERIODICIDADE DT_ULTIMA_BUSCA DT_ATUALIZACAO_FONTE DT_REFERENCIA_INICIO DT_REFERENCIA_FIM DS_ABRANGENCIA_TERRITORIAL DS_GRANULARIDADE DS_LIMITACOES DT_TRATAMENTO DS_METADADOS DS_OBSERVACOES'.split())
ARQUIVO_CAMPOS = set('CO_IDENTIFICADOR CO_TP_ARQUIVO NO_ARQUIVO DS_DESCRICAO NO_FORMATO NO_BUCKET DS_OBJECT_KEY NU_TAMANHO_BYTES DS_CONTENT_TYPE DS_CHECKSUM DT_UPLOAD NU_REGISTROS NU_COLUNAS DS_METADADOS NU_ORDEM DS_OBSERVACOES'.split())


def literal(valor):
    if valor is None:
        return 'NULL'
    if isinstance(valor, bool):
        return 'TRUE' if valor else 'FALSE'
    if isinstance(valor, int):
        return str(valor)
    if isinstance(valor, (dict, list)):
        return literal(json.dumps(valor, ensure_ascii=False, allow_nan=False)) + '::jsonb'
    if isinstance(valor, (datetime, date)):
        valor = valor.isoformat()
    if not isinstance(valor, str) or '\x00' in valor:
        raise ValueError(f'Valor SQL não suportado: {valor!r}')
    return "'" + valor.replace("'", "''") + "'"


def validar_identificador(valor):
    if not isinstance(valor, str) or len(valor) > 100 or not IDENT.fullmatch(valor):
        raise ValueError(f'Identificador inválido: {valor!r}')


def identificar_parquet(caminho, *, identificador, tipo, descricao,
                         ordem=0, metadados=None):
    """Inspeciona o Parquet real, sem definir localização no storage."""
    import pyarrow.parquet as pq
    caminho = Path(caminho)
    validar_identificador(identificador)
    if tipo not in (34, 35, 36, 37, 38) or ordem < 0:
        raise ValueError('Tipo de arquivo ou ordem inválidos.')
    if caminho.suffix.lower() != '.parquet' or len(caminho.name) > 255:
        raise ValueError('Esperado arquivo Parquet válido.')
    sha = hashlib.sha256()
    tamanho = 0
    with caminho.open('rb') as f:
        while bloco := f.read(1024 * 1024):
            sha.update(bloco)
            tamanho += len(bloco)
    parquet = pq.ParquetFile(caminho)
    schema = parquet.schema_arrow
    checksum = sha.hexdigest()
    return dict(CO_IDENTIFICADOR=identificador, CO_TP_ARQUIVO=tipo,
                NO_ARQUIVO=caminho.name, DS_DESCRICAO=descricao, NO_FORMATO='parquet',
                NO_BUCKET=None, DS_OBJECT_KEY=None,
                NU_TAMANHO_BYTES=tamanho, DS_CONTENT_TYPE='application/vnd.apache.parquet',
                DS_CHECKSUM=checksum, DT_UPLOAD=None, NU_REGISTROS=parquet.metadata.num_rows,
                NU_COLUNAS=len(schema), NU_ORDEM=ordem, DS_OBSERVACOES=None,
                DS_METADADOS={**(metadados or {}), 'colunas': [dict(nome=f.name, tipo=str(f.type)) for f in schema]})


def upsert(tabela, dados, conflito, *, extras=None, atualizacoes=None, condicao=None):
    valores = {k: literal(v) for k, v in dados.items()}
    valores.update(extras or {})
    valores.update(CO_USUARIO_REGISTRO=USUARIO, CO_USUARIO_ATUALIZACAO=USUARIO)
    updates = [f'{k} = EXCLUDED.{k}' for k in dados if k not in conflito and k not in (atualizacoes or {})]
    updates += [f'{k} = {v}' for k,v in (atualizacoes or {}).items()]
    updates += ['DT_ATUALIZACAO = CURRENT_TIMESTAMP', 'CO_USUARIO_ATUALIZACAO = EXCLUDED.CO_USUARIO_ATUALIZACAO']
    return (f'INSERT INTO {tabela} (\n    ' + ',\n    '.join(valores) + '\n) VALUES (\n    '
            + ',\n    '.join(valores.values()) + '\n)\nON CONFLICT (' + ', '.join(conflito)
            + ') DO UPDATE SET\n    ' + ',\n    '.join(updates) + (f'\nWHERE {condicao}' if condicao else '') + ';')


def gerar_insert(destino, conjuntos):
    """conjuntos: lista de (metadados do conjunto, lista de metadados de arquivos)."""
    destino = Path(destino)
    partes = ['-- Fragmento gerado automaticamente; executar via agregar_inserts.py.',
              '-- Cadastrar metadados antes do upload pelo Portal de Dados.']
    vistos = set()
    for dados, arquivos in conjuntos:
        if set(dados) - CATALOGO_CAMPOS:
            raise ValueError('Campos desconhecidos no catálogo.')
        ident = dados['CO_IDENTIFICADOR']
        validar_identificador(ident)
        if ident in vistos or not arquivos:
            raise ValueError('Conjunto duplicado ou sem arquivos.')
        vistos.add(ident)
        partes.append(upsert('TB_CATALOGO', dados, ['CO_IDENTIFICADOR']))
        ids = set()
        for arquivo in arquivos:
            if set(arquivo) - ARQUIVO_CAMPOS:
                raise ValueError('Campos desconhecidos no arquivo.')
            aid = arquivo['CO_IDENTIFICADOR']
            validar_identificador(aid)
            if aid in ids:
                raise ValueError('Arquivo duplicado no conjunto.')
            ids.add(aid)
            if any(arquivo.get(c) is not None for c in ('NO_BUCKET', 'DS_OBJECT_KEY', 'DT_UPLOAD')):
                raise ValueError('O notebook não pode definir referências de armazenamento.')
            arquivo = {**arquivo, 'NO_BUCKET': None, 'DS_OBJECT_KEY': None, 'DT_UPLOAD': None}
            # Bloqueia a alteração de conteúdo publicado: a transação inteira é revertida.
            # A verificação ocorre após o UPSERT, com o registro bloqueado pela operação.
            tabela = 'TB_CATALOGO_ARQUIVO'
            mesmos_dados = ' AND '.join(
                f'{tabela}.{c} IS NOT DISTINCT FROM EXCLUDED.{c}'
                for c in ('DS_CHECKSUM', 'NU_TAMANHO_BYTES', 'NO_ARQUIVO', 'NO_FORMATO', 'DS_CONTENT_TYPE')
            )
            partes.append(upsert(tabela, arquivo, ['CO_CATALOGO', 'CO_IDENTIFICADOR'],
                extras={'CO_CATALOGO': f'(SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = {literal(ident)})'},
                atualizacoes={c: f'{tabela}.{c}' for c in ('NO_BUCKET', 'DS_OBJECT_KEY', 'DT_UPLOAD')},
                condicao=f'{tabela}.DT_UPLOAD IS NULL OR ({mesmos_dados})'))
            divergencia = ' OR '.join(
                f'a.{c} IS DISTINCT FROM {literal(arquivo[c])}'
                for c in ('DS_CHECKSUM', 'NU_TAMANHO_BYTES', 'NO_ARQUIVO', 'NO_FORMATO', 'DS_CONTENT_TYPE')
            )
            partes.append(f"""DO $catalogo$
BEGIN
    IF EXISTS (
        SELECT 1 FROM TB_CATALOGO_ARQUIVO a
        JOIN TB_CATALOGO c ON c.CO_SEQ_CATALOGO = a.CO_CATALOGO
        WHERE c.CO_IDENTIFICADOR = {literal(ident)}
          AND a.CO_IDENTIFICADOR = {literal(aid)}
          AND a.DT_UPLOAD IS NOT NULL
          AND ({divergencia})
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', {literal(ident)}, {literal(aid)};
    END IF;
END;
$catalogo$;""")
    destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix('.tmp')
    tmp.write_text('\n\n'.join(partes) + '\n', encoding='utf-8')
    tmp.replace(destino)
    return destino

