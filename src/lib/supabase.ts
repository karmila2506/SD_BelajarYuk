import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  UserProfile,
  Rombel,
  MataPelajaran,
  MateriPembelajaran,
  Tugas,
  Pengumpulan,
  Pengumuman,
  Notifikasi,
  PesanChat,
  Lencana,
  School,
  AuditLog,
  Role,
} from '../types';
import {
  INITIAL_PROFILES,
  INITIAL_ROMBEL,
  INITIAL_MAPEL,
  INITIAL_MATERI,
  INITIAL_TUGAS,
  INITIAL_PENGUMPULAN,
  INITIAL_PENGUMUMAN,
  INITIAL_NOTIFIKASI,
  INITIAL_CHAT,
  INITIAL_LENCANA,
  INITIAL_SCHOOLS,
  INITIAL_AUDIT_LOGS,
} from './mockData';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isLiveSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl !== 'https://your-project.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

export const supabase: SupabaseClient | null = isLiveSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// ==============================================================================
// LOCAL STORAGE REACTIVE STORE (HYBRID SYSTEM & MULTI-TAB REALTIME SYNC)
// ==============================================================================

type RealtimeCallback = (payload: { event: string; table: string; new: any; old: any }) => void;

class RealtimeHub {
  private listeners: Map<string, Set<RealtimeCallback>> = new Map();

  subscribe(table: string, callback: RealtimeCallback): () => void {
    if (!this.listeners.has(table)) {
      this.listeners.set(table, new Set());
    }
    this.listeners.get(table)!.add(callback);
    return () => {
      this.listeners.get(table)?.delete(callback);
    };
  }

  notify(table: string, event: 'INSERT' | 'UPDATE' | 'DELETE', newRecord: any, oldRecord: any = null) {
    const tableListeners = this.listeners.get(table);
    if (tableListeners) {
      tableListeners.forEach((cb) => cb({ event, table, new: newRecord, old: oldRecord }));
    }
    const allListeners = this.listeners.get('*');
    if (allListeners) {
      allListeners.forEach((cb) => cb({ event, table, new: newRecord, old: oldRecord }));
    }
  }
}

export const realtimeHub = new RealtimeHub();

// Cross-tab real-time event listener
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.startsWith('belajaryuk_')) {
      const table = e.key.replace('belajaryuk_', '');
      let parsed = null;
      try {
        parsed = e.newValue ? JSON.parse(e.newValue) : null;
      } catch {
        parsed = null;
      }
      realtimeHub.notify(table, 'UPDATE', parsed);
    }
  });
}

// Current dataset version: multi-tenant schools with synced grade levels (1-6), rombels, teachers, and students
const CURRENT_DATASET_VERSION = 'v10_synced_grades_and_students';

const SEED_PROFILE_IDS = new Set(INITIAL_PROFILES.map((p) => p.id));
const SEED_SCHOOL_IDS = new Set(INITIAL_SCHOOLS.map((s) => s.id));
const SEED_ROMBEL_IDS = new Set(INITIAL_ROMBEL.map((r) => r.id));
const SEED_MATERI_IDS = new Set(INITIAL_MATERI.map((m) => m.id));
const SEED_TUGAS_IDS = new Set(INITIAL_TUGAS.map((t) => t.id));
const SEED_PENGUMPULAN_IDS = new Set(INITIAL_PENGUMPULAN.map((p) => p.id));

