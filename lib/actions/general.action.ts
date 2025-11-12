"use server";

import { generateObject } from "ai";
import { google } from "@ai-sdk/google";

import { db } from "@/firebase/admin";
import { feedbackSchema } from "@/constants";
import { analyzeSentiment } from "@/lib/sentiment";
import { retryWithBackoff } from "@/lib/utils";
import { GoogleGenerativeAI } from "@google/generative-ai";

// lightweight Google GenAI client for text fallback when structured outputs are not enabled
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || "");

export async function createFeedback(params: CreateFeedbackParams) {
  const { interviewId, userId, transcript, feedbackId, faceEmotionData } = params as any;

  try {
    const formattedTranscript = transcript
      .map(
        (sentence: { role: string; content: string }) =>
          `- ${sentence.role}: ${sentence.content}\n`
      )
      .join("");
      
    // Get sentiment analysis for candidate's responses only
    const candidateResponses = transcript
      .filter((sentence) => sentence.role === "user")
      .map((sentence) => sentence.content);

    // To avoid hitting rate limits (429) from the Generative AI API,
    // process sentiment analysis sequentially with a small delay between calls
    // instead of firing them all in parallel with Promise.all.
    const sentimentResults: any[] = [];
    const pauseMs = Number(process.env.SENTIMENT_THROTTLE_MS) || 300; // configurable throttle
    for (const resp of candidateResponses) {
      try {
        // use retryWithBackoff around analyzeSentiment to still benefit from retries
        // in case of transient errors
        // eslint-disable-next-line no-await-in-loop
        const r = await retryWithBackoff(() => analyzeSentiment(resp), 3, 500);
        sentimentResults.push(r);
      } catch (e) {
        console.error("analyzeSentiment failed for a response, pushing neutral fallback:", e);
        sentimentResults.push({ sentiment: "neutral", score: 0, evidence: [], summary: "Analysis failed" });
      }
      // small pause to reduce burst concurrency
      // eslint-disable-next-line no-await-in-loop
      await new Promise((res) => setTimeout(res, pauseMs));
    }

    const overallSentiment = {
      average: sentimentResults.reduce((acc, curr) => acc + curr.score, 0) / sentimentResults.length,
      counts: {
        positive: sentimentResults.filter(r => r.sentiment === "positive").length,
        neutral: sentimentResults.filter(r => r.sentiment === "neutral").length,
        negative: sentimentResults.filter(r => r.sentiment === "negative").length,
      }
    };

    let feedbackObject: any;
    const modelName = process.env.GOOGLE_GENERATIVE_AI_MODEL || "gemma-3-12b-it";
    const fallbackModelName = process.env.GOOGLE_GENERATIVE_AI_FALLBACK_MODEL || "gemini-1.5-flash-latest";

    try {
      // ---
      // ATTEMPT 1: Use gemma-3-12b-it with text-generation and JSON parsing
      // ---
      console.log(`Attempting text-generation with primary model: ${modelName}`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const promptText = `You are an AI interviewer analyzing a mock interview. Your task is to evaluate the candidate based on structured categories. Provide your output as a single JSON object exactly matching the schema below (no extra commentary).

      Schema:
      {
        "totalScore": <number between 0-100>,
        "categoryScores": [
          { "name": "Communication Skills", "score": <0-100>, "comment": "..." },
          { "name": "Technical Knowledge", "score": <0-100>, "comment": "..." },
          { "name": "Problem Solving", "score": <0-100>, "comment": "..." },
          { "name": "Cultural Fit", "score": <0-100>, "comment": "..." },
          { "name": "Confidence and Clarity", "score": <0-100>, "comment": "..." }
        ],
        "strengths": ["..."],
        "areasForImprovement": ["..."],
        "finalAssessment": "<2-3 sentence overall evaluation>"
      }

      Interview Transcript:
      ${formattedTranscript}

      Sentiment Analysis:
      - Average sentiment score: ${overallSentiment.average.toFixed(2)} (-1 to 1 scale)
      - Responses breakdown: ${overallSentiment.counts.positive} positive, ${overallSentiment.counts.neutral} neutral, ${overallSentiment.counts.negative} negative`;

      const genResp = await retryWithBackoff(() => model.generateContent(promptText), 3, 1000);
      const genResponse = await genResp.response;
      const raw = await genResponse.text();

      // extract JSON from fenced block or first {...}
      let candidate: string | null = null;
      const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenced && fenced[1]) candidate = fenced[1];
      else {
        const objMatch = raw.match(/\{[\s\S]*\}/);
        if (objMatch) candidate = objMatch[0];
      }

      if (candidate) {
        feedbackObject = JSON.parse(candidate);
        console.log("Parsed JSON from text-generation model successfully.");
      } else {
        console.error("No JSON candidate found in text-generation response.");
        throw new Error("No JSON object found in text response"); // Force a failure to the catch block
      }

    } catch (textGenError) {
      console.error(`Text-generation with ${modelName} failed:`, textGenError);

      // ---
      // ATTEMPT 2: Fall back to a model that supports structured outputs
      // ---
      try {
        console.log(`Attempting fallback model with generateObject: ${fallbackModelName}`);
        const fallbackResp = await retryWithBackoff(
          async () => {
            return await generateObject({
              model: google(fallbackModelName, { structuredOutputs: true }),
              schema: feedbackSchema,
              prompt: `
            You are an AI interviewer analyzing a mock interview. Your task is to evaluate the candidate based on structured categories.
            Be thorough and detailed in your analysis. Don't be lenient with the candidate.
            If there are mistakes or areas for improvement, point them out.
            
            Interview Transcript:
            ${formattedTranscript}

            Sentiment Analysis Summary:
            - Average sentiment score: ${overallSentiment.average.toFixed(2)} (-1 to 1 scale)
            - Responses breakdown: ${overallSentiment.counts.positive} positive, ${overallSentiment.counts.neutral} neutral, ${overallSentiment.counts.negative} negative`,
              system: "You are a professional interviewer analyzing a mock interview. Your task is to evaluate the candidate based on structured categories, including their emotional response patterns."
            });
          },
          3,
          1000
        );
        feedbackObject = fallbackResp.object;
        console.log("Fallback model with generateObject succeeded.");
      } catch (fallbackError) {
        console.error("Fallback model generateObject also failed:", fallbackError);
        // Continue to local deterministic fallback
      }

      // ---
      // ATTEMPT 3: Local Deterministic Fallback
      // ---
      if (!feedbackObject) {
        console.error("All AI generation failed. Falling back to local evaluator.");
        const avg = overallSentiment.average || 0;
        const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

        const totalScore = clamp(60 + avg * 20);

        const categoryScores = [
          { name: "Communication Skills", score: clamp(60 + avg * 10), comment: "Clear and understandable communication; could be more concise." },
          { name: "Technical Knowledge", score: clamp(60), comment: "Shows baseline technical knowledge; may need deeper topic mastery." },
          { name: "Problem Solving", score: clamp(60), comment: "Approaches problems reasonably; could demonstrate more structured problem solving." },
          { name: "Cultural Fit", score: clamp(60), comment: "Appears to align with common workplace expectations." },
          { name: "Confidence and Clarity", score: clamp(60 + avg * 15), comment: "Communication confidence roughly matches sentiment analysis." },
        ];

        const strengths = [] as string[];
        const areasForImprovement = [] as string[];

        if (overallSentiment.counts.positive > overallSentiment.counts.negative) {
          strengths.push("Good emotional tone and positivity in responses.");
        }
        if (overallSentiment.counts.negative > 0) {
          areasForImprovement.push("Address moments of negativity or uncertainty with clearer explanations.");
        }

        const finalAssessment = `This is an automated fallback evaluation. Overall sentiment average: ${avg.toFixed(2)}. Use as a guide until the structured model is available.`;

        feedbackObject = {
          totalScore,
          categoryScores,
          strengths,
          areasForImprovement,
          finalAssessment,
        };
      }
    }

    const feedback = {
      interviewId: interviewId,
      userId: userId,
      totalScore: feedbackObject.totalScore,
      categoryScores: feedbackObject.categoryScores,
      strengths: feedbackObject.strengths,
      areasForImprovement: feedbackObject.areasForImprovement,
      finalAssessment: feedbackObject.finalAssessment,
      sentimentAnalysis: {
        average: overallSentiment.average,
        counts: overallSentiment.counts,
        details: sentimentResults,
      },
      // store raw face emotion data and derived analytics if available
      faceEmotionAnalysis: (() => {
        if (!faceEmotionData || !Array.isArray(faceEmotionData) || faceEmotionData.length === 0) return null;

        try {
          // derive analytics from raw emotion samples
          const records = faceEmotionData.map((r: any) => ({
            timestamp: r.timestamp,
            dominant: r.dominant || null,
            confidence: typeof r.confidence === 'number' ? r.confidence : null,
            expressions: r.expressions || {},
          }));

          const totalSamples = records.length;
          const firstTs = records[0] && records[0].timestamp ? new Date(records[0].timestamp) : null;
          const lastTs = records[records.length - 1] && records[records.length - 1].timestamp ? new Date(records[records.length - 1].timestamp) : null;

          // counts and confidence aggregations
          const emotionCounts: Record<string, number> = {};
          const emotionConfidenceSums: Record<string, number> = {};
          let detectedSamples = 0;
          let confidenceSumAll = 0;

          records.forEach((rec: any) => {
            if (rec.dominant) {
              detectedSamples += 1;
              emotionCounts[rec.dominant] = (emotionCounts[rec.dominant] || 0) + 1;
              if (typeof rec.confidence === 'number') {
                emotionConfidenceSums[rec.dominant] = (emotionConfidenceSums[rec.dominant] || 0) + rec.confidence;
                confidenceSumAll += rec.confidence;
              }
            }
          });

          const emotionPercentages: Record<string, number> = {};
          Object.keys(emotionCounts).forEach((k) => {
            emotionPercentages[k] = +(emotionCounts[k] / totalSamples * 100).toFixed(1);
          });

          const avgConfidenceOverall = detectedSamples > 0 ? +(confidenceSumAll / detectedSamples).toFixed(3) : 0;

          const avgConfidenceByEmotion: Record<string, number> = {};
          Object.keys(emotionConfidenceSums).forEach((k) => {
            avgConfidenceByEmotion[k] = +(emotionConfidenceSums[k] / emotionCounts[k]).toFixed(3);
          });

          // transitions and longest continuous runs
          let transitions = 0;
          const longestRunSecs: Record<string, number> = {};
          let currentLabel: string | null = null;
          let runStart: Date | null = null;

          const segments: Array<any> = [];

          for (let i = 0; i < records.length; i++) {
            const rec = records[i];
            const ts = rec.timestamp ? new Date(rec.timestamp) : null;
            const label = rec.dominant || null;

            if (label !== currentLabel) {
              // close previous run
              if (currentLabel !== null && runStart && ts) {
                const runSecs = (ts.getTime() - runStart.getTime()) / 1000;
                longestRunSecs[currentLabel] = Math.max(longestRunSecs[currentLabel] || 0, runSecs);
                segments.push({ label: currentLabel, start: runStart.toISOString(), end: ts.toISOString(), durationSecs: +runSecs.toFixed(1) });
              }
              if (currentLabel !== null && label !== currentLabel) transitions += 1;
              currentLabel = label;
              runStart = ts;
            }
          }

          // close final run
          if (currentLabel !== null && runStart && lastTs) {
            const runSecs = (lastTs.getTime() - runStart.getTime()) / 1000;
            longestRunSecs[currentLabel] = Math.max(longestRunSecs[currentLabel] || 0, runSecs);
            segments.push({ label: currentLabel, start: runStart.toISOString(), end: lastTs.toISOString(), durationSecs: +runSecs.toFixed(1) });
          }

          // top emotions sorted
          const topEmotions = Object.keys(emotionCounts)
            .map((k) => ({ label: k, count: emotionCounts[k], percentage: emotionPercentages[k] || 0, avgConfidence: avgConfidenceByEmotion[k] || 0 }))
            .sort((a, b) => b.count - a.count);

          const dominantOverall = topEmotions.length > 0 ? topEmotions[0].label : null;

          // simple stability metric: fraction of samples where dominant didn't change between consecutive samples
          let stableCount = 0;
          for (let i = 1; i < records.length; i++) {
            if (records[i].dominant && records[i - 1] && records[i - 1].dominant === records[i].dominant) stableCount += 1;
          }
          const stability = records.length > 1 ? +(stableCount / (records.length - 1)).toFixed(3) : 0;

          const analysis = {
            totalSamples,
            detectedSamples,
            detectionRatePercent: +(detectedSamples / totalSamples * 100).toFixed(1),
            firstSeen: firstTs ? firstTs.toISOString() : null,
            lastSeen: lastTs ? lastTs.toISOString() : null,
            averageConfidence: avgConfidenceOverall,
            avgConfidenceByEmotion,
            emotionCounts,
            emotionPercentages,
            topEmotions,
            dominantOverall,
            transitions,
            stability,
            longestRunSecs,
            segments,
            humanSummary: `Detected ${detectedSamples} face samples (${+(detectedSamples / totalSamples * 100).toFixed(1)}% of ${totalSamples} frames). Dominant emotion: ${dominantOverall || 'none'}. Top emotions: ${topEmotions.slice(0,3).map((t:any)=>t.label+'('+t.percentage+'%)').join(', ')}. Average confidence ${avgConfidenceOverall}.`,
          };

          return { raw: records, analysis };
        } catch (e) {
          console.error('Error analyzing face emotion data:', e);
          return { raw: faceEmotionData || null };
        }
      })(),
      createdAt: new Date().toISOString(),
    };

    let feedbackRef;

    if (feedbackId) {
      feedbackRef = db.collection("feedback").doc(feedbackId);
    } else {
      feedbackRef = db.collection("feedback").doc();
    }

    await feedbackRef.set(feedback);

    return { success: true, feedbackId: feedbackRef.id };
  } catch (error) {
    console.error("Error saving feedback:", error);
    return { success: false };
  }
}

