/* UF Store - Fast version: small thumbnails in the list, full photos load only when a product is opened */
const CFG = {
  firebase: {
    apiKey: "AIzaSyCs6xqlLRfwdcCjiX4gY_3NhdbtZXFLtSI",
    authDomain: "uf-store-d36c3.firebaseapp.com",
    projectId: "uf-store-d36c3",
    storageBucket: "uf-store-d36c3.firebasestorage.app",
    messagingSenderId: "85123845058",
    appId: "1:85123845058:web:3f256b273e2e6a63be645b"
  },
  ADMIN_EMAIL: "umerfaisal278@gmail.com",
  WHATSAPP: "923360896919",
  PAY_NUMBER: "03360896919",
  PAY_TITLE: "UF Store",
  EMAILJS: { publicKey: "dekLOVGTjCsH3wpJC", serviceId: "service_yq924f6", templateId: "template_52wptzx",
    /* Email CODE verification: paste the Template ID of your "verification code" EmailJS template here.
       Leave it empty to keep using the Firebase verification LINK. */
    verifyTemplateId: "template_zxg0lcs" },
  NOTIFY_EMAIL: "umerfaisal278@gmail.com",
  /* Checkout & policies - edit these 3 lines to match your store:
     DELIVERY_FEE: null = "confirmed on WhatsApp", 0 = free delivery, 250 = Rs. 250 flat fee
     FREE_DELIVERY_ABOVE: orders above this amount get free delivery (0 = off) */
  DELIVERY_FEE: null,
  FREE_DELIVERY_ABOVE: 0,
  RETURN_DAYS: 7,
  /* Category chips under the banner. Edit freely: ['Name', 'emoji'] */
  CATEGORIES: [['Electronics', '📱'], ['Watches', '⌚'], ['Fashion', '👕'], ['Shoes', '👟'], ['Accessories', '🕶️'], ['Beauty', '💄'], ['Home', '🏠'], ['Other', '🎁']]
};
firebase.initializeApp(CFG.firebase);
const auth = firebase.auth(), db = firebase.firestore(), FV = firebase.firestore.FieldValue;
db.enablePersistence({synchronizeTabs: true}).catch(() => {}); /* cached products show instantly on repeat visits */
if (CFG.EMAILJS.publicKey) emailjs.init({publicKey: CFG.EMAILJS.publicKey});

const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString('en-PK');
const syncLock = () => { document.body.style.overflow = document.querySelector('.modal.on') ? 'hidden' : ''; };
/* Phone Back button: opening any window (or the chatbot) adds ONE history entry, so Back closes it instead of leaving the site */
let histOn = false, ignorePop = false;
const anyModal = () => !!document.querySelector('.modal.on, #ufai-panel.open');
function histPush() { if (!histOn) { try { history.pushState({ufm: 1}, ''); histOn = true } catch (e) {} } }
function histRelease() { /* when nothing is open any more, remove our history entry */
  setTimeout(() => { if (histOn && !anyModal()) { histOn = false; ignorePop = true; try { history.back() } catch (e) { ignorePop = false } } }, 0);
}
window.ufHistPush = histPush; window.ufHistRelease = histRelease;
const op = id => { $(id).classList.add('on'); syncLock(); histPush() }, cl = id => {
  $(id).classList.remove('on'); if (id === 'mProduct') { const v = $('pdVid'); v.innerHTML = ''; v.dataset.src = '' } syncLock(); histRelease();
};
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return }
  if (histOn) { histOn = false; document.querySelectorAll('.modal.on').forEach(m => cl(m.id)); if (window.ufChatClose) window.ufChatClose() } /* Back pressed */
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal.on').forEach(m => cl(m.id)) });
document.addEventListener('click', e => { if (e.target.classList && e.target.classList.contains('modal')) cl(e.target.id) });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let tt; const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 4200) };
let dt; const dq = () => { clearTimeout(dt); dt = setTimeout(() => render(true), 180) };

let products = [], loaded = false, shown = 24, cart = [], me = null, signup = false, adminOrders = [], unsubAdmin = null, unsubV = null, unsubU = null, visits = [], usersL = [];
let plikes = {}, reviews = {}, revAll = [], blockedMe = false, blockedList = [], unsubB = null, unsubBL = null, revFor = null, lastRev = 0, rvRate = 0, curCat = '', vOK = false, unsubUD = null;
const BLOCK_MSG = 'Your account has been blocked from likes, reviews and orders because of repeated misuse. If this is a mistake, please contact us on WhatsApp.';
try { cart = JSON.parse(localStorage.getItem('uf_cart') || '[]') } catch {}
const isAdmin = () => me && me.email === CFG.ADMIN_EMAIL.toLowerCase() && me.emailVerified;
const isVerified = () => !!me && (me.emailVerified || vOK); /* verified by Firebase link OR by the emailed code */
$('yr').textContent = new Date().getFullYear();
const thumbOf = p => p.thumb || (p.imgs && p.imgs[0]) || p.img || '';
const imgCount = p => p.n ?? ((p.imgs && p.imgs.length) || (p.img ? 1 : 0));
/* Sale, video & small helpers */
const saleOn = p => +p.sale > 0 && +p.sale < +p.price && (!p.saleEnd || p.saleEnd > Date.now());
const pr = p => saleOn(p) ? +p.sale : +p.price; /* price the customer actually pays */
const off = p => Math.round((1 - p.sale / p.price) * 100);
const priceHTML = p => saleOn(p) ? `<span class="now">Rs. ${fmt(p.sale)}</span><s>Rs. ${fmt(p.price)}</s>` : `Rs. ${fmt(p.price)}`;
const p2 = n => String(n).padStart(2, '0');
const toLocalInput = ms => { if (!ms) return ''; const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16) };
function vidInfo(u) {
  u = (u || '').trim(); if (!/^https?:\/\//i.test(u)) return null;
  let m;
  if ((m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/))) return {t: 'frame', src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?rel=0&playsinline=1'};
  if ((m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/))) return {t: 'frame', src: 'https://drive.google.com/file/d/' + m[1] + '/preview'};
  if (/(?:facebook\.com|fb\.watch)\//i.test(u)) return {t: 'frame', src: 'https://www.facebook.com/plugins/video.php?show_text=false&href=' + encodeURIComponent(u)};
  if (/\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(u)) return {t: 'file', src: u};
  return null;
}
const vidHTML = v => v.t === 'file'
  ? `<video src="${esc(v.src)}" controls playsinline preload="metadata"></video>`
  : `<iframe src="${esc(v.src)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Product video"></iframe>`;
function readExtras(v, sl, se, price) {
  const video = $(v).value.trim(), sale = +$(sl).value || 0, saleEnd = sale && $(se).value ? new Date($(se).value).getTime() : 0;
  if (video && !vidInfo(video)) return {err: 'Video link not supported. Use a YouTube, Facebook, Google Drive or direct .mp4 link (starting with https://).'};
  if (sale && sale >= price) return {err: 'Sale price must be lower than the regular price.'};
  if (saleEnd && saleEnd <= Date.now()) return {err: 'Sale end time must be in the future. Clear the date or pick a later time.'};
  return {video, sale, saleEnd};
}


/* Products */
db.collection('products').orderBy('created', 'desc').limit(60).onSnapshot(s => {
  products = s.docs.map(d => ({id: d.id, ...d.data()})); loaded = true; render();
  if ($('mAdmin').classList.contains('on')) listProducts();
}, e => {
  loaded = true; console.error(e);
  $('grid').innerHTML = '<div class="empty"><b>⚠️</b>Products could not be loaded.<br><br><button class="btn" style="max-width:200px" onclick="location.reload()">Try again</button></div>';
});

function card(p, i) {
  const fi = thumbOf(p), n = imgCount(p), bits = [];
  if (n > 1) bits.push('📷 ' + n); if (p.video || p.vn) bits.push('▶ Video');
  return `<article class="card rv" data-pid="${p.id}" style="--d:${(i % 6) * 70}ms">${p.soldOut ? '<span class="sold">Sold Out</span>' : saleOn(p) ? `<span class="off">-${off(p)}%</span>` : ''}${bits.length ? `<span class="pics">${bits.join(' &nbsp; ')}</span>` : ''}
  <div class="img" onclick="openProduct('${p.id}')">${fi ? `<img src="${esc(fi)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : '🛍️'}</div>
  <div class="in"><h4 onclick="openProduct('${p.id}')">${esc(p.name)}</h4><small>${esc((p.desc || '').slice(0, 70))}${(p.desc || '').length > 70 ? '...' : ''}</small>
  <div class="rat" data-rt="${p.id}"></div>
  <div class="price">${priceHTML(p)}</div>
  <div class="eng">${heartBtn(p.id, '')}<button type="button" class="rvb" onclick="openProduct('${p.id}',true)">💬 <span data-rc="${p.id}">0</span><span class="rvt"> Reviews</span></button></div>
  <div class="acts"><button class="btn s" onclick="openProduct('${p.id}')">Details</button>
  <button class="btn" ${p.soldOut ? 'disabled' : ''} onclick="addCart('${p.id}')">${p.soldOut ? 'Out of Stock' : '+ Add to Cart'}</button></div></div></article>`;
}
function render(reset) {
  updCart();
  if (!loaded) return; /* skeleton cards stay visible until real data arrives - no more false "No product found" */
  if (reset === true) shown = 24;
  const q = $('q').value.trim().toLowerCase();
  if (curCat && !products.some(p => catOf(p) === curCat)) curCat = '';
  let list = products.filter(p => (!curCat || catOf(p) === curCat) && ((p.name || '').toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q)));
  const fmn = +$('fMin').value || 0, fmx = +$('fMax').value || 0, fsl = $('fSale').checked, fst = $('fStock').checked;
  if (fmn || fmx || fsl || fst) list = list.filter(p => (!fmn || pr(p) >= fmn) && (!fmx || pr(p) <= fmx) && (!fsl || saleOn(p)) && (!fst || !p.soldOut));
  const sort = $('sortSel').value;
  if (sort === 'low') list = [...list].sort((a, b) => pr(a) - pr(b));
  if (sort === 'high') list = [...list].sort((a, b) => pr(b) - pr(a));
  $('pCount').textContent = list.length + (list.length === 1 ? ' product' : ' products') + ' available';
  $('grid').innerHTML = list.slice(0, shown).map(card).join('') +
    (list.length > shown ? '<button class="btn s more" onclick="shown+=24;render()">Show more</button>' : '') ||
    `<div class="empty"><b>🔍</b>${products.length ? 'No products match your search.' : 'No products yet. Please check back soon!'}</div>`;
  renderCats(); renderSale(); reveal(); updAllLikes();
}
function updCart() { const n = (loaded ? cartItems() : cart).reduce((a, c) => a + c.qty, 0); $('cc').textContent = n; $('cc2').textContent = n }

let curP = null, curImg = 0, curImgs = [];
const photoCache = {};
async function openProduct(id, goRev) {
  curP = products.find(x => x.id === id); if (!curP) return; curImg = 0; revFor = null;
  if (curP.imgs && curP.imgs.length) curImgs = curP.imgs;
  else if (photoCache[id]) curImgs = photoCache[id];
  else { curImgs = thumbOf(curP) ? [thumbOf(curP)] : []; }
  if (!curImgs.length && (curP.vn > 0 || vidInfo(curP.video))) curImg = -1;
  showProduct();
  if (goRev) setTimeout(() => $('pdRev').scrollIntoView({behavior: 'smooth', block: 'start'}), 220);
  if (!(curP.imgs && curP.imgs.length) && !photoCache[id] && imgCount(curP) > 0) {
    try {
      const s = await db.collection('products').doc(id).collection('photos').orderBy('i').get();
      const a = s.docs.map(d => d.data().d);
      if (a.length) { photoCache[id] = a; if (curP && curP.id === id) { curImgs = a; showProduct() } }
    } catch (e) { console.warn('Photos could not be loaded', e) }
  }
}
function showProduct() {
  const p = curP, imgs = curImgs, vi0 = p.video ? vidInfo(p.video) : null, up = p.vn > 0, vi = up ? (vidCache[p.id] ? {t: 'file', src: vidCache[p.id]} : {t: 'wait'}) : vi0, onVid = !!vi && curImg === -1, pv = $('pdVid');
  const tr = $('pdTrack'); tr.style.display = (!onVid && imgs.length) ? '' : 'none'; if (onVid || !imgs.length) tr.dataset.vis = '';
  $('pdPlay').style.display = (vi && !onVid && imgs.length) ? '' : 'none';
  pv.style.display = onVid ? '' : 'none';
  if (onVid) {
    if (vi.t === 'wait') { pv.innerHTML = '<div class="vload">⏳ Loading video...</div>'; pv.dataset.src = ''; loadVid(p) }
    else if (pv.dataset.src !== vi.src) { pv.innerHTML = vidHTML(vi); pv.dataset.src = vi.src }
  } else { pv.innerHTML = ''; pv.dataset.src = '' }
  $('pdThumbs').innerHTML = (imgs.length > 1 || vi) ? imgs.map((im, i) => `<img src="${esc(im)}" class="${i === curImg ? 'on' : ''}" alt="" onclick="curImg=${i};showProduct()">`).join('') + (vi ? `<div class="vth ${onVid ? 'on' : ''}" onclick="curImg=-1;showProduct()" title="Watch video">▶</div>` : '') : '';
  $('pdName').textContent = p.name || ''; $('pdPrice').innerHTML = priceHTML(p) + (saleOn(p) ? ` <span class="off inl">-${off(p)}%</span>` : '');
  $('pdDesc').textContent = p.desc || 'No description available for this product.';
  $('pdAdd').disabled = !!p.soldOut; $('pdAdd').textContent = p.soldOut ? 'Out of Stock' : 'Add to Cart';
  $('pdWa').href = `https://wa.me/${CFG.WHATSAPP}?text=${encodeURIComponent('Hi, I want to ask about: ' + (p.name || ''))}`;
  updGal(); $('pdLike').dataset.lk = p.id; if (revFor !== p.id) { revFor = p.id; renderRev() } updAllLikes();
  op('mProduct');
  if (!onVid && imgs.length) syncTrack();
}

/* Auth */
auth.onAuthStateChanged(u => {
  me = u ? {uid: u.uid, email: (u.email || '').toLowerCase(), name: u.displayName || u.email, emailVerified: u.emailVerified} : null;
  $('bAuth').textContent = me ? 'Logout' : 'Login / Sign Up';
  $('bOrders').style.display = me ? '' : 'none';
  $('bAdmin').style.display = isAdmin() ? '' : 'none';
  if (unsubAdmin) { unsubAdmin(); unsubAdmin = null }
  if (unsubV) { unsubV(); unsubV = null } if (unsubU) { unsubU(); unsubU = null }
  if (unsubB) { unsubB(); unsubB = null } if (unsubBL) { unsubBL(); unsubBL = null } blockedMe = false; blockedList = [];
  if (u) unsubB = db.collection('blocked').doc(u.uid).onSnapshot(d => { blockedMe = d.exists; updAllLikes(); renderRev(); if (blockedMe) toast(BLOCK_MSG) }, () => {});
  if (isAdmin()) unsubBL = db.collection('blocked').onSnapshot(s => { blockedList = s.docs.map(d => ({id: d.id, ...d.data()})); renderRev(); if (adminTabOn('tU')) listUsers(); if (adminTabOn('tR')) listRevs() }, () => {});
  if (unsubUD) { unsubUD(); unsubUD = null } vOK = false;
  if (u) unsubUD = db.collection('users').doc(u.uid).onSnapshot(d => { vOK = !!(d.exists && d.data().verifiedEmail === (u.email || '').toLowerCase()) }, () => {});
  updAllLikes(); renderRev();
  trackUser(u); try { renderPosts(); Object.keys(likes).forEach(updLike); Object.keys(openCom).forEach(k => openCom[k] && renderCom(k)) } catch {}
  if (isAdmin()) {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    let first = true;
    unsubV = db.collection('visits').orderBy('created', 'desc').limit(300).onSnapshot(s => { visits = s.docs.map(d => ({id: d.id, ...d.data()})); if (adminTabOn('tV')) listVisits() }, e => console.warn('visits', e));
    unsubU = db.collection('users').limit(500).onSnapshot(s => { usersL = s.docs.map(d => ({id: d.id, ...d.data()})); $('nu').textContent = usersL.length; if (adminTabOn('tU')) listUsers() }, e => console.warn('users', e));
    unsubAdmin = db.collection('orders').orderBy('created', 'desc').limit(200).onSnapshot(s => {
      const before = adminOrders.length;
      adminOrders = s.docs.map(d => ({id: d.id, ...d.data()}));
      const n = adminOrders.filter(o => o.status === 'New').length;
      $('nc').textContent = n; $('nc2').textContent = n;
      if (!first && adminOrders.length > before) { toast('New order received! Please check Admin Panel.'); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('New Order - UF Store', {body: 'A new order has arrived.'}) } catch {} }
      first = false;
      if ($('mAdmin').classList.contains('on')) { listOrders(); if (adminTabOn('tD')) listDash() }
    });
  }
});
function openAuth() { if (me) { auth.signOut(); return toast('You have been logged out.') } op('mAuth') }
function toggleAuth() { signup = !signup; $('aT').textContent = signup ? 'Create Your Account' : 'Welcome Back'; $('aN').style.display = signup ? '' : 'none'; $('aP').autocomplete = signup ? 'new-password' : 'current-password'; $('aS').textContent = signup ? 'Already have an account? Login' : "Don't have an account? Create one" }
const errMsg = c => ({'auth/configuration-not-found': 'Authentication is not enabled in Firebase. Please enable Email/Password in Firebase Authentication.', 'auth/email-already-in-use': 'This email is already registered. Please login instead.', 'auth/invalid-credential': 'Email or password is incorrect.', 'auth/wrong-password': 'Password is incorrect.', 'auth/user-not-found': 'Account not found.', 'auth/weak-password': 'Password is too weak (minimum 6 characters).', 'auth/invalid-email': 'Please enter a valid email address.', 'auth/too-many-requests': 'Too many attempts. Please try again after some time.', 'auth/unauthorized-domain': 'This domain is not allowed in Firebase. Please add this domain in Firebase > Authentication > Settings > Authorized domains.', 'auth/network-request-failed': 'Network error. Please check your internet connection.'}[c] || 'An error occurred: ' + c);
async function doAuth() {
  const email = $('aE').value.trim(), pass = $('aP').value, name = $('aN').value.trim();
  if (!email || !pass) return toast('Please enter your email and password.');
  try {
    if (signup) {
      if (!name) return toast('Please enter your full name.');
      const c = await auth.createUserWithEmailAndPassword(email, pass);
      await c.user.updateProfile({displayName: name});
      try { await db.collection('users').doc(c.user.uid).set({name, email: email.toLowerCase(), created: FV.serverTimestamp()}) } catch (e) { console.warn(e) }
      if (codeMode()) { await sendCode(); cl('mAuth'); openVerify(); return }
      try { await c.user.sendEmailVerification() } catch {}
      toast('Account created! A verification link has been sent to your email. Please check Inbox and Spam.');
    } else {
      const c = await auth.signInWithEmailAndPassword(email, pass);
      if (!c.user.emailVerified && !(await codeVerifiedDoc(c.user))) {
        if (codeMode()) { await sendCode(); cl('mAuth'); openVerify(); return }
        try { await c.user.sendEmailVerification() } catch {} toast('Email is not verified. Verification link sent again. Please check Inbox and Spam.')
      } else toast('Welcome back!');
    }
    cl('mAuth');
  } catch (e) { toast(errMsg(e.code)) }
}
async function resendVerify() {
  const email = $('aE').value.trim(), pass = $('aP').value;
  if (!email || !pass) return toast('Please enter your email and password first.');
  try {
    const c = await auth.signInWithEmailAndPassword(email, pass);
    if (c.user.emailVerified || await codeVerifiedDoc(c.user)) return toast('Your email is already verified ✔');
    if (codeMode()) { await sendCode(true); cl('mAuth'); openVerify(); return }
    await c.user.sendEmailVerification(); toast('Verification link sent again. Please check Inbox and Spam.')
  } catch (e) { toast(errMsg(e.code)) }
}
async function resetPass() {
  const email = $('aE').value.trim(); if (!email) return toast('Please enter your email first.');
  try { await auth.sendPasswordResetEmail(email); toast('Password reset link has been sent to your email.') } catch (e) { toast(errMsg(e.code)) }
}

