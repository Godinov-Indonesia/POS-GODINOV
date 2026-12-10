import { NextRequest, NextResponse } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

const ALLOWED = new Set(["process", "ship", "cancel"]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await params;
  if (!ALLOWED.has(action)) {
    return NextResponse.json({ success: false, message: "Aksi tidak valid" }, { status: 400 });
  }
  return proxySupplierRequest(req, `/v1/supplier/orders/${id}/${action}`, "POST");
}
