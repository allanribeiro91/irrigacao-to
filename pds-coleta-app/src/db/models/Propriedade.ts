import { Modelo, Q, definirCampos, type Consulta } from '../colecao';
import type Anexo from './Anexo';

export type EstadoSync = 'pendente' | 'sincronizado' | 'erro';

/** Uma coleta feita no aparelho (o nome vem da primeira versão do app, de cadastro de propriedades). */
/** Campos gravados (os getters e setters são criados por definirCampos, abaixo). */
interface Propriedade {
  serverId?: string;
  nome: string;
  municipio: string;
  uf: string;
  car?: string;
  proprietarioNome: string;
  proprietarioDoc: string;
  proprietarioTelefone?: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  precisaoM?: number;
  gpsCapturadoEm?: Date;
  areaTotalHa?: number;
  areaProdutivaHa?: number;
  tipoUsoSolo?: string;
  culturasRaw?: string;
  irrigacao: boolean;
  numTrabalhadores?: number;
  possuiReservaLegal: boolean;
  destinoResiduos?: string;
  fonteAgua?: string;
  observacoes?: string;
  status: 'rascunho' | 'completo';
  estadoSync: EstadoSync;
  etapaAtual: number;
  coletorId: string;
  createdAt: Date;
  updatedAt: Date;
  serverUpdatedAt?: Date;
  deletedAt?: Date;
  formularioCodigo?: string;
  formularioVersao?: number;
  payloadJson?: string;
  tituloExibicao?: string;
}

class Propriedade extends Modelo {
  static table = 'propriedades';

  get culturas(): string[] {
    try { return this.culturasRaw ? JSON.parse(this.culturasRaw) : []; } catch { return []; }
  }

  get payload(): Record<string, unknown> {
    try { return this.payloadJson ? JSON.parse(this.payloadJson) : {}; } catch { return {}; }
  }

  get tituloLista() {
    return this.tituloExibicao || this.nome || 'Coleta sem título';
  }

  get temGps() { return this.latitude != null && this.longitude != null; }

  /** Anexos desta coleta que não foram removidos. */
  get anexosAtivos(): Consulta<Anexo> {
    // Import tardio: evita ciclo entre os arquivos de modelo e o índice do banco.
    const { anexosCollection } = require('../index') as typeof import('../index');
    return anexosCollection.query(Q.where('propriedade_id', this.id), Q.where('deleted_at', Q.eq(null)));
  }

  async marcarSincronizada(serverId: string, serverUpdatedAt: number) {
    await this.update((p) => {
      p.serverId = serverId;
      p.estadoSync = 'sincronizado';
      p._raw.server_updated_at = serverUpdatedAt;
    });
  }
}

definirCampos(Propriedade, {
  serverId: ['server_id', 'texto'],
  nome: ['nome', 'texto'],
  municipio: ['municipio', 'texto'],
  uf: ['uf', 'texto'],
  car: ['car', 'texto'],
  proprietarioNome: ['proprietario_nome', 'texto'],
  proprietarioDoc: ['proprietario_doc', 'texto'],
  proprietarioTelefone: ['proprietario_telefone', 'texto'],
  latitude: ['latitude', 'numero'],
  longitude: ['longitude', 'numero'],
  altitude: ['altitude', 'numero'],
  precisaoM: ['precisao_m', 'numero'],
  gpsCapturadoEm: ['gps_capturado_em', 'data'],
  areaTotalHa: ['area_total_ha', 'numero'],
  areaProdutivaHa: ['area_produtiva_ha', 'numero'],
  tipoUsoSolo: ['tipo_uso_solo', 'texto'],
  culturasRaw: ['culturas', 'texto'],
  irrigacao: ['irrigacao', 'booleano'],
  numTrabalhadores: ['num_trabalhadores', 'numero'],
  possuiReservaLegal: ['possui_reserva_legal', 'booleano'],
  destinoResiduos: ['destino_residuos', 'texto'],
  fonteAgua: ['fonte_agua', 'texto'],
  observacoes: ['observacoes', 'texto'],
  status: ['status', 'texto'],
  estadoSync: ['sync_status', 'texto'],
  etapaAtual: ['etapa_atual', 'numero'],
  coletorId: ['coletor_id', 'texto'],
  createdAt: ['created_at', 'data'],
  updatedAt: ['updated_at', 'data'],
  serverUpdatedAt: ['server_updated_at', 'data'],
  deletedAt: ['deleted_at', 'data'],
  formularioCodigo: ['formulario_codigo', 'texto'],
  formularioVersao: ['formulario_versao', 'numero'],
  payloadJson: ['payload_json', 'texto'],
  tituloExibicao: ['titulo_exibicao', 'texto'],
});

export default Propriedade;
