// MRT and Nephrons Transport Services — Firebase-powered app (Realtime Database + Authentication)
import {
  auth, db, ref, get, set, update, push, remove, onValue, runTransaction, serverTimestamp, onDisconnect,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail
} from "./firebase.js";
import { COMPANY, PHONE, CANCEL_SEC, MAX_STRIKES, SUSPEND_MS, REQ_TTL, RADIUS_KM, SEARCH_EXPIRE_MS, MAPS_KEY, COUNTRY } from "./config.js";

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
window.addEventListener("error", e => { if (!e.message) return; let b = document.getElementById("errb"); if (!b) { b = document.createElement("div"); b.id = "errb"; b.style.cssText = "position:fixed;left:8px;right:8px;top:8px;z-index:99;background:#3a1d1d;color:#ffb4ab;padding:10px 14px;border-radius:14px;font:13px sans-serif"; document.body.appendChild(b) } b.textContent = "Something went wrong: " + e.message });
setTimeout(() => { const l = document.getElementById("ld"); if (l) l.hidden = true }, 6000);
function banner(msg) { let b = document.getElementById("errb"); if (!b) { b = document.createElement("div"); b.id = "errb"; b.style.cssText = "position:fixed;left:8px;right:8px;top:8px;z-index:99;background:#3a1d1d;color:#ffb4ab;padding:10px 14px;border-radius:14px;font:13px sans-serif"; b.onclick = () => b.remove(); document.body.appendChild(b) } b.textContent = msg }
const BAD = new Set(), PLACE = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#1B1D26"/><text x="200" y="155" fill="#8D93A1" font-family="sans-serif" font-size="16" text-anchor="middle">Photo not available</text></svg>');
document.addEventListener("error", e => { const t = e.target; if (t && t.tagName === "IMG" && !t.dataset.bad) { t.dataset.bad = "1"; BAD.add(t.getAttribute("src") || ""); t.src = PLACE } }, true);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
const num = n => Math.round(n).toLocaleString("en-US");
const money = n => "UGX " + num(n);
const kfmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1000 ? Math.round(n / 1000) + "k" : String(Math.round(n));
const arr = o => o ? Object.entries(o).map(([id, v]) => ({ id, ...v })) : [];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOUN = { D: "driver", R: "rider", K: "courier" };
const GO = { D: "Request a drive", R: "Request a rider", K: "Request pick-up & delivery" };
const ICON = n => '<svg class="i"><use href="#i-' + n + '"/></svg>';
let off = 0;
const now = () => Date.now() + off;
onValue(ref(db, ".info/serverTimeOffset"), s => { off = s.val() || 0 });

let scr = "wel", stack = [];
const SCREENS = ["wel", "auth", "rsg", "home", "trk", "det", "cht", "prf", "sup", "ntf", "done", "rdr", "rjm", "adm", "bkg", "shw", "veh"];
function show(id) { scr = id; $("sgf").hidden = $("sgt").hidden = true; SCREENS.forEach(s => $(s).classList.toggle("on", s === id)); onShow(id) }
function go(id) { stack.push(scr); show(id) }
function homeScr() { return isAdmin ? "adm" : me ? (me.role === "rider" ? "rdr" : "home") : "wel" }
function back() { show(stack.pop() || homeScr()) }
let toastT;
function toast(t) { const e = $("ts"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 2400) }
function fdate(s) { const d = new Date(s + "T00:00"); return isNaN(d) ? s : d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" }) }
function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
function ago(t) { const m = Math.round((now() - t) / 60000); if (m < 1) return "Just now"; if (m < 60) return m + " min ago"; const h = Math.round(m / 60); if (h < 24) return h + " h ago"; const d = Math.round(h / 24); return d === 1 ? "Yesterday" : d + " days ago" }
function hms(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h + ":" + ("0" + m).slice(-2) + ":" + ("0" + (s % 60)).slice(-2) }
function dayStart() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }
function svcPhone() { return PHONE ? "tel:" + PHONE : "" }

/* ---------- state ---------- */
let me = null, isAdmin = false, uid = null, subs = [];
const warned = new Set();
function dbProblem(p, e) { if (warned.size >= 2 || warned.has(p)) return; warned.add(p); banner(/permission/i.test(e.message || e.code || "") ? "Firebase blocked access to “" + p + "”. Publish the rules from database.rules.json (Firebase > Realtime Database > Rules > Publish). Tap to dismiss." : "Firebase problem with “" + p + "”: " + (e.message || e)) }
const listen = (p, cb) => { subs.push(onValue(ref(db, p), s => cb(s.val()), e => { console.warn("listen " + p, e.message); dbProblem(p, e) })) };
function stopAll() { subs.forEach(u => u()); subs = []; if (jobUnsub) { jobUnsub(); jobUnsub = null } if (chatUnsub) { chatUnsub(); chatUnsub = null } stopGeo() }
const DEFAULT_PRICING = {
  D: [{ n: "Standard", e: "3 min", i: "4", b: 5000, k: 1500 }, { n: "Comfort", e: "3 min", i: "4", b: 8000, k: 2000 }, { n: "Luxury", e: "5 min", i: "4", b: 15000, k: 3500 }, { n: "Airport Van", e: "6 min", i: "6", b: 20000, k: 2500 }],
  R: [{ n: "Boda", e: "2 min", i: "1", b: 2000, k: 700 }, { n: "Electric bike", e: "2 min", i: "1", b: 2000, k: 600 }],
  K: [{ n: "Up to 50 kg", e: "Small load", i: "Boda / car", b: 8000, k: 1000 }, { n: "Up to 100 kg", e: "Medium load", i: "Car / van", b: 15000, k: 1800 }, { n: "Up to 200 kg", e: "Large load", i: "Van", b: 30000, k: 3000 }]
};
let RIDES = JSON.parse(JSON.stringify(DEFAULT_PRICING));
function normPricing(v) { const o = {}; ["D", "R", "K"].forEach(k => { const a = v && v[k] ? Object.values(v[k]) : []; o[k] = a.length ? a : JSON.parse(JSON.stringify(DEFAULT_PRICING[k])) }); return o }
const SERVICES = [["airport", "Airport pickup", "Flights, any time of day", "plane"], ["wedding", "Wedding & luxury cars", "Make the day special", "heart"], ["trip", "Trips & tours", "Vans for groups and families", "pin"], ["bus", "Group transport", "Buses for big groups", "bus"]];
const svcName = k => (SERVICES.find(s => s[0] === k) || [0, k])[1];
const PLACES = ["Airport", "Central Station", "City Mall", "University Campus", "General Hospital", "Main Market", "Stadium", "Grand Hotel", "Bus Terminal", "Business District", "Beach Road", "Convention Centre"]; // edit for your city
const STARTER_FLEET = [
  { id: "noah", name: "Toyota Noah", kind: "Van", seats: 7, comfort: "High", desc: "A roomy family van with comfortable cloth seats and plenty of space to stretch out. A great choice for airport transfers, family trips and small groups.", tags: ["Roomy cabin", "Comfortable seats", "Group trips", "Airport transfers"], imgs: ["noah-1.jpg", "noah-2.jpg", "noah-3.jpg"] },
  { id: "noahsi", name: "Toyota Noah Si", kind: "Van", seats: 7, comfort: "High", desc: "The Noah Si is a spacious van with a sporty look, comfortable seats and room for the whole group. A dependable choice for trips, family outings and airport transfers.", tags: ["Roomy cabin", "Group trips", "Airport transfers", "Family outings"], imgs: ["si-1.jpg", "si-2.jpg", "si-3.jpg", "si-4.jpg", "si-5.jpg", "si-6.jpg"] },
  { id: "outback", name: "Subaru Outback", kind: "Wagon", seats: 4, comfort: "High", desc: "A smooth, comfortable wagon with a spacious back seat and a large boot. Ideal for airport pickups, business travel and longer journeys.", tags: ["Spacious back seat", "Large boot", "Smooth ride", "Airport pickups"], imgs: ["out-1.jpg", "out-2.jpg", "out-3.jpg", "out-4.jpg"] },
  { id: "bmw", name: "BMW X1", kind: "Luxury SUV", seats: 4, comfort: "Very high", desc: "A premium SUV for people who want to arrive in style. A stylish choice for weddings and special occasions.", tags: ["Premium look", "Weddings", "Special occasions"], imgs: ["bmw-1.jpg"] },
  { id: "legacy", name: "Subaru Legacy", kind: "Sedan", seats: 4, comfort: "High", desc: "A smooth and comfortable sedan with a sporty touch. A good fit for airport pickups, business travel and city rides.", tags: ["Smooth ride", "Airport pickups", "Business travel"], imgs: ["legacy-1.jpg"] },
  { id: "blacksuv", name: "Black Toyota SUV", kind: "SUV", seats: 4, comfort: "High", desc: "A comfortable SUV with a sunroof and a stylish cabin. Great for city rides, airport pickups and special trips.", tags: ["Sunroof", "Stylish cabin", "Airport pickups"], imgs: ["suv-1.jpg", "suv-2.jpg"] }
];
let FLEET = [];
const normFleet = v => arr(v).map(f => ({ ...f, imgs: Object.values(f.imgs || {}), tags: Object.values(f.tags || {}) }));

/* distance estimate (replace with Google Maps distance when the Maps key is added) */
const XY = { "airport": [-35, -12], "central station": [0, 0], "city mall": [4, 3], "university campus": [7, -5], "general hospital": [-3, 6], "main market": [2, -2], "stadium": [9, 6], "grand hotel": [1, 2], "bus terminal": [-1, -1], "business district": [3, 1], "beach road": [15, -8], "convention centre": [5, 4] };
const hsh = t => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 100003; return h };
function estKm(a, b) { a = a.trim().toLowerCase(); b = b.trim().toLowerCase(); const p = XY[a], q = XY[b]; if (p && q) return Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) * 12.5) / 10); return 2 + (hsh([a, b].sort().join("|")) % 180) / 10 }
function fareOf(r, km) { const d = Math.round(km * r.k / 500) * 500; return { d, t: r.b + d } }
function hav(a, b) { const R = 6371, rad = x => x * Math.PI / 180, dl = rad(b.lat - a.lat), dn = rad(b.lng - a.lng), q = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(q)) }

