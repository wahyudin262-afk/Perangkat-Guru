import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const DEFAULT_LOGO = "assets/icon-guru.png";

const DEFAULT_STATE = {
  meta: {
    logoDataUrl: "",
    sekolah: "SMP Negeri Contoh",
    npsn: "40400001",
    alamat: "Jl. Pendidikan No. 1, Kota Baubau",
    emailSekolah: "info@sekolah.sch.id",
    kurikulum: "Kurikulum Merdeka",
    guru: "Wahyudin Anzatullah, S.Pd",
    nipGuru: "",
    kepsek: "Nama Kepala Sekolah",
    nipKepsek: "",
    mapel: "Informatika",
    kelas: "VII-A / Fase D",
    semester: "Ganjil",
    tahunAjaran: "2026/2027",
    kota: "Kota Baubau",
    tanggalTtd: new Date().toISOString().slice(0, 10)
  },
  kelas: [
    { nama: "VII-A", fase: "Fase D", mapel: "Informatika", wali: "-" },
    { nama: "VII-B", fase: "Fase D", mapel: "Informatika", wali: "-" }
  ],
  siswa: [
    { nis: "2026001", nama: "Ahmad Fauzan", jk: "L", kelas: "VII-A" },
    { nis: "2026002", nama: "Siti Rahmawati", jk: "P", kelas: "VII-A" },
    { nis: "2026003", nama: "Rizky Pratama", jk: "L", kelas: "VII-A" },
    { nis: "2026004", nama: "Nadia Putri", jk: "P", kelas: "VII-B" },
    { nis: "2026005", nama: "Daffa Mahendra", jk: "L", kelas: "VII-B" }
  ],
  tp: [
    { kode: "TP-1", deskripsi: "Peserta didik mampu memahami konsep berpikir komputasional dan algoritma.", kktp: 75 },
    { kode: "TP-2", deskripsi: "Peserta didik mampu menggunakan aplikasi perkantoran untuk mengolah data.", kktp: 75 },
    { kode: "TP-3", deskripsi: "Peserta didik mampu memahami sistem komputer dan jaringan dasar.", kktp: 70 }
  ],
  absensi: [],
  jurnal: [],
  nilai: [
    { nis: "2026001", tpKode: "TP-1", kuis: 85, tugas: 88, sumatif: 84 },
    { nis: "2026002", tpKode: "TP-1", kuis: 92, tugas: 90, sumatif: 94 },
    { nis: "2026003", tpKode: "TP-1", kuis: 65, tugas: 70, sumatif: 68 }
  ]
};

let currentUser = null;
let state = structuredClone(DEFAULT_STATE);
let authMode = "login";
let deferredPrompt = null;

function setSyncBadge(text) {
  const el = document.getElementById("syncBadge");
  const elMob = document.getElementById("syncBadgeMobile");
  if (el) el.textContent = text;
  if (elMob) elMob.textContent = `${text} (Aman Offline)`;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

function getLocalKey() {
  return currentUser ? `perangkat_guru_data_${currentUser.uid}` : "perangkat_guru_data_guest";
}

function getLegacyLocalData(uid) {
  const keys = [
    `perangkat_guru_data_${uid}`,
    `perangkat_guru_v4_${uid}`,
    `perangkat_guru_v3_${uid}`
  ];
  for (const k of keys) {
    const raw = localStorage.getItem(k);
    if (raw) {
      try { return JSON.parse(raw); } catch {}
    }
  }
  return null;
}

function normalizeState(raw) {
  return {
    meta: { ...DEFAULT_STATE.meta, ...(raw?.meta || {}) },
    kelas: Array.isArray(raw?.kelas) ? raw.kelas : structuredClone(DEFAULT_STATE.kelas),
    siswa: Array.isArray(raw?.siswa)
      ? raw.siswa.map((s) => ({ nis: s.nis, nama: s.nama, jk: s.jk || "L", kelas: s.kelas || (raw?.kelas?.[0]?.nama || "VII-A") }))
      : [],
    tp: Array.isArray(raw?.tp) ? raw.tp : [],
    absensi: Array.isArray(raw?.absensi) ? raw.absensi : [],
    jurnal: Array.isArray(raw?.jurnal) ? raw.jurnal : [],
    nilai: Array.isArray(raw?.nilai) ? raw.nilai : []
  };
}

async function saveState() {
  localStorage.setItem(getLocalKey(), JSON.stringify(state));
  if (!currentUser) return;
  try {
    setSyncBadge("⏳ Menyimpan...");
    const ref = doc(db, "users", currentUser.uid, "perangkat", "data");
    await setDoc(ref, { ...state, updatedAt: new Date().toISOString() });
    setSyncBadge("☁️ Tersinkronisasi");
  } catch (err) {
    console.error("Firestore save error:", err);
    setSyncBadge("⚠️ Tersimpan lokal");
  }
}

async function loadUserData(user) {
  setSyncBadge("⏳ Memuat cloud...");
  const localParsed = getLegacyLocalData(user.uid);
  if (localParsed) state = normalizeState(localParsed);

  try {
    const ref = doc(db, "users", user.uid, "perangkat", "data");
    const snap = await getDoc(ref);
    if (snap.exists()) {
      state = normalizeState(snap.data());
      localStorage.setItem(getLocalKey(), JSON.stringify(state));
    } else {
      state = structuredClone(DEFAULT_STATE);
      state.meta.emailSekolah = user.email || "";
      await setDoc(ref, { ...state, updatedAt: new Date().toISOString() });
    }
    setSyncBadge("☁️ Tersinkronisasi");
  } catch (err) {
    console.error("Firestore load error:", err);
    setSyncBadge("⚠️ Mode offline");
  }
  renderAll();
}

// Auth UI
const tabLoginBtn = document.getElementById("tabLoginBtn");
const tabRegisterBtn = document.getElementById("tabRegisterBtn");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authError = document.getElementById("authError");

tabLoginBtn.addEventListener("click", () => {
  authMode = "login";
  tabLoginBtn.classList.add("active");
  tabRegisterBtn.classList.remove("active");
  authSubmitBtn.textContent = "Masuk ke Aplikasi";
  authError.classList.add("hidden");
});

tabRegisterBtn.addEventListener("click", () => {
  authMode = "register";
  tabRegisterBtn.classList.add("active");
  tabLoginBtn.classList.remove("active");
  authSubmitBtn.textContent = "Daftar & Masuk";
  authError.classList.add("hidden");
});

document.getElementById("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  authError.classList.add("hidden");
  authSubmitBtn.disabled = true;

  try {
    if (authMode === "login") await signInWithEmailAndPassword(auth, email, password);
    else await createUserWithEmailAndPassword(auth, email, password);
  } catch (err) {
    authError.textContent = err.message.replace("Firebase: ", "");
    authError.classList.remove("hidden");
  } finally {
    authSubmitBtn.disabled = false;
  }
});

