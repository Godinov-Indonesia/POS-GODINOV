import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxySupplierRequest(req, `/v1/supplier/ads/${id}/pause`, "POST");
}
