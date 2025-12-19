"use server"

import { retryWithBackoff } from "@/lib/utils";

// Grok API client (using Groq console.groq.com)
const grokApiKey = process.env.GROK_API_KEY || "";
const grokBaseUrl = "https://api.groq.com/openai/v1";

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

async function callGrokAPI(prompt: string): Promise<string> {
  const response = await fetch(`${grokBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${grokApiKey}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error: ${response.status} ${error}`);
  }

  const data = await response.json() as any;
  return data.choices?.[0]?.message?.content || "";
}

export async function analyzeSentiment(text: string): Promise<SentimentAnalysisResult> {
  try {
    const prompt = `Analyze the sentiment of this text. Return ONLY a JSON object (no markdown, no extra text):
{
  "sentiment": "positive|negative|neutral",
  "score": <number between -1 and 1>,
  "labels": ["emotion_label1"],
  "evidence": [{"text": "quote", "impact": "high|medium|low", "reason": "why", "confidence": 0.9}],
  "summary": "one sentence summary",
  "summary_long": "2-3 sentence explanation",
  "suggestedActions": ["action1"]
}

Text: "${text}"`;

  const startMs = Date.now();
  const rawText = await retryWithBackoff(() => callGrokAPI(prompt), 3, 500);
  const duration = Date.now() - startMs;
  console.log(`  Sentiment API call took ${duration}ms (Grok)`);

    // Extract JSON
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