// Reset Password (Auth Screen)
const btnForgotPassword = document.getElementById("btnForgotPassword");
const resetBox = document.getElementById("resetBox");
const btnCancelResetBox = document.getElementById("btnCancelResetBox");
const btnSendResetEmail = document.getElementById("btnSendResetEmail");

if (btnForgotPassword) {
  btnForgotPassword.addEventListener("click", () => {
    resetBox.classList.toggle("hidden");
    const curEmail = document.getElementById("authEmail").value.trim();
    if (curEmail) document.getElementById("resetEmailInput").value = curEmail;
  });
}
if (btnCancelResetBox) {
  btnCancelResetBox.addEventListener("click", () => resetBox.classList.add("hidden"));
}
if (btnSendResetEmail) {
  btnSendResetEmail.addEventListener("click", async () => {
    const email = document.getElementById("resetEmailInput").value.trim();
    if (!email) return showToast("Masukkan email terlebih dahulu.");
    try {
      await sendPasswordResetEmail(auth, email);
      showToast(`Link reset password telah dikirim ke ${email}. Data Anda tetap aman.`);
      resetBox.classList.add("hidden");
    } catch (err) {
      authError.textContent = "Gagal mengirim reset password: " + err.message.replace("Firebase: ", "");
      authError.classList.remove("hidden");
    }
  });
}

// Account Security inside Tab Administrasi (Change Email / Reset Password without losing data)
function showAccountMsg(msg, isError = false) {
  const el = document.getElementById("accountSecurityMsg");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  el.style.background = isError ? "var(--danger-bg)" : "var(--success-bg)";
  el.style.color = isError ? "var(--danger-text)" : "var(--success-text)";
}

const btnAdminResetPass = document.getElementById("btnAdminResetPass");
if (btnAdminResetPass) {
  btnAdminResetPass.addEventListener("click", async () => {
    if (!currentUser?.email) return showAccountMsg("Tidak ada email akun aktif.", true);
    try {
      await sendPasswordResetEmail(auth, currentUser.email);
      showAccountMsg(`Tautan reset password berhasil dikirim ke ${currentUser.email}. Data Anda tetap aman dan tidak berubah.`);
      showToast("Link reset password terkirim!");
    } catch (err) {
      showAccountMsg("Gagal mengirim link reset: " + err.message.replace("Firebase: ", ""), true);
    }
  });
}

const btnChangeEmail = document.getElementById("btnChangeEmail");
if (btnChangeEmail) {
  btnChangeEmail.addEventListener("click", async () => {
    const newEmail = document.getElementById("accountNewEmail").value.trim();
    const curPass = document.getElementById("accountCurrentPass").value;
    if (!newEmail || !curPass) {
      return showAccountMsg("Isi Email Baru dan Password Saat Ini untuk konfirmasi.", true);
    }
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, curPass);
      await reauthenticateWithCredential(currentUser, cred);
      await updateEmail(currentUser, newEmail);
      document.getElementById("userEmailLabel").textContent = newEmail;
      showAccountMsg(`Berhasil! Email akun telah diubah ke ${newEmail}. Seluruh data Anda tetap utuh.`);
      showToast("Email akun berhasil diperbarui!");
    } catch (err) {
      showAccountMsg("Gagal mengubah email: " + err.message.replace("Firebase: ", ""), true);
    }
  });
}

const btnChangePassword = document.getElementById("btnChangePassword");
if (btnChangePassword) {
  btnChangePassword.addEventListener("click", async () => {
    const curPass = document.getElementById("accountCurrentPass").value;
    const newPass = document.getElementById("accountNewPass").value;
    if (!curPass || newPass.length < 6) {
      return showAccountMsg("Isi Password Saat Ini dan Password Baru (minimal 6 karakter).", true);
    }
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, curPass);
      await reauthenticateWithCredential(currentUser, cred);
      await updatePassword(currentUser, newPass);
      document.getElementById("accountNewPass").value = "";
      document.getElementById("accountCurrentPass").value = "";
      showAccountMsg("Berhasil! Password akun Anda telah diperbarui. Seluruh data Anda tetap utuh.");
      showToast("Password berhasil diperbarui!");
    } catch (err) {
      showAccountMsg("Gagal mengubah password: " + err.message.replace("Firebase: ", ""), true);
    }
  });
}

document.getElementById("btnLogout").addEventListener("click", async () => { await signOut(auth); });
document.getElementById("btnMobileProfile").addEventListener("click", () => switchTab("administrasi"));

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (user) {
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");
    document.getElementById("userEmailLabel").textContent = user.email;
    await loadUserData(user);
  } else {
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
  }
});

function avgScore(row) {
  return Number((((Number(row.kuis) || 0) + (Number(row.tugas) || 0) + (Number(row.sumatif) || 0)) / 3).toFixed(2));
}
function getTp(kode) {
  return state.tp.find((t) => t.kode === kode) || { kode, deskripsi: "-", kktp: 75 };
}
function getStatusKktp(avg, kktp) {
  return avg >= kktp ? "Lulus" : "Remedial";
}

function switchTab(tab) {
  document.querySelectorAll(".nav-btn, .bottom-nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tab}`);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
  renderAll();
}

function isMobileView() {
  return window.innerWidth <= 820;
}

const bsBackdrop = document.getElementById("bottomSheetBackdrop");
const bsPanel = document.getElementById("bottomSheetPanel");
const bsTitle = document.getElementById("bsTitle");
const bsSubtitle = document.getElementById("bsSubtitle");
const bsItems = document.getElementById("bsItems");
const bsCloseBtn = document.getElementById("bsCloseBtn");
const bsHandleArea = document.getElementById("bsHandleArea");

function closeBottomSheet() {
  if (!bsPanel || !bsBackdrop) return;
  bsPanel.classList.remove("show");
  bsBackdrop.classList.remove("show");
  bsPanel.style.transform = "";
  setTimeout(() => {
    bsPanel.classList.add("hidden");
    bsBackdrop.classList.add("hidden");
  }, 280);
}

function openBottomSheet(title, subtitle, items) {
  if (!bsPanel || !bsBackdrop || !bsItems) return;
  bsTitle.textContent = title;
  bsSubtitle.textContent = subtitle || "";
  bsItems.innerHTML = "";

  items.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bs-item";
    btn.style.setProperty("--i", idx);
    btn.innerHTML = `
      <span class="bs-item-icon">${item.icon || "📌"}</span>
      <span class="bs-item-text">
        <strong>${item.label}</strong>
        <small>${item.desc || ""}</small>
      </span>
      <span class="bs-item-arrow">›</span>
    `;
    btn.addEventListener("click", () => {
      closeBottomSheet();
      if (typeof item.action === "function") item.action();
    });
    bsItems.appendChild(btn);
  });

  bsBackdrop.classList.remove("hidden");
  bsPanel.classList.remove("hidden");
  requestAnimationFrame(() => {
    bsBackdrop.classList.add("show");
    bsPanel.classList.add("show");
  });
}

function openSubtab(tab, subtab) {
  switchTab(tab);
  if (subtab) {
    document.querySelectorAll(".subtab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.subtab === subtab);
    });
    document.querySelectorAll(".subtab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `subtab-${subtab}`);
    });
  }
}