/* Cart & Orders */
const saveCart = () => { try { localStorage.setItem('uf_cart', JSON.stringify(cart)) } catch {} };
const cartItems = () => cart.map(c => ({...c, p: products.find(p => p.id === c.id)})).filter(c => c.p && !c.p.soldOut);
function addCart(id) {
  const p = products.find(x => x.id === id); if (!p || p.soldOut) return;
  const c = cart.find(c => c.id === id); c ? c.qty++ : cart.push({id, qty: 1}); saveCart(); updCart(); toast('Added to cart ✔'); flyToCart(id);
  const b = $('cc'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
}
function payChg() { const v = $('cPay').value; $('payBox').style.display = v === 'COD' ? 'none' : ''; $('payInfo').textContent = `Please send advance payment via ${v} to ${CFG.PAY_NUMBER} (${CFG.PAY_TITLE}) and enter the Transaction ID below.` }
function openCart() {
  const items = cartItems(), total = items.reduce((a, c) => a + pr(c.p) * c.qty, 0);
  $('cartL').innerHTML = items.map(c => `<div class="row">${thumbOf(c.p) ? `<img class="ci" src="${esc(thumbOf(c.p))}" alt="">` : ''}<span style="flex:1"><b>${esc(c.p.name)}</b><br><small class="muted">Rs. ${fmt(pr(c.p))} x ${c.qty} = Rs. ${fmt(pr(c.p) * c.qty)}</small></span><span class="qty"><button onclick="chg('${c.id}',-1)">−</button><b>${c.qty}</b><button onclick="chg('${c.id}',1)">+</button></span></div>`).join('') + (items.length ? summaryHTML(total) : '<p class="muted" style="text-align:center;padding:30px 0">Your cart is empty.</p>');
  $('co').style.display = items.length ? '' : 'none';
  try { const s = JSON.parse(localStorage.getItem('uf_ship') || '{}'); if (!$('cPh').value && s.phone) $('cPh').value = s.phone; if (!$('cA').value && s.addr) $('cA').value = s.addr; if (!$('cCity').value && s.city) $('cCity').value = s.city; if (!$('cN').value && s.name) $('cN').value = s.name } catch {}
  if (me && !$('cN').value) $('cN').value = me.name === me.email ? '' : me.name;
  payChg(); op('mCart');
}
function chg(id, d) { const c = cart.find(c => c.id === id); if (!c) return; c.qty += d; cart = cart.filter(c => c.qty > 0); saveCart(); updCart(); openCart() }

async function placeOrder() {
  if (!me) { cl('mCart'); toast('Please login or create an account to place an order.'); return openAuth() }
  if (blockedMe) return toast(BLOCK_MSG);
  if (!isVerified()) {
    if (codeMode()) { await sendCode(); openVerify(); return toast('Please verify your email with the 6-digit code we sent you.') }
    try { await auth.currentUser.sendEmailVerification() } catch {} return toast('Please verify your email first. Verification link has been sent again.')
  }
  const name = $('cN').value.trim(), phone = $('cPh').value.trim(), city = $('cCity').value.trim(), addr = $('cA').value.trim(), pay = $('cPay').value, tid = $('cTid').value.trim();
  if (!name || !/^(\+92|0)?3\d{9}$/.test(phone.replace(/[\s-]/g, ''))) return toast('Please enter a valid name and phone number (03xx-xxxxxxx).');
  if (!city || !addr) return toast('Please enter your city and complete delivery address.');
  if (pay !== 'COD' && !tid) return toast('Please enter the Transaction ID.');
  const items = cartItems().map(c => ({name: c.p.name, price: pr(c.p), qty: c.qty}));
  if (!items.length) return toast('Your cart is empty.');
  const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0), fee = feeFor(subtotal), total = subtotal + (fee || 0);
  const oid = 'UF' + Date.now().toString().slice(-6) + Math.floor(10 + Math.random() * 90);
  const btn = $('btnOrder'); btn.disabled = true; btn.textContent = 'Placing order...';
  try { await db.collection('orders').doc(oid).set({uid: me.uid, email: me.email, name, phone, city, addr, pay, tid: tid || '', items, subtotal, deliveryFee: fee, total, status: 'New', loc: locGeo || null, created: FV.serverTimestamp()}) }
  catch (e) { return toast('Order could not be saved. Please try again.') }
  finally { btn.disabled = false; btn.textContent = 'Place Order' }
  try { localStorage.setItem('uf_ship', JSON.stringify({name, phone, addr, city})) } catch {}
  const text = items.map(i => `- ${i.name} x ${i.qty} = Rs.${i.price * i.qty}`).join('\n');
  if (CFG.EMAILJS.publicKey) {
    emailjs.send(CFG.EMAILJS.serviceId, CFG.EMAILJS.templateId, {to_email: CFG.NOTIFY_EMAIL, to_name: 'UF Store Admin', from_name: 'UF Store Website', order_id: oid, name, phone, email: me.email, address: `${addr}, ${city}`, items: text, total, payment: pay + (tid ? ' TID: ' + tid : '')})
      .catch(e => console.error('EmailJS failed:', e));
  }
  cart = []; saveCart(); render(); cl('mCart'); $('cA').value = ''; $('cTid').value = ''; locGeo = null; locDirty = false; locTried = false;
  const msg = `New Order ${oid} - UF Store\nName: ${name}\nPhone: ${phone}\nAddress: ${addr}, ${city}${locGeo ? '\nMap: https://maps.google.com/?q=' + locGeo.lat + ',' + locGeo.lng : ''}\n\n${text}\n\nSubtotal: Rs.${subtotal}\nDelivery: ${fee === null ? 'To be confirmed' : fee ? 'Rs.' + fee : 'Free'}\nTotal: Rs.${total}\nPayment: ${pay}${tid ? ' (TID ' + tid + ')' : ''}`;
  window.open(`https://wa.me/${CFG.WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank');
  toast(`Order ${oid} placed successfully! WhatsApp opened - just press Send.`); confetti();
}
const STEPS = [['New', 'Order Received'], ['Confirmed', 'Confirmed'], ['Shipped', 'Shipped'], ['Delivered', 'Delivered']];
function trackHTML(st) {
  if (st === 'Cancelled') return '<div class="trk-x">❌ This order was cancelled. Please contact us on WhatsApp if this is unexpected.</div>';
  const k = Math.max(0, STEPS.findIndex(x => x[0] === st));
  return '<div class="trk">' + STEPS.map((x, n) => `<div class="tk ${n < k || st === 'Delivered' ? 'done' : n === k ? 'now' : ''}"><i>${n <= k ? '✔' : n + 1}</i><span>${x[1]}</span></div>`).join('') + '</div>';
}
async function openMyOrders() {
  op('mMy'); $('myL').innerHTML = '<p class="muted">Loading...</p>';
  try {
    const s = await db.collection('orders').where('uid', '==', me.uid).get();
    const list = s.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => (b.created?.seconds || 0) - (a.created?.seconds || 0));
    $('myL').innerHTML = '<button class="btn s" style="width:auto;margin-bottom:12px" onclick="openMyOrders()">↻ Refresh status</button>' + (list.map(o => `<div class="ord"><div class="ord-h"><span><b>${esc(o.id)}</b><br><small class="muted">${o.created ? o.created.toDate().toLocaleString() : ''}</small></span><span class="st">${esc(o.status)}</span></div>${trackHTML(o.status)}<div class="ord-b">${(o.items || []).map(i => esc(i.name) + ' x' + i.qty).join(', ')}<br><small class="muted">📍 ${esc(o.addr || '')}, ${esc(o.city || '')} &bull; ${esc(o.pay || '')}</small></div>${o.deliveryFee ? `<div class="ord-b"><small>Delivery: Rs. ${fmt(o.deliveryFee)}</small></div>` : ''}<b>Total: Rs. ${fmt(o.total)}</b></div>`).join('') || '<p class="muted">You have no orders yet.</p>');
  } catch (e) { $('myL').textContent = 'Orders could not be loaded.' }
}

/* Admin */
function openAdmin() { if (!isAdmin()) return; tab('d'); op('mAdmin') }
const adminTabOn = id => $('mAdmin').classList.contains('on') && $(id).style.display !== 'none';
function tab(t) {
  ['p', 'o', 's', 'u', 'v', 'r', 'd', 'b'].forEach(k => $('t' + k.toUpperCase()).style.display = k === t ? '' : 'none');
  ({p: listProducts, s: listPosts, o: listOrders, u: listUsers, v: listVisits, r: listRevs, d: listDash, b: listBanners})[t]();
}
function listProducts() {
  $('pL').innerHTML = products.map(p => `<div class="row"><span>${esc(p.name)} - Rs.${fmt(p.price)} <small>(${imgCount(p)} photos${p.imgs && p.imgs.length ? ', old format' : ''})</small> ${p.soldOut ? '<small>(Sold Out)</small>' : ''}${saleOn(p) ? `<small>(🔥 Sale Rs.${fmt(p.sale)})</small>` : ''}${p.video || p.vn ? '<small>(🎬 video)</small>' : ''}</span><span style="display:flex;gap:6px">
    <button class="btn s" style="width:auto" onclick="toggleSold('${p.id}',${!p.soldOut})">${p.soldOut ? 'In Stock' : 'Sold Out'}</button>
    <button class="btn s" style="width:auto" onclick="editProduct('${p.id}')">Edit</button>
    <button class="btn r" style="width:auto" onclick="delP('${p.id}')">Delete</button></span></div>`).join('');
}
const toggleSold = (id, v) => db.collection('products').doc(id).update({soldOut: v}).catch(() => toast('Permission denied.'));
async function delP(id) {
  if (!confirm('Are you sure you want to delete this product?')) return;
  try {
    const pv0 = products.find(x => x.id === id); if (pv0 && pv0.vn) await delVid(id, pv0.vn);
    const s = await db.collection('products').doc(id).collection('photos').get();
    const b = db.batch(); s.docs.forEach(d => b.delete(d.ref)); await b.commit();
    await db.collection('products').doc(id).delete(); delete photoCache[id];
  } catch { toast('Permission denied.') }
}
const permMsg = e => e && e.code === 'permission-denied' ? 'Permission denied: login with the admin email, verify it, and publish Firestore rules for products and products/{id}/photos.' : '';
const toImg = f => new Promise(res => {
  const go = src => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src };
  if (typeof f === 'string') return go(f);
  const r = new FileReader(); r.onerror = () => res(null); r.onload = e => go(e.target.result); r.readAsDataURL(f);
});
function shrinkIm(im, max, q) { /* sharp resize: step-down in halves + high quality smoothing, white background for PNGs */
  const sc = Math.min(1, max / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * sc)), h = Math.max(1, Math.round(im.height * sc));
  let src = im, sw = im.width, sh = im.height;
  while (sw / 2 >= w * 1.2) { const t = document.createElement('canvas'); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2); const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, t.width, t.height); src = t; sw = t.width; sh = t.height }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  return c.toDataURL('image/jpeg', q);
}
async function shrink(f, max, q) { const im = await toImg(f); return im ? shrinkIm(im, max, q) : null }
async function fitImg(f, max, q, lim) { /* decodes the photo once, keeps the best quality that stays under the size limit */
  const im = await toImg(f); if (!im) return null;
  let m = max, qq = q, out = shrinkIm(im, m, qq);
  for (let k = 0; k < 8 && out.length > lim; k++) { if (qq > .7) qq -= .05; else m = Math.round(m * .88); out = shrinkIm(im, m, qq) }
  return out;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function withRetry(fn, tries = 3, ms = 45000) { /* retries slow or failed network writes instead of failing at once */
  let last;
  for (let k = 0; k < tries; k++) {
    try { return await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('Connection timed out'), {code: 'timeout'})), ms))]) }
    catch (e) { last = e; if (e && e.code === 'permission-denied') throw e; await sleep(900 * (k + 1)) }
  }
  throw last;
}
async function savePhotos(id, imgs, onProg) { /* returns how many photos were saved */
  const col = db.collection('products').doc(id).collection('photos');
  let old = []; try { old = (await withRetry(() => col.get(), 2, 20000)).docs } catch (e) { if (e && e.code === 'permission-denied') throw e }
  let done = 0, saved = 0, next = 0;
  const worker = async () => {
    while (next < imgs.length) {
      const i = next++;
      try { await withRetry(() => col.doc(String(i).padStart(3, '0')).set({i, d: imgs[i]})); saved++ } catch (e) { if (e && e.code === 'permission-denied') throw e }
      done++; if (onProg) onProg(done, imgs.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  old.filter(d => +d.id >= imgs.length).forEach(d => d.ref.delete().catch(() => {})); /* leftovers of removed photos */
  delete photoCache[id];
  return saved;
}
async function addProduct() {
  const name = $('pN').value.trim(), price = +$('pPr').value, desc = $('pD').value.trim(), files = [...$('pI').files], vf = $('pVf').files[0];
  if (!name || !price) return toast('Product name and price are required.');
  if (!desc) return toast('Please write a full description for the customer.');
  const ex = readExtras('pV', 'pSl', 'pSe', price); if (ex.err) return toast(ex.err);
  const {video, sale, saleEnd} = ex;
  const vErr = vidCheck(vf); if (vErr) return toast(vErr);
  $('btnAdd').disabled = true; toast('Compressing photos, please wait...');
  try {
    const imgs = await shrinkAll(files);
    const thumb = imgs.length ? await shrink(imgs[0], 560, .74) : '';
    const ref = db.collection('products').doc(); /* fixed id, so a retry can never create a duplicate product */
    await withRetry(() => ref.set({name, price, desc, video, sale, saleEnd, thumb: thumb || '', n: imgs.length, cat: $('pC').value || 'Other', soldOut: false, created: FV.serverTimestamp()}), 3, 30000);
    let saved = imgs.length, pmsg = '';
    if (imgs.length) {
      saved = await savePhotos(ref.id, imgs, (d, t) => toast(`Uploading photos ${d}/${t}...`));
      if (saved === 0) { await ref.delete().catch(() => {}); throw Object.assign(new Error('Photos could not be uploaded. Please check your internet and try again.'), {code: 'photos'}) }
      if (saved < imgs.length) { await ref.update({n: saved}).catch(() => {}); pmsg = ` Only ${saved} of ${imgs.length} photos uploaded - open Edit to add the rest.` }
    }
    let vmsg = '';
    if (vf) { try { await ref.update(await saveVideo(ref.id, vf)) } catch (e) { console.error(e); await delVid(ref.id, Math.ceil(vf.size * 1.37 / VCH) + 1).catch(() => {}); vmsg = e.code === 'permission-denied' ? ' Video was NOT saved: add the vchunks rule in Firestore.' : ' Video could not be uploaded.' } }
    ['pN', 'pPr', 'pD', 'pI', 'pV', 'pSl', 'pSe', 'pVf'].forEach(i => $(i).value = ''); toast(`Product added successfully (${saved} photos${vf && !vmsg ? ' + video' : ''}).${pmsg}${vmsg}`);
  } catch (e) { toast(permMsg(e) || (e.code === 'timeout' ? 'Internet is too slow right now (connection timed out). Please try again.' : 'Product could not be added: ' + (e.message || e.code))) }
  $('btnAdd').disabled = false;
}
let editId = null, editImgs = [], editSig = '';
const sigOf = a => a.length + ':' + a.map(x => x.length).join(',');
async function editProduct(id) {
  const p = products.find(x => x.id === id); if (!p) return;
  editId = id; editImgs = []; $('eC').value = catOf(p); $('eN').value = p.name || ''; $('ePr').value = p.price || ''; $('eD').value = p.desc || ''; $('eI').value = ''; const live = p.sale && (!p.saleEnd || p.saleEnd > Date.now()); $('eV').value = p.video || ''; $('eVf').value = ''; $('eVdel').checked = false; $('eSl').value = live ? p.sale : ''; $('eSe').value = live ? toLocalInput(p.saleEnd) : '';
  $('eThumbs').innerHTML = '<p class="muted">Loading photos...</p>'; op('mEdit');
  if (p.imgs && p.imgs.length) editImgs = [...p.imgs];
  else if (photoCache[id]) editImgs = [...photoCache[id]];
  else if (imgCount(p) > 0) { try { const s = await db.collection('products').doc(id).collection('photos').orderBy('i').get(); editImgs = s.docs.map(d => d.data().d) } catch { editImgs = p.img ? [p.img] : [] } }
  if (editId === id) renderEditThumbs();
}
function renderEditThumbs() {
  editSig = sigOf(editImgs);
  $('eThumbs').innerHTML = editImgs.map((im, i) => `<div style="position:relative"><img src="${esc(im)}" alt="" style="width:70px;height:70px;object-fit:cover;border-radius:10px"><span onclick="editImgs.splice(${i},1);renderEditThumbs()" style="position:absolute;top:-6px;right:-6px;background:#c00;color:#fff;border-radius:50%;width:20px;height:20px;text-align:center;cursor:pointer;font-size:13px">x</span></div>`).join('') || '<p class="muted">No photos yet.</p>';
}
async function saveEdit() {
  if (!editId) return;
  const name = $('eN').value.trim(), price = +$('ePr').value, desc = $('eD').value.trim(), files = [...$('eI').files], vf = $('eVf').files[0];
  if (!name || !price) return toast('Product name and price are required.');
  if (!desc) return toast('Please write a full description.');
  const ex = readExtras('eV', 'eSl', 'eSe', price); if (ex.err) return toast(ex.err);
  const {video, sale, saleEnd} = ex;
  const vErr = vidCheck(vf); if (vErr) return toast(vErr);
  $('btnSaveEdit').disabled = true; toast('Saving changes...');
  try {
    const newImgs = await shrinkAll(files), all = [...editImgs, ...newImgs];
    const changed = newImgs.length > 0 || sigOf(editImgs) !== editSig; /* skip the heavy photo upload when only text/price changed */
    const thumb = changed && all.length ? await shrink(all[0], 560, .74) : '';
    if (changed) {
      const saved = await savePhotos(editId, all, (d, t) => toast(`Uploading photos ${d}/${t}...`));
      if (saved < all.length) throw Object.assign(new Error(`Only ${saved} of ${all.length} photos uploaded. Nothing else was changed - please check your internet and try again.`), {code: 'photos'});
    }
    const old = (products.find(x => x.id === editId) || {}).vn || 0; let vupd = {};
    if (vf) { const v = await saveVideo(editId, vf); if (old > v.vn) await delVid(editId, old, v.vn); vupd = v }
    else if ($('eVdel').checked && old) { await delVid(editId, old); vupd = {vn: 0, vt: ''} }
    delete vidCache[editId];
    await db.collection('products').doc(editId).update({name, price, desc, video, sale, saleEnd, ...(changed ? {thumb: thumb || '', n: all.length, imgs: FV.delete(), img: FV.delete()} : {}), cat: $('eC').value || 'Other', ...vupd});
    toast('Product updated successfully.'); cl('mEdit');
  } catch (e) { toast(permMsg(e) || (e.code === 'timeout' ? 'Internet is too slow right now (connection timed out). Please try again.' : 'Update failed: ' + (e.message || e.code))) }
  $('btnSaveEdit').disabled = false;
}
/* One-time: move heavy photos of old products out of the main product document so the store loads fast */
async function migrate() {
  const old = products.filter(p => p.imgs && p.imgs.length);
  if (!old.length) return toast('All products are already optimized ✔');
  if (!confirm(old.length + ' old products will be optimized. Continue?')) return;
  toast('Optimizing... please wait'); let ok = 0;
  for (const p of old) {
    try {
      const thumb = await shrink(p.imgs[0], 560, .74);
      if (await savePhotos(p.id, p.imgs) < p.imgs.length) throw new Error('some photos not saved');
      await db.collection('products').doc(p.id).update({thumb: thumb || '', n: p.imgs.length, imgs: FV.delete(), img: FV.delete()}); ok++;
    } catch (e) { console.error(e) }
  }
  toast(`${ok}/${old.length} products optimized. Store is now faster!`);
}
function listOrders() {
  $('tO').innerHTML = adminOrders.map(o => `<div class="row" style="align-items:flex-start"><span><b>${esc(o.id)}</b> <small>${o.created ? o.created.toDate().toLocaleString() : ''}</small><br>${esc(o.name)} &bull; <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> &bull; ${esc(o.email)}<br>${esc(o.addr)}, ${esc(o.city)}${o.loc && o.loc.lat ? ` &bull; <a href="https://maps.google.com/?q=${o.loc.lat},${o.loc.lng}" target="_blank" rel="noopener">📍 Open map</a>` : ''}<br>${o.items.map(i => esc(i.name) + ' x' + i.qty).join(', ')}<br><b>Rs. ${fmt(o.total)}</b> &bull; ${esc(o.pay)} ${o.tid ? '(TID: ' + esc(o.tid) + ')' : ''}</span><select style="width:auto" onchange="setSt('${o.id}',this.value)">${['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'].map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`).join('') || '<p class="muted">No orders yet.</p>';
}
const setSt = (id, s) => db.collection('orders').doc(id).update({status: s}).catch(() => toast('Permission denied.'));
/* Sale strip under the header */
let saleSig = '', saleKey = '';
function renderSale() {
  const list = products.filter(p => saleOn(p) && !p.soldOut).sort((a, b) => off(b) - off(a)), sec = $('saleSec');
  saleSig = products.filter(saleOn).map(p => p.id).join();
  $('navSale').style.display = $('bnSale').style.display = list.length ? '' : 'none';
  if (!list.length) { sec.style.display = 'none'; saleKey = ''; return }
  sec.style.display = '';
  const key = list.map(p => [p.id, p.sale, p.price, p.name, thumbOf(p).length].join('|')).join('~');
  if (key !== saleKey) { /* rebuild only when something changed, so the strip does not jump while searching */
    saleKey = key;
    $('saleR').innerHTML = list.map(p => `<div class="sc" onclick="openProduct('${p.id}')"><span class="off">-${off(p)}%</span><div class="im">${thumbOf(p) ? `<img src="${esc(thumbOf(p))}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : '🛍️'}</div><div class="si"><h5>${esc(p.name)}</h5><div class="price">${priceHTML(p)}</div></div></div>`).join('');
  }
  tickSale();
}
function tickSale() {
  const ends = products.filter(p => saleOn(p) && !p.soldOut && p.saleEnd).map(p => p.saleEnd), cd = $('cd');
  if (!ends.length) { cd.style.display = 'none'; $('saleSub').textContent = 'Limited time deals'; return }
  const t = Math.max(0, Math.min(...ends) - Date.now()), d = Math.floor(t / 864e5);
  cd.style.display = ''; $('saleSub').textContent = 'Grab it before time runs out';
  $('cdD').style.display = d ? '' : 'none'; $('cdD').textContent = d + 'd';
  $('cdH').textContent = p2(Math.floor(t % 864e5 / 36e5)); $('cdM').textContent = p2(Math.floor(t % 36e5 / 6e4)); $('cdS').textContent = p2(Math.floor(t % 6e4 / 1e3));
}
const saleScroll = d => $('saleR').scrollBy({left: d * 360, behavior: 'smooth'});
setInterval(() => {
  if (!loaded) return;
  if (products.filter(saleOn).map(p => p.id).join() !== saleSig) render(); /* a sale just ended: refresh prices everywhere */
  else if ($('saleSec').style.display !== 'none') tickSale();
}, 1000);

/* Gallery video upload (stored in small pieces in Firestore, so no paid plan is needed) + unlimited photos */
const MAXVID = 40 * 1024 * 1024, VCH = 700000, vidCache = {}, vidBusy = {};
const vcId = (id, i) => id + '_' + String(i).padStart(3, '0');
const readB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(f) });
async function saveVideo(id, f) {
  const b64 = await readB64(f), n = Math.ceil(b64.length / VCH);
  for (let i = 0; i < n; i += 6) {
    await withRetry(() => { const b = db.batch(); for (let j = i; j < Math.min(n, i + 6); j++) b.set(db.collection('vchunks').doc(vcId(id, j)), {pid: id, i: j, d: b64.slice(j * VCH, (j + 1) * VCH)}); return b.commit() }, 3, 90000);
    toast(`Uploading video... ${Math.min(100, Math.round((i + 6) / n * 100))}%`);
  }
  return {vn: n, vt: f.type || 'video/mp4'};
}
async function delVid(id, to, from = 0) {
  for (let i = from; i < to; i += 20) { const b = db.batch(); for (let j = i; j < Math.min(to, i + 20); j++) b.delete(db.collection('vchunks').doc(vcId(id, j))); await b.commit() }
}
const vidProm = {};
const vidErr = e => e && e.code === 'permission-denied' ? 'Video permission missing: publish the Firestore rule for "vchunks" (see firestore.rules).' : 'Video could not be loaded. Please check your internet and try again.';
function fetchVid(p, onProg) { /* downloads the video pieces (6 at a time) and builds one playable file */
  if (vidCache[p.id]) return Promise.resolve(vidCache[p.id]);
  if (vidProm[p.id]) return vidProm[p.id];
  return vidProm[p.id] = (async () => {
    const parts = [];
    for (let i = 0; i < p.vn; i += 6) {
      const docs = await Promise.all(Array.from({length: Math.min(6, p.vn - i)}, (_, k) => db.collection('vchunks').doc(vcId(p.id, i + k)).get()));
      docs.forEach(d => { if (!d.exists) throw new Error('missing video part'); const bin = atob(d.data().d), u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j); parts.push(u) });
      if (onProg) onProg(Math.min(100, Math.round((i + 6) / p.vn * 100)));
    }
    return vidCache[p.id] = URL.createObjectURL(new Blob(parts, {type: p.vt || 'video/mp4'}));
  })().finally(() => { delete vidProm[p.id] });
}
async function loadVid(p) { /* video is fetched only when the customer taps the video */
  const here = () => curP && curP.id === p.id && curImg === -1;
  try {
    await fetchVid(p, pc => { if (!here()) return; const f = $('pdVid').firstChild; if (f && f.className === 'vload') f.textContent = '⏳ Loading video... ' + pc + '%' });
    if (here()) showProduct();
  } catch (e) {
    console.warn('Video could not be loaded', e);
    if (here()) $('pdVid').innerHTML = `<div class="vload"><div>${esc(vidErr(e))}<br><br><button class="btn" style="width:auto;padding:10px 22px" onclick="showProduct()">Try again</button></div></div>`;
  }
}
async function shrinkAll(files) {
  const out = [];
  for (let i = 0; i < files.length; i++) { if (files.length > 3) toast(`Compressing photos ${i + 1}/${files.length}...`); const r = await fitImg(files[i], 1200, .82, 420000); if (r) out.push(r) }
  return out;
}
const vidCheck = f => f && (!/^video\//.test(f.type) ? 'Please choose a video file.' : f.size > MAXVID ? 'Video is too large (max 40 MB). Trim it or send it through WhatsApp/compress first, or paste a YouTube link instead.' : '');

/* Posts - Facebook style: full-width on mobile, likes, comments, admin pin/delete */
let posts = [], postKey = '', postShown = 10, likes = {}, comments = {}, likeUnsubs = {}, comUnsubs = {}, openCom = {};
const postSort = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.created?.seconds ?? 9e9) - (a.created?.seconds ?? 9e9);
const timeAgo = ts => { if (!ts || !ts.toMillis) return 'Just now'; const s = Math.max(0, (Date.now() - ts.toMillis()) / 1000); return s < 60 ? 'Just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : s < 604800 ? Math.floor(s / 86400) + ' d ago' : ts.toDate().toLocaleDateString() };
const shortName = () => me ? (me.name && me.name !== me.email ? me.name : me.email.split('@')[0]) : '';
const needLogin = () => { if (me) return false; toast('Please login to like or comment.'); openAuth(); return true };
const postErr = e => e && e.code === 'permission-denied' ? 'Permission denied: publish the Firestore rules (see firestore.rules) and login with the verified admin email.' : '';

db.collection('posts').orderBy('created', 'desc').limit(30).onSnapshot(s => {
  posts = s.docs.map(d => ({id: d.id, ...d.data()})).sort(postSort); renderPosts();
  if (adminTabOn('tS')) listPosts();
}, e => console.warn('Posts could not be loaded', e));

function watchPost(id) {
  if (likeUnsubs[id]) return;
  const ref = db.collection('posts').doc(id);
  likeUnsubs[id] = ref.collection('likes').onSnapshot(s => { likes[id] = s.docs.map(d => d.id); updLike(id) }, () => {});
  comUnsubs[id] = ref.collection('comments').orderBy('created', 'asc').limit(100).onSnapshot(s => { comments[id] = s.docs.map(d => ({id: d.id, ...d.data()})); updComCount(id); if (openCom[id]) renderCom(id) }, () => {});
}
function postHTML(p, i) {
  const hasVid = vidInfo(p.video) || p.vn > 0, adm = isAdmin();
  return `<article class="post rv${p.pinned ? ' pin' : ''}" id="post_${p.id}" style="--d:${(i % 4) * 60}ms">
  <div class="ph"><span class="pav"><img src="logo-mark.png" alt="UF Store" width="42" height="42"></span><div class="pm"><b>UF Store</b><small>${timeAgo(p.created)}${p.pinned ? ' &bull; 📌 Pinned' : ''}</small></div>
  ${adm ? `<div class="padm"><button onclick="togglePin('${p.id}',${!p.pinned})">${p.pinned ? 'Unpin' : '📌 Pin'}</button><button class="r" onclick="delPost('${p.id}')">Delete</button></div>` : ''}</div>
  ${(p.title || p.text) ? `<div class="pbody"><h3>${esc(p.title)}</h3>${p.text ? `<p>${esc(p.text)}</p>` : ''}</div>` : ''}
  ${p.img ? `<div class="pimg"><img src="${esc(p.img)}" alt="${esc(p.title)}" decoding="async"></div>` : ''}
  ${hasVid ? `<div class="pv" id="pv_${p.id}"><button class="btn" onclick="playPost('${p.id}')">▶ Watch video</button></div>` : ''}
  <div class="pst"><span id="lc_${p.id}"></span><span class="pcc" id="cc_${p.id}" onclick="toggleCom('${p.id}')"></span></div>
  <div class="pact"><button id="lb_${p.id}" onclick="likePost('${p.id}')">👍 Like</button><button onclick="toggleCom('${p.id}')">💬 Comment</button></div>
  <div class="pcom" id="pc_${p.id}" style="display:none"></div></article>`;
}
function renderPosts() {
  const sec = $('postSec'), list = posts.slice(0, postShown);
  Object.keys(likeUnsubs).filter(id => !list.some(p => p.id === id)).forEach(id => { likeUnsubs[id](); comUnsubs[id](); delete likeUnsubs[id]; delete comUnsubs[id] });
  if (!list.length) { sec.style.display = 'none'; sec.innerHTML = ''; postKey = ''; return }
  sec.style.display = '';
  const key = list.map(p => [p.id, p.title, p.text, p.pinned, (p.img || '').length, p.video, p.vn, p.created?.seconds].join('|')).join('~') + '#' + posts.length + (isAdmin() ? 'A' : '');
  if (key === postKey) return; postKey = key;
  sec.innerHTML = list.map(postHTML).join('') + (posts.length > postShown ? '<button class="btn s more" onclick="postShown+=10;postKey=\'\';renderPosts()">Show more posts</button>' : '');
  list.forEach(p => { watchPost(p.id); updLike(p.id); updComCount(p.id); if (openCom[p.id]) { $('pc_' + p.id).style.display = ''; renderCom(p.id) } });
  reveal();
}
function updLike(id) {
  const a = likes[id] || [], mine = !!(me && a.includes(me.uid)), lc = $('lc_' + id), lb = $('lb_' + id); if (!lc) return;
  lc.textContent = a.length ? '👍 ' + a.length : ''; lb.classList.toggle('on', mine); lb.textContent = mine ? '👍 Liked' : '👍 Like';
}
function updComCount(id) { const n = (comments[id] || []).length, e = $('cc_' + id); if (e) e.textContent = n ? n + (n === 1 ? ' comment' : ' comments') : '' }
async function likePost(id) {
  if (needLogin()) return;
  const ref = db.collection('posts').doc(id).collection('likes').doc(me.uid), liked = (likes[id] || []).includes(me.uid);
  try { liked ? await ref.delete() : await ref.set({created: FV.serverTimestamp()}) } catch (e) { toast(postErr(e) || 'Could not update like.') }
}
function toggleCom(id) {
  openCom[id] = !openCom[id]; const box = $('pc_' + id); box.style.display = openCom[id] ? '' : 'none';
  if (openCom[id]) { renderCom(id); const i = box.querySelector('input'); if (i && me) i.focus() }
}
function renderCom(id) {
  const box = $('pc_' + id); if (!box) return;
  const old = box.querySelector('input'), val = old ? old.value : '', focus = old && document.activeElement === old;
  const can = c => isAdmin() || (me && c.uid === me.uid);
  box.innerHTML = (comments[id] || []).map(c => `<div class="cm"><span class="cav">${esc((c.name || 'U')[0].toUpperCase())}</span><div class="cb"><div class="cbub"><b>${esc(c.name || 'User')}</b><span>${esc(c.text)}</span></div><small>${timeAgo(c.created)}${can(c) ? ` &bull; <span class="cdel" onclick="delCom('${id}','${c.id}')">Delete</span>` : ''}</small></div></div>`).join('')
    + `<div class="cin"><input name="uf_cmt" maxlength="500" autocomplete="off" placeholder="${me ? 'Write a comment...' : 'Login to write a comment'}" onkeydown="if(event.key==='Enter')addCom('${id}',this)"><button type="button" onclick="addCom('${id}',this.previousElementSibling)">Send</button></div>`;
  const ni = box.querySelector('input'); ni.value = val; if (focus) ni.focus();
}
async function addCom(id, inp) {
  if (needLogin()) return;
  const text = inp.value.trim(); if (!text) return;
  inp.value = '';
  try { await db.collection('posts').doc(id).collection('comments').add({uid: me.uid, name: shortName(), text: text.slice(0, 500), created: FV.serverTimestamp()}) }
  catch (e) { inp.value = text; toast(postErr(e) || 'Comment could not be posted.') }
}
async function delCom(pid, cid) {
  if (!confirm('Delete this comment?')) return;
  try { await db.collection('posts').doc(pid).collection('comments').doc(cid).delete() } catch (e) { toast(postErr(e) || 'Could not delete the comment.') }
}
async function playPost(id) { /* video loads only on click, so the store opens fast */
  const p = posts.find(x => x.id === id); if (!p) return; let el = $('pv_' + id); if (!el) return;
  let v = vidInfo(p.video);
  if (!v && p.vn > 0) {
    el.classList.add('on'); el.innerHTML = '<div class="vload">⏳ Loading video... 0%</div>';
    try { const u = await fetchVid(p, pc => { const e = $('pv_' + id), f = e && e.firstChild; if (f && f.className === 'vload') f.textContent = '⏳ Loading video... ' + pc + '%' }); v = {t: 'file', src: u} }
    catch (e) { el = $('pv_' + id); if (el) el.innerHTML = `<div class="vload">${esc(vidErr(e))}</div>`; return }
    el = $('pv_' + id); if (!el) return;
  }
  if (!v) return;
  const h = vidHTML(v);
  el.innerHTML = v.t === 'file' ? h.replace('<video ', '<video autoplay ') : h.replace('playsinline=1', 'playsinline=1&amp;autoplay=1');
  el.classList.add('on');
}
function listPosts() {
  $('sL').innerHTML = posts.map(p => `<div class="row"><span>${p.pinned ? '📌 ' : ''}<b>${esc(p.title)}</b>${p.img ? ' <small>(photo)</small>' : ''}${p.video || p.vn ? ' <small>(🎬 video)</small>' : ''}<br><small class="muted">👍 ${(likes[p.id] || []).length} &bull; 💬 ${(comments[p.id] || []).length} &bull; Manage comments on the post itself (Delete link under each comment)</small></span><span style="display:flex;gap:6px"><button class="btn s" style="width:auto" onclick="togglePin('${p.id}',${!p.pinned})">${p.pinned ? 'Unpin' : 'Pin to top'}</button><button class="btn r" style="width:auto" onclick="delPost('${p.id}')">Delete</button></span></div>`).join('') || '<p class="muted">No posts yet.</p>';
}
async function addPost() {
  if (!isAdmin()) return toast('Only the admin can post.');
  const title = $('sT').value.trim(), text = $('sX').value.trim(), video = $('sV').value.trim(), f = $('sI').files[0], vf = $('sVf').files[0], pinned = $('sPin').checked;
  if (!title) return toast('Please write a post title.');
  if (video && !vidInfo(video)) return toast('Video link not supported. Use a YouTube, Facebook, Google Drive or direct .mp4 link (starting with https://).');
  const vErr = vidCheck(vf); if (vErr) return toast(vErr);
  $('btnPost').disabled = true; toast('Publishing post...');
  try {
    const img = f ? await fitImg(f, 1200, .82, 500000) : '';
    const ref = await db.collection('posts').add({title, text, video, img: img || '', pinned, created: FV.serverTimestamp()});
    let vmsg = '';
    if (vf) { try { await ref.update(await saveVideo(ref.id, vf)) } catch (e) { console.error(e); await delVid(ref.id, Math.ceil(vf.size * 1.37 / VCH) + 1).catch(() => {}); vmsg = e.code === 'permission-denied' ? ' Video was NOT saved: add the vchunks rule in Firestore.' : ' Video could not be uploaded.' } }
    ['sT', 'sX', 'sV', 'sI', 'sVf'].forEach(i => $(i).value = ''); toast((pinned ? 'Post published and pinned to the top.' : 'Post published.') + vmsg);
  } catch (e) { toast(postErr(e) || 'Post could not be published: ' + (e.code || e.message)) }
  $('btnPost').disabled = false;
}
const togglePin = (id, v) => db.collection('posts').doc(id).update({pinned: v}).then(() => toast(v ? 'Post pinned to the top.' : 'Post unpinned.')).catch(e => toast(postErr(e) || 'Could not update the post.'));
async function delPost(id) {
  if (!confirm('Delete this post with all its likes and comments?')) return;
  try {
    const ref = db.collection('posts').doc(id), p = posts.find(x => x.id === id);
    for (const sub of ['comments', 'likes']) { const s = await ref.collection(sub).get(); for (let i = 0; i < s.docs.length; i += 400) { const b = db.batch(); s.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit() } }
    if (p && p.vn) await delVid(id, p.vn);
    await ref.delete(); toast('Post deleted.');
  } catch (e) { toast(postErr(e) || 'Could not delete the post.') }
}

/* Scroll-reveal animation */
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), {threshold: .12, rootMargin: '0px 0px -40px 0px'}) : null;
function reveal() { document.querySelectorAll('.rv:not(.in)').forEach(el => io ? io.observe(el) : el.classList.add('in')) }
reveal();

