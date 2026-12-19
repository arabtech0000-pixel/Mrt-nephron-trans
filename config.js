// Your Firebase web configuration (these values are public by design; security comes from database.rules.json).
export const firebaseConfig = {
  apiKey: "AIzaSyDtE_8p4QBdEjym0XEyYLavL2fbmCBE7DU",
  authDomain: "jobify-337a2.firebaseapp.com",
  databaseURL: "https://jobify-337a2-default-rtdb.firebaseio.com",
  projectId: "jobify-337a2",
  storageBucket: "jobify-337a2.firebasestorage.app",
  messagingSenderId: "147069424633",
  appId: "1:147069424633:web:91c526f34e97252f76a328",
  measurementId: "G-H14CYRX8LS"
};

export const COMPANY = "MRT and Nephrons Transport Services";
export const PHONE = "";            // company phone for the Call buttons, e.g. "+256700000000". Leave empty to hide them.
export const CANCEL_SEC = 60;       // customer can cancel this long after a rider accepts (must match database.rules.json)
export const MAX_STRIKES = 6;       // cancelled or missed requests per day before a rider is suspended
export const SUSPEND_MS = 6 * 3600000; // suspension length (6 hours)
export const REQ_TTL = 30000;       // a rider has this long (ms) to respond to a request
export const RADIUS_KM = 15;        // riders only see requests within this distance when both locations are known
export const SEARCH_EXPIRE_MS = 5 * 60000; // unanswered requests expire after this long

// Google Maps. Leave MAPS_KEY empty here: the build fills it in from the GitHub secret GOOGLE_MAPS_API_KEY.
export const MAPS_KEY = "";
export const COUNTRY = "ug";        // places are searched in this country (2-letter code)