function showMasterBottomSheet() {
  openBottomSheet("Data Master", "Pilih data yang ingin dikelola", [
    { icon: "🏫", label: "Kelola Kelas", desc: "Tambah, edit, atau hapus daftar kelas & wali kelas", action: () => openSubtab("master", "kelas") },
    { icon: "🎯", label: "Kelola TP & KKTP", desc: "Atur Tujuan Pembelajaran dan nilai kriteria lulus", action: () => openSubtab("master", "tp") },
    { icon: "👥", label: "Kelola Siswa", desc: "Daftar nama siswa untuk tiap kelas", action: () => openSubtab("master", "siswa") },
    { icon: "📥", label: "Template & Import Excel", desc: "Unduh template .xlsx atau upload data siswa massal", action: () => switchTab("data") }
  ]);
}

if (bsBackdrop) bsBackdrop.addEventListener("click", closeBottomSheet);
if (bsCloseBtn) bsCloseBtn.addEventListener("click", closeBottomSheet);

// Swipe down to dismiss on Bottom Sheet handle/panel
let bsStartY = 0;
let bsCurrentY = 0;
let bsDragging = false;

function onBsTouchStart(e) {
  if (!bsPanel.classList.contains("show")) return;
  if (bsPanel.scrollTop > 0 && e.currentTarget === bsPanel) return;
  bsStartY = e.touches[0].clientY;
  bsCurrentY = bsStartY;
  bsDragging = true;
  bsPanel.classList.add("dragging");
}
function onBsTouchMove(e) {
  if (!bsDragging) return;
  bsCurrentY = e.touches[0].clientY;
  const deltaY = Math.max(0, bsCurrentY - bsStartY);
  bsPanel.style.transform = `translateY(${deltaY}px)`;
}
function onBsTouchEnd() {
  if (!bsDragging) return;
  bsDragging = false;
  bsPanel.classList.remove("dragging");
  const deltaY = bsCurrentY - bsStartY;
  if (deltaY > 90) {
    closeBottomSheet();
  } else {
    bsPanel.style.transform = "";
  }
}

if (bsHandleArea) {
  bsHandleArea.addEventListener("touchstart", onBsTouchStart, { passive: true });
  bsHandleArea.addEventListener("touchmove", onBsTouchMove, { passive: true });
  bsHandleArea.addEventListener("touchend", onBsTouchEnd);
}

document.querySelectorAll(".nav-btn, .bottom-nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if (isMobileView() && btn.classList.contains("bottom-nav-btn") && tab === "master") {
      showMasterBottomSheet();
      return;
    }
    switchTab(tab);
  });
});

document.querySelectorAll("[data-goto]").forEach((el) => {
  el.addEventListener("click", () => {
    const target = el.dataset.goto;
    if (isMobileView() && target === "master") {
      showMasterBottomSheet();
      return;
    }
    switchTab(target);
  });
});

// Subtabs
document.querySelectorAll(".subtab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const sub = btn.dataset.subtab;
    document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".subtab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`subtab-${sub}`).classList.add("active");
  });
});

function renderSelectors() {
  const kelasIds = [
    { id: "siswaKelasSelect", includeAll: false },
    { id: "filterMasterSiswaKelas", includeAll: true },
    { id: "absensiKelas", includeAll: true },
    { id: "jurnalKelas", includeAll: false },
    { id: "filterNilaiKelas", includeAll: true },
    { id: "metaKelas", includeAll: false }
  ];

  kelasIds.forEach(({ id, includeAll }) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = "";
    if (includeAll) {
      const optAll = document.createElement("option");
      optAll.value = "__ALL__";
      optAll.textContent = "Semua Kelas";
      sel.appendChild(optAll);
    }
    state.kelas.forEach((k) => {
      const opt = document.createElement("option");
      opt.value = k.nama;
      opt.textContent = k.nama;
      sel.appendChild(opt);
    });
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  });

  const jurnalTp = document.getElementById("jurnalTpSelect");
  const filterTp = document.getElementById("filterTp");
  const prevJurnalTp = jurnalTp.value;
  const prevTp = filterTp.value;
  jurnalTp.innerHTML = "";
  filterTp.innerHTML = "";

  state.tp.forEach((t) => {
    const o1 = document.createElement("option");
    o1.value = t.kode;
    o1.textContent = `${t.kode} — ${t.deskripsi.slice(0, 50)}`;
    jurnalTp.appendChild(o1);

    const o2 = document.createElement("option");
    o2.value = t.kode;
    o2.textContent = `${t.kode} (KKTP: ${t.kktp})`;
    filterTp.appendChild(o2);
  });
  if (prevJurnalTp && state.tp.some((t) => t.kode === prevJurnalTp)) jurnalTp.value = prevJurnalTp;
  if (prevTp && state.tp.some((t) => t.kode === prevTp)) filterTp.value = prevTp;
}

function renderMeta() {
  const m = state.meta;
  const logoSrc = m.logoDataUrl || DEFAULT_LOGO;
  document.getElementById("sidebarLogo").src = logoSrc;
  document.getElementById("mobileLogo").src = logoSrc;
  document.getElementById("adminLogoPreview").src = logoSrc;

  document.getElementById("desktopSchoolName").textContent = m.sekolah || "Perangkat Guru";
  document.getElementById("desktopSubtitle").textContent = `${m.kurikulum || "Kurikulum Merdeka"} • ${m.semester} ${m.tahunAjaran}`;
  document.getElementById("desktopGuruName").textContent = m.guru || "Guru";
  document.getElementById("desktopDateLabel").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });

  document.getElementById("mobileGreetingText").textContent = `Halo, ${m.guru || "Bapak/Ibu Guru"} 👋`;
  document.getElementById("mobileSchoolName").textContent = m.sekolah || "Perangkat Guru";

  document.getElementById("metaSekolah").value = m.sekolah || "";
  document.getElementById("metaNpsn").value = m.npsn || "";
  document.getElementById("metaAlamat").value = m.alamat || "";
  document.getElementById("metaEmailSekolah").value = m.emailSekolah || "";
  document.getElementById("metaKurikulum").value = m.kurikulum || "";
  document.getElementById("metaGuru").value = m.guru || "";
  document.getElementById("metaNipGuru").value = m.nipGuru || "";
  document.getElementById("metaKepsek").value = m.kepsek || "";
  document.getElementById("metaNipKepsek").value = m.nipKepsek || "";
  document.getElementById("metaMapel").value = m.mapel || "";

  const metaKelasSel = document.getElementById("metaKelas");
  if (metaKelasSel) {
    if (m.kelas && [...metaKelasSel.options].some((o) => o.value === m.kelas)) {
      metaKelasSel.value = m.kelas;
    } else if (state.kelas.length > 0 && metaKelasSel.options.length > 0) {
      metaKelasSel.value = state.kelas[0].nama;
    }
  }
  const badgeWrap = document.getElementById("metaKelasListBadges");
  if (badgeWrap) {
    badgeWrap.innerHTML = state.kelas.length === 0
      ? '<span class="subtitle">Belum ada kelas di Data Master.</span>'
      : state.kelas.map((k) => `<span class="badge badge-info">${k.nama}${k.fase ? " • " + k.fase : ""}</span>`).join("");
  }

  document.getElementById("metaSemester").value = m.semester || "Ganjil";
  document.getElementById("metaTahunAjaran").value = m.tahunAjaran || "";
  document.getElementById("metaKota").value = m.kota || "";
  document.getElementById("metaTanggalTtd").value = m.tanggalTtd || new Date().toISOString().slice(0, 10);

  document.getElementById("dashboardMetaGrid").innerHTML = `
    <div class="info-item"><span>Nama Sekolah</span><strong>${m.sekolah || "-"}</strong></div>
    <div class="info-item"><span>Guru Pengajar</span><strong>${m.guru || "-"}</strong><div class="subtitle">${m.nipGuru || ""}</div></div>
    <div class="info-item"><span>Kepala Sekolah</span><strong>${m.kepsek || "-"}</strong><div class="subtitle">${m.nipKepsek || ""}</div></div>
    <div class="info-item"><span>Mata Pelajaran / Kelas</span><strong>${m.mapel || "-"} (${m.kelas || "-"})</strong></div>
    <div class="info-item"><span>Semester / Tahun Ajaran</span><strong>${m.semester || "-"} • ${m.tahunAjaran || "-"}</strong></div>
    <div class="info-item"><span>Penetapan Dokumen</span><strong>${m.kota || "-"}, ${m.tanggalTtd || "-"}</strong></div>
  `;
}

