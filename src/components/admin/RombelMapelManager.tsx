import React, { useState, useEffect } from 'react';
import {
  School,
  BookOpen,
  Plus,
  Trash2,
  Edit2,
  Users,
  UserPlus,
  Star,
  X,
  AlertTriangle,
  ArrowRightLeft,
} from 'lucide-react';
import { Rombel, MataPelajaran, UserProfile } from '../../types';
import { localDB } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { getFaseFromKelas } from '../../lib/kurikulum';
import { useRealtimeSubscription } from '../../hooks/useRealtimeData';

interface RombelMapelManagerProps {
  onShowToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const RombelMapelManager: React.FC<RombelMapelManagerProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const targetSchoolId = user?.school_id || 'sch-sdn01';

  const getSchoolRombels = () =>
    localDB
      .getRombel()
      .filter((r) => (r.school_id || 'sch-sdn01') === targetSchoolId)
      .sort((a, b) => a.tingkat_kelas - b.tingkat_kelas || a.nama.localeCompare(b.nama));

  const getSchoolMapels = () =>
    localDB.getMapel().filter((m) => !m.school_id || m.school_id === targetSchoolId);

  const getSchoolProfiles = () =>
    localDB
      .getProfiles()
      .filter((p) => p.role !== 'SUPER_ADMIN' && (p.school_id || 'sch-sdn01') === targetSchoolId);

  const [activeSubTab, setActiveSubTab] = useState<'rombel' | 'mapel'>('rombel');
  const [rombels, setRombels] = useState<Rombel[]>(getSchoolRombels);
  const [mapels, setMapels] = useState<MataPelajaran[]>(getSchoolMapels);
  const [schoolProfiles, setSchoolProfiles] = useState<UserProfile[]>(getSchoolProfiles);

  const teachers = schoolProfiles.filter((p) => p.role === 'GURU');
  const allStudents = schoolProfiles.filter((p) => p.role === 'SISWA');

  // Modal Rombel
  const [isRombelModalOpen, setIsRombelModalOpen] = useState(false);
  const [editingRombel, setEditingRombel] = useState<Rombel | null>(null);
  const [formRombelNama, setFormRombelNama] = useState('');
  const [formTingkatKelas, setFormTingkatKelas] = useState(1);
  const [formWaliKelasId, setFormWaliKelasId] = useState(teachers[0]?.id || '');

  // Modal Mapel
  const [isMapelModalOpen, setIsMapelModalOpen] = useState(false);
  const [editingMapel, setEditingMapel] = useState<MataPelajaran | null>(null);
  const [formMapelNama, setFormMapelNama] = useState('');
  const [formMapelKode, setFormMapelKode] = useState('');
  const [formFaseTersedia, setFormFaseTersedia] = useState<'SEMUA' | 'FASE_B_C' | 'FASE_A'>('SEMUA');
  const [formWarna, setFormWarna] = useState('blue');

  // Modal Kelola Anak / Siswa di Rombel
  const [selectedRombelIdForStudents, setSelectedRombelIdForStudents] = useState<string | null>(null);
  const [quickStudentNama, setQuickStudentNama] = useState('');
  const [quickStudentNis, setQuickStudentNis] = useState('');
  const [quickStudentPwd, setQuickStudentPwd] = useState('');
  const [moveStudentId, setMoveStudentId] = useState('');

