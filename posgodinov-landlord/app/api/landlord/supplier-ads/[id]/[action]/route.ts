import { NextRequest, NextResponse } from "next/server";
import { proxyLandlordRequest } from "@/lib/api/proxy";

const ALLOWED = new Set(["approve", "reject", "takedown"]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await params;
  if (!ALLOWED.has(action)) {
    return NextResponse.json(
      { success: false, message: "Aksi moderasi iklan tidak valid" },
      { status: 400 }
    );
  }
  return proxyLandlordRequest(req, `/v1/landlord/supplier-ads/${id}/${action}`, "POST");
}
