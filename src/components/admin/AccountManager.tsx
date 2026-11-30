import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  KeyRound,
  Trash2,
  Edit2,
  Check,
  X,
  FileSpreadsheet,
  AlertCircle,
  ShieldCheck,
  Download,
} from 'lucide-react';
import { UserProfile, Role, Rombel } from '../../types';
import { localDB } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeSubscription } from '../../hooks/useRealtimeData';

interface AccountManagerProps {
  rombels: Rombel[];
  externalClassFilter?: 'ALL' | '1' | '2' | '3' | '4' | '5' | '6';
  onClassFilterChange?: (val: 'ALL' | '1' | '2' | '3' | '4' | '5' | '6') => void;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const AccountManager: React.FC<AccountManagerProps> = ({
  rombels,
  externalClassFilter,
  onClassFilterChange,
  onShowToast,
}) => {
  const { user: currentUser } = useAuth();
  const targetSchoolId = currentUser?.school_id || 'sch-sdn01';
  const schoolRombels = rombels
    .filter((r) => (r.school_id || 'sch-sdn01') === targetSchoolId)
    .sort((a, b) => a.tingkat_kelas - b.tingkat_kelas || a.nama.localeCompare(b.nama));

  const getSchoolProfiles = () =>
    localDB
      .getProfiles()
      .filter((p) => p.role !== 'SUPER_ADMIN' && (p.school_id || 'sch-sdn01') === targetSchoolId);

  const [profiles, setProfiles] = useState<UserProfile[]>(getSchoolProfiles);
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'GURU' | 'SISWA'>('ALL');
  const [classFilter, setClassFilter] = useState<'ALL' | '1' | '2' | '3' | '4' | '5' | '6'>(
    externalClassFilter || 'ALL'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [resetTargetUser, setResetTargetUser] = useState<UserProfile | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [deleteTargetUser, setDeleteTargetUser] = useState<UserProfile | null>(null);

  // Form states
  const [formNama, setFormNama] = useState('');
  const [formNisNip, setFormNisNip] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<Role>('SISWA');
  const [formKelas, setFormKelas] = useState<number>(1);
  const [formRombelId, setFormRombelId] = useState<string>(schoolRombels[0]?.id || '');
  const [formPassword, setFormPassword] = useState('123456');

  const loadData = () => {
    setProfiles(getSchoolProfiles());
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.school_id, rombels]);

  useEffect(() => {
    if (externalClassFilter !== undefined) {
      setClassFilter(externalClassFilter);
    }
  }, [externalClassFilter]);

  useRealtimeSubscription({
    table: 'profiles',
    onChange: () => loadData(),
  });

  const handleSelectClassFilter = (val: 'ALL' | '1' | '2' | '3' | '4' | '5' | '6') => {
    setClassFilter(val);
    onClassFilterChange?.(val);
  };

  const handleFormKelasChange = (nextKelas: number) => {
    setFormKelas(nextKelas);
    const matchingRombel = schoolRombels.find((r) => r.tingkat_kelas === nextKelas);
    setFormRombelId(matchingRombel?.id || '');
  };

  const handleFormRombelChange = (nextRombelId: string) => {
    setFormRombelId(nextRombelId);
    const matched = schoolRombels.find((r) => r.id === nextRombelId);
    if (matched) {
      setFormKelas(matched.tingkat_kelas);
    }
  };

  const handleOpenCreate = () => {
    const defaultKelas = classFilter !== 'ALL' ? Number(classFilter) : 1;
    const defaultRombel =
      schoolRombels.find((r) => r.tingkat_kelas === defaultKelas) || schoolRombels[0];
    setEditingUser(null);
    setFormNama('');
    setFormNisNip('');
    setFormEmail('');
    setFormRole('SISWA');
    setFormKelas(defaultRombel?.tingkat_kelas || defaultKelas);
    setFormRombelId(defaultRombel?.id || '');
    setFormPassword('123456');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user: UserProfile) => {
    const matchedRombel =
      schoolRombels.find((r) => r.id === user.rombel_id) ||
      schoolRombels.find((r) => r.tingkat_kelas === user.tingkat_kelas) ||
      schoolRombels[0];
    setEditingUser(user);
    setFormNama(user.nama);
    setFormNisNip(user.nis_nip);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormKelas(matchedRombel?.tingkat_kelas || user.tingkat_kelas || 1);
    setFormRombelId(matchedRombel?.id || '');
    setFormPassword('');
    setIsModalOpen(true);
  };

  const handleToggleAktif = (userId: string) => {
    const all = localDB.getProfiles();
    const updated = all.map((p) => {
      if (p.id === userId) {
        return { ...p, aktif: !p.aktif };
      }
      return p;
    });
    localDB.saveProfiles(updated);
    loadData();
    onShowToast('Status akun berhasil diubah.', 'info');
  };

  const handleOpenResetPassword = (user: UserProfile) => {
    const suggested =
      user.role === 'SISWA' ? `${user.nama.split(' ')[0].toLowerCase()}123` : 'guru123';
    setResetTargetUser(user);
    setResetPasswordInput(suggested);
  };

  const handleConfirmResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetUser || !resetPasswordInput.trim() || resetPasswordInput.trim().length < 4) {
      onShowToast('Kata sandi baru minimal 4 karakter.', 'error');
      return;
    }
    localDB.updatePassword(resetTargetUser.id, resetPasswordInput.trim());
    onShowToast(
      `Kata sandi ${resetTargetUser.nama} diubah menjadi "${resetPasswordInput.trim()}"`,
      'success'
    );
    setResetTargetUser(null);
    setResetPasswordInput('');
  };

  const handleConfirmDelete = () => {
    if (!deleteTargetUser) return;
    const all = localDB.getProfiles();
    const updated = all.filter((p) => p.id !== deleteTargetUser.id);
    localDB.saveProfiles(updated);
    loadData();
    onShowToast(`Akun ${deleteTargetUser.nama} berhasil dihapus.`, 'info');
    setDeleteTargetUser(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNama.trim() || !formNisNip.trim()) {
      onShowToast('Nama dan NIS/NIP wajib diisi!', 'error');
      return;
    }

    const all = localDB.getProfiles();
    const currentR =
      schoolRombels.find((r) => r.id === formRombelId) ||
      schoolRombels.find((r) => r.tingkat_kelas === formKelas);
    const schoolName =
      currentUser?.school_nama ||
      localDB.getSchools().find((s) => s.id === targetSchoolId)?.nama ||
      'Sekolah';
    const resolvedKelas = formRole !== 'ADMIN' ? (currentR?.tingkat_kelas || formKelas) : undefined;
    const resolvedRombelId = formRole !== 'ADMIN' ? currentR?.id : undefined;
    const resolvedRombelNama =
      formRole !== 'ADMIN' ? (currentR?.nama || `Kelas ${formKelas}`) : undefined;

    if (editingUser) {
      const updated = all.map((p) => {
        if (p.id === editingUser.id) {
          return {
            ...p,
            school_id: p.school_id || targetSchoolId,
            school_nama: p.school_nama || schoolName,
            nama: formNama.trim(),
            nis_nip: formNisNip.trim(),
            email: formEmail.trim() || `${formNisNip.trim()}@belajaryuk.local`,
            role: formRole,
            tingkat_kelas: resolvedKelas,
            rombel_id: resolvedRombelId,
            rombel_nama: resolvedRombelNama,
          };
        }
        return p;
      });
      localDB.saveProfiles(updated);
      onShowToast('Data akun berhasil diperbarui & disinkronkan!', 'success');
    } else {
      // Check duplicate within same school
      if (
        all.some(
          (p) =>
            p.nis_nip.toLowerCase() === formNisNip.trim().toLowerCase() &&
            (p.school_id || 'sch-sdn01') === targetSchoolId
        )
      ) {
        onShowToast('NIS / NIP ini sudah digunakan oleh akun lain di sekolah ini!', 'error');
        return;
      }

      const newId = `usr-${formRole.toLowerCase()}-${Date.now()}`;
      const newU: UserProfile = {
        id: newId,
        school_id: targetSchoolId,
        school_nama: schoolName,
        nama: formNama.trim(),
        nis_nip: formNisNip.trim(),
        email: formEmail.trim() || `${formNisNip.trim()}@belajaryuk.local`,
        role: formRole,
        tingkat_kelas: resolvedKelas,
        rombel_id: resolvedRombelId,
        rombel_nama: resolvedRombelNama,
        avatar_url:
          formRole === 'GURU'
            ? `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(formNama.trim())}`
            : `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(formNama.trim())}`,
        streak_hari: 1,
        total_bintang: formRole === 'SISWA' ? 15 : 0,
        aktif: true,
      };

      if (formPassword.trim()) {
        localStorage.setItem(`belajaryuk_pwd_${newId}`, formPassword.trim());
      }

      all.push(newU);
      localDB.saveProfiles(all);
      onShowToast(`Akun ${newU.nama} berhasil didaftarkan ke Kelas ${resolvedKelas || '-'}!`, 'success');
    }

    setIsModalOpen(false);
    loadData();
  };

  const handleBulkImportCSV = () => {
    if (!csvText.trim()) return;
    const lines = csvText.trim().split('\n');
    const all = localDB.getProfiles();
    const schoolName =
      currentUser?.school_nama ||
      localDB.getSchools().find((s) => s.id === targetSchoolId)?.nama ||
      'Sekolah';
    let imported = 0;

    lines.forEach((line) => {
      const parts = line.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''));
      if (parts.length >= 2) {
        const [nis, nama, kelasStr, rombelNama] = parts;
        if (
          nis &&
          nama &&
          !all.some(
            (p) =>
              p.nis_nip.toLowerCase() === nis.toLowerCase() &&
              (p.school_id || 'sch-sdn01') === targetSchoolId
          )
        ) {
          const kls = parseInt(kelasStr, 10) || 1;
          const rmb =
            schoolRombels.find((r) => rombelNama && r.nama.toLowerCase().includes(rombelNama.toLowerCase())) ||
            schoolRombels.find((r) => r.tingkat_kelas === kls) ||
            schoolRombels[0];
          const newId = `usr-siswa-${Date.now()}-${imported}`;
          all.push({
            id: newId,
            school_id: targetSchoolId,
            school_nama: schoolName,
            nama,
            nis_nip: nis,
            email: `${nis}@belajaryuk.local`,
            role: 'SISWA',
            tingkat_kelas: rmb?.tingkat_kelas || kls,
            rombel_id: rmb?.id,
            rombel_nama: rmb?.nama,
            avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(nama)}`,
            streak_hari: 1,
            total_bintang: 15,
            aktif: true,
          });
          imported++;
        }
      }
    });

    localDB.saveProfiles(all);
    loadData();
    setIsImportModalOpen(false);
    setCsvText('');
    onShowToast(`Berhasil mengimpor ${imported} akun siswa!`, 'success');
  };

  const rombelMap = new Map(schoolRombels.map((r) => [r.id, r]));
  const getEffectiveGrade = (p: UserProfile): number | undefined => {
    if (p.rombel_id && rombelMap.has(p.rombel_id)) {
      return rombelMap.get(p.rombel_id)!.tingkat_kelas;
    }
    return p.tingkat_kelas;
  };

  const filteredProfiles = profiles.filter((p) => {
    const matchRole = roleFilter === 'ALL' || p.role === roleFilter;
    const effectiveGrade = getEffectiveGrade(p);
    const matchClass =
      classFilter === 'ALL' || (effectiveGrade !== undefined && String(effectiveGrade) === classFilter);
    const matchSearch =
      p.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.nis_nip.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase());
    return matchRole && matchClass && matchSearch;
  });

  const handleExportCSV = () => {
    if (filteredProfiles.length === 0) {
      onShowToast('Tidak ada data pengguna untuk diekspor.', 'info');
      return;
    }
    const headers = ['ID', 'Nama Lengkap', 'NIS / NIP', 'Email', 'Role', 'Tingkat Kelas', 'Rombel', 'Total Bintang', 'Status Aktif'];
    const rows = filteredProfiles.map((p) => [
      `"${p.id}"`,
      `"${p.nama.replace(/"/g, '""')}"`,
      `"${p.nis_nip}"`,
      `"${p.email}"`,
      `"${p.role}"`,
      `"${getEffectiveGrade(p) || '-'}"`,
      `"${(p.rombel_nama || '-').replace(/"/g, '""')}"`,
      `"${p.total_bintang || 0}"`,
      `"${p.aktif ? 'Aktif' : 'Nonaktif'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Data_Pengguna_BelajarYuk_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowToast('Data akun berhasil diekspor ke CSV/Excel!', 'success');
  };

  const rombelsForSelectedGrade = schoolRombels.filter((r) => r.tingkat_kelas === formKelas);

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Role Filter */}
            <div className="flex rounded-2xl bg-white border border-slate-200 p-1">
              <button
                onClick={() => setRoleFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  roleFilter === 'ALL' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Semua ({profiles.length})
              </button>
              <button
                onClick={() => setRoleFilter('ADMIN')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  roleFilter === 'ADMIN' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Admin ({profiles.filter((p) => p.role === 'ADMIN').length})
              </button>
              <button
                onClick={() => setRoleFilter('GURU')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  roleFilter === 'GURU' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Guru ({profiles.filter((p) => p.role === 'GURU').length})
              </button>
              <button
                onClick={() => setRoleFilter('SISWA')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  roleFilter === 'SISWA' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Siswa ({profiles.filter((p) => p.role === 'SISWA').length})
              </button>
            </div>

            {/* Class Filter (Kelas 1-6) */}
            <div className="flex rounded-2xl bg-white border border-slate-200 p-1 overflow-x-auto">
              <button
                onClick={() => handleSelectClassFilter('ALL')}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition ${
                  classFilter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Semua Kelas
              </button>
              {(['1', '2', '3', '4', '5', '6'] as const).map((k) => {
                const countInGrade = profiles.filter((p) => {
                  const grade = getEffectiveGrade(p);
                  if (grade !== Number(k)) return false;
                  if (roleFilter === 'GURU') return p.role === 'GURU';
                  if (roleFilter === 'ADMIN') return false;
                  return p.role === 'SISWA';
                }).length;
                return (
                  <button
                    key={k}
                    onClick={() => handleSelectClassFilter(k)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold transition ${
                      classFilter === k ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Kls {k} ({countInGrade})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, NIS, atau email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs sm:text-sm transition flex items-center gap-1.5"
            title="Ekspor seluruh daftar pengguna yang terfilter ke format CSV / Excel"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Ekspor CSV</span>
          </button>
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-600" />
            <span>Import CSV</span>
          </button>
          <button
            onClick={handleOpenCreate}
            className="px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition flex items-center gap-1.5 shadow-md shadow-blue-500/20"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Akun Baru</span>
          </button>
        </div>
      </div>

      {/* Profiles Table */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase tracking-wider font-extrabold">
              <tr>
                <th className="px-5 py-4">Nama Lengkap</th>
                <th className="px-5 py-4">NIS / NIP</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Tingkat & Rombel</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400 font-medium">
                    Belum ada pengguna yang cocok dengan filter kelas atau pencarian ini.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p) => {
                  const effectiveGrade = getEffectiveGrade(p);
                  const matchedRombel = p.rombel_id ? rombelMap.get(p.rombel_id) : undefined;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'}
                            alt={p.nama}
                            className="w-8 h-8 rounded-xl object-cover bg-slate-100"
                          />
                          <div>
                            <div className="font-bold text-slate-800">{p.nama}</div>
                            <div className="text-[11px] text-slate-400">{p.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-mono font-bold text-slate-700">{p.nis_nip}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full font-extrabold text-[10px] ${
                            p.role === 'ADMIN'
                              ? 'bg-purple-100 text-purple-700'
                              : p.role === 'GURU'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {p.role}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-600">
                        {p.role === 'ADMIN' ? (
                          'Administrator Sekolah'
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {effectiveGrade && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-black">
                                Kls {effectiveGrade}
                              </span>
                            )}
                            <span>{matchedRombel?.nama || p.rombel_nama || (effectiveGrade ? `Kelas ${effectiveGrade}` : '-')}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          onClick={() => handleToggleAktif(p.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                            p.aktif
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {p.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenResetPassword(p)}
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition"
                            title="Reset Kata Sandi"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition"
                            title="Edit Profil"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {p.role !== 'ADMIN' && (
                            <button
                              onClick={() => setDeleteTargetUser(p)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition"
                              title="Hapus Akun"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Create/Edit Account */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-800">
                {editingUser ? 'Edit Data Pengguna' : 'Tambah Akun Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Peran (Role)</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as Role)}
                  disabled={Boolean(editingUser)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="SISWA">Siswa (Sekolah Dasar)</option>
                  <option value="GURU">Guru Pendidik</option>
                  <option value="ADMIN">Administrator Sekolah</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Contoh: Budi Santoso / Ibu Siti Rahma, S.Pd."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {formRole === 'SISWA' ? 'NIS (Nomor Induk Siswa) *' : 'NIP / ID Guru *'}
                </label>
                <input
                  type="text"
                  required
                  value={formNisNip}
                  onChange={(e) => setFormNisNip(e.target.value)}
                  placeholder={formRole === 'SISWA' ? '1001' : 'GURU101'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                />
              </div>

              {formRole !== 'ADMIN' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Tingkat Kelas</label>
                    <select
                      value={formKelas}
                      onChange={(e) => handleFormKelasChange(parseInt(e.target.value, 10))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                    >
                      {[1, 2, 3, 4, 5, 6].map((k) => (
                        <option key={k} value={k}>
                          Kelas {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {formRole === 'GURU' ? 'Rombel Diampu' : 'Rombel Kelas'}
                    </label>
                    <select
                      value={formRombelId}
                      onChange={(e) => handleFormRombelChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                    >
                      {rombelsForSelectedGrade.length > 0 ? (
                        rombelsForSelectedGrade.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nama}
                          </option>
                        ))
                      ) : (
                        <option value="">(Otomatis Kelas {formKelas})</option>
                      )}
                      {schoolRombels.filter((r) => r.tingkat_kelas !== formKelas).length > 0 && (
                        <optgroup label="Rombel Kelas Lain">
                          {schoolRombels
                            .filter((r) => r.tingkat_kelas !== formKelas)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                Kls {r.tingkat_kelas} - {r.nama}
                              </option>
                            ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </div>
              )}

              {formRole !== 'SISWA' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Aktif *</label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="nama@belajaryuk.id"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              )}

              {!editingUser && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kata Sandi Awal
                  </label>
                  <input
                    type="text"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Minimal 4 karakter"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Bawaan untuk siswa: nama depan kecil + 123 (contoh: budi123)
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-xs text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Akun</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import CSV Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-800">
                Impor Data Siswa Sekaligus (CSV)
              </h3>
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-full text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Format per baris: <code className="bg-slate-100 px-1 py-0.5 rounded">NIS, Nama Siswa, Tingkat Kelas (1-6), Nama Rombel</code>
            </p>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`1003, Rian Pratama, 1, 1A (Ceria)\n1004, Maya Putri, 1, 1A (Ceria)\n3003, Dimas Anggara, 3, 3A (Kreatif)`}
              className="w-full p-3 rounded-2xl border border-slate-200 text-xs font-mono leading-relaxed"
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-xs text-slate-600"
              >
                Batal
              </button>
              <button
                onClick={handleBulkImportCSV}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Impor Semua Siswa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reset Password */}
      {resetTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="font-extrabold text-base text-slate-900">Reset Kata Sandi</h3>
            <p className="text-xs text-slate-500">
              Masukkan kata sandi baru untuk <strong>{resetTargetUser.nama}</strong> ({resetTargetUser.nis_nip}).
            </p>
            <form onSubmit={handleConfirmResetPassword} className="space-y-4">
              <input
                type="text"
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                placeholder="Minimal 4 karakter"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTargetUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                >
                  Simpan Sandi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete User Confirmation */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="font-extrabold text-base text-slate-900">Hapus Akun Pengguna?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus akun <strong>{deleteTargetUser.nama}</strong> ({deleteTargetUser.nis_nip}) secara permanen?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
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
