import apiClient, { getApiErrorMessage } from "../client";


export async function apiDownload(
  path: string,
  filename: string,
): Promise<void> {
  try {
    const response = await apiClient.get<Blob>(path, {
      responseType: "blob",
      timeout: 0,
    });

    const url = URL.createObjectURL(response.data);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    try {
      link.click();
    } finally {
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }
  } catch (error) {
    throw new Error(getApiErrorMessage(error), {
        cause: error,
    });
  }
}