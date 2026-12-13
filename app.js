import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const view = document.getElementById('view');
const backBtn = document.getElementById('back');
const adminBtn = document.getElementById('adminBtn');
const configured = !SUPABASE_URL.startsWith('PUT_');
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

let st = { session: null, status: null, folder: null, poll: null };

const I = {
  folder:'<svg class="i" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  img:'<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>',
  vid:'<svg class="i" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>',
  aud:'<svg class="i" viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  file:'<svg class="i" viewBox="0 0 24 24"><path d="M14 3v5h5"/><path d="M19 8v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7z"/></svg>',
  lock:'<svg class="i" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  key:'<svg class="i" viewBox="0 0 24 24"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15.5 12v2"/></svg>',
  user:'<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>',
  plus:'<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  bell:'<svg class="i" viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  out:'<svg class="i" viewBox="0 0 24 24"><path d="M15 12H3M7 8l-4 4 4 4"/><path d="M13 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/></svg>'
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtSize = b => !b ? '' : b > 1048576 ? (b/1048576).toFixed(1)+' م.ب' : Math.max(1,Math.round(b/1024))+' ك.ب';
const kindOf = m => { const t = (m||'').toLowerCase();
  if (t.startsWith('image/')) return 'image'; if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio'; return 'file'; };
const iconOf = k => k==='image'?I.img:k==='video'?I.vid:k==='audio'?I.aud:I.file;
const dt = s => { try { return new Date(s).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}); } catch(e){ return ''; } };
const left = s => { if(!s) return ''; const ms = new Date(s) - new Date(); if (ms <= 0) return 'انتهت';
  const h = Math.floor(ms/3600000); return h >= 24 ? Math.floor(h/24)+' يوم' : h >= 1 ? h+' ساعة' : Math.max(1,Math.floor(ms/60000))+' دقيقة'; };

function show(html, opts = {}) { view.innerHTML = html; backBtn.classList.toggle('on', !!opts.back);
  adminBtn.classList.toggle('on', !!opts.admin); }

function err(msg) { const e = document.createElement('div'); e.className = 'err'; e.textContent = msg; view.appendChild(e); }
function okbox(msg) { const e = document.createElement('div'); e.className = 'okbox'; e.textContent = msg; view.appendChild(e); }

async function api(fn, ...args) {
  const { data, error } = await sb.rpc(fn, ...args);
  if (error) throw new Error(error.message);
  return data;
}
async function myStatus() { return await api('khazna_status'); }

/* ---------- boot ---------- */
async function boot() {
  if (!configured) return showSetup();
  const { data } = await sb.auth.getSession();
  st.session = data.session;
  if (!st.session) return renderGate();
  await refresh();
}

function showSetup() {
  show(`<div class="hero"><b>الخزنة لسه مش متوصّلة</b><span>محتاجين نربط قاعدة البيانات الأول (Supabase).</span></div>
  <div class="card"><h2>${I.key} خطوات سريعة</h2>
  <p class="mut">افتح ملف <b>config.js</b> في الريبو وحط فيه:<br>SUPABASE_URL و SUPABASE_ANON_KEY<br>وبعدها اعمل Commit، وهتشتغل.</p></div>`);
}

