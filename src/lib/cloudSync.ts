// ============================================================================
//  Cloud Sync — เชื่อม LIFF กับ Supabase (PostgreSQL Cloud Database)
// ============================================================================
//  หน้าที่:
//  - ส่ง progress ผู้เล่นไปบันทึกที่ Supabase (รองรับ 1600+ คนพร้อมกัน)
//  - ออก/ตรวจ certificate แบบ Atomic
//  - กู้ progress ตอนเปลี่ยนเครื่อง
//
//  ฟีเจอร์:
//  - Offline queue: ถ้าเน็ตหลุด เก็บใน localStorage รอส่งทีหลัง
//  - Auto retry: ถ้า request fail retry 2 ครั้ง (exponential backoff)
//  - Silent fail: ถ้า sync fail ไม่ขัดจังหวะ gameplay
// ============================================================================

import { supabase } from './supabase';

const QUEUE_KEY = 'hd_sync_queue';
const MAX_RETRIES = 2;

export interface SyncPayload {
  userIdHash: string;
  nickname: string;
  grade?: string;
  school?: string;
  totalXP: number;
  level: number;
  stagesCompleted: number[];
  badges: string[];
  // เหรียญ + ของในร้าน (booster + อุปกรณ์แต่งโปรไฟล์) — ต้องเก็บไว้กู้ตอนเปลี่ยนเครื่อง
  coins?: number;
  ownedItems?: string[];
  equippedTitle?: string;
  equippedFrame?: string;
  equippedTheme?: string;
  equippedAccessory?: string;
  equippedBackdrop?: string;
  equippedCertDeco?: string;
  hintTokens?: number;
  coinX2Remaining?: number;
  streakShields?: number;
  // streak / daily challenge / final exam / pre-post assessment
  streakDays?: number;
  lastPlayDate?: string;
  lastDailyDate?: string;
  dailyDoneCount?: number;
  dailyBestScore?: number;
  examBestScore?: number;
  examBonusClaimed?: boolean;
  preTestScore?: number;
  postTestScore?: number;
  preTestSkillScore?: number;
  postTestSkillScore?: number;
  preTestKnowledgeAnswers?: number[];
  postTestKnowledgeAnswers?: number[];
  preTestSkillAnswers?: number[];
  postTestSkillAnswers?: number[];
  preTestAt?: string;
  postTestAt?: string;
  idCode?: string;
  realName?: string;
  lineName?: string;
  evalPart5Avg?: number;
  evalPart5Details?: number[];
  demographics?: Record<string, any>;
  // ความพึงพอใจ/ความสนุก (ดาว 1-5)
  funRating?: number;
  funRatingCount?: number;
  funRatingSum?: number;
  avatar?: number;
}

export interface CertResponse {
  ok: boolean;
  alreadyIssued?: boolean;
  certificateNo?: string;
  verifyCode?: string;
  issueDate?: string;
  nickname?: string;
  error?: string;
  message?: string;
  currentStages?: number;
  currentXP?: number;
}

export interface VerifyResponse {
  ok: boolean;
  valid: boolean;
  certificateNo?: string;
  nickname?: string;
  issueDate?: string;
  totalXP?: number;
  stagesCount?: number;
}

export interface RestoreResponse {
  ok: boolean;
  found: boolean;
  player?: {
    idCode?: string;
    realName?: string;
    lineName?: string;
    nickname: string;
    grade: string;
    school: string;
    createdAt: string;
    lastActiveAt: string;
    totalXP: number;
    level: number;
    stagesCompleted: number[];
    badges: string[];
    certificateNo: string | null;
    certificateIssuedAt: string | null;
    avatar?: number;
    coins?: number;
    ownedItems?: string[];
    equippedTitle?: string;
    equippedFrame?: string;
    equippedTheme?: string;
    equippedAccessory?: string;
    equippedBackdrop?: string;
    equippedCertDeco?: string;
    hintTokens?: number;
    coinX2Remaining?: number;
    streakShields?: number;
    streakDays?: number;
    lastPlayDate?: string;
    lastDailyDate?: string;
    dailyDoneCount?: number;
    dailyBestScore?: number;
    examBestScore?: number;
    examBonusClaimed?: boolean;
    preTestScore?: number;
    postTestScore?: number;
    preTestSkillScore?: number;
    postTestSkillScore?: number;
    preTestKnowledgeAnswers?: number[];
    postTestKnowledgeAnswers?: number[];
    preTestSkillAnswers?: number[];
    postTestSkillAnswers?: number[];
    evalPart5Avg?: number;
    evalPart5Details?: number[];
    demographics?: any;
    preTestAt?: string;
    postTestAt?: string;
    funRating?: number;
    funRatingCount?: number;
    funRatingSum?: number;
  };
}

