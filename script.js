// =====================================================
// SIPARKIR-YAMA - SCRIPT TERINTEGRASI (SUPABASE + REALTIME)
// =====================================================

let filterLaporanArsip = false;
let fotoBase64SaatIni = '';

const BATAS_WAKTU_ARSIP = 30 * 24 * 60 * 60 * 1000;
let adminSearchQuery = '';

// =========================================
// SUPABASE CLIENT
// =========================================
let adminSupabase = null;

const SUPABASE_URL = 'https://duyatkqwaunvofbvubuh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_89zVzeZUT9iJ69x3PA0mfw_O02V3YiU';

function ensureSupabase() {
  if (adminSupabase) return adminSupabase;
  const lib = window.supabase || window.Supabase;
  if (!lib || typeof lib.createClient !== 'function') {
    console.error('Library Supabase belum termuat. Pastikan tag CDN <script src="https://unpkg.com/@supabase/supabase-js@2"> ada di HTML SEBELUM script.js.');
    return null;
  }
  adminSupabase = lib.createClient(SUPABASE_URL, SUPABASE_KEY);
  return adminSupabase;
}

// =========================================
// STATE DATA (diisi dari Supabase)
// =========================================
const DEFAULT_PARKIR = {
  p1: { current: 0, max: 110 },
  p2: { current: 0, max: 30 },
  p3: { current: 0, max: 30 },
  p4: { current: 0, max: 15 }
};

let parkirData = JSON.parse(JSON.stringify(DEFAULT_PARKIR));
let daftarLaporan = [];
let daftarPesan = [];

// =========================================
// TOGGLE SIDEBAR
// =========================================
function toggleSidebar() {
  const sidebar = document.getElementById('adminSidebar');
  if (!sidebar) return;
  sidebar.classList.toggle('collapsed');
  const isCollapsed = sidebar.classList.contains('collapsed');
  localStorage.setItem('siparkir_sidebar_collapsed', isCollapsed ? 'true' : 'false');
}

// =========================================
// RIPPLE EFFECT
// =========================================
document.addEventListener('click', function(e) {
  const btn = e.target.closest('.btn-primary, .btn-danger, .btn-outline-white, .quick-btn, .btn-danger-outline');
  if (!btn) return;
  const circle = document.createElement('span');
  circle.className = 'ripple';
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  circle.style.width = size + 'px';
  circle.style.height = size + 'px';
  circle.style.left = (e.clientX - rect.left - size / 2) + 'px';
  circle.style.top = (e.clientY - rect.top - size / 2) + 'px';
  btn.appendChild(circle);
  setTimeout(() => circle.remove(), 600);
});

// =========================================
// COUNT-UP
// =========================================
function animateCountUp(el, target) {
  if (!el) return;
  const currentVal = parseInt(el.textContent) || 0;
  if (currentVal === target) return;
  const duration = 450;
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const value = Math.round(currentVal + (target - currentVal) * progress);
    el.textContent = value;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// =========================================
// MODAL SYSTEM
// =========================================
let modalResolver = null;

function ensureModalElement() {
  if (document.getElementById('siparkir-modal')) return;
  const overlay = document.createElement('div');
  overlay.id = 'siparkir-modal';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" role="dialog" aria-modal="true">
      <div id="modal-icon" class="modal-icon info">✓</div>
      <div id="modal-title" class="modal-title">Informasi</div>
      <div id="modal-message" class="modal-message"></div>
      <div id="modal-actions" class="modal-actions"></div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(false); });
}

function showModal({ title = 'Informasi', message = '', type = 'info', okText = 'OK', cancelText = null, danger = false }) {
  ensureModalElement();
  const overlay = document.getElementById('siparkir-modal');
  const iconEl = document.getElementById('modal-icon');
  const titleEl = document.getElementById('modal-title');
  const msgEl = document.getElementById('modal-message');
  const actionsEl = document.getElementById('modal-actions');
  const icons = { success: '✓', info: 'i', warning: '!', error: '✕' };
  iconEl.className = 'modal-icon ' + type;
  iconEl.textContent = icons[type] || 'i';
  titleEl.textContent = title;
  msgEl.textContent = message;
  actionsEl.innerHTML = '';
  if (cancelText) {
    const btnCancel = document.createElement('button');
    btnCancel.className = 'modal-btn cancel';
    btnCancel.textContent = cancelText;
    btnCancel.onclick = () => closeModal(false);
    actionsEl.appendChild(btnCancel);
  }
  const btnOk = document.createElement('button');
  btnOk.className = 'modal-btn primary' + (danger ? ' danger' : '');
  btnOk.textContent = okText;
  btnOk.onclick = () => closeModal(true);
  actionsEl.appendChild(btnOk);
  overlay.classList.add('show');
  setTimeout(() => btnOk.focus(), 80);
  return new Promise(resolve => { modalResolver = resolve; });
}

function closeModal(result) {
  const overlay = document.getElementById('siparkir-modal');
  if (!overlay) return;
  overlay.classList.remove('show');
  if (modalResolver) {
    const res = modalResolver;
    modalResolver = null;
    setTimeout(() => res(result), 150);
  }
}

function showSuccess(message, title = 'Berhasil!') {
  return showModal({ title, message, type: 'success', okText: 'Mengerti' });
}
function showWarning(message, title = 'Perhatian') {
  return showModal({ title, message, type: 'warning', okText: 'Mengerti' });
}
function showError(message, title = 'Gagal') {
  return showModal({ title, message, type: 'error', okText: 'Tutup' });
}
function showConfirm(message, title = 'Konfirmasi', okText = 'Ya, Lanjutkan', cancelText = 'Batal', danger = false) {
  return showModal({ title, message, type: 'warning', okText, cancelText, danger });
}

document.addEventListener('keydown', (e) => {
  const overlay = document.getElementById('siparkir-modal');
  if (!overlay || !overlay.classList.contains('show')) return;
  if (e.key === 'Escape') closeModal(false);
  if (e.key === 'Enter') {
    const primary = overlay.querySelector('.modal-btn.primary');
    if (primary) primary.click();
  }
});

// =========================================
// HELPER STATUS
// =========================================
function getStatusKapasitas(current, max) {
  const sisa = max - current;
  const persenSisa = max > 0 ? Math.round((sisa / max) * 100) : 0;
  if (sisa <= 0) {
    return { label: 'Penuh', icon: '🔴', level: 'penuh', color: '#dc2626', badgeClass: 'badge-full', adminBadgeClass: 'badge-penuh', textClass: 'text-red', textColor: '#dc2626' };
  }
  if (persenSisa <= 30) {
    return { label: 'Hampir Penuh', icon: '🟡', level: 'hampir', color: '#f59e0b', badgeClass: 'badge-warning', adminBadgeClass: 'badge-hampir', textClass: 'text-yellow', textColor: '#d97706' };
  }
  return { label: 'Tersedia', icon: '🟢', level: 'tersedia', color: '#10b981', badgeClass: 'badge-available', adminBadgeClass: 'badge-status read', textClass: 'text-green', textColor: '#059669' };
}

// =========================================
// ADMIN AUTH
// =========================================
function setAdminAuthSession(session) {
  const authPlaceholder = document.getElementById('auth-placeholder');
  const adminApp = document.getElementById('admin-app');
  const isAuthenticated = Boolean(session);
  if (authPlaceholder) authPlaceholder.classList.toggle('hidden', isAuthenticated);
  if (adminApp) adminApp.classList.toggle('hidden', !isAuthenticated);
}

