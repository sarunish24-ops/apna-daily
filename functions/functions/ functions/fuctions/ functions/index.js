const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");

admin.initializeApp();

setGlobalOptions({ maxInstances: 5 });

const db = admin.firestore();
const auth = admin.auth();

const ADMIN_EMAIL = "nitinikhil.warbhe@gmail.com";

async function checkAdmin(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const user = await auth.getUser(request.auth.uid);

  if (
    user.email !== ADMIN_EMAIL ||
    user.emailVerified !== true
  ) {
    throw new HttpsError("permission-denied", "Admin only");
  }
}

exports.createOwnerAccount = onCall(async (request) => {
  await checkAdmin(request);

  const { shopId, mpin, collectionName } = request.data || {};

  if (
    typeof shopId !== "string" ||
    !/^[a-zA-Z0-9_-]{3,40}$/.test(shopId) ||
    typeof mpin !== "string" ||
    !/^[0-9]{8}$/.test(mpin) ||
    !["shops", "jobs", "marketplace", "services"].includes(collectionName)
  ) {
    throw new HttpsError("invalid-argument", "Invalid details");
  }

  const ref = db.collection(collectionName).doc(shopId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new HttpsError("not-found", "Listing not found");
  }

  const email = shopId.toLowerCase() + "@login.apnadaily.invalid";

  let user;

  try {
    user = await auth.getUserByEmail(email);
    throw new HttpsError("already-exists", "Account already exists");
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }

  user = await auth.createUser({
    email,
    password: mpin,
    emailVerified: true,
    disabled: false
  });

  await ref.update({
    ownerUid: user.uid
  });

  return { success: true, shopId };
});

exports.renewListing = onCall(async (request) => {
  await checkAdmin(request);

  const { collectionName, listingId } = request.data || {};

  if (
    !["shops", "jobs", "marketplace", "services"].includes(collectionName) ||
    typeof listingId !== "string"
  ) {
    throw new HttpsError("invalid-argument", "Invalid listing");
  }

  const ref = db.collection(collectionName).doc(listingId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new HttpsError("not-found", "Listing not found");
  }

  const now = admin.firestore.Timestamp.now();

  await ref.update({
    status: "approved",
    activeUntil: admin.firestore.Timestamp.fromMillis(
      now.toMillis() + 30 * 24 * 60 * 60 * 1000
    )
  });

  return { success: true };
});

exports.suspendListing = onCall(async (request) => {
  await checkAdmin(request);

  const { collectionName, listingId } = request.data || {};

  if (
    !["shops", "jobs", "marketplace", "services"].includes(collectionName) ||
    typeof listingId !== "string"
  ) {
    throw new HttpsError("invalid-argument", "Invalid listing");
  }

  await db.collection(collectionName).doc(listingId).update({
    status: "suspended"
  });

  return { success: true };
});

exports.deleteListing = onCall(async (request) => {
  await checkAdmin(request);

  const { collectionName, listingId } = request.data || {};

  if (
    !["shops", "jobs", "marketplace", "services"].includes(collectionName) ||
    typeof listingId !== "string"
  ) {
    throw new HttpsError("invalid-argument", "Invalid listing");
  }

  await db.collection(collectionName).doc(listingId).delete();

  return { success: true };
});