/* Scroll progress bar, header shrink, back-to-top, hero parallax */
let raf = 0;
function onScroll() {
  const y = window.scrollY, h = document.documentElement.scrollHeight - innerHeight;
  $('prog').style.width = (h > 0 ? y / h * 100 : 0) + '%';
  document.querySelector('header').classList.toggle('sm', y > 40);
  $('toTop').classList.toggle('on', y > 700);
  if (y < 900) $('hero').style.setProperty('--py', (y * .12) + 'px');
}
window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll() }) }, {passive: true});
onScroll();
updCart();

/* Visitor location + user tracking (admin sees it in Admin Panel > Visitors / Users) */
const devType = () => /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop';
async function getGeo() {
  try { const c = JSON.parse(sessionStorage.getItem('uf_geo') || 'null'); if (c) return c } catch {}
  const tryF = async (url, map) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4500); try { return map(await (await fetch(url, {signal: ctl.signal})).json()) } catch { return null } finally { clearTimeout(t) } };
  const g = (await tryF('https://ipapi.co/json/', j => j && j.country_name ? {city: j.city || '', region: j.region || '', country: j.country_name} : null))
    || (await tryF('https://ipwho.is/', j => j && j.success ? {city: j.city || '', region: j.region || '', country: j.country || ''} : null))
    || {city: '', region: '', country: 'Unknown'};
  try { sessionStorage.setItem('uf_geo', JSON.stringify(g)) } catch {}
  return g;
}
const place = o => [o.city, o.region, o.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ') || 'Unknown';
let visitDone = false;
async function trackUser(u) {
  const isAdm = u && (u.email || '').toLowerCase() === CFG.ADMIN_EMAIL.toLowerCase();
  if (isAdm) return; /* admin's own visits are not counted */
  let g; try { g = await getGeo() } catch { g = {city: '', region: '', country: 'Unknown'} }
  if (!visitDone) { visitDone = true; try { if (!sessionStorage.getItem('uf_v')) { sessionStorage.setItem('uf_v', '1'); db.collection('visits').add({...g, device: devType(), uid: u ? u.uid : '', email: u ? (u.email || '').toLowerCase() : '', ref: (document.referrer || '').slice(0, 120), created: FV.serverTimestamp()}).catch(() => {}) } } catch {} }
  if (u) { try { if (!sessionStorage.getItem('uf_u' + u.uid)) { sessionStorage.setItem('uf_u' + u.uid, '1'); db.collection('users').doc(u.uid).set({name: u.displayName || '', email: (u.email || '').toLowerCase(), lastLogin: FV.serverTimestamp(), city: g.city, region: g.region, country: g.country, device: devType()}, {merge: true}).catch(() => {}) } } catch {} }
}
const dt2 = t => t && t.toDate ? t.toDate().toLocaleString() : '';
function listUsers() {
  const l = [...usersL].sort((a, b) => ((b.lastLogin || b.created)?.seconds || 0) - ((a.lastLogin || a.created)?.seconds || 0));
  $('tU').innerHTML = `<h4>👥 Registered Users (${l.length})</h4><p class="muted">Users appear here with email, location and last login. Older users show up after their next login.</p>${blockedHTML()}` +
    (l.map(u => `<div class="row" style="align-items:flex-start"><span><b>${esc(u.name || 'No name')}</b><br><a href="mailto:${esc(u.email)}">${esc(u.email)}</a><br><small class="muted">📍 ${esc(place(u))}${u.device ? ' &bull; ' + esc(u.device) : ''}<br>Joined: ${dt2(u.created) || '-'} &bull; Last login: ${dt2(u.lastLogin) || '-'}</small></span>${userActs(u.id, u.email)}</div>`).join('') || '<p class="muted">No users yet.</p>');
}
function listVisits() {
  const today = new Date().setHours(0, 0, 0, 0), cnt = {};
  visits.forEach(v => { const k = place(v); cnt[k] = (cnt[k] || 0) + 1 });
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $('tV').innerHTML = `<h4>🌍 Visitors (last ${visits.length})</h4><p class="muted">Today: <b>${visits.filter(v => (v.created?.seconds || 9e9) * 1000 >= today).length}</b> visits &bull; Location is approximate (from IP, city level). Each visit counts once per browser session.</p>` +
    `<div class="chips">${top.map(([k, n]) => `<span class="chip">📍 ${esc(k)} <b>${n}</b></span>`).join('')}</div>` +
    (visits.map(v => `<div class="row"><span>📍 <b>${esc(place(v))}</b> <small class="muted">&bull; ${esc(v.device || '')}</small><br><small class="muted">${v.email ? '👤 ' + esc(v.email) : 'Guest (not logged in)'}${v.ref ? ' &bull; from ' + esc(v.ref.replace(/^https?:\/\//, '').split('/')[0]) : ''}</small></span><small class="muted" style="text-align:right">${dt2(v.created)}</small></div>`).join('') || '<p class="muted">No visits recorded yet.</p>');
}


/* =====================================================================
   v3: product likes (heart), reviews, admin block/delete, UI effects
   ===================================================================== */
const HEART = '<svg class="hs" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
const heartBtn = (id, cls) => `<button type="button" class="lk ${cls}" data-lk="${id}" aria-pressed="false" aria-label="Like this product" onclick="likeProduct('${id}',this)">${HEART}<span class="n"></span></button>`;
const reduceMo = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const isBl = id => blockedList.some(b => b.id === id);

/* one listener for all likes and one for all reviews (cheap for a small store) */
db.collection('plikes').limit(5000).onSnapshot(s => {
  plikes = {}; s.docs.forEach(d => { const x = d.data(); if (x.pid && x.uid) (plikes[x.pid] = plikes[x.pid] || []).push(x.uid) }); updAllLikes();
}, e => console.warn('Likes could not be loaded', e));
db.collection('reviews').orderBy('created', 'desc').limit(1000).onSnapshot(s => {
  revAll = s.docs.map(d => ({id: d.id, ...d.data({serverTimestamps: 'estimate'})}));
  reviews = {}; revAll.forEach(r => (reviews[r.pid] = reviews[r.pid] || []).push(r));
  $('nr').textContent = revAll.length; updAllLikes(); renderRev(); if (adminTabOn('tR')) listRevs();
}, e => console.warn('Reviews could not be loaded', e));

function updAllLikes() {
  document.querySelectorAll('[data-lk]').forEach(b => {
    const id = b.dataset.lk, a = plikes[id] || [], mine = !!(me && a.includes(me.uid));
    b.classList.toggle('on', mine); b.setAttribute('aria-pressed', mine);
    const n = b.querySelector('.n'); if (n) n.textContent = a.length || '';
  });
  document.querySelectorAll('[data-rc]').forEach(el => { el.textContent = (reviews[el.dataset.rc] || []).length });
  document.querySelectorAll('[data-rt]').forEach(el => { el.innerHTML = starsHTML(el.dataset.rt) }); updWish();
  const c = $('pdRevC'); if (c && curP) { const n = (reviews[curP.id] || []).length; c.textContent = n ? '(' + n + ')' : '' }
}
function heartBurst(btn) {
  if (!btn || reduceMo()) return;
  for (let i = 0; i < 7; i++) {
    const h = document.createElement('i'), a = (Math.PI * 2 * i) / 7 + Math.random() * .6, d = 26 + Math.random() * 16;
    h.className = 'bh'; h.textContent = '❤'; h.style.setProperty('--x', Math.cos(a) * d + 'px'); h.style.setProperty('--y', Math.sin(a) * d - 8 + 'px');
    btn.appendChild(h); setTimeout(() => h.remove(), 750);
  }
}
async function likeProduct(id, btn) {
  if (needLogin()) return;
  if (blockedMe) return toast(BLOCK_MSG);
  const a = plikes[id] = plikes[id] || [], liked = a.includes(me.uid), ref = db.collection('plikes').doc(id + '_' + me.uid);
  if (liked) plikes[id] = a.filter(u => u !== me.uid); else { a.push(me.uid); heartBurst(btn) }
  updAllLikes();
  try { liked ? await ref.delete() : await ref.set({pid: id, uid: me.uid, created: FV.serverTimestamp()}) }
  catch (e) {
    if (liked) (plikes[id] = plikes[id] || []).push(me.uid); else plikes[id] = (plikes[id] || []).filter(u => u !== me.uid);
    updAllLikes(); toast(e && e.code === 'permission-denied' ? (blockedMe ? BLOCK_MSG : 'Permission denied: publish the Firestore rules (see firestore.rules).') : 'Could not update like.');
  }
}

/* Reviews inside the product window */
function renderRev() {
  const box = $('pdRevL'), f = $('pdRevF'); if (!box || !curP) return;
  const id = curP.id, list = reviews[id] || [], adm = isAdmin();
  $('pdRevN').innerHTML = list.length ? '(' + list.length + ')' + (ratingAvg(id) ? ` <span class="avg">★ ${ratingAvg(id).toFixed(1)}</span>` : '') : '';
  box.innerHTML = list.map(r => {
    const own = me && r.uid === me.uid, can = adm || own;
    return `<div class="cm rvi"><span class="cav">${esc((r.name || 'U')[0].toUpperCase())}</span><div class="cb"><div class="cbub"><b>${esc(r.name || 'User')}</b>${r.rating ? `<i class="stv">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</i>` : ''}<span>${esc(r.text)}</span></div><small>${timeAgo(r.created)}${can ? ` &bull; <span class="cdel" onclick="delReview('${r.id}')">Delete</span>` : ''}${adm && !own ? (isBl(r.uid) ? ' &bull; <span class="blkd">🚫 Blocked</span>' : ` &bull; <span class="cdel" onclick="blockUser('${r.uid}')">Block user</span>`) : ''}</small></div></div>`;
  }).join('') || '<p class="muted rv-empty">No reviews yet. Be the first to share your experience!</p>';
  const fk = (me ? me.uid : '-') + (blockedMe ? 'B' : '') + '|' + id;
  if (f.dataset.k !== fk) {
    f.dataset.k = fk; rvRate = 0;
    f.innerHTML = !me ? '<button type="button" class="btn s" onclick="openAuth()">Login to write a review</button>'
      : blockedMe ? `<div class="blk">🚫 ${esc(BLOCK_MSG)}</div>`
      : `<div class="stin" id="rvStars" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-v="${n}" aria-label="${n} star" onclick="setRate(${n})">★</button>`).join('')}</div>` + '<textarea id="rvT" rows="2" maxlength="500" placeholder="Write your review..."></textarea><button type="button" class="btn" id="rvB" onclick="addReview()">Post review</button>';
  }
}
async function addReview() {
  if (needLogin()) return;
  if (blockedMe) return toast(BLOCK_MSG);
  const t = $('rvT'), text = t.value.trim();
  if (!rvRate) return toast('Please select a star rating first.');
  if (!text) return toast('Please write your review first.');
  if (Date.now() - lastRev < 8000) return toast('Please wait a few seconds before posting again.');
  lastRev = Date.now(); const b = $('rvB'); b.disabled = true;
  try { await db.collection('reviews').add({pid: curP.id, uid: me.uid, name: shortName(), rating: rvRate, text: text.slice(0, 500), created: FV.serverTimestamp()}); t.value = ''; setRate(0); toast('Thanks! Your review has been posted ✔') }
  catch (e) { toast(e && e.code === 'permission-denied' ? (blockedMe ? BLOCK_MSG : 'Permission denied: publish the Firestore rules (see firestore.rules).') : 'Review could not be posted.') }
  b.disabled = false;
}
async function delReview(rid) {
  if (!confirm('Delete this review?')) return;
  try { await db.collection('reviews').doc(rid).delete(); toast('Review deleted.') } catch (e) { toast(postErr(e) || 'Could not delete the review.') }
}

/* Admin: block / unblock users */
async function blockUser(uid) {
  if (!isAdmin()) return;
  if (uid === me.uid) return toast('You cannot block yourself.');
  const u = usersL.find(x => x.id === uid) || {}, r = revAll.find(x => x.uid === uid) || {}, name = u.name || r.name || '';
  if (!confirm(`Block ${name || 'this user'}? They will no longer be able to like, review or place orders.`)) return;
  try { await db.collection('blocked').doc(uid).set({name, email: u.email || '', created: FV.serverTimestamp()}); toast('User blocked 🚫') } catch (e) { toast(postErr(e) || 'Could not block the user.') }
}
async function unblockUser(uid) {
  if (!isAdmin()) return;
  try { await db.collection('blocked').doc(uid).delete(); toast('User unblocked ✔') } catch (e) { toast(postErr(e) || 'Could not unblock the user.') }
}
const userActs = (uid, email) => (email || '').toLowerCase() === CFG.ADMIN_EMAIL.toLowerCase() ? '' : `<span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${isBl(uid) ? `<span class="blkd">🚫 Blocked</span><button class="btn s" style="width:auto" onclick="unblockUser('${uid}')">Unblock</button>` : `<button class="btn r" style="width:auto" onclick="blockUser('${uid}')">🚫 Block</button>`}</span>`;
function blockedHTML() {
  if (!blockedList.length) return '';
  return `<div class="blkbox"><b>🚫 Blocked users (${blockedList.length})</b>${blockedList.map(b => `<div class="row"><span>${esc(b.name || 'User')}${b.email ? ' <small class="muted">' + esc(b.email) + '</small>' : ''}</span><button class="btn s" style="width:auto" onclick="unblockUser('${b.id}')">Unblock</button></div>`).join('')}</div>`;
}
function listRevs() {
  $('nr').textContent = revAll.length;
  $('tR').innerHTML = `<h4>⭐ All reviews (${revAll.length})</h4><p class="muted">Delete any review, or block a user who keeps misbehaving. Blocked users cannot like, review or order.</p>` +
    (revAll.map(r => { const p = products.find(x => x.id === r.pid), own = r.uid === me.uid;
      return `<div class="row" style="align-items:flex-start"><span><b>${esc(r.name || 'User')}</b> <small class="muted">on ${esc(p ? p.name : 'deleted product')} &bull; ${timeAgo(r.created)}</small><br>${esc(r.text)}</span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn r" style="width:auto" onclick="delReview('${r.id}')">Delete</button>${own ? '' : isBl(r.uid) ? `<button class="btn s" style="width:auto" onclick="unblockUser('${r.uid}')">Unblock</button>` : `<button class="btn r" style="width:auto" onclick="blockUser('${r.uid}')">🚫 Block</button>`}</span></div>`;
    }).join('') || '<p class="muted">No reviews yet.</p>');
}