function showAdminAuthMessage(message) {
  const messageEl = document.getElementById('admin-auth-message');
  if (messageEl) messageEl.textContent = message;
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const submitButton = document.getElementById('admin-login-submit');
  const formData = new FormData(form);
  const email = formData.get('email');
  const password = formData.get('password');
  showAdminAuthMessage('');
  if (submitButton) submitButton.disabled = true;
  try {
    // Bersihkan sisa sesi lama
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('sb-')) localStorage.removeItem(key);
    });
    const { error } = await adminSupabase.auth.signInWithPassword({ email, password });
    if (error) showAdminAuthMessage(error.message);
  } catch (error) {
    showAdminAuthMessage(error.message || 'Login gagal. Silakan coba lagi.');
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

async function logoutAdmin() {
  const logoutButton = document.querySelector('.sidebar-logout');
  if (logoutButton) logoutButton.disabled = true;
  try {
    const { error } = await adminSupabase.auth.signOut({ scope: 'local' });
    if (error) { await showError(error.message, 'Logout gagal'); return; }

    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('sb-')) localStorage.removeItem(key);
    });

    document.getElementById('admin-login-form')?.reset();
    showAdminAuthMessage('');
    clearAdminSearch(true);
    switchAdminView('dashboard');
    document.getElementById('adminSidebar')?.classList.remove('collapsed');
    localStorage.removeItem('siparkir_sidebar_collapsed');
    setAdminAuthSession(null);
  } catch (error) {
    await showError(error.message || 'Logout gagal. Silakan coba lagi.', 'Logout gagal');
  } finally {
    if (logoutButton) logoutButton.disabled = false;
  }
}

function initAdminAuth() {
  const loginForm = document.getElementById('admin-login-form');
  if (!loginForm) return;
  const sb = ensureSupabase();
  if (!sb) {
    showAdminAuthMessage('Layanan autentikasi tidak dapat dimuat. Muat ulang halaman untuk mencoba lagi.');
    return;
  }
  loginForm.addEventListener('submit', handleAdminLogin);
  sb.auth.onAuthStateChange((_event, session) => { setAdminAuthSession(session); });
  sb.auth.getSession()
    .then(({ data, error }) => {
      if (error) { showAdminAuthMessage(error.message); return; }
      setAdminAuthSession(data.session);
    })
    .catch(error => showAdminAuthMessage(error.message || 'Sesi admin tidak dapat dimuat.'));
}

// =========================================
// DATA LAYER: PARKIR
// =========================================
async function loadParkirDariSupabase() {
  const sb = ensureSupabase();
  if (!sb) return;
  const { data, error } = await sb.from('parking_zones').select('id, name, capacity, occupied').order('id');
  if (error) {
    console.error('Gagal memuat parking_zones:', error);
    return;
  }
  if (!data || data.length === 0) return;
  parkirData = JSON.parse(JSON.stringify(DEFAULT_PARKIR));
  data.forEach(row => {
    const key = String(row.id || '').toLowerCase();
    if (parkirData[key]) {
      parkirData[key].current = Number(row.occupied) || 0;
      parkirData[key].max = Number(row.capacity) || parkirData[key].max;
    }
  });
  syncParkirUI();
  updateDashboardTotal();
  updateVisitorUI();
}

async function simpanParkirKeSupabase() {
  const sb = ensureSupabase();
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  const updates = Object.keys(parkirData).map(key => {
    const id = key.toUpperCase();
    return sb.from('parking_zones')
      .update({ occupied: parkirData[key].current, updated_at: new Date().toISOString() })
      .eq('id', id);
  });
  const results = await Promise.all(updates);
  const err = results.find(r => r.error);
  if (err) {
    console.error('Gagal update parking_zones:', err.error);
    if (!session) {
      showError('Sesi login sudah berakhir, silakan login ulang.');
    }
  }
}

// =========================================
// DATA LAYER: LAPORAN KEHILANGAN
// =========================================
function mapLostReportRow(row) {
  return {
    id: row.id,
    kode: row.code,
    nama: row.reporter_name || '',
    kontak: row.contact || '',
    barang: row.item_desc || '',
    ciri: row.ciri || '',
    lokasi: row.location || '',
    foto: row.photo || '',
    token: row.code,
    status: row.status || 'Belum Dibalas',
    diproses: !!row.diproses,
    ditemukan: !!row.ditemukan,
    diarsipkan: !!row.diarsipkan,
    balasan: row.reply || '',
    waktuDibuat: row.created_at ? new Date(row.created_at).getTime() : Date.now()
  };
}

async function loadLaporanDariSupabase() {
  const sb = ensureSupabase();
  if (!sb) return;
  const { data, error } = await sb.from('lost_reports').select('*').order('created_at', { ascending: false });
  if (error) {
    console.error('Gagal memuat lost_reports:', error);
    return;
  }
  daftarLaporan = (data || []).map(mapLostReportRow);
  renderStatistikAdmin();
  renderLaporanAdmin();
  renderLaporanPengunjung();
  renderRingkasanLaporan();
}

async function insertLaporanKeSupabase(lap) {
  const sb = ensureSupabase();
  if (!sb) {
    console.error('Supabase client belum siap (insert laporan).');
    return null;
  }
  const payload = {
    code: lap.token,
    reporter_name: lap.nama,
    item_desc: lap.barang,
    status: lap.status,
    contact: lap.kontak,
    ciri: lap.ciri,
    location: lap.lokasi,
    photo: lap.foto,
    diproses: lap.diproses,
    ditemukan: lap.ditemukan,
    diarsipkan: lap.diarsipkan,
    reply: lap.balasan
  };
  const { error } = await sb.from('lost_reports').insert([payload]);
  if (error) {
    console.error('DETAIL ERROR insert lost_reports:', error);
    return null;
  }
  return { ...payload, id: payload.code };
}

async function updateLaporanKeSupabase(id, changes) {
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('lost_reports').update(changes).eq('id', id);
  if (error) console.error('DETAIL ERROR update lost_reports:', error);
}

async function deleteLaporanDariSupabase(id) {
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('lost_reports').delete().eq('id', id);
  if (error) console.error('DETAIL ERROR delete lost_reports:', error);
}

// =========================================
// DATA LAYER: PESAN
// =========================================
function mapMessageRow(row) {
  return {
    id: row.id,
    nama: row.sender_name || '',
    kontak: row.contact || '',
    subjek: row.subject || '',
    pesan: row.body || '',
    status: row.status || 'Belum Dibalas',
    balasan: row.reply || '',
    waktuDibuat: row.created_at ? new Date(row.created_at).getTime() : Date.now()
  };
}

async function loadPesanDariSupabase() {
  const sb = ensureSupabase();
  if (!sb) return;
  const { data, error } = await sb.from('messages').select('*').order('created_at', { ascending: false });
  if (error) {
    console.error('Gagal memuat messages:', error);
    return;
  }
  daftarPesan = (data || []).map(mapMessageRow);
  renderStatistikAdmin();
  renderPesanAdmin();
  renderPesanPengunjung();
  renderRingkasanPesan();
}