/* ---------- boot / auth ---------- */
const LOGO = "logo.jpg";
["lg", "lg2", "lg3", "lg4"].forEach(i => { const e = $(i); e.textContent = ""; e.style.background = "#000"; const m = el("img"); m.src = LOGO; m.alt = COMPANY + " logo"; m.style.cssText = "width:100%;height:100%;object-fit:cover"; e.appendChild(m) });
$("lg4").style.width = $("lg4").style.height = "64px";
["cn", "cn2", "cn3", "cn4"].forEach(i => $(i).textContent = COMPANY);
["call", "call2", "call3", "call5"].forEach(i => { if (PHONE) $(i).href = "tel:" + PHONE; else $(i).hidden = true });
let pendingRole = localStorage.getItem("mrt_role") || "", linkMode = false, pendingEmail = "";
const authMsg = e => ({ "auth/unauthorized-domain": "This website isn’t authorised in Firebase yet (Authentication > Settings > Authorized domains).", "auth/operation-not-allowed": "This sign-in method isn’t enabled in Firebase yet.", "auth/invalid-action-code": "This sign-in link has expired or was already used. Please request a new one.", "auth/network-request-failed": "No internet connection.", "auth/weak-password": "Choose a password with at least 6 characters.", "auth/user-disabled": "This account has been disabled.", "auth/too-many-requests": "Too many attempts. Please wait a moment and try again." }[e.code] || e.message);
$("roles").onclick = e => { const b = e.target.closest(".po"); if (b) cfgAuth(b.dataset.role) };
function cfgAuth(role) {
  pendingRole = role; localStorage.setItem("mrt_role", role); linkMode = false;
  $("ah").textContent = role === "admin" ? "Admin sign-in" : role === "rider" ? "Continue as a rider or driver" : "Continue as a customer";
  $("aem").value = ""; $("apw").value = ""; $("gbtn").hidden = $("aor").hidden = NATIVE; $("apw").hidden = $("axt").hidden = false; $("acon").textContent = "Continue";
  $("anote").textContent = role === "admin" ? "Only accounts added by the business owner can open the admin app." : "We’ll log you in if you already have an account, or create one for you.";
  go("auth");
}
$("back7").onclick = $("back8").onclick = back;
$("gbtn").onclick = async () => {
  const p = new GoogleAuthProvider();
  try { await signInWithPopup(auth, p) } catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") signInWithRedirect(auth, p);
    else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") toast(authMsg(e));
  }
};
async function sendLink() {
  const email = $("aem").value.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) { toast("Enter a valid email address"); return }
  try {
    if (linkMode) { await signInWithEmailLink(auth, email, location.href); history.replaceState(null, "", location.pathname); return }
    await sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
    localStorage.setItem("mrt_email", email); $("anote").textContent = "We sent a sign-in link to " + email + ". Open it on this device to continue.";
  } catch (e) { toast(authMsg(e)) }
}
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) || /; wv\)/.test(navigator.userAgent);
async function passAuth() {
  if (linkMode) return sendLink();
  const email = $("aem").value.trim().toLowerCase(), pw = $("apw").value;
  if (!EMAIL_RE.test(email)) { toast("Enter a valid email address"); return } if (pw.length < 6) { toast("Choose a password with at least 6 characters"); return }
  try { await createUserWithEmailAndPassword(auth, email, pw) } catch (e) {
    if (e.code === "auth/email-already-in-use") { try { await signInWithEmailAndPassword(auth, email, pw) } catch (e2) { toast(e2.code === "auth/invalid-credential" || e2.code === "auth/wrong-password" ? "Wrong password for this email. Use “Forgot password?” to reset it." : authMsg(e2)) } } else toast(authMsg(e));
  }
}
$("acon").onclick = passAuth; $("aem").onkeydown = $("apw").onkeydown = e => { if (e.key === "Enter") passAuth() };
$("alink").onclick = () => { linkMode = false; sendLink() };
$("aforgot").onclick = async () => { const email = $("aem").value.trim().toLowerCase(); if (!EMAIL_RE.test(email)) { toast("Type your email address first"); return } try { await sendPasswordResetEmail(auth, email); toast("Password reset email sent. Check your inbox.") } catch (e) { toast(authMsg(e)) } };
if (NATIVE) { $("alink").hidden = true }
if (isSignInWithEmailLink(auth, location.href)) {
  linkMode = true; $("ah").textContent = "Confirm your email"; $("anote").textContent = "Enter the same email address to finish signing in."; $("acon").textContent = "Finish sign-in"; $("gbtn").hidden = $("aor").hidden = true; $("apw").hidden = $("axt").hidden = true;
  const em = localStorage.getItem("mrt_email"); $("aem").value = em || "";
  show("auth");
  if (em) signInWithEmailLink(auth, em, location.href).then(() => history.replaceState(null, "", location.pathname)).catch(e => toast(authMsg(e)));
}
onAuthStateChanged(auth, u => { onUser(u).catch(e => { console.error(e); toast("Couldn’t load your account: " + e.message) }).finally(() => { $("ld").hidden = true }) });
async function onUser(u) {
  stopAll(); me = null; isAdmin = false; uid = null; resetCaches();
  if (!u) { if (!linkMode) { stack = []; show("wel") } return }
  uid = u.uid;
  const adm = await get(ref(db, "admins/" + uid)).then(s => s.exists()).catch(() => false);
  if (adm && (pendingRole === "admin" || !pendingRole)) { isAdmin = true; me = { uid, email: u.email || "", name: u.displayName || "Admin", role: "admin" }; startAdmin(); return }
  if (pendingRole === "admin") { toast("This account isn’t an admin. Ask the business owner to add it."); await signOut(auth); return }
  const snap = await get(ref(db, "users/" + uid)); const prof = snap.val();
  if (!prof) {
    if (pendingRole === "rider") { me = { uid, email: u.email || "", name: u.displayName || "", role: "rider-new" }; $("rsm").textContent = "Create your rider account for " + (u.email || "your account"); $("rnm").value = u.displayName || ""; stack = []; show("rsg"); return }
    const p = { role: "customer", email: u.email || "", name: u.displayName || (u.email || "").split("@")[0], phone: "", createdAt: serverTimestamp() };
    await set(ref(db, "users/" + uid), p); me = { uid, ...p, createdAt: Date.now() };
  } else {
    me = { uid, ...prof };
    if (pendingRole && pendingRole !== prof.role) toast("This account is registered as a " + prof.role + ".");
  }
  stack = []; if (me.role === "rider") startRider(); else startCustomer();
}
function resetCaches() { MYREQ = []; MYBK = []; NOTES = []; CH.support = []; CH.ride = []; pins = {}; trip = null; RP = null; OPEN = []; RJ = []; RB = []; JOB = null; lastSt = {}; openPub = {}; openChecked = {}; firstReq = true; A = { riders: {}, users: {}, requests: {}, bookings: {}, reviews: {}, support: {} } }
async function doSignOut() { try { if (RP && RP.online) await update(ref(db, "riders/" + uid), { online: false }) } catch (e) { } stopAll(); await signOut(auth); localStorage.removeItem("mrt_role"); pendingRole = "" }
$("pout").onclick = doSignOut; $("rout").onclick = doSignOut; $("aout").onclick = doSignOut;

/* rider sign-up */
let vt = "D";
$("vC").onclick = $("vM").onclick = e => { vt = e.currentTarget === $("vC") ? "D" : "R"; $("vC").classList.toggle("on", vt === "D"); $("vM").classList.toggle("on", vt === "R") };
$("rcreate").onclick = async () => {
  const n = $("rnm").value.trim(), p = $("rpl").value.trim(), ph = $("rph").value.trim();
  if (!n || !p || !ph) { toast("Add your name, phone number and plate number"); return }
  try {
    await set(ref(db, "users/" + uid), { role: "rider", email: me.email, name: n, phone: ph, createdAt: serverTimestamp() });
    await set(ref(db, "riders/" + uid), { name: n, type: vt, model: $("rmd").value.trim() || (vt === "D" ? "Car" : "Motorbike"), plate: p, phone: ph, email: me.email, online: false, createdAt: serverTimestamp() });
    me = { uid, email: me.email, name: n, phone: ph, role: "rider" }; toast("Rider account created"); startRider();
  } catch (e) { toast("Couldn’t create the account: " + e.message) }
};

/* ---------- customer: state ---------- */
let MYREQ = [], MYBK = [], NOTES = [], pins = {}, trip = null, lastSt = {}, openPub = {}, firstReq = true, mode = "D", sel = 0, myLoc = null, pay = "cash", rating = 0;
const CH = { support: [], ride: [] }; let chatMode = "support", chatUnsub = null, chatPeer = null, chatPath = "";
let RP = null, OPEN = [], RJ = [], RB = [], JOB = null, jobUnsub = null, jobKey = "", geoW = null, lastGeo = 0;
let A = { riders: {}, users: {}, requests: {}, bookings: {}, reviews: {}, support: {} };
function onShow(id) { if (id === "ntf") renderNotes(); else if (id === "rdr") renderRider(); else if (id === "adm") renderAdmin(); else if (id === "trk") { tripMapSig = ""; updTripMap() } else if (id === "rjm" && JOB) renderJob() }

function startCustomer() {
  listen("pricing", v => { RIDES = normPricing(v); render(); updEst() });
  FLEET = STARTER_FLEET.map(f => ({ ...f, avail: true }));
  listen("fleet", v => { const f = normFleet(v); FLEET = f.length ? f : STARTER_FLEET.map(x => ({ ...x, avail: true })); if (scr === "bkg") renderFleet(); if (scr === "shw") renderShow() });
  listen("requests/" + uid, onMyReqs);
  listen("bookings/" + uid, v => { MYBK = arr(v); if (scr === "bkg") renderMyBk() });
  listen("notifications/" + uid, v => { NOTES = arr(v).sort((a, b) => (b.w || 0) - (a.w || 0)); renderNotes() });
  startSupportListen();
  listen("support/" + uid + "/pins", v => { pins = v || {}; renderPins() });
  render(); updEst(); stack = []; show("home");
}
function startSupportListen() { listen("support/" + uid + "/msgs", v => { const p = CH.support.length; CH.support = arr(v).sort((a, b) => a.t - b.t); if (scr === "cht" && chatMode === "support") paintChat(); else if (CH.support.length > p && CH.support[CH.support.length - 1].from !== uid && p) toast("New message from support") }) }
async function addNote(t, b) { try { await push(ref(db, "notifications/" + uid), { t, b, w: serverTimestamp(), u: true }) } catch (e) { } }

