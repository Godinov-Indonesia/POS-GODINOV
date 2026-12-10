import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function GET(req: NextRequest) {
  return proxySupplierRequest(req, "/v1/supplier/profile");
}

export async function PUT(req: NextRequest) {
  return proxySupplierRequest(req, "/v1/supplier/profile", "PUT");
}
