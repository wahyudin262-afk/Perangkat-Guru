import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const DEFAULT_LOGO = "assets/icon-192.svg";

const DEFAULT_STATE = {
  meta: {
    logoDataUrl: "",
    sekolah: "SMP Negeri Contoh",
    npsn: "40400001",
    alamat: "Jl. Pendidikan No. 1",
    emailSekolah: "info@sekolah.sch.id",
    kurikulum: "Kurikulum Merdeka",
    guru: "Nama Guru Pengajar",
    nipGuru: "",
    kepsek: "Nama Kepala Sekolah",
    nipKepsek: "",
    mapel: "Matematika",
    kelas: "VII-A / Fase D",
    semester: "Ganjil",
    tahunAjaran: "2026/2027",
    kota: "Pasar Wajo",
    tanggalTtd: new Date().toISOString().slice(0, 10)
  },
  siswa: [
    { nis: "2026001", nama: "Ahmad Fauzan" },
    { nis: "2026002", nama: "Siti Rahmawati" },
    { nis: "2026003", nama: "Rizky Pratama" },
    { nis: "2026004", nama: "Nadia Putri" },
    { nis: "2026005", nama: "Daffa Mahendra" }
  ],
  tp: [
    { kode: "TP-1", deskripsi: "Peserta didik dapat menjelaskan dan melakukan operasi bilangan bulat.", kktp: 75 },
    { kode: "TP-2", deskripsi: "Peserta didik dapat menyelesaikan masalah kontekstual tentang pecahan.", kktp: 75 },
    { kode: "TP-3", deskripsi: "Peserta didik dapat memahami konsep rasio dan proporsi.", kktp: 70 }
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
  if (el) el.textContent = text;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

function getLocalKey() {
  return currentUser ? `perangkat_guru_v3_${currentUser.uid}` : "perangkat_guru_v3_guest";
}

async function saveState() {
  localStorage.setItem(getLocalKey(), JSON.stringify(state));
  if (!currentUser) return;
  try {
    setSyncBadge("⏳ Menyimpan...");
    const ref = doc(db, "users", currentUser.uid, "perangkat", "data");
    await setDoc(ref, { ...state, updatedAt: new Date().toISOString() });
    setSyncBadge("☁️ Tersinkron");
  } catch (err) {
    console.error("Firestore save error:", err);
    setSyncBadge("⚠️ Tersimpan lokal");
  }
}

async function loadUserData(user) {
  setSyncBadge("⏳ Memuat cloud...");
  const localRaw = localStorage.getItem(`perangkat_guru_v3_${user.uid}`);
  if (localRaw) {
    try {
      const parsed = JSON.parse(localRaw);
      parsed.meta = { ...DEFAULT_STATE.meta, ...(parsed.meta || {}) };
      state = parsed;
    } catch {}
  }

  try {
    const ref = doc(db, "users", user.uid, "perangkat", "data");
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const cloud = snap.data();
      state = {
        meta: { ...DEFAULT_STATE.meta, ...(cloud.meta || {}) },
        siswa: cloud.siswa || [],
        tp: cloud.tp || [],
        absensi: cloud.absensi || [],
        jurnal: cloud.jurnal || [],
        nilai: cloud.nilai || []
      };
      localStorage.setItem(`perangkat_guru_v3_${user.uid}`, JSON.stringify(state));
    } else {
      state = structuredClone(DEFAULT_STATE);
      state.meta.emailSekolah = user.email || "";
      await setDoc(ref, { ...state, updatedAt: new Date().toISOString() });
    }
    setSyncBadge("☁️ Tersinkron");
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
    if (authMode === "login") {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      await createUserWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    authError.textContent = err.message.replace("Firebase: ", "");
    authError.classList.remove("hidden");
  } finally {
    authSubmitBtn.disabled = false;
  }
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  await signOut(auth);
});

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

// Helpers
function avgScore(row) {
  const k = Number(row.kuis) || 0;
  const t = Number(row.tugas) || 0;
  const s = Number(row.sumatif) || 0;
  return Number(((k + t + s) / 3).toFixed(2));
}

function getTp(kode) {
  return state.tp.find((t) => t.kode === kode) || { kode, deskripsi: "-", kktp: 75 };
}

function getStatusKktp(avg, kktp) {
  return avg >= kktp ? "Lulus" : "Remedial";
}

// Navigation
const tabTitles = {
  dashboard: "Dashboard Ringkasan",
  absensi: "Absensi Siswa",
  jurnal: "Jurnal Harian Kelas",
  nilai: "Nilai & Kuis (Sesuai TP & KKTP)",
  administrasi: "Profil Sekolah & Administrasi Pendukung",
  data: "Import / Export Excel (.xlsx)"
};

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${tab}`).classList.add("active");
    document.getElementById("pageTitle").textContent = tabTitles[tab] || "Perangkat Guru";
    renderAll();
  });
});

// Render Functions
function renderMeta() {
  const m = state.meta;
  const logoSrc = m.logoDataUrl || DEFAULT_LOGO;

  document.getElementById("sidebarLogo").src = logoSrc;
  document.getElementById("adminLogoPreview").src = logoSrc;
  document.getElementById("sidebarSchoolName").textContent = m.sekolah || "Perangkat Guru";

  const headerLogo = document.getElementById("headerLogo");
  if (m.logoDataUrl) {
    headerLogo.src = m.logoDataUrl;
    headerLogo.classList.remove("hidden");
  } else {
    headerLogo.classList.add("hidden");
  }

  document.getElementById("classSubtitle").textContent =
    `${m.sekolah} • ${m.mapel} (${m.kelas}) • ${m.semester} ${m.tahunAjaran}`;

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
  document.getElementById("metaKelas").value = m.kelas || "";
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
  document.getElementById("statTotalSiswa").textContent = state.siswa.length;
  document.getElementById("statTotalTP").textContent = state.tp.length;

  let lulusCount = 0;
  let remedialCount = 0;
  const tbody = document.getElementById("dashboardTpBody");
  tbody.innerHTML = "";

  state.tp.forEach((tp) => {
    const rows = state.nilai.filter((n) => n.tpKode === tp.kode);
    let tpLulus = 0, tpRem = 0, sum = 0;
    rows.forEach((r) => {
      const avg = avgScore(r);
      sum += avg;
      if (avg >= tp.kktp) { tpLulus++; lulusCount++; }
      else { tpRem++; remedialCount++; }
    });
    const mean = rows.length ? (sum / rows.length).toFixed(1) : "-";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${tp.kode}</strong></td>
      <td>${tp.deskripsi}</td>
      <td>${tp.kktp}</td>
      <td>${mean}</td>
      <td><span class="badge badge-lulus">${tpLulus}</span></td>
      <td><span class="badge badge-remedial">${tpRem}</span></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("statLulus").textContent = lulusCount;
  document.getElementById("statRemedial").textContent = remedialCount;
}

function renderAbsensi() {
  const dateInput = document.getElementById("absensiTanggal");
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  const tgl = dateInput.value;

  const tbody = document.getElementById("absensiBody");
  tbody.innerHTML = "";

  state.siswa.forEach((s, idx) => {
    const existing = state.absensi.find((a) => a.tanggal === tgl && a.nis === s.nis) || { status: "H", ket: "" };
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${s.nis}</td>
      <td>${s.nama}</td>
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

function renderTpSelectors() {
  const jurnalTp = document.getElementById("jurnalTpSelect");
  const filterTp = document.getElementById("filterTp");
  const currentFilter = filterTp.value;

  jurnalTp.innerHTML = "";
  filterTp.innerHTML = "";

  state.tp.forEach((t) => {
    const opt1 = document.createElement("option");
    opt1.value = t.kode;
    opt1.textContent = `${t.kode} — ${t.deskripsi.slice(0, 50)}`;
    jurnalTp.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = t.kode;
    opt2.textContent = `${t.kode} (KKTP: ${t.kktp})`;
    filterTp.appendChild(opt2);
  });

  if (currentFilter && state.tp.some((t) => t.kode === currentFilter)) filterTp.value = currentFilter;
}

function renderJurnal() {
  const tbody = document.getElementById("jurnalBody");
  tbody.innerHTML = "";
  const sorted = [...state.jurnal].sort((a, b) => (b.tanggal || "").localeCompare(a.tanggal || ""));

  sorted.forEach((j) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${j.tanggal}</td>
      <td>${j.jam}</td>
      <td><strong>${j.mapel}</strong><br><small>${j.kelas}</small></td>
      <td><span class="badge badge-info">${j.tpKode}</span></td>
      <td><div>${j.materi}</div><small class="subtitle">${j.catatan || ""}</small></td>
      <td><button class="btn btn-danger btn-sm" data-del-jurnal="${j.id}">Hapus</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-del-jurnal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.jurnal = state.jurnal.filter((item) => item.id !== btn.dataset.delJurnal);
      await saveState();
      renderJurnal();
      showToast("Jurnal dihapus.");
    });
  });
}

function renderNilai() {
  const tpKode = document.getElementById("filterTp").value || (state.tp[0]?.kode ?? "");
  const tp = getTp(tpKode);
  document.getElementById("kktpBadge").textContent = `KKTP: ${tp.kktp}`;
  document.getElementById("tpDeskripsi").textContent = tp.deskripsi;

  const tbody = document.getElementById("nilaiBody");
  tbody.innerHTML = "";

  state.siswa.forEach((s, idx) => {
    const existing = state.nilai.find((n) => n.nis === s.nis && n.tpKode === tpKode) || { kuis: 0, tugas: 0, sumatif: 0 };
    const avg = avgScore(existing);
    const status = getStatusKktp(avg, tp.kktp);
    const badgeClass = status === "Lulus" ? "badge-lulus" : "badge-remedial";

    const tr = document.createElement("tr");
    tr.dataset.nis = s.nis;
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${s.nis}</td>
      <td>${s.nama}</td>
      <td><input type="number" min="0" max="100" class="score-input inp-kuis" value="${existing.kuis}" /></td>
      <td><input type="number" min="0" max="100" class="score-input inp-tugas" value="${existing.tugas}" /></td>
      <td><input type="number" min="0" max="100" class="score-input inp-sumatif" value="${existing.sumatif}" /></td>
      <td class="cell-avg"><strong>${avg}</strong></td>
      <td class="cell-status"><span class="badge ${badgeClass}">${status}</span></td>
    `;

    tr.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("input", () => {
        const k = tr.querySelector(".inp-kuis").value;
        const t = tr.querySelector(".inp-tugas").value;
        const sm = tr.querySelector(".inp-sumatif").value;
        const newAvg = avgScore({ kuis: k, tugas: t, sumatif: sm });
        const newStatus = getStatusKktp(newAvg, tp.kktp);
        tr.querySelector(".cell-avg").innerHTML = `<strong>${newAvg}</strong>`;
        tr.querySelector(".cell-status").innerHTML =
          `<span class="badge ${newStatus === "Lulus" ? "badge-lulus" : "badge-remedial"}">${newStatus}</span>`;
      });
    });

    tbody.appendChild(tr);
  });
}

