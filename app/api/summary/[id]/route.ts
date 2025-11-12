import { generateSummaryReport } from "@/lib/actions/general.action";
import { getCurrentUser } from "@/lib/actions/auth.action";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const interviewId = (await params).id;

    // Get current user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Generate summary report
    const result = await generateSummaryReport({
      interviewId,
      userId: user.id!,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to generate summary" },
        { status: 500 }
      );
    }

    return NextResponse.json({ summary: result.summary });
  } catch (error) {
    console.error("API route error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
