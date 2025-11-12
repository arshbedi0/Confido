const fs = require('fs');
const path = require('path');

// Load simple .env.local values (only supports KEY=VALUE lines)
function loadEnv(envPath) {
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    content.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const [key, ...rest] = trimmed.split('=');
      if (!key) return;
      const raw = rest.join('=').trim();
      // Remove surrounding quotes if present
      const value = raw.replace(/^"|"$/g, '').replace(/^'|'$/g, '');
      process.env[key.trim()] = value;
    });
  } catch (e) {
    // ignore
  }
}

const envPath = path.resolve(__dirname, '..', '.env.local');
loadEnv(envPath);

(async () => {
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error('GOOGLE_GENERATIVE_AI_API_KEY not found in .env.local or environment');
      process.exit(1);
    }

  const client = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
  const modelName = process.env.GOOGLE_GENERATIVE_AI_MODEL || 'gemma-3-12b-it';
  const model = client.getGenerativeModel({ model: modelName });

    const prompt = `Analyze the sentiment of the following short text and return a compact JSON object with keys: sentiment (positive|negative|neutral), score (-1 to 1), reason. Text: "I felt excited about the product but a bit worried about the timeline."`;

    console.log('Sending request to Gemini (model: gemini-2.0-flash-001)');

    const result = await model.generateContent(prompt);

    // The SDK returns an object with a response stream; attempt to read text
    const response = await result.response;
    if (response && typeof response.text === 'function') {
      const text = await response.text();
      console.log('Model response text:');
      console.log(text);
    } else {
      console.log('Received result object (non-text response):', result);
    }
  } catch (err) {
    console.error('Error calling Gemini API:');
    // Print error in detail
    console.error(err && err.stack ? err.stack : err);
    process.exitCode = 2;
  }
})();
