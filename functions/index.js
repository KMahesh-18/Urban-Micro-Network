/**
 * Firebase Cloud Functions (Admin SDK) for privileged Municipal Officer management.
 * Deploy with: firebase deploy --only functions
 *
 * Setup admin custom claim once using a private service account script (never hardcode passwords):
 *   admin.auth().getUserByEmail('Mahesh@gmail.com')
 *     .then((u) => admin.auth().setCustomUserClaims(u.uid, { admin: true }));
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

function assertAdmin(request) {
  if (!request.auth || request.auth.token.admin !== true) {
    throw new HttpsError('permission-denied', 'Verified administrator custom claim required.');
  }
}

exports.adminCreateOfficer = onCall(async (request) => {
  assertAdmin(request);
  const { name, email, temporaryPassword, organization, employeeId, department, permissions } =
    request.data || {};

  if (!name || !email || !temporaryPassword || temporaryPassword.length < 8) {
    throw new HttpsError(
      'invalid-argument',
      'Name, email, and a temporary password (8+ characters) are required.'
    );
  }

  const userRecord = await admin.auth().createUser({
    email: String(email).trim().toLowerCase(),
    password: String(temporaryPassword),
    displayName: String(name).trim(),
    disabled: false,
  });

  await admin.auth().setCustomUserClaims(userRecord.uid, {
    officer: true,
    admin: false,
  });

  const now = new Date().toISOString();
  const officerDoc = {
    uid: userRecord.uid,
    name: String(name).trim(),
    email: userRecord.email,
    organization: String(organization || 'Municipal Office').trim(),
    employeeId: String(employeeId || '').trim(),
    department: department || 'Traffic & Mobility',
    permissions: {
      reviewComplaints: Boolean(permissions?.reviewComplaints),
      manageGovParking: Boolean(permissions?.manageGovParking),
      viewRevenue: Boolean(permissions?.viewRevenue),
      viewHeatmaps: Boolean(permissions?.viewHeatmaps),
    },
    active: true,
    mustChangePassword: true,
    createdAt: now,
    updatedAt: now,
    createdBy: request.auth.uid,
    dataSource: 'firebase',
  };

  await db.collection('officers').doc(userRecord.uid).set(officerDoc);
  return officerDoc;
});

exports.adminResetOfficerPassword = onCall(async (request) => {
  assertAdmin(request);
  const { uid, temporaryPassword } = request.data || {};
  if (!uid || !temporaryPassword || temporaryPassword.length < 8) {
    throw new HttpsError(
      'invalid-argument',
      'Officer UID and temporary password (8+ characters) are required.'
    );
  }

  await admin.auth().updateUser(uid, { password: String(temporaryPassword) });
  await admin.auth().revokeRefreshTokens(uid);
  await db.collection('officers').doc(uid).update({
    mustChangePassword: true,
    updatedAt: new Date().toISOString(),
  });
  return { ok: true };
});

exports.adminUpdateOfficer = onCall(async (request) => {
  assertAdmin(request);
  const { uid, permissions, active, department, organization } = request.data || {};
  if (!uid) {
    throw new HttpsError('invalid-argument', 'Officer UID is required.');
  }

  const patch = { updatedAt: new Date().toISOString() };
  if (permissions) patch.permissions = permissions;
  if (typeof active === 'boolean') {
    patch.active = active;
    await admin.auth().updateUser(uid, { disabled: !active });
    if (!active) {
      await admin.auth().revokeRefreshTokens(uid);
    }
  }
  if (department) patch.department = department;
  if (organization) patch.organization = organization;

  await db.collection('officers').doc(uid).update(patch);
  return { ok: true };
});
