# Módulo de Coleta em Campo — guia do código e da API

Este documento explica tudo o que foi integrado na branch `feat/modulo-coleta`:
o que foi trazido do `pds-coleta` (API) e do `pds-coleta-app` (aplicativo) para
dentro do irrigacao-to, e o que foi criado em cima disso.

---

## 1. Visão geral

São três peças falando com um único backend:

| Peça | Onde | Quem usa | Para quê |
|---|---|---|---|
| **API** (FastAPI) | `server/app/modules/coleta/` | app e portal | Formulários, coletas, anexos, sessões dos aparelhos, histórico |
| **Portal** (React) | `frontend/src/pages/portal/ColetaPage` | Administrador e Master (e o usuário comum, só as próprias coletas) | Ver coletas, formulários, aparelhos, localização |
| **App de coleta** (Expo / React Native) | `pds-coleta-app/` | Coletores em campo | Preencher formulários **offline** e sincronizar quando houver sinal |

O app e o portal usam **o mesmo cadastro de usuários** (`TB_USUARIO`) e **o mesmo
login** (CPF e senha). O que muda é o tipo de sessão:

- **Portal:** token de acesso + *refresh token* em **cookie** (`/api/v1/auth/...`, já existia).
- **App:** token de acesso + *refresh token* **no corpo da resposta**, guardado no aparelho
  (`/api/v1/coleta/auth/...`, novo). Cada aparelho tem uma sessão própria no banco.

Perfis: não foi criado um tipo "Coletor". Quem coleta é **Usuário Comum (2)**;
**Administrador (3)** e **Master (4)** veem tudo no portal.

---

## 2. Banco de dados

Tudo fica no schema `scportaldados`, criado pelos scripts SQL (não há Alembic):

- `server/database/ddl/005_coleta.sql` — tabelas
- `server/database/dml/aaa_dominios/004_dominios.sql` — domínios (status, tipos)
- `server/database/dml/aac_coleta/001_formularios_polo.sql` — carga dos formulários (P1.2, P1.3, P2.1)

### Tabelas

| Tabela | O que guarda | Pontos importantes |
|---|---|---|
| `TB_COLETA_SESSAO_DISPOSITIVO` | Uma linha por **usuário + aparelho** | Hash do refresh token (nunca o token), expiração, revogação, último acesso, última sincronização, versão do app, **formulários baixados** (`DS_FORMULARIOS`, JSON) e **última posição GPS** |
| `TB_COLETA_FORMULARIO` | O formulário (código, nome, categoria, perfis que podem usar) | Código estável usado pelo app, ex.: `p1_2_validacao_base` |
| `TB_COLETA_FORMULARIO_VERSAO` | Cada versão publicada da estrutura | `DS_ESTRUTURA` (JSON com seções e perguntas), `DS_HASH`, status *Publicada* ou *Substituída* |
| `TB_COLETA` | Cada coleta recebida | `DS_CLIENT_UUID` (gerado no aparelho, chave de idempotência), respostas em JSON, GPS da coleta, versão do formulário usada, lote, aparelho |
| `TB_COLETA_ANEXO` | Metadados de fotos/áudios/vídeos | O arquivo fica no armazenamento S3 (RustFS local); aqui ficam chave, tamanho, checksum, status do envio |
| `TB_COLETA_ACESSO` | **Histórico do app**: login, cadastro, logout, sincronização, login recusado, sessão revogada | Só inclusão. Copia os dados do aparelho no momento, IP, GPS e os números do lote |

### Domínios novos (`TB_DOMINIO`)

| Faixa | Domínio | Enum Python (`app/core/enums.py`) |
|---|---|---|
| 33–38 | Status de sincronização da coleta | `StatusSincronizacaoColeta` |
| 39–43 | Status de envio do anexo | `StatusEnvioAnexo` |
| 44–48 | Tipo de mídia | `TipoMidia` |
| 49–51 | Status da versão do formulário | `StatusVersaoFormulario` |
| 52–58 | Evento de acesso do aplicativo | `EventoAcessoAplicativo` |

Os mesmos números estão espelhados no portal em `frontend/src/config/dominios/dominios.const.ts`.

> **Atenção:** com `DB_RECREATE=true` no `server/.env`, reiniciar o container da API
> apaga e recria o banco (inclusive contas). As últimas colunas e a tabela de
> histórico foram aplicadas no seu banco local à mão, sem recriar.

---

## 3. Backend — módulos

Tudo fica em `server/app/modules/coleta/`. A raiz da pasta cuida das coletas
(sincronização, consulta, PDF) e cada subpasta é uma parte do módulo:

