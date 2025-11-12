const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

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

try {
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_PRIVATE_KEY || !process.env.FIREBASE_CLIENT_EMAIL) {
    throw new Error('Missing Firebase env vars in .env.local');
  }
  const serviceAccount = {
    projectId: process.env.FIREBASE_PROJECT_ID,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL
  };
  initializeApp({ credential: cert(serviceAccount) });
} catch (e) {
  console.error('Firebase init error:', e.message);
  process.exit(1);
}

const db = getFirestore();

(async () => {
  try {
    const interviewIdArg = process.argv[2];
    if (interviewIdArg) {
      console.log('Fetching feedback for interviewId =', interviewIdArg);
      const snap = await db.collection('feedback').where('interviewId', '==', interviewIdArg).orderBy('createdAt', 'desc').limit(5).get();
      if (snap.empty) {
        console.log('No feedback documents found for that interview.');
        return;
      }
      snap.forEach(doc => {
        const d = doc.data();
        console.log('--- doc id:', doc.id);
        console.log('finalAssessment:', d.finalAssessment);
        console.log('createdAt:', d.createdAt);
        console.log('full doc:', JSON.stringify(d, null, 2));
      });
      return;
    }

    console.log('No interviewId provided — listing 5 most recent feedback docs');
    const recent = await db.collection('feedback').orderBy('createdAt', 'desc').limit(5).get();
    if (recent.empty) {
      console.log('No feedback documents found.');
      return;
    }
    recent.forEach(doc => {
      const d = doc.data();
      console.log('--- doc id:', doc.id);
      console.log('interviewId:', d.interviewId);
      console.log('finalAssessment:', d.finalAssessment ? d.finalAssessment.substring(0, 200) : '(none)');
      console.log('createdAt:', d.createdAt);
      console.log('');
    });
  } catch (err) {
    console.error('Error fetching feedback:', err);
    process.exit(1);
  }
})();