function renderAll() {
  renderMeta();
  renderTpSelectors();
  renderDashboard();
  renderAbsensi();
  renderJurnal();
  renderNilai();
}

// Logo Upload
document.getElementById("logoFileInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 450 * 1024) {
    showToast("Ukuran logo terlalu besar untuk cloud Firestore. Gunakan gambar maks. 400 KB.");
    return;
  }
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

// Event Listeners
document.getElementById("absensiTanggal").addEventListener("change", renderAbsensi);
document.getElementById("filterTp").addEventListener("change", renderNilai);

document.getElementById("btnMarkAllHadir").addEventListener("click", () => {
  document.querySelectorAll(".abs-status").forEach((sel) => (sel.value = "H"));
});

document.getElementById("btnSaveAbsensi").addEventListener("click", async () => {
  const tgl = document.getElementById("absensiTanggal").value;
  state.absensi = state.absensi.filter((a) => a.tanggal !== tgl);
  document.querySelectorAll("#absensiBody tr").forEach((tr) => {
    const sel = tr.querySelector(".abs-status");
    const ket = tr.querySelector(".abs-ket");
    state.absensi.push({ tanggal: tgl, nis: sel.dataset.nis, status: sel.value, ket: ket.value.trim() });
  });
  await saveState();
  showToast(`Absensi tanggal ${tgl} tersimpan ke cloud.`);
});

