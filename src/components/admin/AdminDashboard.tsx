import React, { useState, useEffect } from 'react';
import {
  Users,
  GraduationCap,
  School,
  BookOpen,
  FileCheck,
  Radio,
  Download,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Megaphone,
  Palette,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { localDB } from '../../lib/supabase';
import { Rombel, UserProfile, School as SchoolType } from '../../types';
import { getHeroBannerStyle } from '../../lib/themeHelper';
import { EditProfileModal } from '../common/EditProfileModal';
import { AccountManager } from './AccountManager';
import { RombelMapelManager } from './RombelMapelManager';
import { SchoolGradeRecap } from './SchoolGradeRecap';
import { AnnouncementManager } from '../teacher/AnnouncementManager';
import { useRealtimeSubscription } from '../../hooks/useRealtimeData';

interface AdminDashboardProps {
  onShowToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onShowToast }) => {
  const { user, onlineUsers } = useAuth();
  const [activeTab, setActiveTab] = useState<'akun' | 'rombel' | 'rekap' | 'pengumuman' | 'profil'>('akun');
  const [rombels, setRombels] = useState<Rombel[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [currentSchool, setCurrentSchool] = useState<SchoolType | null>(null);
  const [schoolForm, setSchoolForm] = useState({
    nama: '',
    npsn: '',
    kepala_sekolah: '',
    alamat: '',
    telepon: '',
    email: '',
    tahun_ajaran_aktif: '2024/2025',
    semester_aktif: 'Ganjil' as 'Ganjil' | 'Genap',
  });
  const [totalMateri, setTotalMateri] = useState(0);
  const [totalTugas, setTotalTugas] = useState(0);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<'ALL' | '1' | '2' | '3' | '4' | '5' | '6'>('ALL');
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const loadStats = () => {
    if (!user) return;
    const targetSchoolId = user.school_id || 'sch-sdn01';
    const allRombels = localDB
      .getRombel()
      .filter((r) => (r.school_id || 'sch-sdn01') === targetSchoolId)
      .sort((a, b) => a.tingkat_kelas - b.tingkat_kelas || a.nama.localeCompare(b.nama));
    setRombels(allRombels);

    const profs = localDB
      .getProfiles()
      .filter((p) => p.role !== 'SUPER_ADMIN' && (p.school_id || 'sch-sdn01') === targetSchoolId);
    setProfiles(profs);

    const schoolMateri = localDB.getMateri().filter((m) => (m.school_id || 'sch-sdn01') === targetSchoolId);
    const schoolTugas = localDB.getTugas().filter((t) => (t.school_id || 'sch-sdn01') === targetSchoolId);
    setTotalMateri(schoolMateri.length);
    setTotalTugas(schoolTugas.length);

    const schools = localDB.getSchools();
    const mySchool = schools.find((s) => s.id === targetSchoolId) || schools[0];
    if (mySchool) {
      setCurrentSchool(mySchool);
      setSchoolForm({
        nama: mySchool.nama,
        npsn: mySchool.npsn,
        kepala_sekolah: mySchool.kepala_sekolah || '',
        alamat: mySchool.alamat || '',
        telepon: mySchool.telepon || '',
        email: mySchool.email || '',
        tahun_ajaran_aktif: mySchool.tahun_ajaran_aktif,
        semester_aktif: mySchool.semester_aktif,
      });
    }
  };

  useEffect(() => {
    loadStats();
  }, [user]);

  useRealtimeSubscription({
    table: 'profiles',
    onChange: () => loadStats(),
  });
  useRealtimeSubscription({
    table: 'tugas',
    onChange: () => loadStats(),
  });
  useRealtimeSubscription({
    table: 'materi',
    onChange: () => loadStats(),
  });
  useRealtimeSubscription({
    table: 'rombel',
    onChange: () => loadStats(),
  });
  useRealtimeSubscription({
    table: 'pengumuman',
    onChange: () => loadStats(),
  });

  if (!user) return null;

  const targetSchoolId = user.school_id || 'sch-sdn01';
  const totalSiswa = profiles.filter((p) => p.role === 'SISWA').length;
  const totalGuru = profiles.filter((p) => p.role === 'GURU').length;
  const activeStudentsOnline = profiles.filter(
    (p) => p.role === 'SISWA' && onlineUsers.includes(p.id)
  );
  const banner = getHeroBannerStyle(user);

  const rombelGradeMap = new Map(rombels.map((r) => [r.id, r.tingkat_kelas]));
  const gradeSummary = [1, 2, 3, 4, 5, 6].map((kelas) => {
    const gradeRombels = rombels.filter((r) => r.tingkat_kelas === kelas);
    const gradeStudents = profiles.filter((p) => {
      if (p.role !== 'SISWA') return false;
      const effectiveKelas = p.tingkat_kelas || (p.rombel_id ? rombelGradeMap.get(p.rombel_id) : undefined);
      return effectiveKelas === kelas;
    });
    const gradeTeachers = profiles.filter((p) => {
      if (p.role !== 'GURU') return false;
      const effectiveKelas = p.tingkat_kelas || (p.rombel_id ? rombelGradeMap.get(p.rombel_id) : undefined);
      return effectiveKelas === kelas;
    });
    return {
      kelas,
      fase: kelas <= 2 ? 'Fase A' : kelas <= 4 ? 'Fase B' : 'Fase C',
      rombels: gradeRombels,
      students: gradeStudents,
      teachers: gradeTeachers,
    };
  });

  const hasEmptyGrade = gradeSummary.some((g) => g.rombels.length === 0 || g.students.length === 0);

  const handleProvisionMissingGrades = () => {
    const res = localDB.provisionMissingGradesForSchool(
      targetSchoolId,
      currentSchool?.nama || user.school_nama,
      currentSchool?.tahun_ajaran_aktif || '2024/2025'
    );
    loadStats();
    onShowToast(
      `Sinkronisasi selesai: +${res.addedRombels} rombel, +${res.addedTeachers} wali kelas, +${res.addedStudents} siswa ditambahkan!`,
      'success'
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* Admin Hero Banner */}
      <div
        style={banner.style}
        className={`${banner.className} flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all duration-300`}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold mb-3 border border-white/20">
            <ShieldCheck className="w-4 h-4 text-purple-300" />
            <span>Administrator Sekolah • {currentSchool?.nama || user.school_nama || 'Kurikulum Merdeka'}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-sm">
            Dashboard Manajemen BelajarYuk 👑
          </h1>
          <p className="text-white/90 text-xs sm:text-sm mt-1.5 leading-relaxed drop-shadow-sm">
            {user.bio || 'Pusat kendali akun guru dan siswa SD, struktur rombongan belajar, mata pelajaran, serta monitoring capaian nilai seluruh sekolah.'}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsEditProfileOpen(true)}
            className="px-4 py-3 rounded-2xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs sm:text-sm backdrop-blur-md transition flex items-center gap-2 border border-white/30 shadow-md"
            title="Ganti tema warna background atau unggah wallpaper foto profil kamu"
          >
            <Palette className="w-4 h-4 text-amber-300" />
            <span>Ganti Background</span>
          </button>
        </div>

        <div className="absolute right-0 top-0 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-2">
            <Users className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalSiswa}</div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Siswa SD</div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-2">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalGuru}</div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Guru Pendidik</div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mb-2">
            <School className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-slate-900">{rombels.length}</div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Rombel Kelas</div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {localDB.getMapel().filter((m) => !m.school_id || m.school_id === targetSchoolId).length}
          </div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Mata Pelajaran</div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-2">
            <FileCheck className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-slate-900">{totalTugas}</div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Tugas</div>
        </div>

        {/* Real-time Presence Indicator */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-2 relative">
            <Radio className="w-5 h-5" />
            <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
          </div>
          <div className="text-2xl font-black text-emerald-600">{activeStudentsOnline.length + 1}</div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Online Realtime</div>
        </div>
      </div>

      {/* Synced Grade Levels Overview (Kelas 1 - 6) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <School className="w-4 h-4 text-blue-600" />
              <span>Sebaran Siswa & Wali Kelas per Tingkatan (Kelas 1–6)</span>
            </h2>
            <p className="text-xs text-slate-500">
              Klik salah satu tingkatan kelas untuk menyaring daftar anak (siswa) dan wali kelasnya.
            </p>
          </div>
          {hasEmptyGrade && (
            <button
              type="button"
              onClick={handleProvisionMissingGrades}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs transition flex items-center gap-1.5 shadow-sm self-start sm:self-auto"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Lengkapi Rombel & Siswa Kelas Kosong</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {gradeSummary.map((g) => {
            const isSelected = selectedGradeFilter === String(g.kelas) && activeTab === 'akun';
            return (
              <button
                key={g.kelas}
                type="button"
                onClick={() => {
                  const nextVal = String(g.kelas) as '1' | '2' | '3' | '4' | '5' | '6';
                  setSelectedGradeFilter(isSelected ? 'ALL' : nextVal);
                  setActiveTab('akun');
                }}
                className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-500/20'
                    : g.students.length === 0
                    ? 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
                    : 'bg-slate-50/70 border-slate-200 hover:border-blue-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-slate-900">Kelas {g.kelas}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-blue-700 border border-blue-100">
                    {g.fase}
                  </span>
                </div>
                <div>
                  <div className="text-lg font-black text-blue-700">
                    {g.students.length}{' '}
                    <span className="text-[11px] font-bold text-slate-500">Anak</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-semibold truncate">
                    {g.rombels[0]?.nama || 'Belum ada rombel'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {g.teachers[0]?.nama || g.rombels[0]?.wali_kelas_nama || 'Belum ada wali'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2 sm:gap-6 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('akun')}
          className={`pb-3 font-extrabold text-xs sm:text-sm shrink-0 transition relative flex items-center gap-2 ${
            activeTab === 'akun' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Kelola Akun Guru & Siswa</span>
          {activeTab === 'akun' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('rombel')}
          className={`pb-3 font-extrabold text-xs sm:text-sm shrink-0 transition relative flex items-center gap-2 ${
            activeTab === 'rombel' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <School className="w-4 h-4" />
          <span>Rombel & Mapel</span>
          {activeTab === 'rombel' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('rekap')}
          className={`pb-3 font-extrabold text-xs sm:text-sm shrink-0 transition relative flex items-center gap-2 ${
            activeTab === 'rekap' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Download className="w-4 h-4" />
          <span>Rekap & Monitoring Nilai</span>
          {activeTab === 'rekap' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('pengumuman')}
          className={`pb-3 font-extrabold text-xs sm:text-sm shrink-0 transition relative flex items-center gap-2 ${
            activeTab === 'pengumuman' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Pengumuman Sekolah</span>
          {activeTab === 'pengumuman' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('profil')}
          className={`pb-3 font-extrabold text-xs sm:text-sm shrink-0 transition relative flex items-center gap-2 ${
            activeTab === 'profil' ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <School className="w-4 h-4 text-indigo-600" />
          <span>Profil Sekolah & Tahun Ajaran</span>
          {activeTab === 'profil' && (
            <span className="absolute bottom-0 left-0 right-0 h-1 bg-blue-600 rounded-full" />
          )}
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'akun' && (
        <AccountManager
          rombels={rombels}
          externalClassFilter={selectedGradeFilter}
          onClassFilterChange={setSelectedGradeFilter}
          onShowToast={onShowToast}
        />
      )}

      {activeTab === 'rombel' && (
        <RombelMapelManager onShowToast={onShowToast} />
      )}

      {activeTab === 'rekap' && (
        <SchoolGradeRecap onShowToast={onShowToast} />
      )}

      {activeTab === 'pengumuman' && (
        <AnnouncementManager rombels={rombels} onShowToast={onShowToast} />
      )}

      {activeTab === 'profil' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <h3 className="text-xl font-black text-slate-900">Identitas Sekolah & Tahun Ajaran</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola data resmi satuan pendidikan, nama kepala sekolah, dan konfigurasi semester Kurikulum Merdeka.
              </p>
            </div>

            {currentSchool && (
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-black uppercase border border-amber-200">
                  Paket: {currentSchool.paket_layanan.replace('_', ' ')}
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                  Lisensi Aktif s/d {currentSchool.masa_aktif_sampai}
                </span>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!currentSchool) return;
              localDB.updateSchool(currentSchool.id, schoolForm);
              localDB.addAuditLog({
                user_id: user.id,
                user_nama: user.nama,
                user_role: 'ADMIN',
                school_id: currentSchool.id,
                school_nama: schoolForm.nama,
                aksi: 'UPDATE_SCHOOL_PROFILE',
                deskripsi: `Admin ${user.nama} memperbarui profil sekolah ${schoolForm.nama} (Tahun Ajaran: ${schoolForm.tahun_ajaran_aktif} ${schoolForm.semester_aktif})`,
              });
              loadStats();
              onShowToast('Profil identitas sekolah dan tahun ajaran berhasil disimpan!', 'success');
            }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nama Satuan Pendidikan *
                </label>
                <input
                  type="text"
                  value={schoolForm.nama}
                  onChange={(e) => setSchoolForm({ ...schoolForm, nama: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nomor Pokok Sekolah Nasional (NPSN) *
                </label>
                <input
                  type="text"
                  value={schoolForm.npsn}
                  onChange={(e) => setSchoolForm({ ...schoolForm, npsn: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold font-mono focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Kepala Sekolah
                </label>
                <input
                  type="text"
                  value={schoolForm.kepala_sekolah}
                  onChange={(e) => setSchoolForm({ ...schoolForm, kepala_sekolah: e.target.value })}
                  placeholder="Nama Kepala Sekolah beserta gelar"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Alamat Sekolah
                </label>
                <input
                  type="text"
                  value={schoolForm.alamat}
                  onChange={(e) => setSchoolForm({ ...schoolForm, alamat: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nomor Telepon
                </label>
                <input
                  type="text"
                  value={schoolForm.telepon}
                  onChange={(e) => setSchoolForm({ ...schoolForm, telepon: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Email Resmi Sekolah
                </label>
                <input
                  type="email"
                  value={schoolForm.email}
                  onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-blue-900 uppercase tracking-wider mb-1">
                    Tahun Ajaran Aktif *
                  </label>
                  <input
                    type="text"
                    value={schoolForm.tahun_ajaran_aktif}
                    onChange={(e) => setSchoolForm({ ...schoolForm, tahun_ajaran_aktif: e.target.value })}
                    placeholder="2024/2025"
                    className="w-full px-4 py-2 rounded-xl bg-white border border-blue-300 text-sm font-bold text-blue-950 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-blue-900 uppercase tracking-wider mb-1">
                    Semester Aktif *
                  </label>
                  <select
                    value={schoolForm.semester_aktif}
                    onChange={(e) => setSchoolForm({ ...schoolForm, semester_aktif: e.target.value as any })}
                    className="w-full px-4 py-2 rounded-xl bg-white border border-blue-300 text-sm font-bold text-blue-950 focus:outline-none focus:border-blue-500"
                  >
                    <option value="Ganjil">Semester Ganjil (Gasal)</option>
                    <option value="Genap">Semester Genap</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="submit"
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition flex items-center gap-2"
              >
                <School className="w-4 h-4" />
                <span>Simpan Perubahan Profil Sekolah</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Database Reset Helper for Demo */}
      <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
        <span>BelajarYuk Kurikulum Merdeka • Terintegrasi Supabase & Gemini AI</span>
        <button
          onClick={() => setShowResetConfirm(true)}
          className="text-xs text-slate-500 hover:text-rose-600 flex items-center gap-1 font-semibold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Data ke Bawaan (Seed Asli)
        </button>
      </div>

      {/* Confirm Reset Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="font-extrabold text-base text-slate-900">Reset Data ke Bawaan?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Semua data akan dikembalikan ke data awal platform (lengkap dengan sekolah, admin, guru, rombel kelas 1–6, dan siswa-siswi).
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => localDB.resetToDefaults()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Ya, Reset Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile & Background Wallpaper Modal */}
      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        onShowToast={onShowToast}
      />
    </div>
  );
};
