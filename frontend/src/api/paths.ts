export const API_PATHS = {
  CATALOG: {
    LIST: "/catalogo-dados",
    GET_BY_ID: (id: number) => `/catalogo-dados/${id}`,
    POST: "/catalogo-dados",
    PUT: (id: number) => `/catalogo-dados/${id}`,
    DELETE: (id: number) => `/catalogo-dados/${id}`,

    FILES: {
      LIST: (catalogoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos`,

      GET_BY_ID: (catalogoId: number, arquivoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos/${arquivoId}`,

      POST: (catalogoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos`,

      PUT: (catalogoId: number, arquivoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos/${arquivoId}`,

      DELETE: (catalogoId: number, arquivoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos/${arquivoId}`,

      UPLOAD: (catalogoId: number, arquivoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos/${arquivoId}/upload`,

      DOWNLOAD: (catalogoId: number, arquivoId: number) =>
        `/catalogo-dados/${catalogoId}/arquivos/${arquivoId}/download`,
    },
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