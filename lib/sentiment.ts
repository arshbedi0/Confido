"use server"

import { GoogleGenerativeAI } from "@google/generative-ai";
import { retryWithBackoff } from "@/lib/utils";

// Initialize the Google Generative AI client
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');

export interface SentimentEvidence {
  text: string;
  impact: "high" | "medium" | "low";
  reason: string;
  confidence?: number; // 0..1 confidence from model when available
}

export interface SentimentAnalysisResult {
  sentiment: "positive" | "negative" | "neutral";
  score: number;
  labels?: string[]; // optional emotion labels like ['confident','anxious']
  evidence: SentimentEvidence[];
  summary: string; // short summary
  summary_long?: string; // longer paragraph summary when available
  suggestedActions?: string[]; // suggested follow-up actions
  raw?: string; // raw model output for debugging
}

export async function analyzeSentiment(text: string): Promise<SentimentAnalysisResult> {
  try {
     const modelName = process.env.GOOGLE_GENERATIVE_AI_MODEL || "gemma-3-12b-it";
     const model = genAI.getGenerativeModel({ model: modelName });
    
    const prompt = `Analyze the sentiment of this text and return a detailed JSON object describing the emotional content.
      Provide the following fields exactly (no extra commentary):
      {
        "sentiment": "positive|negative|neutral",
        "score": <number between -1 and 1>,
        "labels": ["emotion_label1", "emotion_label2"],
        "evidence": [
          { "text": "quote or excerpt from the input", "impact": "high|medium|low", "reason": "why this is evidence", "confidence": <0..1> }
        ],
        "summary": "short (1 sentence) summary",
        "summary_long": "detailed paragraph (3-5 sentences) explaining tone, strengths, and concerns",
        "suggestedActions": ["concise actionable suggestion 1", "suggestion 2"]
      }

      Text to analyze: "${text}"

      Notes: prefer direct quotes from the text in evidence when possible, include confidence (0..1) for each evidence item if you can, and provide both a short and longer summary. Return strictly JSON only.`;

  // Use retry with backoff for transient failures (e.g., 429)
  const result = await retryWithBackoff(() => model.generateContent(prompt), 3, 500);
  const response = await result.response;
  const rawText = await response.text();

    // Extract JSON that might be wrapped in markdown code fences or other text.
    // Prefer a ```json ... ``` fenced block, otherwise try to find the first {...} JSON object.
    let jsonCandidate: string | null = null;
    const fencedMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch && fencedMatch[1]) {
      jsonCandidate = fencedMatch[1];
    } else {
      const objMatch = rawText.match(/\{[\s\S]*\}/);
      if (objMatch) jsonCandidate = objMatch[0];
    }

    const jsonStr = (jsonCandidate || rawText).trim();

    try {
      const parsed = JSON.parse(jsonStr);
      return {
        sentiment: parsed.sentiment,
        score: parsed.score,
        labels: parsed.labels || [],
        evidence: (parsed.evidence || [{
          text: text.substring(0, 100) + (text.length > 100 ? "..." : ""),
          impact: "high",
          reason: parsed.reason || "Direct sentiment analysis",
          confidence: parsed.confidence || undefined
        }]).map((e: any) => ({
          text: e.text,
          impact: e.impact || "medium",
          reason: e.reason || "",
          confidence: typeof e.confidence === 'number' ? e.confidence : undefined
        })),
        summary: parsed.summary || `The text shows ${parsed.sentiment} sentiment with a score of ${parsed.score}`,
        summary_long: parsed.summary_long || undefined,
        suggestedActions: parsed.suggestedActions || [],
        raw: rawText
      } as SentimentAnalysisResult;
    } catch (parseError) {
      console.error("Error parsing model response:", parseError);
      // Fallback basic parsing if JSON parse fails
      const simpleAnalysis = rawText.toLowerCase();
      let sentiment: "positive" | "negative" | "neutral" = "neutral";
      let score = 0;
      
      if (simpleAnalysis.includes("positive")) {
        sentiment = "positive";
        score = 0.5;
      } else if (simpleAnalysis.includes("negative")) {
        sentiment = "negative";
        score = -0.5;
      }

      return {
        sentiment,
        score,
        evidence: [{
          text: text.substring(0, 100) + (text.length > 100 ? "..." : ""),
          impact: "medium",
          reason: "Basic sentiment detection",
          confidence: Math.abs(score)
        }],
        summary: `Basic analysis indicates ${sentiment} sentiment`,
        raw: rawText
      };
    }
  } catch (error) {
    console.error("Error analyzing sentiment:", error);
    return {
      sentiment: "neutral",
      score: 0,
      evidence: [{
        text: "Unable to analyze text",
        impact: "low",
        reason: "Error occurred during sentiment analysis"
      }],
      summary: "Unable to perform sentiment analysis due to an error."
    };
  }
}

export async function calculateAverageSentiment(scores: number[]): Promise<SentimentAnalysisResult> {
  if (scores.length === 0) {
    return {
      sentiment: "neutral",
      score: 0,
      evidence: [{
        text: "No scores available",
        impact: "low",
        reason: "No data to analyze"
      }],
      summary: "No sentiment data available for analysis."
    };
  }

  const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  
  let sentiment: "positive" | "negative" | "neutral";
  if (averageScore > 0.2) {
    sentiment = "positive";
  } else if (averageScore < -0.2) {
    sentiment = "negative";
  } else {
    sentiment = "neutral";
  }

  const getIntensityDescription = (score: number) => {
    const abs = Math.abs(score);
    if (abs > 0.7) return "strong";
    if (abs > 0.4) return "moderate";
    return "mild";
  };

  return {
    sentiment,
    score: averageScore,
    evidence: [{
      text: `Average sentiment score: ${averageScore.toFixed(2)}`,
      impact: "high",
      reason: `Calculated from ${scores.length} data points showing ${getIntensityDescription(averageScore)} ${sentiment} sentiment`
    }],
    summary: `Analysis of ${scores.length} responses shows an overall ${sentiment} sentiment with ${getIntensityDescription(averageScore)} intensity. The average sentiment score is ${averageScore.toFixed(2)}.`
  };
}

export async function getSentimentDescription(result: SentimentAnalysisResult): Promise<string> {
  const { sentiment, score } = result;
  const intensity = Math.abs(score);

  switch (sentiment) {
    case "positive":
      if (intensity > 0.7) return "very confident and enthusiastic";
      if (intensity > 0.4) return "positive and engaged";
      return "somewhat positive";
    
    case "negative":
      if (intensity > 0.7) return "very anxious or uncertain";
      if (intensity > 0.4) return "showing signs of nervousness";
      return "slightly hesitant";
    
    case "neutral":
      return "maintaining a professional, balanced tone";
  }
}