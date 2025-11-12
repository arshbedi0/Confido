import { NextResponse } from "next/server";
import { getFeedbackByInterviewId } from "@/lib/actions/general.action";

export async function GET(
  request: Request,
  { params }: { params: { interviewId: string; userId: string } }
) {
  try {
    const { searchParams } = new URL(request.url);
    const interviewId = searchParams.get("interviewId");
    const userId = searchParams.get("userId");

    if (!interviewId || !userId) {
      return NextResponse.json(
        { success: false, error: "Missing required parameters" },
        { status: 400 }
      );
    }

    const feedback = await getFeedbackByInterviewId({
      interviewId,
      userId,
    });

    return NextResponse.json({ success: true, data: feedback });
  } catch (error: any) {
    console.error("Error fetching feedback:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch feedback" },
      { status: 500 }
    );
  }
}