function renderDashboard() {
  document.getElementById("statTotalKelas").textContent = state.kelas.length;
  document.getElementById("statTotalSiswa").textContent = state.siswa.length;
  document.getElementById("statTotalTP").textContent = state.tp.length;

  let lulusCount = 0, remedialCount = 0;
  const tbody = document.getElementById("dashboardTpBody");
  const barWrap = document.getElementById("tpProgressBars");
  tbody.innerHTML = "";
  barWrap.innerHTML = "";

  state.tp.forEach((tp) => {
    const rows = state.nilai.filter((n) => n.tpKode === tp.kode);
    let tpLulus = 0, tpRem = 0, sum = 0;
    rows.forEach((r) => {
      const avg = avgScore(r);
      sum += avg;
      if (avg >= tp.kktp) { tpLulus++; lulusCount++; }
      else { tpRem++; remedialCount++; }
    });
    const mean = rows.length ? Number((sum / rows.length).toFixed(1)) : 0;
    const isLulus = rows.length ? mean >= tp.kktp : false;
    const statusText = rows.length ? (isLulus ? "Lulus" : "Remedial") : "Belum ada nilai";
    const statusClass = rows.length ? (isLulus ? "badge-lulus" : "badge-remedial") : "badge-info";

    const barDiv = document.createElement("div");
    barDiv.className = "tp-bar-item";
    barDiv.innerHTML = `
      <label><span>${tp.kode} (KKTP ${tp.kktp})</span><span>${rows.length ? mean + "%" : "-"}</span></label>
      <div class="tp-bar-track"><div class="tp-bar-fill ${rows.length ? (isLulus ? "lulus" : "remedial") : ""}" style="width:${rows.length ? Math.min(100, mean) : 0}%"></div></div>
    `;
    barWrap.appendChild(barDiv);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${tp.kode}</strong></td>
      <td>${tp.deskripsi}</td>
      <td>${tp.kktp}</td>
      <td>${rows.length ? mean : "-"}</td>
      <td><span class="badge ${statusClass}">${statusText}</span></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("statLulus").textContent = lulusCount;
  document.getElementById("statRemedial").textContent = remedialCount;
}

// CRUD Kelas
function resetKelasForm() {
  document.getElementById("kelasForm").reset();
  document.getElementById("kelasEditIndex").value = "-1";
  document.getElementById("kelasFormTitle").textContent = "Tambah Kelas Baru";
  document.getElementById("btnSaveKelas").textContent = "➕ Tambah Kelas";
  document.getElementById("btnCancelKelas").classList.add("hidden");
}
function renderMasterKelas() {
  const tbody = document.getElementById("masterKelasBody");
  tbody.innerHTML = "";
  state.kelas.forEach((k, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${idx + 1}</td><td><strong>${k.nama}</strong></td><td>${k.fase || "-"}</td>
      <td>${k.mapel || "-"}</td><td>${k.wali || "-"}</td>
      <td class="action-cell">
        <button class="btn btn-warning btn-sm" data-edit-kelas="${idx}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-kelas="${idx}">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-edit-kelas]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.editKelas);
      const k = state.kelas[idx];
      document.getElementById("kelasEditIndex").value = idx;
      document.getElementById("kelasNama").value = k.nama;
      document.getElementById("kelasFase").value = k.fase || "";
      document.getElementById("kelasMapel").value = k.mapel || "";
      document.getElementById("kelasWali").value = k.wali || "";
      document.getElementById("kelasFormTitle").textContent = `Edit Kelas: ${k.nama}`;
      document.getElementById("btnSaveKelas").textContent = "💾 Simpan Perubahan";
      document.getElementById("btnCancelKelas").classList.remove("hidden");
    });
  });
  tbody.querySelectorAll("[data-del-kelas]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.delKelas);
      const k = state.kelas[idx];
      if (!confirm(`Hapus kelas "${k.nama}"?`)) return;
      state.kelas.splice(idx, 1);
      await saveState();
      resetKelasForm();
      renderAll();
      showToast(`Kelas ${k.nama} dihapus.`);
    });
  });
}
document.getElementById("btnCancelKelas").addEventListener("click", resetKelasForm);
document.getElementById("kelasForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const idx = Number(document.getElementById("kelasEditIndex").value);
  const obj = {
    nama: document.getElementById("kelasNama").value.trim(),
    fase: document.getElementById("kelasFase").value.trim(),
    mapel: document.getElementById("kelasMapel").value.trim(),
    wali: document.getElementById("kelasWali").value.trim()
  };
  if (idx >= 0) {
    const oldNama = state.kelas[idx].nama;
    state.kelas[idx] = obj;
    if (oldNama !== obj.nama) {
      state.siswa.forEach((s) => { if (s.kelas === oldNama) s.kelas = obj.nama; });
      state.jurnal.forEach((j) => { if (j.kelas === oldNama) j.kelas = obj.nama; });
    }
    showToast(`Kelas ${obj.nama} diperbarui.`);
  } else {
    state.kelas.push(obj);
    showToast(`Kelas ${obj.nama} ditambahkan.`);
  }
  await saveState();
  resetKelasForm();
  renderAll();
});