/** ขอบเขตของกระดานอันดับ */
export type LeaderboardScope = 'class' | 'school' | 'all';

export interface LeaderboardEntry {
  rank: number;
  /** PDPA: ส่งมาเฉพาะแถวของผู้เล่นเอง (isMe) เท่านั้น — ของคนอื่นจะไม่มีชื่อ */
  nickname?: string;
  level?: number;
  totalXP: number;
  stagesCount: number;
  /** true ถ้าเป็นแถวของผู้เล่นคนปัจจุบัน (backend เทียบจาก userIdHash) */
  isMe?: boolean;
}

export interface LeaderboardResponse {
  ok: boolean;
  unsupported?: boolean;
  scope: LeaderboardScope;
  groupLabel?: string;
  entries: LeaderboardEntry[];
  me?: LeaderboardEntry;
  total?: number;
}

function addToQueue(payload: SyncPayload) {
  try {
    const queue = getQueue();
    queue.push({ payload, ts: Date.now() });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch { /* localStorage full — silent */ }
}

function getQueue(): Array<{ payload: SyncPayload; ts: number }> {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function clearQueue() {
  try { localStorage.removeItem(QUEUE_KEY); } catch { /* */ }
}

export async function flushQueue(): Promise<void> {
  const queue = getQueue();
  if (queue.length === 0) return;
  const latest = new Map<string, SyncPayload>();
  for (const item of queue) latest.set(item.payload.userIdHash, item.payload);
  try {
    await Promise.all(Array.from(latest.values()).map(p => syncProgress(p, false)));
    clearQueue();
  } catch { /* try again next time */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushQueue().catch(() => {});
  });
  // Auto-flush queue periodically every 45s if online
  setInterval(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      flushQueue().catch(() => {});
    }
  }, 45000);
}

