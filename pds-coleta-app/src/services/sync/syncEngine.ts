import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { Q, database, propriedadesCollection, anexosCollection, FilaSync } from '@/db';
import { api, ErroRede, ErroServidor, ErroAuth, type ResultadoRegistro } from '@/services/api';
import { propriedadeParaRegistro, tipoMidia } from '@/services/coletaMapper';
import { sincronizarCatalogo } from '@/services/formCatalog';
import { prefs, secure } from '@/storage/prefs';
import { proximosJobs, marcarProcessando, marcarConcluido, marcarErro, enfileirar } from './queue';
import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';

type Ouvinte = (estado: EstadoSync) => void;

/** Mensagem do registro recusado, com os campos reprovados pelo servidor. */
function mensagemResultado(r: ResultadoRegistro): string {
  const base = r.mensagem || r.status || 'Erro no lote';
  const campos = (r.detalhe?.campos ?? []) as Array<{ campo: string; mensagem: string }>;
  if (!campos.length) return base;
  return `${base} ${campos.map((c) => `${c.campo}: ${c.mensagem}`).join('; ')}`;
}
export type EstadoSync = {
  online: boolean;
  conexaoMedida: boolean;
  rodando: boolean;
  ultimaSync: number;
  processados: number;
  falhas: number;
  autenticado: boolean;
};

class SyncEngine {
  private estado: EstadoSync = {
    online: false,
    conexaoMedida: false,
    rodando: false,
    ultimaSync: prefs.ultimaSync,
    processados: 0,
    falhas: 0,
    autenticado: false,
  };
  private ouvintes = new Set<Ouvinte>();
  private unsubscribeNet?: () => void;
  private ciclo?: ReturnType<typeof setInterval>;
  private iniciado = false;

  iniciar() {
    if (this.iniciado) return;
    this.iniciado = true;

    secure.getToken().then((t) => this.emitir({ autenticado: Boolean(t) }));

    this.unsubscribeNet = NetInfo.addEventListener(this.aoMudarRede);
    this.ciclo = setInterval(() => {
      if (this.estado.online && prefs.syncAutomatico) this.sincronizar();
    }, 60_000);

    // Snapshot inicial de rede (web/NetInfo às vezes não dispara de imediato).
    NetInfo.fetch().then(this.aoMudarRede).catch(() => {});
  }

  parar() {
    this.unsubscribeNet?.();
    if (this.ciclo) clearInterval(this.ciclo);
    this.iniciado = false;
  }

  marcarAutenticado(v: boolean) {
    this.emitir({ autenticado: v });
  }

  inscrever(fn: Ouvinte) {
    this.ouvintes.add(fn);
    fn(this.estado);
    return () => this.ouvintes.delete(fn);
  }

  private emitir(patch: Partial<EstadoSync>) {
    this.estado = { ...this.estado, ...patch };
    this.ouvintes.forEach((fn) => fn(this.estado));
  }

  private aoMudarRede = (net: NetInfoState) => {
    const online = Boolean(net.isConnected && net.isInternetReachable !== false);
    const medida = Boolean(net.details && 'isConnectionExpensive' in net.details && net.details.isConnectionExpensive);
    const voltouAOnline = online && !this.estado.online;
    this.emitir({ online, conexaoMedida: medida });
    if (voltouAOnline && prefs.syncAutomatico) this.sincronizar();
  };

