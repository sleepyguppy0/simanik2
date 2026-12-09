'use strict';
/* ============================================================
   SIMANIK — crm.js
   Modul CRM Kontak + Blast WhatsApp (Fonnte). Hanya untuk Pemilik.
   Data dimuat saat halaman dibuka; ubah/hapus bersifat optimistik.
   ============================================================ */
const SEG = ['Pelanggan', 'Pemasok', 'Mitra', 'Lainnya'];
const CRM = { d: null, tab: 'kontak', q: '', seg: '', loading: false, err: '', poll: 0 };
NAV.splice(NAV.findIndex(n => n[0] === 'laporan'), 0, ['kontak', 'Kontak & Pesan', 'chat']);
OWNER_ONLY.push('kontak');

const hpOk = v => /^08\d{8,12}$/.test(String(v || ''));
const elig = k => k.opt_out !== 'ya' && hpOk(k.no_wa) && k.status_wa !== 'Tidak Terdaftar';
const waBadge = k => k.status_wa === 'Terdaftar' ? '<span class="badge g">WA aktif</span>' : k.status_wa === 'Tidak Terdaftar' ? '<span class="badge b">Tidak di WA</span>' : (hpOk(k.no_wa) ? '<span class="badge i">Belum dicek</span>' : '');
const kById = id => (CRM.d ? CRM.d.kontak : []).find(k => k.id === id);
const tags = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);

async function crmLoad(force, silent) {
  if (CRM.loading || (CRM.d && !force)) return;
  CRM.loading = true; CRM.err = ''; if (!silent) drawCrm();
  try { const r = await srv('api_crmList'); CRM.d = r.data; }
  catch (e) { if (!CRM.d) CRM.err = e.message || 'Gagal memuat.'; }
  CRM.loading = false; drawCrm();
}
/** Operasi optimistik: ubah tampilan dulu, kirim ke server, sinkronkan/ulang muat jika gagal. */
function crmOp(fn, args, apply, done) {
  if (apply) apply(); drawCrm();
  srv(fn, uid(), ...args).then(r => { if (done) done(r); drawCrm(); }).catch(e => { toast(e.message || 'Gagal menyimpan.', 'err'); crmLoad(true, true); });
}

PAGES.kontak = {
  shell: () => ph('Kontak & Pesan', 'CRM pelanggan, pemasok, mitra, dan pesan WhatsApp', `<button class="btn btn-p" data-act="kAdd">${ic('plus', 's')} Kontak</button>`) +
    `<div class="chips" id="k-tabs" role="tablist" aria-label="Bagian"></div><div id="k-body"></div>`,
  fill() { if (!CRM.d && !CRM.loading) crmLoad(); drawCrm(); },
  bind() {
    $('#k-body').addEventListener('input', debounce(e => { if (e.target.id === 'k-q') { CRM.q = e.target.value; drawKList(); } if (e.target.id === 'f_sasaran' || e.target.id === 'f_pesan') drawBlastInfo(); }, 120));
    $('#k-body').addEventListener('change', e => { if (e.target.id === 'f_sasaran') drawBlastInfo(); });
    if (!CRM.poll) CRM.poll = setInterval(() => { // pantau blast yang sedang berjalan
      if (S.page === 'kontak' && S.token && !document.hidden && CRM.d && CRM.d.blast.some(b => b.status === 'Berjalan')) crmLoad(true, true);
    }, 20000);
  }
};

function drawCrm() {
  const tb = $('#k-tabs'), body = $('#k-body'); if (!tb || !body) return;
  const T3 = [['kontak', 'Kontak'], ['pesan', 'Kirim Pesan'], ['wa', 'WhatsApp']];
  tb.innerHTML = T3.map(t => `<button class="chip" data-act="kTab" data-v="${t[0]}" aria-pressed="${CRM.tab === t[0]}" role="tab">${t[1]}</button>`).join('');
  if (!CRM.d) { body.innerHTML = CRM.err ? `<div class="alert b">${ic('alert')}<div>${esc(CRM.err)} <button class="btn btn-s sm" data-act="kRetry">Coba lagi</button></div></div>` : '<div class="card"><p class="mut">Memuat kontak…</p></div>'; return; }
  if (CRM.tab === 'kontak') { if (!$('#k-q')) body.innerHTML = kontakShell(); drawKList(); }
  else if (CRM.tab === 'pesan') { if (!$('#k-blast')) body.innerHTML = pesanShell(); drawBlastInfo(); drawBlastHist(); }
  else { if (!$('#k-wa')) body.innerHTML = waShell(); drawWaStatus(); }
}