export async function syncProgress(payload: SyncPayload, queueOnFail = true): Promise<boolean> {
  if (!payload.userIdHash) return false;
  try {
    const stages = payload.stagesCompleted || [];
    const heroCount = stages.filter(id => id >= 1 && id <= 8).length;
    const totalCount = stages.length;

    const row: Record<string, any> = {
      user_id_hash: payload.userIdHash,
      nickname: payload.nickname || 'ผู้เล่น',
      total_xp: payload.totalXP ?? 0,
      level: payload.level ?? 1,
      stages_completed: stages,
      hero_stages_count: heroCount,
      total_stages_count: totalCount,
      badges: payload.badges || [],
      last_active_at: new Date().toISOString(),
    };

    if (payload.idCode !== undefined) row.id_code = payload.idCode;
    if (payload.realName !== undefined) row.real_name = payload.realName;
    if (payload.lineName !== undefined) row.line_name = payload.lineName;
    if (payload.grade !== undefined) row.grade = payload.grade;
    if (payload.school !== undefined) row.school = payload.school;
    if (payload.avatar !== undefined) row.avatar = payload.avatar;
    if (payload.coins !== undefined) row.coins = payload.coins;
    if (payload.ownedItems !== undefined) row.owned_items = payload.ownedItems;
    if (payload.equippedTitle !== undefined) row.equipped_title = payload.equippedTitle;
    if (payload.equippedFrame !== undefined) row.equipped_frame = payload.equippedFrame;
    if (payload.equippedTheme !== undefined) row.equipped_theme = payload.equippedTheme;
    if (payload.equippedAccessory !== undefined) row.equipped_accessory = payload.equippedAccessory;
    if (payload.equippedBackdrop !== undefined) row.equipped_backdrop = payload.equippedBackdrop;
    if (payload.equippedCertDeco !== undefined) row.equipped_cert_deco = payload.equippedCertDeco;
    if (payload.hintTokens !== undefined) row.hint_tokens = payload.hintTokens;
    if (payload.coinX2Remaining !== undefined) row.coin_x2_remaining = payload.coinX2Remaining;
    if (payload.streakShields !== undefined) row.streak_shields = payload.streakShields;
    if (payload.streakDays !== undefined) row.streak_days = payload.streakDays;
    if (payload.lastPlayDate !== undefined) row.last_play_date = payload.lastPlayDate;
    if (payload.lastDailyDate !== undefined) row.last_daily_date = payload.lastDailyDate;
    if (payload.dailyDoneCount !== undefined) row.daily_done_count = payload.dailyDoneCount;
    if (payload.dailyBestScore !== undefined) row.daily_best_score = payload.dailyBestScore;
    if (payload.examBestScore !== undefined) row.exam_best_score = payload.examBestScore;
    if (payload.examBonusClaimed !== undefined) row.exam_bonus_claimed = payload.examBonusClaimed;

    if (payload.preTestScore !== undefined) row.pre_test_score = payload.preTestScore;
    if (payload.postTestScore !== undefined) row.post_test_score = payload.postTestScore;
    if (payload.preTestSkillScore !== undefined) row.pre_test_skill_score = payload.preTestSkillScore;
    if (payload.postTestSkillScore !== undefined) row.post_test_skill_score = payload.postTestSkillScore;
    if (payload.postTestScore != null && payload.preTestScore != null) {
      row.gain_delta_knowledge = payload.postTestScore - payload.preTestScore;
    }

    if (payload.preTestKnowledgeAnswers !== undefined) row.pre_test_knowledge_answers = payload.preTestKnowledgeAnswers;
    if (payload.postTestKnowledgeAnswers !== undefined) row.post_test_knowledge_answers = payload.postTestKnowledgeAnswers;
    if (payload.preTestSkillAnswers !== undefined) row.pre_test_skill_answers = payload.preTestSkillAnswers;
    if (payload.postTestSkillAnswers !== undefined) row.post_test_skill_answers = payload.postTestSkillAnswers;
    if (payload.preTestAt !== undefined) row.pre_test_at = payload.preTestAt;
    if (payload.postTestAt !== undefined) row.post_test_at = payload.postTestAt;

    if (payload.evalPart5Avg !== undefined) row.eval_part5_avg = payload.evalPart5Avg;
    if (payload.evalPart5Details !== undefined) row.eval_part5_details = payload.evalPart5Details;
    if (payload.demographics !== undefined) row.demographics = payload.demographics;
    if (payload.funRating !== undefined) row.fun_rating = payload.funRating;
    if (payload.funRatingCount !== undefined) row.fun_rating_count = payload.funRatingCount;
    if (payload.funRatingSum !== undefined) row.fun_rating_sum = payload.funRatingSum;

    let attempts = 0;
    const maxAttempts = 3;
    let lastError: any = null;

    while (attempts < maxAttempts) {
      attempts++;
      const { error } = await supabase.from('players').upsert(row, { onConflict: 'user_id_hash' });
      if (!error) return true;
      lastError = error;
      if (attempts < maxAttempts) {
        // Random jitter backoff: 600ms, 1200ms + random jitter เพื่อกระจายแรงกดทับของ Free Tier (0 บาท)
        const delay = 600 * attempts + Math.random() * 800;
        await new Promise(r => setTimeout(r, delay));
      }
    }
    if (lastError) throw lastError;
    return true;
  } catch (err) {
    console.warn('[cloudSync] Supabase sync failed, queueing:', err);
    if (queueOnFail) addToQueue(payload);
    return false;
  }
}