export async function getInterviewById(id: string): Promise<Interview | null> {
  const interview = await db.collection("interviews").doc(id).get();

  return interview.data() as Interview | null;
}

export async function getFeedbackByInterviewId(
  params: GetFeedbackByInterviewIdParams
): Promise<Feedback | null> {
  const { interviewId, userId } = params;

  const querySnapshot = await db
    .collection("feedback")
    .where("interviewId", "==", interviewId)
    .where("userId", "==", userId)
    .limit(1)
    .get();

  if (querySnapshot.empty) return null;

  const feedbackDoc = querySnapshot.docs[0];
  return { id: feedbackDoc.id, ...feedbackDoc.data() } as Feedback;
}

export async function getLatestInterviews(
  params: GetLatestInterviewsParams
): Promise<Interview[] | null> {
  const { userId, limit = 20 } = params;

  // Avoid NOT_EQUAL limitations: fetch finalized and sort by createdAt, then filter in app
  const snapshot = await db
    .collection("interviews")
    .where("finalized", "==", true)
    .orderBy("createdAt", "desc")
    .limit(Math.max(limit, 50))
    .get();

  const items = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Interview[];
  // If userId is undefined, return all items
  if (!userId) {
    return items.slice(0, limit);
  }
  return items.filter((it) => it.userId !== userId).slice(0, limit);
}

