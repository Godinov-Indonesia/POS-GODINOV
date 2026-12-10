import { NextRequest } from "next/server";
import { proxySupplierRequest } from "@/lib/api/proxy";

export async function POST(req: NextRequest) {
  return proxySupplierRequest(req, "/v1/supplier/credits/topup-mock", "POST");
}
