import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

export const BACKEND_BASE_URL =
  process.env.BACKEND_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8080";

export async function proxySupplierRequest(
  req: NextRequest,
  backendPath: string,
  methodOverride?: string
) {
  const cookieStore = await cookies();
  const token = cookieStore.get("supplier_access_token")?.value;

  if (!token) {
    const res = NextResponse.json(
      { success: false, message: "Sesi supplier berakhir, silakan login ulang" },
      { status: 401 }
    );
    res.cookies.delete("supplier_access_token");
    return res;
  }

  const method = methodOverride || req.method;
  const url = `${BACKEND_BASE_URL}${backendPath}`;

  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);
  if (req.headers.get("Content-Type")) {
    headers.set("Content-Type", req.headers.get("Content-Type")!);
  } else if (method !== "GET" && method !== "DELETE") {
    headers.set("Content-Type", "application/json");
  }

  let body: string | undefined;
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
      body: body || undefined,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    const ct = backendRes.headers.get("content-type");
    if (ct) responseHeaders.set("Content-Type", ct);

    const res = new NextResponse(backendRes.body, {
      status: backendRes.status,
      headers: responseHeaders,
    });
    if (backendRes.status === 401) {
      res.cookies.delete("supplier_access_token");
    }
    return res;
  } catch (err) {
    const e = err as Error;
    return NextResponse.json(
      { success: false, message: `Gagal terhubung ke backend: ${e.message}` },
      { status: 502 }
    );
  }
}