```
modules/coleta/
├── model.py  schema.py  service.py  router.py  pdf.py   ← coletas e anexos
├── autenticacao/    ← login do app e sessões dos aparelhos
├── formulario/      ← formulários e versões
└── monitoramento/   ← aparelhos e histórico (portal)
```

Cada parte segue o padrão do projeto: `model.py` (SQLAlchemy), `schema.py`
(Pydantic, campos em MAIÚSCULAS como o resto do irrigacao-to), `service.py`
(regras) e `router.py` (rotas).

### 3.1 `coleta/autenticacao` — login do app e sessões dos aparelhos

| Arquivo | Papel |
|---|---|
| `token.py` | JWT próprio do app: `audience` `pds-coleta-app`, tipos `coleta_access` e `coleta_refresh`, claims `sid` (sessão) e `did` (aparelho). Não serve no portal e vice-versa |
| `dependency.py` | `DispositivoAtual`: valida o token, confere se a sessão do aparelho está ativa e se o usuário está ativo; atualiza o último acesso |
| `service.py` | Login, cadastro, renovação, logout, **histórico** (`registrar_acesso`) e formulários baixados (`registrar_formulario_baixado`) |
| `model.py` | `SessaoDispositivo` e `ColetaAcesso` |

Regras principais:

- **Uma sessão por aparelho:** novo login no mesmo aparelho reaproveita a linha.
- **Rotação do refresh token:** cada renovação troca o token; só o mais recente vale.
  Se um token antigo for reapresentado, a sessão é **revogada** (sinal de vazamento).
- **Login recusado** só é registrado quando o CPF existe (para não guardar CPF de terceiros).
- CPF inexistente e senha errada recebem a mesma resposta, e a senha é sempre conferida
  (contra um hash "falso" quando o CPF não existe), para não revelar quais CPFs têm conta.

Configurações novas em `app/core/config.py`: duração do token do app (60 min),
do refresh (30 dias), máximo de registros por lote (500) e tamanho máximo de anexo (50 MB).

### 3.2 `coleta/formulario` — formulários

| Arquivo | Papel |
|---|---|
| `service.py` | Catálogo para o app, estrutura por versão, leitura para o portal, `resolver_para_coleta` |
| `validador.py` | Valida as respostas contra a estrutura: obrigatórias, tipos, mínimos e máximos, opções, máscaras e **condições** (exibir, ocultar, obrigar) |
| `estrutura.py` | Hash da estrutura e do catálogo (o app compara para saber se precisa baixar de novo) |
| `pdf.py` | PDF **em branco** do formulário (reportlab) |

Regra de versão: uma coleta feita com versão antiga **não é recusada**, porque foi
preenchida em campo com o que o aparelho tinha. O servidor aceita e devolve o aviso
`ST_FORMULARIO_DESATUALIZADO` para o app se atualizar.

### 3.3 `coleta` (raiz) — sincronização, coletas e anexos

| Arquivo | Papel |
|---|---|
| `service.py` | Recebe o lote, processa cada registro, anexos, status para o app, listagem e detalhe para o portal |
| `pdf.py` | PDF da coleta respondida, com fotos |

**Como um lote é processado** (`ColetaService.receber_lote`):

1. Cada registro roda num *savepoint* próprio: um registro com erro não derruba os outros.
2. O formulário e a versão são resolvidos e as respostas validadas.
3. Busca a coleta pelo `DS_CLIENT_UUID`:
   - **não existe** → cria (`Sincronizado`);
   - **existe e o aparelho tem versão mais nova** (`NU_VERSAO`, data) → atualiza (`Atualizado`);
   - **igual** → reenvio após queda de rede, nada muda (`Ignorado duplicado`);
   - **mais antiga** → descarta (`Conflito descartado`).
4. Os anexos chegam só como metadados; a resposta diz quais **arquivos** ainda faltam subir.
5. No fim grava a última sincronização do aparelho e **um evento no histórico** com os números do lote e o GPS.

Os arquivos sobem depois, um a um, em `POST /coleta/sincronizacao/coletas/{id}/anexos`.
Falha no armazenamento não invalida a coleta: o anexo fica com erro para reenvio.

Visibilidade no portal: Administrador e Master veem todas as coletas; os demais, só as próprias.

### 3.4 `coleta/monitoramento` — aparelhos e histórico (novo)

Só leitura, só Administrador e Master.

- **Aparelhos:** junta sessão + usuário + quantidade de coletas + formulários baixados
  (comparados com a versão publicada) + última posição. Calcula a situação:
  `CONECTADO`, `ENCERRADO` (saiu ou foi revogado) ou `EXPIRADO`.