/* ---------- customer: home ---------- */
function render() {
  const ic = mode === "D" ? "wheel" : mode === "R" ? "bike" : "pkg", si = mode === "K" ? "pkg" : "seat";
  $("rides").innerHTML = RIDES[mode].map((r, i) => '<div class="ride' + (i === sel ? ' on' : '') + '" data-i="' + i + '" tabindex="0"><b></b><span class="mu" style="color:inherit;opacity:.7"></span><span class="sub">' + ICON(si) + '<s></s></span><span class="mu" style="color:inherit;opacity:.7;font-size:11px"></span><span class="bt"><span class="wh">' + ICON(ic) + '</span><span></span></span></div>').join("");
  $("rides").querySelectorAll(".ride").forEach((c, i) => { const r = RIDES[mode][i]; c.querySelector("b").textContent = r.n; c.children[1].textContent = r.e; c.querySelector("s").textContent = r.i; c.children[3].textContent = "+" + num(r.k) + "/km"; c.querySelector(".bt").lastChild.textContent = money(r.b) });
  ["D", "R", "K"].forEach(m => $("m" + m).classList.toggle("on", mode === m)); $("go").textContent = GO[mode];
  $("pkb").hidden = mode !== "K"; $("lbl").textContent = mode === "K" ? "Choose a package size" : "Choose a ride";
  $("from").placeholder = mode === "K" ? "Package pick-up address" : "Add a pick-up location"; $("to").placeholder = mode === "K" ? "Delivery address" : "Add your destination"; updEst();
}
let estSeq = 0;
async function updEst() {
  const f = $("from").value.trim(), t = $("to").value.trim(), r = RIDES[mode][sel] || RIDES[mode][0], e = $("est"); if (!r) return;
  if (!t) { e.textContent = "Fare: " + money(r.b) + " base + " + money(r.k) + " per km. Add a destination for an estimate."; return }
  const my = ++estSeq; let info = null;
  if (MAPS_KEY && PICK.from && PICK.to) { e.textContent = "Calculating the fare…"; info = await tripInfo(f, t, false); if (my !== estSeq) return }
  const km = info ? info.km : estKm(f || "Current location", t);
  e.textContent = "Estimated fare: " + money(fareOf(r, km).t) + " (" + km.toFixed(1) + " km" + (info ? ", about " + info.min + " min" : MAPS_KEY ? ", pick a suggestion for an exact fare" : ", estimate") + ")";
}
const setMode = m => { mode = m; sel = 0; render() };
$("mD").onclick = () => setMode("D"); $("mR").onclick = () => setMode("R"); $("mK").onclick = () => setMode("K");
function pick(i) { sel = i; document.querySelectorAll(".ride").forEach((x, j) => x.classList.toggle("on", j === i)); updEst() }
$("rides").onclick = e => { const c = e.target.closest(".ride"); if (c) pick(+c.dataset.i) };
$("rides").onkeydown = e => { if (e.key === "Enter" && e.target.classList.contains("ride")) pick(+e.target.dataset.i) };
$("swap").onclick = () => { const a = $("from").value; $("from").value = $("to").value; $("to").value = a; const pf = PICK.from; if (PICK.to) PICK.from = PICK.to; else delete PICK.from; if (pf) PICK.to = pf; else delete PICK.to; updEst() };
["from", "to"].forEach(id => $(id).addEventListener("input", updEst));
/* ---------- Google Maps (places, routes, live map) ---------- */
let mapsP = null, gm = null, mapsBad = false;
window.gm_authFailure = () => { mapsBad = true; toast("Google Maps key problem. Check the key restrictions in Google Cloud.") };
function loadMaps() {
  if (!MAPS_KEY || mapsBad) return Promise.resolve(false); if (mapsP) return mapsP;
  mapsP = new Promise(res => {
    window.__gmReady = () => res(true); const s = document.createElement("script");
    s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(MAPS_KEY) + "&v=weekly&loading=async&callback=__gmReady&language=en&region=" + COUNTRY.toUpperCase();
    s.async = true; s.onerror = () => { mapsP = null; res(false) }; document.head.appendChild(s);
  });
  return mapsP;
}
async function gmLib() {
  try {
    if (!(await loadMaps())) return null;
    if (!gm) { const L = await Promise.all(["maps", "places", "routes", "geocoding"].map(n => google.maps.importLibrary(n))); gm = { maps: L[0], places: L[1], routes: L[2], geocoding: L[3] } }
    return gm;
  } catch (e) { console.warn("maps", e.message); return null }
}
let sessTok = null;
async function suggest(q) {
  const g = await gmLib(); if (!g) return [];
  try {
    sessTok = sessTok || new g.places.AutocompleteSessionToken(); const req = { input: q, sessionToken: sessTok, includedRegionCodes: [COUNTRY] }; if (PICK.from) req.origin = { lat: PICK.from.lat, lng: PICK.from.lng };
    const { suggestions } = await g.places.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
    return suggestions.filter(s => s.placePrediction).slice(0, 5).map(s => ({ text: (s.placePrediction.text && s.placePrediction.text.text) || String(s.placePrediction.text), pred: s.placePrediction }));
  } catch (e) { console.warn("autocomplete", e.message); return [] }
}
async function resolvePred(pred) {
  try { const pl = pred.toPlace(); await pl.fetchFields({ fields: ["location", "formattedAddress", "displayName"] }); sessTok = null; return { lat: pl.location.lat(), lng: pl.location.lng(), addr: pl.formattedAddress || pl.displayName || "" } } catch (e) { console.warn("place", e.message); return null }
}
async function geocodeText(t) {
  const g = await gmLib(); if (!g) return null;
  try { const { results } = await new g.geocoding.Geocoder().geocode({ address: t, region: COUNTRY, componentRestrictions: { country: COUNTRY.toUpperCase() } }); if (!results || !results.length) return null; const l = results[0].geometry.location; return { lat: l.lat(), lng: l.lng(), addr: results[0].formatted_address } } catch (e) { return null }
}
async function reverseGeo(p) {
  const g = await gmLib(); if (!g) return "";
  try { const { results } = await new g.geocoding.Geocoder().geocode({ location: { lat: p.lat, lng: p.lng } }); return results && results[0] ? results[0].formatted_address : "" } catch (e) { return "" }
}
async function routeInfo(a, b) {
  const g = await gmLib(); if (!g || !a || !b) return null;
  try {
    const { routes } = await g.routes.Route.computeRoutes({ origin: { lat: a.lat, lng: a.lng }, destination: { lat: b.lat, lng: b.lng }, travelMode: "DRIVING", fields: ["distanceMeters", "durationMillis", "path"] });
    const r = routes && routes[0]; if (!r) return null; const pts = r.path || [], st = Math.max(1, Math.ceil(pts.length / 80));
    return { km: r.distanceMeters / 1000, min: Math.max(1, Math.round(r.durationMillis / 60000)), path: pts.filter((_, i) => i % st === 0 || i === pts.length - 1).map(p => [+(+p.lat).toFixed(5), +(+p.lng).toFixed(5)]) };
  } catch (e) { console.warn("route", e.message); return null }
}
const routeCache = {};
async function tripInfo(f, t, geo) {
  const a = PICK.from || (geo && f ? await geocodeText(f) : null), b = PICK.to || (geo && t ? await geocodeText(t) : null); if (!a || !b) return null;
  const key = [a.lat, a.lng, b.lat, b.lng].join(); if (!routeCache[key]) { const r = await routeInfo(a, b); if (!r) return null; routeCache[key] = r } return { ...routeCache[key], a, b };
}
const DARK = [{ elementType: "geometry", stylers: [{ color: "#10131B" }] }, { elementType: "labels.text.fill", stylers: [{ color: "#8D93A1" }] }, { elementType: "labels.text.stroke", stylers: [{ color: "#0A0B10" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#232733" }] }, { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#2c3140" }] }, { featureType: "water", elementType: "geometry", stylers: [{ color: "#0b1320" }] }, { featureType: "poi", stylers: [{ visibility: "off" }] }, { featureType: "transit", stylers: [{ visibility: "off" }] }, { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#232733" }] }];
const MAPS = {};
async function showMap(key, elId, cfg) {
  const el = $(elId), g = await gmLib(); if (!g) { el.hidden = true; return } el.hidden = false; let m = MAPS[key];
  if (!m) { m = { map: new g.maps.Map(el, { center: { lat: 0.3476, lng: 32.5825 }, zoom: 12, disableDefaultUI: true, gestureHandling: "greedy", styles: DARK, backgroundColor: "#0F1118" }), mk: {}, line: null, fit: "" }; MAPS[key] = m }
  const mark = (k, pos, color) => { if (!pos) { if (m.mk[k]) { m.mk[k].setMap(null); delete m.mk[k] } return } const ll = { lat: pos.lat, lng: pos.lng }; if (m.mk[k]) m.mk[k].setPosition(ll); else m.mk[k] = new google.maps.Marker({ map: m.map, position: ll, icon: { path: google.maps.SymbolPath.CIRCLE, scale: k === "rider" ? 8 : 10, fillColor: color, fillOpacity: 1, strokeColor: "#0A0B10", strokeWeight: 3 } }) };
  mark("pickup", cfg.pickup, "#22E55C"); mark("drop", cfg.drop, "#FFFFFF"); mark("rider", cfg.rider, "#F5C542");
  const pts = (cfg.path || []).map(p => ({ lat: p[0], lng: p[1] }));
  if (pts.length) { if (!m.line) m.line = new google.maps.Polyline({ map: m.map, strokeColor: "#22E55C", strokeWeight: 5, strokeOpacity: .9 }); m.line.setPath(pts) } else if (m.line) { m.line.setMap(null); m.line = null }
  const sig = [cfg.pickup && cfg.pickup.lat, cfg.drop && cfg.drop.lat, pts.length].join(), b = new google.maps.LatLngBounds(); [cfg.pickup, cfg.drop, cfg.rider].forEach(p => p && b.extend({ lat: p.lat, lng: p.lng })); pts.forEach(p => b.extend(p));
  const sh = cfg.sheet && $(cfg.sheet), padB = sh ? (sh.classList.contains("min") ? 110 : Math.min(sh.offsetHeight, window.innerHeight * 0.68) + 24) : 40;
  google.maps.event.trigger(m.map, "resize"); if (!b.isEmpty() && m.fit !== sig) { m.map.fitBounds(b, { top: 130, bottom: padB, left: 30, right: 30 }); m.fit = sig }
}
let tripMapSig = "";
function updTripMap() { if (!MAPS_KEY || !trip || scr !== "trk") return; const sg = [trip.id, trip.status, trip.riderLoc && trip.riderLoc.lat, trip.riderLoc && trip.riderLoc.lng].join(); if (sg === tripMapSig) return; tripMapSig = sg; showMap("trk", "gmC", { pickup: trip.fromLoc, drop: trip.toLoc, rider: trip.riderLoc, path: trip.path, sheet: "sht" }) }
let etaMin = null, etaAt = 0, etaFor = "";
async function updEta() { if (!MAPS_KEY || !trip || !trip.riderLoc || !trip.fromLoc || Date.now() - etaAt < 30000) return; if (etaFor !== trip.id) { etaFor = trip.id; etaMin = null } etaAt = Date.now(); const r = await routeInfo(trip.riderLoc, trip.fromLoc); if (r) etaMin = r.min }
/* place suggestions for any address box */
const PICK = {};
function attachSuggest(id, sgId, after) {
  const i = $(id), g = $(sgId); let tm = null, seq = 0;
  const draw = async () => {
    const q = i.value.trim(), ql = q.toLowerCase(), my = ++seq; let items = [];
    [me && me.home, me && me.work].forEach(p => { if (p && (!q || p.toLowerCase().includes(ql))) items.push({ text: p }) });
    if (MAPS_KEY) { if (q.length >= 2) { const r = await suggest(q); if (my !== seq) return; r.forEach(x => items.push(x)) } } else PLACES.filter(p => !q || p.toLowerCase().includes(ql)).slice(0, 5).forEach(p => items.push({ text: p }));
    items = items.slice(0, 6); g.innerHTML = ""; g._items = items;
    items.forEach((it, k) => { const b = el("button"); b.type = "button"; b.dataset.k = k; b.innerHTML = ICON("pin").replace('class="i"', 'class="i" style="width:16px;height:16px;flex:none"'); b.appendChild(document.createTextNode(it.text)); g.appendChild(b) });
    const raw = q; if (raw && !MAPS_KEY && !items.some(x => x.text === raw)) { const u = el("button"); u.type = "button"; u.dataset.k = "raw"; u.textContent = "Use “" + raw + "”"; g.appendChild(u) }
    g.hidden = !g.children.length;
  };
  i.addEventListener("input", () => { delete PICK[id]; clearTimeout(tm); tm = setTimeout(draw, MAPS_KEY ? 250 : 0); if (after) after(id) });
  i.addEventListener("focus", draw); i.addEventListener("blur", () => setTimeout(() => g.hidden = true, 150));
  g.addEventListener("pointerdown", async e => {
    const b = e.target.closest("button"); if (!b) return; e.preventDefault(); g.hidden = true; if (b.dataset.k === "raw") { if (after) after(id); return }
    const it = g._items[+b.dataset.k]; i.value = it.text; if (it.pred) { const p = await resolvePred(it.pred); if (p) { PICK[id] = p; i.value = p.addr || it.text } } if (after) after(id);
  });
}
$("qk").onclick = async e => {
  const b = e.target.closest("button"); if (!b) return; const q = b.dataset.q;
  if (q === "air") { $("to").value = "Airport"; delete PICK.to; if (MAPS_KEY) { const p = await geocodeText("Airport"); if (p) { PICK.to = p; $("to").value = p.addr } } }
  else if (q === "loc") {
    if (!navigator.geolocation) { toast("Location isn’t available on this device"); return }
    navigator.geolocation.getCurrentPosition(async p => { const pos = { lat: p.coords.latitude, lng: p.coords.longitude }, ad = MAPS_KEY ? await reverseGeo(pos) : ""; PICK.from = { ...pos, addr: ad || "My current location" }; $("from").value = ad || "My current location"; updEst() }, () => toast("Couldn’t get your location. Check the permission."));
  } else if (me[q]) { $("to").value = me[q]; delete PICK.to; if (MAPS_KEY) { const p = await geocodeText(me[q]); if (p) PICK.to = p } } else toast("Add your " + q + " address in your profile");
  updEst();
};
let estT = null;
attachSuggest("from", "sgf", () => { clearTimeout(estT); estT = setTimeout(updEst, 400) });
attachSuggest("to", "sgt", () => { clearTimeout(estT); estT = setTimeout(updEst, 400) });
attachSuggest("bpk", "sgb1"); attachSuggest("bds", "sgb2");

/* request a ride */
$("go").onclick = async () => {
  if (trip) { toast("You already have an active request"); show("trk"); return }
  if (!$("to").value.trim()) { toast(mode === "K" ? "Add the delivery address" : "Add your destination first"); $("to").focus(); return }
  if (mode === "K" && (!$("rcn").value.trim() || !$("rcp").value.trim())) { toast("Add the receiver’s name and phone"); return }
  $("go").disabled = true;
  try {
    if (!$("from").value.trim() && !PICK.from && mode !== "K") { const p = await getPos(); if (p) { const ad = MAPS_KEY ? await reverseGeo(p) : ""; PICK.from = { ...p, addr: ad || "My current location" }; $("from").value = PICK.from.addr } }
    const r = RIDES[mode][sel], from = $("from").value.trim() || (mode === "K" ? "Not set" : "Current location"), to = $("to").value.trim();
    const info = MAPS_KEY ? await tripInfo(from, to, true) : null, km = info ? info.km : estKm(from, to), fr = fareOf(r, km);
    const id = push(ref(db, "requests/" + uid)).key, type = mode === "D" ? "D" : "R";
    const rec = { cust: uid, custName: me.name || "Customer", custPhone: me.phone || "", from, to, mode, type, ride: r.n, base: r.b, rate: r.k, dist: fr.d, km, fare: fr.t, pay: "cash", status: "searching", createdAt: serverTimestamp() };
    if (mode === "K") { rec.recvName = $("rcn").value.trim(); rec.recvPhone = $("rcp").value.trim() }
    if (info) { rec.fromLoc = { lat: info.a.lat, lng: info.a.lng }; rec.toLoc = { lat: info.b.lat, lng: info.b.lng }; rec.dur = info.min; rec.path = info.path } else if (PICK.from) rec.fromLoc = { lat: PICK.from.lat, lng: PICK.from.lng };
    openChecked[id] = true; await set(ref(db, "requests/" + uid + "/" + id), rec); await publishOpen(id, rec); toast("Request sent");
  } catch (e) { toast("Couldn’t send the request: " + e.message) }
  $("go").disabled = false;
};
let openChecked = {}, lastJobId = "";
async function publishOpen(id, r) {
  const o = { cust: uid, type: r.type, ride: r.ride, from: r.from, to: r.to, km: r.km, fare: r.fare, pay: r.pay, custName: r.custName, createdAt: serverTimestamp() };
  if (r.fromLoc) o.loc = r.fromLoc; await set(ref(db, "open/" + id), o);
}
const getPos = () => new Promise(res => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 6000, maximumAge: 60000 }) });
function onMyReqs(v) {
  MYREQ = arr(v).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  MYREQ.forEach(r => {
    const p = lastSt[r.id]; if (p && p !== r.status) onTransition(r, p);
    lastSt[r.id] = r.status;
    if (r.status === "searching" && !openChecked[r.id]) { openChecked[r.id] = true; get(ref(db, "open/" + r.id)).then(sn => { if (!sn.exists()) publishOpen(r.id, r) }).catch(() => { }) }
  });
  trip = MYREQ.filter(r => ["searching", "assigned", "arrived", "trip"].includes(r.status)).pop() || null;
  if (trip) { if (firstReq && scr === "home") show("trk"); else if (scr === "home" && !stack.length && lastTripId !== trip.id) show("trk"); if (lastTripId !== trip.id) $("sht").classList.remove("min"); lastTripId = trip.id; renderTrip() }
  else if (["trk", "det"].includes(scr) || (scr === "cht" && chatMode === "ride")) { stack = []; show("home") }
  firstReq = false;
}
let lastTripId = "";
function onTransition(r, p) {
  const n = NOUN[r.mode] || "rider";
  if (r.status === "assigned") { toast("Your " + n + " is on the way"); addNote("Your " + n + " is on the way", (r.riderName || "") + " • " + (r.riderModel || "") + " • " + (r.riderPlate || "")) }
  else if (r.status === "arrived") { toast("Your " + n + " has arrived"); addNote("Your " + n + " has arrived", "Please meet them at your pick-up point.") }
  else if (r.status === "trip") addNote(r.mode === "K" ? "Package picked up" : "Trip started", "On the way to " + r.to)
  else if (r.status === "done") completeTrip(r)
  else if (r.status === "searching" && (p === "assigned" || p === "arrived")) { toast("Your rider cancelled. We’re finding another one."); addNote("Rider cancelled", "We’re finding you another " + n + "."); publishOpen(r.id, r).catch(() => { }) }
  else if (r.status === "expired") { toast("No rider accepted in time. Please try again.") }
}
function srvEta() {
  if (etaMin) return "About " + etaMin + " min away";
  if (trip && trip.riderLoc && trip.fromLoc) { const km = hav(trip.riderLoc, trip.fromLoc), m = Math.max(1, Math.round(km / 25 * 60)); return "About " + m + " min away" }
  return "On the way";
}
function renderTrip() {
  if (!trip) return; const t = trip, st = t.status, n = NOUN[t.mode] || "rider";
  $("tf").textContent = t.from; $("tt").textContent = t.to; $("b1").textContent = money(t.base); $("bl2").textContent = "Distance charge (" + t.km.toFixed(1) + " km × " + money(t.rate) + ")"; $("b2").textContent = money(t.dist);
  $("bpay").textContent = "Cash • pay your " + n + " on arrival"; $("bn").textContent = "Total • " + t.ride; $("bt").textContent = money(t.fare);
  $("dn").textContent = t.ride; $("ds").textContent = t.mode === "D" ? "Car" : t.mode === "R" ? "1 Rider" : t.ride;
  if (st === "searching") {
    $("eta1").textContent = "Finding your nearest " + n; $("eta2").textContent = "…"; $("find").hidden = false; $("find").lastChild.textContent = "Looking for the nearest " + n + "…"; $("dcard").hidden = true; $("cancel").hidden = false; $("cancel").textContent = "Cancel request"; $("cinfo").hidden = true;
  } else {
    $("find").hidden = true; $("dcard").hidden = false; $("dnm").textContent = $("d2n").textContent = t.riderName || ""; $("dcar").textContent = $("d2c").textContent = t.riderModel || ""; $("dpl").textContent = $("d2p").textContent = t.riderPlate || "";
    if (st === "assigned") {
      const left = CANCEL_SEC - (now() - (t.assignedAt || now())) / 1000; $("eta1").textContent = "Your " + n + " is coming"; $("eta2").textContent = srvEta();
      if (left > 0) { $("cancel").hidden = false; $("cancel").textContent = "Cancel request (" + Math.floor(left / 60) + ":" + ("0" + Math.floor(left % 60)).slice(-2) + ")"; $("cinfo").hidden = true } else { $("cancel").hidden = true; $("cinfo").hidden = false }
    } else if (st === "arrived") { $("eta1").textContent = "Your " + n + " has arrived"; $("eta2").textContent = "Now"; $("cancel").hidden = true; $("cinfo").hidden = true }
    else { $("eta1").textContent = t.mode === "K" ? "Package picked up, on its way" : "Trip in progress"; $("eta2").textContent = "Live"; $("cancel").hidden = true; $("cinfo").hidden = true }
  }
  if (scr === "cht" && chatMode === "ride") renderProg();
  $("pt").textContent = $("eta1").textContent + " • " + $("eta2").textContent;
  updTripMap(); if (t.status === "assigned") updEta();
}
$("cancel").onclick = async () => {
  if (!trip) return; const id = trip.id, st = trip.status;
  try { await update(ref(db, "requests/" + uid + "/" + id), { status: "cancelled" }); if (st === "searching") remove(ref(db, "open/" + id)).catch(() => { }); toast("Request cancelled"); addNote("Request cancelled", "Your " + trip.ride + " request was cancelled.") } catch (e) { toast("Can’t cancel now: " + e.message) }
};
$("back").onclick = () => toast($("cancel").hidden ? "Your trip is in progress" : "Tap Cancel request to cancel");
$("dcard").onclick = () => go("det"); $("back2").onclick = back;
function completeTrip(r) {
  $("dtitle").textContent = r.mode === "K" ? "Package delivered" : "Task completed"; $("dsub").textContent = r.mode === "K" ? "Your package was delivered to the receiver." : "You have arrived at your destination.";
  $("df").textContent = r.from; $("dt").textContent = r.to; $("dpay").textContent = "Cash"; $("dtot").textContent = money(r.fare); setRating(0); $("rtx").value = ""; $("rsend").disabled = false; $("rsend").textContent = "Send review";
  doneReq = r; addNote(r.mode === "K" ? "Package delivered" : "Task completed", "Tell us how it went and rate your experience."); stack = []; show("done");
}
let doneReq = null;
function setRating(n) { rating = n; document.querySelectorAll("#stars button").forEach((b, i) => b.classList.toggle("on", i < n)) }
$("stars").onclick = e => { const b = e.target.closest("button"); if (b) setRating(+b.dataset.r) };
$("rsend").onclick = async () => {
  if (!rating) { toast("Tap a star rating first"); return } if (!doneReq) return; $("rsend").disabled = true;
  try {
    await push(ref(db, "reviews"), { cust: uid, custName: me.name || "", rider: doneReq.rider || "", riderName: doneReq.riderName || "", reqId: doneReq.id, ride: doneReq.ride, rating, text: $("rtx").value.trim(), t: serverTimestamp() });
    update(ref(db, "requests/" + uid + "/" + doneReq.id), { reviewed: true }).catch(() => { }); $("rsend").textContent = "Review sent"; toast("Thanks for your review!"); setTimeout(() => show("home"), 800)
  } catch (e) { $("rsend").disabled = false; toast("Couldn’t send the review: " + e.message) }
};
$("dhome").onclick = () => show("home");

/* ---------- customer: notifications, menu, profile, support ---------- */
function renderNotes() {
  const l = $("nl"); l.innerHTML = ""; if (!NOTES.length) l.appendChild(el("span", "mu", "No notifications yet"));
  NOTES.forEach(x => { const d = el("button", "nit" + (x.u ? " un" : "")), a = el("b", "", x.t), c = el("span", "", x.b || ""), w = el("em", "", x.w ? ago(x.w) : ""); d.dataset.id = x.id; d.appendChild(a); d.appendChild(c); d.appendChild(w); l.appendChild(d) });
  $("bdg").hidden = !NOTES.some(x => x.u);
}
$("bell").onclick = () => go("ntf");
$("nl").onclick = e => { const b = e.target.closest(".nit"); if (b) update(ref(db, "notifications/" + uid + "/" + b.dataset.id), { u: false }) };
$("nread").onclick = () => { const u = {}; NOTES.forEach(x => { if (x.u) u[x.id + "/u"] = false }); if (Object.keys(u).length) update(ref(db, "notifications/" + uid), u) };
$("back6").onclick = () => { $("nread").onclick(); back() };
const closeAll = () => ["ov", "dr", "pe"].forEach(i => $(i).classList.remove("on"));
const pop = id => { $("ov").classList.add("on"); $(id).classList.add("on") };
$("menu").onclick = () => pop("dr"); $("ov").onclick = closeAll; document.querySelectorAll("[data-x]").forEach(b => b.onclick = closeAll);
$("dr").onclick = e => {
  const b = e.target.closest("button"); if (!b) return; const a = b.dataset.a; closeAll();
  if (a === "air") { setMode("D"); $("to").value = "Airport"; sel = 3 < RIDES.D.length ? 3 : 0; render(); show("home") } else if (a === "pkg") { setMode("K"); show("home") } else if (a === "ride") { setMode("D"); show("home") }
  else if (a === "prof") openProfile(); else if (a === "notif") go("ntf"); else if (a === "book") openBooking(); else if (a === "veh") openShowroom(); else if (a === "sup") go("sup"); else if (a === "help") openChat(true); else if (a === "out") doSignOut(); else toast("Coming soon");
};
$("bkh").onclick = () => openBooking();
function openProfile() { $("pfn").value = me.name || ""; $("pfp").value = me.phone || ""; $("pfe").value = me.email || ""; $("pfe").readOnly = true; $("pfh").value = me.home || ""; $("pfw").value = me.work || ""; $("pname").textContent = me.name || "Your name"; go("prf") }
$("prof").onclick = openProfile; $("back4").onclick = back; $("back5").onclick = back;
$("psave").onclick = async () => {
  const p = { name: $("pfn").value.trim(), phone: $("pfp").value.trim(), home: $("pfh").value.trim(), work: $("pfw").value.trim() };
  try { await update(ref(db, "users/" + uid), p); Object.assign(me, p); $("pname").textContent = p.name || "Your name"; toast("Profile saved") } catch (e) { toast("Couldn’t save: " + e.message) }
};
$("psup").onclick = () => go("sup"); $("phelp").onclick = $("shelp").onclick = () => openChat(true);
$("rsup").onclick = () => openChat(true);

/* ---------- chat (support, and rider <-> customer) ---------- */
function drawMsg(c, t) { const d = el("div", c, t); $("ms").appendChild(d); $("ms").scrollTop = $("ms").scrollHeight }
function paintChat() {
  $("ms").innerHTML = "";
  if (chatMode === "support") { if (!CH.support.length) drawMsg("m2", "Hi! Welcome to " + COMPANY + " support. Tell us what you need help with" + (me.role === "customer" ? ", and pin any details you want us to see." : ".")); CH.support.forEach(m => drawMsg(m.from === uid ? "m1" : "m2", m.text)) }
  else { if (!CH.ride.length) drawMsg("ms0", "Messages here go to " + ((chatPeer && chatPeer.name) || "the other person") + "."); CH.ride.forEach(m => drawMsg(m.from === uid ? "m1" : "m2", m.text)) }
  renderProg();
}
function setChatUI() {
  const r = chatMode === "ride", l = $("lg3");
  $("cpin").hidden = r || me.role !== "customer"; $("cprog").hidden = !(r && me.role === "customer"); if (!r) $("cns").hidden = true;
  if (r) { l.innerHTML = '<svg><use href="#i-face"/></svg>'; l.style.background = "#CDE8FF"; $("cn3").textContent = chatPeer.name; $("csub").textContent = chatPeer.sub; $("mi").placeholder = "Message " + (me.role === "customer" ? "your rider" : "the customer"); $("call3").hidden = !chatPeer.phone; if (chatPeer.phone) $("call3").href = "tel:" + chatPeer.phone; $("cpv").textContent = chatPeer.sub }
  else { l.innerHTML = ""; l.style.background = "#000"; const m = el("img"); m.src = LOGO; m.alt = COMPANY + " logo"; m.style.cssText = "width:100%;height:100%;object-fit:cover"; l.appendChild(m); $("cn3").textContent = COMPANY; $("csub").textContent = "Customer care • Online"; $("mi").placeholder = "Message the company"; $("call3").hidden = !PHONE; if (PHONE) $("call3").href = "tel:" + PHONE }
}
function renderProg() {
  if (chatMode !== "ride" || me.role !== "customer" || !trip) return;
  const i = { assigned: 0, arrived: 2, trip: 3 }[trip.status] ?? 0, T = ["Rider accepted your request", "On the way to you", "Your rider has arrived", "Trip in progress"], j = i === 0 && now() - (trip.assignedAt || now()) > CANCEL_SEC * 1000 ? 1 : i;
  $("cps").textContent = T[j]; document.querySelectorAll("#cst i").forEach((x, k) => x.classList.toggle("on", k <= j)); $("cpe").textContent = j < 2 ? srvEta() : j === 2 ? "Meet your rider at the pick-up point" : "Heading to " + trip.to;
  const mine = CH.ride.filter(m => m.from === uid), theirs = CH.ride.filter(m => m.from !== uid), lm = mine.length ? mine[mine.length - 1].t : 0, lt = theirs.length ? theirs[theirs.length - 1].t : 0;
  $("cns").hidden = !(lm > lt && now() - lm > 30000);
}
function openChat(help) {
  chatMode = "support"; setChatUI(); go("cht"); renderPins(); paintChat();
}
function openRideChat() {
  if (!trip || !trip.rider) { toast("No rider yet. We’ll connect you as soon as one accepts."); return }
  startRideChat(uid, trip.id, { name: trip.riderName || "Your rider", sub: (trip.riderModel || "") + " • " + (trip.riderPlate || "") + (trip.riderPhone ? " • " + trip.riderPhone : ""), phone: trip.riderPhone || "" });
}
function startRideChat(cust, reqId, peer) {
  if (chatUnsub) chatUnsub(); chatPath = "chats/" + cust + "/" + reqId; chatPeer = peer; CH.ride = [];
  chatUnsub = onValue(ref(db, chatPath), s => { CH.ride = arr(s.val()).sort((a, b) => a.t - b.t); if (scr === "cht" && chatMode === "ride") paintChat() }, e => console.warn("chat", e.message));
  chatMode = "ride"; setChatUI(); go("cht"); paintChat();
}
function toSupport() {
  if (trip && me.role === "customer") { pins.Rider = trip.riderName || ""; pins["Pick-up"] = trip.from; pins.Destination = trip.to; set(ref(db, "support/" + uid + "/pins"), pins).catch(() => { }) }
  chatMode = "support"; setChatUI(); renderPins(); paintChat();
}
$("toSup").onclick = $("cns2").onclick = toSupport; $("back3").onclick = () => { if (chatUnsub) { chatUnsub(); chatUnsub = null } back() };
$("chatT").onclick = openRideChat; $("chatD").onclick = openRideChat;
async function sendMsg() {
  const v = $("mi").value.trim(); if (!v) return; $("mi").value = "";
  try {
    if (chatMode === "support") { await push(ref(db, "support/" + uid + "/msgs"), { from: uid, text: v, t: serverTimestamp() }); update(ref(db, "support/" + uid + "/meta"), { name: me.name || "", role: me.role, email: me.email || "", last: v.slice(0, 80), t: serverTimestamp() }).catch(() => { }) }
    else await push(ref(db, chatPath), { from: uid, text: v, t: serverTimestamp() });
  } catch (e) { toast("Message not sent: " + e.message); $("mi").value = v }
}
$("snd").onclick = sendMsg; $("mi").onkeydown = e => { if (e.key === "Enter") sendMsg() };
function renderPins() { const c = $("chips"); c.innerHTML = ""; const k = Object.keys(pins).filter(x => pins[x]); if (!k.length) c.appendChild(el("span", "", "Nothing pinned yet")); k.forEach(n => { const s = el("span"), b = el("b", "", n + ": "); s.appendChild(b); s.appendChild(document.createTextNode(pins[n])); c.appendChild(s) }) }
$("pedit").onclick = () => {
  $("pn").value = pins.Name || me.name || ""; $("pph").value = pins.Phone || me.phone || ""; const e = Object.keys(pins).length > 0;
  $("k1").checked = e ? "Pick-up" in pins : true; $("k2").checked = e ? "Destination" in pins : true; $("k3").checked = e ? "Ride" in pins : false; $("k4").checked = e ? "Fare" in pins : false; pop("pe");
};
$("pinok").onclick = async () => {
  const c = trip || { from: $("from").value.trim() || "Current location", to: $("to").value.trim() || "Not set", ride: (RIDES[mode][sel] || {}).n, fare: (RIDES[mode][sel] || {}).b }, p = {};
  if ($("pn").value.trim()) p.Name = $("pn").value.trim(); if ($("pph").value.trim()) p.Phone = $("pph").value.trim();
  if ($("k1").checked) p["Pick-up"] = c.from; if ($("k2").checked) p.Destination = c.to; if ($("k3").checked) p.Ride = c.ride; if ($("k4").checked) p.Fare = money(c.fare);
  if (pins.Booking) p.Booking = pins.Booking; pins = p; renderPins(); closeAll(); try { await set(ref(db, "support/" + uid + "/pins"), p) } catch (e) { toast("Couldn’t save: " + e.message) }
};

/* ---------- customer: bookings, showroom, vehicle ---------- */
let bsv = "", bveh = "", vcur = "", shK = "All";
const vname = id => (FLEET.find(f => f.id === id) || {}).name || id || "";
function renderSvc() { const b = $("bsv"); b.innerHTML = ""; SERVICES.forEach(s => { const x = el("button", "po" + (bsv === s[0] ? " on" : "")), i = el("span", "ic"), t = el("span"); i.innerHTML = ICON(s[3]); t.appendChild(el("b", "", s[1])); t.appendChild(el("span", "mu", s[2])); x.dataset.k = s[0]; x.appendChild(i); x.appendChild(t); b.appendChild(x) }) }
$("bsv").onclick = e => { const b = e.target.closest(".po"); if (b) { bsv = b.dataset.k; renderSvc() } };
function renderFleet() {
  const f = $("fleet"); f.innerHTML = ""; const L = FLEET.filter(v => v.avail !== false); if (!L.length) f.appendChild(el("span", "mu", "Our vehicles will appear here soon."));
  L.forEach(v => { const b = el("button", "fc" + (bveh === v.id ? " on" : "")), im = el("img"), d = el("div"); im.src = v.imgs[0] || ""; im.alt = v.name; d.appendChild(el("b", "", v.name)); d.appendChild(el("span", "mu", v.kind)); b.dataset.id = v.id; b.appendChild(im); b.appendChild(d); f.appendChild(b) });
  $("bvp").textContent = bveh ? "Vehicle: " + vname(bveh) : "Vehicle: any, our team will recommend one";
}
$("fleet").onclick = e => { const b = e.target.closest(".fc"); if (b) openVehicle(b.dataset.id) };
function setBk(t) { $("bkNew").hidden = t !== "new"; $("bkList").hidden = t !== "my"; $("bkN").classList.toggle("on", t === "new"); $("bkM").classList.toggle("on", t === "my"); if (t === "my") renderMyBk() }
$("bkN").onclick = () => setBk("new"); $("bkM").onclick = () => setBk("my");
function openBooking() { $("bdt").min = ymd(new Date()); if (!$("bnm").value) $("bnm").value = me.name || ""; if (!$("bph").value) $("bph").value = me.phone || ""; renderSvc(); renderFleet(); setBk("new"); go("bkg") }
$("back9").onclick = back;
$("bsend").onclick = async () => {
  const d = $("bdt").value, t = $("btm").value, p = $("bpk").value.trim(), n = $("bnm").value.trim(), ph = $("bph").value.trim();
  if (!bsv) { toast("Choose a service"); return } if (!d || !t) { toast("Pick a date and time"); return } if (d < ymd(new Date())) { toast("Pick a date in the future"); return }
  if (!p) { toast("Add the pick-up location"); $("bpk").focus(); return } if (!n || !ph) { toast("Add your name and phone number"); return }
  try {
    await push(ref(db, "bookings/" + uid), { cust: uid, name: n, phone: ph, service: bsv, date: d, time: t, from: p, to: $("bds").value.trim(), ...(PICK.bpk ? { fromLoc: { lat: PICK.bpk.lat, lng: PICK.bpk.lng } } : {}), ...(PICK.bds ? { toLoc: { lat: PICK.bds.lat, lng: PICK.bds.lng } } : {}), pax: parseInt($("bpx").value, 10) || 1, vehicle: bveh, notes: $("bnt").value.trim(), status: "Pending", createdAt: serverTimestamp() });
    addNote("Booking request sent", svcName(bsv) + " on " + fdate(d) + " at " + t + ". We’ll confirm soon."); toast("Booking request sent");
    ["bdt", "btm", "bpk", "bds", "bpx", "bnt"].forEach(i => $(i).value = ""); delete PICK.bpk; delete PICK.bds; bsv = ""; bveh = ""; renderSvc(); renderFleet(); setBk("my");
  } catch (e) { toast("Couldn’t send the booking: " + e.message) }
};
function renderMyBk() {
  const L = $("bkList"); L.innerHTML = ""; if (!MYBK.length) L.appendChild(el("span", "mu", "No bookings yet. Send your first booking request."));
  MYBK.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).forEach(b => {
    const c = el("div", "rq"), h = el("div", "row"), t = el("b", "", svcName(b.service)), st = el("span", "st" + (b.status === "Confirmed" ? " ok" : b.status === "Pending" ? "" : " no"), b.status); t.style.flex = "1"; h.appendChild(t); h.appendChild(st); c.appendChild(h);
    c.appendChild(el("div", "", fdate(b.date) + " • " + b.time)); c.appendChild(el("div", "", b.from + (b.to ? " → " + b.to : "")));
    if (b.status === "Confirmed") { c.appendChild(el("b", "", "Recommended: " + (b.rec || "") + " • " + money(b.price || 0))); if (b.driverName) c.appendChild(el("span", "mu", "Driver: " + b.driverName)) }
    if (b.status === "Pending") { c.appendChild(el("span", "mu", "Waiting for our team to review.")); const x = el("button", "btn", "Cancel booking"); x.onclick = () => update(ref(db, "bookings/" + uid + "/" + b.id), { status: "Cancelled" }).catch(e => toast(e.message)); c.appendChild(x) }
    if (b.status !== "Cancelled") { const q = el("button", "cb", "Chat about this booking"); q.onclick = () => { pins.Booking = svcName(b.service) + " • " + fdate(b.date) + " " + b.time; if (me.name && !pins.Name) pins.Name = me.name; set(ref(db, "support/" + uid + "/pins"), pins).catch(() => { }); openChat(true) }; c.appendChild(q) }
    L.appendChild(c);
  });
}
$("bkc").onclick = $("bkc2").onclick = () => openChat(true);
function renderShow() {
  const f = $("shf"), ks = ["All"]; f.innerHTML = ""; FLEET.forEach(v => { if (!ks.includes(v.kind)) ks.push(v.kind) }); ks.forEach(k => { const b = el("button", k === shK ? "on" : "", k); b.dataset.k = k; f.appendChild(b) });
  const L = $("shl"); L.innerHTML = ""; const items = FLEET.filter(v => v.avail !== false && (shK === "All" || v.kind === shK)); if (!items.length) L.appendChild(el("span", "mu", "No vehicles to show yet."));
  items.forEach(v => { const c = el("button", "sc"), im = el("img"), d = el("div"); im.src = v.imgs[0] || ""; im.alt = v.name; d.appendChild(el("b", "", v.name)); d.appendChild(el("span", "mu", v.kind + " • " + v.seats + " passengers • " + v.comfort + " comfort")); c.dataset.id = v.id; c.appendChild(im); c.appendChild(d); L.appendChild(c) });
}
function openShowroom() { shK = "All"; renderShow(); go("shw") }
$("shf").onclick = e => { const b = e.target.closest("button"); if (b) { shK = b.dataset.k; renderShow() } };
$("shl").onclick = e => { const b = e.target.closest(".sc"); if (b) openVehicle(b.dataset.id) };
$("bshw").onclick = openShowroom; $("back11").onclick = back; $("back10").onclick = back;
function openVehicle(id) {
  const v = FLEET.find(x => x.id === id); if (!v) return; vcur = id; const c = $("vsl"), d = $("vdots"); c.innerHTML = ""; d.innerHTML = "";
  v.imgs.forEach((u, i) => { const m = el("img"); m.src = u; m.alt = v.name + " photo " + (i + 1); c.appendChild(m); d.appendChild(el("span", "dt" + (i === 0 ? " on" : ""))) });
  $("vcnt").textContent = "1/" + v.imgs.length; $("vcnt").hidden = d.hidden = v.imgs.length < 2;
  $("vnm").textContent = v.name; $("vkd").textContent = v.kind; $("vst").textContent = "Up to " + v.seats + " passengers"; $("vcm").textContent = v.comfort + " comfort"; $("vds").textContent = v.desc || "";
  const tg = $("vtg"); tg.innerHTML = ""; v.tags.forEach(x => tg.appendChild(el("span", "", x))); $("vbk").textContent = bveh === id ? "Clear choice" : "Book this vehicle"; go("veh"); c.scrollLeft = 0;
}
$("vsl").addEventListener("scroll", function () { const i = Math.round(this.scrollLeft / this.clientWidth), d = $("vdots").children; for (let k = 0; k < d.length; k++)d[k].classList.toggle("on", k === i); $("vcnt").textContent = (i + 1) + "/" + d.length }, { passive: true });
$("vbk").onclick = () => { if (bveh === vcur) { bveh = ""; renderFleet(); toast("Choice cleared"); back(); return } bveh = vcur; if (stack[stack.length - 1] === "bkg") { renderFleet(); back() } else { back(); openBooking() } };

