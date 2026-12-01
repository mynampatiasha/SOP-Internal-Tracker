/* =====================================================================
   ORDER DESK – Machine order follow-up (inquiry → dispatch)
   ---------------------------------------------------------------------
   HOW TO CONNECT FIREBASE (one-time, about 10 minutes)
   1. console.firebase.google.com → Add project.
   2. Build → Firestore Database → Create database (production mode).
   3. Build → Authentication → Sign-in method → enable "Email/Password".
      Then Users → Add user for every staff member who should log in.
   4. Project settings → Your apps → Web app (</>) → copy the config
      values into FIREBASE_CONFIG below.
   5. Firestore → Rules → paste these rules and Publish:

      rules_version = '2';
      service cloud.firestore {
        match /databases/{db}/documents {
          match /orders/{id}     { allow read, write: if request.auth != null; }
          match /settings/{id}   { allow read, write: if request.auth != null; }
          // Customer tracking pages: anyone with the secret link can read ONE
          // order summary, nobody can list them, only staff can write.
          match /tracking/{token} {
            allow get: if true;
            allow list: if false;
            allow write: if request.auth != null;
          }
        }
      }

   6. Host the 3 files (Firebase Hosting, Netlify, GitHub Pages…) so the
      customer links open on any phone.

   Until FIREBASE_CONFIG is filled in, the app runs in "this device only"
   mode and saves everything in the browser (localStorage).
   ===================================================================== */

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBJtIr5riJa-6cWgG5fmbUHDwWrinBo7Q4',
  authDomain: 'sop-internal-tracker.firebaseapp.com',
  projectId: 'sop-internal-tracker',
  storageBucket: 'sop-internal-tracker.firebasestorage.app',
  messagingSenderId: '999471317338',
  appId: '1:999471317338:web:25831def969ffff9733363',
  measurementId: 'G-ZG6H1EWX1F'
};
const USE_FIREBASE = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);