export async function issueCertificate(userIdHash: string): Promise<CertResponse> {
  try {
    const verifyCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const now = new Date();
    const issueDate = now.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });

    // กำหนด Timeout 6 วินาที เพื่อป้องกันค้าง spinner นานหากมีผู้เรียนพร้อมกัน 1,600 คน
    const timeoutPromise = new Promise<CertResponse>((_, reject) =>
      setTimeout(() => reject(new Error('Certificate issuance timed out')), 6000)
    );

    const rpcPromise = (async (): Promise<CertResponse> => {
      const { data, error } = await supabase.rpc('issue_certificate_atomic', {
        p_user_id_hash: userIdHash,
        p_verify_code: verifyCode,
        p_issue_date: issueDate,
      });

      if (error || !data) {
        return { ok: false, error: 'rpc_error', message: error?.message || 'Failed to issue cert' };
      }
      return data as CertResponse;
    })();

    return await Promise.race([rpcPromise, timeoutPromise]);
  } catch (err) {
    return { ok: false, error: 'network_error', message: String(err) };
  }
}

export async function verifyCertificate(code: string): Promise<VerifyResponse> {
  try {
    const clean = code.trim().toUpperCase();
    const { data, error } = await supabase
      .from('certificates')
      .select('*')
      .or(`verify_code.ilike.${clean},cert_no.ilike.${clean}`)
      .maybeSingle();

    if (error || !data) return { ok: false, valid: false };

    return {
      ok: true,
      valid: true,
      certificateNo: data.cert_no,
      nickname: data.nickname,
      issueDate: data.issue_date,
      totalXP: data.total_xp,
      stagesCount: data.stages_count,
    };
  } catch {
    return { ok: false, valid: false };
  }
}

export async function restoreProgress(userIdHash: string): Promise<RestoreResponse> {
  try {
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('user_id_hash', userIdHash)
      .maybeSingle();

    if (error || !data) return { ok: false, found: false };

    return {
      ok: true,
      found: true,
      player: {
        idCode: data.id_code || undefined,
        realName: data.real_name || undefined,
        lineName: data.line_name || undefined,
        nickname: data.nickname || 'ผู้เล่น',
        grade: data.grade || '',
        school: data.school || '',
        createdAt: data.created_at,
        lastActiveAt: data.last_active_at,
        totalXP: data.total_xp || 0,
        level: data.level || 1,
        stagesCompleted: data.stages_completed || [],
        badges: data.badges || [],
        certificateNo: data.certificate_no || null,
        certificateIssuedAt: data.certificate_issued_at || null,
        avatar: data.avatar,
        coins: data.coins,
        ownedItems: data.owned_items,
        equippedTitle: data.equipped_title,
        equippedFrame: data.equipped_frame,
        equippedTheme: data.equipped_theme,
        equippedAccessory: data.equipped_accessory,
        equippedBackdrop: data.equipped_backdrop,
        equippedCertDeco: data.equipped_cert_deco,
        hintTokens: data.hint_tokens,
        coinX2Remaining: data.coin_x2_remaining,
        streakShields: data.streak_shields,
        streakDays: data.streak_days,
        lastPlayDate: data.last_play_date,
        lastDailyDate: data.last_daily_date,
        dailyDoneCount: data.daily_done_count,
        dailyBestScore: data.daily_best_score,
        examBestScore: data.exam_best_score,
        examBonusClaimed: data.exam_bonus_claimed,
        preTestScore: data.pre_test_score,
        postTestScore: data.post_test_score,
        preTestSkillScore: data.pre_test_skill_score,
        postTestSkillScore: data.post_test_skill_score,
        preTestKnowledgeAnswers: data.pre_test_knowledge_answers,
        postTestKnowledgeAnswers: data.post_test_knowledge_answers,
        preTestSkillAnswers: data.pre_test_skill_answers,
        postTestSkillAnswers: data.post_test_skill_answers,
        evalPart5Avg: data.eval_part5_avg,
        evalPart5Details: data.eval_part5_details,
        demographics: data.demographics,
        preTestAt: data.pre_test_at,
        postTestAt: data.post_test_at,
        funRating: data.fun_rating,
        funRatingCount: data.fun_rating_count,
        funRatingSum: data.fun_rating_sum,
      },
    };
  } catch (err) {
    return { ok: false, found: false };
  }
}