/* ---------- rider app ---------- */
const seen = {}, declined = {}, missed = {}; let resuming = false;
function startRider() {
  listen("riders/" + uid, v => { RP = v; onRP() });
  listen("open", v => { OPEN = arr(v); if (scr === "rdr") renderRider() });
  listen("riderJobs/" + uid, v => { RJ = arr(v); renderRider() });
  listen("riderBookings/" + uid, v => { RB = arr(v); renderRB() });
  startSupportListen(); stack = []; show("rdr");
}
function onRP() {
  if (!RP) return;
  $("rnm2").textContent = RP.name; $("rveh").textContent = (RP.type === "D" ? "Car" : "Motorbike") + " • " + RP.model + " • " + RP.plate;
  $("ron").classList.toggle("on", !!RP.online); $("ron").setAttribute("aria-checked", String(!!RP.online)); $("ronl").textContent = RP.online ? "Online" : "Offline";
  if (RP.online) startGeo(); else stopGeo();
  const k = RP.job ? RP.job.cust + "/" + RP.job.id : "";
  if (k !== jobKey) { if (jobUnsub) { jobUnsub(); jobUnsub = null } jobKey = k; JOB = null; if (k) jobUnsub = onValue(ref(db, "requests/" + k), onJob, e => console.warn("job", e.message)); else if (scr === "rjm") show("rdr") }
  if (JOB && scr === "rjm") renderJob();
  renderRider();
}
function onJob(s) {
  const v = s.val(); JOB = v && RP && RP.job ? { id: RP.job.id, ...v } : null;
  if (!JOB || JOB.rider !== uid || ["cancelled", "expired", "done"].includes(JOB.status)) {
    if (JOB && JOB.status === "cancelled") toast("The customer cancelled this request.");
    JOB = null; if (RP && RP.job) update(ref(db, "riders/" + uid), { job: null }).catch(() => { }); if (scr === "rjm" || (scr === "cht" && chatMode === "ride")) { stack = []; show("rdr") } return;
  }
  if (lastJobId !== JOB.id) { $("shr").classList.remove("min"); lastJobId = JOB.id }
  renderJob(); if (scr !== "rjm" && scr !== "cht") show("rjm");
}
$("ron").onclick = async () => {
  if (!RP) return; if (RP.blocked) { toast("Your account has been suspended by the admin."); return } if (RP.susp > now()) { toast("You’re suspended until the countdown ends."); return }
  try { if (RP.online) await update(ref(db, "riders/" + uid), { online: false }); else { await update(ref(db, "riders/" + uid), { online: true }); onDisconnect(ref(db, "riders/" + uid + "/online")).set(false) } } catch (e) { toast("Couldn’t change your status: " + e.message) }
};
function startGeo() {
  if (!navigator.geolocation || geoW !== null) return;
  geoW = navigator.geolocation.watchPosition(p => {
    if (Date.now() - lastGeo < (JOB ? 5000 : 15000) || !RP) return; lastGeo = Date.now(); const loc = { lat: p.coords.latitude, lng: p.coords.longitude, t: now() };
    update(ref(db, "riders/" + uid), { loc }).catch(() => { }); if (JOB && JOB.status !== "searching") update(ref(db, "requests/" + JOB.cust + "/" + JOB.id), { riderLoc: loc }).catch(() => { });
  }, () => { }, { enableHighAccuracy: true, maximumAge: 10000 });
}
function stopGeo() { if (geoW !== null && navigator.geolocation) navigator.geolocation.clearWatch(geoW); geoW = null }
const strikeCount = r => { const s = dayStart(); return r && r.strikes ? Object.values(r.strikes).filter(t => t >= s).length : 0 };
async function addStrikes(k, why) {
  if (!RP || !k) return; const total = strikeCount(RP) + k;
  try {
    for (let i = 0; i < k; i++) await push(ref(db, "riders/" + uid + "/strikes"), now());
    if (total >= MAX_STRIKES) await update(ref(db, "riders/" + uid), { susp: now() + SUSPEND_MS, online: false, strikes: null, msg: "You’re suspended for " + (SUSPEND_MS / 3600000) + " hours after " + MAX_STRIKES + " cancelled or missed requests today. You’ll go back online automatically when the countdown ends." });
    else toast(why + " (" + total + " of " + MAX_STRIKES + " today)");
  } catch (e) { console.warn("strike", e.message) }
}
function visibleOpen() { return RP && RP.online && !RP.job ? OPEN.filter(o => !o.claim && o.type === RP.type && !declined[o.id] && !missed[o.id] && (!o.loc || !RP.loc || hav(o.loc, RP.loc) <= RADIUS_KM)) : [] }
function renderSusp() {
  if (!RP) return; const su = RP.susp > now(); $("rsp").hidden = !su; if (su) $("rspc").textContent = hms(RP.susp - now());
  $("ron").disabled = su || !!RP.blocked; $("ron").style.opacity = su || RP.blocked ? .4 : 1; $("rbn").hidden = !RP.msg; if (RP.msg) $("rbm").textContent = RP.msg;
  $("rstr").textContent = RP.blocked ? "Your account is suspended by the admin." : "Cancelled or missed today: " + strikeCount(RP) + " of " + MAX_STRIKES + ". At " + MAX_STRIKES + " you’re suspended for " + (SUSPEND_MS / 3600000) + " hours.";
}
$("rbx").onclick = () => update(ref(db, "riders/" + uid), { msg: "" }).catch(() => { });
function renderRider() {
  if (!RP) return; renderSusp();
  const done = RJ, earned = done.reduce((a, j) => a + (j.fare || 0), 0); $("rs1").textContent = done.length; $("rs2").textContent = kfmt(earned);
  const L = $("rql"); L.innerHTML = ""; $("rlh").hidden = L.hidden = !!RP.job;
  const vis = visibleOpen(); vis.forEach(o => { if (!seen[o.id]) seen[o.id] = Date.now() });
  if (!RP.online) L.appendChild(el("span", "mu", RP.susp > now() ? "Requests are paused while you’re suspended." : "Go online to receive ride requests.")); else if (!vis.length) L.appendChild(el("span", "mu", "Waiting for new requests…"));
  vis.forEach(q => {
    const c = el("div", "rq"), r = el("div", "acts"), d = el("button", "cb", "Decline"), a = el("button", "chb", "Accept"), s = Math.max(0, Math.ceil((REQ_TTL - (Date.now() - seen[q.id])) / 1000));
    c.appendChild(el("b", "", q.ride + " • " + money(q.fare))); c.appendChild(el("div", "", q.from + " → " + q.to)); c.appendChild(el("span", "mu", q.km.toFixed(1) + " km trip • " + (q.custName || "Customer") + (q.loc && RP.loc ? " • pick-up " + hav(q.loc, RP.loc).toFixed(1) + " km from you" : "") + " • respond in " + s + "s"));
    d.onclick = () => { declined[q.id] = true; renderRider() }; a.onclick = () => acceptReq(q); r.appendChild(d); r.appendChild(a); c.appendChild(r); L.appendChild(c);
  });
}
async function acceptReq(o) {
  if (!RP || !RP.online || RP.job) return;
  try {
    const res = await runTransaction(ref(db, "open/" + o.id + "/claim"), cur => cur === null ? uid : undefined);
    if (!res.committed) { toast("Another rider already took this request"); return }
    await update(ref(db, "requests/" + o.cust + "/" + o.id), { status: "assigned", rider: uid, riderName: RP.name, riderPhone: RP.phone || "", riderModel: RP.model || "", riderPlate: RP.plate || "", assignedAt: serverTimestamp() });
    await update(ref(db, "riders/" + uid), { job: { cust: o.cust, id: o.id } }); remove(ref(db, "open/" + o.id)).catch(() => { }); toast("Request accepted");
  } catch (e) { toast("Couldn’t accept: " + e.message) }
}
function renderRB() {
  const L = $("rbk"); L.innerHTML = ""; $("rbh").hidden = !RB.length;
  RB.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).forEach(b => { const c = el("div", "rq"); c.appendChild(el("b", "", svcName(b.service) + " • " + fdate(b.date) + " " + b.time)); c.appendChild(el("div", "", b.from + (b.to ? " → " + b.to : ""))); c.appendChild(el("span", "mu", b.name + " • " + b.pax + " passenger(s)" + (b.rec ? " • " + b.rec : ""))); if (b.phone) { const a = el("a", "cb", "Call customer"); a.href = "tel:" + b.phone; c.appendChild(a) } if (b.fromLoc) { const a = el("a", "cb", "Navigate to pick-up"); a.href = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + b.fromLoc.lat + "," + b.fromLoc.lng; a.target = "_blank"; a.rel = "noopener"; c.appendChild(a) } L.appendChild(c) });
}
function renderJob() {
  if (!JOB) return; const q = JOB, step = { assigned: 0, arrived: 1, trip: 2 }[q.status] ?? 0, T = ["Heading to pickup", "Waiting for the customer", "Trip in progress"], B = ["I’ve arrived at pickup", "Customer picked up: start trip", "Complete trip"];
  document.querySelectorAll("#rstep i").forEach((i, k) => i.classList.toggle("on", k <= step));
  $("rjs").textContent = T[step]; $("rjb").textContent = B[step]; $("rjn").textContent = q.custName || "Customer"; $("rjav").textContent = (q.custName || "C").charAt(0).toUpperCase(); $("rjsub").textContent = q.ride + " • " + q.km.toFixed(1) + " km" + (q.mode === "K" && q.recvName ? " • Receiver: " + q.recvName + " " + (q.recvPhone || "") : "");
  $("rtf").textContent = q.from; $("rtt").textContent = q.to; $("rbf").textContent = q.from; $("rbt").textContent = q.to; $("rbp").textContent = "Cash: collect " + money(q.fare); $("rbfare").textContent = money(q.fare);
  $("pr").textContent = T[step] + " • " + money(q.fare); $("rjx").hidden = step === 2; $("rjcall").hidden = !q.custPhone; if (q.custPhone) $("rjcall").href = "tel:" + q.custPhone;
  const dest = step === 2 ? q.toLoc : q.fromLoc, addr = step === 2 ? q.to : q.from;
  $("rjnav").href = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + (dest ? dest.lat + "," + dest.lng : encodeURIComponent(addr));
  if (MAPS_KEY && scr === "rjm") showMap("rjm", "gmR", { pickup: q.fromLoc, drop: q.toLoc, rider: RP && RP.loc, path: q.path, sheet: "shr" });
}
$("rjb").onclick = async () => {
  if (!JOB) return; const p = "requests/" + JOB.cust + "/" + JOB.id, st = JOB.status; $("rjb").disabled = true;
  try {
    if (st === "assigned") await update(ref(db, p), { status: "arrived", arrivedAt: serverTimestamp() });
    else if (st === "arrived") await update(ref(db, p), { status: "trip", startedAt: serverTimestamp() });
    else { const j = JOB; await update(ref(db, p), { status: "done", doneAt: serverTimestamp() }); await set(ref(db, "riderJobs/" + uid + "/" + j.id), { fare: j.fare, from: j.from, to: j.to, cust: j.custName || "", ride: j.ride, t: serverTimestamp() }); await update(ref(db, "riders/" + uid), { job: null }); toast("Job completed. Well done!") }
  } catch (e) { toast("Couldn’t update the job: " + e.message) } $("rjb").disabled = false;
};
$("rjx").onclick = async () => {
  if (!JOB || JOB.status === "trip") return;
  try { await update(ref(db, "requests/" + JOB.cust + "/" + JOB.id), { status: "searching", rider: null, riderName: null, riderPhone: null, riderModel: null, riderPlate: null, assignedAt: null, riderLoc: null }); await update(ref(db, "riders/" + uid), { job: null }); toast("Job cancelled"); await addStrikes(1, "Cancelled a request") } catch (e) { toast("Couldn’t cancel: " + e.message) }
};
$("rjchat").onclick = () => { if (JOB) startRideChat(JOB.cust, JOB.id, { name: JOB.custName || "Customer", sub: "Customer", phone: JOB.custPhone || "" }) };

