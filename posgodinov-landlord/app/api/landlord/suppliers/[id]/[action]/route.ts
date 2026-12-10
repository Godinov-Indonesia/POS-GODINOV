import { NextRequest, NextResponse } from "next/server";
import { proxyLandlordRequest } from "@/lib/api/proxy";

const ALLOWED_ACTIONS = new Set(["verify", "reject", "suspend"]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await params;
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json(
      { success: false, message: "Aksi moderasi tidak dikenal" },
      { status: 400 }
    );
  }
  return proxyLandlordRequest(req, `/v1/landlord/suppliers/${id}/${action}`, "POST");
}
