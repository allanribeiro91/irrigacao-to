import { useEffect, useState, type FormEvent } from "react";
import {
  FileText,
  HardDrive,
  Pencil,
  Plus,
  Trash2,
  Save,
  LoaderCircle,
  Download,
} from "lucide-react";
import { apiDownload } from "../../../../api/requests/download";
import { apiGet } from "../../../../api/requests/get";
import { apiDeleteRequest } from "../../../../api/requests/delete";
import { apiSave } from "../../../../api/functions/save";
import { getApiErrorMessage, isApiCancel } from "../../../../api/client";
import API_PATHS from "../../../../api/paths";
import { CustomSwal } from "../../../../components/CustomSwal";
import { formatFileSize } from "../../../../components/CustomInputFile/utils";
import type { CatalogFile, CatalogFilePayload } from "../type";
import "./index.css";

const tipos = {
  34: "Dados",
  35: "Dicionário de Dados",
  36: "Metadados das Fontes",
  37: "Metodologia",
  38: "Documentação Complementar",
};
const initialForm = {
  CO_IDENTIFICADOR: "",
  CO_TP_ARQUIVO: "34",
  DS_DESCRICAO: "",
  NU_REGISTROS: "",
  NU_COLUNAS: "",
  NU_ORDEM: "0",
  DS_METADADOS: "{}",
  DS_OBSERVACOES: "",
};
type FileForm = typeof initialForm;
const toForm = (item: CatalogFile): FileForm => ({
  CO_IDENTIFICADOR: item.CO_IDENTIFICADOR,
  CO_TP_ARQUIVO: String(item.CO_TP_ARQUIVO),
  DS_DESCRICAO: item.DS_DESCRICAO ?? "",
  NU_REGISTROS: String(item.NU_REGISTROS ?? ""),
  NU_COLUNAS: String(item.NU_COLUNAS ?? ""),
  NU_ORDEM: String(item.NU_ORDEM),
  DS_METADADOS: JSON.stringify(item.DS_METADADOS ?? {}, null, 2),
  DS_OBSERVACOES: item.DS_OBSERVACOES ?? "",
});

function isPublicado(item: CatalogFile): boolean {
  return Boolean(item.DT_UPLOAD && item.NO_BUCKET && item.DS_OBJECT_KEY);
}