/* Animations & polish */
function flyToCart(id) {
  try {
    if (reduceMo()) return;
    const inModal = $('mProduct').classList.contains('on') && curP && curP.id === id;
    const src = inModal ? document.querySelector('#pdTrack img:nth-child(' + (Math.max(curImg, 0) + 1) + ')') : document.querySelector(`[data-pid="${id}"] .img img`), tgt = [document.querySelector('.cartbtn'), document.querySelector('.bn .cartc')].find(e => e && e.getBoundingClientRect().width);
    if (!src || !tgt || !src.src) return;
    const a = src.getBoundingClientRect(), b = tgt.getBoundingClientRect(); if (!a.width || !b.width) return;
    const f = document.createElement('img'); f.src = src.src; f.className = 'fly'; f.alt = '';
    f.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    document.body.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.06)`; f.style.opacity = '.5' }));
    setTimeout(() => { f.remove(); tgt.classList.remove('wig'); void tgt.offsetWidth; tgt.classList.add('wig') }, 760);
  } catch {}
}
function confetti() {
  if (reduceMo()) return;
  const c = document.createElement('div'), cols = ['#f85606', '#f5c26b', '#25d366', '#ef233c', '#3b82f6', '#fff']; c.className = 'conf';
  for (let i = 0; i < 44; i++) { const e = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260; e.style.setProperty('--x', Math.cos(a) * d + 'px'); e.style.setProperty('--y', Math.sin(a) * d + 160 + 'px'); e.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg'); e.style.setProperty('--c', cols[i % cols.length]); e.style.animationDelay = Math.random() * .15 + 's'; c.appendChild(e) }
  document.body.appendChild(c); setTimeout(() => c.remove(), 1900);
}
document.addEventListener('pointerdown', e => { /* ripple on buttons */
  const b = e.target.closest && e.target.closest('.btn, .rvb, .bn button'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), s = document.createElement('span');
  s.className = 'rip'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(s); setTimeout(() => s.remove(), 650);
});
if (window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches) { /* soft 3D tilt on product cards */
  const g = $('grid');
  g.addEventListener('pointermove', e => { const c = e.target.closest('.card'); if (!c || c.classList.contains('sk')) return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.setProperty('--ry', (x * 6) + 'deg'); c.style.setProperty('--rx', (-y * 6) + 'deg') });
  g.addEventListener('pointerout', e => { const c = e.target.closest('.card'); if (c && !c.contains(e.relatedTarget)) { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg') } });
}
function spyNav() { /* highlight the current section in the menu */
  const y = scrollY + 150; let cur = 'home';
  [['saleSec', 'sale'], ['products', 'products'], ['contact', 'contact']].forEach(([id, k]) => { const el = $(id); if (el && el.offsetParent !== null && el.getBoundingClientRect().top + scrollY <= y) cur = k });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = 'contact';
  document.querySelectorAll('[data-sec]').forEach(a => a.classList.toggle('act', a.dataset.sec === cur));
}
addEventListener('scroll', () => requestAnimationFrame(spyNav), {passive: true}); spyNav();
updAllLikes();


/* ===== v5: product photo carousel - the photo follows your finger (swipe), mouse drag, arrows, keyboard ===== */
let galLock = 0, galRaf = 0;
const galOrder = () => { const o = curImgs.map((_, i) => i); if (curP && ((curP.video && vidInfo(curP.video)) || curP.vn > 0)) o.push(-1); return o };
function syncTrack() { /* builds the slides once, then only scrolls to the wanted photo */
  const tr = $('pdTrack'), p = curP, k = p.id + '|' + curImgs.length + '|' + (curImgs[0] || '').length;
  let fresh = false;
  if (tr.dataset.k !== k) { tr.dataset.k = k; fresh = true; tr.innerHTML = curImgs.map(im => `<img src="${esc(im)}" alt="${esc(p.name || '')}" draggable="false" decoding="async">`).join('') }
  const w = tr.clientWidth, idx = Math.max(0, Math.min(curImg, curImgs.length - 1)); if (!w) return;
  if (Math.round(tr.scrollLeft / w) !== idx) { galLock = Date.now() + 650; tr.scrollTo({left: idx * w, behavior: (fresh || tr.dataset.vis !== '1') ? 'auto' : 'smooth'}) }
  tr.dataset.vis = '1';
}
function markThumb() {
  document.querySelectorAll('#pdThumbs img').forEach((t, i) => t.classList.toggle('on', i === curImg));
  const a = document.querySelector('#pdThumbs img.on'); if (a) a.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'smooth'});
}
function updGal() {
  if (!curP) return;
  const o = galOrder(), total = Math.max(curImgs.length, imgCount(curP)), many = total + (o.includes(-1) ? 1 : 0) > 1;
  $('pdPrev').style.display = $('pdNext').style.display = $('pdCnt').style.display = many ? '' : 'none';
  $('pdCnt').textContent = curImg === -1 ? '▶ Video' : (curImg + 1) + ' / ' + total;
}
function goImg(d) { /* arrows + keyboard */
  if (!curP) return;
  const o = galOrder();
  if (o.length < 2) { if (imgCount(curP) > 1) toast('Loading photos...'); return }
  curImg = o[(o.indexOf(curImg) + d + o.length) % o.length]; showProduct();
}
(() => {
  const tr = $('pdTrack'); let down = false, x0 = 0, s0 = 0, moved = 0;
  tr.addEventListener('scroll', () => { /* finger swipe: update counter + thumbnail when the photo settles */
    if (Date.now() < galLock || curImg === -1) return;
    cancelAnimationFrame(galRaf);
    galRaf = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / (tr.clientWidth || 1)); if (i !== curImg && i >= 0 && i < curImgs.length) { curImg = i; markThumb(); updGal() } });
  }, {passive: true});
  tr.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; x0 = e.clientX; s0 = tr.scrollLeft; moved = 0; tr.classList.add('drag'); tr.style.scrollSnapType = 'none'; try { tr.setPointerCapture(e.pointerId) } catch {} });
  tr.addEventListener('pointermove', e => { if (!down) return; moved = e.clientX - x0; tr.scrollLeft = s0 - moved });
  const end = () => {
    if (!down) return; down = false; tr.classList.remove('drag');
    const w = tr.clientWidth || 1; let i = Math.round(s0 / w); if (Math.abs(moved) > 50) i += moved < 0 ? 1 : -1;
    i = Math.max(0, Math.min(curImgs.length - 1, i)); tr.style.scrollSnapType = ''; curImg = i; galLock = Date.now() + 650;
    tr.scrollTo({left: i * w, behavior: 'smooth'}); markThumb(); updGal();
  };
  tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
})();
document.addEventListener('keydown', e => {
  if (!$('mProduct').classList.contains('on') || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
  if (e.key === 'ArrowRight') goImg(1); else if (e.key === 'ArrowLeft') goImg(-1);
});


/* =====================================================================
   v6: star ratings, checkout totals, policies, wishlist, dashboard
   ===================================================================== */
function ratingsOf(id) { return (reviews[id] || []).filter(r => r.rating >= 1 && r.rating <= 5) }
function ratingAvg(id) { const a = ratingsOf(id); return a.length ? a.reduce((t, r) => t + r.rating, 0) / a.length : 0 }
function starsHTML(id) {
  const a = ratingsOf(id); if (!a.length) return '';
  const v = ratingAvg(id);
  return `<span class="stbar" style="--p:${(v / 5 * 100).toFixed(0)}%" aria-hidden="true">★★★★★</span> <small>${v.toFixed(1)} (${a.length})</small>`;
}
function setRate(n) {
  rvRate = n;
  document.querySelectorAll('#rvStars button').forEach(b => b.classList.toggle('on', +b.dataset.v <= n));
}

/* Checkout: subtotal, delivery, total */
function feeFor(sub) {
  if (typeof CFG.DELIVERY_FEE !== 'number') return null; /* not set: confirmed on WhatsApp */
  return CFG.FREE_DELIVERY_ABOVE && sub >= CFG.FREE_DELIVERY_ABOVE ? 0 : CFG.DELIVERY_FEE;
}
function summaryHTML(sub) {
  const fee = feeFor(sub), dl = fee === null ? '<small>Confirmed on WhatsApp</small>' : fee ? 'Rs. ' + fmt(fee) : '<b style="color:#16a34a">FREE</b>';
  const left = typeof CFG.DELIVERY_FEE === 'number' && CFG.FREE_DELIVERY_ABOVE && sub < CFG.FREE_DELIVERY_ABOVE ? `<small class="muted">Add Rs. ${fmt(CFG.FREE_DELIVERY_ABOVE - sub)} more for free delivery</small>` : '';
  return `<div class="sum"><div><span>Subtotal</span><span>Rs. ${fmt(sub)}</span></div><div><span>Delivery</span><span>${dl}</span></div><div class="tot"><span>Total${fee === null ? ' <small class="muted">(+ delivery)</small>' : ''}</span><span>Rs. ${fmt(sub + (fee || 0))}</span></div>${left}</div>`;
}

/* Policy pages */
const POLICIES = {
  ship: ['🚚 Shipping & Delivery', () => `<p>UF Store delivers <b>all over Pakistan</b>.</p><h4>How it works</h4><ul><li>After you place an order, our team confirms it with you on WhatsApp or by phone before dispatch. Please keep your phone reachable and give a complete address.</li><li>Delivery time and charges depend on your city. ${typeof CFG.DELIVERY_FEE === 'number' ? (CFG.DELIVERY_FEE ? 'Delivery charge: Rs. ' + fmt(CFG.DELIVERY_FEE) + (CFG.FREE_DELIVERY_ABOVE ? ', free above Rs. ' + fmt(CFG.FREE_DELIVERY_ABOVE) : '') + '.' : 'Delivery is free.') : 'They are confirmed with you when your order is confirmed.'}</li><li>You can track your order status anytime from <b>My Orders</b>.</li></ul><h4>Payment</h4><ul><li><b>Cash on Delivery:</b> pay when the parcel reaches you. Please check the parcel before paying.</li><li><b>Easypaisa / JazzCash (advance):</b> send payment only to ${esc(CFG.PAY_NUMBER)} (${esc(CFG.PAY_TITLE)}) and enter the Transaction ID at checkout. Orders are processed after payment is verified.</li></ul>`],
  return: ['↩️ Return & Refund Policy', () => `<p>We want you to be happy with your purchase.</p><h4>When you can request a return</h4><ul><li>You received a wrong, damaged or defective item.</li><li>Contact us on WhatsApp within <b>${CFG.RETURN_DAYS} days</b> of delivery with your Order ID and clear photos or a video of the item and parcel.</li><li>The item should be unused and in its original packaging.</li></ul><h4>What happens next</h4><ul><li>Our team reviews your request and arranges a replacement or refund, depending on the case.</li><li>Refunds for advance payments are sent back to the same Easypaisa / JazzCash account.</li></ul><p>Contact: <a href="https://wa.me/${CFG.WHATSAPP}" target="_blank" rel="noopener">WhatsApp ${esc(CFG.PAY_NUMBER)}</a></p>`],
  privacy: ['🔒 Privacy Policy', () => `<p>Your privacy matters to us.</p><h4>What we collect</h4><ul><li>Account details: name and email address.</li><li>Order details: name, phone number, delivery address, city, items and payment method.</li><li>Basic visit information (such as approximate location and device type) to keep the store secure and improve it.</li><li>Likes and reviews you post on products.</li><li>Your location, only if you allow it in your browser: it is used to fill in your delivery address, and the map pin is saved with that order so we can deliver correctly. You can always edit or type the address yourself.</li></ul><h4>How we use it</h4><ul><li>To confirm, deliver and support your orders.</li><li>To protect the store from misuse.</li></ul><h4>Storage and sharing</h4><ul><li>Data is stored with Google Firebase. The store owner can see your orders and account details to process them.</li><li>We do not sell your personal data.</li><li>To ask for your data to be removed, message us on WhatsApp.</li></ul>`],
  terms: ['📄 Terms & Conditions', () => `<ul><li>All orders are subject to availability and confirmation by UF Store.</li><li>Prices and availability may change without notice. The price shown at checkout applies to your order.</li><li>Please give correct phone number and address. We may cancel orders with wrong or incomplete details.</li><li>Product photos are for illustration; slight variations in colour may occur.</li><li>Reviews and comments must be respectful and truthful. Accounts that misuse likes, reviews or orders may be blocked.</li><li>By placing an order you agree to these terms and to our Shipping, Return and Privacy policies.</li></ul>`]
};
function openPolicy(k) {
  const p = POLICIES[k]; if (!p) return;
  $('polT').textContent = p[0]; $('polB').innerHTML = p[1](); op('mPolicy');
}

/* Wishlist = products you liked (♡) */
function wishIds() { return me ? Object.keys(plikes).filter(id => plikes[id].includes(me.uid)) : [] }
function updWish() {
  const n = wishIds().length;
  ['wc', 'wc2'].forEach(k => { const e = $(k); if (e) { e.textContent = n; e.style.display = n ? '' : 'none' } });
  if ($('mWish') && $('mWish').classList.contains('on')) renderWish();
}
function openWish() { if (!me) { toast('Please login to save products in your wishlist.'); return openAuth() } renderWish(); op('mWish') }
function renderWish() {
  const ps = wishIds().map(id => products.find(p => p.id === id)).filter(Boolean);
  $('wishL').innerHTML = ps.map(p => `<div class="row">${thumbOf(p) ? `<img class="ci" src="${esc(thumbOf(p))}" alt="">` : ''}<span style="flex:1"><b>${esc(p.name)}</b><br><small>${priceHTML(p)}</small><br><span style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn s" style="width:auto;padding:7px 12px" onclick="cl('mWish');openProduct('${p.id}')">View</button><button class="btn" style="width:auto;padding:7px 12px" ${p.soldOut ? 'disabled' : ''} onclick="addCart('${p.id}')">${p.soldOut ? 'Sold out' : '+ Cart'}</button></span></span><button class="x2" aria-label="Remove from wishlist" onclick="likeProduct('${p.id}')">♥</button></div>`).join('') || '<p class="muted" style="text-align:center;padding:30px 0">Your wishlist is empty.<br>Tap the ♡ on any product to save it here.</p>';
}

