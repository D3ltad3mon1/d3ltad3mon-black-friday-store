import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// The treasure hunt was removed (2026-12-11). This stub keeps the old
// endpoint from doing anything if an old client still calls it.
const GONE = { error: "The treasure hunt has been removed." };

export async function GET() {
  return NextResponse.json(GONE, { status: 410 });
}

export async function POST() {
  return NextResponse.json(GONE, { status: 410 });
}