- **Busca sem acento**, feita no banco com `translate(lower(...))`, sem depender da extensão `unaccent`.
- **Histórico:** filtra por usuário, aparelho, tipo de evento e período.

### 3.5 Mudanças fora dos módulos

| Arquivo | Mudança |
|---|---|
| `app/api/router.py` | Registra os 4 routers da coleta (raiz, autenticação, formulário, monitoramento) |
| `app/core/config.py` | Configurações do app (tokens, limites) |
| `app/core/enums.py` | Enums dos domínios novos |
| `app/main.py` | CORS aceita `localhost:8081` e `127.0.0.1:8081` (app rodando no navegador) |
| `pyproject.toml`, `requirements.txt` | `reportlab` para os PDFs |

---

## 4. API — rotas

Prefixo de todas: `/api/v1`. Documentação interativa: `http://localhost:8000/docs`.

### 4.1 Usadas pelo app (token do app no cabeçalho `Authorization: Bearer`)

| Método | Rota | Para quê |
|---|---|---|
| POST | `/coleta/auth/login` | CPF, senha, dados do aparelho e GPS opcional. Devolve tokens e sessão |
| POST | `/coleta/auth/cadastro` | Cria a conta (mesmas regras do cadastro do portal) já vinculada ao aparelho |
| POST | `/coleta/auth/refresh` | Troca o refresh token por um novo par (rotação) |
| POST | `/coleta/auth/logout` | Encerra a sessão deste aparelho ou de todos |
| GET | `/coleta/auth/me` | Usuário e sessão atuais |
| GET | `/coleta/formularios/catalogo` | Formulários que o usuário pode usar, com versão e hash |
| GET | `/coleta/formularios/catalogo/{codigo}` | Estrutura vigente (e anota no aparelho que baixou) |
| GET | `/coleta/formularios/catalogo/{codigo}/versoes/{n}` | Estrutura de uma versão específica |
| POST | `/coleta/sincronizacao/lote` | Envia até 500 coletas e GPS opcional. Cada registro volta com seu status |
| POST | `/coleta/sincronizacao/coletas/{id}/anexos` | Sobe o arquivo de um anexo (multipart) |
| GET | `/coleta/sincronizacao/status` | O que o servidor já confirmou (o app só limpa a fila com base nisso) |
| DELETE | `/coleta/sincronizacao/coletas/{id}` | Exclusão lógica de uma coleta pelo próprio coletor |

Exemplo de login do app:

```json
POST /api/v1/coleta/auth/login
{
  "co_cpf": "00000000000",
  "ds_senha": "••••••",
  "dispositivo": {
    "DS_DISPOSITIVO": "id-gerado-no-aparelho",
    "NO_DISPOSITIVO": "PDS Coleta (android)",
    "DS_PLATAFORMA": "android",
    "DS_VERSAO_APLICATIVO": "2.0.0",
    "LOCALIZACAO": { "NU_LATITUDE": -10.1849, "NU_LONGITUDE": -48.3336, "NU_PRECISAO_M": 8, "DT_CAPTURA": "2026-12-14T22:41:39Z" }
  }
}
```

`LOCALIZACAO` é opcional (no login dentro de `dispositivo`, na sincronização na raiz do lote).
Coordenadas fora de −90..90 / −180..180 são recusadas com 422.

### 4.2 Usadas pelo portal (token do portal)

| Método | Rota | Quem | Para quê |
|---|---|---|---|
| GET | `/coleta/coletas` | todos (comum vê só as suas) | Lista com filtros de formulário, usuário e período |
| GET | `/coleta/coletas/{id}` | idem | Detalhe com respostas, estrutura e anexos |
| GET | `/coleta/coletas/{id}/pdf` | idem | PDF da coleta |
| GET | `/coleta/anexos/{id}/arquivo` | idem | Baixa o arquivo do anexo |
| GET | `/coleta/formularios` | Admin, Master | Lista de formulários |
| GET | `/coleta/formularios/{id}` · `/versoes` · `/versoes/{n}` | Admin, Master | Formulário e versões |
| GET | `/coleta/formularios/{id}/versoes/{n}/pdf` | Admin, Master | PDF em branco do formulário |
| GET | `/coleta/monitoramento/dispositivos` | Admin, Master | Aparelhos (busca, situação, usuário) |
| GET | `/coleta/monitoramento/acessos` | Admin, Master | Histórico (usuário, aparelho, evento, período) |

---

## 5. Fluxos de ponta a ponta

**Primeiro uso no app**
1. Login → o app pede a permissão de localização → envia CPF, senha, aparelho e GPS.
2. A API cria ou reaproveita a sessão do aparelho, grava o evento *Login* e devolve os tokens.
3. O app baixa o catálogo e as estruturas; a API anota no aparelho qual versão de cada formulário ele tem.

