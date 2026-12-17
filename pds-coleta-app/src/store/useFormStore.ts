import { create } from 'zustand';
import { salvarRascunho, type PayloadColeta } from '@/services/propriedadeRepo';

type FormStore = {
  propriedadeId: string | null;
  formularioCodigo: string | null;
  formularioVersao: number;
  etapa: number;
  payload: PayloadColeta;
  salvando: boolean;
  salvoEm: number | null;
  abrir: (opts: {
    id: string;
    payload: PayloadColeta;
    etapa: number;
    formularioCodigo: string;
    formularioVersao: number;
  }) => void;
  setValor: (codigo: string, valor: unknown) => void;
  irPara: (etapa: number) => void;
  fechar: () => void;
};

let debounce: ReturnType<typeof setTimeout> | null = null;

export const useFormStore = create<FormStore>((set, get) => ({
  propriedadeId: null,
  formularioCodigo: null,
  formularioVersao: 0,
  etapa: 0,
  payload: {},
  salvando: false,
  salvoEm: null,

  abrir: ({ id, payload, etapa, formularioCodigo, formularioVersao }) =>
    set({ propriedadeId: id, payload, etapa, formularioCodigo, formularioVersao, salvoEm: null }),

  setValor: (codigo, valor) => {
    set((s) => ({ payload: { ...s.payload, [codigo]: valor }, salvando: true }));
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(async () => {
      const { propriedadeId, payload, etapa, formularioCodigo, formularioVersao } = get();
      if (!propriedadeId) return;
      try {
        await salvarRascunho(propriedadeId, {
          payload,
          etapaAtual: etapa,
          formularioCodigo: formularioCodigo ?? undefined,
          formularioVersao,
        });
        set({ salvando: false, salvoEm: Date.now() });
      } catch {
        set({ salvando: false });
      }
    }, 800);
  },

  irPara: (etapa) => {
    set({ etapa });
    const { propriedadeId, payload, formularioCodigo, formularioVersao } = get();
    if (propriedadeId) {
      salvarRascunho(propriedadeId, {
        payload,
        etapaAtual: etapa,
        formularioCodigo: formularioCodigo ?? undefined,
        formularioVersao,
      }).catch(() => {});
    }
  },

  fechar: () => set({
    propriedadeId: null, etapa: 0, payload: {}, formularioCodigo: null, formularioVersao: 0, salvoEm: null,
  }),
}));