  async sincronizar(manual = false): Promise<EstadoSync> {
    if (this.estado.rodando) return this.estado;
    if (!manual && !this.estado.online) return this.estado;

    this.emitir({ rodando: true, processados: 0, falhas: 0 });
    let processados = 0;
    let falhas = 0;

    try {
      const token = await secure.getToken();
      if (!token) {
        this.emitir({ autenticado: false });
        if (manual) throw new ErroAuth('Faça login em Ajustes para enviar as coletas.');
        return this.estado;
      }
      this.emitir({ autenticado: true });

      await this.atualizarCatalogo();

      const soMetadados = prefs.economiaDados && this.estado.conexaoMedida && !manual;

      // 1) Jobs de propriedade: sobem em lote via /coleta/sincronizacao/lote
      const jobsProp = (await proximosJobs(20)).filter((j) => j.entidade === 'propriedade');
      if (jobsProp.length > 0) {
        const { ok, falhou } = await this.enviarLotePropriedades(jobsProp);
        processados += ok;
        falhas += falhou;
        this.emitir({ processados, falhas });
      }

      // 2) Anexos pendentes: /coleta/sincronizacao/coletas/{coleta_id}/anexos
      if (!soMetadados) {
        const jobsAnexo = (await proximosJobs(20)).filter((j) => j.entidade === 'anexo');
        for (const job of jobsAnexo) {
          try {
            await marcarProcessando(job);
            await this.processarAnexo(job);
            await marcarConcluido(job);
            processados++;
          } catch (e: any) {
            const transitorio = e instanceof ErroRede || (e instanceof ErroServidor && e.transitorio) || e instanceof ErroAuth;
            await marcarErro(job, e?.message ?? 'Erro desconhecido', transitorio);
            falhas++;
            if (e instanceof ErroRede || e instanceof ErroAuth) throw e;
          }
        }
        this.emitir({ processados, falhas });
      }

      prefs.ultimaSync = Date.now();
      this.emitir({ ultimaSync: prefs.ultimaSync });
    } catch (e) {
      if (e instanceof ErroAuth) this.emitir({ autenticado: false });
      if (e instanceof ErroRede) this.emitir({ online: false });
    } finally {
      this.emitir({ rodando: false, processados, falhas });
    }
    return this.estado;
  }

  private async atualizarCatalogo() {
    try {
      await sincronizarCatalogo();
    } catch {
      // Sem catálogo (offline): segue com a versão cacheada.
    }
  }

  private async enviarLotePropriedades(jobs: FilaSync[]) {
    let ok = 0;
    let falhou = 0;

    const deletes = jobs.filter((j) => j.operacao === 'delete');
    const upserts = jobs.filter((j) => j.operacao !== 'delete');

    for (const job of deletes) {
      try {
        await marcarProcessando(job);
        const prop = await propriedadesCollection.find(job.registroId).catch(() => null);
        if (prop?.serverId) await api.excluirColeta(prop.serverId);
        if (prop) {
          await database.write(async () => { await prop.destroyPermanently(); });
        }
        await marcarConcluido(job);
        ok++;
      } catch (e: any) {
        const transitorio = e instanceof ErroRede || (e instanceof ErroServidor && e.transitorio);
        await marcarErro(job, e?.message ?? 'Erro ao excluir', transitorio);
        falhou++;
      }
    }

    if (upserts.length === 0) return { ok, falhou };

    const registros = [];
    const jobPorUuid = new Map<string, FilaSync>();

    for (const job of upserts) {
      await marcarProcessando(job);
      const prop = await propriedadesCollection.find(job.registroId).catch(() => null);
      if (!prop) {
        await marcarConcluido(job);
        ok++;
        continue;
      }
      const anexos = await anexosCollection
        .query(Q.where('propriedade_id', prop.id), Q.where('deleted_at', Q.eq(null)))
        .fetch();
      try {
        const reg = await propriedadeParaRegistro(prop, anexos);
        registros.push(reg);
        jobPorUuid.set(prop.id, job);
      } catch (e: any) {
        await marcarErro(job, e?.message ?? 'Falha ao montar payload', false);
        falhou++;
      }
    }

    if (registros.length === 0) return { ok, falhou };

    try {
      const lote = await api.uploadLote(registros);

      if (lote.formularios_para_atualizar?.length) {
        const aviso = lote.formularios_para_atualizar[0];
        if (aviso.versao_vigente) prefs.formularioVersao = aviso.versao_vigente;
      }

      for (const r of lote.resultados) {
        const job = jobPorUuid.get(r.client_uuid);
        const prop = await propriedadesCollection.find(r.client_uuid).catch(() => null);
        if (!job) continue;

        const sucesso = r.status === 'SINCRONIZADO' || r.status === 'ATUALIZADO' || r.status === 'IGNORADO_DUPLICADO';
        if (sucesso && prop && r.coleta_id != null) {
          await prop.marcarSincronizada(String(r.coleta_id), Date.parse(lote.sincronizado_em) || Date.now());
          await this.enfileirarAnexosPendentes(prop, r.anexos_pendentes);
          await marcarConcluido(job);
          ok++;
        } else if (sucesso && prop) {
          await database.write(async () => {
            await prop.update((p) => { p.estadoSync = 'sincronizado'; });
          });
          await marcarConcluido(job);
          ok++;
        } else {
          const msg = mensagemResultado(r);
          await marcarErro(job, msg, false);
          if (prop) {
            await database.write(async () => {
              await prop.update((p) => { p.estadoSync = 'erro'; });
            });
            if (r.formulario_desatualizado && r.versao_vigente) {
              prefs.formularioVersao = r.versao_vigente;
            }
          }
          falhou++;
        }
        jobPorUuid.delete(r.client_uuid);
      }

      // Jobs sem resultado explícito
      for (const [, job] of jobPorUuid) {
        await marcarErro(job, 'Sem resposta do servidor para este registro', true);
        falhou++;
      }
    } catch (e: any) {
      for (const job of upserts) {
        const transitorio = e instanceof ErroRede || (e instanceof ErroServidor && e.transitorio) || e instanceof ErroAuth;
        await marcarErro(job, e?.message ?? 'Falha no upload do lote', transitorio);
        falhou++;
      }
      throw e;
    }

    return { ok, falhou };
  }