export function CatalogFiles({
  catalogId,
  canManage,
}: {
  catalogId: number;
  canManage: boolean;
}) {
  const path = API_PATHS.CATALOG.FILES.LIST(catalogId);
  const [items, setItems] = useState<CatalogFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingIds, setDownloadingIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<CatalogFile | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FileForm>({ ...initialForm });
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarArquivos() {
      try {
        const data = await apiGet<CatalogFile[]>(path, {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setItems(data);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted && !isApiCancel(err)) {
          setError(
            getApiErrorMessage(err, "Não foi possível carregar os arquivos."),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void carregarArquivos();

    return () => controller.abort();
  }, [path]);

  function handleOpen(item: CatalogFile | null) {
    setEditing(item);
    setForm(item ? toForm(item) : { ...initialForm });
    setFile(null);
    setInputKey((k) => k + 1);
    setError(null);
    setOpen(true);
  }

  function handleChange(name: keyof FileForm, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canManage) return;
    setError(null);
    if (!editing && !file) {
      setError("Selecione um arquivo.");
      return;
    }
    if (file && (file.size <= 0 || file.size > 1024 ** 3)) {
      setError("O arquivo deve ter entre 1 byte e 1 GB.");
      return;
    }
    let metadata: Record<string, unknown>;
    try {
      metadata = JSON.parse(form.DS_METADADOS || "{}");
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
        throw new Error();
    } catch {
      setError("Informe um objeto JSON válido nos metadados.");
      return;
    }
    const payload: CatalogFilePayload = {
      CO_IDENTIFICADOR: form.CO_IDENTIFICADOR.trim(),
      CO_TP_ARQUIVO: Number(form.CO_TP_ARQUIVO),
      DS_DESCRICAO: form.DS_DESCRICAO.trim() || null,
      NU_REGISTROS: form.NU_REGISTROS === "" ? null : Number(form.NU_REGISTROS),
      NU_COLUNAS: form.NU_COLUNAS === "" ? null : Number(form.NU_COLUNAS),
      NU_ORDEM: Number(form.NU_ORDEM),
      DS_METADADOS: metadata,
      DS_OBSERVACOES: form.DS_OBSERVACOES.trim() || null,
    };
    if (
      !/^[a-z0-9]+(_[a-z0-9]+)*$/.test(payload.CO_IDENTIFICADOR) ||
      payload.CO_IDENTIFICADOR.length > 100 ||
      !Object.prototype.hasOwnProperty.call(tipos, payload.CO_TP_ARQUIVO) ||
      !Number.isSafeInteger(payload.NU_ORDEM) ||
      payload.NU_ORDEM < 0 ||
      (payload.NU_REGISTROS !== null &&
        (!Number.isSafeInteger(payload.NU_REGISTROS) ||
          payload.NU_REGISTROS < 0)) ||
      (payload.NU_COLUNAS !== null &&
        (!Number.isSafeInteger(payload.NU_COLUNAS) || payload.NU_COLUNAS < 1))
    ) {
      setError("Confira o identificador, o tipo e os campos numéricos.");
      return;
    }
    setBusy(true);
    try {
      const saved = await apiSave<FileForm, CatalogFile>({
        path: API_PATHS.CATALOG.FILES.POST(catalogId),
        pathUpdate: (id) => API_PATHS.CATALOG.FILES.PUT(catalogId, Number(id)),
        id: editing?.CO_SEQ_CATALOGO_ARQUIVO ?? null,
        formMain: form,
        dataRaw: editing ? toForm(editing) : null,
        updateMethod: "put",
        preparePayload: () => ({ ...payload }),
        prepareBody: () => {
          const body = new FormData();
          body.append("payload", JSON.stringify(payload));
          if (file) body.append("arquivo", file, file.name);
          return body;
        },
        hasExternalChanges: file !== null,
        camposObrigatorios: {
          CO_IDENTIFICADOR: "Identificador",
          CO_TP_ARQUIVO: "Tipo de arquivo",
        },
        onSuccess: (registro) => {
          setItems((prev) => [
            ...prev.filter(
              (x) =>
                x.CO_SEQ_CATALOGO_ARQUIVO !== registro.CO_SEQ_CATALOGO_ARQUIVO,
            ),
            registro,
          ]);
        },
      });
      if (saved) setOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err, "Não foi possível salvar o arquivo."));
    } finally {
      setBusy(false);
    }
  }
  async function handleDownload(item: CatalogFile) {
    const arquivoId = item.CO_SEQ_CATALOGO_ARQUIVO;

    if (!isPublicado(item) || downloadingIds.includes(arquivoId)) return;

    setDownloadingIds((prev) => [...prev, arquivoId]);
    setError(null);

    try {
      await apiDownload(
        API_PATHS.CATALOG.FILES.DOWNLOAD(catalogId, arquivoId),
        item.NO_ARQUIVO,
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Não foi possível realizar o download."),
      );
    } finally {
      setDownloadingIds((prev) => prev.filter((id) => id !== arquivoId));
    }
  }

  async function handleDelete(item: CatalogFile) {
    if (busy || !canManage) return;
    const confirmed = await CustomSwal.confirm({
      title: "Inativar arquivo",
      text: `Deseja inativar ${item.NO_ARQUIVO}? O objeto será preservado no armazenamento.`,
      icon: "warning",
      confirmButtonText: "Sim, inativar",
      confirmButtonColor: "#dc2626",
    });
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await apiDeleteRequest(
        API_PATHS.CATALOG.FILES.DELETE(catalogId, item.CO_SEQ_CATALOGO_ARQUIVO),
      );
      setItems((prev) =>
        prev.filter(
          (x) => x.CO_SEQ_CATALOGO_ARQUIVO !== item.CO_SEQ_CATALOGO_ARQUIVO,
        ),
      );
      if (editing?.CO_SEQ_CATALOGO_ARQUIVO === item.CO_SEQ_CATALOGO_ARQUIVO)
        setOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err, "Não foi possível inativar o arquivo."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="view-catalog__section catalog-files">
      <div className="catalog-files__header">
        <h3 className="view-catalog__section-title">
          <HardDrive size={16} /> Arquivos associados
        </h3>
        {canManage && !open && (
          <button
            type="button"
            disabled={busy || loading}
            onClick={() => handleOpen(null)}
          >
            <Plus size={15} /> Adicionar arquivo
          </button>
        )}
      </div>
      {error && (
        <div className="view-catalog__error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <div className="view-catalog__loading">
          <LoaderCircle className="view-catalog__spin" /> Carregando arquivos...
        </div>
      ) : !items.length && !error ? (
        <div className="view-catalog__file-empty">
          Nenhum arquivo associado.
        </div>
      ) : null}
      {open && canManage && (
        <form className="catalog-files__form" onSubmit={handleSave}>
          <h4>{editing ? `Editar ${editing.NO_ARQUIVO}` : "Novo arquivo"}</h4>
          <fieldset disabled={busy}>
            <label>
              Identificador
              <input
                required
                maxLength={100}
                pattern="[a-z0-9]+(_[a-z0-9]+)*"
                disabled={!!editing}
                value={form.CO_IDENTIFICADOR}
                onChange={(e) =>
                  handleChange("CO_IDENTIFICADOR", e.target.value)
                }
              />
            </label>
            <label>
              Tipo
              <select
                value={form.CO_TP_ARQUIVO}
                onChange={(e) => handleChange("CO_TP_ARQUIVO", e.target.value)}
              >
                {Object.entries(tipos).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="catalog-files__full">
              {editing ? "Substituir arquivo (opcional)" : "Arquivo"}
              <input
                key={inputKey}
                type="file"
                required={!editing}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="catalog-files__full">
              Descrição
              <textarea
                value={form.DS_DESCRICAO}
                onChange={(e) => handleChange("DS_DESCRICAO", e.target.value)}
              />
            </label>
            {(
              [
                ["NU_REGISTROS", "Registros", 0],
                ["NU_COLUNAS", "Colunas", 1],
                ["NU_ORDEM", "Ordem", 0],
              ] as const
            ).map(([key, label, min]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={min}
                  step={1}
                  required={key === "NU_ORDEM"}
                  value={form[key]}
                  onChange={(e) => handleChange(key, e.target.value)}
                />
              </label>
            ))}
            <label className="catalog-files__full">
              Metadados (JSON)
              <textarea
                rows={4}
                value={form.DS_METADADOS}
                onChange={(e) => handleChange("DS_METADADOS", e.target.value)}
              />
            </label>
            <label className="catalog-files__full">
              Observações
              <textarea
                value={form.DS_OBSERVACOES}
                onChange={(e) => handleChange("DS_OBSERVACOES", e.target.value)}
              />
            </label>
          </fieldset>
          <div className="catalog-files__actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" disabled={busy}>
              <Save size={15} />
              {busy ? "Salvando..." : "Salvar arquivo"}
            </button>
          </div>
        </form>
      )}
      {[...items]
        .sort(
          (a, b) =>
            a.NU_ORDEM - b.NU_ORDEM ||
            a.CO_SEQ_CATALOGO_ARQUIVO - b.CO_SEQ_CATALOGO_ARQUIVO,
        )
        .map((item) => (
          <article
            className="view-catalog__file"
            key={item.CO_SEQ_CATALOGO_ARQUIVO}
          >
            <div className="view-catalog__file-header">
              <div className="view-catalog__file-icon">
                <FileText size={22} />
              </div>
              <div className="view-catalog__file-info">
                <strong
                  className="view-catalog__file-name"
                  title={item.NO_ARQUIVO}
                >
                  {item.NO_ARQUIVO}
                </strong>
                <span className="view-catalog__label">
                  {tipos[item.CO_TP_ARQUIVO as keyof typeof tipos] ??
                    item.CO_TP_ARQUIVO}{" "}
                  · {item.NO_FORMATO} · {formatFileSize(item.NU_TAMANHO_BYTES)}
                </span>
              </div>
              {(canManage || isPublicado(item)) && (
                <div className="catalog-files__actions">
                  {isPublicado(item) && (
                    <button
                      type="button"
                      disabled={downloadingIds.includes(
                        item.CO_SEQ_CATALOGO_ARQUIVO,
                      )}
                      aria-busy={downloadingIds.includes(
                        item.CO_SEQ_CATALOGO_ARQUIVO,
                      )}
                      onClick={() => void handleDownload(item)}
                      aria-label={`Baixar ${item.NO_ARQUIVO}`}
                      title={
                        downloadingIds.includes(item.CO_SEQ_CATALOGO_ARQUIVO)
                          ? "Baixando..."
                          : "Baixar arquivo"
                      }
                    >
                      {downloadingIds.includes(item.CO_SEQ_CATALOGO_ARQUIVO) ? (
                        <LoaderCircle
                          size={15}
                          className="view-catalog__spin"
                        />
                      ) : (
                        <Download size={15} />
                      )}
                    </button>
                  )}
                  {canManage && (
                    <>
                      <button
                        type="button"
                        disabled={busy || open}
                        onClick={() => handleOpen(item)}
                        aria-label={`Editar ${item.NO_ARQUIVO}`}
                        title="Editar arquivo"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={busy || open}
                        onClick={() => void handleDelete(item)}
                        aria-label={`Inativar ${item.NO_ARQUIVO}`}
                        title="Inativar arquivo"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            {item.DS_DESCRICAO && (
              <span className="view-catalog__value">{item.DS_DESCRICAO}</span>
            )}
            <div className="view-catalog__grid view-catalog__grid--3">
              {[
                ["Identificador", item.CO_IDENTIFICADOR],
                ["Registros", item.NU_REGISTROS?.toLocaleString("pt-BR")],
                ["Colunas", item.NU_COLUNAS],
                [
                  "Upload",
                  item.DT_UPLOAD
                    ? new Date(item.DT_UPLOAD).toLocaleString("pt-BR")
                    : null,
                ],
              ].map(([label, value]) => (
                <div className="view-catalog__field" key={label}>
                  <span className="view-catalog__label">{label}</span>
                  <span className="view-catalog__value">
                    {value ?? "Não informado"}
                  </span>
                </div>
              ))}
            </div>
            <details>
              <summary>Informações técnicas</summary>
              <div className="view-catalog__value">
                Bucket: {item.NO_BUCKET}
                {"\n"}Objeto: {item.DS_OBJECT_KEY}
                {"\n"}MIME: {item.DS_CONTENT_TYPE}
                {"\n"}SHA-256: {item.DS_CHECKSUM}
                {"\n"}
                {JSON.stringify(item.DS_METADADOS, null, 2)}
                {item.DS_OBSERVACOES
                  ? `\nObservações: ${item.DS_OBSERVACOES}`
                  : ""}
              </div>
            </details>
          </article>
        ))}
    </section>
  );
}