/* ---------- admin app ---------- */
let aTab = "ov", spSel = "", dT = null;
const NV = { name: "", kind: "Van", seats: "7", comfort: "High", desc: "", imgs: [] };
function startAdmin() {
  listen("riders", v => { A.riders = v || {}; dirty() }); listen("users", v => { A.users = v || {}; dirty() }); listen("requests", v => { A.requests = v || {}; dirty() });
  listen("bookings", v => { A.bookings = v || {}; dirty() }); listen("reviews", v => { A.reviews = v || {}; dirty() }); listen("support", v => { A.support = v || {}; dirty() });
  listen("fleet", v => { FLEET = normFleet(v); dirty() }); listen("pricing", v => { RIDES = normPricing(v); dirty() });
  $("aem2").textContent = me.email; stack = []; show("adm");
}
const busy = () => { const a = document.activeElement; return a && $("acont").contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) };
function dirty() { clearTimeout(dT); dT = setTimeout(() => { if (scr === "adm" && !busy()) renderAdmin() }, 200) }
const allReqs = () => Object.entries(A.requests).flatMap(([c, m]) => Object.entries(m || {}).map(([id, v]) => ({ id, ...v })));
const allBk = () => Object.entries(A.bookings).flatMap(([c, m]) => Object.entries(m || {}).map(([id, v]) => ({ id, ...v })));
const ridersList = () => Object.entries(A.riders).map(([id, v]) => ({ id, ...v }));
function weekData() {
  const n = new Date(); n.setHours(0, 0, 0, 0); const D = []; for (let i = 6; i >= 0; i--) { const d = new Date(n); d.setDate(d.getDate() - i); D.push({ d, s: d.getTime(), e: d.getTime() + 86400000, v: 0, r: 0, b: 0 }) }
  allReqs().forEach(t => { if (t.status === "done" && t.doneAt) D.forEach(x => { if (t.doneAt >= x.s && t.doneAt < x.e) { x.v += t.fare; x.r += t.fare } }) });
  allBk().forEach(b => { if (b.status === "Confirmed" && b.price && b.cat) D.forEach(x => { if (b.cat >= x.s && b.cat < x.e) { x.v += b.price; x.b += b.price } }) }); return D;
}
$("atabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; aTab = b.dataset.t; spSel = ""; document.querySelectorAll("#atabs button").forEach(x => x.classList.toggle("on", x === b)); renderAdmin() };
function drvSel(cur) { const s = el("select", "fi"), o = el("option", "", "Assign a driver (optional)"); o.value = ""; s.appendChild(o); ridersList().filter(r => !r.blocked).forEach(r => { const x = el("option", "", r.name + " • " + (r.type === "D" ? "Car" : "Motorbike") + " • " + r.model); x.value = r.id; s.appendChild(x) }); s.value = cur || ""; s.setAttribute("aria-label", "Assign driver"); return s }
function notify(to, t, b) { return push(ref(db, "notifications/" + to), { t, b, w: serverTimestamp(), u: true }) }
function readImg(file, cb) { const rd = new FileReader(); rd.onload = () => { const m = new Image(); m.onload = () => { const k = Math.min(1, 720 / m.width), cv = document.createElement("canvas"); cv.width = m.width * k; cv.height = m.height * k; cv.getContext("2d").drawImage(m, 0, 0, cv.width, cv.height); cb(cv.toDataURL("image/jpeg", 0.7)) }; m.src = rd.result }; rd.readAsDataURL(file) }
const fail = e => toast("Failed: " + e.message);
function renderAdmin() {
  const c = $("acont"); c.innerHTML = "";
  if (aTab === "ov") {
    const wk = weekData(); let tot = 0, mx = 1, rr = 0, bb = 0; wk.forEach(x => { tot += x.v; rr += x.r; bb += x.b; if (x.v > mx) mx = x.v });
    const ch = el("div", "rq"), tt = el("b", "", money(tot)), bars = el("div"); tt.style.fontSize = "28px"; ch.appendChild(el("span", "mu", "Revenue this week (last 7 days)")); ch.appendChild(tt);
    bars.style.cssText = "display:flex;align-items:flex-end;gap:8px;height:150px;margin-top:6px"; bars.setAttribute("role", "img"); bars.setAttribute("aria-label", "Revenue for the last 7 days: " + wk.map(x => x.d.toLocaleDateString([], { weekday: "short" }) + " " + money(x.v)).join(", "));
    wk.forEach((x, i) => { const col = el("div"), v = el("span", "mu", x.v ? kfmt(x.v) : ""), bar = el("div"), dl = el("span", "mu", x.d.toLocaleDateString([], { weekday: "short" })); col.style.cssText = "flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%"; v.style.fontSize = "10px"; bar.style.cssText = "width:100%;border-radius:8px;background:" + (i === 6 ? "#22E55C" : "#1C6B38") + ";height:" + Math.max(4, Math.round(100 * x.v / mx)) + "px"; col.appendChild(v); col.appendChild(bar); col.appendChild(dl); bars.appendChild(col) });
    ch.appendChild(bars); ch.appendChild(el("span", "mu", "Rides " + money(rr) + " • Bookings " + money(bb))); c.appendChild(ch);
    const rq = allReqs(), bk = allBk(), dn = rq.filter(t => t.status === "done"), cf = bk.filter(b => b.status === "Confirmed"), all = dn.reduce((a, t) => a + t.fare, 0) + cf.reduce((a, b) => a + (b.price || 0), 0), wa = now() - 7 * 86400000;
    const cu = Object.values(A.users).filter(u => u.role === "customer"), rl = ridersList(), g = el("div", "sgrid");
    [["Revenue (all time)", money(all)], ["Completed trips", dn.length], ["Riders online", rl.filter(r => r.online && !r.blocked && !(r.susp > now())).length + " / " + rl.length], ["Customers", cu.length], ["New customers (7 days)", cu.filter(u => u.createdAt >= wa).length], ["Pending bookings", bk.filter(b => b.status === "Pending").length], ["Confirmed bookings", cf.length], ["Active trips", rq.filter(t => ["searching", "assigned", "arrived", "trip"].includes(t.status)).length]].forEach(x => { const t = el("div", "stat"); t.appendChild(el("b", "", x[1])); t.appendChild(el("span", "mu", x[0])); g.appendChild(t) }); c.appendChild(g);
    const act = []; Object.values(A.users).forEach(u => { if (u.createdAt) act.push({ t: u.createdAt, x: "New " + u.role + " signed up: " + (u.name || u.email) }) });
    dn.forEach(t => act.push({ t: t.doneAt || 0, x: "Trip completed: " + t.from + " to " + t.to + " (" + money(t.fare) + ")" })); bk.forEach(b => act.push({ t: b.createdAt || 0, x: "New booking request: " + svcName(b.service) + " on " + fdate(b.date) })); Object.values(A.reviews).forEach(v => act.push({ t: v.t || 0, x: "New review: " + v.rating + " out of 5" }));
    c.appendChild(el("span", "lbl", "Recent activity")); if (!act.length) c.appendChild(el("span", "mu", "Activity will appear here as people use the app."));
    act.sort((a, b) => b.t - a.t).slice(0, 8).forEach(a => { const l = el("div", "li"), t = el("span", "", a.x); t.style.flex = "1"; t.style.fontSize = "14px"; l.appendChild(t); l.appendChild(el("span", "mu", ago(a.t))); c.appendChild(l) });
  }
  else if (aTab === "rd") {
    if (!ridersList().length) c.appendChild(el("span", "mu", "No riders have signed up yet."));
    ridersList().forEach(r => {
      const l = el("div", "li"), d = el("span", "dot2"), t = el("span"), b = el("button", "cb", r.blocked ? "Activate" : "Suspend"), su = r.susp > now(); d.classList.toggle("on", r.online && !r.blocked && !su); t.style.flex = "1"; t.style.minWidth = "0"; t.appendChild(el("b", "", r.name));
      t.appendChild(el("span", "mu", (r.type === "D" ? "Car" : "Motorbike") + " • " + r.model + " • " + r.plate + (r.phone ? " • " + r.phone : "") + " • " + (r.blocked ? "Suspended by admin" : su ? "Auto-suspended until " + new Date(r.susp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : r.online ? "Online" : "Offline") + " • " + strikeCount(r) + "/" + MAX_STRIKES + " strikes today"));
      b.style.cssText = "flex:none;height:38px;padding:0 14px;font-size:13px"; b.onclick = () => update(ref(db, "riders/" + r.id), { blocked: !r.blocked, online: false }).catch(fail); l.appendChild(d); l.appendChild(t); l.appendChild(b);
      if (su) { const lf = el("button", "cb", "Lift"); lf.style.cssText = b.style.cssText; lf.onclick = () => update(ref(db, "riders/" + r.id), { susp: 0, strikes: null, msg: "Your suspension was lifted by the admin." }).catch(fail); l.appendChild(lf) } c.appendChild(l);
    });
  }
  else if (aTab === "cu") { const cu = Object.entries(A.users).filter(([, u]) => u.role === "customer"); if (!cu.length) c.appendChild(el("span", "mu", "No customers yet.")); cu.forEach(([id, u]) => { const l = el("div", "li"), t = el("span"); t.appendChild(el("b", "", u.name || "Customer")); t.appendChild(el("span", "mu", (u.email || "") + (u.phone ? " • " + u.phone : "") + (u.createdAt ? " • joined " + new Date(u.createdAt).toLocaleDateString() : ""))); l.appendChild(t); c.appendChild(l) }) }
  else if (aTab === "tr") {
    const rq = allReqs().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 40); if (!rq.length) c.appendChild(el("span", "mu", "No trips yet."));
    rq.forEach(t => { const l = el("div", "li"), x = el("span"), r = el("span"); x.style.flex = "1"; x.style.minWidth = "0"; x.appendChild(el("b", "", t.from + " → " + t.to)); x.appendChild(el("span", "mu", t.ride + " • " + (t.riderName || "No rider") + " • " + (t.custName || ""))); r.style.textAlign = "right"; r.appendChild(el("b", "", money(t.fare))); r.appendChild(el("span", "mu", t.status)); l.appendChild(x); l.appendChild(r); c.appendChild(l) });
  }
  else if (aTab === "bk") renderAdminBookings(c);
  else if (aTab === "fl") renderAdminFleet(c);
  else if (aTab === "sp") renderAdminSupport(c);
  else if (aTab === "rv") { const rv = Object.values(A.reviews).sort((a, b) => (b.t || 0) - (a.t || 0)); if (!rv.length) c.appendChild(el("span", "mu", "No reviews yet.")); rv.forEach(v => { const l = el("div", "li"), t = el("span"); t.appendChild(el("b", "", "★".repeat(v.rating) + "☆".repeat(5 - v.rating))); t.appendChild(el("span", "mu", (v.ride || "Trip") + (v.riderName ? " • " + v.riderName : "") + (v.custName ? " • " + v.custName : "") + (v.text ? " • " + v.text : ""))); l.appendChild(t); c.appendChild(l) }) }
  else renderAdminPricing(c);
}
function renderAdminBookings(c) {
  const bk = allBk().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); if (!bk.length) c.appendChild(el("span", "mu", "No bookings yet."));
  bk.forEach(b => {
    const l = el("div", "rq"), h = el("div", "row"), t = el("b", "", svcName(b.service) + " • " + fdate(b.date) + " " + b.time), st = el("span", "st" + (b.status === "Confirmed" ? " ok" : b.status === "Pending" ? "" : " no"), b.status); t.style.flex = "1"; h.appendChild(t); h.appendChild(st); l.appendChild(h);
    l.appendChild(el("div", "", b.from + (b.to ? " → " + b.to : ""))); l.appendChild(el("span", "mu", b.name + " • " + (b.phone || "no phone") + " • " + b.pax + " passenger(s)")); if (b.vehicle) l.appendChild(el("span", "mu", "Customer prefers: " + vname(b.vehicle))); if (b.notes) l.appendChild(el("span", "mu", "Notes: " + b.notes)); if (b.fromLoc) { const a = el("a", "cb", "Open pick-up in Google Maps"); a.href = "https://www.google.com/maps/search/?api=1&query=" + b.fromLoc.lat + "," + b.fromLoc.lng; a.target = "_blank"; a.rel = "noopener"; l.appendChild(a) }
    const path = "bookings/" + b.cust + "/" + b.id;
    if (b.status === "Pending") {
      const sl = el("select", "fi"), ds = drvSel(""), pr = el("input", "fi"), r = el("div", "acts"), dc = el("button", "cb", "Decline"), ap = el("button", "chb", "Approve"), o0 = el("option", "", "Recommend a vehicle…");
      sl.setAttribute("aria-label", "Recommended vehicle"); o0.value = ""; sl.appendChild(o0); FLEET.filter(v => v.avail !== false).forEach(v => { const o = el("option", "", v.name + " (" + v.kind + ")"); o.value = v.name; sl.appendChild(o) }); const ob = el("option", "", "Bus (large group)"); ob.value = "Bus"; sl.appendChild(ob); if (b.vehicle) sl.value = vname(b.vehicle);
      pr.type = "number"; pr.min = "0"; pr.step = "500"; pr.placeholder = "Quoted price (UGX)"; pr.setAttribute("aria-label", "Quoted price");
      dc.onclick = async () => { try { await update(ref(db, path), { status: "Declined" }); await notify(b.cust, "Booking declined", "Sorry, we can’t take your " + svcName(b.service) + " booking on " + fdate(b.date) + ".") } catch (e) { fail(e) } };
      ap.onclick = async () => { const p = parseFloat(pr.value); if (!sl.value || !(p > 0)) { toast("Pick a vehicle and enter a price"); return } await confirmBooking(b, path, sl.value, p, ds.value) };
      l.appendChild(sl); l.appendChild(ds); l.appendChild(pr); r.appendChild(dc); r.appendChild(ap); l.appendChild(r);
    } else if (b.status === "Confirmed") {
      l.appendChild(el("b", "", "Recommended: " + b.rec + " • " + money(b.price || 0))); const d2 = drvSel(b.driver), sv = el("button", "cb", "Save driver");
      sv.onclick = async () => { try { if (b.driver && b.driver !== d2.value) await remove(ref(db, "riderBookings/" + b.driver + "/" + b.id)); await setDriver(b, path, d2.value); if (d2.value) await notify(b.cust, "Driver assigned", ridersList().find(r => r.id === d2.value).name + " will handle your " + svcName(b.service) + " on " + fdate(b.date) + ".") } catch (e) { fail(e) } };
      l.appendChild(d2); l.appendChild(sv);
    }
    c.appendChild(l);
  });
}
async function setDriver(b, path, did) {
  const r = did ? ridersList().find(x => x.id === did) : null; await update(ref(db, path), { driver: did || "", driverName: r ? r.name : "" });
  if (did) await set(ref(db, "riderBookings/" + did + "/" + b.id), { service: b.service, date: b.date, time: b.time, from: b.from, to: b.to || "", name: b.name, phone: b.phone || "", pax: b.pax, rec: b.rec || "", fromLoc: b.fromLoc || null });
}
async function confirmBooking(b, path, rec, price, did) {
  try { await update(ref(db, path), { status: "Confirmed", rec, price, cat: serverTimestamp() }); await setDriver(b, path, did); await notify(b.cust, "Booking confirmed", svcName(b.service) + " on " + fdate(b.date) + ": " + rec + ", " + money(price) + (did ? ". Driver: " + ridersList().find(r => r.id === did).name : "")) } catch (e) { fail(e) }
}
function renderAdminFleet(c) {
  const have = new Set(FLEET.map(f => f.id)), miss = STARTER_FLEET.filter(f => !have.has(f.id));
  if (miss.length) { const ib = el("button", "cta", "Import " + miss.length + " starter vehicle(s) with photos"); ib.onclick = async () => { try { for (const f of miss) await set(ref(db, "fleet/" + f.id), { name: f.name, kind: f.kind, seats: f.seats, comfort: f.comfort, desc: f.desc, tags: f.tags, imgs: f.imgs, avail: true }); toast("Starter vehicles imported") } catch (e) { fail(e) } }; c.appendChild(ib) }
  fleetForm(c);
  FLEET.forEach(v => {
    const l = el("div", "rq"), h = el("div", "row"), im = el("img"), t = el("span"), tg = el("button", "cb", v.avail !== false ? "Mark unavailable" : "Mark available"); im.src = v.imgs[0] || ""; im.alt = v.name; im.style.cssText = "width:56px;height:56px;border-radius:16px;object-fit:cover;flex:none"; t.style.flex = "1"; t.appendChild(el("b", "", v.name)); t.appendChild(el("span", "mu", v.kind + " • " + v.imgs.length + " photo(s) • " + (v.avail !== false ? "Available" : "Unavailable")));
    tg.style.cssText = "flex:none;height:38px;padding:0 12px;font-size:12px"; tg.onclick = () => update(ref(db, "fleet/" + v.id), { avail: v.avail === false }).catch(fail); h.appendChild(im); h.appendChild(t); h.appendChild(tg); l.appendChild(h);
    const ph = el("div"); ph.style.cssText = "display:flex;gap:8px;overflow-x:auto"; v.imgs.forEach((u, i) => { const x = el("button"), mg = el("img"), q = el("span", "", "×"); x.setAttribute("aria-label", "Remove photo " + (i + 1)); x.style.cssText = "flex:none;position:relative;width:56px;height:56px;border-radius:14px;overflow:hidden;padding:0"; mg.src = u; mg.alt = ""; mg.style.cssText = "width:100%;height:100%;object-fit:cover"; q.style.cssText = "position:absolute;top:2px;right:2px;background:rgba(0,0,0,.7);border-radius:50%;width:18px;height:18px;font-size:13px;line-height:18px;text-align:center"; x.appendChild(mg); x.appendChild(q); x.onclick = () => { if (v.imgs.length < 2) { toast("A vehicle needs at least one photo"); return } set(ref(db, "fleet/" + v.id + "/imgs"), v.imgs.filter((_, k) => k !== i)).catch(fail) }; ph.appendChild(x) }); l.appendChild(ph); l.appendChild(el("span", "mu", "Tap a photo to remove it"));
    const se = el("input", "fi"), cm = el("select", "fi"), ds = el("textarea", "fi"), sv = el("button", "cta", "Save details"), fi = el("input"), ap = el("button", "cb", "Add photo");
    se.type = "number"; se.min = "1"; se.value = v.seats; se.setAttribute("aria-label", "Passengers it can take"); ["Standard", "High", "Very high"].forEach(x => { const o = el("option", "", x); o.value = x; cm.appendChild(o) }); cm.value = v.comfort; cm.setAttribute("aria-label", "Comfort level"); ds.value = v.desc || ""; ds.setAttribute("aria-label", "Description"); sv.style.height = "46px";
    sv.onclick = () => update(ref(db, "fleet/" + v.id), { seats: parseInt(se.value, 10) || v.seats, comfort: cm.value, desc: ds.value.trim() || v.desc }).then(() => toast("Vehicle details saved")).catch(fail);
    fi.type = "file"; fi.accept = "image/*"; fi.hidden = true; fi.onchange = () => { const f = fi.files[0]; if (f) readImg(f, u => set(ref(db, "fleet/" + v.id + "/imgs"), [...v.imgs, u]).then(() => toast("Photo added")).catch(fail)) }; ap.onclick = () => fi.click();
    l.appendChild(el("span", "lbl", "Passengers it can take")); l.appendChild(se); l.appendChild(el("span", "lbl", "Comfort")); l.appendChild(cm); l.appendChild(el("span", "lbl", "Description")); l.appendChild(ds); l.appendChild(ap); l.appendChild(fi); l.appendChild(sv); c.appendChild(l);
  });
}
function fleetForm(c) {
  const f = el("div", "rq"), nm = el("input", "fi"), kd = el("select", "fi"), se = el("input", "fi"), cm = el("select", "fi"), ds = el("textarea", "fi"), th = el("div"), fi = el("input"), ap = el("button", "cb", "Add photos"), sv = el("button", "cta", "Add to showroom");
  f.appendChild(el("b", "", "Add a new vehicle")); nm.placeholder = "Vehicle name (e.g. Toyota Hiace)"; nm.value = NV.name; nm.setAttribute("aria-label", "Vehicle name");
  ["Van", "Wagon", "Sedan", "SUV", "Luxury SUV", "Bus", "Other"].forEach(x => { const o = el("option", "", x); o.value = x; kd.appendChild(o) }); kd.value = NV.kind; kd.setAttribute("aria-label", "Vehicle type");
  se.type = "number"; se.min = "1"; se.placeholder = "Passengers it can take"; se.value = NV.seats; se.setAttribute("aria-label", "Passengers it can take"); ["Standard", "High", "Very high"].forEach(x => { const o = el("option", "", x); o.value = x; cm.appendChild(o) }); cm.value = NV.comfort; cm.setAttribute("aria-label", "Comfort level"); ds.placeholder = "Short description"; ds.value = NV.desc; ds.setAttribute("aria-label", "Description");
  nm.oninput = () => NV.name = nm.value; kd.onchange = () => NV.kind = kd.value; se.oninput = () => NV.seats = se.value; cm.onchange = () => NV.comfort = cm.value; ds.oninput = () => NV.desc = ds.value; th.style.cssText = "display:flex;gap:8px;overflow-x:auto";
  const paint = () => { th.innerHTML = ""; NV.imgs.forEach((u, i) => { const x = el("button"), mg = el("img"); x.setAttribute("aria-label", "Remove photo " + (i + 1)); x.style.cssText = "flex:none;width:56px;height:56px;border-radius:14px;overflow:hidden;padding:0"; mg.src = u; mg.alt = ""; mg.style.cssText = "width:100%;height:100%;object-fit:cover"; x.appendChild(mg); x.onclick = () => { NV.imgs.splice(i, 1); paint() }; th.appendChild(x) }) };
  fi.type = "file"; fi.accept = "image/*"; fi.multiple = true; fi.hidden = true; fi.onchange = () => { Array.from(fi.files).forEach(fl => readImg(fl, u => { NV.imgs.push(u); paint() })); fi.value = "" }; ap.onclick = () => fi.click();
  sv.onclick = async () => {
    const n = NV.name.trim(); if (!n) { toast("Add the vehicle name"); return } if (!NV.imgs.length) { toast("Add at least one photo"); return }
    try { await set(ref(db, "fleet/v" + Date.now()), { name: n, kind: NV.kind, seats: parseInt(NV.seats, 10) || 4, comfort: NV.comfort, desc: NV.desc.trim() || "A comfortable vehicle from our fleet.", tags: [NV.kind], imgs: NV.imgs.slice(), avail: true }); Object.assign(NV, { name: "", kind: "Van", seats: "7", comfort: "High", desc: "", imgs: [] }); toast("Vehicle added to the showroom") } catch (e) { fail(e) }
  };
  [nm, kd, se, cm, ds, th, ap, fi, sv].forEach(x => f.appendChild(x)); paint(); c.appendChild(f);
}
function renderAdminPricing(c) {
  const nm = { D: "Drivers (cars)", R: "Riders (boda and electric bike)", K: "Package delivery (by weight)" }; c.appendChild(el("span", "mu", "Fare = base price + (distance in km × rate per km). All amounts are in UGX."));
  ["D", "R", "K"].forEach(k => { c.appendChild(el("span", "lbl", nm[k])); RIDES[k].forEach((r, i) => { const l = el("div", "li"), n = el("span"), p1 = el("input", "fi"), p2 = el("input", "fi"); n.style.flex = "1"; n.style.minWidth = "0"; n.appendChild(el("b", "", r.n)); n.appendChild(el("span", "mu", "Base price • per km")); [p1, p2].forEach(p => { p.type = "number"; p.min = "0"; p.step = "500"; p.style.cssText = "width:92px;height:40px;padding:0 10px" }); p1.value = r.b; p2.value = r.k; p1.setAttribute("aria-label", "Base price for " + r.n); p2.setAttribute("aria-label", "Price per km for " + r.n); p1.dataset.k = p2.dataset.k = k; p1.dataset.i = p2.dataset.i = i; p1.dataset.f = "b"; p2.dataset.f = "k"; l.appendChild(n); l.appendChild(p1); l.appendChild(p2); c.appendChild(l) }) });
  const sv = el("button", "cta", "Save prices"); sv.onclick = () => { const o = JSON.parse(JSON.stringify(RIDES)); c.querySelectorAll("input").forEach(p => { const v = parseFloat(p.value); if (v >= 0) o[p.dataset.k][+p.dataset.i][p.dataset.f] = v }); set(ref(db, "pricing"), o).then(() => toast("Prices updated")).catch(fail) }; c.appendChild(sv);
}
function renderAdminSupport(c) {
  const conv = Object.entries(A.support).map(([id, v]) => ({ id, meta: v.meta || {}, msgs: arr(v.msgs).sort((a, b) => a.t - b.t), pins: v.pins || {} })).sort((a, b) => (b.meta.t || 0) - (a.meta.t || 0));
  if (spSel) {
    const cv = conv.find(x => x.id === spSel); const bk = el("button", "cb", "← All conversations"); bk.onclick = () => { spSel = ""; renderAdmin() }; c.appendChild(bk); if (!cv) return;
    c.appendChild(el("b", "", (cv.meta.name || "User") + " • " + (cv.meta.role || ""))); c.appendChild(el("span", "mu", cv.meta.email || ""));
    const pk = Object.keys(cv.pins).filter(k => cv.pins[k]); if (pk.length) { const ch = el("div", "chips"); pk.forEach(k => { const s = el("span"), b = el("b", "", k + ": "); s.appendChild(b); s.appendChild(document.createTextNode(cv.pins[k])); ch.appendChild(s) }); c.appendChild(ch) }
    const box = el("div", "msgs"); box.style.maxHeight = "320px"; cv.msgs.forEach(m => box.appendChild(el("div", m.from === cv.id ? "m2" : "m1", m.text))); c.appendChild(box); setTimeout(() => { box.scrollTop = box.scrollHeight }, 0);
    const row = el("div", "row"), inp = el("input", "fi"), sd = el("button", "cta", "Reply"); inp.placeholder = "Write a reply…"; inp.setAttribute("aria-label", "Reply"); sd.style.cssText = "width:auto;padding:0 22px;height:48px";
    const send = async () => { const v = inp.value.trim(); if (!v) return; inp.value = ""; try { await push(ref(db, "support/" + cv.id + "/msgs"), { from: uid, text: v, t: serverTimestamp() }); update(ref(db, "support/" + cv.id + "/meta"), { last: "Support: " + v.slice(0, 70), t: serverTimestamp() }).catch(() => { }); await notify(cv.id, "New message from support", v.slice(0, 80)) } catch (e) { fail(e) } };
    sd.onclick = send; inp.onkeydown = e => { if (e.key === "Enter") send() }; row.appendChild(inp); row.appendChild(sd); c.appendChild(row); return;
  }
  if (!conv.length) c.appendChild(el("span", "mu", "No support conversations yet."));
  conv.forEach(cv => { const l = el("button", "li"), t = el("span"); l.style.cssText += ";width:100%;text-align:left"; t.style.flex = "1"; t.style.minWidth = "0"; t.appendChild(el("b", "", (cv.meta.name || "User") + " • " + (cv.meta.role || ""))); t.appendChild(el("span", "mu", cv.meta.last || "")); l.appendChild(t); l.appendChild(el("span", "mu", cv.meta.t ? ago(cv.meta.t) : "")); l.onclick = () => { spSel = cv.id; renderAdmin() }; c.appendChild(l) });
}

