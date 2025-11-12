const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Load environment variables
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

// Initialize Firebase Admin
try {
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_PRIVATE_KEY || !process.env.FIREBASE_CLIENT_EMAIL) {
    throw new Error('Required Firebase environment variables are not set. Please check FIREBASE_PROJECT_ID, FIREBASE_PRIVATE_KEY, and FIREBASE_CLIENT_EMAIL in .env.local');
  }

  console.log('Initializing Firebase with project ID:', process.env.FIREBASE_PROJECT_ID);
  
  const serviceAccount = {
    projectId: process.env.FIREBASE_PROJECT_ID,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL
  };

  // Initialize Firebase app with service account
  initializeApp({
    credential: cert(serviceAccount),
  });
  console.log('Firebase initialized successfully');
} catch (error) {
  console.error('Error initializing Firebase:', error.message);
  console.error('Please make sure your Firebase environment variables are properly set in .env.local');
  process.exit(1);
}

const db = getFirestore();

// Sample feedback data based on our test format
const sampleFeedback = {
  totalScore: 85,
  categoryScores: [
    {
      name: "Communication Skills",
      score: 88,
      comment: "Clear and articulate communication, especially in explaining technical concepts."
    },
    {
      name: "Technical Knowledge",
      score: 90,
      comment: "Strong understanding of system architecture and debugging practices."
    },
    {
      name: "Problem Solving",
      score: 85,
      comment: "Demonstrated methodical approach to debugging and implementing solutions."
    },
    {
      name: "Cultural Fit",
      score: 82,
      comment: "Shows good team awareness and documentation practices."
    },
    {
      name: "Confidence and Clarity",
      score: 80,
      comment: "Generally confident but showed appropriate concern for production issues."
    }
  ],
  strengths: [
    "Strong technical debugging skills",
    "Clear communication of complex issues",
    "Good focus on monitoring and documentation"
  ],
  areasForImprovement: [
    "Could improve proactive monitoring implementation",
    "Consider more robust error handling strategies",
    "Look into automated testing improvements"
  ],
  finalAssessment: "This candidate presents very well. They have demonstrated strong technical skills, excellent problem-solving abilities, and a positive attitude. The self-awareness regarding the monitoring issue is a significant strength. With minor improvements in elaborating on specific details and quantifying impact, this candidate would be a valuable asset to the team. Overall, a highly promising candidate.",
  sentimentAnalysis: {
    average: 0.75,
    counts: {
      positive: 4,
      neutral: 2,
      negative: 1
    },
    details: [
      {
        sentiment: "positive",
        score: 0.8,
        text: "The candidate demonstrated excellent problem-solving skills when discussing system architecture.",
        reason: "Shows enthusiasm and deep technical expertise in their approach to complex problems"
      },
      {
        sentiment: "positive",
        score: 0.7,
        text: "Their communication was clear and professional throughout the debugging discussion.",
        reason: "Effectively articulated technical concepts with confidence and clarity"
      },
      {
        sentiment: "neutral",
        score: 0.1,
        text: "When asked about monitoring strategies, they described current industry practices.",
        reason: "Factual discussion of technical implementation without strong emotional indicators"
      },
      {
        sentiment: "positive",
        score: 0.9,
        text: "The candidate showed great enthusiasm when discussing potential improvements to the error handling system.",
        reason: "High engagement and positive attitude towards technical challenges"
      },
      {
        sentiment: "negative",
        score: -0.3,
        text: "Expressed some hesitation when discussing production deployment processes.",
        reason: "Shows cautiousness and concern about critical systems, though this could be interpreted as professional prudence"
      },
      {
        sentiment: "neutral",
        score: 0.0,
        text: "Explained the technical requirements for implementing automated testing.",
        reason: "Objective technical explanation without emotional content"
      },
      {
        sentiment: "positive",
        score: 0.75,
        text: "Showed genuine interest in improving team documentation practices.",
        reason: "Demonstrates positive attitude towards collaboration and knowledge sharing"
      }
    ],
    summary: "The candidate generally maintained a positive and professional demeanor throughout the interview. Their enthusiasm was particularly evident when discussing technical solutions and improvements. While showing appropriate caution about production systems, they remained constructive and solution-oriented. The neutral moments typically occurred during technical explanations, which is expected and professional."
  },
  createdAt: new Date().toISOString()
};

async function postTestFeedback() {
  try {
    // First, get a random interview to attach the feedback to
    const interviews = await db.collection('interviews')
      .where('finalized', '==', true)
      .limit(1)
      .get();

    if (interviews.empty) {
      console.log('No interviews found. Please create an interview first.');
      return;
    }

    const interview = interviews.docs[0];
    const interviewData = interview.data();

    // Create feedback document
    const feedback = {
      ...sampleFeedback,
      interviewId: interview.id,
      userId: interviewData.userId
    };

    // Add to Firestore
    const feedbackRef = await db.collection('feedback').add(feedback);

    console.log(`Successfully posted test feedback:
- Feedback ID: ${feedbackRef.id}
- Interview ID: ${interview.id}
- User ID: ${interviewData.userId}
- Total Score: ${feedback.totalScore}
- Created At: ${feedback.createdAt}
`);

  } catch (error) {
    console.error('Error posting test feedback:', error);
    process.exit(1);
  }
}

// Run the script
postTestFeedback().then(() => {
  console.log('Script completed successfully');
  process.exit(0);
}).catch(err => {
  console.error('Script failed:', err);
  process.exit(1);
});