// CRUD TP
function resetTpForm() {
  document.getElementById("tpForm").reset();
  document.getElementById("tpKktp").value = 75;
  document.getElementById("tpEditIndex").value = "-1";
  document.getElementById("tpFormTitle").textContent = "Tambah Tujuan Pembelajaran (TP)";
  document.getElementById("btnSaveTp").textContent = "➕ Tambah TP";
  document.getElementById("btnCancelTp").classList.add("hidden");
}
function renderMasterTp() {
  const tbody = document.getElementById("masterTpBody");
  tbody.innerHTML = "";
  state.tp.forEach((t, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${t.kode}</strong></td><td>${t.deskripsi}</td>
      <td><span class="badge badge-info">${t.kktp}</span></td>
      <td class="action-cell">
        <button class="btn btn-warning btn-sm" data-edit-tp="${idx}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-tp="${idx}">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-edit-tp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.editTp);
      const t = state.tp[idx];
      document.getElementById("tpEditIndex").value = idx;
      document.getElementById("tpKode").value = t.kode;
      document.getElementById("tpKktp").value = t.kktp;
      document.getElementById("tpDeskripsiInput").value = t.deskripsi;
      document.getElementById("tpFormTitle").textContent = `Edit TP: ${t.kode}`;
      document.getElementById("btnSaveTp").textContent = "💾 Simpan Perubahan";
      document.getElementById("btnCancelTp").classList.remove("hidden");
    });
  });
  tbody.querySelectorAll("[data-del-tp]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.delTp);
      const t = state.tp[idx];
      if (!confirm(`Hapus TP "${t.kode}"?`)) return;
      state.tp.splice(idx, 1);
      await saveState();
      resetTpForm();
      renderAll();
      showToast(`TP ${t.kode} dihapus.`);
    });
  });
}
document.getElementById("btnCancelTp").addEventListener("click", resetTpForm);
document.getElementById("tpForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const idx = Number(document.getElementById("tpEditIndex").value);
  const obj = {
    kode: document.getElementById("tpKode").value.trim(),
    kktp: Number(document.getElementById("tpKktp").value) || 75,
    deskripsi: document.getElementById("tpDeskripsiInput").value.trim()
  };
  if (idx >= 0) {
    const oldKode = state.tp[idx].kode;
    state.tp[idx] = obj;
    if (oldKode !== obj.kode) {
      state.nilai.forEach((n) => { if (n.tpKode === oldKode) n.tpKode = obj.kode; });
      state.jurnal.forEach((j) => { if (j.tpKode === oldKode) j.tpKode = obj.kode; });
    }
    showToast(`TP ${obj.kode} diperbarui.`);
  } else {
    state.tp.push(obj);
    showToast(`TP ${obj.kode} ditambahkan.`);
  }
  await saveState();
  resetTpForm();
  renderAll();
});

// CRUD Siswa
function resetSiswaForm() {
  document.getElementById("siswaForm").reset();
  document.getElementById("siswaEditIndex").value = "-1";
  document.getElementById("siswaFormTitle").textContent = "Tambah Siswa Baru";
  document.getElementById("btnSaveSiswa").textContent = "➕ Tambah Siswa";
  document.getElementById("btnCancelSiswa").classList.add("hidden");
}
function renderMasterSiswa() {
  const filterKelas = document.getElementById("filterMasterSiswaKelas").value || "__ALL__";
  const tbody = document.getElementById("masterSiswaBody");
  tbody.innerHTML = "";
  let no = 1;
  state.siswa.forEach((s, idx) => {
    if (filterKelas !== "__ALL__" && s.kelas !== filterKelas) return;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${no++}</td><td>${s.nis}</td><td><strong>${s.nama}</strong></td>
      <td>${s.jk || "L"}</td><td><span class="badge badge-info">${s.kelas || "-"}</span></td>
      <td class="action-cell">
        <button class="btn btn-warning btn-sm" data-edit-siswa="${idx}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-siswa="${idx}">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-edit-siswa]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.editSiswa);
      const s = state.siswa[idx];
      document.getElementById("siswaEditIndex").value = idx;
      document.getElementById("siswaNis").value = s.nis;
      document.getElementById("siswaNama").value = s.nama;
      document.getElementById("siswaJk").value = s.jk || "L";
      document.getElementById("siswaKelasSelect").value = s.kelas || "";
      document.getElementById("siswaFormTitle").textContent = `Edit Siswa: ${s.nama}`;
      document.getElementById("btnSaveSiswa").textContent = "💾 Simpan Perubahan";
      document.getElementById("btnCancelSiswa").classList.remove("hidden");
    });
  });
  tbody.querySelectorAll("[data-del-siswa]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.delSiswa);
      const s = state.siswa[idx];
      if (!confirm(`Hapus siswa "${s.nama}"?`)) return;
      state.siswa.splice(idx, 1);
      await saveState();
      resetSiswaForm();
      renderAll();
      showToast(`Siswa ${s.nama} dihapus.`);
    });
  });
}
document.getElementById("btnCancelSiswa").addEventListener("click", resetSiswaForm);
document.getElementById("filterMasterSiswaKelas").addEventListener("change", renderMasterSiswa);
document.getElementById("siswaForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const idx = Number(document.getElementById("siswaEditIndex").value);
  const obj = {
    nis: document.getElementById("siswaNis").value.trim(),
    nama: document.getElementById("siswaNama").value.trim(),
    jk: document.getElementById("siswaJk").value,
    kelas: document.getElementById("siswaKelasSelect").value
  };
  if (idx >= 0) {
    const oldNis = state.siswa[idx].nis;
    state.siswa[idx] = obj;
    if (oldNis !== obj.nis) {
      state.absensi.forEach((a) => { if (a.nis === oldNis) a.nis = obj.nis; });
      state.nilai.forEach((n) => { if (n.nis === oldNis) n.nis = obj.nis; });
    }
    showToast(`Data siswa ${obj.nama} diperbarui.`);
  } else {
    state.siswa.push(obj);
    showToast(`Siswa ${obj.nama} ditambahkan.`);
  }
  await saveState();
  resetSiswaForm();
  renderAll();
});

