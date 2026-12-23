"""Agrega SQLs dos notebooks; não executa o SQL nem publica arquivos."""
from pathlib import Path
import argparse

BASE = Path(__file__).resolve().parent


def agregar(usuario_id):
    if usuario_id <= 0:
        raise ValueError('Informe um ID de usuário positivo e existente no banco.')
    arquivos = sorted((BASE / 'inserts').glob('*.sql'))
    if not arquivos:
        raise FileNotFoundError('Execute os notebooks para gerar os INSERTs.')
    partes = ['-- Gerado automaticamente. Executar antes do upload pelo Portal de Dados.',
              'BEGIN;', 'SET LOCAL SEARCH_PATH TO SCPORTALDADOS;',
              'SET LOCAL standard_conforming_strings = on;',
              f"SET LOCAL portal.catalogo_usuario_id = '{usuario_id}';"]
    for arquivo in arquivos:
        texto = arquivo.read_text(encoding='utf-8-sig').strip()
        if not texto:
            raise ValueError(f'Script vazio: {arquivo.name}')
        partes.extend([f'-- ===== {arquivo.name} =====', texto])
    partes.append('COMMIT;')
    destino = BASE / 'catalogo_dados.sql'
    tmp = destino.with_suffix('.tmp')
    tmp.write_text('\n\n'.join(partes) + '\n', encoding='utf-8')
    tmp.replace(destino)
    return destino


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--usuario-id', required=True, type=int)
    print(agregar(parser.parse_args().usuario_id))
