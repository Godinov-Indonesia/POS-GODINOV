import { NextRequest, NextResponse } from "next/server";
import { BACKEND_BASE_URL } from "@/lib/api/proxy";

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const backendRes = await fetch(`${BACKEND_BASE_URL}/v1/supplier/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
    });

    const data = await backendRes.json();
    if (!backendRes.ok || !data?.data?.access_token) {
      return NextResponse.json(data, { status: backendRes.status });
    }

    const res = NextResponse.json(
      { success: true, message: data.message, data: { supplier: data.data.supplier } },
      { status: 201 }
    );
    const isProd = process.env.NODE_ENV === "production";
    res.cookies.set("supplier_access_token", data.data.access_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    if (data.data.refresh_token) {
      res.cookies.set("supplier_refresh_token", data.data.refresh_token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message || "Registrasi gagal" },
      { status: 502 }
    );
  }
}
