const fs = require('fs');
const path = require('path');


function loadEnv(envPath) {
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    content.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const [key, ...rest] = trimmed.split('=');
      if (!key) return;
      const raw = rest.join('=').trim();
      const value = raw.replace(/^"|"$/g, '').replace(/^'|'$/g, '');
      process.env[key.trim()] = value;
    });
  } catch (e) {}
}

loadEnv(path.resolve(__dirname, '..', '.env.local'));

(async () => {
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error('GOOGLE_GENERATIVE_AI_API_KEY not found');
      process.exit(1);
    }

  const client = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
  const modelName = process.env.GOOGLE_GENERATIVE_AI_MODEL || 'gemma-3-12b-it';
  const model = client.getGenerativeModel({ model: modelName });

    // Longer transcript to mimic production
    const transcript = [
      { role: 'system', content: 'Interviewer: Tell me about a time you faced a tough bug.' },
      { role: 'user', content: 'I was working on a payment gateway bug where transactions were failing intermittently. It took a few days to trace the issue to a race condition in our retry logic.' },
      { role: 'user', content: 'I wrote deterministic tests and introduced a queue to serialize retries which fixed it. I also documented the edge case and added monitoring.' },
      { role: 'assistant', content: 'Follow up: what technologies did you use?' },
      { role: 'user', content: 'We used Node.js, Redis for locking, and Jest for testing. The fix reduced error rates significantly.' },
      { role: 'user', content: 'I felt proud but also concerned that the monitoring initially missed the spikes.' },
    ];

    // Analyze sentiment per user response
    const userResponses = transcript.filter(s => s.role === 'user').map(s => s.content);
    const sentimentResults = [];

    for (const resp of userResponses) {
      const prompt = `Analyze the sentiment of this text and return a compact JSON: {\\"sentiment\\": (positive|negative|neutral), \\"score\\": number between -1 and 1, \\"reason\\": string }. Text: "${resp.replace(/\"/g, '\\\"')}"`;
      console.log('Calling Gemini for sentiment of response (len', resp.length, ')');
      const r = await model.generateContent(prompt);
      const response = await r.response;
      let text = '';
      if (response && typeof response.text === 'function') {
        text = await response.text();
      } else if (r.output?.[0]) {
        text = JSON.stringify(r.output[0]);
      } else {
        text = JSON.stringify(r);
      }

      // Try to extract JSON from text
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        // attempt to find JSON substring
        const m = text.match(/\{[\s\S]*\}/);
        if (m) {
          try { parsed = JSON.parse(m[0]); } catch (e2) { parsed = null; }
        }
      }

      if (parsed && parsed.sentiment && typeof parsed.score === 'number') {
        sentimentResults.push({ sentiment: parsed.sentiment, score: parsed.score, reason: parsed.reason || '' });
      } else {
        // fallback basic
        const t = text.toLowerCase();
        let sentiment = 'neutral';
        let score = 0;
        if (t.includes('positive') || t.includes('proud') || t.includes('reduced')) { sentiment = 'positive'; score = 0.6; }
        if (t.includes('worried') || t.includes('concern') || t.includes('failed') || t.includes('error')) { sentiment = 'negative'; score = -0.4; }
        sentimentResults.push({ sentiment, score, reason: 'fallback' });
      }

      console.log('-> sentiment result:', sentimentResults[sentimentResults.length - 1]);
    }

    const overallAverage = sentimentResults.reduce((a, b) => a + b.score, 0) / sentimentResults.length;
    const counts = {
      positive: sentimentResults.filter(r => r.sentiment === 'positive').length,
      neutral: sentimentResults.filter(r => r.sentiment === 'neutral').length,
      negative: sentimentResults.filter(r => r.sentiment === 'negative').length,
    };

    console.log('\nOverall sentiment:', { average: overallAverage, counts });

    // Build formatted transcript
    const formattedTranscript = transcript.map(s => `- ${s.role}: ${s.content}\n`).join('');

    // Build evaluation prompt (mirrors createFeedback)
    const evalPrompt = `You are an AI interviewer analyzing a mock interview. Evaluate the candidate based on structured categories. Be thorough and detailed.\n\nInterview Transcript:\n${formattedTranscript}\nSentiment Analysis Summary:\n- Average sentiment score: ${overallAverage.toFixed(2)} (-1 to 1 scale)\n- Responses breakdown: ${counts.positive} positive, ${counts.neutral} neutral, ${counts.negative} negative\n\nProvide your evaluation in JSON with the structure: {"totalScore": number, "categoryScores": [{"name":"Communication Skills","score":number,"comment":""}, {"name":"Technical Knowledge","score":number,"comment":""}, {"name":"Problem Solving","score":number,"comment":""}, {"name":"Cultural Fit","score":number,"comment":""}, {"name":"Confidence and Clarity","score":number,"comment":""}], "strengths": ["..."], "areasForImprovement": ["..."], "finalAssessment": "..."}`;

    console.log('\nSending evaluation prompt to Gemini (this is the heavy call that previously hit 429)');
    const evalResult = await model.generateContent(evalPrompt);
    const evalResp = await evalResult.response;
    let evalText = '';
    if (evalResp && typeof evalResp.text === 'function') {
      evalText = await evalResp.text();
    } else if (evalResult.output?.[0]) {
      evalText = JSON.stringify(evalResult.output[0]);
    } else {
      evalText = JSON.stringify(evalResult);
    }

    console.log('\nEvaluation response text:\n', evalText);

  } catch (err) {
    console.error('Error during test:', err && err.stack ? err.stack : err);
    process.exitCode = 2;
  }
})();