function syncProfilesAndRombelsRaw(
  rawProfiles: UserProfile[],
  rawRombels: Rombel[],
  rawSchools: School[]
): { profiles: UserProfile[]; rombels: Rombel[] } {
  const schoolMap = new Map(rawSchools.map((s) => [s.id, s]));
  const rombelMap = new Map(rawRombels.map((r) => [r.id, r]));

  // 1. Sync each profile's tingkat_kelas, rombel_id, rombel_nama, and school_nama with their Rombel & School
  const syncedProfiles = rawProfiles.map((p) => {
    const pSchoolId = p.school_id || 'sch-sdn01';
    const sc = schoolMap.get(pSchoolId);
    let next = {
      ...p,
      school_id: p.role === 'SUPER_ADMIN' ? p.school_id : pSchoolId,
      school_nama: sc ? sc.nama : p.school_nama,
    };

    if (p.role === 'SISWA' || p.role === 'GURU') {
      let matchedRombel = next.rombel_id ? rombelMap.get(next.rombel_id) : undefined;
      // Ensure matchedRombel belongs to the same school
      if (matchedRombel && (matchedRombel.school_id || 'sch-sdn01') !== pSchoolId) {
        matchedRombel = undefined;
      }
      // Fallback: match by tingkat_kelas within the same school
      if (!matchedRombel && next.tingkat_kelas) {
        matchedRombel = rawRombels.find(
          (r) => (r.school_id || 'sch-sdn01') === pSchoolId && r.tingkat_kelas === next.tingkat_kelas
        );
      }
      if (matchedRombel) {
        next = {
          ...next,
          rombel_id: matchedRombel.id,
          rombel_nama: matchedRombel.nama,
          tingkat_kelas: matchedRombel.tingkat_kelas,
        };
      }
    }
    return next;
  });

  // 2. Sync each rombel's total_siswa and wali_kelas_nama from syncedProfiles
  const profileMap = new Map(syncedProfiles.map((p) => [p.id, p]));
  const syncedRombels = rawRombels.map((r) => {
    const rSchoolId = r.school_id || 'sch-sdn01';
    const studentCount = syncedProfiles.filter(
      (p) =>
        p.role === 'SISWA' &&
        (p.school_id || 'sch-sdn01') === rSchoolId &&
        p.rombel_id === r.id
    ).length;
    const wali = r.wali_kelas_id ? profileMap.get(r.wali_kelas_id) : undefined;
    return {
      ...r,
      school_id: rSchoolId,
      total_siswa: studentCount,
      wali_kelas_nama: wali ? wali.nama : r.wali_kelas_nama,
    };
  });

  return { profiles: syncedProfiles, rombels: syncedRombels };
}

function mergeById<T extends { id: string }>(seeds: T[], existingRaw: string | null, seedIds: Set<string>): T[] {
  let custom: T[] = [];
  try {
    const parsed = existingRaw ? JSON.parse(existingRaw) : [];
    if (Array.isArray(parsed)) {
      custom = parsed.filter((item: T) => item && item.id && !seedIds.has(item.id));
    }
  } catch {
    custom = [];
  }
  return [...seeds, ...custom];
}

function checkAndAutoMigrateData() {
  try {
    const existingVersion = localStorage.getItem('belajaryuk_dataset_version');
    const existingProfilesRaw = localStorage.getItem('belajaryuk_profiles');
    const existingProfiles = existingProfilesRaw ? JSON.parse(existingProfilesRaw) : [];

    // Migrate if version doesn't match or profiles array is incomplete
    if (existingVersion !== CURRENT_DATASET_VERSION || !Array.isArray(existingProfiles) || existingProfiles.length < 90) {
      const mergedSchools = mergeById(INITIAL_SCHOOLS, localStorage.getItem('belajaryuk_schools'), SEED_SCHOOL_IDS);
      const mergedRombels = mergeById(INITIAL_ROMBEL, localStorage.getItem('belajaryuk_rombel'), SEED_ROMBEL_IDS);
      const mergedProfiles = mergeById(INITIAL_PROFILES, existingProfilesRaw, SEED_PROFILE_IDS);
      const mergedMateri = mergeById(INITIAL_MATERI, localStorage.getItem('belajaryuk_materi'), SEED_MATERI_IDS);
      const mergedTugas = mergeById(INITIAL_TUGAS, localStorage.getItem('belajaryuk_tugas'), SEED_TUGAS_IDS);
      const mergedPengumpulan = mergeById(
        INITIAL_PENGUMPULAN,
        localStorage.getItem('belajaryuk_pengumpulan'),
        SEED_PENGUMPULAN_IDS
      );

      const { profiles: syncedProfiles, rombels: syncedRombels } = syncProfilesAndRombelsRaw(
        mergedProfiles,
        mergedRombels,
        mergedSchools
      );

      localStorage.setItem('belajaryuk_schools', JSON.stringify(mergedSchools));
      localStorage.setItem('belajaryuk_audit_logs', JSON.stringify(INITIAL_AUDIT_LOGS));
      localStorage.setItem('belajaryuk_profiles', JSON.stringify(syncedProfiles));
      localStorage.setItem('belajaryuk_rombel', JSON.stringify(syncedRombels));
      localStorage.setItem('belajaryuk_mapel', JSON.stringify(INITIAL_MAPEL));
      localStorage.setItem('belajaryuk_materi', JSON.stringify(mergedMateri));
      localStorage.setItem('belajaryuk_tugas', JSON.stringify(mergedTugas));
      localStorage.setItem('belajaryuk_pengumpulan', JSON.stringify(mergedPengumpulan));
      localStorage.setItem('belajaryuk_pengumuman', JSON.stringify(INITIAL_PENGUMUMAN));
      localStorage.setItem('belajaryuk_notifikasi', JSON.stringify(INITIAL_NOTIFIKASI));
      localStorage.setItem('belajaryuk_chat', JSON.stringify(INITIAL_CHAT));
      localStorage.setItem('belajaryuk_lencana', JSON.stringify(INITIAL_LENCANA));
      localStorage.setItem('belajaryuk_dataset_version', CURRENT_DATASET_VERSION);
    }
  } catch (err) {
    console.warn('Auto migration error:', err);
  }
}

