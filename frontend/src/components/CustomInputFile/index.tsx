import React, { useEffect, useRef, useState } from "react";

import {
  FileText,
  Lock,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";

import { formatFileSize, validateFile } from "./utils";

import "./index.css";

export interface ExistingFile {
  name: string;
  size?: number | null;
  contentType?: string | null;
}

export interface CustomInputFileProps {
  id?: string;
  name: string;
  title?: string;

  value?: File | null;
  existingFile?: ExistingFile | null;

  onChange?: (file: File | null) => void;
  onRemove?: () => void;

  accept?: string;
  maxSizeBytes?: number;

  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;

  placeholder?: string;
  hint?: string;

  className?: string;
  inputClassName?: string;

  error?: React.ReactNode;
  errorId?: string;

  "data-testid"?: boolean | string;

  titleStrong?: boolean;
  noTitle?: boolean;
}

const CustomInputFile: React.FC<CustomInputFileProps> = ({
  id,
  name,
  title,

  value = null,
  existingFile = null,

  onChange,
  onRemove,

  accept,
  maxSizeBytes,

  readOnly = false,
  disabled = false,
  required = false,

  placeholder = "Clique para selecionar um arquivo",
  hint,

  className = "",
  inputClassName = "",

  error,
  errorId,

  "data-testid": dataTestId = true,

  titleStrong = false,
  noTitle = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const [internalError, setInternalError] = useState<string | null>(null);

  const controlId = id ?? name;

  const message = error || internalError;
  const hasError = Boolean(message);

  const messageId = errorId ?? `${controlId}-error`;
  const hintId = `${controlId}-hint`;

  const isLocked = readOnly || disabled;

  const currentFile = value ?? existingFile;
  const hasFile = Boolean(currentFile);
  const isNewFile = value !== null;

  const canSelect = !isLocked && Boolean(onChange);
  const canRemove = !isLocked && Boolean(onRemove);

  const fileName = currentFile?.name ?? "";

  const fileSize =
    currentFile?.size !== null && currentFile?.size !== undefined
      ? formatFileSize(currentFile.size)
      : null;

  const describedBy =
    [hasError ? messageId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const testId =
    typeof dataTestId === "string"
      ? dataTestId
      : dataTestId
        ? `input-file-${controlId}`
        : undefined;

  useEffect(() => {
    if (value === null && inputRef.current) {
      inputRef.current.value = "";
    }
  }, [value]);

  function openFileDialog() {
    if (!canSelect) return;

    inputRef.current?.click();
  }

  const handleChange: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    if (!canSelect) return;

    const file = event.target.files?.[0];

    // Permite selecionar novamente o mesmo arquivo.
    event.target.value = "";

    if (!file) return;

    const validationError = validateFile(file, accept, maxSizeBytes);

    if (validationError) {
      setInternalError(validationError);
      return;
    }

    setInternalError(null);

    onChange?.(file);
  };

  function handleClearSelection() {
    if (!canSelect) return;

    setInternalError(null);

    if (inputRef.current) {
      inputRef.current.value = "";
    }

    onChange?.(null);
  }

  function handleRemoveExisting() {
    if (!canRemove) return;

    setInternalError(null);

    onRemove?.();
  }

  const controlClasses = [
    "custom-input-file__control",
    hasFile && "custom-input-file__control--filled",
    readOnly && "custom-input-file__control--readonly",
    disabled && "custom-input-file__control--disabled",
    hasError && "custom-input-file__control--error",
    inputClassName,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`custom-input-file ${className}`}>
      {!noTitle && title && (
        <label
          htmlFor={controlId}
          className={[
            "custom-input-file__label",
            (required || titleStrong) && "custom-input-file__label--strong",
          ]
            .filter(Boolean)
            .join(" ")}
          data-testid={testId ? `${testId}-label` : undefined}
        >
          <span>{title}</span>

          {required && (
            <span className="custom-input-file__required" aria-hidden="true">
              *
            </span>
          )}

          {readOnly && (
            <Lock
              size={12}
              className="custom-input-file__lock"
              aria-label="Somente leitura"
            />
          )}
        </label>
      )}

      <input
        ref={inputRef}
        id={controlId}
        name={name}
        type="file"
        accept={accept}
        disabled={!canSelect}
        onChange={handleChange}
        className="custom-input-file__native"
        aria-label={title ?? "Selecionar arquivo"}
        aria-invalid={hasError || undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        data-testid={testId}
        tabIndex={-1}
      />

      {!hasFile ? (
        <button
          type="button"
          className={controlClasses}
          onClick={openFileDialog}
          disabled={!canSelect}
          aria-describedby={describedBy}
          data-testid={testId ? `${testId}-select` : undefined}
        >
          <UploadCloud
            size={26}
            className="custom-input-file__upload-icon"
            aria-hidden="true"
          />

          <span className="custom-input-file__placeholder">
            {isLocked ? "Nenhum arquivo disponível" : placeholder}
          </span>

          {maxSizeBytes !== undefined && !isLocked && (
            <span className="custom-input-file__limit">
              Tamanho máximo: {formatFileSize(maxSizeBytes)}
            </span>
          )}
        </button>
      ) : (
        <div className={controlClasses}>
          <div className="custom-input-file__preview">
            <div className="custom-input-file__file-icon">
              <FileText size={22} aria-hidden="true" />
            </div>

            <div className="custom-input-file__information">
              <span
                className="custom-input-file__name"
                title={fileName}
                data-testid={testId ? `${testId}-name` : undefined}
              >
                {fileName}
              </span>

              <div className="custom-input-file__details">
                {fileSize && <span>{fileSize}</span>}

                {fileSize && <span aria-hidden="true">·</span>}

                <span>
                  {isNewFile
                    ? "Novo arquivo selecionado"
                    : "Arquivo armazenado"}
                </span>
              </div>
            </div>
          </div>

          {!isLocked && (
            <div className="custom-input-file__actions">
              {canSelect && (
                <button
                  type="button"
                  className="custom-input-file__action"
                  onClick={openFileDialog}
                  title="Substituir arquivo"
                  aria-label="Substituir arquivo"
                  data-testid={testId ? `${testId}-replace` : undefined}
                >
                  <RefreshCw size={16} />
                </button>
              )}

              {isNewFile && canSelect && (
                <button
                  type="button"
                  className={[
                    "custom-input-file__action",
                    "custom-input-file__action--danger",
                  ].join(" ")}
                  onClick={handleClearSelection}
                  title="Cancelar seleção"
                  aria-label="Cancelar seleção"
                  data-testid={testId ? `${testId}-clear` : undefined}
                >
                  <X size={17} />
                </button>
              )}

              {!isNewFile && canRemove && (
                <button
                  type="button"
                  className={[
                    "custom-input-file__action",
                    "custom-input-file__action--danger",
                  ].join(" ")}
                  onClick={handleRemoveExisting}
                  title="Remover arquivo"
                  aria-label="Remover arquivo"
                  data-testid={testId ? `${testId}-remove` : undefined}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {hint && (
        <small id={hintId} className="custom-input-file__hint">
          {hint}
        </small>
      )}

      {hasError && (
        <div id={messageId} className="custom-input-file__error" role="alert">
          {message}
        </div>
      )}
    </div>
  );
};

export default CustomInputFile;
