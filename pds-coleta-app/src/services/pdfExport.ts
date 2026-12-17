import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { montarRelatorioHtml } from '@/services/relatorioHtml';

/**
 * PDF gerado no próprio aparelho, sem internet: todas as perguntas e respostas
 * da coleta. Abre a folha de compartilhamento (salvar em Arquivos, WhatsApp, e-mail...).
 */
export async function exportarRelatorio(prop: Propriedade, anexos: Anexo[]) {
  const fotos = anexos.filter((a) => a.categoria === 'foto' && a.uriThumb).slice(0, 4);
  const fotosHtml = (
    await Promise.all(
      fotos.map(async (f) => {
        try {
          const b64 = await FileSystem.readAsStringAsync(f.uriThumb!, { encoding: FileSystem.EncodingType.Base64 });
          return `<img src="data:image/jpeg;base64,${b64}" />`;
        } catch {
          return '';
        }
      }),
    )
  ).filter(Boolean);

  const { html, nomeArquivo } = await montarRelatorioHtml(prop, anexos, { fotosHtml });
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const destino = `${FileSystem.cacheDirectory}${nomeArquivo}`;
  await FileSystem.deleteAsync(destino, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to: destino });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(destino, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Compartilhar relatório da coleta',
    });
  }
  return destino;
}
