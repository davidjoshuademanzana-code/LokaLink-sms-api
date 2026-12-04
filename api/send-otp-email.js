import nodemailer from 'nodemailer';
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

  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expires = Date.now() + 10 * 60 * 1000;

  // Store OTP in Firestore
  const app = getApp();
  const db = admin.firestore(app);
  await db.collection('emailOtps').doc(email).set({ otp, expires });

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD }
  });

  try {
    await transporter.sendMail({
      from: `LokaLink <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'LokaLink Password Reset OTP',
      html: `
        <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8faf8;border-radius:16px">
          <h2 style="color:#166534;margin-bottom:8px">Password Reset</h2>
          <p style="color:#5b6b62;margin-bottom:24px">Your LokaLink verification code is:</p>
          <div style="background:#fff;border:2px solid #166534;border-radius:12px;padding:20px;text-align:center;font-size:32px;font-weight:800;letter-spacing:.3em;color:#166534">${otp}</div>
          <p style="color:#5b6b62;margin-top:16px;font-size:13px">This code expires in 10 minutes. Do not share this with anyone.</p>
          <p style="color:#5b6b62;font-size:12px;margin-top:24px">Barangay San Jose · LokaLink E-Services</p>
        </div>
      `
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Email OTP error:', error);
    return res.status(500).json({ error: 'Failed to send OTP email' });
  }
}