/* ---------- slide-down detail panels ---------- */
function toggleSheet(id, key, force) { const s = $(id), v = force === undefined ? !s.classList.contains("min") : force; s.classList.toggle("min", v); if (MAPS[key]) MAPS[key].fit = ""; if (key === "trk") { tripMapSig = ""; updTripMap() } else if (JOB) renderJob() }
function sheetCtl(id, grab, key) {
  const s = $(id); let y0 = null; $(grab).onclick = e => { e.stopPropagation(); toggleSheet(id, key) };
  s.addEventListener("touchstart", e => { y0 = e.touches[0].clientY }, { passive: true });
  s.addEventListener("touchend", e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; const min = s.classList.contains("min"); if (dy > 60 && s.scrollTop <= 0 && !min) toggleSheet(id, key, true); else if (dy < -40 && min) toggleSheet(id, key, false) }, { passive: true });
  s.addEventListener("click", () => { if (s.classList.contains("min")) toggleSheet(id, key, false) });
}
sheetCtl("sht", "gt", "trk"); sheetCtl("shr", "gr", "rjm");

/* ---------- connection check ---------- */
async function runDiag(out) {
  out.innerHTML = ""; const add = (ok, t) => out.appendChild(el("div", "", (ok ? "✅ " : "❌ ") + t));
  const conn = await new Promise(res => { const u = onValue(ref(db, ".info/connected"), sn => { if (sn.val()) { u(); res(true) } }); setTimeout(() => res(false), 7000) });
  add(conn, conn ? "Connected to the Realtime Database" : "Can’t reach the Realtime Database. Check the database exists in Firebase and databaseURL in config.js is correct.");
  const u = auth.currentUser; add(!!u, u ? "Signed in as " + (u.email || u.uid) : "Not signed in. Sign in, then run this check again.");
  if (u) for (const p of ["pricing", "fleet", "users/" + u.uid]) { try { const sn = await get(ref(db, p)); add(true, "Read " + p + ": OK" + (sn.exists() ? "" : " (empty)")) } catch (e) { add(false, "Read " + p + ": " + (e.code || e.message) + (/permission/i.test(e.message) ? " → publish database.rules.json (Firebase > Realtime Database > Rules)" : "")) } }
  add(!BAD.size, BAD.size ? "Image files not found: " + [...BAD].join(", ") : "All photos load fine"); add(!!MAPS_KEY, MAPS_KEY ? "Google Maps key is in this build" : "No Google Maps key in this build (add the GOOGLE_MAPS_API_KEY secret)");
}
$("dgb").onclick = () => runDiag($("diag")); $("dgb2").onclick = () => runDiag($("diag2"));