// Absensi
function renderAbsensi() {
  const dateInput = document.getElementById("absensiTanggal");
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  const tgl = dateInput.value;
  const filterKelas = document.getElementById("absensiKelas").value || "__ALL__";
  const tbody = document.getElementById("absensiBody");
  tbody.innerHTML = "";
  let no = 1;
  state.siswa.forEach((s) => {
    if (filterKelas !== "__ALL__" && s.kelas !== filterKelas) return;
    const existing = state.absensi.find((a) => a.tanggal === tgl && a.nis === s.nis) || { status: "H", ket: "" };
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${no++}</td><td>${s.nis}</td>
      <td>${s.nama} <small class="subtitle">(${s.kelas || "-"})</small></td>
      <td>
        <select data-nis="${s.nis}" class="abs-status">
          <option value="H" ${existing.status === "H" ? "selected" : ""}>Hadir (H)</option>
          <option value="S" ${existing.status === "S" ? "selected" : ""}>Sakit (S)</option>
          <option value="I" ${existing.status === "I" ? "selected" : ""}>Izin (I)</option>
          <option value="A" ${existing.status === "A" ? "selected" : ""}>Alfa (A)</option>
        </select>
      </td>
      <td><input type="text" data-nis="${s.nis}" class="abs-ket" value="${existing.ket || ""}" placeholder="Opsional" /></td>
    `;
    tbody.appendChild(tr);
  });
}
document.getElementById("absensiTanggal").addEventListener("change", renderAbsensi);
document.getElementById("absensiKelas").addEventListener("change", renderAbsensi);
document.getElementById("btnMarkAllHadir").addEventListener("click", () => {
  document.querySelectorAll(".abs-status").forEach((sel) => (sel.value = "H"));
});
document.getElementById("btnSaveAbsensi").addEventListener("click", async () => {
  const tgl = document.getElementById("absensiTanggal").value;
  document.querySelectorAll("#absensiBody tr").forEach((tr) => {
    const sel = tr.querySelector(".abs-status");
    const ket = tr.querySelector(".abs-ket");
    const nis = sel.dataset.nis;
    state.absensi = state.absensi.filter((a) => !(a.tanggal === tgl && a.nis === nis));
    state.absensi.push({ tanggal: tgl, nis, status: sel.value, ket: ket.value.trim() });
  });
  await saveState();
  showToast(`Absensi tanggal ${tgl} tersimpan ke cloud.`);
});

// Jurnal
function resetJurnalForm() {
  document.getElementById("jurnalForm").reset();
  document.getElementById("jurnalEditId").value = "";
  document.getElementById("jurnalTanggal").value = new Date().toISOString().slice(0, 10);
  document.getElementById("jurnalFormTitle").textContent = "Tambah Entri Jurnal Harian Kelas";
  document.getElementById("btnSaveJurnal").textContent = "Simpan Jurnal";
  document.getElementById("btnCancelJurnal").classList.add("hidden");
}
function renderJurnal() {
  const tbody = document.getElementById("jurnalBody");
  tbody.innerHTML = "";
  const sorted = [...state.jurnal].sort((a, b) => (b.tanggal || "").localeCompare(a.tanggal || ""));
  sorted.forEach((j) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${j.tanggal}</td><td>${j.jam}</td>
      <td><strong>${j.mapel}</strong><br><small>${j.kelas}</small></td>
      <td><span class="badge badge-info">${j.tpKode}</span></td>
      <td><div>${j.materi}</div><small class="subtitle">${j.catatan || ""}</small></td>
      <td class="action-cell">
        <button class="btn btn-warning btn-sm" data-edit-jurnal="${j.id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-jurnal="${j.id}">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-edit-jurnal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const j = state.jurnal.find((item) => item.id === btn.dataset.editJurnal);
      if (!j) return;
      document.getElementById("jurnalEditId").value = j.id;
      document.getElementById("jurnalTanggal").value = j.tanggal;
      document.getElementById("jurnalJam").value = j.jam;
      document.getElementById("jurnalMapel").value = j.mapel;
      document.getElementById("jurnalKelas").value = j.kelas;
      document.getElementById("jurnalTpSelect").value = j.tpKode;
      document.getElementById("jurnalMateri").value = j.materi;
      document.getElementById("jurnalCatatan").value = j.catatan || "";
      document.getElementById("jurnalFormTitle").textContent = `Edit Jurnal (${j.tanggal})`;
      document.getElementById("btnSaveJurnal").textContent = "💾 Simpan Perubahan";
      document.getElementById("btnCancelJurnal").classList.remove("hidden");
    });
  });
  tbody.querySelectorAll("[data-del-jurnal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Hapus entri jurnal ini?")) return;
      state.jurnal = state.jurnal.filter((item) => item.id !== btn.dataset.delJurnal);
      await saveState();
      renderJurnal();
      showToast("Jurnal dihapus.");
    });
  });
}
document.getElementById("btnCancelJurnal").addEventListener("click", resetJurnalForm);
document.getElementById("jurnalForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = document.getElementById("jurnalEditId").value;
  const entry = {
    id: editId || "j" + Date.now(),
    tanggal: document.getElementById("jurnalTanggal").value,
    jam: document.getElementById("jurnalJam").value.trim(),
    mapel: document.getElementById("jurnalMapel").value.trim(),
    kelas: document.getElementById("jurnalKelas").value,
    tpKode: document.getElementById("jurnalTpSelect").value,
    materi: document.getElementById("jurnalMateri").value.trim(),
    catatan: document.getElementById("jurnalCatatan").value.trim()
  };
  if (editId) {
    const idx = state.jurnal.findIndex((item) => item.id === editId);
    if (idx >= 0) state.jurnal[idx] = entry;
    showToast("Jurnal diperbarui.");
  } else {
    state.jurnal.push(entry);
    showToast("Jurnal harian tersimpan ke cloud.");
  }
  await saveState();
  resetJurnalForm();
  renderJurnal();
});

// Nilai
function renderNilai() {
  const tpKode = document.getElementById("filterTp").value || (state.tp[0]?.kode ?? "");
  const filterKelas = document.getElementById("filterNilaiKelas").value || "__ALL__";
  const tp = getTp(tpKode);
  document.getElementById("kktpBadge").textContent = `KKTP: ${tp.kktp}`;
  document.getElementById("tpDeskripsi").textContent = tp.deskripsi;
  const tbody = document.getElementById("nilaiBody");
  tbody.innerHTML = "";
  let no = 1;
  state.siswa.forEach((s) => {
    if (filterKelas !== "__ALL__" && s.kelas !== filterKelas) return;
    const existing = state.nilai.find((n) => n.nis === s.nis && n.tpKode === tpKode) || { kuis: 0, tugas: 0, sumatif: 0 };
    const avg = avgScore(existing);
    const status = getStatusKktp(avg, tp.kktp);
    const badgeClass = status === "Lulus" ? "badge-lulus" : "badge-remedial";
    const tr = document.createElement("tr");
    tr.dataset.nis = s.nis;
    tr.innerHTML = `
      <td>${no++}</td><td>${s.nis}</td>
      <td>${s.nama} <small class="subtitle">(${s.kelas || "-"})</small></td>
      <td><input type="number" min="0" max="100" class="score-input inp-kuis" value="${existing.kuis}" /></td>
      <td><input type="number" min="0" max="100" class="score-input inp-tugas" value="${existing.tugas}" /></td>
      <td><input type="number" min="0" max="100" class="score-input inp-sumatif" value="${existing.sumatif}" /></td>
      <td class="cell-avg"><strong>${avg}</strong></td>
      <td class="cell-status"><span class="badge ${badgeClass}">${status}</span></td>
    `;
    tr.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("input", () => {
        const newAvg = avgScore({
          kuis: tr.querySelector(".inp-kuis").value,
          tugas: tr.querySelector(".inp-tugas").value,
          sumatif: tr.querySelector(".inp-sumatif").value
        });
        const newStatus = getStatusKktp(newAvg, tp.kktp);
        tr.querySelector(".cell-avg").innerHTML = `<strong>${newAvg}</strong>`;
        tr.querySelector(".cell-status").innerHTML =
          `<span class="badge ${newStatus === "Lulus" ? "badge-lulus" : "badge-remedial"}">${newStatus}</span>`;
      });
    });
    tbody.appendChild(tr);
  });
}
document.getElementById("filterTp").addEventListener("change", renderNilai);
document.getElementById("filterNilaiKelas").addEventListener("change", renderNilai);
document.getElementById("btnSaveNilai").addEventListener("click", async () => {
  const tpKode = document.getElementById("filterTp").value;
  document.querySelectorAll("#nilaiBody tr").forEach((tr) => {
    const nis = tr.dataset.nis;
    state.nilai = state.nilai.filter((n) => !(n.nis === nis && n.tpKode === tpKode));
    state.nilai.push({
      nis, tpKode,
      kuis: Number(tr.querySelector(".inp-kuis").value) || 0,
      tugas: Number(tr.querySelector(".inp-tugas").value) || 0,
      sumatif: Number(tr.querySelector(".inp-sumatif").value) || 0
    });
  });
  await saveState();
  renderDashboard();
  showToast(`Nilai ${tpKode} tersimpan & status KKTP diperbarui.`);
});

// Logo & Meta Form
document.getElementById("logoFileInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 450 * 1024) return showToast("Ukuran logo terlalu besar. Gunakan gambar maks. 400 KB.");
  const reader = new FileReader();
  reader.onload = async () => {
    state.meta.logoDataUrl = reader.result;
    await saveState();
    renderMeta();
    showToast("Logo sekolah disimpan ke cloud.");
  };
  reader.readAsDataURL(file);
});
document.getElementById("btnRemoveLogo").addEventListener("click", async () => {
  state.meta.logoDataUrl = "";
  await saveState();
  renderMeta();
  showToast("Logo dikembalikan ke default.");
});
document.getElementById("metaForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  state.meta = {
    ...state.meta,
    sekolah: document.getElementById("metaSekolah").value.trim(),
    npsn: document.getElementById("metaNpsn").value.trim(),
    alamat: document.getElementById("metaAlamat").value.trim(),
    emailSekolah: document.getElementById("metaEmailSekolah").value.trim(),
    kurikulum: document.getElementById("metaKurikulum").value.trim(),
    guru: document.getElementById("metaGuru").value.trim(),
    nipGuru: document.getElementById("metaNipGuru").value.trim(),
    kepsek: document.getElementById("metaKepsek").value.trim(),
    nipKepsek: document.getElementById("metaNipKepsek").value.trim(),
    mapel: document.getElementById("metaMapel").value.trim(),
    kelas: document.getElementById("metaKelas").value.trim(),
    semester: document.getElementById("metaSemester").value,
    tahunAjaran: document.getElementById("metaTahunAjaran").value.trim(),
    kota: document.getElementById("metaKota").value.trim(),
    tanggalTtd: document.getElementById("metaTanggalTtd").value
  };
  await saveState();
  renderMeta();
  showToast("Profil sekolah & administrasi tersimpan ke cloud.");
});

document.getElementById("btnResetDemo").addEventListener("click", async () => {
  state = structuredClone(DEFAULT_STATE);
  await saveState();
  renderAll();
  showToast("Data contoh berhasil dimuat ulang.");
});
document.getElementById("btnClearAll").addEventListener("click", async () => {
  if (!confirm("Hapus semua data kelas, siswa, TP, absensi, jurnal, dan nilai di akun ini?")) return;
  state = { meta: state.meta, kelas: [], siswa: [], tp: [], absensi: [], jurnal: [], nilai: [] };
  await saveState();
  renderAll();
  showToast("Seluruh data telah dihapus.");
});

function renderAll() {
  renderSelectors();
  renderMeta();
  renderDashboard();
  renderMasterKelas();
  renderMasterTp();
  renderMasterSiswa();
  renderAbsensi();
  renderJurnal();
  renderNilai();
}

// Excel (.xlsx)
function buildWorkbook() {
  const wb = XLSX.utils.book_new();
  const m = state.meta;
  const wsMeta = XLSX.utils.json_to_sheet([
    { Field: "Nama Sekolah", Nilai: m.sekolah }, { Field: "NPSN", Nilai: m.npsn },
    { Field: "Alamat Sekolah", Nilai: m.alamat }, { Field: "Email / Kontak", Nilai: m.emailSekolah },
    { Field: "Kurikulum", Nilai: m.kurikulum }, { Field: "Nama Guru", Nilai: m.guru },
    { Field: "NIP / NUPTK Guru", Nilai: m.nipGuru }, { Field: "Nama Kepala Sekolah", Nilai: m.kepsek },
    { Field: "NIP Kepala Sekolah", Nilai: m.nipKepsek }, { Field: "Mata Pelajaran", Nilai: m.mapel },
    { Field: "Kelas / Fase", Nilai: m.kelas }, { Field: "Semester", Nilai: m.semester },
    { Field: "Tahun Ajaran", Nilai: m.tahunAjaran }, { Field: "Kota Penetapan", Nilai: m.kota },
    { Field: "Tanggal Tanda Tangan", Nilai: m.tanggalTtd }
  ]);
  XLSX.utils.book_append_sheet(wb, wsMeta, "Identitas");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.kelas.map((k) => ({ Nama_Kelas: k.nama, Fase: k.fase || "", Mapel: k.mapel || "", Wali_Kelas: k.wali || "" }))
  ), "Kelas");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.siswa.map((s) => ({ NIS: s.nis, Nama: s.nama, JK: s.jk || "L", Kelas: s.kelas || "" }))
  ), "Siswa");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.tp.map((t) => ({ Kode_TP: t.kode, Deskripsi: t.deskripsi, KKTP: t.kktp }))
  ), "TP");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.absensi.map((a) => {
      const s = state.siswa.find((x) => x.nis === a.nis);
      return { Tanggal: a.tanggal, NIS: a.nis, Nama: s ? s.nama : "", Kelas: s ? s.kelas : "", Status: a.status, Keterangan: a.ket || "" };
    })
  ), "Absensi");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.jurnal.map((j) => ({
      Tanggal: j.tanggal, Jam: j.jam, Mapel: j.mapel, Kelas: j.kelas, Kode_TP: j.tpKode, Materi: j.materi, Catatan: j.catatan || ""
    }))
  ), "Jurnal");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.nilai.map((n) => {
      const s = state.siswa.find((x) => x.nis === n.nis);
      const tp = getTp(n.tpKode);
      const avg = avgScore(n);
      return {
        NIS: n.nis, Nama: s ? s.nama : "", Kelas: s ? s.kelas : "", Kode_TP: n.tpKode, KKTP: tp.kktp,
        Kuis: n.kuis, Tugas: n.tugas, Sumatif: n.sumatif, Rata_Rata: avg, Status: getStatusKktp(avg, tp.kktp)
      };
    })
  ), "Nilai");
  return wb;
}

function handleExportXlsx() {
  if (typeof XLSX === "undefined") return showToast("Library SheetJS belum termuat.");
  const fname = `Laporan_Perangkat_Guru_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(buildWorkbook(), fname);
  showToast(`File ${fname} berhasil diunduh!`);
}

function handleDownloadTemplate() {
  if (typeof XLSX === "undefined") return showToast("Library SheetJS belum termuat.");
  XLSX.writeFile(buildWorkbook(), "Template_Perangkat_Guru.xlsx");
  showToast("Template_Perangkat_Guru.xlsx berhasil diunduh.");
}

document.getElementById("btnExportXlsx")?.addEventListener("click", handleExportXlsx);
document.getElementById("btnExportXlsxTab")?.addEventListener("click", handleExportXlsx);
document.getElementById("btnDownloadTemplate")?.addEventListener("click", handleDownloadTemplate);
document.getElementById("btnDownloadTemplateTab")?.addEventListener("click", handleDownloadTemplate);
document.getElementById("xlsxFileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (typeof XLSX === "undefined") return showToast("Library SheetJS belum termuat.");
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    if (wb.Sheets["Identitas"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Identitas"]);
      const map = {};
      rows.forEach((r) => { if (r.Field) map[String(r.Field).trim()] = String(r.Nilai ?? ""); });
      state.meta = {
        ...state.meta,
        sekolah: map["Nama Sekolah"] ?? state.meta.sekolah,
        npsn: map["NPSN"] ?? state.meta.npsn,
        alamat: map["Alamat Sekolah"] ?? state.meta.alamat,
        emailSekolah: map["Email / Kontak"] ?? state.meta.emailSekolah,
        kurikulum: map["Kurikulum"] ?? state.meta.kurikulum,
        guru: map["Nama Guru"] ?? state.meta.guru,
        nipGuru: map["NIP / NUPTK Guru"] ?? state.meta.nipGuru,
        kepsek: map["Nama Kepala Sekolah"] ?? state.meta.kepsek,
        nipKepsek: map["NIP Kepala Sekolah"] ?? state.meta.nipKepsek,
        mapel: map["Mata Pelajaran"] ?? state.meta.mapel,
        kelas: map["Kelas / Fase"] ?? state.meta.kelas,
        semester: map["Semester"] ?? state.meta.semester,
        tahunAjaran: map["Tahun Ajaran"] ?? state.meta.tahunAjaran,
        kota: map["Kota Penetapan"] ?? state.meta.kota,
        tanggalTtd: map["Tanggal Tanda Tangan"] ?? state.meta.tanggalTtd
      };
    }
    if (wb.Sheets["Kelas"]) {
      state.kelas = XLSX.utils.sheet_to_json(wb.Sheets["Kelas"]).filter((r) => r.Nama_Kelas).map((r) => ({
        nama: String(r.Nama_Kelas).trim(), fase: String(r.Fase || ""), mapel: String(r.Mapel || ""), wali: String(r.Wali_Kelas || "")
      }));
    }
    if (wb.Sheets["Siswa"]) {
      state.siswa = XLSX.utils.sheet_to_json(wb.Sheets["Siswa"]).filter((r) => r.NIS || r.Nama).map((r, i) => ({
        nis: String(r.NIS || i + 1), nama: String(r.Nama || "").trim(),
        jk: String(r.JK || "L"), kelas: String(r.Kelas || (state.kelas[0]?.nama || "VII-A"))
      }));
    }
    if (wb.Sheets["TP"]) {
      state.tp = XLSX.utils.sheet_to_json(wb.Sheets["TP"]).filter((r) => r.Kode_TP).map((r) => ({
        kode: String(r.Kode_TP).trim(), deskripsi: String(r.Deskripsi || "").trim(), kktp: Number(r.KKTP) || 75
      }));
    }
    if (wb.Sheets["Absensi"]) {
      state.absensi = XLSX.utils.sheet_to_json(wb.Sheets["Absensi"]).map((r) => ({
        tanggal: String(r.Tanggal || new Date().toISOString().slice(0, 10)),
        nis: String(r.NIS || ""), status: String(r.Status || "H"), ket: String(r.Keterangan || "")
      }));
    }
    if (wb.Sheets["Jurnal"]) {
      state.jurnal = XLSX.utils.sheet_to_json(wb.Sheets["Jurnal"]).map((r, i) => ({
        id: "imp" + Date.now() + "_" + i, tanggal: String(r.Tanggal || new Date().toISOString().slice(0, 10)),
        jam: String(r.Jam || ""), mapel: String(r.Mapel || ""), kelas: String(r.Kelas || ""),
        tpKode: String(r.Kode_TP || ""), materi: String(r.Materi || ""), catatan: String(r.Catatan || "")
      }));
    }
    if (wb.Sheets["Nilai"]) {
      state.nilai = XLSX.utils.sheet_to_json(wb.Sheets["Nilai"]).filter((r) => r.NIS && r.Kode_TP).map((r) => ({
        nis: String(r.NIS), tpKode: String(r.Kode_TP).trim(),
        kuis: Number(r.Kuis) || 0, tugas: Number(r.Tugas) || 0, sumatif: Number(r.Sumatif) || 0
      }));
    }
    await saveState();
    renderAll();
    document.getElementById("uploadStatus").textContent = `Berhasil memuat: ${file.name}`;
    showToast(`Data dari ${file.name} berhasil diimpor & disinkronkan!`);
  } catch (err) {
    console.error(err);
    showToast("Gagal membaca file .xlsx. Pastikan format sesuai template.");
  }
});

// PWA Service Worker & Install (Auto-hide after installed)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

function isAppInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches ||
         window.navigator.standalone === true;
}

