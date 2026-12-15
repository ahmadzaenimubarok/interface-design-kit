import { reducer, type Action } from "./store";
import type { Criticality, Dependency, DepType, PetaState } from "./types";

// Contoh data simulasi dari SDD; relasi harus diverifikasi terhadap aplikasi sebenarnya.
const f = (id: string, pageId: string, name: string, criticality: Criticality) => ({
  id,
  pageId,
  name,
  criticality,
});
const d = (
  n: number,
  sourceId: string,
  targetId: string,
  type: DepType,
  criticality: Criticality,
  trigger: string,
  condition: string,
  expected: string,
  conditionKnown = true,
): Dependency => ({
  id: `DEP-${String(n).padStart(3, "0")}`,
  sourceId,
  targetId,
  type,
  criticality,
  trigger,
  condition,
  conditionKnown,
  expected,
  active: true,
});

const base: PetaState = {
  project: { name: "Skor Turnamen", description: "Aplikasi skor pertandingan (data simulasi)" },
  pages: [
    { id: "P-001", name: "Panel operator", route: "/operator" },
    { id: "P-002", name: "Papan skor publik", route: "/skor" },
    { id: "P-003", name: "Hasil pertandingan", route: "/hasil" },
    { id: "P-004", name: "Klasemen", route: "/klasemen" },
  ],
  features: [
    f("F-001", "P-001", "Role operator", "High"),
    f("F-002", "P-001", "Edit skor", "High"),
    f("F-003", "P-001", "Tambah poin", "High"),
    f("F-004", "P-001", "Batalkan poin terakhir", "High"),
    f("F-005", "P-001", "Total skor operator", "High"),
    f("F-006", "P-001", "Kunci skor", "Medium"),
    f("F-007", "P-002", "Sinkronisasi skor publik", "High"),
    f("F-008", "P-002", "Tampilkan pemenang", "Medium"),
    f("F-009", "P-003", "Simpan hasil pertandingan", "High"),
    f("F-010", "P-003", "Validasi hasil", "Medium"),
    f("F-011", "P-004", "Hitung peringkat", "High"),
    f("F-012", "P-004", "Tampilkan klasemen", "Medium"),
  ],
  deps: [
    d(1, "F-004", "F-007", "EVENT", "High", "Pembatalan poin berhasil", "Pertandingan berlangsung", "Skor publik mengikuti skor operator tanpa refresh manual."),
    d(2, "F-004", "F-005", "DATA", "High", "Pembatalan poin berhasil", "Pertandingan berlangsung", "Total skor operator berkurang sesuai poin yang dibatalkan."),
    d(3, "F-004", "F-009", "DATA", "Medium", "Pembatalan poin berhasil", "Pertandingan berlangsung", "Hasil yang disimpan memakai skor setelah pembatalan."),
    d(4, "F-007", "F-008", "CALCULATION", "Medium", "Skor publik diperbarui", "Pertandingan selesai", "Pemenang ditentukan dari skor publik terbaru."),
    d(5, "F-009", "F-011", "DATA", "High", "Hasil pertandingan tersimpan", "Hasil sudah tervalidasi", "Peringkat dihitung ulang dari hasil terbaru."),
    d(6, "F-001", "F-002", "PERMISSION", "High", "Pengguna membuka panel", "Pengguna memiliki role operator", "Hanya operator yang dapat mengedit skor."),
    d(7, "F-003", "F-005", "DATA", "High", "Poin ditambahkan", "Pertandingan berlangsung", "Total skor bertambah sesuai poin."),
    d(8, "F-010", "F-009", "VALIDATION", "Medium", "Operator menyimpan hasil", "Skor berada dalam batas yang diizinkan", "Hasil hanya tersimpan jika lolos batas skor."),
    d(9, "F-011", "F-012", "DATA", "Medium", "Peringkat selesai dihitung", "—", "Klasemen menampilkan urutan peringkat terbaru."),
    d(10, "F-006", "F-002", "STATE", "Medium", "Pertandingan selesai", "Status kunci belum dipastikan pada build ini", "Skor tidak dapat diedit setelah dikunci.", false),
    d(11, "F-002", "F-005", "DATA", "Medium", "Skor dikoreksi", "Pertandingan berlangsung", "Total skor mengikuti hasil koreksi."),
  ],
  runs: [
    { id: "RUN-11", name: "Run #11", build: "1.4.1", environment: "Staging", revision: 2, startedAt: "12 Des, 09.10" },
    { id: "RUN-12", name: "Run #12", build: "1.4.2", environment: "Staging", revision: 3, startedAt: "15 Des, 10.02" },
  ],
  activeRunId: "RUN-11",
  results: [],
  impacts: [],
  revisions: [
    { revision: 1, note: "Graph awal dibuat", at: "10 Des, 14.20" },
    { revision: 2, note: "DEP-008 ditambahkan", at: "11 Des, 16.45" },
    { revision: 3, note: "DEP-010 ditambahkan", at: "14 Des, 11.30" },
  ],
};

const rec = (featureId: string, status: "Lulus" | "Gagal", at: string, note = ""): Action => ({
  type: "record",
  featureId,
  status,
  note,
  at,
});

export function createInitialState(): PetaState {
  let s = base;
  for (const a of [
    rec("F-003", "Lulus", "12 Des, 09.14"),
    rec("F-004", "Lulus", "12 Des, 09.21"),
    rec("F-005", "Lulus", "12 Des, 09.25"),
    rec("F-007", "Lulus", "12 Des, 09.40"),
  ])
    s = reducer(s, a);
  s = { ...s, activeRunId: "RUN-12" };
  for (const a of [
    rec("F-001", "Lulus", "15 Des, 10.05"),
    rec("F-003", "Lulus", "15 Des, 10.09"),
    rec("F-005", "Lulus", "15 Des, 10.12"),
    rec("F-008", "Lulus", "15 Des, 10.20"),
    rec("F-011", "Lulus", "15 Des, 10.31"),
    rec("F-004", "Gagal", "15 Des, 10.48", "Skor publik baru berubah setelah refresh; seharusnya langsung."),
  ])
    s = reducer(s, a);
  return s;
}