/* ---------- 1-second tick ---------- */
setInterval(() => {
  if (me && me.role === "customer" && trip) {
    if (["trk", "det"].includes(scr)) renderTrip(); else if (scr === "cht" && chatMode === "ride") renderProg();
    if (trip.status === "searching" && trip.createdAt && now() - trip.createdAt > SEARCH_EXPIRE_MS) { update(ref(db, "requests/" + uid + "/" + trip.id), { status: "expired" }).catch(() => { }); remove(ref(db, "open/" + trip.id)).catch(() => { }) }
  }
  if (RP && me && me.role === "rider") {
    const vis = visibleOpen(), mm = vis.filter(o => Date.now() - (seen[o.id] || Date.now()) > REQ_TTL);
    if (mm.length) { mm.forEach(o => missed[o.id] = true); addStrikes(mm.length, "Missed a request") }
    if (RP.susp && RP.susp <= now() && !resuming) { resuming = true; update(ref(db, "riders/" + uid), { susp: 0, online: true, msg: "You’re back online. Your suspension has ended." }).then(() => { onDisconnect(ref(db, "riders/" + uid + "/online")).set(false); toast("You’re back online") }).catch(e => console.warn(e.message)).finally(() => { resuming = false }) }
    if (scr === "rdr") renderRider();
    if (scr === "cht" && chatMode === "ride") renderProg();
  }
}, 1000);
