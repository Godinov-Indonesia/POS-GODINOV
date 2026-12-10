import { ApiResponse, UploadSignatureResponse } from "@/lib/types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(endpoint, {
    ...options,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && typeof window !== "undefined") {
    window.location.href = "/login?expired=1";
    throw new ApiError("Sesi berakhir", 401);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.message || "Permintaan gagal", res.status);
  }
  return data as T;
}

export async function uploadImageDirect(
  file: File,
  purpose: "products" | "ads" | "profiles" = "products"
): Promise<string> {
  const sigRes = await apiClient<ApiResponse<UploadSignatureResponse>>(
    "/api/supplier/uploads/signature",
    {
      method: "POST",
      body: JSON.stringify({ purpose }),
    }
  );
  const sig = sigRes.data;
  if (!sig) throw new Error("Signature upload tidak tersedia");

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.api_key);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("folder", sig.folder);

  const cloudRes = await fetch(
    `https://api.cloudinary.com/v1_1/${sig.cloud_name}/image/upload`,
    { method: "POST", body: form }
  );
  const cloudJson = await cloudRes.json();
  if (!cloudRes.ok || !cloudJson?.secure_url) {
    throw new Error(cloudJson?.error?.message || "Gagal mengunggah gambar ke Cloudinary");
  }
  return cloudJson.secure_url as string;
}