async function insertPesanKeSupabase(p) {
  const sb = ensureSupabase();
  if (!sb) {
    console.error('Supabase client belum siap (insert pesan).');
    return null;
  }
  const payload = {
    sender_name: p.nama,
    contact: p.kontak,
    subject: p.subjek,
    body: p.pesan,
    status: p.status,
    reply: p.balasan || ''
  };
  const { error } = await sb.from('messages').insert([payload]);
  if (error) {
    console.error('DETAIL ERROR insert messages:', error);
    return null;
  }
  return { ...payload };
}

async function updatePesanKeSupabase(id, changes) {
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('messages').update(changes).eq('id', id);
  if (error) console.error('DETAIL ERROR update messages:', error);
}

async function deletePesanDariSupabase(id) {
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('messages').delete().eq('id', id);
  if (error) console.error('DETAIL ERROR delete messages:', error);
}

// =========================================
// DATA LAYER: ACTIVITY LOGS
// =========================================
async function loadLogDariSupabase() {
  const sb = ensureSupabase();
  if (!sb) return;
  const { data, error } = await sb.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(20);
  if (error) { console.error('Gagal memuat activity_logs:', error); return; }
  const list = document.getElementById('log-aktivitas');
  if (!list) return;
  list.innerHTML = '';
  (data || []).forEach(row => {
    const tgl = row.created_at ? new Date(row.created_at) : new Date();
    const waktu = tgl.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + tgl.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const li = document.createElement('li');
    li.innerHTML = '<p class="font-medium" style="font-size:12px">' + row.description + '</p><span style="font-size:10px;color:#94a3b8">' + waktu + '</span>';
    list.appendChild(li);
  });
}

async function catatLogKeSupabase(deskripsi) {
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('activity_logs').insert([{ description: deskripsi }]);
  if (error) console.error('DETAIL ERROR insert activity_logs:', error);
}

function tambahLogAktivitas(teks) {
  catatLogKeSupabase(teks);
}

// =========================================
// REALTIME
// =========================================
let realtimeChannel = null;