/* ---------------- Small helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const isSet = v => v !== undefined && v !== null && String(v).trim() !== '';
const inr = n => '₹' + Math.round(num(n)).toLocaleString('en-IN');
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayStr = () => ymd(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const parseYmd = s => { if (!s) return null; const [y, m, d] = String(s).split('-').map(Number); return (y && m && d) ? new Date(y, m - 1, d) : null; };
const daysFromToday = s => { const d = parseYmd(s); if (!d) return null; return Math.round((d - parseYmd(todayStr())) / 86400000); };
const fmtDate = s => { const d = parseYmd(s); return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; };
const fmtDT = t => t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const clean = x => JSON.parse(JSON.stringify(x));
function uid(n = 20) {
  const a = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(n)) : Array.from({ length: n }, () => Math.floor(Math.random() * 256));
  return Array.from(b, x => a[x % a.length]).join('');
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}
function phoneDigits(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = '91' + d; // India default
  return d;
}
const waLink = (phone, text) => `https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(text || '')}`;
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) { }
    ta.remove(); return ok;
  }
}

/* ---------------- Icons (inline SVG line icons) ---------------- */
const ICONS = {
  app: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  rupee: '<path d="M6 3h12"/><path d="M6 8h12"/><path d="m6 13 8.5 8"/><path d="M6 13h3"/><path d="M9 13c6.667 0 6.667-10 0-10"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  flask: '<path d="M9 3h6"/><path d="M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3"/><path d="M7 15h10"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  undo: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'
};
const ic = (n, cls) => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[n] || ''}</svg>`;

/* ---------------- Process definition (from the SOP) ---------------- */
const TEAMS = {
  customer: 'Customer', sales: 'Salesperson', mfg: 'Manufacturing head', planning: 'Planning team',
  smart: 'Smart Solution team', accounts: 'Accounts team', dispatch: 'Dispatch team'
};
const MFG_STAGES = ['Not started', 'Assembly', 'Hydraulics & electricals', 'Painting & finishing', 'Testing / trial', 'Ready'];
const PAY_TYPES = ['Advance', 'Balance', 'GST', 'EMI instalment', 'Other'];
const PAY_MODES = ['NEFT / RTGS', 'UPI', 'Cheque', 'Cash', 'Other'];

const needsRobot = o => !!o.robotType && o.robotType !== 'None';
const needsPlate = o => o.adapterPlate === 'Yes';
const accNeeded = o => needsRobot(o) || needsPlate(o) || isSet(o.accessories);
const accNotNeeded = o => o.robotType === 'None' && o.adapterPlate === 'No' && !isSet(o.accessories);

function money(o) {
  const total = num(o.totalAmount);
  const received = (o.payments || []).reduce((s, p) => s + num(p.amount), 0);
  const advanceReq = num(o.advanceRequired);
  const dueBD = isSet(o.dueBeforeDispatch) ? num(o.dueBeforeDispatch) : total;
  return {
    total, received, advanceReq, dueBD,
    outstanding: Math.max(0, total - received),
    advancePending: Math.max(0, advanceReq - received),
    dueNow: Math.max(0, dueBD - received)
  };
}

/* Conditions the app checks by itself */
const AUTO = {
  advanceReceived: {
    label: o => isSet(o.advanceRequired) ? `Advance received (${inr(money(o).advanceReq)})` : 'Advance amount entered in step 2 (Price & PA)',
    ok: o => isSet(o.advanceRequired) && money(o).received >= money(o).advanceReq
  },
  receiptsShared: {
    label: () => 'Receipt sent to customer for every payment',
    ok: o => (o.payments || []).length > 0 && o.payments.every(p => p.shared)
  },
  dueCleared: {
    label: o => isSet(o.totalAmount) ? `Amount due before dispatch received (${inr(money(o).dueBD)})` : 'Order value entered in step 2 (Price & PA)',
    ok: o => isSet(o.totalAmount) && money(o).dueNow === 0
  },
  mfgDone: { label: () => 'Machine ready (Manufacturing step completed)', ok: o => !!(o.done && o.done.mfg) },
  accDone: { label: () => 'Robot & accessories step completed', ok: o => !!(o.done && o.done.acc) }
};

const STEPS = [
  {
    key: 'inquiry', title: 'Inquiry', cust: 'Inquiry received',
    action: 'Check stock and tell the customer availability',
    help: 'Note what the customer needs, check stock, and tell them when it can be delivered.',
    fields: [
      { k: 'machineModel', label: 'Machine model', type: 'text', req: true },
      { k: 'tonnage', label: 'Tonnage', type: 'text' },
      { k: 'branch', label: 'Branch', type: 'text' },
      { k: 'specs', label: 'Specifications / special options', type: 'textarea' },
      { k: 'leadTimeNote', label: 'Availability / delivery told to customer', type: 'text', req: true, hint: 'e.g. "In stock – 7 days" or "Manufacture – 45 days"' }
    ],
    checks: [
      { k: 'stockChecked', label: 'Machine, screw & barrel stock checked', req: true },
      { k: 'accChecked', label: 'Robot & accessory availability checked', req: true },
      { k: 'imagesShared', label: 'Machine / stock images shared', req: false }
    ],
    templates: ['availability']
  },
  {
    key: 'pa', title: 'Price & PA', cust: 'Quotation (PA) shared',
    action: 'Get the price sheet and send the PA',
    help: 'Get the price sheet from the salesperson, prepare the PA in Excel and agree the payment terms.',
    fields: [
      { k: 'paNumber', label: 'PA / PI number', type: 'text', req: true },
      { k: 'orderStatus', label: 'Order status (Excel)', type: 'text', show: o => isSet(o.orderStatus) },
      { k: 'scopePrice', label: 'Price (Scope sheet) (₹)', type: 'number', show: o => isSet(o.scopePrice) },
      { k: 'scopeDiscount', label: 'Discount given (%)', type: 'number', show: o => isSet(o.scopeDiscount) },
      { k: 'scopeSB', label: 'S/B code (Scope sheet)', type: 'text', show: o => isSet(o.scopeSB) },
      { k: 'totalAmount', label: 'Order value incl. GST (₹)', type: 'number', req: true },
      { k: 'advanceRequired', label: 'Advance required (₹)', type: 'number', req: true, hint: 'Enter 0 if no advance is needed.' },
      { k: 'dueBeforeDispatch', label: 'Amount due before dispatch (₹)', type: 'number', hint: 'Leave blank if the full amount is due before dispatch. Enter less only for an agreed OA / EMI.' },
      { k: 'paymentTerms', label: 'Payment terms / OA / EMI notes', type: 'textarea' },
      { k: 'committedDate', label: 'Delivery date promised to customer', type: 'date', req: true }
    ],
    checks: [
      { k: 'priceSheet', label: 'Price sheet received from salesperson', req: true },
      { k: 'paShared', label: 'PA sent to customer', req: true },
      { k: 'paInTracker', label: 'PA and customer details recorded', req: false }
    ],
    templates: ['priceSheetReq', 'paShare']
  },
  {
    key: 'advance', title: 'Advance', cust: 'Advance payment',
    action: 'Collect the advance and send the receipt',
    help: 'Record the advance when it arrives, get the receipt from Accounts and send it to the customer.',
    payments: true,
    auto: ['advanceReceived', 'receiptsShared'],
    templates: ['advanceReq', 'receiptReq', 'receiptShare']
  },
  {
    key: 'release', title: 'Order release', cust: 'Order confirmed',
    action: 'Salesforce → OA → release the order',
    help: 'Enter the order in Salesforce, complete the OA, then release the order.',
    fields: [
      { k: 'orderDate', label: 'Order date', type: 'date' },
      { k: 'woNumber', label: 'Work order number', type: 'text', req: true },
      { k: 'serialNumber', label: 'Machine serial number', type: 'text', hint: 'Add later if not available yet.' },
      { k: 'releaseDate', label: 'Order release date', type: 'date', req: true }
    ],
    checks: [
      { k: 'sfDone', label: 'Order entered in Salesforce', req: true },
      { k: 'oaDone', label: 'OA done', req: true }
    ],
    auto: ['advanceReceived'],
    templates: ['orderConfirmed']
  },
  {
    key: 'mfg', title: 'Manufacturing', cust: 'Machine manufacturing',
    action: 'Confirm the ready date with the manufacturing head',
    help: 'Get a ready date from the manufacturing head, then follow up regularly until the machine is ready.',
    fields: [
      { k: 'machineStatus', label: 'Machine status (shop floor)', type: 'textarea' },
      { k: 'sbStatus', label: 'S/B (screw & barrel)', type: 'text' },
      { k: 'bayNo', label: 'Bay No', type: 'text' },
      { k: 'oaRequestedDate', label: 'OA requested date', type: 'date' },
      { k: 'oaReadinessDate', label: 'OA readiness date', type: 'date' },
      { k: 'requestedMfgDate', label: 'Ready date you need', type: 'date', req: true },
      { k: 'confirmedMfgDate', label: 'Date confirmed by manufacturing head', type: 'date', req: true },
      { k: 'mfgStatus', label: 'Current stage', type: 'select', opts: MFG_STAGES },
      { k: 'location', label: 'Shop floor location / position', type: 'text' }
    ],
    checks: [{ k: 'machineReady', label: 'Machine is ready', req: true }],
    templates: ['mfgDateReq', 'mfgFollow', 'custProgress', 'custDelay']
  },
  {
    key: 'acc', title: 'Robot & accessories', cust: 'Robot & accessories', parallel: true,
    action: 'Book the robot / follow up on accessories',
    help: 'Book or request the robot, and follow up on adapter plates and other accessories so nothing delays dispatch.',
    fields: [
      { k: 'robotType', label: 'Robot', type: 'select', req: true, re: true, opts: ['None', 'Imported (China)', 'Factory-made (Smart Solution)'] },
      { k: 'robotModel', label: 'Robot model', type: 'text', req: needsRobot, show: needsRobot },
      { k: 'adapterPlate', label: 'Adapter plate needed?', type: 'select', req: true, re: true, opts: ['No', 'Yes'] },
      { k: 'accessories', label: 'Other special accessories', type: 'textarea', re: true },
      { k: 'robotStatus', label: 'Robot status', type: 'textarea', show: o => isSet(o.robotStatus) || needsRobot(o) },
      { k: 'scopeOptions', label: 'Options scope (Scope sheet)', type: 'textarea', show: o => isSet(o.scopeOptions) },
      { k: 'accExpected', label: 'Expected arrival / ready date', type: 'date', show: accNeeded }
    ],
    checks: [
      { k: 'robotRequested', label: 'Booking / requirement email sent', req: needsRobot, show: needsRobot },
      { k: 'robotReady', label: 'Robot arrived / assembled', req: needsRobot, show: needsRobot },
      { k: 'plateReady', label: 'Adapter plate fabricated', req: needsPlate, show: needsPlate },
      { k: 'accReady', label: 'All accessories ready', req: o => isSet(o.accessories), show: o => isSet(o.accessories) }
    ],
    templates: ['chinaBooking', 'smartReq', 'plateFollow']
  },
  {
    key: 'payment', title: 'Payment', cust: 'Balance payment',
    action: 'Collect the payment due before dispatch',
    help: 'As the machine gets close to ready, collect the payment due before dispatch and send a receipt for each one.',
    payments: true,
    auto: ['dueCleared', 'receiptsShared'],
    templates: ['balanceReq', 'receiptReq', 'receiptShare']
  },
  {
    key: 'dispatch', title: 'DA & dispatch', cust: 'Dispatched',
    action: 'Send the DA release email and dispatch',
    help: 'When everything below is green, send the DA release email and dispatch the machine.',
    fields: [
      { k: 'serialNumber', label: 'Machine serial number', type: 'text', req: true },
      { k: 'dispatchDate', label: 'Dispatch date', type: 'date', req: true },
      { k: 'vehicle', label: 'Vehicle / LR details', type: 'text' }
    ],
    checks: [
      { k: 'idsVerified', label: 'PA, work order & serial number verified', req: true },
      { k: 'daSent', label: 'DA release email sent', req: true }
    ],
    auto: ['mfgDone', 'accDone', 'dueCleared', 'receiptsShared'],
    templates: ['daRelease', 'dispatchCust']
  }
];
const STEP_BY_KEY = {};
STEPS.forEach(s => { STEP_BY_KEY[s.key] = s; });
const CHECK_STEP = {};
STEPS.forEach(s => (s.checks || []).forEach(c => { CHECK_STEP[c.k] = { step: s.key, label: c.label }; }));
const ALL_FIELDS = {};
STEPS.forEach(s => (s.fields || []).forEach(f => { ALL_FIELDS[f.k] = f; }));

/* ---------------- Ready-made messages ---------------- */
const SIGN = '\n\nRegards,\n{sender}\n{company}';
const SIGN_INT = '\n\nThanks,\n{sender}';
const TEMPLATES = {
  availability: {
    name: 'Availability & delivery', to: 'customer', subject: 'Availability – {model}',
    body: 'Dear {contact},\n\nThank you for your inquiry for the {model}.\n\nSpecifications: {specs}\nAvailability / delivery: {leadTime}\n\nPlease confirm if you would like to go ahead. We will then share the proforma (PA) with price and payment terms.' + SIGN
  },
  priceSheetReq: {
    name: 'Ask for price sheet', to: 'sales', subject: 'Price sheet required – {customer} – {model}',
    body: 'Hi,\n\n{customer} has confirmed interest in the {model}.\nSpecifications / options: {specs}\n\nPlease share the price sheet so I can prepare the PA.' + SIGN_INT
  },
  paShare: {
    name: 'Send PA to customer', to: 'customer', subject: 'Proforma {pa} – {model}',
    body: 'Dear {contact},\n\nPlease find attached our proforma (PA) {pa} for the {model}.\n\nOrder value (incl. GST): {total}\nAdvance to confirm the order: {advance}\nTo be paid before dispatch: {dueBeforeDispatch}\nPayment terms: {terms}\nCommitted delivery date: {committed}\n\nOnce the advance is paid, please share the payment details and we will release your order.\n\nTrack your order anytime: {trackLink}' + SIGN
  },
  advanceReq: {
    name: 'Advance reminder', to: 'customer', subject: 'Advance payment – PA {pa}',
    body: 'Dear {contact},\n\nThis is a gentle reminder for the advance payment of {advance} against PA {pa} for the {model}.\n\nYour order will be released for manufacturing as soon as the advance is received. Please share the payment details once done.' + SIGN
  },
  receiptReq: {
    name: 'Ask Accounts for receipt', to: 'accounts', subject: 'Payment receipt required – {customer} – PA {pa}',
    body: 'Hi,\n\nPayment received from {customer} against PA {pa}:\nAmount: {lastAmount}\nType: {lastType}\nDate: {lastDate}\nMode: {lastMode}\n\nPlease issue the payment receipt so I can share it with the customer.' + SIGN_INT
  },
  receiptShare: {
    name: 'Send receipt to customer', to: 'customer', subject: 'Payment receipt – PA {pa}',
    body: 'Dear {contact},\n\nThank you for your payment of {lastAmount} received on {lastDate}.\nPlease find attached receipt {lastReceipt} against PA {pa}.\n\nTotal received: {received}\nBalance outstanding: {outstanding}' + SIGN
  },
  orderConfirmed: {
    name: 'Order confirmed', to: 'customer', subject: 'Order confirmed – {model}',
    body: 'Dear {contact},\n\nYour order for the {model} (PA {pa}) is confirmed and released for manufacturing.\nWork order no.: {wo}\nCommitted delivery date: {committed}\n\nTrack your order anytime: {trackLink}' + SIGN
  },
  mfgDateReq: {
    name: 'Ask for ready date', to: 'mfg', subject: 'Ready date required – WO {wo} – {model}',
    body: 'Hi,\n\nOrder released: {customer} – {model}\nPA: {pa} | WO: {wo}\nCommitted to customer: {committed}\nRequired ready date: {requestedMfg}\n\nPlease confirm the date by which this machine will be ready.' + SIGN_INT
  },
  mfgFollow: {
    name: 'Status follow-up', to: 'mfg', subject: 'Status follow-up – WO {wo} – {customer}',
    body: 'Hi,\n\nPlease share the current status of:\n{customer} – {model}\nWO: {wo} | Serial: {serial}\nConfirmed ready date: {confirmedMfg}\nCustomer delivery date: {committed}\n\nPlease update the current stage and shop-floor location, and tell me about any risk of delay.' + SIGN_INT
  },
  custProgress: {
    name: 'Progress update', to: 'customer', subject: 'Order update – {model}',
    body: 'Dear {contact},\n\nUpdate on your {model} (PA {pa}):\nCurrent stage: {stage}\nExpected ready date: {confirmedMfg}\n\nLive status: {trackLink}' + SIGN
  },
  custDelay: {
    name: 'Revised date (delay)', to: 'customer', subject: 'Revised delivery date – {model}',
    body: 'Dear {contact},\n\nWe regret to inform you that the delivery of your {model} (PA {pa}) needs to be rescheduled.\nRevised expected date: {confirmedMfg}\n\nWe are following up closely to deliver at the earliest and apologise for the inconvenience.' + SIGN
  },
  chinaBooking: {
    name: 'China robot booking', to: 'planning', subject: 'Robot booking request – {customer} – WO {wo}',
    body: 'Hi,\n\nPlease book the following imported item(s):\nCustomer: {customer}\nMachine: {model} | WO: {wo}\nRobot model: {robotModel}\nSpecial accessories: {accessories}\nRequired by: {accBy}\n\nPlease confirm the booking and expected arrival date.' + SIGN_INT
  },
  smartReq: {
    name: 'Factory robot request', to: 'smart', subject: 'Robot requirement – {customer} – WO {wo}',
    body: 'Hi,\n\nPlease plan the following robot:\nCustomer: {customer}\nMachine: {model} | WO: {wo}\nRobot model: {robotModel}\nAccessories: {accessories}\nRequired by: {accBy}\n\nPlease confirm the assembly / ready date.' + SIGN_INT
  },
  plateFollow: {
    name: 'Adapter plate follow-up', to: 'mfg', subject: 'Adapter plate – WO {wo}',
    body: 'Hi,\n\nAdapter plate needed for:\nMachine: {model} | WO: {wo}\nRobot: {robotModel}\nRequired by: {accBy}\n\nPlease confirm fabrication status and ready date.' + SIGN_INT
  },
  balanceReq: {
    name: 'Payment due reminder', to: 'customer', subject: 'Payment due before dispatch – PA {pa}',
    body: 'Dear {contact},\n\nYour {model} (PA {pa}) is nearly ready.\nAmount to be paid before dispatch: {dueNow}\nTotal outstanding: {outstanding}\n\nPlease arrange the payment so we can dispatch on time, and share the payment details once done.' + SIGN
  },
  daRelease: {
    name: 'DA release email', to: 'dispatch', cc: 'accounts', subject: 'DA release – {customer} – WO {wo}',
    body: 'Hi,\n\nPlease release the DA and arrange dispatch for:\nCustomer: {customer}\nMachine: {model}\nPA: {pa} | WO: {wo} | Serial: {serial}\n\nPayments received: {received} of {total} (pre-dispatch dues cleared).\nMachine and applicable robot / accessories are ready.' + SIGN_INT
  },
  dispatchCust: {
    name: 'Dispatch confirmation', to: 'customer', subject: 'Dispatched – {model}',
    body: 'Dear {contact},\n\nYour {model} (PA {pa}) was dispatched on {dispatchDate}.\nVehicle / LR details: {vehicle}\n\nThank you for your order.' + SIGN
  }
};

function trackLink(o) {
  const base = (Store.settings.trackBase || '').trim() || location.href.split(/[?#]/)[0];
  return `${base}?track=${o.token}`;
}
function ctx(o) {
  const m = money(o), s = Store.settings, pays = o.payments || [], last = pays[pays.length - 1] || {};
  return {
    customer: o.customer || 'Customer', contact: o.contact || o.customer || 'Sir / Madam',
    model: o.machineModel || 'machine', specs: o.specs || 'As discussed', leadTime: o.leadTimeNote || '[availability]',
    pa: o.paNumber || '[PA no.]', wo: o.woNumber || '[WO no.]', serial: o.serialNumber || '[serial no.]',
    total: inr(m.total), advance: inr(m.advanceReq), dueBeforeDispatch: inr(m.dueBD), received: inr(m.received),
    outstanding: inr(m.outstanding), dueNow: inr(m.dueNow), terms: o.paymentTerms || 'As per PA',
    committed: fmtDate(o.committedDate), requestedMfg: fmtDate(o.requestedMfgDate), confirmedMfg: fmtDate(o.confirmedMfgDate),
    stage: o.mfgStatus || 'In progress', robotModel: o.robotModel || '[robot model]', accessories: o.accessories || '—',
    accBy: fmtDate(o.accExpected || o.confirmedMfgDate || o.committedDate),
    lastAmount: inr(last.amount), lastDate: fmtDate(last.date), lastType: last.type || '—', lastMode: last.mode || '—',
    lastReceipt: last.receiptNo || '[receipt no.]', dispatchDate: fmtDate(o.dispatchDate), vehicle: o.vehicle || '[vehicle / LR details]',
    trackLink: trackLink(o), sender: s.sender || '[Your name]', company: s.company || '[Company]'
  };
}
const fill = (str, c) => str.replace(/\{(\w+)\}/g, (all, k) => (k in c ? c[k] : all));

/* ---------------- Step logic ---------------- */
const visible = (x, o) => !x.show || x.show(o);
const required = (x, o) => (typeof x.req === 'function' ? x.req(o) : !!x.req);
function curIdx(o) { const i = STEPS.findIndex(s => !(o.done && o.done[s.key])); return i === -1 ? STEPS.length : i; }
const doneCount = o => STEPS.filter(s => o.done && o.done[s.key]).length;
const isDispatched = o => !!(o.done && o.done.dispatch);
function missing(o, st) {
  const m = [];
  (st.fields || []).forEach(f => { if (visible(f, o) && required(f, o) && !isSet(o[f.k])) m.push(f.label); });
  (st.checks || []).forEach(c => { if (visible(c, o) && required(c, o) && !(o.checks && o.checks[c.k])) m.push(c.label); });
  (st.auto || []).forEach(a => { if (!AUTO[a].ok(o)) m.push(AUTO[a].label(o)); });
  return m;
}
/* ---------------- History (audit trail) ----------------
   Every entry: { t: time, m: message, by: who, step: step key or '' (general),
                  item: 'f:field' | 'c:check' | 'p:paymentId' | 't:template' | 'step' | 'order',
                  from, to: old / new value when something was changed }            */
function whoAmI() {
  if (Store.user && Store.user.email) return Store.user.email;
  return Store.settings.sender || 'This device';
}
function addLog(o, msg, extra) {
  (o.log = o.log || []).push(Object.assign({ t: Date.now(), m: msg, by: whoAmI() }, extra || {}));
}
const MONEY_FIELDS = ['totalAmount', 'advanceRequired', 'dueBeforeDispatch', 'amount'];
function showVal(k, v, type) {
  if (!isSet(v)) return '(empty)';
  if (type === 'date') return fmtDate(v);
  if (MONEY_FIELDS.includes(k)) return inr(v);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  const s = String(v);
  return s.length > 60 ? s.slice(0, 57) + '…' : s;
}
function logChange(o, k, label, from, to, type, extra) {
  addLog(o, `${label}: ${showVal(k, from, type)} → ${showVal(k, to, type)}`, Object.assign({ item: 'f:' + k, from: from ?? '', to: to ?? '' }, extra || {}));
}
const histFor = (o, fn) => (o.log || []).filter(fn);
const histCount = (o, item) => histFor(o, l => l.item === item).length;
function histBtn(o, item) {
  const n = histCount(o, item);
  return `<button type="button" class="hist-btn" data-act="hist" data-item="${esc(item)}" ${n ? '' : 'hidden'} aria-label="History">${ic('history')} ${n}</button>`;
}
function histListHtml(entries) {
  if (!entries.length) return '<p class="muted small">No history yet.</p>';
  return `<ul class="hist-list">${entries.slice().reverse().map(l => `<li>${esc(l.m)}<small>${fmtDT(l.t)}${l.by ? ' · ' + esc(l.by) : ''}${l.step && STEP_BY_KEY[l.step] ? ' · ' + esc(STEP_BY_KEY[l.step].title) : ''}</small></li>`).join('')}</ul>`;
}
const stepKeyNow = () => (STEPS[App.sel] ? STEPS[App.sel].key : '');

/* ---------------- Data store (Firebase or this device) ---------------- */
const DEFAULT_SETTINGS = {
  company: '', sender: '', senderPhone: '', trackBase: '',
  emails: { sales: '', mfg: '', planning: '', smart: '', accounts: '', dispatch: '' }
};
const mergeSettings = s => Object.assign({}, DEFAULT_SETTINGS, s || {}, { emails: Object.assign({}, DEFAULT_SETTINGS.emails, (s && s.emails) || {}) });

const Store = {
  mode: USE_FIREBASE ? 'firebase' : 'local',
  orders: [], settings: mergeSettings(), loaded: false, stamps: {}, unsub: [], db: null, auth: null,

  initFirebase() {
    firebase.initializeApp(FIREBASE_CONFIG);
    this.db = firebase.firestore();
    this.db.enablePersistence({ synchronizeTabs: true }).catch(() => { });
    this.auth = firebase.auth();
  },
  startSync(onChange) {
    if (this.mode === 'local') {
      try { this.orders = JSON.parse(localStorage.getItem('od_orders') || '[]'); } catch (e) { this.orders = []; }
      try { this.settings = mergeSettings(JSON.parse(localStorage.getItem('od_settings') || '{}')); } catch (e) { this.settings = mergeSettings(); }
      this.loaded = true; onChange('all'); return;
    }
    this.stopSync();
    this.unsub.push(this.db.collection('orders').onSnapshot(snap => {
      // When several quick saves are in flight, Firestore can deliver an older copy of an
      // order. Keep our newer local copy in that case so no change is lost or shown wrongly.
      const local = new Map(this.orders.map(o => [o.id, o]));
      this.orders = snap.docs.map(d => {
        const v = d.data(), l = local.get(v.id), st = this.stamps[v.id];
        return (l && st && (v.updatedAt || 0) < st) ? l : v;
      });
      this.loaded = true; onChange('orders');
    }, err => toast('Could not load orders: ' + err.message)));
    this.unsub.push(this.db.collection('settings').doc('main').onSnapshot(d => {
      this.settings = mergeSettings(d.exists ? d.data() : {}); onChange('settings');
    }, () => { }));
  },
  stopSync() { this.unsub.forEach(u => u()); this.unsub = []; this.loaded = false; this.orders = []; },
  get(id) { return this.orders.find(o => o.id === id); },

  async saveOrder(o) {
    o.updatedAt = Date.now();
    this.stamps[o.id] = o.updatedAt;
    const i = this.orders.findIndex(x => x.id === o.id);
    if (i === -1) this.orders.push(o); else this.orders[i] = o;
    try {
      // Archived orders keep all their data and history, but the customer link stops working.
      if (this.mode === 'local') {
        localStorage.setItem('od_orders', JSON.stringify(this.orders));
        if (o.archived) localStorage.removeItem('od_track_' + o.token);
        else localStorage.setItem('od_track_' + o.token, JSON.stringify(trackingData(o)));
      } else {
        const tr = this.db.collection('tracking').doc(o.token);
        await Promise.all([
          this.db.collection('orders').doc(o.id).set(clean(o)),
          o.archived ? tr.delete() : tr.set(clean(trackingData(o)))
        ]);
      }
    } catch (e) { toast('Not saved: ' + e.message); }
  },
  async deleteOrder(o) {
    this.orders = this.orders.filter(x => x.id !== o.id);
    try {
      if (this.mode === 'local') {
        localStorage.setItem('od_orders', JSON.stringify(this.orders));
        localStorage.removeItem('od_track_' + o.token);
      } else {
        await Promise.all([this.db.collection('orders').doc(o.id).delete(), this.db.collection('tracking').doc(o.token).delete()]);
      }
    } catch (e) { toast('Not deleted: ' + e.message); }
  },
  async saveSettings(s) {
    this.settings = mergeSettings(s);
    if (this.mode === 'local') localStorage.setItem('od_settings', JSON.stringify(this.settings));
    else await this.db.collection('settings').doc('main').set(clean(this.settings));
  },
  async getTracking(token) {
    if (this.mode === 'local') { try { return JSON.parse(localStorage.getItem('od_track_' + token)); } catch (e) { return null; } }
    const d = await this.db.collection('tracking').doc(token).get();
    return d.exists ? d.data() : null;
  }
};

/* What the customer is allowed to see (no internal notes or team details) */
function trackingData(o) {
  const m = money(o), cur = curIdx(o), s = Store.settings;
  const steps = [];
  STEPS.forEach((st, i) => {
    if (st.key === 'acc' && accNotNeeded(o)) return;
    let note = '';
    if (st.key === 'release' && o.woNumber) note = 'Work order ' + o.woNumber;
    if (st.key === 'mfg' && !(o.done && o.done.mfg)) note = [o.mfgStatus && 'Stage: ' + o.mfgStatus, o.confirmedMfgDate && 'Expected ready: ' + fmtDate(o.confirmedMfgDate)].filter(Boolean).join(' · ');
    if (st.key === 'acc' && needsRobot(o)) note = 'Robot: ' + (o.robotModel || 'to be confirmed');
    if (st.key === 'dispatch' && o.done && o.done.dispatch) note = 'Dispatched on ' + fmtDate(o.dispatchDate);
    steps.push({ label: st.cust, state: o.done && o.done[st.key] ? 'done' : (i === cur ? 'current' : 'pending'), note });
  });
  const pendingYou = [];
  if (isSet(o.advanceRequired) && !(o.done && o.done.advance) && m.advancePending > 0) pendingYou.push(`Advance payment of ${inr(m.advancePending)} to confirm your order`);
  else if (isSet(o.totalAmount) && m.dueNow > 0) pendingYou.push(`${inr(m.dueNow)} to be paid before dispatch`);
  if (isSet(o.totalAmount) && m.outstanding > m.dueNow && m.dueNow === 0 && m.outstanding > 0) pendingYou.push(`${inr(m.outstanding)} balance as per the agreed payment terms`);
  const pendingUs = STEPS.filter(st => !(o.done && o.done[st.key]) && !['advance', 'payment', 'inquiry'].includes(st.key) && !(st.key === 'acc' && accNotNeeded(o))).map(st => st.key === 'dispatch' ? 'Dispatch of your machine' : st.cust);
  return {
    customer: o.customer || '', model: o.machineModel || '', pa: o.paNumber || '', committedDate: o.committedDate || '',
    status: isDispatched(o) ? 'Dispatched' : (STEPS[cur] ? STEPS[cur].cust : ''), steps, pendingYou, pendingUs,
    total: m.total, received: m.received, outstanding: m.outstanding, dueNow: m.dueNow,
    payments: (o.payments || []).map(p => ({ type: p.type, amount: num(p.amount), date: p.date || '', receiptNo: p.shared ? (p.receiptNo || '') : '' })),
    company: s.company || '', contactName: s.sender || '', contactPhone: s.senderPhone || '', updatedAt: Date.now()
  };
}

/* ---------------- App state & routing ---------------- */
const App = { route: { name: 'list' }, filter: 'active', search: '', sel: 0, selFor: null, pending: false };

function parseRoute() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'o' && p[1]) return { name: 'order', id: p[1] };
  if (p[0] === 'settings') return { name: 'settings' };
  return { name: 'list' };
}
window.addEventListener('hashchange', () => {
  if (App.track) return;
  App.route = parseRoute(); closeModal(); render(); window.scrollTo(0, 0);
});

function render() {
  const el = $('#app');
  if (USE_FIREBASE && !Store.user) return renderLogin(el);
  if (!Store.loaded) { el.innerHTML = '<div class="loading">Loading orders…</div>'; return; }
  if (App.route.name === 'order') return renderOrder(el);
  if (App.route.name === 'settings') return renderSettings(el);
  return renderList(el);
}
function isEditing() { const a = document.activeElement; return a && a.closest && a.closest('#app') && /INPUT|TEXTAREA|SELECT/.test(a.tagName); }
function onData(kind) {
  const r = App.route.name;
  if (r === 'settings' && kind !== 'all') return;
  if (r === 'order') {
    if (kind === 'settings') return;
    const o = Store.get(App.route.id);
    if (o && Store.stamps[o.id] === o.updatedAt && App.selFor === o.id) return; // our own save
    if (isEditing()) { App.pending = true; return; }
  }
  if (r === 'list' && document.activeElement && document.activeElement.id === 'search') { renderCards(); return; }
  render();
}
document.addEventListener('toggle', e => { if (e.target && e.target.id === 'history') App.histOpen = e.target.open; }, true);
document.addEventListener('focusout', () => {
  if (!App.pending) return;
  setTimeout(() => { if (!isEditing() && App.pending) { App.pending = false; render(); } }, 150);
});

/* ---------------- Dashboard ---------------- */
const isOpen = o => !isDispatched(o) || !(o.done && o.done.acc);
const FILTERS_BASE = [
  { k: 'active', label: 'Active', test: isOpen },
  { k: 'follow', label: 'Follow-up today', tone: 'bad', test: o => isOpen(o) && isSet(o.followUp) && o.followUp <= todayStr() },
  { k: 'overdue', label: 'Overdue', tone: 'bad', test: o => !isDispatched(o) && isSet(o.committedDate) && daysFromToday(o.committedDate) < 0 },
  { k: 'soon', label: 'Due in 7 days', test: o => { const d = daysFromToday(o.committedDate); return !isDispatched(o) && d !== null && d >= 0 && d <= 7; } },
  { k: 'pay', label: 'Payment to collect', test: o => !isDispatched(o) && ((o.done && o.done.pa && !o.done.advance && money(o).advancePending > 0) || (o.done && o.done.mfg && money(o).dueNow > 0)) },
  { k: 'da', label: 'Ready for DA', test: o => !isDispatched(o) && AUTO.mfgDone.ok(o) && AUTO.accDone.ok(o) && AUTO.dueCleared.ok(o) },
  { k: 'done', label: 'Dispatched', test: isDispatched },
  { k: 'all', label: 'All', test: () => true }
];
const FILTERS = FILTERS_BASE.map(f => Object.assign({}, f, { test: o => !o.archived && f.test(o) }))
  .concat([{ k: 'archived', label: 'Archived', test: o => !!o.archived }]);
function dueTag(o) {
  if (o.archived) return `<span class="tag">Archived</span>`;
  if (isDispatched(o)) return `<span class="tag ok">Dispatched</span>`;
  const d = daysFromToday(o.committedDate);
  if (d === null) {
    const r = daysFromToday(o.oaReadinessDate);
    if (r === null) return `<span class="tag">No date</span>`;
    return `<span class="tag ${r < 0 ? 'bad' : r <= 7 ? 'warn' : ''}">OA ready ${r < 0 ? `${-r}d ago` : r === 0 ? 'today' : fmtDate(o.oaReadinessDate)}</span>`;
  }
  if (d < 0) return `<span class="tag bad">${-d}d overdue</span>`;
  if (d === 0) return `<span class="tag bad">Due today</span>`;
  if (d <= 7) return `<span class="tag warn">Due in ${d}d</span>`;
  return `<span class="tag">${d} days left</span>`;
}
function followLabel(s) {
  const d = daysFromToday(s);
  if (d === null) return 'Not set';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} late`;
  return fmtDate(s);
}
function sortOrders(list) {
  const key = o => { const d = daysFromToday(o.committedDate); return d === null ? 99999 : d; };
  if (App.filter === 'done') return list.sort((a, b) => String(b.dispatchDate || '').localeCompare(String(a.dispatchDate || '')));
  if (App.filter === 'follow') return list.sort((a, b) => String(a.followUp).localeCompare(String(b.followUp)) || key(a) - key(b));
  return list.sort((a, b) => (isDispatched(a) - isDispatched(b)) || key(a) - key(b) || (b.updatedAt || 0) - (a.updatedAt || 0));
}
function greeting() {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const name = Store.settings.sender || (Store.user && Store.user.email ? Store.user.email.split('@')[0] : '');
  return part + (name ? ', ' + name : '');
}
function renderList(el) {
  el.innerHTML = `
  <header class="topbar">
    <span class="logo" aria-hidden="true">${ic('app')}</span>
    <div class="brand">SOP-Internal-Tracker<small>${esc(Store.settings.company || 'Machine order follow-up')}</small></div>
    <a class="icon-btn" href="#/settings" aria-label="Settings">${ic('settings')}</a>
  </header>
  ${Store.mode === 'local' ? '<div class="banner">Saved on this device only. Add your Firebase settings in index.js to share orders across devices and with customers.</div>' : ''}
  <main class="wrap wide">
    <div class="hello"><h1>${esc(greeting())}</h1><p>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
    <div class="dash">
      <aside class="dash-side" id="fuPanel"></aside>
      <section class="dash-main">
        <div class="stats" id="stats"></div>
        <div class="toolbar">
          <input class="search" type="search" id="search" placeholder="Search customer, PA, WO, model, city…" value="${esc(App.search)}" autocomplete="off">
          <div class="seg" id="seg" role="tablist"></div>
        </div>
        <div id="list"></div>
      </section>
    </div>
  </main>
  <button class="fab" data-act="new">${ic('plus')} New order</button>`;
  renderCards();
}
const TILES = [
  { k: 'follow', label: 'Follow-ups due', icon: 'alarm', tone: 'amber' },
  { k: 'overdue', label: 'Overdue delivery', icon: 'alert', tone: 'red' },
  { k: 'soon', label: 'Due in 7 days', icon: 'calendar', tone: 'orange' },
  { k: 'pay', label: 'Payment to collect', icon: 'rupee', tone: 'teal' },
  { k: 'da', label: 'Ready for DA', icon: 'truck', tone: 'violet' },
  { k: 'active', label: 'Active orders', icon: 'box', tone: 'indigo' }
];
const SEGS = [{ k: 'active', label: 'Active' }, { k: 'done', label: 'Dispatched' }, { k: 'all', label: 'All' }, { k: 'archived', label: 'Archived' }];
function fuPanelHtml() {
  const live = Store.orders.filter(o => !o.archived && isOpen(o) && isSet(o.followUp));
  const due = live.filter(o => o.followUp <= todayStr()).sort((a, b) => a.followUp.localeCompare(b.followUp) || String(a.customer).localeCompare(String(b.customer)));
  const tomorrow = live.filter(o => o.followUp === addDays(1)).length;
  if (!due.length) {
    return `<div class="fu-panel clear"><div class="fu-head"><span class="fu-ic">${ic('checkCircle')}</span><div><b>No follow-ups due</b><small>${tomorrow ? `${tomorrow} due tomorrow` : 'You are all caught up'}</small></div></div></div>`;
  }
  const late = due.filter(o => o.followUp < todayStr()).length;
  return `<div class="fu-panel">
    <div class="fu-head"><span class="fu-ic ring">${ic('alarm')}</span><div><b>${due.length} follow-up${due.length > 1 ? 's' : ''} due</b><small>${late ? `<span class="late-n">${late} late</span> · ` : ''}${due.length - late} today${tomorrow ? ` · ${tomorrow} tomorrow` : ''}</small></div></div>
    <div class="fu-list">${due.map(o => {
      const d = daysFromToday(o.followUp), st = STEPS[curIdx(o)];
      return `<a class="fu-item ${d < 0 ? 'late' : ''}" href="#/o/${esc(o.id)}">
        <div class="fu-main"><b>${esc(o.customer)}</b><small>${esc(o.nextAction || (st ? st.action : ''))}</small></div>
        <span class="fu-badge">${d < 0 ? `${-d}d late` : 'Today'}</span></a>`;
    }).join('')}</div>
  </div>`;
}
function renderCards() {
  const q = App.search.trim().toLowerCase();
  const base = Store.orders.filter(o => !q || [o.customer, o.contact, o.phone, o.paNumber, o.woNumber, o.serialNumber, o.machineModel, o.city, o.bayNo, o.machineStatus, o.tonnage, o.branch].some(v => String(v || '').toLowerCase().includes(q)));
  const F = k => FILTERS.find(x => x.k === k);
  const cnt = k => base.filter(F(k).test).length;
  const fp = $('#fuPanel'); if (fp) fp.innerHTML = fuPanelHtml();
  const stats = $('#stats');
  if (stats) stats.innerHTML = TILES.map(t => {
    const n = cnt(t.k);
    return `<button class="stat ${t.tone} ${App.filter === t.k && !q ? 'on' : ''} ${n ? '' : 'zero'} ${t.k === 'follow' && n ? 'alert' : ''}" data-act="filter" data-k="${t.k}">
      <span class="ic" aria-hidden="true">${ic(t.icon)}</span><b>${n}</b><span class="t">${t.label}</span></button>`;
  }).join('');
  const seg = $('#seg');
  if (seg) seg.innerHTML = SEGS.map(x => `<button class="${App.filter === x.k && !q ? 'on' : ''}" data-act="filter" data-k="${x.k}">${x.label} <b>${cnt(x.k)}</b></button>`).join('');
  if (seg) { const on = seg.querySelector('.on'); seg.scrollLeft = on ? Math.max(0, on.offsetLeft - 8) : 0; }
  const f = F(App.filter) || FILTERS[0];
  // While searching, look through every order (any status), not just the selected filter.
  const list = sortOrders(q ? base.slice() : base.filter(f.test));
  const el = $('#list'); if (!el) return;
  const tile = TILES.find(t => t.k === f.k), segx = SEGS.find(x => x.k === f.k);
  const title = q ? `Search results for “${esc(App.search.trim())}”` : (tile ? tile.label : segx ? segx.label + ' orders' : f.label);
  const head = `<div class="list-head"><h2>${title}</h2><span>${list.length} order${list.length === 1 ? '' : 's'}</span></div>`;
  if (!Store.orders.length) { el.innerHTML = `<div class="empty"><span class="empty-ic">${ic('box')}</span><b>No orders yet</b>Tap “New order” when a customer inquiry comes in.<br><br><button class="btn" data-act="loadSamples">${ic('flask')} Load sample orders to try it out</button></div>`; return; }
  if (!list.length) { el.innerHTML = head + `<div class="empty"><span class="empty-ic">${ic(q ? 'search' : 'inbox')}</span><b>Nothing here</b>${q ? 'No match for your search.' : 'No orders in this list right now.'}</div>`; return; }
  el.innerHTML = head + `<div class="list">${list.map(card).join('')}</div>`;
}
function card(o) {
  const i = curIdx(o), st = STEPS[i], m = money(o), disp = isDispatched(o), cur = curIdx(o);
  const payDue = !disp && o.done && o.done.pa && (o.done.advance ? m.dueNow : m.advancePending);
  const fd = isOpen(o) && !o.archived && isSet(o.followUp) ? daysFromToday(o.followUp) : null;
  const fu = fd === null ? '' : fd < 0 ? 'fu-late' : fd === 0 ? 'fu-today' : '';
  const dd = daysFromToday(o.committedDate);
  const tone = o.archived ? 'mute' : disp ? 'ok' : dd !== null && dd < 0 ? 'bad' : dd !== null && dd <= 7 ? 'warn' : 'pri';
  const action = esc(o.nextAction || (st ? st.action : ''));
  return `<a class="card tone-${tone} ${fu}" href="#/o/${esc(o.id)}">
    ${fu ? `<div class="fu-strip"><span class="pdot"></span><b>${fd < 0 ? `Follow-up ${-fd} day${fd < -1 ? 's' : ''} late` : 'Follow up today'}</b><span class="fu-act">${action}</span></div>` : ''}
    <div class="card-body">
      <div class="row"><strong class="name">${esc(o.customer)}</strong>${dueTag(o)}</div>
      <div class="muted">${o.sample ? `<span class="sample-tag">${ic('flask')}Sample</span> ` : ''}${esc(o.machineModel || '—')}${o.paNumber ? ' · PA ' + esc(o.paNumber) : ''}${o.woNumber ? ' · WO ' + esc(o.woNumber) : ''}</div>
      <div class="segs" aria-label="${doneCount(o)} of ${STEPS.length} steps done">${STEPS.map((s, j) => `<i class="${o.done && o.done[s.key] ? 'd' : j === cur ? 'c' : ''}"></i>`).join('')}</div>
      <div class="row small"><span>${disp ? ic('checkCircle') + ' Dispatched ' + fmtDate(o.dispatchDate) : `Step ${i + 1}/${STEPS.length} · <b>${st.title}</b>`}</span>${payDue ? `<span class="money-due">${inr(payDue)} ${o.done.advance ? 'before dispatch' : 'advance due'}</span>` : ''}</div>
      ${!disp && isSet(o.machineStatus) ? `<div class="mstatus"><b>Shop floor:</b> ${esc(o.machineStatus)}${o.bayNo ? ` <span class="bay">Bay ${esc(o.bayNo)}</span>` : ''}</div>` : ''}
      ${disp && !(o.done && o.done.acc) ? `<div class="mstatus warn">${ic('alert')} Robot / accessories still pending${o.robotStatus ? ': ' + esc(o.robotStatus) : ''}</div>` : ''}
      ${!disp && !fu ? `<div class="next">${ic('arrowRight')} ${action}</div>` : ''}
      ${!disp && fd !== null && fd > 0 ? `<div class="follow">${ic('alarm')} Follow up ${fd === 1 ? 'tomorrow' : 'on ' + fmtDate(o.followUp)}</div>` : ''}
    </div>
  </a>`;
}

