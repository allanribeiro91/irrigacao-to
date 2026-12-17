import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import type { SchemaFormulario } from '@/services/formTypes';
import { obterSchema } from '@/services/formCatalog';
import { prefs } from '@/storage/prefs';
import { formatarResposta, perguntasEmOrdem, respondida, separarNomeFormulario } from '@/services/respostaTexto';

/**
 * HTML do relatório de uma coleta: todas as seções com as perguntas e respostas,
 * no visual do portal. Serve para o PDF do aparelho (expo-print) e para a
 * impressão no navegador.
 */

const AZUL = '#0F33D5';
const TEXTO = '#243047';
const TEXTO_SEC = '#526078';
const MUDO = '#748198';
const BORDA = '#E2E8F0';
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

export async function montarRelatorioHtml(
  prop: Propriedade,
  anexos: Anexo[],
  opts?: { fotosHtml?: string[] },
): Promise<{ html: string; nomeArquivo: string }> {
  const schema: SchemaFormulario | null = prop.formularioCodigo
    ? await obterSchema(prop.formularioCodigo).catch(() => null)
    : null;

  const nome = schema ? separarNomeFormulario(schema.nome || schema.codigo) : { sigla: undefined, titulo: prop.formularioCodigo || 'Coleta' };
  const payload = prop.payload;

  const secoesHtml = schema
    ? perguntasEmOrdem(schema)
        .map((sec) => {
          const linhas = sec.perguntas
            .filter((p) => respondida(payload[p.codigo]))
            .map((p) => `
              <tr>
                <th>${esc(p.rotulo)}</th>
                <td>${esc(formatarResposta(p, payload[p.codigo])).replace(/\n/g, '<br/>')}</td>
              </tr>`)
            .join('');
          if (!linhas) return '';
          return `<section><h2>${esc(sec.titulo)}</h2><table>${linhas}</table></section>`;
        })
        .join('')
    : `<section><h2>Respostas</h2><table>${Object.entries(payload)
        .filter(([, v]) => respondida(v))
        .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(formatarResposta(undefined, v))}</td></tr>`)
        .join('')}</table></section>`;

  const totalPerguntas = schema ? perguntasEmOrdem(schema).reduce((n, s) => n + s.perguntas.length, 0) : 0;
  const respondidas = Object.values(payload).filter(respondida).length;

  const anexosHtml = anexos.length
    ? `<section><h2>Anexos (${anexos.length})</h2><table>${anexos
        .map((a) => `<tr><th>${esc(a.nomeArquivo)}</th><td>${esc(a.tamanhoLegivel)}</td></tr>`)
        .join('')}</table>${opts?.fotosHtml?.length ? `<div class="fotos">${opts.fotosHtml.join('')}</div>` : ''}</section>`
    : '';

  const codigo = prop.id.slice(0, 8).toUpperCase();
  const coletor = prefs.usuarioNome || prefs.usuarioCpf || '—';

  const html = `<!doctype html><html><head><meta charset="utf-8"/>
<title>${esc(nome.sigla ?? 'Coleta')} · ${codigo}</title>
<style>
  @page { margin: 28px 30px; }
  html { background: #FFFFFF; color-scheme: light; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: ${TEXTO}; font-size: 11px; line-height: 1.45; margin: 0; background: #FFFFFF; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { border-bottom: 2px solid ${AZUL}; padding-bottom: 12px; margin-bottom: 14px; }
  .marca { font-size: 10px; font-weight: 700; letter-spacing: 1.2px; color: ${AZUL}; text-transform: uppercase; }
  h1 { font-size: 18px; margin: 4px 0 2px; }
  .sub { color: ${TEXTO_SEC}; font-size: 12px; }
  .resumo { display: flex; flex-wrap: wrap; gap: 0; margin: 0 0 16px; border: 1px solid ${BORDA}; border-radius: 6px; overflow: hidden; }
  .resumo div { flex: 1 1 25%; padding: 8px 10px; border-right: 1px solid ${BORDA}; background: ${FUNDO}; }
  .resumo div:last-child { border-right: 0; }
  .resumo span { display: block; font-size: 9px; text-transform: uppercase; letter-spacing: .8px; color: ${MUDO}; }
  .resumo b { font-size: 12px; }
  section { margin-bottom: 14px; page-break-inside: auto; }
  h2 { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: ${AZUL}; margin: 0 0 6px; padding: 6px 8px; background: ${FUNDO}; border-radius: 4px; }
  table { width: 100%; border-collapse: collapse; }
  tr { page-break-inside: avoid; }
  th { text-align: left; width: 46%; font-weight: 500; color: ${TEXTO_SEC}; padding: 6px 10px 6px 0; vertical-align: top; border-bottom: 1px solid ${BORDA}; }
  td { padding: 6px 0; vertical-align: top; font-weight: 600; border-bottom: 1px solid ${BORDA}; }
  .fotos { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
  .fotos img { width: 48%; border-radius: 6px; }
  footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid ${BORDA}; font-size: 9px; color: ${MUDO}; display: flex; justify-content: space-between; }
</style></head><body>
  <header>
    <div class="marca">PDS Coleta · Relatório de coleta</div>
    <h1>${esc(nome.sigla ? `${nome.sigla} — ${nome.titulo}` : nome.titulo)}</h1>
    <div class="sub">${esc(prop.tituloLista)}</div>
  </header>

  <div class="resumo">
    <div><span>Código</span><b>${codigo}</b></div>
    <div><span>Situação</span><b>${esc(situacao(prop))}</b></div>
    <div><span>Respostas</span><b>${respondidas}${totalPerguntas ? ` de ${totalPerguntas}` : ''}</b></div>
    <div><span>Atualizada em</span><b>${dataHora(prop.updatedAt)}</b></div>
  </div>

  ${secoesHtml}
  ${anexosHtml}

  <footer>
    <span>Coletor: ${esc(coletor)} · Iniciada em ${dataHora(prop.createdAt)}${prop.formularioVersao ? ` · Formulário v${prop.formularioVersao}` : ''}</span>
    <span>Gerado em ${dataHora(new Date())}</span>
  </footer>
</body></html>`;

  const slug = (nome.sigla || 'coleta').replace(/[^\w.-]/g, '');
  return { html, nomeArquivo: `relatorio_${slug}_${codigo}.pdf` };
}
