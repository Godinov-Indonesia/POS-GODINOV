import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function GET(req: NextRequest) {
  return proxySupplierRequest(req, `/v1/supplier/products${req.nextUrl.search}`);
}

export async function POST(req: NextRequest) {
  return proxySupplierRequest(req, "/v1/supplier/products", "POST");
}
