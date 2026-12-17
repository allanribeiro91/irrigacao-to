import { Colecao, database, Q } from './colecao';
import Propriedade from './models/Propriedade';
import Anexo from './models/Anexo';
import FilaSync from './models/FilaSync';

export const propriedadesCollection = new Colecao(Propriedade);
export const anexosCollection = new Colecao(Anexo);
export const filaCollection = new Colecao(FilaSync);

export { database, Q, Propriedade, Anexo, FilaSync };
