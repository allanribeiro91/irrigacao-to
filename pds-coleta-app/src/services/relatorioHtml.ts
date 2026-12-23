import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import type { PerguntaSchema, SchemaFormulario } from '@/services/formTypes';
import { obterSchema } from '@/services/formCatalog';
import { prefs } from '@/storage/prefs';
import { montarPassos } from '@/services/formFlow';
import { formatarResposta, respondida, separarNomeFormulario } from '@/services/respostaTexto';

/**
 * HTML do relatório de uma coleta, com o mesmo desenho do PDF do portal
 * (server/app/modules/coleta/pdf_layout.py). Serve para o PDF do aparelho
 * (expo-print) e para a impressão no navegador.
 */

const AZUL = '#0F33D5';
const TEXTO = '#243047';
const TEXTO_SEC = '#526078';
const MUDO = '#748198';
const BORDA = '#DCE3EE';
const FUNDO = '#F0F4FC';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const dataHora = (d: Date) =>
  d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function situacao(prop: Propriedade): string {
  if (prop.status === 'rascunho') return 'Rascunho';
  if (prop.estadoSync === 'sincronizado') return 'Enviada ao servidor';
  if (prop.estadoSync === 'erro') return 'Com erro de envio';
  return 'Concluída · aguardando envio';
}

/** Margens do relatório em pontos (A4). No iOS o expo-print ignora o @page do HTML. */
export const MARGENS_RELATORIO = { top: 34, right: 40, bottom: 34, left: 40 };

type Secao = { titulo: string; descricao?: string | null; perguntas: PerguntaSchema[] };

/** Só as perguntas visíveis pelas condições, agrupadas por seção. */
function secoesVisiveis(schema: SchemaFormulario, payload: Record<string, unknown>): Secao[] {
  const secoes = new Map<number, Secao>();
  for (const passo of montarPassos(schema, payload)) {
    if (!secoes.has(passo.secaoIdx)) {
      secoes.set(passo.secaoIdx, { titulo: passo.secaoTitulo, descricao: passo.secaoDescricao, perguntas: [] });
    }
    secoes.get(passo.secaoIdx)!.perguntas.push(passo.pergunta);
  }
  return [...secoes.values()];
}

function respostaHtml(pergunta: PerguntaSchema, valor: unknown): string {
  if (!respondida(valor)) return '<span class="vazio">Não respondida</span>';
  if (String(pergunta.tipo).toUpperCase() !== 'MATRIZ' || typeof valor !== 'object') {
    return esc(formatarResposta(pergunta, valor)).replace(/\n/g, '<br/>');
  }
  const respostas = valor as Record<string, unknown>;
  const itens = pergunta.linhas ?? Object.keys(respostas).map((codigo) => ({ codigo, rotulo: codigo }));
  const linhas = itens.map(({ codigo, rotulo }) => {
    const v = respostas[codigo];
    const tipo = Array.isArray(v) ? 'SELECAO_MULTIPLA' : 'SELECAO_UNICA';
    return `<tr><th>${esc(rotulo)}</th><td>${esc(formatarResposta({ ...pergunta, tipo }, v))}</td></tr>`;
  });
  return `<table class="grade">${linhas.join('')}</table>`;
}

function secaoHtml(titulo: string, info: string, linhas: string, descricao?: string | null): string {
  return `<table class="secao">
    <thead><tr><td colspan="2"><div class="faixa"><b>${esc(titulo)}</b><span>${esc(info)}</span></div></td></tr></thead>
    <tbody>${descricao ? `<tr class="nota"><td colspan="2">${esc(descricao)}</td></tr>` : ''}${linhas}</tbody>
  </table>`;
}

const linhaHtml = (rotulo: string, resposta: string) => `<tr><th>${esc(rotulo)}</th><td>${resposta}</td></tr>`;

