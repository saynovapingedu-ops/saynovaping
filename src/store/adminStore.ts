// ============================================================================
//  Admin Store — ระบบจัดการและตั้งค่าสำหรับอาจารย์ (Teacher Admin)
// ============================================================================

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export const TEACHER_PASSCODE = 'wu2535';
export const DEFAULT_GOOGLE_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1djYg5itx5xvVubDCdznPaP6M6gE3sJEXAb-W9trs9Uw/edit?usp=sharing';

export interface StudentRecord {
  no: number;
  userIdHash: string;
  idCode: string;
  realName: string;
  nickname: string;
  lineName?: string;
  grade: string;
  school: string;
  // ก่อนเรียน
  preTestScore?: number;        // ความรู้ %
  preTestSkillScore?: number;   // ทักษะ เต็ม 100
  preTestAt?: string;
  preTestKnowledgeAnswers?: number[]; // ช้อยส์ 0-1 (ถูก-ผิด) 8 ข้อ
  preTestSkillAnswers?: number[];     // ระดับ 1-5 15 ข้อ
  // การเล่นเกม
  stagesCompletedCount: number;
  heroStagesCount?: number;
  totalStages: number;
  totalXP: number;
  level: number;
  // หลังเรียน
  postTestScore?: number;       // ความรู้ %
  postTestSkillScore?: number;  // ทักษะ เต็ม 100
  postTestAt?: string;
  postTestKnowledgeAnswers?: number[]; // ช้อยส์ 0-1 (ถูก-ผิด) 8 ข้อ
  postTestSkillAnswers?: number[];     // ระดับ 1-5 15 ข้อ
  gainDelta?: number;           // postTestScore - preTestScore
  skillGainDelta?: number;      // postTestSkillScore - preTestSkillScore
  // การประเมินแชตบอต
  evalPart5Avg?: number;        // เฉลี่ยตอนที่ 5 (1.0 - 5.0)
  evalPart5Details?: number[];  // ตอนที่ 5 ทั้ง 7 ข้อ (ระดับ 1-5)
  // เกียรติบัตร
  certificateNo?: string;
  certificateIssuedAt?: string;
  lastActiveAt: string;
  createdAt?: string;
}

export interface AdminSettings {
  // 1. การเข้าถึง Pre / Post Test
  preTestEnabled: boolean;
  postTestEnabled: boolean;
  requirePreTestBeforePlaying: boolean; // บังคับทำแบบประเมินก่อนเรียนก่อนเริ่มเล่นเกม
  allowBypassStages: boolean;

  // 2. การเปิด-ปิด และปรับความยาวแต่ละตอน (เพื่อลดเวลาเมื่อข้อสอบเยอะไป)
  part2Enabled: boolean;              // ตอนที่ 2: พฤติกรรมการใช้และประสบการณ์ (3 ข้อ)
  part3Enabled: boolean;              // ตอนที่ 3: แบบทดสอบความรู้ (8 ข้อ)
  knowledgeQuestionCount: number;     // จำนวนข้อความรู้ (8 ข้อ)
  part4Enabled: boolean;              // ตอนที่ 4: แบบประเมินทักษะการปฏิเสธ (15 ข้อ)
  part5Enabled: boolean;              // ตอนที่ 5: แบบประเมินแชตบอต (7 ข้อ)

  // 3. ระบบทดสอบอื่นๆ ในเกม
  finalExamEnabled: boolean;          // แบบทดสอบรวมประจำหลักสูตร (หน้า /exam)
  dailyChallengeEnabled: boolean;     // ภารกิจควิซรายวัน (หน้า /daily)

  // 4. การแสดงผลและตัวช่วย
  showExplanations: boolean;          // แสดงเฉลยและคำอธิบายละเอียดหลังทำเสร็จ
  randomizeQuestions: boolean;        // สุ่มลำดับข้อสอบป้องกันการลอก
  googleSheetUrl: string;
}