/* Admin dashboard */
function listDash() {
  const od = adminOrders, live = od.filter(o => o.status !== 'Cancelled'), dl = od.filter(o => o.status === 'Delivered');
  const sum = a => a.reduce((t, o) => t + (+o.total || 0), 0), cnt = st => od.filter(o => o.status === st).length;
  const ms = o => o.created && o.created.toMillis ? o.created.toMillis() : 0;
  const per = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); const a = d.getTime(), os = live.filter(o => ms(o) >= a && ms(o) < a + 864e5); return {d, n: os.length, rev: sum(os)} });
  const mx = Math.max(1, ...per.map(x => x.rev)), top = {};
  live.forEach(o => (o.items || []).forEach(i => { const t = top[i.name] = top[i.name] || {q: 0, r: 0}; t.q += +i.qty || 0; t.r += (+i.qty || 0) * (+i.price || 0) }));
  const topL = Object.entries(top).sort((a, b) => b[1].q - a[1].q).slice(0, 5), sold = products.filter(p => p.soldOut), likesN = Object.values(plikes).reduce((t, a) => t + a.length, 0);
  const cards = [['💰', 'Delivered revenue', 'Rs. ' + fmt(sum(dl))], ['📈', 'Total sales (not cancelled)', 'Rs. ' + fmt(sum(live))], ['🧾', 'Orders', od.length], ['🆕', 'New orders', cnt('New')], ['📦', 'Confirmed + Shipped', cnt('Confirmed') + cnt('Shipped')], ['✅', 'Delivered', cnt('Delivered')], ['❌', 'Cancelled', cnt('Cancelled')], ['👥', 'Customers', usersL.length], ['🛍️', 'Products', products.length], ['⛔', 'Sold out', sold.length], ['⭐', 'Reviews', revAll.length], ['♥', 'Product likes', likesN], ['🌍', 'Visits logged', visits.length]];
  $('tD').innerHTML = `<h4>📊 Dashboard</h4><p class="muted">Based on your latest ${od.length} orders.</p><div class="dash">${cards.map(c => `<div class="dc"><span>${c[0]}</span><b>${c[2]}</b><small>${c[1]}</small></div>`).join('')}</div>
  <h4>Last 7 days (sales, not cancelled)</h4><div class="bars">${per.map(x => `<div class="bar"><small>${x.rev ? Math.round(x.rev / 1000 * 10) / 10 + 'k' : ''}</small><i style="height:${Math.max(3, x.rev / mx * 100)}%" title="${x.n} orders, Rs. ${fmt(x.rev)}"></i><small>${x.d.toLocaleDateString('en-US', {weekday: 'short'})}</small></div>`).join('')}</div>
  <h4>🔥 Best sellers</h4>${topL.map(t => `<div class="row"><span>${esc(t[0])}</span><span><b>${t[1].q}</b> sold &bull; Rs. ${fmt(t[1].r)}</span></div>`).join('') || '<p class="muted">No sales yet.</p>'}
  <h4>⛔ Sold-out products</h4>${sold.map(p => `<div class="row"><span>${esc(p.name)}</span></div>`).join('') || '<p class="muted">Nothing is sold out.</p>'}`;
}