export async function fetchLeaderboard(
  userIdHash: string,
  scope: LeaderboardScope = 'all',
  limit = 50
): Promise<LeaderboardResponse> {
  const empty = (extra: Partial<LeaderboardResponse> = {}): LeaderboardResponse =>
    ({ ok: false, scope, entries: [], ...extra });

  try {
    let query = supabase
      .from('players')
      .select('user_id_hash, nickname, total_xp, total_stages_count, level', { count: 'exact' })
      .order('total_xp', { ascending: false })
      .order('total_stages_count', { ascending: false })
      .limit(limit);

    const { data, count, error } = await query;
    if (error || !data) return empty();

    let meEntry: LeaderboardEntry | undefined;
    const entries: LeaderboardEntry[] = data.map((row, idx) => {
      const isMe = !!(userIdHash && row.user_id_hash === userIdHash);
      const entry: LeaderboardEntry = {
        rank: idx + 1,
        totalXP: row.total_xp || 0,
        stagesCount: row.total_stages_count || 0,
        level: row.level || 1,
        isMe,
      };
      if (isMe) {
        entry.nickname = row.nickname || 'ผู้เล่น';
        meEntry = entry;
      }
      return entry;
    });

    return {
      ok: true,
      scope,
      groupLabel: 'ผู้เล่นทั้งหมด',
      entries,
      me: meEntry,
      total: count ?? entries.length,
    };
  } catch (err) {
    console.warn('[cloudSync] fetchLeaderboard failed:', err);
    return empty();
  }
}

export async function pingBackend(): Promise<boolean> {
  try {
    const { count, error } = await supabase.from('players').select('*', { count: 'exact', head: true });
    return !error;
  } catch {
    return false;
  }
}

export interface AdminStudentsResponse {
  ok: boolean;
  students?: any[];
  total?: number;
  error?: string;
}

export async function fetchAdminStudents(passcode = getActiveTeacherPasscode()): Promise<AdminStudentsResponse> {
  if (!(await verifyTeacherPasscode(passcode))) return { ok: false, error: 'unauthorized' };
  try {
    // รองรับผู้เรียนจำนวนมาก (เช่น 1,600+ คน) โดยดึงข้อมูลแบ่งหน้าละ 1,000 คนอัตโนมัติ
    // เพื่อก้าวข้ามข้อจำกัด max-rows (1000 แถว) ของ Supabase PostgREST
    let allData: any[] = [];
    let from = 0;
    const pageSize = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .order('created_at', { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) {
        if (allData.length > 0) break; // หากดึงได้บางส่วนแล้ว ให้นำส่วนที่ได้มาใช้
        return { ok: false, error: error?.message || 'failed_to_fetch' };
      }

      if (!data || data.length === 0) {
        hasMore = false;
      } else {
        allData = allData.concat(data);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      }
    }

    const students = allData.map((r, i) => {
      const preK = r.pre_test_score != null ? Number(r.pre_test_score) : undefined;
      const postK = r.post_test_score != null ? Number(r.post_test_score) : undefined;
      const gainDelta = (preK !== undefined && postK !== undefined) ? (postK - preK) : undefined;

      return {
        no: i + 1,
        userIdHash: r.user_id_hash,
        idCode: r.id_code || '',
        realName: r.real_name || r.nickname || 'ไม่ระบุชื่อ',
        lineName: r.line_name || '',
        nickname: r.nickname || 'ผู้เล่น',
        grade: r.grade || '',
        school: r.school || '',
        preTestScore: preK,
        preTestSkillScore: r.pre_test_skill_score != null ? Number(r.pre_test_skill_score) : undefined,
        preTestAt: r.pre_test_at || undefined,
        preTestKnowledgeAnswers: r.pre_test_knowledge_answers || [],
        preTestSkillAnswers: r.pre_test_skill_answers || [],
        stagesCompletedCount: r.total_stages_count || 0,
        heroStagesCount: r.hero_stages_count || 0,
        totalStages: 20,
        totalXP: r.total_xp || 0,
        level: r.level || 1,
        postTestScore: postK,
        postTestSkillScore: r.post_test_skill_score != null ? Number(r.post_test_skill_score) : undefined,
        postTestAt: r.post_test_at || undefined,
        postTestKnowledgeAnswers: r.post_test_knowledge_answers || [],
        postTestSkillAnswers: r.post_test_skill_answers || [],
        gainDelta: gainDelta,
        evalPart5Avg: r.eval_part5_avg != null ? Number(r.eval_part5_avg) : undefined,
        evalPart5Details: r.eval_part5_details || [],
        certificateNo: r.certificate_no || undefined,
        certificateIssuedAt: r.certificate_issued_at || undefined,
        lastActiveAt: r.last_active_at || r.created_at || '',
        createdAt: r.created_at || undefined,
      };
    });

    return { ok: true, total: students.length, students };
  } catch (err) {
    console.warn('[cloudSync] fetchAdminStudents failed:', err);
    return { ok: false, error: String(err) };
  }
}

