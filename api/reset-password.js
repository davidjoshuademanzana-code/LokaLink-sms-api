const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

if (!getApps().length) {
  initializeApp({
    credential: cert(JSON.parse(process.env.SERVICE_ACCOUNT_KEY)),
  });
}

const auth = getAuth();
const db = getFirestore();

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phone, newPassword } = req.body;

    if (!phone || !newPassword) {
      return res.status(400).json({ error: 'Phone and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const usersSnap = await db.collection('users').where('phone', '==', phone).limit(1).get();

    if (usersSnap.empty) {
      return res.status(404).json({ error: 'No account found with this phone number' });
    }

    const userEmail = usersSnap.docs[0].data().loginEmail;

    if (!userEmail) {
      return res.status(400).json({ error: 'No email associated with this account' });
    }

    const userRecord = await auth.getUserByEmail(userEmail);
    await auth.updateUser(userRecord.uid, { password: newPassword });

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
};
