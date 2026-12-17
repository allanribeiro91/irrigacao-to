# Agro Coleta — app de coleta de dados de propriedades rurais (offline-first)

Expo SDK 58 (roda no Expo Go), TypeScript. Do cadastro ao anexo, nada depende de rede.

## Onde fica

Este app faz parte do repositório do Portal de Dados (`irrigacao-to`), na pasta `pds-coleta-app/`.
O backend é o `server/` do mesmo repositório (módulo Coleta em Campo, rotas `/api/v1/coleta/...`).

```bash
cd pds-coleta-app
npm install
```

Rodar no navegador (web):

```bash
npm run web
# http://localhost:8081
```

## API

O endereço do servidor vem de `EXPO_PUBLIC_API_BASE_URL` (sem o `/api/v1`); o padrão é
`http://localhost:8000`. No emulador Android use `http://10.0.2.2:8000`. Também é possível trocar o
endereço na tela de Configurações do app.

O login usa o mesmo CPF e senha do portal. Rotas usadas (todas sob `/api/v1`):

| Uso | Rota |
| --- | --- |
| Login, renovação e saída | `POST /coleta/auth/login`, `/coleta/auth/refresh`, `/coleta/auth/logout` |
| Catálogo de formulários | `GET /coleta/formularios/catalogo`, `/coleta/formularios/catalogo/{codigo}[/versoes/{n}]` |
| Envio das coletas | `POST /coleta/sincronizacao/lote` |
| Envio dos arquivos | `POST /coleta/sincronizacao/coletas/{id}/anexos` |
| Confirmados no servidor | `GET /coleta/sincronizacao/status` |
| Exclusão | `DELETE /coleta/sincronizacao/coletas/{id}` |

A tradução entre o formato do servidor (campos em maiúsculas) e o formato interno do app fica
toda em `src/services/api.ts`.

> O APK de release **não** vai no Git (arquivo grande). Gere localmente com Gradle/EAS ou peça o arquivo `dist-apk/agro-coleta-release.apk` à equipe.

## Rodar no celular (Expo Go)

O app usa Expo SDK 58 e só módulos que já vêm no Expo Go (banco `expo-sqlite`,
`expo-secure-store`, `expo-document-picker`, câmera, localização...). Não precisa compilar nada.

Requisitos: Node 22 (o script usa `/opt/homebrew/opt/node@22`, instalado com
`brew install node@22`) e o app **Expo Go** atualizado no celular.

```bash
npm install --legacy-peer-deps
npm run go           # Metro na rede local + QR code
```

Com o celular na mesma rede Wi-Fi do computador, abra a câmera (iPhone) ou o Expo Go
(Android) e leia o QR code.

> O app no celular precisa alcançar a API: `localhost` no celular é o próprio celular.
> Ajuste `EXPO_PUBLIC_API_BASE_URL` no `.env` (ou em Ajustes, no app) para o IP do
> computador na rede, por exemplo `http://192.168.0.10:8000`, e deixe a API aceitando
> conexões da rede local.

No navegador: `npm run web`.

### Chave do Google Maps (build próprio)
Coloque a chave Android em `app.json` → `android.config.googleMaps.apiKey`.
O mapa funciona offline apenas com tiles já em cache; o pino e as coordenadas
sempre funcionam.

Build distribuível para a equipe de campo:
```bash
npm run build:dev    # EAS, perfil development
```

## Decisões de arquitetura

**Cada tecnologia de armazenamento no seu lugar.** Coletas, anexos e fila ficam no SQLite
do aparelho (`expo-sqlite`, em `src/db/`), com consultas que avisam as telas quando algo
muda; preferências e caches na mesma base (tabela `kv`); tokens no `expo-secure-store`.
No navegador o mesmo contrato grava no `localStorage` (`src/db/store.web.ts`).
Arquivos vão para o `FileSystem` do app, nunca base64 em KV: um PDF de 8 MB vira
~11 MB em base64 e estoura a memória do aparelho ao ler.

**URI de origem nunca é confiável.** `content://` do Android Storage Access Framework
expira. Todo anexo é copiado para `documentDirectory/anexos/` no momento da seleção;
o banco guarda o caminho interno, não a URI do picker.

**Rascunho ≠ fila.** O autosave (debounce 800 ms) grava só no SQLite local. O registro
entra na fila de sync apenas quando o formulário é concluído — rascunho pela metade
não polui o servidor. Bateria acabando no meio da coleta não custa dado.

**Fila com deduplicação e backoff.** Várias edições offline do mesmo registro colapsam
em um job. Falha transitória (5xx, 429, timeout) volta com backoff exponencial + jitter
até 30 min e no máximo 5 tentativas; 4xx de validação para de imediato e aparece na tela
de fila para o pesquisador ver o motivo. Anexo só sobe depois que a propriedade tem
`server_id` — a dependência é resolvida por prioridade na fila, não por ordem de criação.

**Conflito por timestamp com duas correções.** LWW puro quebra em campo: relógio de
celular erra, então há tolerância de 2 s antes de declarar um vencedor; e no merge o
campo preenchido localmente nunca é sobrescrito por vazio remoto. Dado de campo é caro
demais para ser apagado por um `null` do servidor.

**Economia de dados é sobre anexo, não sobre formulário.** Em rede tarifada sobem só
os metadados; fotos e planilhas esperam Wi-Fi. Envio manual ignora a restrição.

**UI dimensionada para luva e sol.** Alvos de toque de 56–64 dp, fundo palha (não branco,
que ofusca sob sol direto), texto base 17–18 pt em peso médio, chips grandes em vez de
dropdowns. Estados vazios dizem o que fazer, erros dizem o que aconteceu e como resolver.

**Dados sensíveis.** Tokens de acesso vivem no Keychain/Keystore via `expo-secure-store`. CPF/CNPJ e coordenadas ficam no sandbox do app (`documentDirectory`), inacessível
a outros apps sem root.

## Estrutura

```
src/
  db/            banco local (store SQLite, colecao.ts) e modelos (Propriedade, Anexo, FilaSync)
  services/
    api.ts       cliente REST com timeout e classificação de erro
    files.ts     picker múltiplo, câmera, thumbs, uso de disco
    location.ts  GPS com amostragem até precisão-alvo
    pdfExport.ts relatório offline via expo-print
    propriedadeRepo.ts   CRUD + query paginada + anexos
    sync/
      queue.ts       enfileirar, dedupe, backoff, retry
      conflict.ts    LWW tolerante + merge
      syncEngine.ts  netinfo, single-flight, processamento por lote
  store/         Zustand (sync, formulário com autosave)
  components/ui.tsx   design system (botão, campo, seletor, selo, etapas)
  screens/       Dashboard, Formulário multi-etapa, Anexos, Fila, Detalhe, Ajustes
  theme/         cores, tipografia, espaçamento, alvos de toque
```

## Contrato da API esperado

| Método | Rota | Observação |
|---|---|---|
| `POST` | `/propriedades` | retorna `{ id, updated_at }` |
| `PUT` | `/propriedades/:id` | `409` com o registro do servidor dispara resolução de conflito |
| `DELETE` | `/propriedades/:id` | |
| `POST` | `/anexos` | multipart: `arquivo`, `propriedade_id` |
| `GET` | `/health` | verificação de alcance |