function initRealtime() {
  const sb = ensureSupabase();
  if (!sb) return;
  if (realtimeChannel) sb.removeChannel(realtimeChannel);

  realtimeChannel = sb.channel('siparkir-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'parking_zones' }, () => { loadParkirDariSupabase(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => { loadPesanDariSupabase(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lost_reports' }, () => { loadLaporanDariSupabase(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_logs' }, () => { loadLogDariSupabase(); })
    .subscribe((status) => {
      console.log('[Realtime] status:', status);
    });
}

// =========================================
// NAVIGASI ADMIN
// =========================================
function switchAdminView(view) {
  document.querySelectorAll('.admin-section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById('admin-' + view);
  if (target) target.classList.remove('hidden');
  document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
  const nav = document.getElementById('nav-' + view);
  if (nav) nav.classList.add('active');
  if (view === 'parkir') syncParkirUI();
  if (view === 'pesan') renderPesanAdmin();
  if (view === 'laporan') renderLaporanAdmin();
  renderStatistikAdmin();
}

// =========================================
// NAVIGASI PENGUNJUNG
// =========================================
function switchVisitorView(view) {
  document.querySelectorAll('.v-section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById('v-' + view);
  if (target) target.classList.remove('hidden');
  if (view === 'lapor') { prosesAutoArsipLaporan(); renderLaporanPengunjung(); renderRingkasanLaporan(); }
  if (view === 'hubungi') { renderPesanPengunjung(); renderRingkasanPesan(); }
  if (view === 'home') updateVisitorUI();
  localStorage.setItem('siparkir_visitor_view', view);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =========================================
// UPDATE KAPASITAS (hanya lokal, simpan saat tombol Simpan ditekan)
// =========================================
function updateSlot(id, delta) {
  if (!parkirData[id]) return;
  parkirData[id].current = Math.max(0, Math.min(parkirData[id].max, parkirData[id].current + delta));
  const slider = document.getElementById('range-' + id);
  if (slider) slider.value = parkirData[id].current;
  syncParkirUI();
  updateDashboardTotal();
  updateVisitorUI();
}

function handleSlider(id, val) {
  if (!parkirData[id]) return;
  parkirData[id].current = parseInt(val);
  syncParkirUI();
  updateDashboardTotal();
  updateVisitorUI();
}

function syncParkirUI() {
  Object.keys(parkirData).forEach(id => {
    const d = parkirData[id];
    const pct = d.max > 0 ? Math.round((d.current / d.max) * 100) : 0;
    const status = getStatusKapasitas(d.current, d.max);
    const dt = document.querySelector('.' + id + '-text');
    const db = document.querySelector('.' + id + '-bar');
    if (dt) dt.innerHTML = d.current + ' terisi <span>(' + pct + '%)</span>';
    if (db) { db.style.width = pct + '%'; db.style.backgroundColor = status.color; }
    const lbl = document.getElementById(id + '-terisi-label');
    const val = document.getElementById('val-' + id);
    const rng = document.getElementById('range-' + id);
    if (lbl) lbl.textContent = d.current;
    if (val) val.textContent = d.current;
    if (rng) { rng.max = d.max; rng.value = d.current; }
    const sb = document.getElementById('status-' + id);
    if (sb) { sb.className = status.adminBadgeClass; sb.textContent = status.label; }

    const capEl = document.getElementById('cap-' + id);
    if (capEl) capEl.textContent = d.max;
    const maxLabel = document.getElementById(id + '-max-label');
    if (maxLabel) maxLabel.textContent = d.max;
  });
}

function updateDashboardTotal() {
  const t = Object.values(parkirData).reduce((a, c) => a + c.current, 0);
  const m = Object.values(parkirData).reduce((a, c) => a + c.max, 0);
  const p = m > 0 ? Math.round((t / m) * 100) : 0;
  const s = document.getElementById('total-terisi-stat');
  const sm = document.getElementById('total-max-stat');
  const b = document.getElementById('total-persen-bar');
  const x = document.getElementById('total-persen-text');
  if (s) s.textContent = t;
  if (sm) sm.textContent = m;
  if (b) b.style.width = p + '%';
  if (x) x.textContent = p;
}

function updateVisitorUI() {
  const t = Object.values(parkirData).reduce((a, c) => a + c.current, 0);
  const m = Object.values(parkirData).reduce((a, c) => a + c.max, 0);
  const p = m > 0 ? Math.round((t / m) * 100) : 0;
  const tersedia = m - t;
  const vp = document.getElementById('visitor-total-percent');
  const va = document.getElementById('visitor-total-available');
  if (vp) vp.textContent = p + '%';
  if (va) va.textContent = tersedia;
  Object.keys(parkirData).forEach(id => {
    const d = parkirData[id];
    const pct = d.max > 0 ? Math.round((d.current / d.max) * 100) : 0;
    const avail = d.max - d.current;
    const status = getStatusKapasitas(d.current, d.max);
    const bar = document.getElementById('visitor-bar-' + id);
    const text = document.getElementById('visitor-text-' + id);
    const availEl = document.getElementById('visitor-avail-' + id);
    const badge = document.getElementById('visitor-badge-' + id);
    if (bar) { bar.style.width = pct + '%'; bar.style.backgroundColor = status.color; }
    if (text) { text.textContent = pct + '% Terisi'; text.className = status.textClass + ' bold'; text.style.color = status.textColor; }
    if (availEl) availEl.textContent = avail + ' Slot Tersedia';
    if (badge) { badge.className = status.badgeClass; badge.textContent = status.icon + ' ' + status.label; }
  });
}

async function simpanKapasitas() {
  await simpanParkirKeSupabase();
  tambahLogAktivitas('Admin memperbarui kapasitas parkir real-time');
  showSuccess('Kapasitas parkir berhasil diperbarui!', 'Tersimpan');
}

async function resetSemuaKapasitas() {
  const ok = await showConfirm('Yakin ingin mereset SEMUA kapasitas parkiran menjadi 0?', 'Reset Kapasitas', 'Ya, Reset', 'Batal', true);
  if (!ok) return;
  Object.keys(parkirData).forEach(id => {
    parkirData[id].current = 0;
    const s = document.getElementById('range-' + id);
    if (s) s.value = 0;
  });
  await simpanParkirKeSupabase();
  syncParkirUI();
  updateDashboardTotal();
  updateVisitorUI();
  tambahLogAktivitas('Admin mereset kapasitas semua parkiran menjadi 0');
  showSuccess('Semua kapasitas parkiran berhasil direset menjadi 0!', 'Reset Berhasil');
}

// =========================================
// SEARCH ADMIN
// =========================================
function normalizeSearch(s) { return (s || '').toString().toLowerCase().trim(); }

function handleSearchInput(val) {
  adminSearchQuery = val;
  const clearBtn = document.getElementById('adminSearchClear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !val || val.trim() === '');
  renderPesanAdmin();
  renderLaporanAdmin();
  renderStatistikAdmin();
}

function handleSearchKeydown(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  jalankanPencarianAdmin();
}

function jalankanPencarianAdmin() {
  const q = normalizeSearch(adminSearchQuery);
  if (!q) { showWarning('Ketik kode laporan, subjek pesan, nama, atau kata kunci terlebih dahulu.'); return; }
  const laporanCocok = daftarLaporan.filter(p => {
    const teks = [p.token, p.nama, p.barang, p.ciri, p.lokasi, p.kontak, p.balasan, p.status].map(x => normalizeSearch(x)).join(' | ');
    return teks.includes(q);
  });
  const pesanCocok = daftarPesan.filter(p => {
    const teks = [p.nama, p.kontak, p.subjek, p.pesan, p.balasan, p.status].map(x => normalizeSearch(x)).join(' | ');
    return teks.includes(q);
  });
  const totalCocok = laporanCocok.length + pesanCocok.length;
  if (totalCocok === 0) { showWarning('Tidak ditemukan laporan atau pesan yang cocok dengan "' + adminSearchQuery.trim() + '".'); return; }
  if (laporanCocok.length > 0) switchAdminView('laporan');
  else if (pesanCocok.length > 0) switchAdminView('pesan');
  renderLaporanAdmin();
  renderPesanAdmin();
  setTimeout(() => {
    const item = document.querySelector('.message-item.search-hit');
    if (item) {
      item.scrollIntoView({ behavior: 'smooth', block: 'center' });
      item.classList.add('search-flash');
      setTimeout(() => item.classList.remove('search-flash'), 1600);
    }
  }, 120);
  tambahLogAktivitas('Admin mencari: "' + adminSearchQuery.trim() + '" → ' + totalCocok + ' hasil ditemukan');
}

function clearAdminSearch(silent = false) {
  adminSearchQuery = '';
  const input = document.getElementById('adminSearch');
  if (input) input.value = '';
  const clearBtn = document.getElementById('adminSearchClear');
  if (clearBtn) clearBtn.classList.add('hidden');
  renderPesanAdmin();
  renderLaporanAdmin();
  renderStatistikAdmin();
  if (!silent) showSuccess('Pencarian dihapus. Semua data ditampilkan.', 'Pencarian Direset');
}

function itemCocokSearch(fields, q) {
  if (!q) return true;
  const teks = fields.map(x => normalizeSearch(x)).join(' | ');
  return teks.includes(q);
}

// =========================================
// STATISTIK ADMIN
// =========================================
function renderStatistikAdmin() {
  prosesAutoArsipLaporan();
  const aktifBelum = daftarLaporan.filter(p => !p.diarsipkan && !p.diproses && !p.ditemukan).length;
  const sudahDitemukan = daftarLaporan.filter(p => p.ditemukan && !p.diarsipkan).length;
  const pesanBelum = daftarPesan.filter(p => p.status === 'Belum Dibalas').length;
  const sm = document.getElementById('stat-menunggu');
  const spb = document.getElementById('stat-pesan-belum');
  const ss = document.getElementById('stat-selesai');
  if (sm) animateCountUp(sm, aktifBelum);
  if (spb) animateCountUp(spb, pesanBelum);
  if (ss) animateCountUp(ss, sudahDitemukan);
  const scPesan = document.getElementById('sidebar-pesan-count');
  const scLapor = document.getElementById('sidebar-laporan-count');
  if (scPesan) scPesan.textContent = daftarPesan.length;
  if (scLapor) scLapor.textContent = daftarLaporan.length;
  const dashContainer = document.getElementById('dashboard-pesan-terbaru');
  if (dashContainer) {
    const latest = daftarPesan.slice(0, 2);
    if (latest.length === 0) {
      dashContainer.innerHTML = '<div style="font-size:11px;color:#94a3b8;text-align:center;padding:12px">Belum ada pesan.</div>';
    } else {
      dashContainer.innerHTML = latest.map(p => {
        const isRead = p.status === 'Sudah Dibalas';
        const badgeClass = isRead ? 'badge-status read' : 'badge-status unread';
        const avatarColor = isRead ? 'avatar green' : 'avatar blue';
        const initial = p.nama ? p.nama.charAt(0).toUpperCase() : '?';
        return `
          <div class="message-item" style="margin-bottom:0">
            <div class="message-header">
              <div class="flex items-center gap-2">
                <div class="${avatarColor}">${initial}</div>
                <div>
                  <div class="text-xs font-bold">${p.nama}</div>
                  <div style="font-size:10px;color:#64748b">${p.subjek || '-'}</div>
                </div>
              </div>
              <span class="${badgeClass}">${p.status}</span>
            </div>
            <p class="text-xs mt-2">${p.pesan}</p>
          </div>
        `;
      }).join('');
    }
  }
}

// =========================================
// ADMIN: PESAN
// =========================================
function renderPesanAdmin() {
  const container = document.getElementById('daftar-pesan');
  if (!container) return;
  const q = normalizeSearch(adminSearchQuery);
  const belum = daftarPesan.filter(p => p.status === 'Belum Dibalas').length;
  const sudah = daftarPesan.filter(p => p.status === 'Sudah Dibalas').length;
  const tp = document.getElementById('total-pesan');
  const tb = document.getElementById('total-belum');
  const ts = document.getElementById('total-sudah');
  if (tp) tp.textContent = daftarPesan.length;
  if (tb) tb.textContent = belum;
  if (ts) ts.textContent = sudah;
  const source = q ? daftarPesan.filter(p => itemCocokSearch([p.nama, p.kontak, p.subjek, p.pesan, p.balasan, p.status], q)) : daftarPesan;
  const infoEl = document.getElementById('search-info-pesan');
  if (infoEl) {
    if (q) {
      infoEl.classList.remove('hidden');
      infoEl.innerHTML = '🔍 Menampilkan <b>' + source.length + '</b> dari ' + daftarPesan.length + ' pesan untuk kata kunci "<b>' + adminSearchQuery.trim() + '</b>" <a href="javascript:void(0)" onclick="clearAdminSearch()" style="color:#1e40af;font-weight:700;margin-left:6px">Hapus filter</a>';
    } else {
      infoEl.classList.add('hidden');
      infoEl.innerHTML = '';
    }
  }
  if (source.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:32px;color:#94a3b8;font-size:12px;border:1px dashed #cbd5e1;border-radius:12px">' + (q ? 'Tidak ada pesan yang cocok dengan "' + adminSearchQuery.trim() + '".' : 'Belum ada pesan masuk.') + '</div>';
  } else {
    container.innerHTML = source.map(p => {
      const isRead = p.status === 'Sudah Dibalas';
      const badgeClass = isRead ? 'badge-status read' : 'badge-status unread';
      const avatarColor = isRead ? 'avatar green' : 'avatar blue';
      const initial = p.nama ? p.nama.charAt(0).toUpperCase() : '?';
      const isHit = q && itemCocokSearch([p.nama, p.kontak, p.subjek, p.pesan, p.balasan, p.status], q);
      return `
        <div class="message-item ${isHit ? 'search-hit' : ''}" data-id="${p.id}">
          <div class="message-header">
            <div class="flex items-center gap-2.5">
              <div class="${avatarColor}">${initial}</div>
              <div>
                <div class="text-xs font-bold">${p.nama}</div>
                <div style="font-size:10px;color:#64748b">${p.kontak || '-'}</div>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span class="${badgeClass}">${p.status}</span>
              <button onclick="hapusPesan('${p.id}')" class="btn-icon-danger">🗑️</button>
            </div>
          </div>
          <p class="text-xs" style="margin-top:10px;background:#f8fafc;padding:10px;border-radius:8px">
            <strong>Subjek:</strong> ${p.subjek || '-'}<br>
            ${p.pesan}
            ${p.balasan ? `<br><br><strong>Balasan Admin:</strong> <span style="color:#047857;font-weight:600">${p.balasan}</span>` : ''}
          </p>
          <div style="display:flex;justify-content:flex-end;margin-top:8px">
            <button onclick="toggleBalasPesan('${p.id}')" class="btn-primary" style="padding:6px 10px;font-size:11px">
              ${isRead ? 'Edit Balasan' : '↩️ Balas Pesan'}
            </button>
          </div>
          <div id="reply-pesan-${p.id}" class="hidden" style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;gap:8px">
            <input type="text" id="reply-input-pesan-${p.id}" placeholder="Tulis balasan admin..." class="input-field" value="${p.balasan || ''}">
            <button onclick="kirimBalasanPesan('${p.id}')" class="btn-primary">Kirim</button>
          </div>
        </div>
      `;
    }).join('');
  }
}

function pakaiTemplate(el) {
  const teks = el.textContent.trim();
  const daftar = Array.from(document.querySelectorAll('#daftar-pesan .message-item'));
  if (daftar.length === 0) { showWarning('Belum ada pesan untuk dibalas.'); return; }
  let target = daftar.find(item => {
    const id = item.getAttribute('data-id');
    const box = document.getElementById('reply-pesan-' + id);
    return box && !box.classList.contains('hidden');
  });
  if (!target) target = daftar[0];
  const id = target.getAttribute('data-id');
  const box = document.getElementById('reply-pesan-' + id);
  const input = document.getElementById('reply-input-pesan-' + id);
  if (box && input) { box.classList.remove('hidden'); input.value = teks; input.focus(); }
}

function toggleBalasPesan(id) {
  const box = document.getElementById('reply-pesan-' + id);
  if (box) box.classList.toggle('hidden');
}

async function kirimBalasanPesan(id) {
  const input = document.getElementById('reply-input-pesan-' + id);
  if (!input) return;
  const teks = input.value.trim();
  if (!teks) { showWarning('Tulis balasan terlebih dahulu.'); return; }
  const pesan = daftarPesan.find(p => String(p.id) === String(id));
  if (!pesan) return;
  await updatePesanKeSupabase(pesan.id, { reply: teks, status: 'Sudah Dibalas' });
  showSuccess('Balasan pesan berhasil dikirim!', 'Terkirim');
}

async function hapusPesan(id) {
  const ok = await showConfirm('Hapus pesan ini secara permanen?', 'Hapus Pesan', 'Ya, Hapus', 'Batal', true);
  if (!ok) return;
  await deletePesanDariSupabase(id);
  showSuccess('Pesan berhasil dihapus.');
}

async function hapusSemuaPesan() {
  const ok = await showConfirm('Yakin ingin menghapus SEMUA pesan masuk?', 'Hapus Semua Pesan', 'Ya, Hapus Semua', 'Batal', true);
  if (!ok) return;
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) { console.error('DETAIL ERROR delete all messages:', error); showError(error.message); return; }
  showSuccess('Semua pesan berhasil dihapus!', 'Terhapus');
}

// =========================================
// ADMIN: LAPORAN
// =========================================
function setFilterArsip(flag) {
  filterLaporanArsip = flag;
  const btnAktif = document.getElementById('btn-laporan-aktif');
  const btnArsip = document.getElementById('btn-laporan-arsip');
  if (btnAktif && btnArsip) {
    btnAktif.classList.toggle('active', !flag);
    btnArsip.classList.toggle('active', flag);
  }
  renderLaporanAdmin();
}

function renderLaporanAdmin() {
  const container = document.getElementById('daftar-laporan');
  if (!container) return;
  prosesAutoArsipLaporan();
  const q = normalizeSearch(adminSearchQuery);
  const arsipList = daftarLaporan.filter(p => p.diarsipkan);
  const aktifList = daftarLaporan.filter(p => !p.diarsipkan);
  const jumlahArsip = document.getElementById('jumlah-arsip');
  if (jumlahArsip) jumlahArsip.textContent = arsipList.length;
  const belum = aktifList.filter(p => !p.diproses && !p.ditemukan).length;
  const sudah = aktifList.filter(p => p.ditemukan).length;
  const tl = document.getElementById('total-laporan');
  const lb = document.getElementById('laporan-belum');
  const ls = document.getElementById('laporan-sudah');
  if (tl) tl.textContent = daftarLaporan.length;
  if (lb) lb.textContent = belum;
  if (ls) ls.textContent = sudah;
  let source = filterLaporanArsip ? arsipList : aktifList;
  if (q) source = daftarLaporan.filter(p => itemCocokSearch([p.token, p.nama, p.barang, p.ciri, p.lokasi, p.kontak, p.balasan, p.status], q));
  const infoEl = document.getElementById('search-info-laporan');
  if (infoEl) {
    if (q) {
      infoEl.classList.remove('hidden');
      infoEl.innerHTML = '🔍 Menampilkan <b>' + source.length + '</b> laporan untuk kata kunci "<b>' + adminSearchQuery.trim() + '</b>" (semua status) <a href="javascript:void(0)" onclick="clearAdminSearch()" style="color:#1e40af;font-weight:700;margin-left:6px">Hapus filter</a>';
    } else {
      infoEl.classList.add('hidden');
      infoEl.innerHTML = '';
    }
  }
  if (source.length === 0) {
    container.innerHTML = `<div style="text-align:center;padding:32px;color:#94a3b8;font-size:12px;border:1px dashed #cbd5e1;border-radius:12px">
      ${q ? 'Tidak ada laporan yang cocok dengan "' + adminSearchQuery.trim() + '".' : (filterLaporanArsip ? 'Belum ada laporan yang diarsipkan.' : 'Belum ada laporan kehilangan aktif.')}
    </div>`;
    return;
  }
  container.innerHTML = source.map(p => {
    const diproses = !!p.diproses;
    const ditemukan = !!p.ditemukan;
    const diarsipkan = !!p.diarsipkan;
    let statusText = 'Belum Dibalas';
    let badgeClass = 'badge-status unread';
    if (diarsipkan) { statusText = 'Diarsipkan'; badgeClass = 'badge-status unread'; }
    else if (ditemukan) { statusText = 'Ditemukan'; badgeClass = 'badge-status read'; }
    else if (diproses) { statusText = 'Diproses'; badgeClass = 'badge-status progress'; }
    const avatarColor = (diproses || ditemukan) && !diarsipkan ? 'avatar green' : 'avatar blue';
    const initial = p.nama ? p.nama.charAt(0).toUpperCase() : '?';
    const isHit = q && itemCocokSearch([p.token, p.nama, p.barang, p.ciri, p.lokasi, p.kontak, p.balasan, p.status], q);
    return `
      <div class="message-item ${isHit ? 'search-hit' : ''}" data-id="${p.id}" style="${diarsipkan ? 'opacity:0.85; border-style:dashed;' : ''}">
        <div class="message-header">
          <div class="flex items-center gap-2.5">
            <div class="${avatarColor}">${initial}</div>
            <div>
              <div class="text-xs font-bold">${p.nama}</div>
              <div style="font-size:10px;color:#64748b">${p.kontak || '-'}</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span style="font-size:10px;color:#94a3b8">Kode: ${p.token}</span>
            <span class="${badgeClass}">${statusText}</span>
            <button onclick="hapusLaporan('${p.id}')" class="btn-icon-danger">🗑️</button>
          </div>
        </div>
        <p class="text-xs" style="margin-top:10px;background:#f8fafc;padding:10px;border-radius:8px">
          <strong>Barang:</strong> ${p.barang}<br>
          <strong>Ciri-ciri:</strong> ${p.ciri || '-'}<br>
          <strong>Lokasi:</strong> ${p.lokasi}
          ${p.foto ? `<br><img src="${p.foto}" alt="Foto Barang" style="margin-top:8px; max-height:150px; border-radius:8px; border:1px solid #cbd5e1;">` : ''}
          ${p.balasan ? `<br><br><strong>Balasan Admin:</strong> <span style="color:#047857;font-weight:600">${p.balasan}</span>` : ''}
        </p>
        ${!diarsipkan ? `
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:10px;padding:8px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:12px;">
          <label style="display:flex;align-items:center;gap:6px;font-weight:600;color:#0f2a5f;cursor:pointer;">
            <input type="checkbox" ${diproses ? 'checked' : ''} onchange="ubahStatusLaporan('${p.id}', 'diproses', this.checked)">
            Laporan Diproses
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-weight:600;color:#065f46;cursor:pointer;">
            <input type="checkbox" ${ditemukan ? 'checked' : ''} onchange="ubahStatusLaporan('${p.id}', 'ditemukan', this.checked)">
            Barang Ditemukan
          </label>
        </div>
        ` : `
        <div style="margin-top:10px;padding:8px 10px;background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;font-size:11px;color:#92400e;font-weight:600;">
          📦 Laporan ini sudah diarsipkan karena melewati batas waktu pencarian (1 bulan).
        </div>
        `}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap;gap:8px;">
          <div>
            ${!diarsipkan ? `<button onclick="arsipkanLaporan('${p.id}')" class="btn-danger-outline">📦 Arsipkan</button>` : `<button onclick="pulihkanLaporan('${p.id}')" class="btn-primary" style="padding:6px 10px;font-size:11px;">↩️ Pulihkan</button>`}
          </div>
          ${!diarsipkan ? `<button onclick="toggleBalasLaporan('${p.id}')" class="btn-primary" style="padding:6px 10px;font-size:11px">${p.balasan ? 'Edit Balasan' : '↩️ Balas Laporan'}</button>` : ''}
        </div>
        ${!diarsipkan ? `
        <div id="reply-laporan-${p.id}" class="hidden" style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;gap:8px">
          <input type="text" id="reply-input-laporan-${p.id}" placeholder="Tulis balasan untuk laporan ini..." class="input-field" value="${p.balasan || ''}">
          <button onclick="kirimBalasanLaporan('${p.id}')" class="btn-primary">Kirim</button>
        </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function ubahStatusLaporan(id, jenis, checked) {
  const lap = daftarLaporan.find(p => String(p.id) === String(id));
  if (!lap) return;
  const changes = {};
  if (jenis === 'diproses') {
    changes.diproses = checked;
    if (checked) changes.ditemukan = false;
  } else if (jenis === 'ditemukan') {
    changes.ditemukan = checked;
    if (checked) changes.diproses = false;
  }
  const diprosesBaru = changes.diproses !== undefined ? changes.diproses : lap.diproses;
  const ditemukanBaru = changes.ditemukan !== undefined ? changes.ditemukan : lap.ditemukan;
  changes.status = ditemukanBaru ? 'Ditemukan' : diprosesBaru ? 'Diproses' : 'Belum Dibalas';
  await updateLaporanKeSupabase(lap.id, changes);
}

async function arsipkanLaporan(id) {
  const ok = await showConfirm('Arsipkan laporan ini? Pengunjung tidak akan melihat laporan ini lagi di tab "Status & Balasan".', 'Arsipkan Laporan', 'Ya, Arsipkan', 'Batal');
  if (!ok) return;
  const lap = daftarLaporan.find(p => String(p.id) === String(id));
  if (!lap) return;
  await updateLaporanKeSupabase(lap.id, { diarsipkan: true, status: 'Diarsipkan' });
  showSuccess('Laporan berhasil diarsipkan dan disembunyikan dari pengunjung.', 'Diarsipkan');
}

async function pulihkanLaporan(id) {
  const ok = await showConfirm('Pulihkan laporan dari arsip ke daftar aktif?', 'Pulihkan Laporan', 'Ya, Pulihkan', 'Batal');
  if (!ok) return;
  const lap = daftarLaporan.find(p => String(p.id) === String(id));
  if (!lap) return;
  const statusBaru = lap.ditemukan ? 'Ditemukan' : lap.diproses ? 'Diproses' : 'Belum Dibalas';
  await updateLaporanKeSupabase(lap.id, { diarsipkan: false, status: statusBaru });
  showSuccess('Laporan berhasil dipulihkan.', 'Dipulihkan');
}

function toggleBalasLaporan(id) {
  const box = document.getElementById('reply-laporan-' + id);
  if (box) box.classList.toggle('hidden');
}

async function kirimBalasanLaporan(id) {
  const input = document.getElementById('reply-input-laporan-' + id);
  if (!input) return;
  const teks = input.value.trim();
  if (!teks) { showWarning('Tulis balasan terlebih dahulu.'); return; }
  const lap = daftarLaporan.find(p => String(p.id) === String(id));
  if (!lap) return;
  const changes = { reply: teks };
  if (!lap.diproses && !lap.ditemukan) { changes.diproses = true; changes.status = 'Diproses'; }
  await updateLaporanKeSupabase(lap.id, changes);
  showSuccess('Balasan laporan berhasil dikirim!', 'Terkirim');
}

async function hapusLaporan(id) {
  const ok = await showConfirm('Hapus laporan kehilangan ini secara permanen?', 'Hapus Laporan', 'Ya, Hapus', 'Batal', true);
  if (!ok) return;
  await deleteLaporanDariSupabase(id);
  showSuccess('Laporan kehilangan berhasil dihapus.');
}

async function hapusSemuaLaporan() {
  const ok = await showConfirm('Yakin ingin menghapus SEMUA laporan kehilangan?', 'Hapus Semua Laporan', 'Ya, Hapus Semua', 'Batal', true);
  if (!ok) return;
  const sb = ensureSupabase();
  if (!sb) return;
  const { error } = await sb.from('lost_reports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) { console.error('DETAIL ERROR delete all lost_reports:', error); showError(error.message); return; }
  showSuccess('Semua laporan kehilangan berhasil dihapus!', 'Terhapus');
}

// =========================================
// AUTO ARSIP
// =========================================
function prosesAutoArsipLaporan() {
  if (!Array.isArray(daftarLaporan)) return;
  const now = Date.now();
  daftarLaporan.forEach(lap => {
    if (!lap.diarsipkan && lap.waktuDibuat) {
      const umur = now - lap.waktuDibuat;
      if (umur > BATAS_WAKTU_ARSIP) {
        updateLaporanKeSupabase(lap.id, { diarsipkan: true, status: 'Diarsipkan' });
      }
    }
  });
}

// =========================================
// PENGUNJUNG: LAPOR
// =========================================
function switchLaporTab(tab) {
  document.querySelectorAll('#v-lapor .tab-btn').forEach(b => b.classList.remove('active'));
  const btns = document.querySelectorAll('#v-lapor .tab-btn');
  if (tab === 'buat' && btns[0]) btns[0].classList.add('active');
  if (tab === 'publik' && btns[1]) btns[1].classList.add('active');
  if (tab === 'cek' && btns[2]) btns[2].classList.add('active');
  document.getElementById('tab-lapor-buat').classList.toggle('hidden', tab !== 'buat');
  document.getElementById('tab-lapor-publik').classList.toggle('hidden', tab !== 'publik');
  document.getElementById('tab-lapor-cek').classList.toggle('hidden', tab !== 'cek');
  if (tab === 'publik') { prosesAutoArsipLaporan(); renderLaporanPengunjung(); }
}

async function batalkanLaporan() {
  const ok = await showConfirm('Batalkan pembuatan laporan kehilangan?\nSemua isian dan foto yang sudah dipilih akan dihapus.', 'Batalkan Laporan', 'Ya, Batalkan', 'Lanjut Mengisi', true);
  if (!ok) return;
  const form = document.getElementById('formLapor');
  if (form) form.reset();
  fotoBase64SaatIni = '';
  const preview = document.getElementById('fotoPreview');
  const areaText = document.getElementById('uploadAreaText');
  const fileInput = document.getElementById('fotoBarang');
  if (preview) { preview.style.display = 'none'; preview.src = ''; }
  if (areaText) areaText.textContent = '🖼️ Drag and-Drop foto barang di sini (atau klik untuk memilih)';
  if (fileInput) fileInput.value = '';
  showSuccess('Pembuatan laporan dibatalkan. Formulir sudah dikosongkan.', 'Dibatalkan');
}

function handleFileFoto(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  bacaFileFoto(file);
}

function bacaFileFoto(file) {
  if (!file.type.startsWith('image/')) { showWarning('File harus berupa gambar (JPG/PNG).'); return; }
  const reader = new FileReader();
  reader.onload = function(ev) {
    fotoBase64SaatIni = ev.target.result;
    const preview = document.getElementById('fotoPreview');
    const areaText = document.getElementById('uploadAreaText');
    if (preview) { preview.src = fotoBase64SaatIni; preview.style.display = 'block'; }
    if (areaText) areaText.textContent = '✅ Foto terpilih: ' + file.name + ' (klik untuk ganti)';
  };
  reader.readAsDataURL(file);
}

async function submitLaporan(e) {
  e.preventDefault();
  const nama = document.getElementById('namaPelapor').value.trim();
  const nim = document.getElementById('nimPelapor').value.trim();
  const barang = document.getElementById('namaBarang').value.trim();
  const ciri = document.getElementById('ciriBarang').value.trim();
  const lokasi = document.getElementById('lokasiTerakhir').value.trim();
  const wa = document.getElementById('waPelapor').value.trim();
  const token = 'PKR-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  const baru = {
    token,
    nama,
    kontak: nim + ' / ' + wa,
    barang,
    ciri,
    lokasi,
    foto: fotoBase64SaatIni || '',
    status: 'Belum Dibalas',
    diproses: false,
    ditemukan: false,
    diarsipkan: false,
    balasan: ''
  };
  const inserted = await insertLaporanKeSupabase(baru);
  if (!inserted) {
    await showError('Gagal mengirim laporan ke server. Coba lagi. (Detail error ada di Console browser)');
    return;
  }
  showSuccess('Laporan Kehilangan Berhasil Dikirim!\n\nKode Anda: ' + token + '\n\nSimpan kode ini untuk mengecek status laporan.', 'Laporan Terkirim');
  document.getElementById('formLapor').reset();
  fotoBase64SaatIni = '';
  const preview = document.getElementById('fotoPreview');
  const areaText = document.getElementById('uploadAreaText');
  if (preview) { preview.style.display = 'none'; preview.src = ''; }
  if (areaText) areaText.textContent = '🖼️ Drag and-Drop foto barang di sini (atau klik untuk memilih)';
  switchLaporTab('publik');
}

function renderLaporanPengunjung() {
  const container = document.getElementById('daftar-laporan-pengunjung');
  if (!container) return;
  const aktifSaja = daftarLaporan.filter(p => !p.diarsipkan);
  if (aktifSaja.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:32px;color:#94a3b8;font-size:12px;border:1px dashed #cbd5e1;border-radius:12px">Belum ada laporan kehilangan aktif.</div>';
    return;
  }
  container.innerHTML = aktifSaja.map(p => {
    const ditemukan = !!p.ditemukan;
    const diproses = !!p.diproses;
    let statusText = 'Belum Dibalas';
    let badgeClass = 'badge-status unread';
    if (ditemukan) { statusText = 'Barang Ditemukan'; badgeClass = 'badge-status read'; }
    else if (diproses) { statusText = 'Laporan Diproses'; badgeClass = 'badge-status progress'; }
    return `
      <div class="message-item">
        <div class="message-header">
          <div>
            <div class="text-xs font-bold">${p.nama} <span style="font-weight:400;color:#64748b">(${p.lokasi})</span></div>
            <div style="font-size:10px;color:#94a3b8">Kode: <b>${p.token}</b></div>
          </div>
          <span class="${badgeClass}">${statusText}</span>
        </div>
        <p class="text-xs" style="margin-top:10px;background:#f8fafc;padding:10px;border-radius:8px">
          <strong>Barang:</strong> ${p.barang}<br>
          <strong>Ciri-ciri:</strong> ${p.ciri || '-'}<br><br>
          ${p.foto ? `<img src="${p.foto}" alt="Foto Barang" style="max-height:140px; border-radius:8px; border:1px solid #cbd5e1; margin-bottom:8px;"><br>` : ''}
          <strong>Balasan Admin:</strong>
          ${p.balasan ? `<span style="color:#047857;font-weight:600">${p.balasan}</span>` : '<span style="color:#94a3b8;font-style:italic">Belum ada balasan dari admin.</span>'}
        </p>
      </div>
    `;
  }).join('');
}

function renderRingkasanLaporan() {
  const aktif = daftarLaporan.filter(p => !p.diarsipkan);
  const total = document.getElementById('visitor-total-laporan');
  const dibalas = document.getElementById('visitor-total-dibalas');
  if (total) total.textContent = aktif.length;
  if (dibalas) dibalas.textContent = aktif.filter(p => p.ditemukan || p.diproses).length;
}

async function cekToken() {
  const token = document.getElementById('inputToken').value.trim();
  const result = document.getElementById('hasilCekToken');
  if (!result) return;
  if (!token) { showWarning('Masukkan kode terlebih dahulu.'); return; }
  const sb = ensureSupabase();
  if (!sb) return;
  const { data, error } = await sb.from('lost_reports').select('*').eq('code', token.toUpperCase()).maybeSingle();
  result.classList.remove('hidden');
  if (error) { console.error('DETAIL ERROR cek token:', error); result.innerHTML = 'Gagal memeriksa kode: ' + error.message; result.style.color = '#dc2626'; return; }
  if (!data) { result.innerHTML = 'Kode tidak ditemukan.'; result.style.color = '#dc2626'; return; }
  const found = mapLostReportRow(data);
  if (found.diarsipkan) {
    result.innerHTML = 'Status: <b>Diarsipkan (Melewati Batas Waktu)</b><br>Laporan ini telah diarsipkan karena melewati batas waktu pencarian maksimal 1 bulan.';
    result.style.color = '#b45309';
  } else if (found.ditemukan) {
    result.innerHTML = 'Status: <b>Barang Ditemukan</b>' + (found.balasan ? '<br>Balasan: <b>' + found.balasan + '</b>' : '');
    result.style.color = '#059669';
  } else if (found.diproses) {
    result.innerHTML = 'Status: <b>Laporan Sedang Diproses</b>' + (found.balasan ? '<br>Balasan: <b>' + found.balasan + '</b>' : '');
    result.style.color = '#2563eb';
  } else {
    result.innerHTML = 'Status: <b>Belum Dibalas</b> — Admin sedang meninjau laporan Anda.';
    result.style.color = '#d97706';
  }
}

// =========================================
// PENGUNJUNG: HUBUNGI
// =========================================
function switchHubungiTab(tab) {
  document.querySelectorAll('#v-hubungi .tab-btn').forEach(b => b.classList.remove('active'));
  const btns = document.querySelectorAll('#v-hubungi .tab-btn');
  if (tab === 'kirim' && btns[0]) btns[0].classList.add('active');
  if (tab === 'riwayat' && btns[1]) btns[1].classList.add('active');
  document.getElementById('tab-hubungi-kirim').classList.toggle('hidden', tab !== 'kirim');
  document.getElementById('tab-hubungi-riwayat').classList.toggle('hidden', tab !== 'riwayat');
  if (tab === 'riwayat') renderPesanPengunjung();
}

async function submitPesan(e) {
  e.preventDefault();
  const nama = document.getElementById('namaPengirim').value.trim();
  const kontak = document.getElementById('kontakPengirim').value.trim();
  const subjek = document.getElementById('subjekPesan').value.trim();
  const isi = document.getElementById('isiPesan').value.trim();
  const baru = { nama, kontak, subjek, pesan: isi, status: 'Belum Dibalas', balasan: '' };
  const inserted = await insertPesanKeSupabase(baru);
  if (!inserted) { await showError('Gagal mengirim pesan ke server. Coba lagi. (Detail error ada di Console browser)'); return; }
  showSuccess('Pesan berhasil dikirim ke Admin!', 'Pesan Terkirim');
  document.getElementById('formPesan').reset();
  switchHubungiTab('riwayat');
}

function renderPesanPengunjung() {
  const container = document.getElementById('daftar-pesan-pengunjung');
  if (!container) return;
  if (daftarPesan.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:32px;color:#94a3b8;font-size:12px;border:1px dashed #cbd5e1;border-radius:12px">Belum ada riwayat pesan.</div>';
    return;
  }
  container.innerHTML = daftarPesan.map(p => {
    const isRead = p.status === 'Sudah Dibalas';
    const badgeClass = isRead ? 'badge-status read' : 'badge-status unread';
    return `
      <div class="message-item">
        <div class="message-header">
          <div>
            <div class="text-xs font-bold">${p.nama} <span style="font-weight:400;color:#64748b">(${p.kontak})</span></div>
            <div style="font-size:10px;color:#94a3b8">Subjek: <b>${p.subjek || '-'}</b></div>
          </div>
          <span class="${badgeClass}">${p.status}</span>
        </div>
        <p class="text-xs" style="margin-top:10px;background:#f8fafc;padding:10px;border-radius:8px">
          <strong>Pesan:</strong> ${p.pesan}<br><br>
          <strong>Balasan Admin:</strong>
          ${p.balasan ? `<span style="color:#047857;font-weight:600">${p.balasan}</span>` : '<span style="color:#94a3b8;font-style:italic">Belum ada balasan dari admin.</span>'}
        </p>
      </div>
    `;
  }).join('');
}

function renderRingkasanPesan() {
  const total = document.getElementById('visitor-total-pesan');
  const dibalas = document.getElementById('visitor-pesan-dibalas');
  if (total) total.textContent = daftarPesan.length;
  if (dibalas) dibalas.textContent = daftarPesan.filter(p => p.status === 'Sudah Dibalas').length;
}

// =========================================
// DRAG & DROP FOTO + INISIALISASI
// =========================================
function initDragDropFoto() {
  const area = document.getElementById('uploadArea');
  const input = document.getElementById('fotoBarang');
  if (!area || !input) return;
  ['dragenter', 'dragover'].forEach(ev => {
    area.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); area.classList.add('dragover'); });
  });
  ['dragleave', 'drop'].forEach(ev => {
    area.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); area.classList.remove('dragover'); });
  });
  area.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length > 0) bacaFileFoto(files[0]);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  ensureModalElement();
  initDragDropFoto();
  initAdminAuth();

  await Promise.all([
    loadParkirDariSupabase(),
    loadPesanDariSupabase(),
    loadLaporanDariSupabase(),
    loadLogDariSupabase()
  ]);

  initRealtime();

  syncParkirUI();
  updateDashboardTotal();
  updateVisitorUI();
  renderStatistikAdmin();
  renderPesanAdmin();
  renderLaporanAdmin();
  renderLaporanPengunjung();
  renderRingkasanLaporan();
  renderPesanPengunjung();
  renderRingkasanPesan();

  const lastView = localStorage.getItem('siparkir_visitor_view');
  if (lastView && document.getElementById('v-' + lastView)) switchVisitorView(lastView);
  const sidebar = document.getElementById('adminSidebar');
  const savedCollapsed = localStorage.getItem('siparkir_sidebar_collapsed');
  if (sidebar && savedCollapsed === 'true') sidebar.classList.add('collapsed');
});