import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { kv } from '@/storage/prefs';

/**
 * Entrada com Face ID, Touch ID ou digital.
 *
 * Ao ativar, o CPF e a senha ficam no Keychain (iOS) / Keystore (Android),
 * presos a este aparelho e só disponíveis com a tela de bloqueio configurada.
 * O app só lê essas credenciais depois que a biometria confirma o usuário, e
 * então faz o login normal na API. Assim a entrada continua funcionando depois
 * de "Sair" (que encerra a sessão no servidor) e deixa de funcionar sozinha se
 * a senha mudar: nesse caso o app apaga as credenciais e pede a senha de novo.
 */

const CHAVE_CREDENCIAIS = 'bio.credenciais';
const CHAVE_ATIVA = 'bio.ativa';
const CHAVE_OFERECIDA = 'bio.oferecida';
const CHAVE_CPF = 'bio.cpf';

const OPCOES_COFRE: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
};

export type TipoBiometria = 'face' | 'digital' | 'iris' | 'generica';

export type InfoBiometria = {
  /** Aparelho tem sensor e há rosto ou digital cadastrados. */
  disponivel: boolean;
  tipo: TipoBiometria;
  /** Nome para mostrar ao usuário: "Face ID", "Touch ID", "digital"... */
  nome: string;
};

const INDISPONIVEL: InfoBiometria = { disponivel: false, tipo: 'generica', nome: 'biometria' };

export async function infoBiometria(): Promise<InfoBiometria> {
  if (Platform.OS === 'web') return INDISPONIVEL;
  try {
    const [hardware, cadastrada, tipos] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const T = LocalAuthentication.AuthenticationType;
    let tipo: TipoBiometria = 'generica';
    if (tipos.includes(T.FACIAL_RECOGNITION)) tipo = 'face';
    else if (tipos.includes(T.FINGERPRINT)) tipo = 'digital';
    else if (tipos.includes(T.IRIS)) tipo = 'iris';

    const ios = Platform.OS === 'ios';
    const nome =
      tipo === 'face' ? (ios ? 'Face ID' : 'reconhecimento facial')
      : tipo === 'digital' ? (ios ? 'Touch ID' : 'digital')
      : tipo === 'iris' ? 'íris'
      : 'biometria';

    return { disponivel: hardware && cadastrada, tipo, nome };
  } catch {
    return INDISPONIVEL;
  }
}

/** CPF da conta que ligou a biometria neste aparelho (não é segredo: aparece na tela). */
export function cpfDaBiometria(): string {
  return kv.getString(CHAVE_CPF) ?? '';
}

/** A entrada por biometria está ligada neste aparelho. */
export function biometriaAtiva(): boolean {
  return kv.getBoolean(CHAVE_ATIVA) ?? false;
}

/** O app já perguntou se o usuário quer usar biometria (para não insistir). */
export function biometriaJaOferecida(): boolean {
  return kv.getBoolean(CHAVE_OFERECIDA) ?? false;
}

export function marcarBiometriaOferecida() {
  kv.set(CHAVE_OFERECIDA, true);
}

/** Pede a biometria. Retorna true só se o usuário foi confirmado. */
export async function confirmarIdentidade(mensagem: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: mensagem,
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar código do aparelho',
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}

/** Liga a biometria guardando as credenciais no cofre do aparelho. */
export async function ativarBiometria(cpf: string, senha: string, nomeBiometria: string): Promise<boolean> {
  const ok = await confirmarIdentidade(`Ativar ${nomeBiometria} no PDS Coleta`);
  if (!ok) return false;
  await SecureStore.setItemAsync(CHAVE_CREDENCIAIS, JSON.stringify({ cpf, senha }), OPCOES_COFRE);
  kv.set(CHAVE_CPF, cpf);
  kv.set(CHAVE_ATIVA, true);
  kv.set(CHAVE_OFERECIDA, true);
  return true;
}

/** Desliga a biometria e apaga as credenciais guardadas. */
export async function desativarBiometria() {
  kv.set(CHAVE_ATIVA, false);
  kv.delete(CHAVE_CPF);
  await SecureStore.deleteItemAsync(CHAVE_CREDENCIAIS, OPCOES_COFRE).catch(() => {});
}

/**
 * Confirma a biometria e devolve as credenciais guardadas.
 * null = usuário cancelou ou não há nada guardado.
 */
export async function credenciaisPorBiometria(nomeBiometria: string): Promise<{ cpf: string; senha: string } | null> {
  if (!biometriaAtiva()) return null;
  const ok = await confirmarIdentidade(`Entrar no PDS Coleta com ${nomeBiometria}`);
  if (!ok) return null;
  const bruto = await SecureStore.getItemAsync(CHAVE_CREDENCIAIS, OPCOES_COFRE).catch(() => null);
  if (!bruto) {
    await desativarBiometria();
    return null;
  }
  try {
    const c = JSON.parse(bruto);
    return typeof c?.cpf === 'string' && typeof c?.senha === 'string' ? c : null;
  } catch {
    return null;
  }
}

/** Atualiza a senha guardada depois de um login com senha (se a biometria estiver ligada). */
export async function atualizarCredenciaisSeAtiva(cpf: string, senha: string) {
  if (!biometriaAtiva()) return;
  if (cpfDaBiometria() !== cpf) {
    // Outra pessoa entrou neste aparelho: a biometria era da conta anterior.
    await desativarBiometria();
    kv.set(CHAVE_OFERECIDA, false);
    return;
  }
  await SecureStore.setItemAsync(CHAVE_CREDENCIAIS, JSON.stringify({ cpf, senha }), OPCOES_COFRE).catch(() => {});
}
