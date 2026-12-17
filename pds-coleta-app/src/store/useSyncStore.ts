import { create } from 'zustand';
import { syncEngine, EstadoSync } from '@/services/sync/syncEngine';
import { reenfileirarTodos } from '@/services/sync/queue';

type SyncStore = EstadoSync & {
  iniciar: () => void;
  sincronizarAgora: () => Promise<void>;
  tentarNovamente: () => Promise<number>;
  setAutenticado: (v: boolean) => void;
};

export const useSyncStore = create<SyncStore>((set) => ({
  online: false,
  conexaoMedida: false,
  rodando: false,
  ultimaSync: 0,
  processados: 0,
  falhas: 0,
  autenticado: false,

  iniciar: () => {
    syncEngine.iniciar();
    syncEngine.inscrever((estado) => set(estado));
  },
  sincronizarAgora: async () => { await syncEngine.sincronizar(true); },
  tentarNovamente: async () => {
    const n = await reenfileirarTodos();
    await syncEngine.sincronizar(true);
    return n;
  },
  setAutenticado: (v) => {
    syncEngine.marcarAutenticado(v);
    set({ autenticado: v });
  },
}));
