import admin from 'firebase-admin';

function getApp() {
  if (admin.apps.length) return admin.apps[0];
  const serviceAccount = {
    type: "service_account",
    project_id: process.env.FIREBASE_PROJECT_ID,
    private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
    private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    client_email: process.env.FIREBASE_CLIENT_EMAIL,
    client_id: process.env.FIREBASE_CLIENT_ID,
    auth_uri: "https://accounts.google.com/o/oauth2/auth",
    token_uri: "https://oauth2.googleapis.com/token",
  };
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ error: 'Email and OTP are required' });

  try {
    const app = getApp();
    const db = admin.firestore(app);

    const doc = await db.collection('emailOtps').doc(email).get();
    if (!doc.exists) return res.status(400).json({ error: 'No OTP found. Please request a new one.' });

    const data = doc.data();
    if (Date.now() > data.expires) {
      await db.collection('emailOtps').doc(email).delete();
      return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    if (otp !== data.otp) return res.status(400).json({ error: 'Invalid OTP. Try again.' });

    // Delete OTP after successful verification
    await db.collection('emailOtps').doc(email).delete();
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return res.status(500).json({ error: 'Failed to verify OTP' });
  }
}