/* =====================================================================
   v7: app-style home - banner slider, category chips, admin banners
   ===================================================================== */
function catOf(p) { return p.cat || 'Other' }
function fillCatSelects() {
  const o = CFG.CATEGORIES.map(c => `<option value="${esc(c[0])}">${c[1]} ${esc(c[0])}</option>`).join('');
  ['pC', 'eC'].forEach(id => { const e = $(id); if (e) { e.innerHTML = o; e.value = 'Other' } });
}
function renderCats() {
  const used = new Set(products.map(catOf)), list = CFG.CATEGORIES.filter(c => used.has(c[0]));
  const html = list.length < 2 ? '' : [['', '🛍️', 'All']].concat(list.map(c => [c[0], c[1], c[0]])).map(c => `<button type="button" class="cat ${curCat === c[0] ? 'on' : ''}" onclick="pickCat('${esc(c[0])}')"><i>${c[1]}</i><span>${esc(c[2])}</span></button>`).join('');
  ['catsTop', 'catsBar'].forEach(id => { const e = $(id); if (!e || e.dataset.h === html) return; const x = e.scrollLeft; e.dataset.h = html; e.innerHTML = html; e.scrollLeft = x });
  const side = [['', '🛍️', 'All Products', products.length]].concat(list.map(c => [c[0], c[1], c[0], products.filter(p => catOf(p) === c[0]).length]));
  const sh = `<div class="cs-in"><h4>Categories</h4>${side.map(c => `<button type="button" class="cs ${curCat === c[0] ? 'on' : ''}" onclick="pickCat('${esc(c[0])}')"><i>${c[1]}</i><span>${esc(c[2])}</span><em>${c[3]}</em><b>&#8250;</b></button>`).join('')}</div>`;
  const sd = $('catSide'); if (sd && sd.dataset.h !== sh) { sd.dataset.h = sh; sd.innerHTML = sh }
  $('secT').textContent = curCat || 'All Products';
}
function pickCat(c) { curCat = c; render(true); $('products').scrollIntoView({behavior: 'smooth', block: 'start'}) }
const goProducts = () => $('products').scrollIntoView({behavior: 'smooth', block: 'start'});