export async function montarRelatorioHtml(
  prop: Propriedade,
  anexos: Anexo[],
  opts?: { fotosHtml?: string[]; margemNoHtml?: boolean },
): Promise<{ html: string; nomeArquivo: string }> {
  const schema: SchemaFormulario | null = prop.formularioCodigo
    ? await obterSchema(prop.formularioCodigo).catch(() => null)
    : null;

  const nome = schema ? separarNomeFormulario(schema.nome || schema.codigo) : { sigla: undefined, titulo: prop.formularioCodigo || 'Coleta' };
  const payload = prop.payload;
  const secoes = schema ? secoesVisiveis(schema, payload) : [];
  const perguntas = secoes.flatMap((s) => s.perguntas);
  const contar = (lista: PerguntaSchema[]) => lista.filter((p) => respondida(payload[p.codigo])).length;

  const avulsas = Object.entries(payload).filter(([, v]) => respondida(v));
  const secoesHtml = schema
    ? secoes
        .map((sec) => secaoHtml(
          sec.titulo,
          `${contar(sec.perguntas)} de ${sec.perguntas.length} respondidas`,
          sec.perguntas.map((p) => linhaHtml(p.rotulo, respostaHtml(p, payload[p.codigo]))).join(''),
          sec.descricao,
        ))
        .join('')
    : secaoHtml('Respostas', `${avulsas.length}`, avulsas.map(([k, v]) => linhaHtml(k, esc(formatarResposta(undefined, v)))).join(''));

  const fotos = opts?.fotosHtml ?? [];
  const anexosHtml = anexos.length
    ? secaoHtml(
        'Anexos',
        `${anexos.length} arquivo${anexos.length > 1 ? 's' : ''}`,
        anexos.map((a) => linhaHtml(a.nomeArquivo, esc(a.tamanhoLegivel))).join(''),
      ) + (fotos.length ? `<div class="fotos">${fotos.join('')}</div>` : '')
    : '';

  const municipio = perguntas.find((p) =>
    p.codigo.includes('municipio') && String(p.tipo).toUpperCase() === 'SELECAO_UNICA' && respondida(payload[p.codigo]));
  const precisao = prop.precisaoM != null ? ` (±${Math.round(prop.precisaoM)} m)` : '';
  const coordenadas = prop.latitude != null && prop.longitude != null
    ? `${prop.latitude.toFixed(6)}, ${prop.longitude.toFixed(6)}${precisao}`
    : '—';

  const codigo = prop.id.slice(0, 8).toUpperCase();
  const campo = (rotulo: string, valor: string) => `<td><span>${rotulo}</span><b>${esc(valor)}</b></td>`;
  const m = MARGENS_RELATORIO;

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/>
<title>${esc(nome.sigla ?? 'Coleta')} · ${codigo}</title>
<style>
  @page { size: A4; margin: ${opts?.margemNoHtml === false ? '0' : `${m.top}pt ${m.right}pt ${m.bottom}pt ${m.left}pt`}; }
  html { background: #FFFFFF; color-scheme: light; -webkit-text-size-adjust: 100%; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: ${TEXTO}; font-size: 8.5pt; line-height: 1.25; margin: 0; background: #FFFFFF; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  tr, img { page-break-inside: avoid; break-inside: avoid; }
  th, td { text-align: left; vertical-align: top; font-weight: 400; padding: 0; }
  .timbre { display: flex; justify-content: space-between; border-bottom: 1pt solid ${AZUL}; padding-bottom: 4pt; font-size: 8pt; color: ${TEXTO_SEC}; }
  .timbre b { color: ${AZUL}; margin-right: 5pt; }
  .timbre strong { color: ${TEXTO}; }
  h1 { font-size: 14pt; line-height: 1.2; margin: 9pt 0 7pt; }
  .resumo { margin-bottom: 9pt; }
  .resumo td { background: ${FUNDO}; border: .5pt solid ${BORDA}; padding: 3pt 6pt 4pt; }
  .resumo span { display: block; font-size: 6.3pt; text-transform: uppercase; color: ${MUDO}; }
  .resumo b { font-size: 8.5pt; }
  .secao { margin-bottom: 9pt; }
  .secao thead { display: table-header-group; }
  .secao thead tr { page-break-after: avoid; break-after: avoid; }
  .faixa { display: flex; justify-content: space-between; align-items: center; background: ${FUNDO}; border-left: 2pt solid ${AZUL}; padding: 3.5pt 5pt 4pt 6pt; }
  .faixa b { font-size: 9pt; color: ${AZUL}; }
  .faixa span { flex-shrink: 0; margin-left: 10pt; font-size: 7pt; color: ${TEXTO_SEC}; }
  .secao tbody > tr > th, .secao tbody > tr > td { padding: 2.5pt 4pt 3pt 0; border-bottom: .5pt solid ${BORDA}; overflow-wrap: anywhere; }
  .secao tbody > tr > th { width: 47%; font-size: 8pt; color: ${TEXTO_SEC}; }
  .secao tbody > tr.nota > td { font-size: 7pt; color: ${MUDO}; }
  .secao .grade th { width: 56%; }
  .secao .grade tr > * { padding-top: 1pt; padding-bottom: 1.5pt; }
  .secao .grade tr:last-child > * { border-bottom: 0; }
  .vazio { font-style: italic; font-size: 8pt; color: ${MUDO}; }
  .fotos { font-size: 0; }
  .fotos img { width: 32%; max-height: 170pt; object-fit: contain; object-position: left top; vertical-align: top; margin: 0 1.3% 6pt 0; }
  footer { margin-top: 10pt; padding-top: 4pt; border-top: .5pt solid ${BORDA}; font-size: 6.5pt; color: ${MUDO}; display: flex; justify-content: space-between; }
</style></head><body>
  <div class="timbre"><span><b>PDS Coleta</b>Relatório de coleta</span><strong>${esc(nome.sigla ? `${nome.sigla} · ${codigo}` : codigo)}</strong></div>
  <h1>${esc(nome.sigla ? `${nome.sigla} — ${nome.titulo}` : nome.titulo)}</h1>

  <table class="resumo">
    <colgroup><col style="width:24%"/><col style="width:19%"/><col style="width:31%"/><col style="width:26%"/></colgroup>
    <tr>
      ${campo('Coletor', prefs.usuarioNome || prefs.usuarioCpf || '—')}
      ${campo('Iniciada em', dataHora(prop.createdAt))}
      ${campo('Município', municipio ? formatarResposta(municipio, payload[municipio.codigo]) : '—')}
      ${campo('Respostas', schema ? `${contar(perguntas)} de ${perguntas.length}` : `${avulsas.length}`)}
    </tr>
    <tr>
      ${campo('Situação', situacao(prop))}
      ${campo('Atualizada em', dataHora(prop.updatedAt))}
      ${campo('Coordenadas', coordenadas)}
      ${campo('Formulário', `${nome.sigla ?? prop.formularioCodigo ?? '—'}${prop.formularioVersao ? ` · v${prop.formularioVersao}` : ''}`)}
    </tr>
  </table>

  ${secoesHtml}
  ${anexosHtml}

  <footer><span>PDS Coleta · ID ${esc(prop.id)}</span><span>Exportado em ${dataHora(new Date())}</span></footer>
</body></html>`;

  const slug = (nome.sigla || 'coleta').replace(/[^\w.-]/g, '');
  return { html, nomeArquivo: `relatorio_${slug}_${codigo}.pdf` };
}