// Execute migration check on module initialization
checkAndAutoMigrateData();

function loadStorage<T>(key: string, initial: T): T {
  try {
    const item = localStorage.getItem(`belajaryuk_${key}`);
    return item ? JSON.parse(item) : initial;
  } catch (e) {
    console.warn(`Error reading localStorage for ${key}`, e);
    return initial;
  }
}

function saveStorage<T>(key: string, data: T): void {
  try {
    localStorage.setItem(`belajaryuk_${key}`, JSON.stringify(data));
  } catch (e) {
    console.warn(`Error writing localStorage for ${key}`, e);
  }
}

export const localDB = {
  getProfiles(): UserProfile[] {
    return loadStorage<UserProfile[]>('profiles', INITIAL_PROFILES);
  },
  saveProfiles(data: UserProfile[]) {
    const rombels = loadStorage<Rombel[]>('rombel', INITIAL_ROMBEL);
    const schools = loadStorage<School[]>('schools', INITIAL_SCHOOLS);
    const { profiles: syncedProfiles, rombels: syncedRombels } = syncProfilesAndRombelsRaw(data, rombels, schools);
    saveStorage('profiles', syncedProfiles);
    saveStorage('rombel', syncedRombels);
    realtimeHub.notify('profiles', 'UPDATE', syncedProfiles);
    realtimeHub.notify('rombel', 'UPDATE', syncedRombels);
  },

  getRombel(): Rombel[] {
    return loadStorage<Rombel[]>('rombel', INITIAL_ROMBEL);
  },
  saveRombel(data: Rombel[]) {
    const profiles = loadStorage<UserProfile[]>('profiles', INITIAL_PROFILES);
    const schools = loadStorage<School[]>('schools', INITIAL_SCHOOLS);
    const { profiles: syncedProfiles, rombels: syncedRombels } = syncProfilesAndRombelsRaw(profiles, data, schools);
    saveStorage('rombel', syncedRombels);
    saveStorage('profiles', syncedProfiles);
    realtimeHub.notify('rombel', 'UPDATE', syncedRombels);
    realtimeHub.notify('profiles', 'UPDATE', syncedProfiles);
  },

  getMapel(): MataPelajaran[] {
    return loadStorage<MataPelajaran[]>('mapel', INITIAL_MAPEL);
  },
  saveMapel(data: MataPelajaran[]) {
    saveStorage('mapel', data);
    realtimeHub.notify('mapel', 'UPDATE', data);
  },

  getMateri(): MateriPembelajaran[] {
    return loadStorage<MateriPembelajaran[]>('materi', INITIAL_MATERI);
  },
  saveMateri(data: MateriPembelajaran[]) {
    saveStorage('materi', data);
    realtimeHub.notify('materi', 'UPDATE', data);
  },

  getTugas(): Tugas[] {
    return loadStorage<Tugas[]>('tugas', INITIAL_TUGAS);
  },
  saveTugas(data: Tugas[]) {
    saveStorage('tugas', data);
    realtimeHub.notify('tugas', 'UPDATE', data);
  },

  getPengumpulan(): Pengumpulan[] {
    return loadStorage<Pengumpulan[]>('pengumpulan', INITIAL_PENGUMPULAN);
  },
  savePengumpulan(data: Pengumpulan[]) {
    saveStorage('pengumpulan', data);
    realtimeHub.notify('pengumpulan', 'UPDATE', data);
  },

  getPengumuman(): Pengumuman[] {
    return loadStorage<Pengumuman[]>('pengumuman', INITIAL_PENGUMUMAN);
  },
  savePengumuman(data: Pengumuman[]) {
    saveStorage('pengumuman', data);
    realtimeHub.notify('pengumuman', 'UPDATE', data);
  },

  getNotifikasi(): Notifikasi[] {
    return loadStorage<Notifikasi[]>('notifikasi', INITIAL_NOTIFIKASI);
  },
  saveNotifikasi(data: Notifikasi[]) {
    saveStorage('notifikasi', data);
    realtimeHub.notify('notifikasi', 'UPDATE', data);
  },

  getChat(rombelId: string): PesanChat[] {
    const all = loadStorage<PesanChat[]>('chat', INITIAL_CHAT);
    return all.filter((c) => c.rombel_id === rombelId);
  },
  sendChat(rombelId: string, message: PesanChat) {
    const all = loadStorage<PesanChat[]>('chat', INITIAL_CHAT);
    const updated = [...all, message];
    saveStorage('chat', updated);
    realtimeHub.notify('chat_kelas', 'INSERT', message);
  },
  deleteChat(chatId: string) {
    const all = loadStorage<PesanChat[]>('chat', INITIAL_CHAT);
    const updated = all.map((c) => (c.id === chatId ? { ...c, is_deleted: true } : c));
    saveStorage('chat', updated);
    realtimeHub.notify('chat_kelas', 'UPDATE', { id: chatId, is_deleted: true });
  },

  getLencana(): Lencana[] {
    return loadStorage<Lencana[]>('lencana', INITIAL_LENCANA);
  },

  // ============================================================================
  // MULTI-TENANT SEKOLAH (SUPER ADMIN & ADMIN SEKOLAH)
  // ============================================================================
  getSchools(): School[] {
    return loadStorage<School[]>('schools', INITIAL_SCHOOLS);
  },
  saveSchools(data: School[]) {
    saveStorage('schools', data);
    realtimeHub.notify('schools', 'UPDATE', data);
  },
  provisionMissingGradesForSchool(
    schoolId: string,
    schoolName?: string,
    tahunAjaran = '2024/2025'
  ): { addedRombels: number; addedTeachers: number; addedStudents: number } {
    const schools = this.getSchools();
    const sc = schools.find((s) => s.id === schoolId);
    const resolvedSchoolName = schoolName || sc?.nama || 'Sekolah Dasar';
    const currentRombels = this.getRombel();
    const currentProfiles = this.getProfiles();

    const rombelNames = ['1A (Ceria)', '2A (Hebat)', '3A (Kreatif)', '4A (Pintar)', '5A (Mandiri)', '6A (Unggul)'];
    const starterTeacherNames = [
      'Ibu Sari Kartika, S.Pd.',
      'Pak Budi Santosa, S.Pd.',
      'Ibu Dewi Lestari, S.Pd.',
      'Pak Andi Wijaya, S.Pd.',
      'Ibu Rina Amelia, S.Pd.',
      'Pak Hendro Pratama, M.Pd.',
    ];
    const starterStudentNames: string[][] = [
      ['Anisa Putri', 'Bagas Pratama', 'Cinta Kirana'],
      ['Daffa Maulana', 'Elsa Rahmawati', 'Fajar Nugraha'],
      ['Gita Permata', 'Hafiz Ramadhan', 'Intan Safira'],
      ['Joko Susilo', 'Keysha Azzahra', 'Luthfi Hakim'],
      ['Maya Anggraini', 'Naufal Akbar', 'Olivia Maharani'],
      ['Putra Mahendra', 'Qisya Nurul', 'Raka Aditya'],
    ];

    const newRombels = [...currentRombels];
    const newProfiles = [...currentProfiles];
    let addedRombels = 0;
    let addedTeachers = 0;
    let addedStudents = 0;
    const ts = Date.now();
    const slug = schoolId.replace(/[^a-z0-9]/gi, '').slice(-6);

    for (let kelas = 1; kelas <= 6; kelas++) {
      let rombel = newRombels.find(
        (r) => (r.school_id || 'sch-sdn01') === schoolId && r.tingkat_kelas === kelas
      );

      let teacher = newProfiles.find(
        (p) =>
          p.role === 'GURU' &&
          (p.school_id || 'sch-sdn01') === schoolId &&
          (p.tingkat_kelas === kelas || (rombel && p.rombel_id === rombel.id))
      );

      if (!rombel) {
        const rombelId = `rmb-${slug}-${kelas}a-${ts}`;
        const fase = kelas <= 2 ? 'Fase A' : kelas <= 4 ? 'Fase B' : 'Fase C';
        const rNama = rombelNames[kelas - 1];
        if (!teacher) {
          const teacherId = `usr-guru-${slug}-${kelas}-${ts}`;
          const nip = `G${slug.toUpperCase().slice(0, 3)}${kelas}01`;
          teacher = {
            id: teacherId,
            school_id: schoolId,
            school_nama: resolvedSchoolName,
            nama: starterTeacherNames[kelas - 1],
            nis_nip: nip,
            email: `guru.kls${kelas}.${slug}@belajaryuk.id`,
            role: 'GURU',
            tingkat_kelas: kelas,
            rombel_id: rombelId,
            rombel_nama: rNama,
            avatar_url: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(`${schoolId}-guru-${kelas}`)}`,
            streak_hari: 5,
            total_bintang: 0,
            aktif: true,
          };
          newProfiles.push(teacher);
          addedTeachers++;
        }

        rombel = {
          id: rombelId,
          school_id: schoolId,
          nama: rNama,
          tingkat_kelas: kelas,
          fase,
          tahun_ajaran: tahunAjaran,
          wali_kelas_id: teacher.id,
          wali_kelas_nama: teacher.nama,
          total_siswa: 0,
        };
        newRombels.push(rombel);
        addedRombels++;
      }

      // Check existing students in this grade/rombel
      const existingStudents = newProfiles.filter(
        (p) =>
          p.role === 'SISWA' &&
          (p.school_id || 'sch-sdn01') === schoolId &&
          (p.rombel_id === rombel!.id || p.tingkat_kelas === kelas)
      );

      if (existingStudents.length === 0) {
        const names = starterStudentNames[kelas - 1];
        names.forEach((studentName, idx) => {
          const nis = `${slug.slice(-2)}${kelas}0${idx + 1}`;
          const uniqueNis = newProfiles.some(
            (p) => (p.school_id || 'sch-sdn01') === schoolId && p.nis_nip === nis
          )
            ? `${kelas}${Math.floor(100 + Math.random() * 899)}${idx}`
            : nis;
          newProfiles.push({
            id: `usr-siswa-${slug}-${kelas}-${idx + 1}-${ts}`,
            school_id: schoolId,
            school_nama: resolvedSchoolName,
            nama: studentName,
            nis_nip: uniqueNis,
            email: `${uniqueNis}@siswa.${slug}.belajaryuk.id`,
            role: 'SISWA',
            tingkat_kelas: rombel!.tingkat_kelas,
            rombel_id: rombel!.id,
            rombel_nama: rombel!.nama,
            avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(`${schoolId}-${studentName}`)}`,
            bg_theme: ['ocean', 'candy', 'nature'][idx % 3],
            bio: `Siswa Kelas ${rombel!.tingkat_kelas} di ${resolvedSchoolName}`,
            streak_hari: 3 + idx,
            total_bintang: 20 + idx * 5,
            aktif: true,
          });
          addedStudents++;
        });
      }
    }

    const { profiles: syncedProfiles, rombels: syncedRombels } = syncProfilesAndRombelsRaw(
      newProfiles,
      newRombels,
      schools
    );
    saveStorage('rombel', syncedRombels);
    saveStorage('profiles', syncedProfiles);
    realtimeHub.notify('rombel', 'UPDATE', syncedRombels);
    realtimeHub.notify('profiles', 'UPDATE', syncedProfiles);

    return { addedRombels, addedTeachers, addedStudents };
  },
  createSchool(
    schoolData: Omit<School, 'id' | 'created_at'>,
    options: { autoProvisionStarterData?: boolean } = { autoProvisionStarterData: true }
  ): School {
    const schools = this.getSchools();
    const newSchool: School = {
      ...schoolData,
      id: `sch-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    const updated = [newSchool, ...schools];
    this.saveSchools(updated);

    if (options.autoProvisionStarterData !== false) {
      this.provisionMissingGradesForSchool(
        newSchool.id,
        newSchool.nama,
        newSchool.tahun_ajaran_aktif || '2024/2025'
      );
    }

    this.addAuditLog({
      school_id: newSchool.id,
      school_nama: newSchool.nama,
      user_id: 'usr-superadmin-1',
      user_nama: 'Super Admin',
      user_role: 'SUPER_ADMIN',
      aksi: 'TAMBAH_SEKOLAH',
      deskripsi: `Mendaftarkan sekolah baru: ${newSchool.nama} (NPSN: ${newSchool.npsn}).`,
    });
    return newSchool;
  },
  updateSchool(id: string, updates: Partial<School>): School | null {
    const schools = this.getSchools();
    const target = schools.find((s) => s.id === id);
    if (!target) return null;
    const updatedSchool = { ...target, ...updates };
    const updated = schools.map((s) => (s.id === id ? updatedSchool : s));
    this.saveSchools(updated);
    this.addAuditLog({
      school_id: id,
      school_nama: updatedSchool.nama,
      user_id: 'usr-superadmin-1',
      user_nama: 'Super Admin',
      user_role: 'SUPER_ADMIN',
      aksi: 'UPDATE_SEKOLAH',
      deskripsi: `Memperbarui data dan lisensi sekolah: ${updatedSchool.nama}.`,
    });
    return updatedSchool;
  },
  deleteSchool(id: string): boolean {
    const schools = this.getSchools();
    const target = schools.find((s) => s.id === id);
    if (!target) return false;
    const updated = schools.filter((s) => s.id !== id);
    this.saveSchools(updated);
    this.addAuditLog({
      school_id: id,
      school_nama: target.nama,
      user_id: 'usr-superadmin-1',
      user_nama: 'Super Admin',
      user_role: 'SUPER_ADMIN',
      aksi: 'HAPUS_SEKOLAH',
      deskripsi: `Menghapus sekolah: ${target.nama}.`,
    });
    return true;
  },

  // ============================================================================
  // AUDIT LOGS PLATFORM
  // ============================================================================
  getAuditLogs(): AuditLog[] {
    return loadStorage<AuditLog[]>('audit_logs', INITIAL_AUDIT_LOGS);
  },
  addAuditLog(log: Omit<AuditLog, 'id' | 'created_at'>): AuditLog {
    const logs = this.getAuditLogs();
    const newLog: AuditLog = {
      ...log,
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      created_at: new Date().toISOString(),
    };
    const updated = [newLog, ...logs.slice(0, 199)]; // Simpan 200 log terbaru
    saveStorage('audit_logs', updated);
    realtimeHub.notify('audit_logs', 'INSERT', newLog);
    return newLog;
  },

  // ============================================================================
  // REGISTER NEW USER (SISWA, GURU, ADMIN) DENGAN INTEGRASI REALTIME
  // ============================================================================
  registerUser(
    userData: {
      nama: string;
      nis_nip: string;
      email: string;
      role: Role;
      school_id?: string;
      school_nama?: string;
      tingkat_kelas?: number;
      rombel_id?: string;
      rombel_nama?: string;
    },
    customPassword?: string
  ): { success: boolean; user?: UserProfile; error?: string } {
    const profiles = this.getProfiles();
    const cleanNisNip = userData.nis_nip.trim();
    const cleanEmail = userData.email.trim().toLowerCase();

    const targetSchoolId = userData.school_id || 'sch-sdn01';

    // Check duplicate NIS/NIP within the same school
    if (
      profiles.some(
        (p) =>
          p.nis_nip.toLowerCase() === cleanNisNip.toLowerCase() &&
          (p.school_id || 'sch-sdn01') === targetSchoolId
      )
    ) {
      return {
        success: false,
        error: `Nomor Induk (${cleanNisNip}) sudah terdaftar di sekolah ini. Gunakan nomor lain.`,
      };
    }

    // Check duplicate email
    if (cleanEmail && profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      return {
        success: false,
        error: `Email (${cleanEmail}) sudah digunakan oleh akun lain.`,
      };
    }

    const newId = `reg-${userData.role.toLowerCase()}-${Date.now()}`;
    const avatar =
      userData.role === 'SISWA'
        ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(userData.nama)}`
        : userData.role === 'GURU'
        ? `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(userData.nama)}`
        : `https://api.dicebear.com/7.x/personas/svg?seed=${encodeURIComponent(userData.nama)}`;

    const newProfile: UserProfile = {
      id: newId,
      school_id: userData.school_id || 'sch-sdn01',
      school_nama: userData.school_nama || 'SD Negeri 01 Merdeka Mandiri',
      nama: userData.nama.trim(),
      nis_nip: cleanNisNip,
      email: cleanEmail || `${cleanNisNip}@belajaryuk.local`,
      role: userData.role,
      tingkat_kelas: userData.tingkat_kelas,
      rombel_id: userData.rombel_id,
      rombel_nama: userData.rombel_nama,
      avatar_url: avatar,
      streak_hari: userData.role === 'SISWA' ? 1 : 10,
      total_bintang: userData.role === 'SISWA' ? 15 : 0,
      aktif: true,
      created_at: new Date().toISOString(),
    };

    // Save profile
    const updatedProfiles = [...profiles, newProfile];
    this.saveProfiles(updatedProfiles);

    // Save custom password in localStorage
    if (customPassword) {
      localStorage.setItem(`belajaryuk_pwd_${newId}`, customPassword.trim());
    }

    // Update Rombel if Siswa or Guru
    if (userData.role === 'SISWA' && userData.rombel_id) {
      const rombels = this.getRombel();
      const updatedRombels = rombels.map((r) => {
        if (r.id === userData.rombel_id) {
          return { ...r, total_siswa: (r.total_siswa || 0) + 1 };
        }
        return r;
      });
      this.saveRombel(updatedRombels);
    }

    // Send Welcome Notification
    const notifs = this.getNotifikasi();
    const welcomeNotif: Notifikasi = {
      id: `notif-welcome-${Date.now()}`,
      user_id: newId,
      judul: 'Selamat Datang di BelajarYuk SD Merdeka! 🎉',
      pesan: `Halo ${newProfile.nama}, akunmu telah aktif di ${newProfile.school_nama}. Mari mulai petualangan belajar yang menyenangkan!`,
      link: '/dashboard',
      tipe: 'pengumuman',
      dibaca: false,
      created_at: new Date().toISOString(),
    };
    this.saveNotifikasi([welcomeNotif, ...notifs]);

    // Audit log
    this.addAuditLog({
      school_id: newProfile.school_id,
      school_nama: newProfile.school_nama,
      user_id: newProfile.id,
      user_nama: newProfile.nama,
      user_role: newProfile.role,
      aksi: 'REGISTRASI_USER',
      deskripsi: `Mendaftarkan akun baru ${newProfile.nama} (${newProfile.role}) dengan NIS/NIP ${newProfile.nis_nip}.`,
    });

    return { success: true, user: newProfile };
  },

  // Update/Reset User Password
  updatePassword(userId: string, newPassword: string): { success: boolean; error?: string } {
    if (!newPassword || newPassword.trim().length < 4) {
      return { success: false, error: 'Kata sandi minimal 4 karakter.' };
    }
    localStorage.setItem(`belajaryuk_pwd_${userId}`, newPassword.trim());
    return { success: true };
  },

  // Reset to default seed
  resetToDefaults() {
    localStorage.removeItem('belajaryuk_schools');
    localStorage.removeItem('belajaryuk_audit_logs');
    localStorage.removeItem('belajaryuk_profiles');
    localStorage.removeItem('belajaryuk_rombel');
    localStorage.removeItem('belajaryuk_mapel');
    localStorage.removeItem('belajaryuk_materi');
    localStorage.removeItem('belajaryuk_tugas');
    localStorage.removeItem('belajaryuk_pengumpulan');
    localStorage.removeItem('belajaryuk_pengumuman');
    localStorage.removeItem('belajaryuk_notifikasi');
    localStorage.removeItem('belajaryuk_chat');
    localStorage.removeItem('belajaryuk_lencana');
    localStorage.removeItem('belajaryuk_dataset_version');
    localStorage.removeItem('belajaryuk_session_uid');
    window.location.reload();
  },
};
