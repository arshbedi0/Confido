import dayjs from "dayjs";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";

import {
  getFeedbackByInterviewId,
  getInterviewById,
} from "@/lib/actions/general.action";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/actions/auth.action";
import RetakeInterviewButton from "@/components/RetakeInterviewButton";

const Feedback = async ({ params }: RouteParams) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const interview = await getInterviewById(id);
  if (!interview) redirect("/");

  const feedback = await getFeedbackByInterviewId({
    interviewId: id,
    userId: user?.id!,
  });

  // Prepare face emotion summary if available. Support both legacy array format and new { raw, analysis } format.
  let faceEmotionSummary: any = null;
  let faceEmotionAnalysisDetailed: any = null;

  if (feedback?.faceEmotionAnalysis) {
    // new structured format: { raw, analysis }
    if (feedback.faceEmotionAnalysis.analysis) {
      faceEmotionAnalysisDetailed = feedback.faceEmotionAnalysis.analysis;
      faceEmotionSummary = {
        counts: faceEmotionAnalysisDetailed.emotionCounts || {},
        avgConfidence: faceEmotionAnalysisDetailed.averageConfidence || 0,
        totalSamples: faceEmotionAnalysisDetailed.totalSamples || 0,
        detectionRatePercent: faceEmotionAnalysisDetailed.detectionRatePercent || 0,
        dominantOverall: faceEmotionAnalysisDetailed.dominantOverall || null,
        topEmotions: faceEmotionAnalysisDetailed.topEmotions || [],
        transitions: faceEmotionAnalysisDetailed.transitions || 0,
        stability: faceEmotionAnalysisDetailed.stability || 0,
        longestRunSecs: faceEmotionAnalysisDetailed.longestRunSecs || {},
        segments: faceEmotionAnalysisDetailed.segments || [],
        humanSummary: faceEmotionAnalysisDetailed.humanSummary || null,
      };
    } else if (Array.isArray(feedback.faceEmotionAnalysis)) {
      // legacy array where faceEmotionAnalysis is an array of samples
      const arr = feedback.faceEmotionAnalysis as any[];
      const counts: Record<string, number> = {};
      let totalConf = 0;
      arr.forEach((r) => {
        const dom = r.dominant || "unknown";
        counts[dom] = (counts[dom] || 0) + 1;
        totalConf += typeof r.confidence === "number" ? r.confidence : 0;
      });
      faceEmotionSummary = { counts, avgConfidence: arr.length ? totalConf / arr.length : 0 };
    }
  }

  return (
    <section className="section-feedback">
      <div className="flex flex-row justify-center">
        <h1 className="text-4xl font-semibold">
          Feedback on the Interview -{" "}
          <span className="capitalize">{interview.role}</span> Interview
        </h1>
      </div>

      {/* Face Emotion Summary moved below Sentiment Analysis for better flow */}

      <div className="flex flex-row justify-center ">
        <div className="flex flex-row gap-5">
          {/* Overall Impression */}
          <div className="flex flex-row gap-2 items-center">
            <Image src="/star.svg" width={22} height={22} alt="star" />
            <p>
              Overall Impression:{" "}
              <span className="text-primary-200 font-bold">
                {feedback?.totalScore}
              </span>
              /100
            </p>
          </div>

          {/* Date */}
          <div className="flex flex-row gap-2">
            <Image src="/calendar.svg" width={22} height={22} alt="calendar" />
            <p>
              {feedback?.createdAt
                ? dayjs(feedback.createdAt).format("MMM D, YYYY h:mm A")
                : "N/A"}
            </p>
          </div>
        </div>
      </div>

      <hr />

      <p>{feedback?.finalAssessment}</p>

      {/* Interview Breakdown */}
      <div className="flex flex-col gap-4">
        <h2>Breakdown of the Interview:</h2>
        {feedback?.categoryScores?.map((category, index) => (
          <div key={index}>
            <p className="font-bold">
              {index + 1}. {category.name} ({category.score}/100)
            </p>
            <p>{category.comment}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <h3>Strengths</h3>
        <ul>
          {feedback?.strengths?.map((strength, index) => (
            <li key={index}>{strength}</li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <h3>Areas for Improvement</h3>
        <ul>
          {feedback?.areasForImprovement?.map((area, index) => (
            <li key={index}>{area}</li>
          ))}
        </ul>
      </div>

      {feedback?.sentimentAnalysis && (
        <div className="flex flex-col gap-6">
          <h3>Sentiment Analysis</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-dark-200 p-4 rounded-lg">
              <h4 className="text-lg font-semibold mb-2">Overall Sentiment</h4>
              <p className="text-primary-200">
                {feedback.sentimentAnalysis.average > 0.2 ? "Positive" :
                 feedback.sentimentAnalysis.average < -0.2 ? "Negative" : "Neutral"}
                 ({feedback.sentimentAnalysis.average.toFixed(2)})
              </p>
            </div>

            <div className="bg-dark-200 p-4 rounded-lg">
              <h4 className="text-lg font-semibold mb-2">Response Breakdown</h4>
              <ul className="space-y-1">
                <li className="text-success-100">
                  Positive: {feedback.sentimentAnalysis.counts.positive}
                </li>
                <li className="text-light-100">
                  Neutral: {feedback.sentimentAnalysis.counts.neutral}
                </li>
                <li className="text-destructive-100">
                  Negative: {feedback.sentimentAnalysis.counts.negative}
                </li>
              </ul>
            </div>

            <div className="bg-dark-200 p-4 rounded-lg">
              <h4 className="text-lg font-semibold mb-2">Emotional Pattern</h4>
              <p>{feedback.sentimentAnalysis.average > 0.5 ? "Very confident and enthusiastic" :
                  feedback.sentimentAnalysis.average > 0.2 ? "Positive and engaged" :
                  feedback.sentimentAnalysis.average < -0.5 ? "Shows signs of anxiety or uncertainty" :
                  feedback.sentimentAnalysis.average < -0.2 ? "Slight nervousness detected" :
                  "Maintained a balanced, professional tone"}</p>
            </div>
          </div>

          <div className="bg-dark-200 p-4 rounded-lg">
            <h4 className="text-lg font-semibold mb-4">Sentiment Flow</h4>
            <div className="flex flex-wrap gap-2">
              {feedback.sentimentAnalysis.details.map((detail: any, index: number) => (
                <div 
                  key={index} 
                  className={`h-2 w-8 rounded ${
                    detail.sentiment === "positive" ? "bg-success-100" :
                    detail.sentiment === "negative" ? "bg-destructive-100" :
                    "bg-light-400"
                  }`}
                  title={`Response ${index + 1}: ${detail.sentiment} (${(detail.score || 0).toFixed(2)})`}
                />
              ))}
            </div>
          </div>

          {/* Expanded sentiment details (from LLM) */}
          <div className="bg-dark-200 p-4 rounded-lg mt-4">
            <h4 className="text-lg font-semibold mb-2">Sentiment Summary</h4>
            {feedback.sentimentAnalysis.summary_long ? (
              <p className="mb-3">{feedback.sentimentAnalysis.summary_long}</p>
            ) : (
              <p className="mb-3">{feedback.sentimentAnalysis.summary}</p>
            )}

            <h5 className="text-md font-semibold mt-2 mb-2">Per-response details</h5>
            <div className="flex flex-col gap-3">
              {feedback.sentimentAnalysis.details.map((detail: any, idx: number) => (
                <div key={idx} className="p-3 bg-dark-100 rounded">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">Response {idx + 1}</p>
                      <p className="text-sm">
                        Sentiment: <span className="font-semibold">{detail.sentiment}</span>
                        {' '}• Score: <span className="font-semibold">{detail.score.toFixed(2)}</span>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {(detail.labels || []).map((l: any, li: number) => (
                        <span key={li} className="text-xs px-2 py-1 bg-light-400 rounded">{l}</span>
                      ))}
                    </div>
                  </div>

                  {detail.summary && <p className="mt-2">{detail.summary}</p>}
                  {detail.summary_long && <p className="mt-2 text-sm text-light-200">{detail.summary_long}</p>}

                    {detail.evidence && detail.evidence.length > 0 && (
                    <div className="mt-2">
                      <p className="font-semibold">Evidence</p>
                      <ul className="list-disc pl-5">
                        {detail.evidence.map((evid: any, ei: number) => (
                          <li key={ei}>
                            <p className="text-sm">"{evid.text}"</p>
                            <p className="text-xs text-light-200">Impact: {evid.impact} {evid.confidence ? `• confidence: ${evid.confidence.toFixed(2)}` : ''}</p>
                            {evid.reason && <p className="text-xs mt-1">{evid.reason}</p>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detail.suggestedActions && detail.suggestedActions.length > 0 && (
                    <div className="mt-2">
                      <p className="font-semibold">Suggested actions</p>
                      <ul className="list-disc pl-5">
                        {detail.suggestedActions.map((a: any, ai: number) => (
                          <li key={ai} className="text-sm">{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>
              ))}
            </div>

            {/* Raw model output for debugging (collapsible) */}
            {feedback.sentimentAnalysis.details.some((d: any) => d.raw) && (
              <details className="mt-4 p-2 bg-dark-100 rounded">
                <summary className="cursor-pointer font-medium">Show raw model outputs</summary>
                <div className="mt-2 text-xs whitespace-pre-wrap">
                  {feedback.sentimentAnalysis.details.map((d: any, i: number) => (
                    <div key={i} className="mb-2">
                      <p className="font-semibold">Response {i + 1} raw:</p>
                      <pre className="text-xs">{d.raw || 'N/A'}</pre>
                    </div>
                  ))}
                </div>
              </details>
            )}

          </div>
        </div>
      )}

      {faceEmotionSummary && (
        <div className="mt-6 bg-dark-200 p-4 rounded-lg">
          <h3 className="text-lg font-semibold mb-2">Face Emotion Summary</h3>
          {faceEmotionSummary.totalSamples !== undefined && (
            <p className="mb-1">Samples: {faceEmotionSummary.totalSamples} • Detection rate: {faceEmotionSummary.detectionRatePercent?.toFixed?.(1) ?? '--'}%</p>
          )}
          <p className="mb-2">Average confidence: {(faceEmotionSummary.avgConfidence ?? 0).toFixed(2)}</p>

          {faceEmotionSummary.humanSummary && (
            <p className="mb-2 italic text-sm">{faceEmotionSummary.humanSummary}</p>
          )}

          <div className="flex gap-2 flex-wrap mb-2">
            {(faceEmotionSummary.topEmotions && faceEmotionSummary.topEmotions.length > 0) ? (
              faceEmotionSummary.topEmotions.map((t: any) => (
                <div key={t.label} className="px-3 py-1 bg-light-400 rounded text-sm">
                  {t.label}: {t.count} ({t.percentage}%) • avg conf {t.avgConfidence}
                </div>
              ))
            ) : (
              Object.entries(faceEmotionSummary.counts || {}).map(([k, v]: [string, any]) => (
                <div key={k} className="px-3 py-1 bg-light-400 rounded text-sm">
                  {k}: {v as number}
                </div>
              ))
            )}
          </div>

          <div className="flex gap-2 items-center mb-2">
            <div className="text-sm">Dominant overall: <span className="font-semibold">{faceEmotionSummary.dominantOverall ?? 'N/A'}</span></div>
            <div className="text-sm ml-4">Transitions: <span className="font-semibold">{faceEmotionSummary.transitions ?? 0}</span></div>
            <div className="text-sm ml-4">Stability: <span className="font-semibold">{(faceEmotionSummary.stability ?? 0)}</span></div>
          </div>

          {faceEmotionSummary.longestRunSecs && Object.keys(faceEmotionSummary.longestRunSecs).length > 0 && (
            <div className="mb-2">
              <h4 className="font-semibold">Longest continuous runs (secs)</h4>
              <div className="flex gap-2 flex-wrap">
                {Object.entries(faceEmotionSummary.longestRunSecs).map(([k, v]: any) => (
                  <div key={k} className="px-2 py-1 bg-dark-100 rounded text-sm">{k}: {(+v).toFixed(1)}s</div>
                ))}
              </div>
            </div>
          )}

          {faceEmotionSummary.segments && faceEmotionSummary.segments.length > 0 && (
            <details className="mt-2 p-2 bg-dark-100 rounded">
              <summary className="cursor-pointer font-medium">Show timeline segments</summary>
              <div className="mt-2 text-xs">
                {faceEmotionSummary.segments.map((s: any, i: number) => (
                  <div key={i} className="mb-2">
                    <p className="font-semibold">{s.label} • {s.durationSecs}s</p>
                    <p className="text-xs">{s.start} → {s.end}</p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <div className="buttons">
        <Button className="btn-secondary flex-1">
          <Link href="/" className="flex w-full justify-center">
            <p className="text-sm font-semibold text-primary-200 text-center">
              Back to dashboard
            </p>
          </Link>
        </Button>

        <Button className="btn-primary flex-1">
          <Link
            href={`/interview/${id}/summary`}
            className="flex w-full justify-center"
          >
            <p className="text-sm font-semibold text-black text-center">
              Summarise Report
            </p>
          </Link>
        </Button>

        <Button className="btn-primary flex-1">
          <Link
            href={`/interview/${id}`}
            className="flex w-full justify-center"
          >
            <p className="text-sm font-semibold text-black text-center">
              Retake Interview
            </p>
          </Link>
        </Button>
      </div>
    </section>
  );
};

export default Feedback;