  // In-app delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'rombel' | 'mapel';
    id: string;
    label: string;
  } | null>(null);

  const loadData = () => {
    setRombels(getSchoolRombels());
    setMapels(getSchoolMapels());
    setSchoolProfiles(getSchoolProfiles());
  };

  useEffect(() => {
    loadData();
  }, [user?.school_id]);

  useRealtimeSubscription({
    table: 'rombel',
    onChange: () => loadData(),
  });
  useRealtimeSubscription({
    table: 'mapel',
    onChange: () => loadData(),
  });
  useRealtimeSubscription({
    table: 'profiles',
    onChange: () => loadData(),
  });

  // Rombel Actions
  const handleOpenCreateRombel = () => {
    setEditingRombel(null);
    setFormRombelNama('');
    setFormTingkatKelas(1);
    setFormWaliKelasId(teachers[0]?.id || '');
    setIsRombelModalOpen(true);
  };

  const handleOpenEditRombel = (r: Rombel) => {
    setEditingRombel(r);
    setFormRombelNama(r.nama);
    setFormTingkatKelas(r.tingkat_kelas);
    setFormWaliKelasId(r.wali_kelas_id || teachers[0]?.id || '');
    setIsRombelModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'rombel') {
      const all = localDB.getRombel();
      const updated = all.filter((r) => r.id !== deleteTarget.id);
      localDB.saveRombel(updated);
      onShowToast(`Rombel "${deleteTarget.label}" berhasil dihapus.`, 'info');
    } else {
      const all = localDB.getMapel();
      const updated = all.filter((m) => m.id !== deleteTarget.id);
      localDB.saveMapel(updated);
      onShowToast(`Mata pelajaran "${deleteTarget.label}" berhasil dihapus.`, 'info');
    }
    setDeleteTarget(null);
    loadData();
  };

  const handleSaveRombel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRombelNama.trim()) return;

    const all = localDB.getRombel();
    const wali = teachers.find((t) => t.id === formWaliKelasId);
    const fase = getFaseFromKelas(formTingkatKelas);
    const trimmedName = formRombelNama.trim();
    const targetSchool = localDB.getSchools().find((s) => s.id === targetSchoolId);

    let savedRombelId = '';
    const previousWaliId = editingRombel?.wali_kelas_id;

    if (editingRombel) {
      savedRombelId = editingRombel.id;
      const updated = all.map((r) => {
        if (r.id === editingRombel.id) {
          return {
            ...r,
            nama: trimmedName,
            tingkat_kelas: formTingkatKelas,
            fase,
            wali_kelas_id: formWaliKelasId || undefined,
            wali_kelas_nama: wali?.nama,
          };
        }
        return r;
      });
      localDB.saveRombel(updated);
      onShowToast('Rombel kelas dan tingkat kelas siswa berhasil disinkronkan!', 'success');
    } else {
      savedRombelId = `rmb-${Date.now()}`;
      const newR: Rombel = {
        id: savedRombelId,
        school_id: targetSchoolId,
        nama: trimmedName,
        tingkat_kelas: formTingkatKelas,
        fase,
        tahun_ajaran: targetSchool?.tahun_ajaran_aktif || '2024/2025',
        wali_kelas_id: formWaliKelasId || undefined,
        wali_kelas_nama: wali?.nama,
        total_siswa: 0,
      };
      all.push(newR);
      localDB.saveRombel(all);
      onShowToast(`Rombel ${newR.nama} berhasil ditambahkan!`, 'success');
    }

    // Sinkronkan profil Wali Kelas dengan rombel yang diampu
    const allProfiles = localDB.getProfiles();
    let profilesChanged = false;
    const updatedProfiles = allProfiles.map((p) => {
      if (previousWaliId && previousWaliId !== formWaliKelasId && p.id === previousWaliId && p.rombel_id === savedRombelId) {
        profilesChanged = true;
        return { ...p, rombel_id: undefined, rombel_nama: undefined };
      }
      if (formWaliKelasId && p.id === formWaliKelasId) {
        profilesChanged = true;
        return {
          ...p,
          rombel_id: savedRombelId,
          rombel_nama: trimmedName,
          tingkat_kelas: formTingkatKelas,
        };
      }
      return p;
    });
    if (profilesChanged) {
      localDB.saveProfiles(updatedProfiles);
    }

    setIsRombelModalOpen(false);
    loadData();
  };

  // Student Management inside a Rombel
  const selectedRombelForStudents =
    rombels.find((r) => r.id === selectedRombelIdForStudents) || null;

  const rombelStudents = selectedRombelForStudents
    ? allStudents.filter((s) => s.rombel_id === selectedRombelForStudents.id)
    : [];

  const otherSchoolStudents = selectedRombelForStudents
    ? allStudents.filter((s) => s.rombel_id !== selectedRombelForStudents.id)
    : [];

  const handleOpenStudentModal = (r: Rombel) => {
    setSelectedRombelIdForStudents(r.id);
    setQuickStudentNama('');
    setQuickStudentNis('');
    setQuickStudentPwd('');
    const firstOther = allStudents.find((s) => s.rombel_id !== r.id);
    setMoveStudentId(firstOther?.id || '');
  };

  const handleQuickAddStudentToRombel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRombelForStudents) return;
    if (!quickStudentNama.trim() || !quickStudentNis.trim()) {
      onShowToast('Nama anak dan NIS wajib diisi.', 'error');
      return;
    }

    const school = localDB.getSchools().find((s) => s.id === targetSchoolId);
    const slug = targetSchoolId.replace(/[^a-z0-9]/gi, '').slice(-6);
    const cleanNis = quickStudentNis.trim();
    const res = localDB.registerUser(
      {
        nama: quickStudentNama.trim(),
        nis_nip: cleanNis,
        email: `${cleanNis.toLowerCase()}@siswa.${slug}.belajaryuk.id`,
        role: 'SISWA',
        school_id: targetSchoolId,
        school_nama: school?.nama || user?.school_nama || 'Sekolah Dasar',
        tingkat_kelas: selectedRombelForStudents.tingkat_kelas,
        rombel_id: selectedRombelForStudents.id,
        rombel_nama: selectedRombelForStudents.nama,
      },
      quickStudentPwd.trim() || '123456'
    );

    if (res.success) {
      onShowToast(
        `${quickStudentNama.trim()} berhasil ditambahkan ke Kelas ${selectedRombelForStudents.nama}!`,
        'success'
      );
      setQuickStudentNama('');
      setQuickStudentNis('');
      setQuickStudentPwd('');
      loadData();
    } else {
      onShowToast(res.error || 'Gagal menambahkan siswa.', 'error');
    }
  };

  const handleAssignExistingStudentToRombel = () => {
    if (!selectedRombelForStudents || !moveStudentId) return;
    const allProfiles = localDB.getProfiles();
    const targetStudent = allProfiles.find((p) => p.id === moveStudentId);
    if (!targetStudent) return;

    const updated = allProfiles.map((p) =>
      p.id === moveStudentId
        ? {
            ...p,
            tingkat_kelas: selectedRombelForStudents.tingkat_kelas,
            rombel_id: selectedRombelForStudents.id,
            rombel_nama: selectedRombelForStudents.nama,
          }
        : p
    );
    localDB.saveProfiles(updated);
    onShowToast(
      `${targetStudent.nama} dipindahkan ke Kelas ${selectedRombelForStudents.nama}.`,
      'success'
    );
    loadData();
    const remainingOther = allStudents.find(
      (s) => s.id !== moveStudentId && s.rombel_id !== selectedRombelForStudents.id
    );
    setMoveStudentId(remainingOther?.id || '');
  };

  // Mapel Actions
  const handleOpenCreateMapel = () => {
    setEditingMapel(null);
    setFormMapelNama('');
    setFormMapelKode('');
    setFormFaseTersedia('SEMUA');
    setFormWarna('blue');
    setIsMapelModalOpen(true);
  };

  const handleOpenEditMapel = (m: MataPelajaran) => {
    setEditingMapel(m);
    setFormMapelNama(m.nama);
    setFormMapelKode(m.kode);
    setFormFaseTersedia(m.fase_tersedia as any);
    setFormWarna(m.warna);
    setIsMapelModalOpen(true);
  };

  const handleSaveMapel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formMapelNama.trim() || !formMapelKode.trim()) return;

    const all = localDB.getMapel();
    if (editingMapel) {
      const updated = all.map((m) => {
        if (m.id === editingMapel.id) {
          return {
            ...m,
            nama: formMapelNama.trim(),
            kode: formMapelKode.trim().toUpperCase(),
            fase_tersedia: formFaseTersedia,
            warna: formWarna,
          };
        }
        return m;
      });
      localDB.saveMapel(updated);
      onShowToast('Mata pelajaran diperbarui!', 'success');
    } else {
      const newM: MataPelajaran = {
        id: `mpl-${Date.now()}`,
        school_id: targetSchoolId,
        nama: formMapelNama.trim(),
        kode: formMapelKode.trim().toUpperCase(),
        kategori: 'Wajib',
        fase_tersedia: formFaseTersedia,
        warna: formWarna,
        ikon: 'BookOpen',
        deskripsi: 'Kurikulum Merdeka SD',
      };
      all.push(newM);
      localDB.saveMapel(all);
      onShowToast('Mata pelajaran baru berhasil ditambahkan!', 'success');
    }

    setIsMapelModalOpen(false);
    loadData();
  };

  return (
    <div className="space-y-6">
      {/* Sub tabs */}
      <div className="flex border-b border-slate-200 gap-4">
        <button
          onClick={() => setActiveSubTab('rombel')}
          className={`pb-3 font-extrabold text-sm transition relative flex items-center gap-2 ${
            activeSubTab === 'rombel' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <School className="w-4 h-4" />
          <span>Kelola Rombel / Kelas ({rombels.length})</span>
          {activeSubTab === 'rombel' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('mapel')}
          className={`pb-3 font-extrabold text-sm transition relative flex items-center gap-2 ${
            activeSubTab === 'mapel' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Mata Pelajaran Kurikulum Merdeka ({mapels.length})</span>
          {activeSubTab === 'mapel' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>
      </div>

      {/* SUBTAB: ROMBEL */}
      {activeSubTab === 'rombel' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
            <p className="text-xs text-slate-500">
              Daftar rombongan belajar (rombel) SD kelas 1 sampai 6 beserta wali kelas dan daftar siswa-siswinya.
            </p>
            <button
              onClick={handleOpenCreateRombel}
              className="px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-blue-500/20 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Rombel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rombels.map((r) => {
              const enrolledStudents = allStudents.filter((p) => p.rombel_id === r.id);

              return (
                <div
                  key={r.id}
                  className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
                        {r.fase}
                      </span>
                      <span className="text-xs font-bold text-slate-400">Kelas {r.tingkat_kelas}</span>
                    </div>

                    <h4 className="font-extrabold text-lg text-slate-800 mt-1">{r.nama}</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Wali Kelas: <strong className="text-slate-700">{r.wali_kelas_nama || 'Belum Ditetapkan'}</strong>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Anak Terdaftar:{' '}
                      <strong className={enrolledStudents.length > 0 ? 'text-blue-600' : 'text-rose-600'}>
                        {enrolledStudents.length} Siswa
                      </strong>
                    </p>

                    {/* Preview Anak di Rombel */}
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      {enrolledStudents.length === 0 ? (
                        <p className="text-[11px] font-semibold text-rose-500">
                          Belum ada siswa terdaftar di rombel ini.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {enrolledStudents.slice(0, 4).map((st) => (
                            <span
                              key={st.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                            >
                              {st.nama}
                            </span>
                          ))}
                          {enrolledStudents.length > 4 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-extrabold">
                              +{enrolledStudents.length - 4} lainnya
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenStudentModal(r)}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold text-[11px] flex items-center gap-1.5 transition"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Lihat & Tambah Anak ({enrolledStudents.length})</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditRombel(r)}
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl"
                        title="Edit Rombel"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'rombel', id: r.id, label: r.nama })}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl"
                        title="Hapus Rombel"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB: MAPEL */}
      {activeSubTab === 'mapel' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
            <p className="text-xs text-slate-500">
              Master mata pelajaran Kurikulum Merdeka Sekolah Dasar (Fase A, B, C).
            </p>
            <button
              onClick={handleOpenCreateMapel}
              className="px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-blue-500/20 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Mapel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {mapels.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 uppercase font-mono">
                      {m.kode}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {m.fase_tersedia === 'FASE_B_C'
                        ? 'Kelas 3-6'
                        : m.fase_tersedia === 'FASE_A'
                        ? 'Kelas 1-2'
                        : 'Kelas 1-6'}
                    </span>
                  </div>

                  <h4 className="font-extrabold text-sm text-slate-800">{m.nama}</h4>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{m.deskripsi}</p>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEditMapel(m)}
                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'mapel', id: m.id, label: m.nama })}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Kelola Siswa / Anak dalam Rombel */}
      {selectedRombelForStudents && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-black">
                    Kelas {selectedRombelForStudents.tingkat_kelas} • {selectedRombelForStudents.fase}
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {rombelStudents.length} Anak Terdaftar
                  </span>
                </div>
                <h3 className="font-extrabold text-lg text-slate-800 mt-1">
                  Daftar Anak — Rombel {selectedRombelForStudents.nama}
                </h3>
                <p className="text-xs text-slate-500">
                  Wali Kelas: <strong>{selectedRombelForStudents.wali_kelas_nama || 'Belum Ditetapkan'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRombelIdForStudents(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 pr-1">
              {/* Daftar Siswa Terdaftar */}
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                {rombelStudents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Belum ada siswa di rombel ini. Tambahkan anak baru atau pindahkan dari kelas lain di bawah.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-extrabold uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Nama Siswa</th>
                        <th className="px-4 py-2.5">NIS</th>
                        <th className="px-4 py-2.5 text-center">Bintang</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rombelStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-bold text-slate-800 flex items-center gap-2">
                            <img
                              src={st.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=student'}
                              alt={st.nama}
                              className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 shrink-0"
                            />
                            <span>{st.nama}</span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{st.nis_nip}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              {st.total_bintang || 0}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                              {st.aktif ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Form Tambah Anak Baru ke Rombel */}
              <form
                onSubmit={handleQuickAddStudentToRombel}
                className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-blue-900">
                  <UserPlus className="w-4 h-4 text-blue-600" />
                  <span>Tambah Siswa/Anak Baru ke Kelas {selectedRombelForStudents.nama}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={quickStudentNama}
                    onChange={(e) => setQuickStudentNama(e.target.value)}
                    placeholder="Nama Lengkap Anak"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                  />
                  <input
                    type="text"
                    required
                    value={quickStudentNis}
                    onChange={(e) => setQuickStudentNis(e.target.value)}
                    placeholder="NIS (contoh: 1099)"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold"
                  />
                  <input
                    type="text"
                    value={quickStudentPwd}
                    onChange={(e) => setQuickStudentPwd(e.target.value)}
                    placeholder="Sandi (default: 123456)"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Daftarkan ke Rombel Ini</span>
                  </button>
                </div>
              </form>

              {/* Pindahkan Siswa Sekolah yang Sudah Ada */}
              {otherSchoolStudents.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700">
                    <ArrowRightLeft className="w-4 h-4 text-slate-500" />
                    <span>Atau Pindahkan Siswa yang Sudah Terdaftar di Sekolah Ini</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={moveStudentId}
                      onChange={(e) => setMoveStudentId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      {otherSchoolStudents.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.nama} (NIS: {st.nis_nip} • Saat ini: {st.rombel_nama || `Kelas ${st.tingkat_kelas || '-'}`})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAssignExistingStudentToRombel}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shrink-0"
                    >
                      Pindahkan ke Kelas Ini
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Rombel */}
      {isRombelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <h3 className="font-extrabold text-base text-slate-800 mb-3">
              {editingRombel ? 'Edit Rombel Kelas' : 'Tambah Rombel Baru'}
            </h3>
            <form onSubmit={handleSaveRombel} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Rombel</label>
                <input
                  type="text"
                  required
                  value={formRombelNama}
                  onChange={(e) => setFormRombelNama(e.target.value)}
                  placeholder="Contoh: 1A (Ceria)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tingkat Kelas</label>
                <select
                  value={formTingkatKelas}
                  onChange={(e) => setFormTingkatKelas(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  {[1, 2, 3, 4, 5, 6].map((k) => (
                    <option key={k} value={k}>
                      Kelas {k} ({getFaseFromKelas(k)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Wali Kelas</label>
                <select
                  value={formWaliKelasId}
                  onChange={(e) => setFormWaliKelasId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  <option value="">-- Belum Ditetapkan --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRombelModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Mapel */}
      {isMapelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <h3 className="font-extrabold text-base text-slate-800 mb-3">
              {editingMapel ? 'Edit Mata Pelajaran' : 'Tambah Mapel Baru'}
            </h3>
            <form onSubmit={handleSaveMapel} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={formMapelNama}
                  onChange={(e) => setFormMapelNama(e.target.value)}
                  placeholder="Contoh: Muatan Lokal Bahasa Daerah"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Kode Singkat</label>
                <input
                  type="text"
                  required
                  value={formMapelKode}
                  onChange={(e) => setFormMapelKode(e.target.value)}
                  placeholder="Contoh: MULOK"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tersedia untuk Fase</label>
                <select
                  value={formFaseTersedia}
                  onChange={(e) => setFormFaseTersedia(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  <option value="SEMUA">Semua Kelas (Kelas 1 - 6)</option>
                  <option value="FASE_B_C">Fase B & C (Kelas 3 - 6, misal IPAS)</option>
                  <option value="FASE_A">Fase A Saja (Kelas 1 - 2)</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMapelModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-slate-900">
                  Hapus {deleteTarget.type === 'rombel' ? 'Rombel Kelas' : 'Mata Pelajaran'}?
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Item <strong>{deleteTarget.label}</strong> akan dihapus dari daftar sekolah.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