/* Banners (admin uploads them in Admin Panel > Banners; default slides show until then) */
let bannersL = [], bnPause = 0;
const BN_DEF = [['b1', 'Premium Products', 'Delivered all over Pakistan', 'Shop Now', '🛍️'], ['b2', 'Cash on Delivery', 'Pay when your parcel reaches you', 'Order Now', '💵'], ['b3', '100% Original', 'Quality you can trust, every time', 'Explore', '✅']];
db.collection('banners').orderBy('created', 'desc').limit(8).onSnapshot(s => {
  bannersL = s.docs.map(d => ({id: d.id, ...d.data({serverTimestamps: 'estimate'})})); renderBanners(); if (adminTabOn('tB')) listBanners();
}, e => { console.warn('Banners could not be loaded', e); renderBanners() });
function renderBanners() {
  const t = $('bnrT'); if (!t) return;
  const real = bannersL.filter(b => b.img);
  document.body.classList.toggle('hasbn', real.length > 0);
  const html = real.length ? real.map(b => `<div class="bs" onclick="bnClick('${esc(b.pid || '')}')"><img src="${esc(b.img)}" alt="${esc(b.title || 'UF Store offer')}" draggable="false" decoding="async">${b.title ? `<span class="bt">${esc(b.title)}</span>` : ''}</div>`).join('')
    : BN_DEF.map(c => `<div class="bs bd ${c[0]}" onclick="goProducts()"><div class="bd-t"><h2>${c[1]}</h2><p>${c[2]}</p><span class="btn">${c[3]}</span></div><i class="bd-i" aria-hidden="true">${c[4]}</i></div>`).join('');
  if (t.dataset.h !== html) { t.dataset.h = html; t.innerHTML = html; t.scrollLeft = 0 }
  bnCount();
}
function bnClick(pid) { if (pid && products.find(p => p.id === pid)) openProduct(pid); else goProducts() }
function bnCount() {
  const t = $('bnrT'), n = t.children.length, c = $('bnrC');
  c.style.display = n > 1 ? '' : 'none'; c.textContent = (Math.min(n, Math.round(t.scrollLeft / (t.clientWidth || 1)) + 1)) + '/' + n;
}
(() => {
  const t = $('bnrT'); if (!t) return;
  t.addEventListener('scroll', bnCount, {passive: true});
  ['pointerdown', 'touchstart', 'wheel'].forEach(ev => t.addEventListener(ev, () => { bnPause = Date.now() + 10000 }, {passive: true}));
  setInterval(() => {
    const n = t.children.length;
    if (n < 2 || document.hidden || Date.now() < bnPause || reduceMo() || !t.clientWidth || t.getBoundingClientRect().bottom < 0) return;
    t.scrollTo({left: ((Math.round(t.scrollLeft / t.clientWidth) + 1) % n) * t.clientWidth, behavior: 'smooth'});
  }, 4500);
})();

