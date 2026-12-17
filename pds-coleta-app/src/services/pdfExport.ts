import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { colors } from '@/theme';

const fmt = (v: unknown, sufixo = '') => (v == null || v === '' ? '—' : `${v}${sufixo}`);

// PDF gerado 100% no aparelho: o pesquisador entrega o comprovante ao
// produtor na hora, sem depender de servidor.
export async function exportarRelatorio(prop: Propriedade, anexos: Anexo[]) {
  const fotos = anexos.filter((a) => a.categoria === 'foto' && a.uriThumb).slice(0, 4);
  const fotosBase64 = await Promise.all(
    fotos.map(async (f) => {
      try {
        const b64 = await FileSystem.readAsStringAsync(f.uriThumb!, { encoding: FileSystem.EncodingType.Base64 });
        return `<img src="data:image/jpeg;base64,${b64}" />`;
      } catch { return ''; }
    }),
  );

  const linha = (label: string, valor: string) =>
    `<tr><th>${label}</th><td>${valor}</td></tr>`;

  const html = `
  <html><head><meta charset="utf-8"/><style>
    @page { margin: 24px; }
    body { font-family: -apple-system, Roboto, sans-serif; color: ${colors.solo}; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 2px; }
    .sub { color: ${colors.soloClaro}; margin-bottom: 16px; }
    .faixa { height: 6px; background: ${colors.folha}; margin-bottom: 14px; }
    h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: ${colors.soloClaro};
         border-bottom: 1px solid ${colors.linha}; padding-bottom: 4px; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; width: 40%; font-weight: 600; color: ${colors.soloClaro}; padding: 5px 0; vertical-align: top; }
    td { padding: 5px 0; }
    .fotos { display: flex; gap: 8px; flex-wrap: wrap; }
    .fotos img { width: 47%; border-radius: 6px; }
    .rodape { margin-top: 24px; font-size: 10px; color: ${colors.soloClaro}; border-top: 1px solid ${colors.linha}; padding-top: 8px; }
  </style></head><body>
    <div class="faixa"></div>
    <h1>${fmt(prop.nome)}</h1>
    <div class="sub">${fmt(prop.municipio)} / ${fmt(prop.uf)} · Registro ${prop.id.slice(0, 8).toUpperCase()}</div>

    <h2>Proprietário</h2>
    <table>
      ${linha('Nome', fmt(prop.proprietarioNome))}
      ${linha('Documento', fmt(prop.proprietarioDoc))}
      ${linha('Telefone', fmt(prop.proprietarioTelefone))}
      ${linha('CAR', fmt(prop.car))}
    </table>

    <h2>Localização</h2>
    <table>
      ${linha('Coordenadas', prop.temGps ? `${prop.latitude!.toFixed(6)}, ${prop.longitude!.toFixed(6)}` : '—')}
      ${linha('Precisão', fmt(prop.precisaoM?.toFixed(1), ' m'))}
      ${linha('Altitude', fmt(prop.altitude?.toFixed(0), ' m'))}
    </table>

    <h2>Área e produção</h2>
    <table>
      ${linha('Área total', fmt(prop.areaTotalHa, ' ha'))}
      ${linha('Área produtiva', fmt(prop.areaProdutivaHa, ' ha'))}
      ${linha('Uso do solo', fmt(prop.tipoUsoSolo))}
      ${linha('Culturas', prop.culturas.length ? prop.culturas.join(', ') : '—')}
      ${linha('Irrigação', prop.irrigacao ? 'Sim' : 'Não')}
    </table>

    <h2>Socioambiental</h2>
    <table>
      ${linha('Trabalhadores', fmt(prop.numTrabalhadores))}
      ${linha('Reserva legal', prop.possuiReservaLegal ? 'Sim' : 'Não')}
      ${linha('Destino de resíduos', fmt(prop.destinoResiduos))}
      ${linha('Fonte de água', fmt(prop.fonteAgua))}
      ${linha('Observações', fmt(prop.observacoes))}
    </table>

    <h2>Anexos (${anexos.length})</h2>
    <table>${anexos.map((a) => linha(a.nomeArquivo, a.tamanhoLegivel)).join('')}</table>
    ${fotosBase64.length ? `<div class="fotos">${fotosBase64.join('')}</div>` : ''}

    <div class="rodape">
      Coletado por ${prop.coletorId} em ${prop.createdAt.toLocaleString('pt-BR')} ·
      Gerado offline em ${new Date().toLocaleString('pt-BR')}
    </div>
  </body></html>`;

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const destino = `${FileSystem.cacheDirectory}relatorio_${prop.id.slice(0, 8)}.pdf`;
  await FileSystem.moveAsync({ from: uri, to: destino });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(destino, { mimeType: 'application/pdf', dialogTitle: 'Compartilhar relatório' });
  }
  return destino;
}
