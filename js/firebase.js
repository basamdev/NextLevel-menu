/**
 * Firebase connection for Next Level Menu (CDN — no npm needed for XAMPP).
 * Config copied exactly from Firebase Console → Project settings → Your apps.
 */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-analytics.js";

// Your web app's Firebase configuration (from Console)
export const firebaseConfig = {
  apiKey: "AIzaSyAR6mHqHqZ7xwhs8I0hoxR5WDc9a0BmuBg",
  authDomain: "nextlevel-menu.firebaseapp.com",
  projectId: "nextlevel-menu",
  storageBucket: "nextlevel-menu.firebasestorage.app",
  messagingSenderId: "1032006713816",
  appId: "1:1032006713816:web:fab343b28363be4757b2ad",
  measurementId: "G-RH59DVWN4P",
};

// Initialize Firebase (single app instance)
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Auth — admin login
export const auth = getAuth(app);

// Analytics (optional; may fail on file://)
try {
  getAnalytics(app);
} catch (_) {
  /* ignore */
}

/**
 * Firestore database ID.
 * This project uses named id "default" (Console URL: /databases/default/).
 * SDK's built-in fallback "(default)" does NOT exist here.
 * Override: localStorage.setItem('nl_fs_db', 'YOUR_ID')
 */
const FS_SETTINGS = {
  experimentalForceLongPolling: true,
  experimentalAutoDetectLongPolling: true,
};

function candidateDatabaseIds() {
  const ids = [];
  try {
    if (typeof window !== "undefined" && window.__FIRESTORE_DB_ID__) {
      ids.push(String(window.__FIRESTORE_DB_ID__));
    }
    const saved = typeof localStorage !== "undefined" && localStorage.getItem("nl_fs_db");
    if (saved && saved !== "(default)") ids.push(String(saved));
  } catch (_) {
    /* ignore */
  }
  ids.push("default", "(default)");
  return ids.filter(function (id, i, arr) {
    return id && arr.indexOf(id) === i;
  });
}

function getOrInitFirestore(databaseId) {
  try {
    return initializeFirestore(app, FS_SETTINGS, databaseId);
  } catch (_) {
    return getFirestore(app, databaseId);
  }
}

function isMissingDatabaseError(err) {
  const msg = String((err && err.message) || err || "");
  return /not found\. Please check your project configuration|Database ['"(][\w().-]+['")] not found/i.test(msg);
}

let resolvedDb = null;
let resolvedId = null;
let resolvePromise = null;

/** Resolve and cache the working Firestore instance */
export async function ensureDb() {
  if (resolvedDb) return resolvedDb;
  if (resolvePromise) return resolvePromise;

  resolvePromise = (async function () {
    const candidates = candidateDatabaseIds();

    for (let i = 0; i < candidates.length; i++) {
      const id = candidates[i];
      const instance = getOrInitFirestore(id);
      try {
        await getDoc(doc(instance, "__nl_ping__", "ping"));
        resolvedDb = instance;
        resolvedId = id;
        try {
          localStorage.setItem("nl_fs_db", id);
        } catch (_) {
          /* ignore */
        }
        console.info("[NextLevel] Firebase connected — project:", firebaseConfig.projectId, "| Firestore DB:", id);
        return resolvedDb;
      } catch (err) {
        if (isMissingDatabaseError(err)) {
          try {
            if (localStorage.getItem("nl_fs_db") === id) localStorage.removeItem("nl_fs_db");
          } catch (_) {
            /* ignore */
          }
          continue;
        }
        resolvedDb = instance;
        resolvedId = id;
        try {
          localStorage.setItem("nl_fs_db", id);
        } catch (_) {
          /* ignore */
        }
        console.info("[NextLevel] Firebase connected — project:", firebaseConfig.projectId, "| Firestore DB:", id);
        return resolvedDb;
      }
    }

    resolvePromise = null;
    throw new Error(
      "Firebase app OK, but no Firestore database matched. Tried: " +
        candidates.join(", ") +
        ". Set exact ID: localStorage.setItem('nl_fs_db','YOUR_DB_ID'); location.reload();"
    );
  })();

  return resolvePromise;
}

export function getFirestoreDatabaseId() {
  return resolvedId;
}