export async function fetchAppSettings(): Promise<Record<string, any> | null> {
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'exam_controls')
      .maybeSingle();

    return data?.value || null;
  } catch (err) {
    console.warn('[cloudSync] fetchAppSettings failed:', err);
    return null;
  }
}

export async function saveAppSettingsToCloud(
  settings: Record<string, any>,
  passcode = getActiveTeacherPasscode()
): Promise<boolean> {
  if (!(await verifyTeacherPasscode(passcode))) return false;
  try {
    const cleanSettings = { ...settings };
    delete cleanSettings.isTeacherAuthenticated;
    delete cleanSettings.loginTeacher;
    delete cleanSettings.logoutTeacher;
    delete cleanSettings.updateSettings;
    delete cleanSettings.resetSettings;
    const { error } = await supabase
      .from('app_settings')
      .upsert({
        key: 'exam_controls',
        value: cleanSettings,
        updated_at: new Date().toISOString(),
      });
    return !error;
  } catch (err) {
    console.warn('[cloudSync] saveAppSettingsToCloud failed:', err);
    return false;
  }
}

export interface StudentProfileUpdates {
  realName?: string;
  nickname?: string;
  idCode?: string;
  grade?: string;
  school?: string;
}

export async function updateStudentProfileCloud(
  userIdHash: string,
  idCode: string,
  updates: StudentProfileUpdates,
  oldRealName?: string,
  passcode = getActiveTeacherPasscode()
): Promise<boolean> {
  if (!(await verifyTeacherPasscode(passcode))) return false;
  try {
    const updateData: Record<string, any> = {};
    if (updates.realName !== undefined) updateData.real_name = updates.realName;
    if (updates.nickname !== undefined) updateData.nickname = updates.nickname;
    if (updates.idCode !== undefined) updateData.id_code = updates.idCode;
    if (updates.grade !== undefined) updateData.grade = updates.grade;
    if (updates.school !== undefined) updateData.school = updates.school;

    let query = supabase.from('players').update(updateData);
    if (userIdHash) {
      query = query.eq('user_id_hash', userIdHash);
    } else if (idCode) {
      query = query.eq('id_code', idCode);
    } else {
      return false;
    }

    const { error } = await query;
    return !error;
  } catch (err) {
    console.warn('[cloudSync] updateStudentProfileCloud failed:', err);
    return false;
  }
}

export async function deleteStudentCloud(
  userIdHash: string,
  idCode: string,
  passcode = getActiveTeacherPasscode()
): Promise<boolean> {
  if (!(await verifyTeacherPasscode(passcode))) return false;
  try {
    let query = supabase.from('players').delete();
    if (userIdHash) {
      query = query.eq('user_id_hash', userIdHash);
    } else if (idCode) {
      query = query.eq('id_code', idCode);
    } else {
      return false;
    }

    const { error } = await query;
    return !error;
  } catch (err) {
    console.warn('[cloudSync] deleteStudentCloud failed:', err);
    return false;
  }
}

export interface CreateStudentInput {
  realName: string;
  nickname?: string;
  idCode: string;
  grade: string;
  school: string;
  preTestScore?: number;
  postTestScore?: number;
}