/* ---------- gate (vault password) ---------- */
function renderGate(msg) {
  show(`<div class="hero"><b>الخزنة مقفولة</b><span>اكتب كلمة سر الخزنة، وبعدها طلبك بيتبعت لأحمودي للموافقة.</span></div>
  <div class="card"><h2>${I.lock} كلمة السر</h2>
    <span class="lbl">كلمة سر الخزنة</span>
    <input id="pw" type="password" autocomplete="current-password" placeholder="••••••••">
    <span class="lbl">اسمك (عشان أحمودي يعرف مين بيطلب)</span>
    <input id="who" type="text" maxlength="40" placeholder="مثال: محمد صاحبي">
    <button class="btn" id="go">${I.key} افتح الخزنة</button>
    ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
    <button class="btn alt" id="toAdmin">${I.user} أنا أحمودي (دخول الأدمن)</button>
  </div>
  <p class="mut" style="text-align:center">الوصول بيتفتح بعد موافقة أحمودي، ولمدة محددة بس.</p>`);
  document.getElementById('go').onclick = async () => {
    const pw = document.getElementById('pw').value.trim();
    const who = document.getElementById('who').value.trim();
    if (!pw) return err('اكتب كلمة السر');
    const b = document.getElementById('go'); b.disabled = true; b.innerHTML = '<span class="spin"></span> بنتحقق...';
    try {
      if (!st.session) { const { error } = await sb.auth.signInAnonymously(); if (error) throw new Error(error.message); }
      const res = await api('khazna_request_access', { pw, label: who || null });
      if (!res.ok) { b.disabled = false; b.innerHTML = `${I.key} افتح الخزنة`; return err(res.reason || 'كلمة السر غلط'); }
      await refresh();
    } catch (e) { b.disabled = false; b.innerHTML = `${I.key} افتح الخزنة`; err(e.message); }
  };
  document.getElementById('toAdmin').onclick = renderAdminLogin;
}

function renderAdminLogin(msg) {
  show(`<div class="hero"><b>دخول أحمودي</b><span>بحساب الأدمن (إيميل + كلمة سر).</span></div>
  <div class="card"><h2>${I.user} حساب الأدمن</h2>
    <span class="lbl">الإيميل</span><input id="em" type="email" autocomplete="username">
    <span class="lbl">كلمة السر</span><input id="pw" type="password" autocomplete="current-password">
    <button class="btn" id="go">${I.user} دخول</button>
    ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
    <button class="btn alt" id="back2">${I.lock} رجوع لشاشة كلمة السر</button>
  </div>`, { back: true });
  document.getElementById('go').onclick = async () => {
    const em = document.getElementById('em').value.trim(), pw = document.getElementById('pw').value;
    const b = document.getElementById('go'); b.disabled = true; b.innerHTML = '<span class="spin"></span> بندخل...';
    const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
    if (error) { b.disabled = false; b.innerHTML = `${I.user} دخول`; return err('الإيميل أو كلمة السر غلط'); }
    const { data } = await sb.auth.getSession(); st.session = data.session; await refresh();
  };
  document.getElementById('back2').onclick = () => renderGate();
}

/* ---------- refresh / routing ---------- */
async function refresh() {
  stopPoll();
  const s = await myStatus();
  st.status = s;
  if (s.is_admin) return renderFolders();
  if (s.status === 'approved') return renderFolders();
  if (s.status === 'pending') return renderPending();
  if (s.status === 'denied') return renderDenied();
  return renderGate(s.status === 'expired' ? 'الوقت المسموح خلص. اطلب تاني.' : null);
}

function stopPoll(){ if (st.poll) { clearInterval(st.poll); st.poll = null; } }

function renderPending() {
  show(`<div class="hero"><b>طلبك وصل ✅</b><span>مستني موافقة أحمودي. الصفحة هتفتح لوحدها أول ما يوافق.</span></div>
  <div class="card"><h2>${I.bell} في انتظار الموافقة</h2>
    <p class="mut">مفيش أي حاجة بتظهر لحد ما يوافق، والفيديوهات مش متاحة قبل كده.</p>
    <div class="bar"><button class="btn alt" id="recheck">${I.bell} تحقق تاني</button>
    <button class="btn warn" id="out">${I.out} خروج</button></div>
  </div>`, { back: true });
  document.getElementById('recheck').onclick = refresh;
  document.getElementById('out').onclick = doSignOut;
  st.poll = setInterval(async () => { try { const s = await myStatus(); if (s.status === 'approved') { stopPoll(); refresh(); } } catch(e){} }, 15000);
}

function renderDenied() {
  show(`<div class="hero"><b>الطلب مرفوض</b><span>أحمودي رفض الطلب ده.</span></div>
  <div class="card"><button class="btn" id="again">${I.key} اطلب تاني بكلمة السر</button>
  <button class="btn warn" id="out">${I.out} خروج</button></div>`, { back: true });
  document.getElementById('again').onclick = doSignOut;
  document.getElementById('out').onclick = doSignOut;
}

