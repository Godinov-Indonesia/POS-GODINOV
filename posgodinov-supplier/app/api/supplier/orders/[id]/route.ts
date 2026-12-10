import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxySupplierRequest(req, `/v1/supplier/orders/${id}`);
}
