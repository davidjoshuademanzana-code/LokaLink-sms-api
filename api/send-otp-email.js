import nodemailer from 'nodemailer';

const otpStore = {};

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
  otpStore[email] = { otp, expires };

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD
    }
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
