/* UF AI - store assistant. Rule-based (not generative AI).
   Connected to the store's Firebase through the site's own code: it can search live products/prices
   and read the logged-in customer's OWN orders (same Firestore rules as "My Orders"). */
(function () {
  if (document.getElementById('ufai-root')) return;
  const G = f => { try { return f() } catch (e) { return undefined } };
  const WA_NUM = G(() => CFG.WHATSAPP) || '923360896919', WA = 'https://wa.me/' + WA_NUM;
  const root = document.createElement('div'); root.id = 'ufai-root';
  root.innerHTML = '<section id="ufai-panel" aria-label="UF Store support chat"><header class="ufai-head"><div class="ufai-mark"><img src="logo-mark.png" alt=""></div><div class="ufai-title"><b>UF AI · Store Assistant</b><small>🟢 Here to help you shop</small></div><button id="ufai-close" aria-label="Close chat">×</button></header><div class="ufai-body" id="ufai-body"><div class="ufai-welcome">Assalam-o-Alaikum! 👋 Welcome to <b>UF Store</b>.<br>Main UF AI hoon. Products ki price, order status, account, payment aur delivery mein madad kar sakta hoon.</div><div class="ufai-label">QUICK HELP</div><div class="ufai-quick"><button data-q="Track my order">📦 Track my order</button><button data-q="Show sale products">🔥 Sale items</button><button data-q="How can I place an order?">🛒 Place an order</button><button data-q="How do I create an account?">Create account</button><button data-q="What payment methods do you accept?">Payments</button><button data-q="Delivery charges and time?">Delivery</button><button data-q="Return and refund policy">Returns</button></div></div><footer class="ufai-foot"><div class="ufai-inputrow"><textarea id="ufai-input" rows="1" placeholder="Product ka naam ya sawal likhein..."></textarea><button id="ufai-send" aria-label="Send">➤</button></div><p class="ufai-note">Automated assistant. Order-specific help ke liye WhatsApp par rabta karein.</p></footer></section><button id="ufai-launch" aria-label="Open UF AI chat"><span>Need help? Chat with UF AI</span><img src="logo-mark.png" alt=""></button>';
  document.body.appendChild(root);
  const panel = root.querySelector('#ufai-panel'), launch = root.querySelector('#ufai-launch'), body = root.querySelector('#ufai-body'), input = root.querySelector('#ufai-input'), tip = launch.querySelector('span');
  setTimeout(() => tip.classList.add('hide'), 7000);
  const open = () => { panel.classList.add('open'); launch.style.display = 'none'; input.focus(); if (window.ufHistPush) window.ufHistPush() };
  const close = () => { panel.classList.remove('open'); launch.style.display = 'grid'; if (window.ufHistRelease) window.ufHistRelease() };
  window.ufChatClose = () => { if (panel.classList.contains('open')) close() };
  launch.onclick = open; root.querySelector('#ufai-close').onclick = close;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) close() });

  const P = () => G(() => products) || [], ME = () => G(() => me), fmt = n => Number(n || 0).toLocaleString('en-PK');
  const price = p => { const sale = G(() => saleOn(p)), v = G(() => pr(p)); return 'Rs. ' + fmt(v == null ? p.price : v) + (sale ? ' (sale, was Rs. ' + fmt(p.price) + ')' : '') };
  const run = (name, ...a) => { const f = window[name]; if (typeof f === 'function') f(...a) };

  function linkify(el, text) {
    text.split(/(https?:\/\/[^\s]+)/g).forEach(part => {
      if (/^https?:\/\//.test(part)) { const a = document.createElement('a'); a.href = part; a.target = '_blank'; a.rel = 'noopener'; a.textContent = part.includes('wa.me') ? 'WhatsApp par chat karein' : part; el.appendChild(a) }
      else el.appendChild(document.createTextNode(part));
    });
  }
  function add(text, who, actions) {
    const row = document.createElement('div'); row.className = 'ufai-msg ' + who;
    const b = document.createElement('div'); b.className = 'ufai-bubble'; linkify(b, text); row.appendChild(b); body.appendChild(row);
    if (actions && actions.length) {
      const bar = document.createElement('div'); bar.className = 'ufai-acts';
      actions.forEach(([label, fn]) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.onclick = () => fn(); bar.appendChild(x) });
      body.appendChild(bar);
    }
    body.scrollTop = body.scrollHeight;
  }
  const typing = () => { const row = document.createElement('div'); row.className = 'ufai-msg bot'; row.innerHTML = '<div class="ufai-bubble ufai-typing"><span></span><span></span><span></span></div>'; body.appendChild(row); body.scrollTop = body.scrollHeight; return row };
  const waAct = ['💬 WhatsApp support', () => window.open(WA, '_blank')];
  const pol = (k, label) => [label, () => { close(); run('openPolicy', k) }];
  const go = (name) => () => { close(); run(name) };

  const STATUS = {New: 'Order receive ho gaya hai. Hamari team jald confirm karegi.', Confirmed: 'Order confirm ho chuka hai, dispatch ki tayyari ho rahi hai.', Shipped: 'Order dispatch ho chuka hai aur raaste mein hai.', Delivered: 'Order deliver ho chuka hai. Shukriya! 🎉', Cancelled: 'Ye order cancel ho gaya hai. Madad ke liye WhatsApp karein.'};
  const orderLine = o => '📦 ' + o.id + '\nStatus: ' + o.status + '\n' + (o.items || []).map(i => i.name + ' x' + i.qty).join(', ') + '\nTotal: Rs. ' + fmt(o.total) + '\n' + (STATUS[o.status] || '');
  async function myOrders(id) {
    if (!ME()) return {t: 'Order status dekhne ke liye pehle login karein. Phir main aapke orders yahin dikha dunga.', a: [['🔑 Login / Sign Up', go('openAuth')], waAct]};
    try {
      if (id) {
        const d = await db.collection('orders').doc(id.toUpperCase()).get();
        if (!d.exists || d.data().uid !== ME().uid) return {t: 'Ye Order ID aapke account mein nahi mili. ID dobara check karein.', a: [waAct]};
        return {t: orderLine(Object.assign({id: d.id}, d.data())), a: [['📋 My Orders kholein', go('openMyOrders')]]};
      }
      const s = await db.collection('orders').where('uid', '==', ME().uid).get();
      const list = s.docs.map(d => Object.assign({id: d.id}, d.data())).sort((a, b) => ((b.created && b.created.seconds) || 0) - ((a.created && a.created.seconds) || 0)).slice(0, 3);
      if (!list.length) return {t: 'Aapke account mein abhi koi order nahi hai.', a: [['🛍️ Shopping shuru karein', () => { close(); location.hash = '#products' }]]};
      return {t: 'Aapke latest orders:\n\n' + list.map(orderLine).join('\n\n'), a: [['📋 Full tracking dekhein', go('openMyOrders')], waAct]};
    } catch (e) { return {t: 'Orders abhi load nahi ho sake. Thori dair baad try karein ya WhatsApp karein.', a: [waAct]} }
  }

  const STOP = new Set('price prize rate cost kitne kitna kitni ki ka ke hai he hain kya available stock me mein show dikhao dikhain chahiye chahiya want need buy the a is of for to how much what do you have aap ap mujhe muje please plz product products item items'.split(' '));
  function find(q) {
    const ts = q.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]/g, ' ').split(/\s+/).filter(t => t.length > 1 && !STOP.has(t)); if (!ts.length) return [];
    return P().map(p => { const n = (p.name || '').toLowerCase(), hay = n + ' ' + (p.desc || '').toLowerCase(); return {p, sc: ts.reduce((a, t) => a + (n.includes(t) ? 2 : hay.includes(t) ? 1 : 0), 0)} }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 4).map(x => x.p);
  }
  const prodReply = (list, head) => ({
    t: head + '\n\n' + list.map(p => '• ' + p.name + '\n  ' + price(p) + ' — ' + (p.soldOut ? 'Sold out ❌' : 'Available ✅')).join('\n'),
    a: list.map(p => ['👁 ' + String(p.name).slice(0, 22), () => { close(); run('openProduct', p.id) }]).concat(list.length === 1 && !list[0].soldOut ? [['🛒 Add to cart', () => run('addCart', list[0].id)]] : [])
  });

  async function answer(q) {
    const s = q.toLowerCase().trim(), id = (q.match(/\bUF\d{6,10}\b/i) || [])[0];
    if (id) return myOrders(id);
    if (/^(hello|hi|hey|salam|assalam|aoa)\b|assalam/.test(s)) return {t: 'Wa-Alaikum-Assalam! 😊 UF Store mein khush aamdeed. Product, order, payment ya delivery — kis cheez mein madad chahiye?'};
    if (/track|status|my order|order.*(where|check|kahan|kidhar)|mera order|meri order/.test(s)) return myOrders();
    if (/wishlist|favou?rite|saved/.test(s)) return {t: 'Kisi bhi product par ♡ dabayein, wo aapki Wishlist mein save ho jata hai.', a: [['♡ Meri Wishlist', go('openWish')]]};
    if (/\b(cart|total|bill)\b/.test(s)) {
      const it = G(() => cartItems()) || [];
      if (!it.length) return {t: 'Aapka cart abhi khali hai.', a: [['🛍️ Products dekhein', () => { close(); location.hash = '#products' }]]};
      const sub = it.reduce((a, c) => a + G(() => pr(c.p)) * c.qty, 0);
      return {t: 'Aapke cart mein:\n' + it.map(c => '• ' + c.p.name + ' x' + c.qty + ' = Rs. ' + fmt(G(() => pr(c.p)) * c.qty)).join('\n') + '\n\nSubtotal: Rs. ' + fmt(sub), a: [['🛒 Cart kholein', go('openCart')]]};
    }
    if (/account|sign.?up|register|create|banana|banao/.test(s)) return {t: 'Account banane ke liye:\n1. Header mein “Login / Sign Up” par click karein.\n2. “Don\'t have an account? Create one” select karein.\n3. Naam, email aur password enter karein.\n4. Email verification link aaye to verify kar lein (Inbox/Spam check karein).', a: [['🔑 Login / Sign Up', go('openAuth')]]};
    if (/login|log in|sign.?in|password|forgot|bhool/.test(s)) return {t: 'Login ke liye “Login / Sign Up” par click karein, email aur password dalein. Password bhool gaye hain to login window mein “Forgot password?” use karein.', a: [['🔑 Login kholein', go('openAuth')]]};
    if (/place.*order|order.*(kaise|kese|how|kar)|buy|purchase|checkout|khareed/.test(s)) return {t: 'Order karne ka tareeqa:\n1. Product select karke “Add to Cart” dabayein.\n2. Cart kholein, naam, phone, city aur poora address likhein.\n3. Payment method chunein (COD ya Easypaisa/JazzCash).\n4. “Place Order” dabayein — WhatsApp khulega, bas Send press kar dein.\n\nOrder ke liye login aur verified email zaroori hai.', a: [['🛒 Cart kholein', go('openCart')]]};
    if (/payment|pay\b|cash|cod|easypaisa|jazzcash/.test(s)) return {t: 'Payment options: Cash on Delivery, Easypaisa aur JazzCash (advance). Advance payment sirf checkout mein dikhaye gaye number par bhejein aur Transaction ID likhein. Kisi aur number par payment na bhejein.', a: [pol('ship', 'Shipping & payment details')]};
    if (/deliver|shipping|charges|city|karachi|lahore|islamabad|pakistan|kitne din/.test(s)) return {t: 'UF Store Pakistan bhar mein delivery karta hai. Delivery time aur charges aapki city ke hisab se order confirm karte waqt bataye jate hain. Aap “My Orders” mein status dekh sakte hain.', a: [pol('ship', '🚚 Shipping policy'), waAct]};
    if (/return|refund|exchange|damage|wrong|kharab|wapis|waapis/.test(s)) return {t: 'Galat, kharab ya defective product ho to delivery ke baad tay shuda muddat ke andar Order ID aur photos/video ke saath WhatsApp par rabta karein. Poori detail policy mein hai.', a: [pol('return', '↩️ Return policy'), waAct]};
    if (/privacy|data|terms|conditions|policy/.test(s)) return {t: 'Hamari policies yahan dekh sakte hain:', a: [pol('ship', 'Shipping'), pol('return', 'Returns'), pol('privacy', 'Privacy'), pol('terms', 'Terms')]};
    if (/sale|discount|offer|deal|sasta|\boff\b/.test(s)) {
      const l = P().filter(p => G(() => saleOn(p)) && !p.soldOut).slice(0, 4);
      return l.length ? prodReply(l, '🔥 Sale mein ye products hain:') : {t: 'Abhi koi sale active nahi hai. Naye offers ke liye site check karte rahein ya WhatsApp par poochein.', a: [waAct]};
    }
    if (/review|rating/.test(s)) return {t: 'Kisi bhi product ko kholein, neeche Reviews section mein stars ke saath review likh sakte hain (login zaroori hai).'};
    if (/whatsapp|contact|support|human|agent|call|number|rabta/.test(s)) return {t: 'UF Store team: WhatsApp / Call 0336 0896919.', a: [waAct]};
    const found = find(q);
    if (found.length) return prodReply(found, found.length === 1 ? 'Ye product mila:' : 'Ye products mile:');
    if (/product|price|stock|available|kya hai|latest|new/.test(s) && P().length) return prodReply(P().filter(p => !p.soldOut).slice(0, 4), 'Hamare kuch products:');
    return {t: 'Main products (price/stock), order tracking, account, payment, delivery aur returns mein madad kar sakta hoon. Product ka naam likhein, ya neeche se chunein.', a: [['📦 Track order', () => submit('Track my order')], ['🔥 Sale', () => submit('Show sale products')], waAct]};
  }
  async function submit(q) {
    q = (q || input.value).trim(); if (!q) return;
    add(q, 'user'); input.value = ''; input.style.height = 'auto';
    const t = typing(); let r;
    try { r = await answer(q) } catch (e) { r = {t: 'Maazrat, kuch masla aa gaya. WhatsApp par rabta karein.', a: [waAct]} }
    setTimeout(() => { t.remove(); add(r.t, 'bot', r.a) }, 350);
  }
  root.querySelector('#ufai-send').onclick = () => submit();
  input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } };
  input.oninput = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 85) + 'px' };
  root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => submit(b.dataset.q));
})();