async function doSignOut() { stopPoll(); await sb.auth.signOut(); st = { session:null, status:null, folder:null, poll:null }; renderGate(); }

/* ---------- folders list ---------- */
async function renderFolders() {
  const admin = st.status.is_admin;
  const { data, error } = await sb.from('folders').select('id,name,created_at').order('created_at', { ascending: false });
  if (error) return show(`<div class="err">${esc(error.message)}</div>`);
  const folders = data || [];
  const chips = admin ? `<button class="btn alt" id="newf">${I.plus} فولدر جديد</button>` : '';
  const pend = admin ? await pendingCount() : 0;
  const rows = folders.length ? folders.map(f => `
    <div class="row" data-id="${f.id}"><div class="av">${I.folder}</div>
      <div class="rt"><b>${esc(f.name)}</b><small>${dt(f.created_at)}</small></div>
      <svg class="i" style="color:#b4b9a8;transform:scaleX(-1)" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></div>`).join('')
    : `<div class="row" style="cursor:default"><div class="rt"><b>مفيش فولدرات لسه</b><small>${admin?'اعمل فولدر جديد وابدأ ترفع':'استنى أحمودي يضيف حاجة'}</small></div></div>`;
  show(`<div class="hero"><b>${admin ? 'أهلاً أحمودي' : 'الخزنة مفتوحة'}</b>
      <span>${admin ? (st.status.expires_at ? 'دخولك كأدمن دائم' : '') : 'الوصول مسموح لحد ' + esc(dt(st.status.expires_at)) + ' (' + left(st.status.expires_at) + ')'}</span></div>
    ${admin ? `<div class="bar"><button class="btn" id="reqs">${I.bell} طلبات الوصول${pend ? ' ('+pend+')' : ''}</button></div>` : ''}
    <div class="sec">الفولدرات (${folders.length})</div>
    <div class="list" id="fl">${rows}</div>
    <div class="bar">${chips}${admin ? '' : `<button class="btn warn" id="out">${I.out} خروج</button>`}</div>`,
    { admin: admin });
  document.querySelectorAll('#fl .row[data-id]').forEach(r => r.onclick = () => openFolder(r.dataset.id));
  if (admin) {
    document.getElementById('reqs').onclick = renderRequests;
    const nf = document.getElementById('newf');
    if (nf) nf.onclick = newFolder;
  } else {
    document.getElementById('out').onclick = doSignOut;
  }
}