function hideInstallUI() {
  const deskBtn = document.getElementById("btnInstall");
  const mobBanner = document.getElementById("mobileInstallBanner");
  if (deskBtn) deskBtn.classList.add("hidden");
  if (mobBanner) mobBanner.classList.add("hidden");
}

function showInstallUI() {
  if (isAppInstalled()) {
    hideInstallUI();
    return;
  }
  const deskBtn = document.getElementById("btnInstall");
  const mobBanner = document.getElementById("mobileInstallBanner");
  if (deskBtn) deskBtn.classList.remove("hidden");
  if (mobBanner) mobBanner.classList.remove("hidden");
}

if (isAppInstalled()) {
  hideInstallUI();
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallUI();
});

async function triggerInstall() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (outcome === "accepted") {
    hideInstallUI();
    showToast("Aplikasi sedang diinstall ke perangkat Anda!");
  }
}

document.getElementById("btnInstall").addEventListener("click", triggerInstall);
document.getElementById("btnMobileInstall").addEventListener("click", triggerInstall);
document.getElementById("btnDismissInstall").addEventListener("click", () => {
  document.getElementById("mobileInstallBanner").classList.add("hidden");
});

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  hideInstallUI();
  showToast("Perangkat Guru berhasil terinstall di perangkat Anda!");
});

document.getElementById("jurnalTanggal").value = new Date().toISOString().slice(0, 10);
