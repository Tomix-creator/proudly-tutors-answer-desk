import { NextResponse } from "next/server";
import { getAuthenticatedCaller } from "@/lib/auth";

export async function GET() {
  const caller = await getAuthenticatedCaller();
  if (!caller) {
    return NextResponse.json({ authenticated: false, caller: null }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, caller });
}
