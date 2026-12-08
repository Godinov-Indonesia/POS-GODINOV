import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const BACKEND_BASE_URL =
  process.env.BACKEND_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8080";

export async function proxyLandlordRequest(
  req: NextRequest,
  backendPath: string,
  methodOverride?: string
) {
  const cookieStore = await cookies();
  const token = cookieStore.get("landlord_access_token")?.value;

  if (!token) {
    const response = NextResponse.json(
      { success: false, message: "Sesi tidak valid atau telah berakhir" },
      { status: 401 }
    );
    response.cookies.delete("landlord_access_token");
    return response;
  }

  const method = methodOverride || req.method;
  const url = `${BACKEND_BASE_URL}${backendPath}`;

  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);
  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  if (req.headers.get("Content-Type")) {
    headers.set("Content-Type", req.headers.get("Content-Type")!);
  } else if (method !== "GET" && method !== "DELETE") {
    headers.set("Content-Type", "application/json");
  }

  let body: BodyInit | undefined = undefined;
  if (method !== "GET" && method !== "HEAD") {
    try {
      body = await req.text();
    } catch {
      body = undefined;
    }
  }

  try {
    const backendRes = await fetch(url, {
      method,
      headers,
      body: body ? body : undefined,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    const contentType = backendRes.headers.get("content-type");
    if (contentType) {
      responseHeaders.set("Content-Type", contentType);
    }
    const idempotencyReplayed = backendRes.headers.get("x-idempotency-replayed");
    if (idempotencyReplayed) {
      responseHeaders.set("X-Idempotency-Replayed", idempotencyReplayed);
    }

    // Teruskan body tanpa parsing agar 401 non-JSON/malformed juga tetap
    // menghapus cookie, bukan berubah menjadi 502 sebelum sesi dibersihkan.
    const response = new NextResponse(backendRes.body, {
      status: backendRes.status,
      headers: responseHeaders,
    });
    if (backendRes.status === 401) {
      response.cookies.delete("landlord_access_token");
    }
    return response;
  } catch (err: unknown) {
    const error = err as Error;
    return NextResponse.json(
      {
        success: false,
        message: error.message || "Gagal menghubungkan ke backend POS-GODINOV",
      },
      { status: 502 }
    );
  }
}
