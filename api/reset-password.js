import admin from "firebase-admin";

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
  
  console.log('project_id:', serviceAccount.project_id);
  console.log('client_email:', serviceAccount.client_email);
  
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

    const { phone, email, newPassword } = req.body;

    if ((!phone && !email) || !newPassword) {
      return res.status(400).json({ error: 'Phone or email and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    let userEmail;

    if (email) {
      // Email user - find by email directly
      userEmail = email;
    } else {
      // Phone user - find by phone field OR loginEmail field
      let userDoc = null;
      
      // First try exact phone match
      const phoneSnap = await db.collection('users').where('phone', '==', phone).limit(1).get();
      if (!phoneSnap.empty) {
        userDoc = phoneSnap.docs[0];
      } else {
        // Try extracting phone number variants for loginEmail search
        // Phone might be 09947117659 -> loginEmail might be 9947117659@phone.lokalink.com
        let phoneVariants = [phone];
        
        if (phone.startsWith('09') && phone.length === 11) {
          // Remove leading 0: 09947117659 -> 9947117659
          phoneVariants.push(phone.substring(1));
        } else if (phone.length === 10 && !phone.startsWith('0')) {
          // Add leading 0: 9947117659 -> 09947117659
          phoneVariants.push('0' + phone);
        }
        
        // Search by loginEmail pattern for each variant
        for (const variant of phoneVariants) {
          const loginEmailSnap = await db.collection('users').where('loginEmail', '==', variant + '@phone.lokalink.com').limit(1).get();
          if (!loginEmailSnap.empty) {
            userDoc = loginEmailSnap.docs[0];
            break;
          }
        }
      }
      
      if (!userDoc) {
        return res.status(404).json({ error: 'No account found with this phone number' });
      }
      userEmail = userDoc.data().loginEmail;
    }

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
