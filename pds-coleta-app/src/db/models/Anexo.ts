import { Modelo, definirCampos } from '../colecao';
import type Propriedade from './Propriedade';

export type CategoriaAnexo = 'foto' | 'documento' | 'planilha';

/** Campos gravados (os getters e setters são criados por definirCampos, abaixo). */
interface Anexo {
  propriedadeId: string;
  serverId?: string;
  nomeArquivo: string;
  uriLocal: string;
  uriThumb?: string;
  mime: string;
  extensao: string;
  tamanhoBytes: number;
  hash?: string;
  categoria: CategoriaAnexo;
  estadoSync: 'pendente' | 'sincronizado' | 'erro';
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

class Anexo extends Modelo {
  static table = 'anexos';

  get tamanhoLegivel() {
    const kb = (this.tamanhoBytes ?? 0) / 1024;
    return kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`;
  }

  async marcarRemovido() {
    await this.update((a) => { a.deletedAt = new Date(); });
  }
}

definirCampos(Anexo, {
  propriedadeId: ['propriedade_id', 'texto'],
  serverId: ['server_id', 'texto'],
  nomeArquivo: ['nome_arquivo', 'texto'],
  uriLocal: ['uri_local', 'texto'],
  uriThumb: ['uri_thumb', 'texto'],
  mime: ['mime', 'texto'],
  extensao: ['extensao', 'texto'],
  tamanhoBytes: ['tamanho_bytes', 'numero'],
  hash: ['hash', 'texto'],
  categoria: ['categoria', 'texto'],
  estadoSync: ['sync_status', 'texto'],
  createdAt: ['created_at', 'data'],
  updatedAt: ['updated_at', 'data'],
  deletedAt: ['deleted_at', 'data'],
});

export type { Propriedade };

export default Anexo;