export async function getInterviewsByUserId(
  userId: string | undefined
): Promise<Interview[] | null> {
  // Return empty array if userId is undefined/null to avoid Firestore errors
  if (!userId) {
    return [];
  }

  const interviews = await db
    .collection("interviews")
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .get();

  return interviews.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as Interview[];
}

export async function generateSummaryReport(params: {
  interviewId: string;
  userId: string;
  feedbackId?: string;
}) {
  const { interviewId, userId, feedbackId } = params;

  try {
    // Get feedback data
    const feedback = await getFeedbackByInterviewId({ interviewId, userId });
    if (!feedback) {
      return { success: false, error: "Feedback not found" };
    }

    const interview = await getInterviewById(interviewId);
    if (!interview) {
      return { success: false, error: "Interview not found" };
    }

    // Prepare data for summary
    const sentimentSummary = feedback.sentimentAnalysis ? {
      average: feedback.sentimentAnalysis.average,
      counts: feedback.sentimentAnalysis.counts,
      summary: feedback.sentimentAnalysis.summary || "No sentiment summary available"
    } : null;

    const faceEmotionSummary = feedback.faceEmotionAnalysis?.analysis ? {
      totalSamples: feedback.faceEmotionAnalysis.analysis.totalSamples,
      detectionRatePercent: feedback.faceEmotionAnalysis.analysis.detectionRatePercent,
      averageConfidence: feedback.faceEmotionAnalysis.analysis.averageConfidence,
      dominantEmotion: feedback.faceEmotionAnalysis.analysis.dominantOverall,
      topEmotions: feedback.faceEmotionAnalysis.analysis.topEmotions,
      stability: feedback.faceEmotionAnalysis.analysis.stability,
      humanSummary: feedback.faceEmotionAnalysis.analysis.humanSummary
    } : null;

    const overallAssessment = {
      totalScore: feedback.totalScore,
      strengths: feedback.strengths,
      areasForImprovement: feedback.areasForImprovement,
      finalAssessment: feedback.finalAssessment,
      categoryScores: feedback.categoryScores
    };

    // Create prompt for AI summary generation
    const summaryPrompt = `You are an expert recruiter evaluating a candidate's interview performance. Based on the following data, provide a comprehensive summary and placement readiness assessment.

Candidate Role: ${interview.role}

Overall Interview Score: ${overallAssessment.totalScore}/100

Interview Categories:
${overallAssessment.categoryScores?.map((cat: any) => `- ${cat.name}: ${cat.score}/100 (${cat.comment})`).join("\n")}

Strengths:
${overallAssessment.strengths?.map((s: any) => `- ${s}`).join("\n")}

Areas for Improvement:
${overallAssessment.areasForImprovement?.map((a: any) => `- ${a}`).join("\n")}

Overall Assessment: ${overallAssessment.finalAssessment}

Sentiment Analysis:
- Average sentiment: ${sentimentSummary?.average?.toFixed(2) || "N/A"} (scale: -1 to 1)
- Sentiment breakdown: ${sentimentSummary?.counts?.positive || 0} positive, ${sentimentSummary?.counts?.neutral || 0} neutral, ${sentimentSummary?.counts?.negative || 0} negative
- Summary: ${sentimentSummary?.summary || "N/A"}

Emotional Intelligence Analysis:
- Dominant emotion: ${faceEmotionSummary?.dominantEmotion || "N/A"}
- Average emotional confidence: ${faceEmotionSummary?.averageConfidence?.toFixed(2) || "N/A"}
- Emotional stability: ${faceEmotionSummary?.stability?.toFixed(2) || "N/A"}
- Top emotions: ${faceEmotionSummary?.topEmotions?.map((e: any) => e.label).join(", ") || "N/A"}
- Summary: ${faceEmotionSummary?.humanSummary || "N/A"}

Based on this comprehensive analysis, provide:
1. A brief executive summary (2-3 sentences) synthesizing all three detection types (sentiment, emotional intelligence, interview performance).
2. A placement readiness percentage (0-100%) based on:
   - Technical score (40% weight)
   - Communication & confidence (30% weight) - based on sentiment and emotional stability
   - Interview performance metrics (30% weight)
3. Key reasons for the placement readiness score.
4. Specific recommendations for the candidate.

Respond in JSON format:
{
  "executiveSummary": "...",
  "placementReadinessPercentage": <number>,
  "placementReadinessLabel": "X% Placement Ready Candidate",
  "keyReasons": ["reason 1", "reason 2", "reason 3"],
  "recommendations": ["recommendation 1", "recommendation 2"]
}`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const response = await retryWithBackoff(() => model.generateContent(summaryPrompt), 3, 1000);
    const result = await response.response;
    const responseText = await result.text();

    // Extract JSON from response
    let summaryData: any = {
      executiveSummary: "Unable to generate summary",
      placementReadinessPercentage: overallAssessment.totalScore,
      placementReadinessLabel: `${overallAssessment.totalScore}% Placement Ready Candidate`,
      keyReasons: ["See detailed interview feedback above"],
      recommendations: ["Continue skill development"]
    };

    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        summaryData = JSON.parse(jsonMatch[0]);
      }
    } catch (parseError) {
      console.error("Failed to parse AI response:", parseError);
    }

    // Save summary to Firestore (optional - for audit trail)
    const summaryRef = db.collection("users").doc(userId).collection("interview_summaries");
    const summaryDocData: any = {
      interviewId,
      summary: summaryData,
      generatedAt: new Date(),
      role: interview.role,
      overallScore: overallAssessment.totalScore
    };
    
    // Only include feedbackId if it exists
    if (feedbackId) {
      summaryDocData.feedbackId = feedbackId;
    }
    
    await summaryRef.doc(interviewId).set(summaryDocData, { merge: true });

    return { success: true, summary: summaryData };
  } catch (error) {
    console.error("Error generating summary report:", error);
    return { success: false, error: "Failed to generate summary report" };
  }
}
