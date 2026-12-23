import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { MARGENS_RELATORIO, montarRelatorioHtml } from '@/services/relatorioHtml';

// A4 em pontos (72 por polegada); o padrão do expo-print é papel Carta.
const A4 = { width: 595, height: 842 };
const MAX_FOTOS = 9;

/**
 * PDF gerado no próprio aparelho, sem internet: todas as perguntas e respostas
 * da coleta. Abre a folha de compartilhamento (salvar em Arquivos, WhatsApp, e-mail...).
 */
export async function exportarRelatorio(prop: Propriedade, anexos: Anexo[]) {
  const fotos = anexos.filter((a) => a.categoria === 'foto' && a.uriThumb).slice(0, MAX_FOTOS);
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

  // No iOS a margem vai pela opção do expo-print; no Android, pelo @page do HTML.
  const ios = Platform.OS === 'ios';
  const { html, nomeArquivo } = await montarRelatorioHtml(prop, anexos, { fotosHtml, margemNoHtml: !ios });
  const { uri } = await Print.printToFileAsync({
    html,
    base64: false,
    ...A4,
    ...(ios ? { margins: MARGENS_RELATORIO } : {}),
  });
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