/* Admin: banners tab */
function listBanners() {
  $('tB').innerHTML = `<h4>🖼 Banners</h4><p class="muted">Banners appear at the top of the store (a swipe slider on phones). Best size: wide image, about 1200 x 520 px. Up to 8 banners.</p>
  <input id="bnF" type="file" accept="image/*"><input id="bnX" placeholder="Text on banner (optional)" maxlength="60">
  <select id="bnP"><option value="">When tapped: go to All Products</option>${products.map(p => `<option value="${p.id}">Open: ${esc(p.name)}</option>`).join('')}</select>
  <button class="btn" id="bnAdd" onclick="addBanner()">Add banner</button>
  <div style="margin-top:14px">${bannersL.map(b => `<div class="row"><img src="${esc(b.img)}" alt="" style="width:120px;height:52px;object-fit:cover;border-radius:10px"><span style="flex:1">${esc(b.title || '(no text)')}</span><button class="btn r" style="width:auto" onclick="delBanner('${b.id}')">Delete</button></div>`).join('') || '<p class="muted">No banners yet. The store shows its default slides.</p>'}</div>`;
}
async function addBanner() {
  const f = $('bnF').files[0]; if (!f) return toast('Please choose a banner image.');
  if (bannersL.length >= 8) return toast('Maximum 8 banners. Delete one first.');
  const b = $('bnAdd'); b.disabled = true; toast('Processing banner...');
  try {
    const img = await fitImg(f, 1200, .82, 500000); if (!img) throw new Error('bad image');
    await db.collection('banners').add({img, title: $('bnX').value.trim().slice(0, 60), pid: $('bnP').value, created: FV.serverTimestamp()});
    toast('Banner added ✔');
  } catch (e) { toast(e && e.code === 'permission-denied' ? 'Permission denied: publish the new Firestore rules (banners).' : 'Banner could not be added.') }
  b.disabled = false;
}
async function delBanner(id) {
  if (!confirm('Delete this banner?')) return;
  try { await db.collection('banners').doc(id).delete(); toast('Banner deleted.') } catch (e) { toast('Could not delete the banner.') }
}
fillCatSelects(); renderBanners();


/* =====================================================================
   v8: desktop (PC) Daraz-style features - search button + suggestions,
       track order, price/sale/stock filters, category sidebar
   ===================================================================== */
function doSearch() { $('sugg').style.display = 'none'; render(true); goProducts() }
function trackOrder() { if (me) openMyOrders(); else { toast('Please login to track your orders.'); openAuth() } }
function openChat() { if (window.ufChatOpen) window.ufChatOpen(); else toast('Chat is loading, please try again.') }
(() => {
  const q = $('q'), sg = $('sugg'); if (!q || !sg) return;
  const hide = () => { sg.style.display = 'none' };
  q.addEventListener('input', () => {
    const t = q.value.trim().toLowerCase(); if (t.length < 2 || !loaded) return hide();
    const l = products.filter(p => (p.name || '').toLowerCase().includes(t)).slice(0, 6); if (!l.length) return hide();
    sg.innerHTML = l.map(p => `<div class="sg" data-id="${p.id}">${thumbOf(p) ? `<img src="${esc(thumbOf(p))}" alt="">` : '<span>🛍️</span>'}<b>${esc(p.name)}</b><small>Rs. ${fmt(pr(p))}</small></div>`).join('');
    sg.style.display = 'block';
  });
  sg.addEventListener('pointerdown', e => { const r = e.target.closest('.sg'); if (r) { e.preventDefault(); hide(); openProduct(r.dataset.id) } });
  q.addEventListener('blur', () => setTimeout(hide, 180));
  q.addEventListener('keydown', e => { if (e.key === 'Escape') hide() });
})();


/* =====================================================================
   v9: auto-fill delivery address from the customer's location (if allowed)
   ===================================================================== */
let locGeo = null, locDirty = false, locTried = false;
async function useMyLocation(manual) {
  const b = $('btnLoc'), note = $('locNote');
  if (!navigator.geolocation) { note.textContent = 'Your browser does not support location. Please type your address.'; return }
  b.disabled = true; note.textContent = 'Detecting your location...';
  try {
    const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000}));
    if (!manual && locDirty) { note.textContent = ''; b.disabled = false; return } /* the customer already typed something: do not overwrite */
    const {latitude: lat, longitude: lng, accuracy: acc} = pos.coords;
    locGeo = {lat: +lat.toFixed(6), lng: +lng.toFixed(6), acc: Math.round(acc)};
    let a = {};
    try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=en`); a = (await r.json()).address || {} } catch (e) {}
    const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district || '';
    const addr = [a.house_number, a.road, a.neighbourhood || a.quarter, a.suburb].filter(Boolean).join(', ');
    if (city) $('cCity').value = city;
    if (addr) $('cA').value = addr;
    locDirty = false;
    note.textContent = city || addr ? '✔ Location filled in. Please check it and edit if needed.' : 'Location found, but the address could not be detected. Please type it.';
  } catch (e) {
    locGeo = null;
    note.textContent = e && e.code === 1 ? 'Location is off for this site. Please type your address (or allow location in your browser).' : 'Could not get your location. Please type your address.';
  }
  b.disabled = false;
}
async function autoLocate() {
  if (locTried || locGeo || !navigator.geolocation) return;
  try { if (navigator.permissions) { const st = (await navigator.permissions.query({name: 'geolocation'})).state; if (st === 'denied') return } } catch (e) {}
  locTried = true; useMyLocation(false);
}
['cCity', 'cA'].forEach(id => $(id).addEventListener('input', () => { locDirty = true; locGeo = null; $('locNote').textContent = '' }));
{ const _openCart = openCart; openCart = function () { _openCart.apply(this, arguments); if (cart.length) autoLocate() } }


/* =====================================================================
   v10: email verification by 6-digit CODE (sent with EmailJS)
   ===================================================================== */
const codeMode = () => !!(CFG.EMAILJS.verifyTemplateId && CFG.EMAILJS.publicKey);
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }
async function codeVerifiedDoc(u) { try { const d = await db.collection('users').doc(u.uid).get(); return !!(d.exists && d.data().verifiedEmail === (u.email || '').toLowerCase()) } catch (e) { return false } }
async function sendCode(resend) {
  const u = auth.currentUser; if (!u) return false;
  const last = +localStorage.getItem('uf_vcsent') || 0;
  if (Date.now() - last < 45000) { if (resend) toast('Please wait a few seconds before asking for another code.'); return !resend } /* code was just sent */
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), salt = u.uid + ':' + Date.now(), em = (u.email || '').toLowerCase();
  try {
    await emailjs.send(CFG.EMAILJS.serviceId, CFG.EMAILJS.verifyTemplateId, {to_email: em, to_name: u.displayName || 'Customer', code, from_name: 'UF Store', expires: '10 minutes'});
    localStorage.setItem('uf_vc', JSON.stringify({h: await sha(salt + code), s: salt, exp: Date.now() + 600000, e: em, tries: 0}));
    localStorage.setItem('uf_vcsent', String(Date.now()));
    if (resend) toast('A new code has been sent to your email ✔');
    return true;
  } catch (e) { /* code email failed (e.g. wrong template ID): fall back to the Firebase link so the customer is never stuck */
    console.warn(e);
    try { await u.sendEmailVerification(); toast('We could not send the code, so we sent a verification link to your email instead. Please check Inbox and Spam.') } catch (e2) { toast('The code could not be sent. Please check the email address and try again.') }
    return false
  }
}
function openVerify() {
  const u = auth.currentUser; if (!u) return;
  $('vTxt').textContent = 'We sent a 6-digit code to ' + u.email + '. Enter it below to verify your email.';
  $('vCode').value = ''; op('mVerify'); setTimeout(() => $('vCode').focus(), 150);
}
const resendCode = () => sendCode(true);
async function checkCode() {
  const u = auth.currentUser; if (!u) return;
  const v = ($('vCode').value || '').replace(/\D/g, ''); if (v.length !== 6) return toast('Please enter the 6-digit code.');
  let st = null; try { st = JSON.parse(localStorage.getItem('uf_vc') || 'null') } catch (e) {}
  if (!st || st.e !== (u.email || '').toLowerCase()) return toast('Please tap "Resend code" to get a new code.');
  if (Date.now() > st.exp) return toast('This code has expired. Please tap "Resend code".');
  if (st.tries >= 5) return toast('Too many wrong attempts. Please tap "Resend code".');
  if ((await sha(st.s + v)) !== st.h) { st.tries++; localStorage.setItem('uf_vc', JSON.stringify(st)); return toast('Wrong code. Please check and try again.') }
  const b = $('vBtn'); b.disabled = true;
  try {
    await db.collection('users').doc(u.uid).set({verifiedEmail: (u.email || '').toLowerCase(), verifiedAt: FV.serverTimestamp()}, {merge: true});
    localStorage.removeItem('uf_vc'); vOK = true; cl('mVerify'); toast('Email verified ✔ You can now place orders.');
  } catch (e) { toast(e && e.code === 'permission-denied' ? 'Permission denied: publish the updated Firestore rules.' : 'Verification could not be saved. Please try again.') }
  b.disabled = false;
}
