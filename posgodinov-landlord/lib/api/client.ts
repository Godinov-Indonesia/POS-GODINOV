import { ApiErrorResponse } from "../types";

let redirectingToLogin = false;

export class ApiError extends Error {
  statusCode: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(message: string, statusCode: number, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface ApiClientOptions extends RequestInit {
  idempotencyKey?: string;
}

export function createIdempotencyKey(prefix = "landlord"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function apiClient<T>(
  endpoint: string,
  options: ApiClientOptions = {}
): Promise<T> {
  const { idempotencyKey, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});
  if (!headers.has("Content-Type") && !(fetchOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }

  const response = await fetch(endpoint, {
    ...fetchOptions,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    // Hard replace membuang halaman terlindungi dan cache query dari sesi lama.
    // Middleware tetap membersihkan cookie jika response API tidak sempat melakukannya.
    if (response.status === 401 && typeof window !== "undefined" && !redirectingToLogin) {
      redirectingToLogin = true;
      window.location.replace("/login?expired=1");
    }

    let errorMsg = `Request gagal dengan status ${response.status}`;
    let code: string | undefined;
    let details: Record<string, unknown> | undefined;

    try {
      const errData: ApiErrorResponse = await response.json();
      if (errData.message) errorMsg = errData.message;
      else if (errData.error) errorMsg = errData.error;
      code = errData.code;
      details = errData.details;
    } catch {
      // Fallback text
    }

    throw new ApiError(errorMsg, response.status, code, details);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}
