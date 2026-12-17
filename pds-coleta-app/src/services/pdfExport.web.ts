import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';

export async function exportarRelatorio(prop: Propriedade, anexos: Anexo[]) {
  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${prop.nome}</title></head>
  <body style="font-family:sans-serif;padding:24px">
    <h1>${prop.nome}</h1>
    <p>${prop.municipio}/${prop.uf}</p>
    <p>Proprietário: ${prop.proprietarioNome}</p>
    <p>Anexos: ${anexos.length}</p>
    <p><em>Relatório simplificado (modo web).</em></p>
  </body></html>`;
  const w = window.open('', '_blank');
  if (!w) throw new Error('Pop-up bloqueado. Permita pop-ups para ver o relatório.');
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
