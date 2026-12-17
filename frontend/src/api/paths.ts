export const API_PATHS = {
  CATALOG: {
    LIST: "/catalogo-dados",
    GET_BY_ID: (id: number) => `/catalogo-dados/${id}`,
    POST: "/catalogo-dados",
    PUT: (id: number) => `/catalogo-dados/${id}`,
    DELETE: (id: number) => `/catalogo-dados/${id}`,
  },

  COLETA: {
    LIST: "/coleta/coletas",
    GET_BY_ID: (id: number) => `/coleta/coletas/${id}`,
    PDF: (id: number) => `/coleta/coletas/${id}/pdf`,
    ANEXO_ARQUIVO: (id: number) => `/coleta/anexos/${id}/arquivo`,
  },

  COLETA_FORMULARIO: {
    LIST: "/coleta/formularios",
    GET_BY_ID: (id: number) => `/coleta/formularios/${id}`,
    VERSOES: (id: number) => `/coleta/formularios/${id}/versoes`,
    VERSAO: (id: number, numero: number) =>
      `/coleta/formularios/${id}/versoes/${numero}`,
    VERSAO_PDF: (id: number, numero: number) =>
      `/coleta/formularios/${id}/versoes/${numero}/pdf`,
  },

  COLETA_MONITORAMENTO: {
    DISPOSITIVOS: "/coleta/monitoramento/dispositivos",
    ACESSOS: "/coleta/monitoramento/acessos",
  },

  USER: {
    GET_PROFILE: "/auth/me",
  },

  AUTH: {
    LOGIN: "/auth/login",
    REFRESH: "/auth/refresh",
    LOGOUT: "/auth/logout",
    REGISTER: "/usuarios",
  },
} as const;

export default API_PATHS;