document.getElementById("jurnalForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  state.jurnal.push({
    id: "j" + Date.now(),
    tanggal: document.getElementById("jurnalTanggal").value,
    jam: document.getElementById("jurnalJam").value.trim(),
    mapel: document.getElementById("jurnalMapel").value.trim(),
    kelas: document.getElementById("jurnalKelas").value.trim(),
    tpKode: document.getElementById("jurnalTpSelect").value,
    materi: document.getElementById("jurnalMateri").value.trim(),
    catatan: document.getElementById("jurnalCatatan").value.trim()
  });
  await saveState();
  e.target.reset();
  document.getElementById("jurnalTanggal").value = new Date().toISOString().slice(0, 10);
  renderJurnal();
  showToast("Jurnal harian tersimpan ke cloud.");
});

document.getElementById("btnSaveNilai").addEventListener("click", async () => {
  const tpKode = document.getElementById("filterTp").value;
  state.nilai = state.nilai.filter((n) => n.tpKode !== tpKode);
  document.querySelectorAll("#nilaiBody tr").forEach((tr) => {
    state.nilai.push({
      nis: tr.dataset.nis,
      tpKode,
      kuis: Number(tr.querySelector(".inp-kuis").value) || 0,
      tugas: Number(tr.querySelector(".inp-tugas").value) || 0,
      sumatif: Number(tr.querySelector(".inp-sumatif").value) || 0
    });
  });
  await saveState();
  renderDashboard();
  showToast(`Nilai ${tpKode} tersimpan & status KKTP diperbarui.`);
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
  if (!confirm("Hapus semua data siswa, TP, absensi, jurnal, dan nilai di akun ini?")) return;
  state = { meta: state.meta, siswa: [], tp: [], absensi: [], jurnal: [], nilai: [] };
  await saveState();
  renderAll();
  showToast("Seluruh data telah dihapus.");
});