/* ---------- Kontak ---------- */
function kontakShell() {
  return `<div class="tb">${srchBox('k-q', 'Cari nama, nomor, email, tag…', CRM.q)}<div class="chips" id="k-seg" role="group" aria-label="Segmen"></div></div><div id="k-list" class="grid g3"></div>`;
}
function drawKList() {
  const L = $('#k-list'); if (!L || !CRM.d) return;
  const all = CRM.d.kontak, q = CRM.q.toLowerCase();
  $('#k-seg').innerHTML = [''].concat(SEG).map(s => `<button class="chip" data-act="kSeg" data-v="${s}" aria-pressed="${CRM.seg === s}">${s || 'Semua'} (${s ? all.filter(k => k.segmen === s).length : all.length})</button>`).join('');
  const rows = all.filter(k => (!CRM.seg || k.segmen === CRM.seg) && (!q || (k.nama + ' ' + k.no_wa + ' ' + k.email + ' ' + k.tag).toLowerCase().includes(q)));
  L.innerHTML = rows.length ? rows.map(k => `<div class="card kc">
    <div class="hd"><div style="min-width:0"><b>${esc(k.nama)}</b><div class="mut sm">${esc(k.no_wa || k.email)}</div></div><span class="badge st st-Pembesaran">${esc(k.segmen)}</span></div>
    <div class="kc-t">${waBadge(k)}${k.opt_out === 'ya' ? '<span class="badge w">Berhenti pesan</span>' : ''}${tags(k.tag).map(t => `<span class="badge i">${esc(t)}</span>`).join('')}</div>
    <div class="mut xs">${k.terakhir_dihubungi ? 'Terakhir dihubungi ' + fmtD(k.terakhir_dihubungi) : 'Belum pernah dihubungi'} • ${fmtN(k.jumlah_pesan)} pesan</div>
    <div class="lnk"><button type="button" class="t" data-act="kDetail" data-id="${k.id}">Detail</button><button type="button" class="t" data-act="kEdit" data-id="${k.id}">${ic('edit', 's')} Edit</button>${hpOk(k.no_wa) ? `<a class="t" href="https://wa.me/62${k.no_wa.slice(1)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<button type="button" class="t ic-only" data-act="kDel" data-id="${k.id}" aria-label="Hapus kontak">${ic('trash', 's')}</button></div>
  </div>`).join('') : `<div class="card" style="grid-column:1/-1"><p class="mut">${all.length ? 'Tidak ada kontak yang cocok.' : 'Belum ada kontak. Tambahkan pelanggan, pemasok, atau mitra Anda.'}</p></div>`;
}
const kFields = () => [
  { k: 'nama', l: 'Nama', req: 1 }, { k: 'no_wa', l: 'Nomor WhatsApp', ph: '081234567890', t: 'tel' }, { k: 'email', l: 'Email', t: 'email' },
  { k: 'segmen', l: 'Segmen', t: 'select', opts: SEG }, { k: 'tag', l: 'Tag', ph: 'resto, langganan', hint: 'Pisahkan dengan koma.' },
  { k: 'alamat', l: 'Alamat' }, { k: 'catatan', l: 'Catatan', t: 'textarea' },
  { k: 'opt_out', l: 'Pesan massal', t: 'select', opts: [{ v: 'tidak', l: 'Boleh dikirimi pesan' }, { v: 'ya', l: 'Berhenti berlangganan (jangan dikirimi blast)' }] }
];
function kontakForm(k) {
  formModal({
    title: k ? 'Edit kontak' : 'Tambah kontak', fields: kFields(), values: k || { segmen: 'Pelanggan', opt_out: 'tidak' },
    onSubmit: x => {
      const hp = hpNorm(x.no_wa);
      if (x.no_wa && !hpOk(hp)) { toast('Nomor WhatsApp tidak valid (contoh 081234567890).', 'err'); return false; }
      if (!hp && !x.email) { toast('Isi minimal nomor WhatsApp atau email.', 'err'); return false; }
      if (hp && CRM.d.kontak.some(c => c.no_wa === hp && (!k || c.id !== k.id))) { toast('Nomor ini sudah terdaftar pada kontak lain.', 'err'); return false; }
      const rec = Object.assign({ id: k ? k.id : uid() }, x, { no_wa: hp, email: x.email.toLowerCase() });
      const prev = k ? Object.assign({}, k) : null;
      crmOp('api_crmSave', [rec], () => {
        const cur = CRM.d.kontak, i = cur.findIndex(c => c.id === rec.id);
        const nv = Object.assign({ status_wa: 'Belum dicek', jumlah_pesan: 0, terakhir_dihubungi: '' }, prev || {}, rec);
        if (prev && prev.no_wa !== hp) nv.status_wa = 'Belum dicek';
        if (i >= 0) cur[i] = nv; else cur.push(nv);
        cur.sort((a, b) => a.nama.localeCompare(b.nama));
      }, r => { const s = r.data.kontak, i = CRM.d.kontak.findIndex(c => c.id === s.id); if (i >= 0) CRM.d.kontak[i] = s; });
      toast(k ? 'Kontak diperbarui.' : 'Kontak ditambahkan.');
    }
  });
}
const hpNorm = v => { let d = String(v || '').replace(/\D/g, ''); if (d.indexOf('62') === 0) d = '0' + d.slice(2); else if (d.charAt(0) === '8') d = '0' + d; return d; };

/* ---------- Kirim Pesan (blast) ---------- */
function sasaranOpts() {
  const tg = {}; CRM.d.kontak.forEach(k => tags(k.tag).forEach(t => { tg[t.toLowerCase()] = t; }));
  return [{ v: 'semua', l: 'Semua kontak' }].concat(SEG.map(s => ({ v: 'segmen:' + s, l: 'Segmen: ' + s }))).concat(Object.keys(tg).sort().map(t => ({ v: 'tag:' + tg[t], l: 'Tag: ' + tg[t] })));
}
const blastFields = () => [
  { k: 'judul', l: 'Judul (untuk catatan Anda)', ph: 'Panen selada minggu ini' },
  { k: 'sasaran', l: 'Kirim ke', t: 'select', opts: sasaranOpts() },
  { k: 'pesan', l: 'Isi pesan', t: 'textarea', req: 1, ph: 'Halo {nama}, selada segar dari {kebun} siap diambil…', hint: 'Gunakan {nama} dan {kebun} agar pesan personal.' }
];
function pesanShell() {
  const w = CRM.d.wa;
  return `${!w.ada || !w.aktif ? `<div class="alert" style="margin-bottom:12px">${ic('alert')}<div>${!w.ada ? 'Token Fonnte belum diatur.' : 'Notifikasi WhatsApp belum diaktifkan.'} Atur dulu di tab <b>WhatsApp</b> agar pesan bisa terkirim.</div></div>` : ''}
  <div class="card" id="k-blast"><h3 style="margin:0 0 10px;font-size:1rem">Kirim pesan massal</h3>${formHTML(blastFields(), {})}<div id="k-binfo" class="mut sm" style="margin:8px 0" aria-live="polite"></div><button class="btn btn-p" data-act="kBlast" style="width:100%">${ic('chat', 's')} Masukkan ke antrean kirim</button></div>
  <h3 style="margin:18px 0 8px;font-size:1rem">Riwayat pesan massal</h3><div id="k-hist" class="grid g3"></div>`;
}
function drawBlastInfo() {
  const el = $('#k-binfo'); if (!el || !CRM.d) return;
  const s = ($('#f_sasaran') || {}).value || 'semua';
  let L = CRM.d.kontak.filter(elig);
  if (s.indexOf('segmen:') === 0) L = L.filter(k => k.segmen === s.slice(7)); else if (s.indexOf('tag:') === 0) L = L.filter(k => tags(k.tag).some(t => t.toLowerCase() === s.slice(4).toLowerCase()));
  const q = CRM.d.antrian;
  el.textContent = `${L.length} penerima memenuhi syarat (nomor valid, tidak berhenti berlangganan, terdaftar di WhatsApp).` + (q.antri ? ` • ${q.antri} pesan masih dalam antrean.` : '');
}
function drawBlastHist() {
  const el = $('#k-hist'); if (!el || !CRM.d) return;
  const stCls = { Berjalan: 'i', Selesai: 'g', Dihentikan: 'w' };
  el.innerHTML = CRM.d.blast.length ? CRM.d.blast.map(b => { const pct = b.total ? Math.round((b.terkirim + b.gagal) / b.total * 100) : 0; return `<div class="card">
    <div class="hd"><div style="min-width:0"><b>${esc(b.judul)}</b><div class="mut xs">${fmtD(b.dibuat_pada)} • ${esc(b.sasaran)}</div></div><span class="badge ${stCls[b.status] || ''}">${esc(b.status)}</span></div>
    <p class="sm" style="margin:8px 0;white-space:pre-wrap;overflow-wrap:break-word">${esc(b.pesan.length > 140 ? b.pesan.slice(0, 140) + '…' : b.pesan)}</p>
    <div class="track" role="img" aria-label="${pct}% selesai"><i class="d" style="flex:${pct || .01}"></i><i style="flex:${100 - pct || .01}"></i></div>
    <div class="mut xs" style="margin-top:6px">${b.terkirim} terkirim • ${b.gagal} gagal • ${b.total} total</div>
    ${b.status === 'Berjalan' ? `<button class="btn btn-g blk" style="margin-top:8px" data-act="kStop" data-id="${b.id}">Hentikan</button>` : ''}</div>`; }).join('') : '<div class="card"><p class="mut">Belum ada pesan massal.</p></div>';
}

/* ---------- WhatsApp (token & pengaturan) ---------- */
function waShell() {
  return `<div class="card" id="k-wa"><div class="hd"><h3 style="margin:0;font-size:1rem">Token Fonnte</h3><span id="k-wast"></span></div>
    <p class="mut sm" style="margin:6px 0 10px">Token disimpan aman di server (Script Properties) dan tidak pernah ditampilkan penuh.</p>
    <div id="k-f-tok"></div><div class="row"><button class="btn btn-p" data-act="kSaveTok">Simpan token</button><button class="btn btn-g" data-act="kDelTok">Hapus token</button></div></div>
  <div class="card" style="margin-top:12px"><h3 style="margin:0 0 10px;font-size:1rem">Notifikasi otomatis</h3><div id="k-f-set"></div><button class="btn btn-p" data-act="kSaveSet">Simpan pengaturan</button></div>
  <div class="card" style="margin-top:12px"><h3 style="margin:0 0 10px;font-size:1rem">Uji & pemeliharaan</h3><div id="k-f-test"></div>
    <div class="row"><button class="btn btn-s" data-act="kTest">Kirim pesan uji</button><button class="btn btn-s" data-act="kCekWA">Cek nomor terdaftar WhatsApp</button></div><div id="k-qinfo" class="mut sm" style="margin-top:10px"></div></div>`;
}
function drawWaStatus() {
  const w = CRM.d.wa, s = S.settings;
  $('#k-wast').innerHTML = w.ada ? `<span class="badge g">${esc(w.mask)}</span>` : '<span class="badge w">Belum diatur</span>';
  if (!$('#k-f-tok').firstChild) $('#k-f-tok').innerHTML = formHTML([{ k: 'FONNTE_TOKEN', l: 'Token baru', t: 'password', hint: 'Kosongkan bila tidak ingin mengubah.' }], {});
  if (!$('#k-f-set').firstChild) $('#k-f-set').innerHTML = formHTML(setFields(), s);
  if (!$('#k-f-test').firstChild) $('#k-f-test').innerHTML = formHTML([{ k: 'nomor_uji', l: 'Nomor tujuan uji', t: 'tel', ph: '081234567890' }], {});
  const q = CRM.d.antrian; $('#k-qinfo').textContent = `Antrean: ${q.antri} menunggu • ${q.gagal} gagal. Pesan dikirim bertahap otomatis setiap menit.`;
}
const setFields = () => [
  { k: 'notif_wa_aktif', l: 'Kirim notifikasi WhatsApp', t: 'select', opts: [{ v: 'tidak', l: 'Nonaktif' }, { v: 'ya', l: 'Aktif' }] },
  { k: 'wa_penerima', l: 'Nomor penerima pengingat kebun', ph: '081234567890, 081298765432', hint: 'Pengingat pindah tanam & panen dikirim ke nomor ini.' },
  { k: 'wa_batch', l: 'Pesan per putaran', t: 'select', opts: [{ v: '10', l: '10 (paling aman)' }, { v: '20', l: '20' }, { v: '50', l: '50 (cepat)' }] }
];

/* ---------- aksi ---------- */
Object.assign(ACT, {
  kTab(d) { CRM.tab = d.v; $('#k-body').innerHTML = ''; drawCrm(); },
  kSeg(d) { CRM.seg = d.v; drawKList(); },
  kRetry() { crmLoad(true); },
  kAdd() { if (!CRM.d) return toast('Data kontak belum termuat.', 'err'); kontakForm(null); },
  kEdit(d) { const k = kById(d.id); if (k) kontakForm(k); },
  async kDel(d) {
    const k = kById(d.id); if (!k || !await ask(`Hapus kontak ${k.nama}?`, 'Hapus', true)) return;
    crmOp('api_crmDelete', [k.id], () => { CRM.d.kontak = CRM.d.kontak.filter(c => c.id !== k.id); }); toast('Kontak dihapus.');
  },
  kDetail(d) {
    const k = kById(d.id); if (!k) return;
    const h = CRM.d.interaksi.filter(i => i.id_kontak === k.id);
    modal({ title: k.nama, body: `<div class="kc-t">${waBadge(k)}<span class="badge">${esc(k.segmen)}</span>${tags(k.tag).map(t => `<span class="badge i">${esc(t)}</span>`).join('')}</div>
      <p class="sm" style="margin:10px 0">${esc(k.no_wa || '-')} ${k.email ? '• ' + esc(k.email) : ''}${k.alamat ? '<br>' + esc(k.alamat) : ''}${k.catatan ? '<br><span class="mut">' + esc(k.catatan) + '</span>' : ''}</p>
      <b class="sm">Riwayat interaksi</b><div class="kc-h">${h.length ? h.map(i => `<div><b>${esc(i.kanal)}</b> • ${esc(i.arah)} <span class="mut xs">${fmtD(i.tanggal)}</span><div class="sm">${esc(i.ringkasan)}</div></div>`).join('') : '<p class="mut sm">Belum ada interaksi tercatat.</p>'}</div>`,
      foot: `<button class="btn btn-s" data-act="mclose">Tutup</button><button class="btn btn-p" data-act="kCatat" data-id="${k.id}">Catat interaksi</button>` });
  },
  kCatat(d) {
    const k = kById(d.id); if (!k) return; closeModal();
    formModal({ title: 'Catat interaksi — ' + k.nama, fields: [
      { k: 'kanal', l: 'Kanal', t: 'select', opts: ['Telepon', 'Kunjungan', 'WhatsApp', 'Email', 'Lainnya'] },
      { k: 'arah', l: 'Arah', t: 'select', opts: ['Keluar', 'Masuk'] }, { k: 'ringkasan', l: 'Ringkasan', t: 'textarea', req: 1 }], values: {},
      async onSubmit(x) { try { const r = await srvBusy('api_crmCatat', uid(), Object.assign({ id_kontak: k.id }, x)); CRM.d.interaksi.unshift(r.data.interaksi); k.terakhir_dihubungi = r.data.interaksi.dibuat_pada || todayStr(); drawCrm(); toast('Interaksi dicatat.'); } catch (e) { toast(e.message, 'err'); return false; } } });
  },
  async kBlast() {
    const f = blastFields(), x = readForm($('#k-blast'), f); if (!x) return;
    if (!CRM.d.wa.ada || !CRM.d.wa.aktif) return toast('Aktifkan WhatsApp dan isi token Fonnte dulu (tab WhatsApp).', 'err');
    if (!await ask('Masukkan pesan ini ke antrean pengiriman?', 'Ya, kirim')) return;
    try { const r = await srvBusy('api_blastKirim', uid(), x); CRM.d.blast.unshift(r.data.blast); CRM.d.antrian.antri += r.data.total; $('#f_pesan').value = ''; $('#f_judul').value = ''; drawBlastInfo(); drawBlastHist(); toast(`${r.data.total} pesan masuk antrean.`); }
    catch (e) { toast(e.message, 'err'); }
  },
  async kStop(d) {
    if (!await ask('Hentikan pengiriman pesan massal ini?', 'Hentikan', true)) return;
    const b = CRM.d.blast.find(x => x.id === d.id); if (b) b.status = 'Dihentikan'; drawBlastHist();
    srv('api_blastStop', uid(), d.id).catch(e => { toast(e.message, 'err'); crmLoad(true, true); });
  },
  async kSaveTok() {
    const x = readForm($('#k-f-tok'), [{ k: 'FONNTE_TOKEN', l: 'Token', t: 'password' }]); if (!x || !x.FONNTE_TOKEN) return toast('Isi token baru terlebih dulu.', 'err');
    try { await srvBusy('api_rahasiaSave', uid(), { FONNTE_TOKEN: x.FONNTE_TOKEN }); $('#f_FONNTE_TOKEN').value = ''; await crmLoad(true, true); toast('Token disimpan.'); } catch (e) { toast(e.message, 'err'); }
  },
  async kDelTok() {
    if (!await ask('Hapus token Fonnte? Pengiriman WhatsApp akan berhenti.', 'Hapus', true)) return;
    try { await srvBusy('api_rahasiaSave', uid(), { FONNTE_TOKEN: '__HAPUS__' }); await crmLoad(true, true); toast('Token dihapus.'); } catch (e) { toast(e.message, 'err'); }
  },
  async kSaveSet() {
    const x = readForm($('#k-f-set'), setFields()); if (!x) return;
    try { const r = await srvBusy('api_settingsSave', uid(), x); S.settings = r.data.settings; await crmLoad(true, true); toast('Pengaturan disimpan.'); } catch (e) { toast(e.message, 'err'); }
  },
  async kTest() {
    const x = readForm($('#k-f-test'), [{ k: 'nomor_uji', l: 'Nomor', t: 'tel', req: 1 }]); if (!x) return;
    try { const r = await srvBusy('api_waTest', x.nomor_uji); toast(r.data.message); } catch (e) { toast(e.message, 'err'); }
  },
  async kCekWA() {
    try { const r = await srvBusy('api_crmCekWA', uid()), v = r.data; await crmLoad(true, true); toast(v.dicek ? `${v.dicek} nomor dicek: ${v.terdaftar} terdaftar, ${v.tidak} tidak.` : 'Semua nomor sudah dicek.'); } catch (e) { toast(e.message, 'err'); }
  }
});
const todayStr = () => new Date().toISOString().slice(0, 19);
/* bersihkan data CRM saat keluar */
const _wipeAuth = wipeAuth; wipeAuth = function () { CRM.d = null; CRM.err = ''; CRM.q = ''; CRM.seg = ''; CRM.tab = 'kontak'; _wipeAuth(); };
