import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxySupplierRequest(req, `/v1/supplier/products/${id}`, "PUT");
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxySupplierRequest(req, `/v1/supplier/products/${id}`, "DELETE");
}