**Coleta e envio**
1. O coletor preenche offline; a coleta fica numa fila local.
2. Com sinal (automático a cada 60 s ou manual), o app manda o lote com o GPS do momento.
3. A API processa registro por registro e grava o evento *Sincronização* (recebidas, gravadas, ignoradas, com erro).
4. O app sobe os arquivos que faltam e confirma pelo `/status`.

**No portal**
- Aba **Coletas**: lista, detalhe com respostas e fotos, PDF.
- Aba **Formulários**: estrutura por versão, regras condicionais, PDF em branco.
- Aba **Dispositivos**: um aparelho por linha, com versão do app, formulários no aparelho
  (amarelo se desatualizado), local, último acesso e sincronização. O **mapa ao vivo**
  abre num botão e atualiza a cada 30 s; o painel de cada aparelho mostra a última
  posição, o mapa e a atividade.

---

## 6. Portal (frontend)

| Arquivo | Papel |
|---|---|
| `App.tsx`, `config/paths.ts`, `components/layout/LSidebar` | Rota `/portal/coletas` e item "Coletas" no menu |
| `api/paths.ts` | Caminhos `COLETA`, `COLETA_FORMULARIO`, `COLETA_MONITORAMENTO` |
| `api/client.ts` | **Correção do "Refresh token não informado"**: se o portal está em `127.0.0.1` e a API em `localhost` (ou o contrário), a API passa a usar o mesmo nome da página, para o cookie de renovação ir junto |
| `components/CustomOffcanvas` | `title` aceita elemento (para a sigla azul do formulário); `subtitle` só aparece se existir |
| `ColetaPage/index.tsx` | Abas, filtros, painel lateral, PDFs |
| `ColetaPage/CardColeta`, `ViewColeta` | Lista e detalhe da coleta |
| `ColetaPage/CardFormulario`, `ViewFormulario`, `EstruturaFormulario` | Lista compacta, versões, perguntas em acordeão com busca |
| `ColetaPage/MonitoramentoApp` | Aba Dispositivos, painel do aparelho e `MapaPontos` (Leaflet) |
| `ColetaPage/utils.ts`, `type.ts` | Regras próprias da coleta (condições, respostas, eventos) e tipos da API |
| `utils/formatDate.ts`, `utils/tempoRelativo.ts`, `utils/normalizarBusca.ts` | Datas, "há 5 min" e busca sem acento, na pasta comum do projeto (um arquivo por função) |
| Filtros | `CustomSelect` e `CustomInputDate` do projeto, em versão compacta via `.coleta-page__filter` |

---

## 7. App de coleta (`pds-coleta-app/`)

O app veio do repositório próprio. O que mudou para falar com o irrigacao-to:

| Arquivo | Mudança |
|---|---|
| `src/config.ts` | Endereço do servidor (`EXPO_PUBLIC_API_BASE_URL`) e prefixo `/api/v1` |
| `src/services/api.ts` | Contrato novo: rotas `/coleta/...`, campos em MAIÚSCULAS, envio do GPS no login, cadastro e lote |
| `src/services/coletaMapper.ts` | Converte a coleta local no registro do lote |
| `src/services/sync/syncEngine.ts` | Mostra os campos recusados pelo servidor e sobe os anexos pela rota nova |
| `src/services/location.ts` e `location.web.ts` | `posicaoParaAcesso`: GPS rápido (até 6 s, ou a última posição de até 10 min); nunca trava o login nem o envio. Os dois arquivos precisam exportar as mesmas funções |
| `src/screens/LoginScreen.tsx` | Aviso de que a localização é registrada ao entrar e ao sincronizar |
| `app.json` | Versão 2.0.0 |

---

## 8. Como rodar e testar

```bash
docker compose up -d            # API (8000), portal (5173), RustFS (9000/9001)
```

```bash
cd pds-coleta-app && npx expo start --web --port 8081   # app no navegador
```

```bash
docker compose exec -T server python -m pytest tests/test_coleta.py -q   # 25 testes
```

---

## 9. Pontos de atenção

- **Nada foi commitado** ainda.
- **`DB_RECREATE=true`** apaga o banco a cada reinício da API.
- **App no navegador**: os alertas (`Alert.alert`) não aparecem; no celular sim.
- **Celular de verdade**: exige liberar a porta da API para a rede local e gerar um APK
  de desenvolvimento (o app usa banco nativo e não abre no Expo Go).
- **Localização** só é registrada no login e quando há coletas para enviar, com o app aberto.
- **CORS** está fixo em `app/main.py`; em produção, incluir os endereços reais.