export async function createStudentCloud(
  input: CreateStudentInput,
  passcode = getActiveTeacherPasscode()
): Promise<{ ok: boolean; userIdHash?: string }> {
  if (!(await verifyTeacherPasscode(passcode))) return { ok: false };
  try {
    const userIdHash = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const row: Record<string, any> = {
      user_id_hash: userIdHash,
      real_name: input.realName.trim(),
      nickname: (input.nickname || input.realName.split(' ')[0] || 'นักสืบ').trim(),
      id_code: input.idCode.trim(),
      grade: input.grade,
      school: input.school.trim(),
      total_xp: 0,
      level: 1,
      stages_completed: [],
      hero_stages_count: 0,
      total_stages_count: 0,
      badges: [],
      last_active_at: nowIso,
    };

    if (input.preTestScore !== undefined && !isNaN(input.preTestScore)) {
      row.pre_test_score = input.preTestScore;
      row.pre_test_at = nowIso;
    }
    if (input.postTestScore !== undefined && !isNaN(input.postTestScore)) {
      row.post_test_score = input.postTestScore;
      row.post_test_at = nowIso;
    }
    if (row.pre_test_score !== undefined && row.post_test_score !== undefined) {
      row.gain_delta_knowledge = row.post_test_score - row.pre_test_score;
    }

    const { error } = await supabase.from('players').insert(row);
    if (error) {
      console.warn('[cloudSync] createStudentCloud failed:', error);
      return { ok: false };
    }
    return { ok: true, userIdHash };
  } catch (err) {
    console.warn('[cloudSync] createStudentCloud error:', err);
    return { ok: false };
  }
}

export async function deleteStudentsBatchCloud(
  userIdHashes: string[],
  passcode = getActiveTeacherPasscode()
): Promise<boolean> {
  if (userIdHashes.length === 0 || !(await verifyTeacherPasscode(passcode))) return false;
  try {
    const { error } = await supabase
      .from('players')
      .delete()
      .in('user_id_hash', userIdHashes);
    return !error;
  } catch (err) {
    console.warn('[cloudSync] deleteStudentsBatchCloud failed:', err);
    return false;
  }
}

/**
 * ล้างข้อมูลจำลองจากการทดสอบโหลด 1,600 คนออกทั้งหมดอย่างปลอดภัย
 * โดยลบเฉพาะแถวที่ขึ้นต้นด้วย 'loadtest_1600_' เท่านั้น ไม่แตะต้องข้อมูลนักเรียนจริง 100%
 */
export async function cleanupLoadTestStudents(passcode = getActiveTeacherPasscode()): Promise<{ ok: boolean; count?: number; error?: string }> {
  if (!(await verifyTeacherPasscode(passcode))) return { ok: false, error: 'unauthorized' };
  try {
    const { count: testCount } = await supabase
      .from('players')
      .select('*', { count: 'exact', head: true })
      .like('user_id_hash', 'loadtest_1600_%');

    if (!testCount || testCount === 0) {
      return { ok: true, count: 0 };
    }

    const { error } = await supabase
      .from('players')
      .delete()
      .like('user_id_hash', 'loadtest_1600_%');

    if (error) throw error;
    return { ok: true, count: testCount };
  } catch (err) {
    console.warn('[cloudSync] cleanupLoadTestStudents failed:', err);
    return { ok: false, error: String(err) };
  }
}

