import admin from "firebase-admin";

function getApp() {
  if (admin.apps.length) return admin.apps[0];
  
  console.log('SERVICE_ACCOUNT_KEY exists:', !!process.env.SERVICE_ACCOUNT_KEY);
  console.log('SERVICE_ACCOUNT_KEY length:', process.env.SERVICE_ACCOUNT_KEY?.length);
  
  const rawKey = process.env.SERVICE_ACCOUNT_KEY;
  const serviceAccount = JSON.parse(rawKey);
  serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
  
  console.log('project_id:', serviceAccount.project_id);
  console.log('client_email:', serviceAccount.client_email);
  console.log('private_key starts with:', serviceAccount.private_key.substring(0, 50));
  console.log('private_key ends with:', serviceAccount.private_key.slice(-50));
  
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const app = getApp();
    const auth = admin.auth(app);
    const db = admin.firestore(app);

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

    return res.status(200).json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password reset error:', error.message);
    return res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
}