interface AdminState extends AdminSettings {
  isTeacherAuthenticated: boolean;
  activePasscode: string;
  setActivePasscode: (pass: string) => void;
  loginTeacher: (pass: string, expectedPass?: string) => boolean;
  logoutTeacher: () => void;
  updateSettings: (settings: Partial<AdminSettings>) => void;
  resetSettings: () => void;
}

const defaultSettings: AdminSettings = {
  preTestEnabled: true,
  postTestEnabled: true,
  requirePreTestBeforePlaying: true,
  allowBypassStages: false,
  part2Enabled: true,
  part3Enabled: true,
  knowledgeQuestionCount: 8,
  part4Enabled: true,
  part5Enabled: true,
  finalExamEnabled: true,
  dailyChallengeEnabled: true,
  showExplanations: false,
  randomizeQuestions: false,
  googleSheetUrl: DEFAULT_GOOGLE_SHEET_URL,
};

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      ...defaultSettings,
      isTeacherAuthenticated: false,
      activePasscode: TEACHER_PASSCODE,

      setActivePasscode: (pass: string) => {
        if (pass && pass.trim().length >= 4) {
          set({ activePasscode: pass.trim() });
        }
      },

      loginTeacher: (pass: string, expectedPass?: string) => {
        const expected = (expectedPass || get().activePasscode || TEACHER_PASSCODE).trim();
        const ok = pass.trim() === expected;
        if (ok) {
          set({ isTeacherAuthenticated: true, activePasscode: expected });
          sessionStorage.setItem('hd_teacher_auth', '1');
          sessionStorage.setItem('hd_teacher_passcode', expected);
        }
        return ok;
      },

      logoutTeacher: () => {
        set({ isTeacherAuthenticated: false });
        sessionStorage.removeItem('hd_teacher_auth');
        sessionStorage.removeItem('hd_teacher_passcode');
      },

      updateSettings: (newSettings) => {
        const sanitized = { ...newSettings };
        if (sanitized.googleSheetUrl && sanitized.googleSheetUrl.includes('1ngfohj3IAImeSulWSi7yNijAj2dX4Ge1bqrMy9sPK18')) {
          sanitized.googleSheetUrl = DEFAULT_GOOGLE_SHEET_URL;
        }
        // ความปลอดภัยสูงสุด: ห้ามไม่ให้ Cloud Sync หรือการอัปเดตใดๆ มาเขียนทับสถานะล็อกอินอาจารย์เด็ดขาด
        delete (sanitized as any).isTeacherAuthenticated;
        delete (sanitized as any).activePasscode;
        delete (sanitized as any).setActivePasscode;
        delete (sanitized as any).loginTeacher;
        delete (sanitized as any).logoutTeacher;
        delete (sanitized as any).updateSettings;
        delete (sanitized as any).resetSettings;
        set((state) => ({ ...state, ...sanitized }));
      },

      resetSettings: () => {
        set({ ...defaultSettings });
      },
    }),
    {
      name: 'hd_admin_settings_v2',
      version: 2,
      migrate: (persisted: any) => {
        if (!persisted) return defaultSettings;
        if (!persisted.googleSheetUrl || persisted.googleSheetUrl.includes('1ngfohj3IAImeSulWSi7yNijAj2dX4Ge1bqrMy9sPK18')) {
          persisted.googleSheetUrl = DEFAULT_GOOGLE_SHEET_URL;
        }
        return persisted;
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        preTestEnabled: state.preTestEnabled,
        requirePreTestBeforePlaying: state.requirePreTestBeforePlaying,
        postTestEnabled: state.postTestEnabled,
        allowBypassStages: state.allowBypassStages,
        part2Enabled: state.part2Enabled,
        part3Enabled: state.part3Enabled,
        knowledgeQuestionCount: state.knowledgeQuestionCount,
        part4Enabled: state.part4Enabled,
        part5Enabled: state.part5Enabled,
        finalExamEnabled: state.finalExamEnabled,
        dailyChallengeEnabled: state.dailyChallengeEnabled,
        showExplanations: state.showExplanations,
        randomizeQuestions: state.randomizeQuestions,
        googleSheetUrl: state.googleSheetUrl,
      }),
    }
  )
);