  private async enfileirarAnexosPendentes(
    prop: Propriedade,
    pendentesApi?: Array<{ id: number; client_uuid: string }>,
  ) {
    const locais = await anexosCollection
      .query(
        Q.where('propriedade_id', prop.id),
        Q.where('sync_status', Q.notEq('sincronizado')),
        Q.where('deleted_at', Q.eq(null)),
      )
      .fetch();

    for (const a of locais) {
      const meta = pendentesApi?.find((p) => p.client_uuid === a.id);
      await enfileirar({
        entidade: 'anexo',
        registroId: a.id,
        operacao: 'upload',
        payload: meta ? { anexo_server_id: meta.id, coleta_id: prop.serverId } : { coleta_id: prop.serverId },
      });
    }
  }

  private async processarAnexo(job: FilaSync) {
    const anexo = await anexosCollection.find(job.registroId).catch(() => null);
    if (!anexo) return;

    const prop = await propriedadesCollection.find(anexo.propriedadeId).catch(() => null);
    if (!prop?.serverId) {
      await enfileirar({ entidade: 'anexo', registroId: anexo.id, operacao: 'upload' });
      throw new ErroServidor('Coleta ainda sem id no servidor', 425);
    }

    let payload: { anexo_server_id?: number; coleta_id?: string } = {};
    try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { /* */ }

    // O servidor identifica o anexo pelo DS_CLIENT_UUID (id local), declarado no lote.
    const resp = await api.enviarMidia(
      payload.coleta_id ?? prop.serverId,
      { uri: anexo.uriLocal, nome: anexo.nomeArquivo, mime: anexo.mime },
      { client_uuid: anexo.id, tipo: tipoMidia(anexo) },
    );

    await database.write(async () => {
      await anexo.update((a) => {
        a.serverId = String(resp.anexo?.id ?? a.serverId ?? '');
        a.estadoSync = resp.sucesso ? 'sincronizado' : 'erro';
      });
    });

    if (!resp.sucesso) throw new ErroServidor(resp.mensagem || 'Falha no upload da mídia', 502);
  }
}

export const syncEngine = new SyncEngine();
