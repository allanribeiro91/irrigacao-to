import { Modelo, definirCampos } from '../colecao';

export type StatusFila = 'pendente' | 'processando' | 'erro' | 'concluido';

/** Campos gravados (os getters e setters são criados por definirCampos, abaixo). */
interface FilaSync {
  entidade: 'propriedade' | 'anexo';
  registroId: string;
  operacao: 'create' | 'update' | 'delete' | 'upload';
  payload?: string;
  status: StatusFila;
  tentativas: number;
  proximaTentativaEm: number;
  ultimoErro?: string;
  prioridade: number;
  createdAt: Date;
  updatedAt: Date;
}

class FilaSync extends Modelo {
  static table = 'fila_sync';

}

definirCampos(FilaSync, {
  entidade: ['entidade', 'texto'],
  registroId: ['registro_id', 'texto'],
  operacao: ['operacao', 'texto'],
  payload: ['payload', 'texto'],
  status: ['status', 'texto'],
  tentativas: ['tentativas', 'numero'],
  proximaTentativaEm: ['proxima_tentativa_em', 'numero'],
  ultimoErro: ['ultimo_erro', 'texto'],
  prioridade: ['prioridade', 'numero'],
  createdAt: ['created_at', 'data'],
  updatedAt: ['updated_at', 'data'],
});

export default FilaSync;
