// Cliente HTTP mínimo hacia la API FastAPI. La URL sale SOLO de NEXT_PUBLIC_API_URL
// (local: http://localhost:8000 · producción: https://empatia-api.vercel.app).
// Las rutas se escriben sin prefijo («/consulta») y aquí se antepone /api/v1.

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Cuerpo JSON de la respuesta de error (p. ej. la alerta de duplicado del 409). */
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const PREFIX = "/api/v1";

function baseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new ApiError(0, "Falta configurar NEXT_PUBLIC_API_URL");
  return url.replace(/\/$/, "");
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH";
  /** Objeto JSON o FormData (multipart: el navegador pone el Content-Type con su boundary). */
  body?: unknown;
  token?: string;
  query?: Record<string, string | undefined>;
  signal?: AbortSignal;
}

/** El `detail` de FastAPI puede ser texto en español o la lista de errores de validación (422). */
function detailMessage(status: number, payload: unknown): string {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  const message = (payload as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((d) => (typeof d === "object" && d && "msg" in d ? String((d as { msg: unknown }).msg) : ""))
      .filter(Boolean);
    if (messages.length) return `Revisa los datos: ${messages.join(" · ")}`;
  }
  if (status >= 500) return "El servidor tuvo un problema. Intenta de nuevo en un momento.";
  return `La API respondió ${status}`;
}

async function send(path: string, options: RequestOptions, accept: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept };
  const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) if (value) params.set(key, value);
  const qs = params.size ? `?${params}` : "";

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${PREFIX}${path}${qs}`, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
      signal: options.signal,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "No hay conexión con el servidor. Revisa tu señal e intenta de nuevo.");
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new ApiError(response.status, detailMessage(response.status, payload), payload);
  }
  return response;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options, "application/json");
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Descarga un archivo (p. ej. el informe de errores de un lote) y lo entrega como Blob. */
export async function apiDownload(path: string, options: RequestOptions = {}): Promise<Blob> {
  const response = await send(path, options, "*/*");
  return response.blob();
}