/* ---------------- Order detail ---------------- */
function renderOrder(el) {
  const o = Store.get(App.route.id);
  if (!o) {
    el.innerHTML = `<header class="topbar"><a class="icon-btn" href="#/" aria-label="Back">${ic('back')}</a><div class="brand">Order</div></header>
      <main class="wrap"><div class="empty"><b>Order not found</b>It may have been deleted.<br><br><a class="btn" href="#/">Back to orders</a></div></main>`;
    return;
  }
  if (App.selFor !== o.id) { App.selFor = o.id; App.sel = Math.min(curIdx(o), STEPS.length - 1); }
  const y = window.scrollY;
  el.innerHTML = `
  <header class="topbar">
    <a class="icon-btn" href="#/" aria-label="Back to orders">${ic('back')}</a>
    <div class="brand"><span>${esc(o.customer)}</span><small>${esc(o.machineModel || '')}${o.paNumber ? ' · PA ' + esc(o.paNumber) : ''}</small></div>
    <button class="icon-btn" data-act="more" aria-label="More options">${ic('more')}</button>
  </header>
  <main class="wrap wide">
    ${o.archived ? `<div class="note archived">${ic('archive')} This order is archived (${fmtDT(o.archivedAt)}). All data and history are kept. <button class="link" data-act="restore">Restore</button></div>` : ''}
    <div class="detail">
    <aside class="side">
    <section class="summary" id="summary">${summaryHtml(o)}</section>
    <div class="quick">
      ${o.phone ? `<a class="btn sm" href="tel:${esc(o.phone)}">${ic('phone')} Call</a><a class="btn sm" target="_blank" rel="noopener" href="${waLink(o.phone, '')}">${ic('chat')} WhatsApp</a>` : ''}
      <button class="btn sm" data-act="share">${ic('link')} Customer link</button>
      <button class="btn sm" data-act="editCustomer">${ic('edit')} Customer</button>
    </div>
    <section class="followup ${fuClass(o)}" id="followup">${followupHtml(o)}</section>
    </aside>
    <div class="main">
    <nav class="stepper" id="stepper" aria-label="Steps">${stepperHtml(o)}</nav>
    <section class="panel" id="step">${stepHtml(o)}</section>
    </div>
    ${o.excel ? excelPanelHtml(o) : ''}
    <details class="history" id="history" ${App.histOpen ? 'open' : ''}><summary>Full history (<span id="histN">${(o.log || []).length}</span>)</summary><div id="histBody">${historyPanelHtml(o)}</div></details>
    </div>
  </main>`;
  window.scrollTo(0, y);
  centerPill();
}
function centerPill() {
  const sp = $('#stepper'), p = sp && sp.querySelector('.pill.sel');
  if (p) sp.scrollLeft = p.offsetLeft - sp.clientWidth / 2 + p.clientWidth / 2;
}
function summaryHtml(o) {
  const m = money(o);
  const dueLabel = o.done && o.done.pa && !o.done.advance ? 'Advance pending' : 'Due before dispatch';
  const dueVal = o.done && o.done.pa && !o.done.advance ? m.advancePending : m.dueNow;
  return `
    <div><span class="lbl">Delivery</span><b>${fmtDate(o.committedDate)}</b>${dueTag(o)}</div>
    <div><span class="lbl">Received</span><b>${inr(m.received)}</b><small>of ${inr(m.total)}</small></div>
    <div><span class="lbl">${dueLabel}</span><b class="${dueVal > 0 ? 'warn-text' : 'ok-text'}">${inr(dueVal)}</b></div>`;
}
function excelPanelHtml(o) {
  const x = o.excel, notes = o.importNotes || [];
  return `<details class="history excel-panel">
    <summary>${ic('archive')} Original Excel data (${esc(x.file)})${notes.length ? ` <span class="tag warn">${notes.length} note${notes.length > 1 ? 's' : ''}</span>` : ''}</summary>
    ${notes.length ? `<ul class="xl-notes">${notes.map(n => `<li>${ic('alert')} ${esc(n)}</li>`).join('')}</ul>` : ''}
    ${x.sheets.map(sh => `<div class="xl-sheet"><div class="section-title">${esc(sh.sheet)} · row ${sh.row}</div>
      <table class="xl-table">${Object.entries(sh.cells).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table></div>`).join('')}
  </details>`;
}
function historyPanelHtml(o) {
  const log = o.log || [];
  const f = App.histFilter || 'all';
  const opts = [{ k: 'all', label: 'All' }, { k: 'general', label: 'General' }]
    .concat(STEPS.filter(s => log.some(l => l.step === s.key)).map(s => ({ k: s.key, label: s.title })));
  const list = f === 'all' ? log : f === 'general' ? log.filter(l => !l.step) : log.filter(l => l.step === f);
  return `<div class="chips">${opts.map(x => `<button class="chip ${f === x.k ? 'on' : ''}" data-act="histFilter" data-k="${x.k}">${esc(x.label)}</button>`).join('')}</div>${histListHtml(list)}`;
}
function openHistory(o, title, entries) {
  openModal(title, histListHtml(entries));
}
function fuClass(o) {
  if (isDispatched(o) || o.archived || !isSet(o.followUp)) return '';
  const d = daysFromToday(o.followUp);
  return d < 0 ? 'late' : d === 0 ? 'today' : '';
}
function paintFollowup(o) { const f = $('#followup'); if (f) { f.className = 'followup ' + fuClass(o); f.innerHTML = followupHtml(o); } }
function followupHtml(o) {
  if (isDispatched(o)) return `<div class="top"><span class="lbl">Follow-up</span><span class="ok-text"><b>${ic('checkCircle')} Order dispatched</b></span></div>`;
  const d = daysFromToday(o.followUp);
  const cls = d === null ? '' : d < 0 ? 'late' : d === 0 ? 'today' : '';
  const st = STEPS[curIdx(o)];
  const alert = cls === 'late' ? `<div class="fu-alert"><span class="pdot"></span>Follow-up ${-d} day${d < -1 ? 's' : ''} late – do it now</div>`
    : cls === 'today' ? `<div class="fu-alert"><span class="pdot"></span>Follow up today</div>` : '';
  return `${alert}
    <div class="top"><span class="lbl">Next follow-up ${histBtn(o, 'f:followUp')} ${histBtn(o, 'f:nextAction')}</span><span class="when ${cls}">${isSet(o.followUp) ? followLabel(o.followUp) : 'Not set'}</span></div>
    <input type="text" data-field="nextAction" value="${esc(o.nextAction || '')}" placeholder="${esc(st ? st.action : 'Next action')}" aria-label="Next action">
    <div class="quick">
      <button class="btn sm" data-act="fu" data-d="0">Today</button>
      <button class="btn sm" data-act="fu" data-d="1">Tomorrow</button>
      <button class="btn sm" data-act="fu" data-d="3">+3 days</button>
      <button class="btn sm" data-act="fu" data-d="7">+1 week</button>
      <input type="date" data-field="followUp" value="${esc(o.followUp || '')}" aria-label="Follow-up date">
    </div>`;
}
function stepperHtml(o) {
  const cur = curIdx(o);
  return STEPS.map((s, i) => {
    const done = o.done && o.done[s.key];
    return `<button class="pill ${done ? 'done' : ''} ${i === cur ? 'cur' : ''} ${i === App.sel ? 'sel' : ''}" data-act="step" data-i="${i}" aria-current="${i === App.sel}"><span class="n">${done ? ic('check') : i + 1}</span>${s.title}</button>`;
  }).join('');
}
function fieldHtml(f, o) {
  const v = o[f.k] ?? '', star = required(f, o) ? ' <i>*</i>' : '';
  let input;
  if (f.type === 'textarea') input = `<textarea data-field="${f.k}" rows="2">${esc(v)}</textarea>`;
  else if (f.type === 'select') input = `<select data-field="${f.k}"><option value="">Select…</option>${f.opts.map(x => `<option value="${esc(x)}" ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  else input = `<input type="${f.type}" data-field="${f.k}" value="${esc(v)}" ${f.type === 'number' ? 'inputmode="decimal" min="0" step="any"' : ''}>`;
  return `<label class="field"><span>${esc(f.label)}${star}${histBtn(o, 'f:' + f.k)}</span>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
}
function stepHtml(o) {
  const i = App.sel, st = STEPS[i];
  const fields = (st.fields || []).filter(f => visible(f, o));
  const checks = (st.checks || []).filter(c => visible(c, o));
  return `
    <div class="step-head">
      <span class="muted small">Step ${i + 1} of ${STEPS.length}</span>
      <h2>${st.title} <button type="button" class="hist-btn" data-act="stepHist" aria-label="Step history">${ic('history')} <span id="stepHistN">${histFor(o, l => l.step === st.key).length}</span></button></h2>
      <p class="help">${st.help}</p>
      ${st.parallel ? '<span class="parallel">Runs alongside Manufacturing</span>' : ''}
    </div>
    ${fields.length ? `<div class="${fields.length > 2 ? 'two' : ''}">${fields.map(f => fieldHtml(f, o)).join('')}</div>` : ''}
    ${st.key === 'acc' && accNotNeeded(o) ? '<p class="muted small">No robot or accessories needed for this order. Complete this step to move on.</p>' : ''}
    ${st.payments ? paymentsHtml(o, st.key) : ''}
    ${checks.length ? `<div class="checks">${checks.map(c => `<label class="check"><input type="checkbox" data-check="${c.k}" ${o.checks && o.checks[c.k] ? 'checked' : ''}><span>${esc(c.label)}${required(c, o) ? '' : ' <em>(optional)</em>'}</span>${histBtn(o, 'c:' + c.k)}</label>`).join('')}</div>` : ''}
    <div class="msgs"><h3>Ready-made messages</h3><div class="msg-list">${st.templates.map(t => `<button class="msg" data-act="tpl" data-t="${t}"><span>${ic('mail')} ${TEMPLATES[t].name}</span><small>To: ${TEAMS[TEMPLATES[t].to]}</small></button>`).join('')}</div></div>
    <div id="stepStatus">${statusHtml(o)}</div>`;
}
function paymentsHtml(o, key) {
  const m = money(o), pays = o.payments || [];
  const pendLabel = key === 'advance' ? 'Advance pending' : 'Due before dispatch';
  const pendVal = key === 'advance' ? m.advancePending : m.dueNow;
  return `<div class="pay">
    <div class="pay-sum" id="paySum">
      <div><span class="lbl">Order value</span><b>${inr(m.total)}</b></div>
      <div><span class="lbl">Received</span><b class="ok-text">${inr(m.received)}</b></div>
      <div><span class="lbl">${pendLabel}</span><b class="${pendVal > 0 ? 'warn-text' : ''}">${inr(pendVal)}</b></div>
      <div><span class="lbl">Total outstanding</span><b>${inr(m.outstanding)}</b></div>
    </div>
    ${!isSet(o.totalAmount) ? '<p class="note">Enter the amounts in step 2 (Price & PA) first.</p>' : ''}
    ${pays.map(p => `<div class="pay-row">
      <div class="info"><b>${inr(p.amount)}</b> · ${esc(p.type)}<small>${fmtDate(p.date)} · ${esc(p.mode || '')}${p.receiptNo ? ' · Receipt ' + esc(p.receiptNo) : ''}</small></div>
      <label class="mini-check"><input type="checkbox" data-pshared="${esc(p.id)}" ${p.shared ? 'checked' : ''}>Receipt sent</label>
      <button class="icon-btn sm" data-act="editPay" data-id="${esc(p.id)}" aria-label="Edit payment">${ic('edit')}</button>
    </div>`).join('')}
    <button class="btn block" data-act="addPay" style="margin-top:10px">${ic('plus')} Record payment received</button>
  </div>`;
}
function statusHtml(o) {
  const i = App.sel, st = STEPS[i], done = o.done && o.done[st.key];
  const autoHtml = (st.auto || []).length ? `<ul class="auto">${st.auto.map(a => `<li class="${AUTO[a].ok(o) ? 'ok' : 'no'}">${ic(AUTO[a].ok(o) ? 'check' : 'x')} ${esc(AUTO[a].label(o))}</li>`).join('')}</ul>` : '';
  if (done) {
    const cur = curIdx(o);
    return `${autoHtml}<div class="done-box"><span>${ic('checkCircle')} Completed ${fmtDT(done)}</span><button class="link" data-act="undo">Undo</button></div>
      ${cur < STEPS.length ? `<button class="btn primary block" data-act="goto" data-i="${cur}">Go to next: ${STEPS[cur].title} ${ic('arrowRight')}</button>` : `<div class="all-done">${ic('checkCircle')} All steps done – order dispatched</div>`}`;
  }
  const miss = missing(o, st);
  const nextI = STEPS.findIndex((s, j) => j !== i && !(o.done && o.done[s.key]));
  const label = st.key === 'dispatch' ? `${ic('truck')} Mark as dispatched` : `Complete step${nextI !== -1 ? ' ' + ic('arrowRight') + ' ' + STEPS[nextI].title : ''}`;
  return `${autoHtml}
    ${miss.length ? `<div class="todo"><b>To finish this step:</b><ul>${miss.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${st.key === 'dispatch' && miss.length ? `<p class="hold">${ic('ban')} Hold the DA until everything above is done.</p>` : ''}
    <button class="btn primary block" data-act="complete" ${miss.length ? 'disabled' : ''}>${label}</button>`;
}
function refreshParts(o) {
  const s = $('#summary'); if (s) s.innerHTML = summaryHtml(o);
  const sp = $('#stepper'); if (sp) { const x = sp.scrollLeft; sp.innerHTML = stepperHtml(o); sp.scrollLeft = x; }
  const ss = $('#stepStatus'); if (ss) ss.innerHTML = statusHtml(o);
  document.querySelectorAll('#app .hist-btn[data-item]').forEach(b => {
    const n = histCount(o, b.dataset.item); b.hidden = !n; b.innerHTML = ic('history') + ' ' + n;
  });
  const sh = $('#stepHistN'); if (sh) sh.textContent = histFor(o, l => l.step === stepKeyNow()).length;
  const hn = $('#histN'); if (hn) hn.textContent = (o.log || []).length;
  const hb = $('#histBody'); if (hb) hb.innerHTML = historyPanelHtml(o);
  const ps = $('#paySum'); if (ps) { const tmp = document.createElement('div'); tmp.innerHTML = paymentsHtml(o, STEPS[App.sel].key); ps.innerHTML = tmp.querySelector('#paySum').innerHTML; }
}
const curOrder = () => (App.route.name === 'order' ? Store.get(App.route.id) : null);

/* ---------------- Modals ---------------- */
function openModal(title, body, onMount) {
  closeModal();
  const w = document.createElement('div');
  w.className = 'modal-wrap';
  w.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn sm" data-act="close" aria-label="Close">${ic('close')}</button></div>${body}</div>`;
  w.addEventListener('click', e => { if (e.target === w) closeModal(); });
  document.body.appendChild(w); document.body.classList.add('noscroll');
  if (onMount) onMount(w);
}
function closeModal() { const m = $('.modal-wrap'); if (m) m.remove(); document.body.classList.remove('noscroll'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function customerForm(o) {
  o = o || {};
  const f = (k, label, type = 'text', extra = '') => `<label class="field"><span>${label}</span><input type="${type}" name="${k}" value="${esc(o[k] || '')}" ${extra}></label>`;
  return `<form id="mform">
    ${f('customer', 'Customer / company name <i>*</i>', 'text', 'required autocomplete="organization"')}
    <div class="two">
      ${f('contact', 'Contact person')}
      ${f('phone', 'Mobile number', 'tel', 'inputmode="tel" autocomplete="tel"')}
      ${f('email', 'Email', 'email', 'autocomplete="email"')}
      ${f('city', 'City')}
    </div>
    ${f('machineModel', 'Machine model <i>*</i>', 'text', 'required')}
    <button class="btn primary block" type="submit">${o.id ? 'Save' : 'Create order'}</button>
  </form>`;
}
function readForm(form) { const d = {}; new FormData(form).forEach((v, k) => { d[k] = String(v).trim(); }); return d; }

function openNewOrder() {
  openModal('New order', customerForm(), w => {
    $('#mform', w).addEventListener('submit', async e => {
      e.preventDefault();
      const d = readForm(e.target);
      if (!d.customer || !d.machineModel) return toast('Please fill customer name and machine model');
      const o = Object.assign(d, {
        id: uid(16), token: uid(24), createdAt: Date.now(), done: {}, checks: {}, payments: [],
        followUp: todayStr(), nextAction: STEPS[0].action, log: []
      });
      addLog(o, `Order created: ${o.customer} · ${o.machineModel}${o.phone ? ' · ' + o.phone : ''}`, { item: 'order' });
      closeModal();
      App.selFor = null;
      await Store.saveOrder(o);
      location.hash = '#/o/' + o.id;
      toast('Order created – start with step 1');
    });
  });
}
function openEditCustomer(o) {
  openModal('Customer details', customerForm(o), w => {
    $('#mform', w).addEventListener('submit', e => {
      e.preventDefault();
      const d = readForm(e.target);
      if (!d.customer || !d.machineModel) return toast('Please fill customer name and machine model');
      const labels = { customer: 'Customer name', contact: 'Contact person', phone: 'Mobile number', email: 'Email', city: 'City', machineModel: 'Machine model' };
      let changed = 0;
      Object.keys(labels).forEach(k => {
        if ((o[k] || '') !== (d[k] || '')) { logChange(o, k, labels[k], o[k], d[k], 'text'); changed++; }
        o[k] = d[k];
      });
      if (!changed) { closeModal(); return; }
      closeModal(); Store.saveOrder(o); render(); toast('Saved');
    });
  });
}
function openPayment(o, payId) {
  const p = (o.payments || []).find(x => x.id === payId) || { type: (o.done && o.done.advance) ? 'Balance' : 'Advance', date: todayStr(), mode: PAY_MODES[0] };
  const sel = (name, opts, v) => `<select name="${name}">${opts.map(x => `<option value="${esc(x)}" ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  openModal(payId ? 'Edit payment' : 'Record payment', `<form id="mform">
    <div class="two">
      <label class="field"><span>Payment type</span>${sel('type', PAY_TYPES, p.type)}</label>
      <label class="field"><span>Amount received (₹) <i>*</i></span><input type="number" name="amount" inputmode="decimal" min="0" step="any" value="${esc(p.amount ?? '')}" required></label>
      <label class="field"><span>Date received <i>*</i></span><input type="date" name="date" value="${esc(p.date || '')}" required></label>
      <label class="field"><span>Mode</span>${sel('mode', PAY_MODES, p.mode)}</label>
    </div>
    <label class="field"><span>Receipt number</span><input type="text" name="receiptNo" value="${esc(p.receiptNo || '')}" placeholder="Add when Accounts issues it"></label>
    <label class="check" style="margin-bottom:12px"><input type="checkbox" name="shared" ${p.shared ? 'checked' : ''}><span>Receipt sent to customer</span></label>
    <div class="actions ${payId ? 'two-col' : ''}" style="grid-template-columns:${payId ? '1fr 2fr' : '1fr'}">
      ${payId ? '<button type="button" class="btn danger" data-act="delPay">Delete</button>' : ''}
      <button class="btn primary" type="submit">Save payment</button>
    </div>
  </form>
  ${payId ? `<div class="section-title">History of this payment</div>${histListHtml(histFor(o, l => l.item === 'p:' + payId))}` : ''}`, w => {
    const form = $('#mform', w);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const d = readForm(form);
      if (num(d.amount) <= 0 || !d.date) return toast('Enter the amount and date');
      const rec = { id: p.id || uid(10), type: d.type, amount: num(d.amount), date: d.date, mode: d.mode, receiptNo: d.receiptNo, shared: form.shared.checked };
      o.payments = o.payments || [];
      const i = o.payments.findIndex(x => x.id === rec.id);
      if (i === -1) o.payments.push(rec); else o.payments[i] = rec;
      o.payments.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const tag = { item: 'p:' + rec.id, step: stepKeyNow() };
      if (i === -1) {
        addLog(o, `Payment recorded: ${inr(rec.amount)} · ${rec.type} · ${fmtDate(rec.date)} · ${rec.mode}${rec.receiptNo ? ' · Receipt ' + rec.receiptNo : ''}${rec.shared ? ' · receipt sent' : ''}`, tag);
      } else {
        const names = { type: 'type', amount: 'amount', date: 'date', mode: 'mode', receiptNo: 'receipt no.', shared: 'receipt sent' };
        const diffs = Object.keys(names).filter(k => String(p[k] ?? '') !== String(rec[k] ?? ''))
          .map(k => `${names[k]} ${showVal(k, p[k], k === 'date' ? 'date' : '')} → ${showVal(k, rec[k], k === 'date' ? 'date' : '')}`);
        if (!diffs.length) { closeModal(); return; }
        addLog(o, `Payment ${inr(p.amount)} changed: ${diffs.join('; ')}`, tag);
      }
      closeModal(); Store.saveOrder(o); render();
      toast(i === -1 ? 'Payment saved – ask Accounts for the receipt' : 'Payment updated');
    });
    const del = w.querySelector('[data-act="delPay"]');
    if (del) del.addEventListener('click', e => {
      e.stopPropagation();
      if (!confirm('Delete this payment?')) return;
      o.payments = o.payments.filter(x => x.id !== p.id);
      addLog(o, `Payment deleted: ${inr(p.amount)} · ${p.type} · ${fmtDate(p.date)}${p.receiptNo ? ' · Receipt ' + p.receiptNo : ''}`, { item: 'p:' + p.id, step: stepKeyNow() });
      closeModal(); Store.saveOrder(o); render();
    });
  });
}
function openTemplate(o, key) {
  const t = TEMPLATES[key], c = ctx(o);
  const toAddr = t.to === 'customer' ? (o.email || '') : (Store.settings.emails[t.to] || '');
  const ccAddr = t.cc ? (Store.settings.emails[t.cc] || '') : '';
  const subject = fill(t.subject, c), body = fill(t.body, c);
  const hasPhone = t.to === 'customer' && isSet(o.phone);
  openModal(t.name, `
    <p class="muted small" style="margin-top:-6px">To: ${TEAMS[t.to]}${t.cc ? ' · CC: ' + TEAMS[t.cc] : ''} — you can edit before sending.</p>
    <label class="field"><span>Email to</span><input type="email" id="tTo" value="${esc(toAddr)}" placeholder="${t.to === 'customer' ? 'Customer email' : 'Add team email in Settings'}"></label>
    <label class="field"><span>Subject</span><input type="text" id="tSub" value="${esc(subject)}"></label>
    <label class="field"><span>Message</span><textarea id="tBody" class="body">${esc(body)}</textarea></label>
    <div class="actions">
      <button class="btn wa" data-act="tSend" data-via="wa">WhatsApp</button>
      <button class="btn primary" data-act="tSend" data-via="mail">Email</button>
      <button class="btn" data-act="tSend" data-via="copy">Copy</button>
    </div>`, w => {
    w.addEventListener('click', async e => {
      const b = e.target.closest('[data-act="tSend"]'); if (!b) return;
      const to = $('#tTo', w).value.trim(), sub = $('#tSub', w).value, txt = $('#tBody', w).value;
      const via = b.dataset.via;
      if (via === 'copy') { await copyText(txt) ? toast('Message copied') : toast('Copy failed – select and copy manually'); }
      else if (via === 'mail') {
        const q = [`subject=${encodeURIComponent(sub)}`, `body=${encodeURIComponent(txt)}`];
        if (ccAddr) q.unshift(`cc=${encodeURIComponent(ccAddr)}`);
        window.location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, '@').replace(/%2C/gi, ',')}?${q.join('&')}`;
      } else {
        const url = hasPhone ? waLink(o.phone, txt) : `https://wa.me/?text=${encodeURIComponent(txt)}`;
        window.open(url, '_blank', 'noopener');
      }
      addLog(o, `Message "${t.name}" ${via === 'copy' ? 'copied' : 'sent by ' + (via === 'wa' ? 'WhatsApp' : 'Email')} → ${TEAMS[t.to]}${via === 'mail' && to ? ' (' + to + ')' : ''}${via === 'wa' && hasPhone ? ' (' + o.phone + ')' : ''}`, { item: 't:' + key, step: STEPS.find(s => s.templates.includes(key)).key });
      Store.saveOrder(o);
    });
  });
}
function openShare(o) {
  const link = trackLink(o);
  const msg = `Dear ${o.contact || o.customer},\n\nYou can check the live status of your ${o.machineModel || 'order'} and any pending items here:\n${link}\n\nRegards,\n${Store.settings.sender || ''}\n${Store.settings.company || ''}`.trim();
  openModal('Customer tracking link', `
    <p class="muted small" style="margin-top:-4px">The customer sees progress, delivery date and pending payments – not your internal notes.</p>
    <div class="linkbox">${esc(link)}</div>
    ${Store.mode === 'local' ? '<p class="note">This device-only mode can’t show the page on the customer’s phone. Connect Firebase and host the files first.</p>' : ''}
    <div class="actions">
      <button class="btn wa" data-act="shWa">WhatsApp</button>
      <button class="btn" data-act="shCopy">Copy</button>
      <a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Open</a>
    </div>`, w => {
    w.addEventListener('click', async e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'shCopy') { await copyText(link) ? toast('Link copied') : toast('Copy failed'); }
      if (b.dataset.act === 'shWa') { window.open(o.phone ? waLink(o.phone, msg) : `https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'); addLog(o, 'Customer tracking link sent on WhatsApp', { item: 'share' }); Store.saveOrder(o); }
    });
  });
}
function openMore(o) {
  openModal('Order options', `<div class="menu">
    <button class="btn block" data-act="editCustomer">${ic('edit')} Edit customer details</button>
    <button class="btn block" data-act="share">${ic('link')} Customer tracking link</button>
    <button class="btn block" data-act="histAll">${ic('history')} Full history</button>
    ${o.archived
      ? `<button class="btn block" data-act="restore">${ic('undo')} Restore order</button>
         <button class="btn block danger" data-act="delOrder">${ic('trash')} Delete permanently (history too)</button>`
      : `<button class="btn block danger" data-act="archive">${ic('archive')} Archive order</button>
         <p class="muted small" style="margin:0">Archived orders keep all data and history and can be restored any time.</p>`}
  </div>`);
}

/* ---------------- Settings ---------------- */
function renderSettings(el) {
  const s = Store.settings;
  const f = (k, label, type = 'text', val, hint) => `<label class="field"><span>${label}</span><input type="${type}" name="${k}" value="${esc(val || '')}">${hint ? `<small>${hint}</small>` : ''}</label>`;
  el.innerHTML = `
  <header class="topbar"><a class="icon-btn" href="#/" aria-label="Back">${ic('back')}</a><div class="brand">Settings<small>${Store.mode === 'local' ? 'This device only' : 'Shared via Firebase' + (Store.user ? ' · ' + esc(Store.user.email) : '')}</small></div></header>
  <main class="wrap">
    <form id="sform" class="panel">
      <div class="section-title" style="margin-top:0">Your details (used in messages)</div>
      <div class="two">
        ${f('company', 'Company name', 'text', s.company)}
        ${f('sender', 'Your name', 'text', s.sender)}
      </div>
      ${f('senderPhone', 'Phone shown to customers', 'tel', s.senderPhone)}
      <div class="section-title">Team emails</div>
      <div class="two">
        ${Object.keys(DEFAULT_SETTINGS.emails).map(k => f('em_' + k, TEAMS[k], 'email', s.emails[k])).join('')}
      </div>
      <div class="section-title">Customer link</div>
      ${f('trackBase', 'Public web address of this app (optional)', 'url', s.trackBase, 'e.g. https://orders.yourcompany.com/ – leave blank to use the current address.')}
      <button class="btn primary block" type="submit">Save settings</button>
    </form>
    <div class="panel">
      <div class="section-title" style="margin-top:0">Data</div>
      <button class="btn block" data-act="export">${ic('download')} Download backup (JSON)</button>
      <div class="section-title">Testing</div>
      <button class="btn block" data-act="loadSamples">${ic('flask')} Load 8 sample orders</button>
      <button class="btn block" style="margin-top:8px" data-act="removeSamples">Remove sample orders</button>
      ${Store.mode === 'firebase' ? '<button class="btn block danger" style="margin-top:8px" data-act="logout">Sign out</button>' : ''}
    </div>
  </main>`;
  $('#sform').addEventListener('submit', async e => {
    e.preventDefault();
    const d = readForm(e.target);
    const ns = { company: d.company, sender: d.sender, senderPhone: d.senderPhone, trackBase: d.trackBase, emails: {} };
    Object.keys(DEFAULT_SETTINGS.emails).forEach(k => { ns.emails[k] = d['em_' + k]; });
    try { await Store.saveSettings(ns); toast('Settings saved'); } catch (err) { toast('Not saved: ' + err.message); }
  });
}

/* ---------------- Login (Firebase mode) ---------------- */
function renderLogin(el) {
  el.innerHTML = `<div class="auth-bg"><div class="auth"><form class="panel" id="lform">
    <span class="logo big" aria-hidden="true">${ic('app')}</span>
    <h1>SOP-Internal-Tracker</h1><p class="muted" style="margin:0 0 18px">Sign in with the email and password given by your admin.</p>
    <label class="field"><span>Email</span><input type="email" name="email" autocomplete="username" required></label>
    <label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
    <div class="err" id="lerr"></div>
    <button class="btn primary block" type="submit">Sign in</button>
  </form></div></div>`;
  $('#lform').addEventListener('submit', async e => {
    e.preventDefault();
    const d = readForm(e.target), btn = e.target.querySelector('button');
    btn.disabled = true; $('#lerr').textContent = '';
    try { await Store.auth.signInWithEmailAndPassword(d.email, d.password); }
    catch (err) {
      $('#lerr').textContent = /invalid|wrong|user-not-found|credential/i.test(err.code || err.message) ? 'Wrong email or password.' : err.message;
      btn.disabled = false;
    }
  });
}

/* ---------------- Customer tracking page ---------------- */
async function renderTrack(token) {
  const el = $('#app');
  el.innerHTML = '<div class="loading">Loading your order…</div>';
  let t = null;
  try { t = await Store.getTracking(token); } catch (e) { t = null; }
  if (!t) {
    el.innerHTML = `<main class="wrap"><div class="empty" style="padding-top:25vh"><b>Order not found</b>Please check the link or contact us.</div></main>`;
    return;
  }
  document.title = `${t.model || 'Order'} – status`;
  const done = t.steps.filter(s => s.state === 'done').length;
  const pending = [
    ...t.pendingYou.map(x => `<li class="you">From you: ${esc(x)}</li>`),
    ...t.pendingUs.map(x => `<li class="us">From us: ${esc(x)}</li>`)
  ];
  el.innerHTML = `
  <header class="topbar"><div class="brand">${esc(t.company || 'Order status')}<small>Order tracking</small></div><button class="icon-btn" data-act="reload" aria-label="Refresh">${ic('refresh')}</button></header>
  <main class="wrap">
    <section class="hero">
      <span class="lbl">${esc(t.customer)}</span>
      <h1>${esc(t.status)}</h1>
      <p>${esc(t.model)}${t.pa ? ' · PA ' + esc(t.pa) : ''}</p>
      <div class="hero-grid">
        <div><span>Expected delivery</span><b>${fmtDate(t.committedDate)}</b></div>
        <div><span>Progress</span><b>${done} of ${t.steps.length} steps</b></div>
      </div>
    </section>
    <section class="panel"><h3>What’s pending</h3><ul class="pend">${pending.length ? pending.join('') : '<li class="clear">Nothing pending – thank you!</li>'}</ul></section>
    <section class="panel"><h3>Order progress</h3><ol class="vsteps">${t.steps.map(s => `<li class="${s.state}"><span class="dot"></span><div><b>${esc(s.label)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}${s.state === 'current' ? '<small>In progress</small>' : ''}</div></li>`).join('')}</ol></section>
    ${t.total ? `<section class="panel"><h3>Payments</h3>
      <div class="pay-sum">
        <div><span class="lbl">Order value</span><b>${inr(t.total)}</b></div>
        <div><span class="lbl">Paid</span><b class="ok-text">${inr(t.received)}</b></div>
        <div><span class="lbl">Due before dispatch</span><b class="${t.dueNow > 0 ? 'warn-text' : ''}">${inr(t.dueNow)}</b></div>
        <div><span class="lbl">Total balance</span><b>${inr(t.outstanding)}</b></div>
      </div>
      ${t.payments.map(p => `<div class="pay-row"><div class="info"><b>${inr(p.amount)}</b> · ${esc(p.type)}<small>${fmtDate(p.date)}${p.receiptNo ? ' · Receipt ' + esc(p.receiptNo) : ''}</small></div></div>`).join('')}
    </section>` : ''}
    ${t.contactPhone ? `<section class="panel"><h3>Questions?</h3><p class="muted" style="margin-top:0">Contact ${esc(t.contactName || 'us')}</p>
      <div class="actions" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <a class="btn" href="tel:${esc(t.contactPhone)}">${ic('phone')} Call</a>
        <a class="btn wa" target="_blank" rel="noopener" href="${waLink(t.contactPhone, `Hi, I have a question about my order ${t.pa ? '(PA ' + t.pa + ')' : ''}`)}">${ic('chat')} WhatsApp</a>
      </div></section>` : ''}
    <p class="muted center small">Last updated ${new Date(t.updatedAt).toLocaleString('en-IN')}</p>
  </main>`;
}

/* ---------------- Sample orders (for testing the overview) ---------------- */
function makeSamples() {
  const day = 86400000, now = Date.now();
  const mk = (b, doneKeys, pays, extra) => {
    const o = Object.assign({
      id: uid(16), token: uid(24), sample: true, createdAt: now - 30 * day, done: {}, checks: {}, payments: [], log: [],
      specs: 'Standard', leadTimeNote: 'Manufacture – 45 days', robotType: 'None', adapterPlate: 'No'
    }, b, extra || {});
    o.log.push({ t: o.createdAt, m: `Order created: ${o.customer} · ${o.machineModel}`, by: 'Sample data', item: 'order' });
    doneKeys.forEach((k, i) => {
      const st = STEP_BY_KEY[k], t = o.createdAt + (i + 1) * 3 * day;
      (st.checks || []).forEach(c => { if (visible(c, o)) o.checks[c.k] = true; });
      o.done[k] = t;
      o.log.push({ t, m: `Step completed: ${st.title}`, by: 'Sample data', item: 'step', step: k });
    });
    (pays || []).forEach(p => {
      const rec = Object.assign({ id: uid(10), mode: 'NEFT / RTGS', shared: true }, p);
      o.payments.push(rec);
      o.log.push({ t: now - 5 * day, m: `Payment recorded: ${inr(rec.amount)} · ${rec.type}`, by: 'Sample data', item: 'p:' + rec.id, step: rec.type === 'Advance' ? 'advance' : 'payment' });
    });
    const ci = curIdx(o);
    o.nextAction = ci < STEPS.length ? STEPS[ci].action : '';
    o.updatedAt = now;
    return o;
  };
  const pa = (n, total, adv, due) => ({ paNumber: 'PA-' + n, totalAmount: total, advanceRequired: adv, dueBeforeDispatch: due ?? '' });
  return [
    mk({ customer: 'Shree Ganesh Plastics', contact: 'Mr. Patel', phone: '9876500001', city: 'Ahmedabad', machineModel: 'IM-250 Servo', ...pa(1101, 1180000, 200000), woNumber: 'WO-5501', releaseDate: addDays(-25), committedDate: addDays(-3), requestedMfgDate: addDays(-6), confirmedMfgDate: addDays(2), mfgStatus: 'Testing / trial', location: 'Bay 2, Line A', followUp: addDays(0) },
      ['inquiry', 'pa', 'advance', 'release', 'acc'], [{ type: 'Advance', amount: 200000, date: addDays(-26), receiptNo: 'R-301' }]),
    mk({ customer: 'Om Sai Polymers', contact: 'Mrs. Desai', phone: '9876500002', city: 'Pune', machineModel: 'IM-180', ...pa(1102, 950000, 150000), woNumber: 'WO-5502', serialNumber: 'SN-18-0442', releaseDate: addDays(-30), committedDate: addDays(5), requestedMfgDate: addDays(1), confirmedMfgDate: addDays(1), mfgStatus: 'Ready', location: 'Dispatch bay', followUp: addDays(0) },
      ['inquiry', 'pa', 'advance', 'release', 'mfg', 'acc'], [{ type: 'Advance', amount: 150000, date: addDays(-31), receiptNo: 'R-288' }]),
    mk({ customer: 'Krishna Packaging', contact: 'Mr. Rao', phone: '9876500003', city: 'Hyderabad', machineModel: 'IM-350 Servo + Robot', ...pa(1103, 2450000, 500000), woNumber: 'WO-5490', serialNumber: 'SN-35-0119', releaseDate: addDays(-50), committedDate: addDays(2), requestedMfgDate: addDays(-2), confirmedMfgDate: addDays(-1), mfgStatus: 'Ready', robotType: 'Imported (China)', robotModel: 'SR-6 Sprue Picker', adapterPlate: 'Yes', followUp: addDays(0) },
      ['inquiry', 'pa', 'advance', 'release', 'mfg', 'acc', 'payment'], [{ type: 'Advance', amount: 500000, date: addDays(-52), receiptNo: 'R-250' }, { type: 'Balance', amount: 1950000, date: addDays(-1), receiptNo: 'R-331' }]),
    mk({ customer: 'Balaji Moulders', contact: 'Mr. Iyer', phone: '9876500004', city: 'Chennai', machineModel: 'IM-120', ...pa(1088, 720000, 100000), woNumber: 'WO-5460', serialNumber: 'SN-12-0871', releaseDate: addDays(-60), committedDate: addDays(-8), requestedMfgDate: addDays(-15), confirmedMfgDate: addDays(-14), mfgStatus: 'Ready', dispatchDate: addDays(-7), vehicle: 'TN-09-AB-4521 / LR 77812', followUp: '' },
      ['inquiry', 'pa', 'advance', 'release', 'mfg', 'acc', 'payment', 'dispatch'], [{ type: 'Advance', amount: 100000, date: addDays(-61), receiptNo: 'R-210' }, { type: 'Balance', amount: 620000, date: addDays(-9), receiptNo: 'R-318' }]),
    mk({ customer: 'Mahalaxmi Industries', contact: 'Mr. Shah', phone: '9876500005', city: 'Surat', machineModel: 'IM-450 Servo', specs: 'Bigger screw, hot runner ready', followUp: addDays(0) }, []),
    mk({ customer: 'Precision Caps Pvt Ltd', contact: 'Ms. Nair', phone: '9876500006', city: 'Kochi', machineModel: 'IM-220', ...pa(1105, 1050000, 210000), committedDate: addDays(35), followUp: addDays(-1) },
      ['inquiry', 'pa']),
    mk({ customer: 'Vishwakarma Plast', contact: 'Mr. Joshi', phone: '9876500007', city: 'Nashik', machineModel: 'IM-280 + Robot', ...pa(1099, 1650000, 300000), woNumber: 'WO-5510', releaseDate: addDays(-10), committedDate: addDays(25), requestedMfgDate: addDays(18), confirmedMfgDate: addDays(20), mfgStatus: 'Assembly', location: 'Bay 1', robotType: 'Factory-made (Smart Solution)', robotModel: 'SS-3 Axis', adapterPlate: 'Yes', accExpected: addDays(15), followUp: addDays(3) },
      ['inquiry', 'pa', 'advance', 'release'], [{ type: 'Advance', amount: 300000, date: addDays(-11), receiptNo: 'R-322' }]),
    mk({ customer: 'Sunrise Containers', contact: 'Mr. Kulkarni', phone: '9876500008', city: 'Kolhapur', machineModel: 'IM-160', ...pa(1100, 880000, 180000, 500000), paymentTerms: 'Balance ₹3,80,000 on OA in 4 EMIs after dispatch', woNumber: 'WO-5512', releaseDate: addDays(-5), committedDate: addDays(40), requestedMfgDate: addDays(32), followUp: addDays(1) },
      ['inquiry', 'pa', 'advance', 'release', 'acc'], [{ type: 'Advance', amount: 180000, date: addDays(-6), receiptNo: 'R-327' }])
  ];
}

/* ---------------- Events ---------------- */
const ACTIONS = {
  new: () => openNewOrder(),
  close: () => closeModal(),
  filter: b => { App.filter = b.dataset.k; renderCards(); },
  step: b => { App.sel = +b.dataset.i; const o = curOrder(); if (!o) return; $('#step').innerHTML = stepHtml(o); refreshParts(o); centerPill(); },
  goto: b => ACTIONS.step(b),
  complete: () => {
    const o = curOrder(); if (!o) return;
    const st = STEPS[App.sel];
    if (missing(o, st).length) return toast('Finish the items listed first');
    o.done = o.done || {}; o.done[st.key] = Date.now();
    addLog(o, `Step completed: ${st.title}`, { item: 'step', step: st.key });
    const next = curIdx(o);
    if (next < STEPS.length) {
      if (o.nextAction !== STEPS[next].action) logChange(o, 'nextAction', 'Next action (auto)', o.nextAction, STEPS[next].action, 'text');
      o.nextAction = STEPS[next].action;
      if (!isSet(o.followUp) || o.followUp < todayStr()) { logChange(o, 'followUp', 'Follow-up date (auto)', o.followUp, todayStr(), 'date'); o.followUp = todayStr(); }
      App.sel = next;
      toast(`Step done. Next: ${STEPS[next].title}`);
    } else {
      o.nextAction = ''; o.followUp = '';
      toast('Order dispatched');
    }
    Store.saveOrder(o); render(); window.scrollTo(0, 0);
  },
  undo: () => {
    const o = curOrder(); if (!o) return;
    const st = STEPS[App.sel];
    if (!confirm(`Mark "${st.title}" as not done?`)) return;
    delete o.done[st.key]; addLog(o, `Step reopened: ${st.title}`, { item: 'step', step: st.key });
    Store.saveOrder(o); render();
  },
  fu: b => {
    const o = curOrder(); if (!o) return;
    const nv = addDays(+b.dataset.d);
    if (nv !== o.followUp) { logChange(o, 'followUp', 'Follow-up date', o.followUp, nv, 'date'); o.followUp = nv; Store.saveOrder(o); }
    paintFollowup(o); refreshParts(o); toast('Follow-up: ' + followLabel(o.followUp));
  },
  hist: b => {
    const o = curOrder(); if (!o) return;
    const item = b.dataset.item, k = item.slice(2);
    const name = item.startsWith('f:') ? (ALL_FIELDS[k] ? ALL_FIELDS[k].label : k === 'followUp' ? 'Follow-up date' : k === 'nextAction' ? 'Next action' : k)
      : item.startsWith('c:') ? (CHECK_STEP[k] ? CHECK_STEP[k].label : k) : 'Item';
    openHistory(o, 'History: ' + name, histFor(o, l => l.item === item));
  },
  stepHist: () => { const o = curOrder(); if (!o) return; const st = STEPS[App.sel]; openHistory(o, 'History: ' + st.title, histFor(o, l => l.step === st.key)); },
  histAll: () => { const o = curOrder(); if (!o) return; openHistory(o, 'Full history', o.log || []); },
  histFilter: b => { App.histFilter = b.dataset.k; const o = curOrder(); if (o) $('#histBody').innerHTML = historyPanelHtml(o); },
  archive: () => {
    const o = curOrder(); if (!o) return;
    if (!confirm(`Archive the order for ${o.customer}? You can restore it any time.`)) return;
    o.archived = true; o.archivedAt = Date.now(); addLog(o, 'Order archived (customer link disabled)', { item: 'order' });
    closeModal(); Store.saveOrder(o); render(); toast('Order archived');
  },
  restore: () => {
    const o = curOrder(); if (!o) return;
    o.archived = false; o.archivedAt = null; addLog(o, 'Order restored from archive', { item: 'order' });
    closeModal(); Store.saveOrder(o); render(); toast('Order restored');
  },
  tpl: b => { const o = curOrder(); if (o) openTemplate(o, b.dataset.t); },
  addPay: () => { const o = curOrder(); if (o) openPayment(o); },
  editPay: b => { const o = curOrder(); if (o) openPayment(o, b.dataset.id); },
  share: () => { const o = curOrder(); if (o) openShare(o); },
  editCustomer: () => { const o = curOrder(); if (o) openEditCustomer(o); },
  more: () => { const o = curOrder(); if (o) openMore(o); },
  delOrder: async () => {
    const o = curOrder(); if (!o) return;
    if (!o.archived) return toast('Archive the order first');
    if (!confirm(`Permanently delete ${o.customer}'s order and its full history? This cannot be undone.\n\nTip: download a backup in Settings first.`)) return;
    closeModal(); await Store.deleteOrder(o); location.hash = '#/'; toast('Order deleted');
  },
  export: () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), settings: Store.settings, orders: Store.orders }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sop-internal-tracker-backup-${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  loadSamples: async () => {
    if (Store.orders.some(o => o.sample)) return toast('Sample orders are already loaded');
    const list = makeSamples();
    for (const o of list) await Store.saveOrder(o);
    App.filter = 'active'; location.hash = '#/'; render(); toast('8 sample orders added');
  },
  removeSamples: async () => {
    const list = Store.orders.filter(o => o.sample);
    if (!list.length) return toast('No sample orders to remove');
    if (!confirm(`Remove ${list.length} sample orders? Your real orders are not touched.`)) return;
    for (const o of list) await Store.deleteOrder(o);
    render(); toast('Sample orders removed');
  },
  logout: () => { if (confirm('Sign out?')) Store.auth.signOut(); },
  reload: () => { const tk = new URLSearchParams(location.search).get('track'); if (tk) renderTrack(tk); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || !ACTIONS[b.dataset.act]) return;
  if (b.tagName === 'A' && !b.getAttribute('href')) e.preventDefault();
  ACTIONS[b.dataset.act](b, e);
});
document.addEventListener('input', e => {
  if (e.target.id === 'search') { App.search = e.target.value; renderCards(); }
});
document.addEventListener('change', e => {
  const t = e.target, o = curOrder();
  if (!o || !t.closest('#app')) return;
  if (t.dataset.field) {
    const k = t.dataset.field, spec = ALL_FIELDS[k];
    const v = t.type === 'number' ? (t.value === '' ? '' : num(t.value)) : t.value.trim();
    const old = o[k] ?? '';
    if (String(old) === String(v)) return;
    const inFollow = k === 'followUp' || k === 'nextAction';
    const label = k === 'followUp' ? 'Follow-up date' : k === 'nextAction' ? 'Next action' : (spec ? spec.label : k);
    const type = k === 'followUp' ? 'date' : (spec ? spec.type : 'text');
    logChange(o, k, label, old, v, type, inFollow ? {} : { step: stepKeyNow() });
    o[k] = v;
    Store.saveOrder(o);
    if (k === 'followUp') paintFollowup(o);
    if (spec && spec.re) { $('#step').innerHTML = stepHtml(o); }
    refreshParts(o);
  } else if (t.dataset.check) {
    o.checks = o.checks || {}; o.checks[t.dataset.check] = t.checked;
    const c = CHECK_STEP[t.dataset.check];
    addLog(o, `${t.checked ? 'Ticked' : 'Unticked'}: ${c ? c.label : t.dataset.check}`, { item: 'c:' + t.dataset.check, step: c ? c.step : '', from: !t.checked, to: t.checked });
    Store.saveOrder(o); refreshParts(o);
  } else if (t.dataset.pshared) {
    const p = (o.payments || []).find(x => x.id === t.dataset.pshared); if (!p) return;
    p.shared = t.checked;
    addLog(o, `Receipt ${p.receiptNo ? p.receiptNo + ' ' : ''}for ${inr(p.amount)}: ${t.checked ? 'marked as sent to customer' : 'marked as NOT sent'}`, { item: 'p:' + p.id, step: stepKeyNow(), from: !t.checked, to: t.checked });
    Store.saveOrder(o); refreshParts(o);
  }
});

/* ---------------- Start ---------------- */
(function boot() {
  const token = new URLSearchParams(location.search).get('track');
  if (USE_FIREBASE) {
    if (typeof firebase === 'undefined') { $('#app').innerHTML = '<div class="empty" style="padding-top:30vh"><b>Can’t connect</b>Check your internet connection and reload.</div>'; return; }
    try { Store.initFirebase(); } catch (e) { $('#app').innerHTML = `<div class="empty"><b>Firebase setup error</b>${esc(e.message)}</div>`; return; }
  }
  if (token) { App.track = true; renderTrack(token); return; }
  App.route = parseRoute();
  if (!USE_FIREBASE) { Store.startSync(onData); return; }
  Store.auth.onAuthStateChanged(u => {
    Store.user = u || null;
    if (u) { Store.startSync(onData); render(); } else { Store.stopSync(); render(); }
  });
})();