// Excel (.xlsx) Functions
function buildWorkbook() {
  const wb = XLSX.utils.book_new();
  const m = state.meta;

  const wsMeta = XLSX.utils.json_to_sheet([
    { Field: "Nama Sekolah", Nilai: m.sekolah },
    { Field: "NPSN", Nilai: m.npsn },
    { Field: "Alamat Sekolah", Nilai: m.alamat },
    { Field: "Email / Kontak", Nilai: m.emailSekolah },
    { Field: "Kurikulum", Nilai: m.kurikulum },
    { Field: "Nama Guru", Nilai: m.guru },
    { Field: "NIP / NUPTK Guru", Nilai: m.nipGuru },
    { Field: "Nama Kepala Sekolah", Nilai: m.kepsek },
    { Field: "NIP Kepala Sekolah", Nilai: m.nipKepsek },
    { Field: "Mata Pelajaran", Nilai: m.mapel },
    { Field: "Kelas / Fase", Nilai: m.kelas },
    { Field: "Semester", Nilai: m.semester },
    { Field: "Tahun Ajaran", Nilai: m.tahunAjaran },
    { Field: "Kota Penetapan", Nilai: m.kota },
    { Field: "Tanggal Tanda Tangan", Nilai: m.tanggalTtd }
  ]);
  XLSX.utils.book_append_sheet(wb, wsMeta, "Identitas");

  const wsSiswa = XLSX.utils.json_to_sheet(state.siswa.map((s) => ({ NIS: s.nis, Nama: s.nama })));
  XLSX.utils.book_append_sheet(wb, wsSiswa, "Siswa");

  const wsTp = XLSX.utils.json_to_sheet(state.tp.map((t) => ({ Kode_TP: t.kode, Deskripsi: t.deskripsi, KKTP: t.kktp })));
  XLSX.utils.book_append_sheet(wb, wsTp, "TP");

  const wsAbs = XLSX.utils.json_to_sheet(
    state.absensi.map((a) => {
      const s = state.siswa.find((x) => x.nis === a.nis);
      return { Tanggal: a.tanggal, NIS: a.nis, Nama: s ? s.nama : "", Status: a.status, Keterangan: a.ket || "" };
    })
  );
  XLSX.utils.book_append_sheet(wb, wsAbs, "Absensi");

  const wsJurnal = XLSX.utils.json_to_sheet(
    state.jurnal.map((j) => ({
      Tanggal: j.tanggal, Jam: j.jam, Mapel: j.mapel, Kelas: j.kelas, Kode_TP: j.tpKode, Materi: j.materi, Catatan: j.catatan || ""
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsJurnal, "Jurnal");

  const wsNilai = XLSX.utils.json_to_sheet(
    state.nilai.map((n) => {
      const s = state.siswa.find((x) => x.nis === n.nis);
      const tp = getTp(n.tpKode);
      const avg = avgScore(n);
      return {
        NIS: n.nis, Nama: s ? s.nama : "", Kode_TP: n.tpKode, KKTP: tp.kktp,
        Kuis: n.kuis, Tugas: n.tugas, Sumatif: n.sumatif, Rata_Rata: avg, Status: getStatusKktp(avg, tp.kktp)
      };
    })
  );
  XLSX.utils.book_append_sheet(wb, wsNilai, "Nilai");

  return wb;
}

document.getElementById("btnExportXlsx").addEventListener("click", () => {
  if (typeof XLSX === "undefined") return showToast("Library SheetJS belum termuat.");
  const wb = buildWorkbook();
  const fname = `Laporan_Perangkat_Guru_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fname);
  showToast(`File ${fname} berhasil diunduh!`);
});

document.getElementById("btnDownloadTemplate").addEventListener("click", () => {
  if (typeof XLSX === "undefined") return showToast("Library SheetJS belum termuat.");
  XLSX.writeFile(buildWorkbook(), "Template_Perangkat_Guru.xlsx");
  showToast("Template_Perangkat_Guru.xlsx berhasil diunduh.");
});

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

    if (wb.Sheets["Siswa"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Siswa"]);
      state.siswa = rows.filter((r) => r.NIS || r.Nama).map((r, i) => ({ nis: String(r.NIS || i + 1), nama: String(r.Nama || "").trim() }));
    }

    if (wb.Sheets["TP"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["TP"]);
      state.tp = rows.filter((r) => r.Kode_TP).map((r) => ({ kode: String(r.Kode_TP).trim(), deskripsi: String(r.Deskripsi || "").trim(), kktp: Number(r.KKTP) || 75 }));
    }

    if (wb.Sheets["Absensi"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Absensi"]);
      state.absensi = rows.map((r) => ({ tanggal: String(r.Tanggal || new Date().toISOString().slice(0, 10)), nis: String(r.NIS || ""), status: String(r.Status || "H"), ket: String(r.Keterangan || "") }));
    }

    if (wb.Sheets["Jurnal"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Jurnal"]);
      state.jurnal = rows.map((r, i) => ({
        id: "imp" + Date.now() + "_" + i, tanggal: String(r.Tanggal || new Date().toISOString().slice(0, 10)),
        jam: String(r.Jam || ""), mapel: String(r.Mapel || ""), kelas: String(r.Kelas || ""),
        tpKode: String(r.Kode_TP || ""), materi: String(r.Materi || ""), catatan: String(r.Catatan || "")
      }));
    }

    if (wb.Sheets["Nilai"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Nilai"]);
      state.nilai = rows.filter((r) => r.NIS && r.Kode_TP).map((r) => ({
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

// PWA Service Worker & Install
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById("btnInstall").classList.remove("hidden");
});

document.getElementById("btnInstall").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById("btnInstall").classList.add("hidden");
});

document.getElementById("jurnalTanggal").value = new Date().toISOString().slice(0, 10);
