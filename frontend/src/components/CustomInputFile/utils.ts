export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";

  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB", "TB"];

  const index = Math.min(
    Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024))),
    units.length - 1,
  );

  const size = bytes / Math.pow(1024, index);

  return `${size.toLocaleString("pt-BR", {
    maximumFractionDigits: index === 0 ? 0 : 2,
  })} ${units[index]}`;
}

export function isAcceptedFile(file: File, accept?: string): boolean {
  if (!accept?.trim()) return true;

  const acceptedTypes = accept
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  if (acceptedTypes.length === 0) return true;

  const fileName = file.name.toLowerCase();
  const fileType = file.type.toLowerCase();

  return acceptedTypes.some((type) => {
    // Qualquer tipo de arquivo
    if (type === "*/*") {
      return true;
    }

    // Extensão: .csv, .xlsx, .geojson
    if (type.startsWith(".")) {
      return fileName.endsWith(type);
    }

    // Grupo MIME: image/*, text/*
    if (type.endsWith("/*")) {
      return fileType.startsWith(type.slice(0, -1));
    }

    // Tipo MIME específico
    return fileType === type;
  });
}

export function validateFile(
  file: File,
  accept?: string,
  maxSizeBytes?: number,
): string | null {
  if (file.size === 0) {
    return "O arquivo selecionado está vazio.";
  }

  if (maxSizeBytes !== undefined && file.size > maxSizeBytes) {
    return `O arquivo excede o tamanho máximo de ${formatFileSize(
      maxSizeBytes,
    )}.`;
  }

  if (!isAcceptedFile(file, accept)) {
    return "O formato do arquivo não é permitido.";
  }

  return null;
}
