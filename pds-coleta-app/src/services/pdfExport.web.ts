import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { montarRelatorioHtml } from '@/services/relatorioHtml';

/** No navegador: abre o relatório numa janela e chama a impressão (Salvar como PDF). */
export async function exportarRelatorio(prop: Propriedade, anexos: Anexo[]) {
  const { html } = await montarRelatorioHtml(prop, anexos);
  const w = window.open('', '_blank');
  if (!w) throw new Error('Pop-up bloqueado. Permita pop-ups para gerar o PDF.');
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return '';
}