async function pendingCount() {
  const { count } = await sb.from('access_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  return count || 0;
}

async function newFolder() {
  const name = prompt('اسم الفولدر؟');
  if (!name || !name.trim()) return;
  const { error } = await sb.from('folders').insert({ name: name.trim() });
  if (error) return alert(error.message);
  renderFolders();
}

/* ---------- folder view ---------- */
async function openFolder(id) {
  const admin = st.status.is_admin;
  const { data: f } = await sb.from('folders').select('id,name').eq('id', id).single();
  if (!f) return renderFolders();
  st.folder = f;
  const { data: items, error } = await sb.from('items').select('id,kind,name,storage_path,mime,size_bytes,created_at')
    .eq('folder_id', id).order('created_at', { ascending: false });
  if (error) return show(`<div class="err">${esc(error.message)}</div>`, { back: true });
  const list = items || [];
  const tiles = list.map(it => `
    <div class="tile" data-id="${it.id}" data-path="${esc(it.storage_path)}" data-kind="${it.kind}" data-name="${esc(it.name)}" data-mime="${esc(it.mime||'')}">
      <div class="ph" data-thumb="${it.kind === 'image' ? it.storage_path : ''}">${it.kind === 'image' ? '' : iconOf(it.kind)}</div>
      <div class="tb"><span>${esc(it.name)}</span></div></div>`).join('');
  show(`<div class="hero"><b>${esc(f.name)}</b><span>${list.length} ملف</span></div>
    ${admin ? `<div class="bar">
      <button class="btn" id="up">${I.plus} رفع ملفات</button>
      <button class="btn alt" id="ren">تعديل الاسم</button>
      <button class="btn warn" id="del">مسح الفولدر</button></div>
      <input type="file" id="picker" multiple accept="image/*,video/*,audio/*,application/pdf" class="hide">
      <div id="upinfo"></div>` : ''}
    <div class="sec">الملفات</div>
    ${list.length ? `<div class="grid">${tiles}</div>` : `<div class="card mut">الفولدر فاضي.</div>`}`,
    { back: true, admin });
  backBtn.onclick = () => renderFolders();
  document.querySelectorAll('.tile').forEach(t => t.onclick = () => openItem(t.dataset));
  if (admin) {
    document.getElementById('ren').onclick = async () => {
      const n = prompt('الاسم الجديد؟', f.name); if (!n || !n.trim()) return;
      const { error } = await sb.from('folders').update({ name: n.trim() }).eq('id', f.id);
      if (error) return alert(error.message); openFolder(f.id);
    };
    document.getElementById('del').onclick = async () => {
      if (!confirm('متأكد تمسح الفولدر وكل اللي جواه؟')) return;
      const { error } = await sb.from('folders').delete().eq('id', f.id);
      if (error) return alert(error.message); renderFolders();
    };
    const picker = document.getElementById('picker');
    document.getElementById('up').onclick = () => picker.click();
    picker.onchange = () => uploadFiles(f.id, [...picker.files]);
  }
  thumbnails();
}

async function thumbnails() {
  const nodes = [...document.querySelectorAll('[data-thumb]')].filter(n => n.dataset.thumb);
  if (!nodes.length) return;
  const paths = nodes.map(n => n.dataset.thumb);
  const { data } = await sb.storage.from('vault').createSignedUrls(paths, 900);
  (data || []).forEach((d, i) => {
    if (d.signedUrl) { const img = new Image(); img.src = d.signedUrl; img.className = 'th'; img.loading = 'lazy';
      nodes[i].replaceWith(img); }
  });
}

async function uploadFiles(folderId, files) {
  const info = document.getElementById('upinfo');
  let done = 0;
  for (const file of files) {
    info.innerHTML = `<div class="card"><b>${esc(file.name)}</b><div class="prog"><i style="width:${Math.round(done/files.length*100)}%"></i></div><p class="mut">${done}/${files.length}</p></div>`;
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().slice(0, 6);
    const path = `${folderId}/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from('vault').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (up.error) { alert('فشل رفع ' + file.name + ': ' + up.error.message); continue; }
    const kind = kindOf(file.type);
    const { error } = await sb.from('items').insert({ folder_id: folderId, kind, name: file.name, storage_path: path, mime: file.type, size_bytes: file.size });
    if (error) { alert('اترفع بس مش اتسجل: ' + error.message); }
    done++;
  }
  info.innerHTML = `<div class="okbox">تم رفع ${done} ملف.</div>`;
  openFolder(folderId);
}

/* ---------- item viewer ---------- */
async function openItem(d) {
  const kind = d.kind, ttl = kind === 'image' ? 600 : 3600;
  show(`<div class="card"><div class="spin" style="border-color:#ddd;border-top-color:#5f9f00;margin:20px auto"></div></div>`, { back: true });
  backBtn.onclick = () => openFolder(st.folder.id);
  const { data, error } = await sb.storage.from('vault').createSignedUrl(d.path, ttl);
  if (error) return show(`<div class="err">${esc(error.message)}</div>`, { back: true });
  const url = data.signedUrl;
  let media = '';
  if (kind === 'image') media = `<div class="player"><img src="${url}" alt="${esc(d.name)}"></div>`;
  else if (kind === 'video') media = `<div class="player"><video src="${url}" controls playsinline preload="metadata"></video></div>`;
  else if (kind === 'audio') media = `<div class="player"><audio src="${url}" controls preload="metadata"></audio></div>`;
  else media = `<div class="card"><a class="btn" href="${url}" target="_blank" rel="noopener">${I.file} فتح / تحميل الملف</a></div>`;
  show(`${media}<div class="card"><h2>${iconOf(kind)} ${esc(d.name)}</h2>
    <p class="mut">الرابط مؤقت وبينتهي بعد ${Math.round(ttl/60)} دقيقة.</p>
    ${st.status.is_admin ? `<div class="bar"><button class="btn warn" id="rm">مسح الملف</button></div>` : ''}</div>`, { back: true });
  backBtn.onclick = () => openFolder(st.folder.id);
  const rm = document.getElementById('rm');
  if (rm) rm.onclick = async () => {
    if (!confirm('متأكد تمسح الملف ده؟')) return;
    await sb.storage.from('vault').remove([d.path]);
    await sb.from('items').delete().eq('id', d.id);
    openFolder(st.folder.id);
  };
}

/* ---------- admin: access requests ---------- */
async function renderRequests() {
  const { data, error } = await sb.from('access_requests')
    .select('id,user_id,label,status,created_at,decided_at,expires_at,revoked_at')
    .order('created_at', { ascending: false }).limit(60);
  if (error) return show(`<div class="err">${esc(error.message)}</div>`, { back: true });
  const rows = (data || []).map(r => {
    const live = r.status === 'approved' && !r.revoked_at && r.expires_at && new Date(r.expires_at) > new Date();
    const tag = live ? `<span class="tag ok">مفعّل · ${left(r.expires_at)}</span>`
      : r.status === 'pending' ? `<span class="tag pend">مستني موافقة</span>`
      : r.status === 'denied' ? `<span class="tag no">مرفوض</span>`
      : `<span class="tag">منتهي</span>`;
    const acts = r.status === 'pending' ? `
      <div class="bar"><button class="btn" data-ap="${r.id}" data-h="2">ساعتين</button>
      <button class="btn alt" data-ap="${r.id}" data-h="24">يوم</button>
      <button class="btn alt" data-ap="${r.id}" data-h="168">أسبوع</button>
      <button class="btn warn" data-dn="${r.id}">رفض</button></div>`
      : live ? `<div class="bar"><button class="btn warn" data-rv="${r.id}">إلغاء الوصول</button></div>` : '';
    return `<div class="card"><h2 style="font-size:15px">${I.user} ${esc(r.label || 'بدون اسم')}</h2>
      <p class="mut">${dt(r.created_at)} ${tag}</p>${acts}</div>`;
  }).join('');
  show(`<div class="hero"><b>طلبات الوصول</b><span>وافق لمدة محددة، واقدر تلغي في أي وقت.</span></div>
    ${rows || '<div class="card mut">مفيش طلبات.</div>'}`, { back: true, admin: true });
  backBtn.onclick = () => renderFolders();
  view.querySelectorAll('[data-ap]').forEach(b => b.onclick = async () => {
    const h = +b.dataset.h;
    const { error } = await sb.from('access_requests').update({ status:'approved', decided_at:new Date().toISOString(), expires_at:new Date(Date.now()+h*3600000).toISOString(), revoked_at:null }).eq('id', b.dataset.ap);
    if (error) return alert(error.message); renderRequests();
  });
  view.querySelectorAll('[data-dn]').forEach(b => b.onclick = async () => {
    const { error } = await sb.from('access_requests').update({ status:'denied', decided_at:new Date().toISOString() }).eq('id', b.dataset.dn);
    if (error) return alert(error.message); renderRequests();
  });
  view.querySelectorAll('[data-rv]').forEach(b => b.onclick = async () => {
    if (!confirm('تلغي وصول الشخص ده؟')) return;
    const { error } = await sb.from('access_requests').update({ revoked_at:new Date().toISOString() }).eq('id', b.dataset.rv);
    if (error) return alert(error.message); renderRequests();
  });
}

/* ---------- wiring ---------- */
adminBtn.onclick = () => { if (!st.session) return renderAdminLogin(); refresh(); };
backBtn.onclick = () => { if (st.folder) renderFolders(); else refresh(); };
sb?.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { st = { session:null, status:null, folder:null, poll:null }; renderGate(); } });
boot();