export async function createStudentsBatchCloud(
  inputs: CreateStudentInput[],
  passcode = getActiveTeacherPasscode()
): Promise<{ ok: boolean; inserted: StudentRecordPreview[] }> {
  if (inputs.length === 0 || !(await verifyTeacherPasscode(passcode))) return { ok: false, inserted: [] };
  try {
    const nowIso = new Date().toISOString();
    const rows = inputs.map((input, idx) => {
      const userIdHash = `import_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      const row: Record<string, any> = {
        user_id_hash: userIdHash,
        real_name: input.realName.trim(),
        nickname: (input.nickname || input.realName.split(' ')[0] || 'นักสืบ').trim(),
        id_code: input.idCode.trim(),
        grade: input.grade || 'ม.2',
        school: input.school.trim(),
        total_xp: 0,
        level: 1,
        stages_completed: [],
        hero_stages_count: 0,
        total_stages_count: 0,
        badges: [],
        last_active_at: nowIso,
      };
      if (input.preTestScore !== undefined && !isNaN(input.preTestScore)) {
        row.pre_test_score = input.preTestScore;
        row.pre_test_at = nowIso;
      }
      if (input.postTestScore !== undefined && !isNaN(input.postTestScore)) {
        row.post_test_score = input.postTestScore;
        row.post_test_at = nowIso;
      }
      if (row.pre_test_score !== undefined && row.post_test_score !== undefined) {
        row.gain_delta_knowledge = row.post_test_score - row.pre_test_score;
      }
      return row;
    });

    const { error } = await supabase.from('players').insert(rows);
    if (error) {
      console.warn('[cloudSync] createStudentsBatchCloud failed:', error);
      return { ok: false, inserted: [] };
    }
    return {
      ok: true,
      inserted: rows.map((r) => ({
        userIdHash: r.user_id_hash,
        idCode: r.id_code,
        realName: r.real_name,
        nickname: r.nickname,
        grade: r.grade,
        school: r.school,
        preTestScore: r.pre_test_score,
        postTestScore: r.post_test_score,
        createdAt: nowIso,
      })),
    };
  } catch (err) {
    console.warn('[cloudSync] createStudentsBatchCloud error:', err);
    return { ok: false, inserted: [] };
  }
}

export interface StudentRecordPreview {
  userIdHash: string;
  idCode: string;
  realName: string;
  nickname: string;
  grade: string;
  school: string;
  preTestScore?: number;
  postTestScore?: number;
  createdAt: string;
}

let _cachedTeacherPasscode: { code: string; fetchedAt: number } | null = null;

export function getActiveTeacherPasscode(): string {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem('hd_teacher_passcode') || '';
    }
  } catch { /* ignore */ }
  return '';
}

export async function verifyTeacherPasscode(passcode?: string): Promise<boolean> {
  const candidate = (passcode ?? getActiveTeacherPasscode()).trim();
  if (!candidate) return false;
  const expected = await fetchTeacherPasscode();
  return candidate === expected;
}

export async function fetchTeacherPasscode(): Promise<string> {
  if (_cachedTeacherPasscode && Date.now() - _cachedTeacherPasscode.fetchedAt < 60_000) {
    return _cachedTeacherPasscode.code;
  }
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'teacher_passcode')
      .maybeSingle();
    const code = data?.value?.passcode;
    const resolved = typeof code === 'string' && code.trim().length >= 4 ? code.trim() : 'wu2535';
    _cachedTeacherPasscode = { code: resolved, fetchedAt: Date.now() };
    return resolved;
  } catch {
    return 'wu2535';
  }
}

export async function updateTeacherPasscodeCloud(newPasscode: string): Promise<boolean> {
  const clean = newPasscode.trim();
  if (clean.length < 4) return false;
  try {
    const { error } = await supabase.from('app_settings').upsert({
      key: 'teacher_passcode',
      value: { passcode: clean },
      updated_at: new Date().toISOString(),
    });
    if (!error) {
      _cachedTeacherPasscode = { code: clean, fetchedAt: Date.now() };
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('hd_teacher_passcode', clean);
        }
      } catch { /* ignore */ }
    }
    return !error;
  } catch (err) {
    console.warn('[cloudSync] updateTeacherPasscodeCloud failed:', err);
    return false;
  }
}

export interface TeacherActivityLog {
  id: string;
  at: string;
  action: string;
  detail: string;
  actor: string;
}

function detectDeviceLabel(): string {
  try {
    const ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) return 'Android';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Mac/i.test(ua)) return 'Mac';
    return 'Web Browser';
  } catch {
    return 'Web';
  }
}

export async function fetchTeacherActivityLogs(): Promise<TeacherActivityLog[]> {
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'teacher_activity_log')
      .maybeSingle();

    const list = data?.value?.logs;
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('[cloudSync] fetchTeacherActivityLogs failed:', err);
    return [];
  }
}

export async function logTeacherActivity(
  action: string,
  detail: string,
  actorName?: string
): Promise<TeacherActivityLog[]> {
  const device = detectDeviceLabel();
  const actor = actorName ? `${actorName} (${device})` : device;
  const entry: TeacherActivityLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    action,
    detail,
    actor,
  };
  try {
    const existing = await fetchTeacherActivityLogs();
    const nextLogs = [entry, ...existing].slice(0, 100);
    await supabase.from('app_settings').upsert({
      key: 'teacher_activity_log',
      value: { logs: nextLogs },
      updated_at: new Date().toISOString(),
    });
    return nextLogs;
  } catch (err) {
    console.warn('[cloudSync] logTeacherActivity failed:', err);
    return [];
  }
}
