import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAdminStore, type StudentRecord, type AdminSettings } from '../store/adminStore';
import { usePlayerStore } from '../store/playerStore';
import {
  fetchAdminStudents,
  fetchAppSettings,
  saveAppSettingsToCloud,
  updateStudentProfileCloud,
  deleteStudentCloud,
  createStudentCloud,
  createStudentsBatchCloud,
  deleteStudentsBatchCloud,
  cleanupLoadTestStudents,
  fetchTeacherActivityLogs,
  logTeacherActivity,
  fetchTeacherPasscode,
  updateTeacherPasscodeCloud,
  type TeacherActivityLog,
  type CreateStudentInput,
} from '../lib/cloudSync';
import { ALL_PRESET_SCHOOLS, OTHER_SCHOOL_VALUE } from '../lib/schools';
import SchoolSelectorModal from '../components/SchoolSelectorModal';
import TeacherGuideModal from '../components/teacher/TeacherGuideModal';
import TeacherConfirmModal from '../components/teacher/TeacherConfirmModal';
import TeacherExportExtras from '../components/teacher/TeacherExportExtras';
import { sfx } from '../lib/sound';
import { exportFullExcelWorkbook } from '../lib/excelExport';
import { isInLineBrowser, openInExternalBrowser } from '../lib/liff';
import {
  PART3_KNOWLEDGE_QUESTIONS,
  PART4_REFUSAL_SKILLS,
  PART5_CHATBOT_EVALUATION,
} from '../data/questionnaireData';

export default function TeacherAdmin() {
  const nav = useNavigate();
  const admin = useAdminStore();
  const player = usePlayerStore();
  const inLineApp = isInLineBrowser();

  // Authentication State
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passError, setPassError] = useState(false);

  // Live Clock State for Windows Phone Glance Screen
  const [currentTime, setCurrentTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Tab State: 'hub' | 'analytics' | 'manage' | 'exam' | 'sheets'
  const [activeTab, setActiveTab] = useState<'hub' | 'analytics' | 'manage' | 'exam' | 'sheets'>('hub');
  const [examSubTab, setExamSubTab] = useState<'controls' | 'item_analysis'>('controls');

  // Students Data State - ONLY REAL DATA
  const [students, setStudents] = useState<StudentRecord[]>(() => {
    if (player.nickname) {
      return [
        {
          no: 1,
          userIdHash: player.userIdHash || 'local-player',
          idCode: player.idCode || '-',
          realName: player.realName || player.nickname,
          nickname: player.nickname,
          grade: player.grade || 'ม.2',
          school: player.school || 'โรงเรียนสาธิต ม.วลัยลักษณ์',
          preTestScore: player.preTestScore,
          preTestSkillScore: player.preTestSkillScore,
          preTestKnowledgeAnswers: player.preTestKnowledgeAnswers,
          preTestSkillAnswers: player.preTestSkillAnswers,
          preTestAt: player.preTestAt,
          stagesCompletedCount: player.stagesCompleted.length,
          heroStagesCount: player.stagesCompleted.filter(id => id <= 8).length,
          totalStages: 20,
          totalXP: player.totalXP,
          level: player.level,
          postTestScore: player.postTestScore,
          postTestSkillScore: player.postTestSkillScore,
          postTestKnowledgeAnswers: player.postTestKnowledgeAnswers,
          postTestSkillAnswers: player.postTestSkillAnswers,
          postTestAt: player.postTestAt,
          gainDelta:
            player.preTestScore !== undefined && player.postTestScore !== undefined
              ? player.postTestScore - player.preTestScore
              : undefined,
          evalPart5Avg: player.evalPart5Avg,
          evalPart5Details: player.evalPart5Details,
          certificateNo: player.certificateNo,
          certificateIssuedAt: player.certificateIssuedAt,
          lastActiveAt: player.lastActiveAt,
        },
      ];
    }
    return [];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<string>('all');
  const [selectedSchool, setSelectedSchool] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [customStartTime, setCustomStartTime] = useState<string>('00:00');
  const [customEndTime, setCustomEndTime] = useState<string>('23:59');
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copyBinarySuccess, setCopyBinarySuccess] = useState(false);
  const [itemAnalysisSubTab, setItemAnalysisSubTab] = useState<'knowledge' | 'skills' | 'app_eval'>('knowledge');
  const [studentModalTab, setStudentModalTab] = useState<'summary' | 'knowledge' | 'skills' | 'app_eval'>('summary');

  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);

  // Status Filter for Research & Completion: 'all' | 'both' | 'pre_only' | 'post_only' | 'hero_done' | 'certified'
  const [statusFilter, setStatusFilter] = useState<'all' | 'both' | 'pre_only' | 'post_only' | 'hero_done' | 'certified'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'post_desc' | 'post_asc' | 'pre_desc' | 'gain_desc' | 'xp_desc' | 'name_asc'>('recent');

  // Edit Student Modal States
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [editRealName, setEditRealName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editIdCode, setEditIdCode] = useState('');
  const [editGrade, setEditGrade] = useState('ม.1');
  const [editSchool, setEditSchool] = useState('');
  const [editCustomSchool, setEditCustomSchool] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editSuccessToast, setEditSuccessToast] = useState<string | null>(null);

  // Manage Mode (Bulk Delete) & Add Student Modal States
  const [manageMode, setManageMode] = useState(false);
  const [selectedHashes, setSelectedHashes] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addRealName, setAddRealName] = useState('');
  const [addNickname, setAddNickname] = useState('');
  const [addIdCode, setAddIdCode] = useState('');
  const [addGrade, setAddGrade] = useState('ม.2');
  const [addSchool, setAddSchool] = useState('');
  const [addCustomSchool, setAddCustomSchool] = useState('');
  const [addPreScore, setAddPreScore] = useState('');
  const [addPostScore, setAddPostScore] = useState('');
  const [isSavingAdd, setIsSavingAdd] = useState(false);

  // Unified In-App Warning / Confirmation Modal (for Edit, Delete, Bulk Delete)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    detail?: string;
    tone: 'danger' | 'primary';
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [isConfirmRunning, setIsConfirmRunning] = useState(false);
  const [copyResearchSuccess, setCopyResearchSuccess] = useState(false);

  // Pagination State for high student volume (up to 1,600+ students)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(50);
  const [copyItemAnalysisSuccess, setCopyItemAnalysisSuccess] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isCleaningLoadTest, setIsCleaningLoadTest] = useState(false);

  // Check if simulated load test data exists in memory
  const hasLoadTestData = useMemo(
    () => students.some((s) => s.userIdHash?.startsWith('loadtest_1600_')),
    [students]
  );

  // Collapsible UI Sections for Clean & Uncluttered Teacher UX
  const [showResearchStats, setShowResearchStats] = useState(false);
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
  const [showDataDictionary, setShowDataDictionary] = useState(false);
  const [showExportGuide, setShowExportGuide] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [showTeacherGuide, setShowTeacherGuide] = useState(false);
  const [studentViewMode, setStudentViewMode] = useState<'auto' | 'cards' | 'table'>('auto');

  // Independent Export Hub Settings (Tab 4: คลาวด์ & ส่งออก — ไม่ผูกมัดกับตัวกรองแท็บรายชื่อโดยไม่ตั้งใจ)
  const [exportScope, setExportScope] = useState<'all' | 'custom' | 'sync_tab'>('all');
  const [exportSchool, setExportSchool] = useState<string>('all');
  const [exportPeriod, setExportPeriod] = useState<string>('all');
  const [exportSortBy, setExportSortBy] = useState<'recent' | 'post_desc' | 'xp_desc' | 'name_asc'>('recent');
  const [exportSheets, setExportSheets] = useState({
    players: true,
    itemBinary: true,
    research: true,
    certificates: true,
  });

  // Activity / Audit Log State (แสดงในแท็บ คลาวด์ & ส่งออก)
  const [activityLogs, setActivityLogs] = useState<TeacherActivityLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // Change Teacher Passcode States
  const [oldPassInput, setOldPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [passChangeMsg, setPassChangeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isChangingPass, setIsChangingPass] = useState(false);

  // Bulk Excel/CSV Student Import States
  const [showImportModal, setShowImportModal] = useState(false);
  const [importRows, setImportRows] = useState<CreateStudentInput[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [isImportingBatch, setIsImportingBatch] = useState(false);

  const recordActivity = (action: string, detail: string) => {
    const actor = player.lineName || player.realName || player.nickname || 'อาจารย์ผู้สอน';
    logTeacherActivity(action, detail, actor).then((nextLogs) => {
      if (nextLogs.length > 0) setActivityLogs(nextLogs);
    });
  };

  const loadActivityLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const logs = await fetchTeacherActivityLogs();
      setActivityLogs(logs);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  // Auto fetch real students, cloud settings, and activity logs on mount or authentication
  useEffect(() => {
    if (admin.isTeacherAuthenticated || sessionStorage.getItem('hd_teacher_auth') === '1') {
      handleRefreshData();
      loadActivityLogs();
      fetchAppSettings().then((settings) => {
        if (settings) {
          admin.updateSettings(settings);
        }
      });
    }
  }, [admin.isTeacherAuthenticated]);

  // Handle Passcode Login (supports custom cloud passcode)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const latestCode = await fetchTeacherPasscode().catch(() => admin.activePasscode);
    admin.setActivePasscode(latestCode);
    if (admin.loginTeacher(passcode, latestCode)) {
      sfx.correct();
      setPassError(false);
      recordActivity('🔓 เข้าสู่ระบบ', 'ปลดล็อกเข้าหน้าแดชบอร์ดอาจารย์สำเร็จ');
      handleRefreshData();
      fetchAppSettings().then((settings) => {
        if (settings) {
          admin.updateSettings(settings);
        }
      });
    } else {
      sfx.wrong();
      recordActivity('⚠️ รหัสผิด', 'พยายามเข้าแดชบอร์ดอาจารย์ (กรอกรหัสไม่ถูกต้อง)');
      setPassError(true);
    }
  };

  // Handle Change Teacher Passcode
  const handleChangeTeacherPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassChangeMsg(null);
    const currentCode = await fetchTeacherPasscode().catch(() => admin.activePasscode);
    if (oldPassInput.trim() !== currentCode) {
      sfx.wrong();
      setPassChangeMsg({ type: 'err', text: '❌ รหัสผ่านเดิมไม่ถูกต้อง' });
      return;
    }
    if (newPassInput.trim().length < 4) {
      sfx.wrong();
      setPassChangeMsg({ type: 'err', text: '❌ รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' });
      return;
    }
    if (newPassInput.trim() !== confirmPassInput.trim()) {
      sfx.wrong();
      setPassChangeMsg({ type: 'err', text: '❌ รหัสผ่านใหม่ทั้ง 2 ช่องไม่ตรงกัน' });
      return;
    }
    setIsChangingPass(true);
    try {
      const ok = await updateTeacherPasscodeCloud(newPassInput.trim());
      if (ok) {
        admin.setActivePasscode(newPassInput.trim());
        sfx.correct();
        recordActivity('🔐 เปลี่ยนรหัสผ่าน', 'เปลี่ยนรหัสผ่านเข้าสู่แดชบอร์ดอาจารย์ใหม่แล้ว');
        setOldPassInput('');
        setNewPassInput('');
        setConfirmPassInput('');
        setPassChangeMsg({ type: 'ok', text: '✅ เปลี่ยนรหัสผ่านสำเร็จ! มีผลทันทีกับทุกเครื่อง' });
      } else {
        setPassChangeMsg({ type: 'err', text: '❌ บันทึกลงคลาวด์ไม่สำเร็จ กรุณาลองใหม่' });
      }
    } finally {
      setIsChangingPass(false);
    }
  };

  // Parse uploaded Excel/CSV file for bulk student import
  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const XLSX = await import('xlsx');
        const data = evt.target?.result;
        const wb = XLSX.read(data, { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '' });

        const parsed: CreateStudentInput[] = [];
        for (const row of json) {
          const pick = (keys: string[]) => {
            for (const k of Object.keys(row)) {
              const lk = k.trim().toLowerCase();
              if (keys.some((target) => lk.includes(target))) {
                const v = String(row[k] ?? '').trim();
                if (v) return v;
              }
            }
            return '';
          };
          const realName = pick(['ชื่อ-นามสกุล', 'ชื่อ-สกุล', 'ชื่อ สกุล', 'ชื่อสกุล', 'ชื่อจริง', 'realname', 'fullname', 'name']);
          const idCode = pick(['รหัสประจำตัว', 'รหัสนักเรียน', 'รหัสนักศึกษา', 'เลขประจำตัว', 'รหัส', 'idcode', 'id_code', 'id']);
          const nickname = pick(['ชื่อเล่น', 'nickname']);
          const grade = pick(['ชั้น', 'ระดับ', 'grade']) || 'ม.2';
          const school = pick(['โรงเรียน', 'สถาบัน', 'school']) || (selectedSchool !== 'all' ? selectedSchool : 'ไม่ระบุโรงเรียน');
          const preRaw = pick(['pre', 'ก่อนเรียน']);
          const postRaw = pick(['post', 'หลังเรียน']);

          if (realName && idCode) {
            const preNum = preRaw !== '' && !isNaN(Number(preRaw)) ? Number(preRaw) : undefined;
            const postNum = postRaw !== '' && !isNaN(Number(postRaw)) ? Number(postRaw) : undefined;
            parsed.push({
              realName,
              idCode,
              nickname: nickname || undefined,
              grade,
              school,
              preTestScore: preNum,
              postTestScore: postNum,
            });
          }
        }

        if (parsed.length === 0) {
          setImportError('ไม่พบข้อมูลนักศึกษาในไฟล์ (ต้องมีคอลัมน์ "ชื่อ-นามสกุล" และ "รหัสประจำตัว")');
          setImportRows([]);
        } else {
          setImportRows(parsed);
        }
      } catch {
        setImportError('ไม่สามารถอ่านไฟล์ได้ กรุณาใช้ไฟล์ .xlsx, .xls หรือ .csv');
        setImportRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadImportTemplate = async () => {
    sfx.click();
    const XLSX = await import('xlsx');
    const sampleSchool = selectedSchool !== 'all' ? selectedSchool : 'โรงเรียนตัวอย่างวิทยา';
    const ws = XLSX.utils.json_to_sheet([
      {
        'รหัสประจำตัว (ID)': '67001',
        'ชื่อ-นามสกุลจริง': 'ด.ช. สมชาย ใจดี',
        'ชื่อเล่น': 'บอล',
        'ระดับชั้น': 'ม.2',
        'โรงเรียน': sampleSchool,
        'คะแนน Pre-test (%)': '',
        'คะแนน Post-test (%)': '',
      },
      {
        'รหัสประจำตัว (ID)': '67002',
        'ชื่อ-นามสกุลจริง': 'ด.ญ. สุดา รักเรียน',
        'ชื่อเล่น': 'ฟ้า',
        'ระดับชั้น': 'ม.2',
        'โรงเรียน': sampleSchool,
        'คะแนน Pre-test (%)': 60,
        'คะแนน Post-test (%)': '',
      },
      {
        'รหัสประจำตัว (ID)': '67003',
        'ชื่อ-นามสกุลจริง': 'นาย กิตติพงษ์ มั่นคง',
        'ชื่อเล่น': 'กิต',
        'ระดับชั้น': 'ม.3',
        'โรงเรียน': sampleSchool,
        'คะแนน Pre-test (%)': 55,
        'คะแนน Post-test (%)': 90,
      },
    ]);
    ws['!cols'] = [
      { wch: 20 },
      { wch: 26 },
      { wch: 12 },
      { wch: 12 },
      { wch: 26 },
      { wch: 20 },
      { wch: 20 },
    ];

    const guideWs = XLSX.utils.aoa_to_sheet([
      ['คำแนะนำการเตรียมไฟล์ Excel สำหรับนำเข้ารายชื่อนักศึกษา'],
      ['1. คอลัมน์ที่จำเป็นต้องมี: "รหัสประจำตัว (ID)" และ "ชื่อ-นามสกุลจริง"'],
      ['2. คอลัมน์เสริม (เว้นว่างได้): ชื่อเล่น, ระดับชั้น (ค่าเริ่มต้น ม.2), โรงเรียน, คะแนน Pre-test (%), คะแนน Post-test (%)'],
      ['3. สามารถเพิ่มรายชื่อได้ไม่จำกัดจำนวนแถวในชีตแรก (เช่น ทั้งห้อง 40-100+ คน) แล้วบันทึกเป็น .xlsx หรือ .csv'],
      ['4. ลบหรือแก้ไข 3 แถวตัวอย่างในชีต "รายชื่อนักศึกษา" ก่อนอัปโหลดได้เลย'],
    ]);
    guideWs['!cols'] = [{ wch: 90 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'รายชื่อนักศึกษา');
    XLSX.utils.book_append_sheet(wb, guideWs, 'คำแนะนำ');
    XLSX.writeFile(wb, 'Student_Import_Template.xlsx');
  };

  const handleConfirmBulkImport = async () => {
    if (importRows.length === 0) return;
    setIsImportingBatch(true);
    try {
      const res = await createStudentsBatchCloud(importRows, admin.activePasscode);
      if (res.ok && res.inserted.length > 0) {
        const added: StudentRecord[] = res.inserted.map((r, i) => ({
          no: i + 1,
          userIdHash: r.userIdHash,
          idCode: r.idCode,
          realName: r.realName,
          nickname: r.nickname,
          grade: r.grade,
          school: r.school,
          preTestScore: r.preTestScore,
          postTestScore: r.postTestScore,
          gainDelta: r.preTestScore !== undefined && r.postTestScore !== undefined ? r.postTestScore - r.preTestScore : undefined,
          stagesCompletedCount: 0,
          totalStages: 20,
          totalXP: 0,
          level: 1,
          lastActiveAt: r.createdAt,
          createdAt: r.createdAt,
        }));
        setStudents((prev) => [...added, ...prev]);
        setShowImportModal(false);
        setImportRows([]);
        setImportFileName('');
        sfx.correct();
        recordActivity('📥 นำเข้า Excel/CSV', `นำเข้ารายชื่อนักศึกษา ${added.length} คนจากไฟล์ ${importFileName}`);
        setEditSuccessToast(`✅ นำเข้ารายชื่อนักศึกษา ${added.length} คนเรียบร้อยแล้ว!`);
        setTimeout(() => setEditSuccessToast(null), 3500);
      } else {
        setImportError('เกิดข้อผิดพลาดในการบันทึกลงฐานข้อมูลคลาวด์ กรุณาลองใหม่');
      }
    } finally {
      setIsImportingBatch(false);
    }
  };

  // Fetch / Refresh REAL cloud data from Google Sheets
  const handleRefreshData = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await fetchAdminStudents(admin.activePasscode);
      if (res.ok && res.students && res.students.length > 0) {
        setStudents(res.students);
        setEditSuccessToast(`🔄 ดึงข้อมูลสดสำเร็จแล้ว! พบบัญชีนักเรียนทั้งหมด ${res.students.length} คน`);
        setTimeout(() => setEditSuccessToast(null), 3000);
      } else {
        // If cloud returns empty, check if local player exists
        if (player.nickname) {
          setStudents([
            {
              no: 1,
              userIdHash: player.userIdHash || 'local-player',
              idCode: player.idCode || '-',
              realName: player.realName || player.nickname,
              nickname: player.nickname,
              grade: player.grade || 'ม.2',
              school: player.school || 'โรงเรียนสาธิต ม.วลัยลักษณ์',
              preTestScore: player.preTestScore,
              preTestSkillScore: player.preTestSkillScore,
              preTestKnowledgeAnswers: player.preTestKnowledgeAnswers,
              preTestSkillAnswers: player.preTestSkillAnswers,
              preTestAt: player.preTestAt,
              stagesCompletedCount: player.stagesCompleted.length,
              heroStagesCount: player.stagesCompleted.filter(id => id <= 8).length,
              totalStages: 20,
              totalXP: player.totalXP,
              level: player.level,
              postTestScore: player.postTestScore,
              postTestSkillScore: player.postTestSkillScore,
              postTestKnowledgeAnswers: player.postTestKnowledgeAnswers,
              postTestSkillAnswers: player.postTestSkillAnswers,
              postTestAt: player.postTestAt,
              gainDelta:
                player.preTestScore !== undefined && player.postTestScore !== undefined
                  ? player.postTestScore - player.preTestScore
                  : undefined,
              evalPart5Avg: player.evalPart5Avg,
              evalPart5Details: player.evalPart5Details,
              certificateNo: player.certificateNo,
              certificateIssuedAt: player.certificateIssuedAt,
              lastActiveAt: player.lastActiveAt,
            },
          ]);
        } else {
          setStudents([]);
        }
      }
    } catch (err) {
      console.warn('[TeacherAdmin] Refresh error:', err);
      setFetchError('ไม่สามารถเชื่อมต่อฐานข้อมูลคลาวด์ได้ในขณะนี้');
    } finally {
      setIsLoading(false);
    }
  };

  // 1-Click Cleanup all simulated load test students (1,600 users) safely
  const handleCleanupLoadTest = () => {
    sfx.click();
    setConfirmDialog({
      title: 'ยืนยันการล้างข้อมูลจำลอง 1,600 คน?',
      message: 'ระบบจะลบเฉพาะข้อมูลที่สร้างขึ้นเพื่อทดสอบโหลดทั้งหมด',
      detail: 'ข้อมูลนักเรียนจริงทั้งหมดจะปลอดภัยและคงอยู่ครบถ้วน 100%',
      confirmLabel: '🧹 ล้างข้อมูลจำลอง',
      tone: 'danger',
      onConfirm: async () => {
        setIsCleaningLoadTest(true);
        try {
          const res = await cleanupLoadTestStudents(admin.activePasscode);
          if (res.ok) {
            sfx.correct();
            setEditSuccessToast(`🧹 ล้างข้อมูลจำลองสำเร็จแล้ว (${res.count || 0} คน) คืนค่าสู่ข้อมูลจริงเรียบร้อย`);
            setTimeout(() => setEditSuccessToast(null), 4000);
            await handleRefreshData();
          } else {
            sfx.wrong();
            setEditSuccessToast(`⚠️ เกิดข้อผิดพลาดในการล้างข้อมูล: ${res.error || 'ลองใหม่อีกครั้ง'}`);
            setTimeout(() => setEditSuccessToast(null), 4000);
          }
        } catch (err) {
          sfx.wrong();
          setEditSuccessToast(`⚠️ เกิดข้อผิดพลาด: ${String(err)}`);
          setTimeout(() => setEditSuccessToast(null), 4000);
        } finally {
          setIsCleaningLoadTest(false);
        }
      },
    });
  };

  // ดึงรายชื่อโรงเรียนจริงทั้งหมดที่มีในระบบเพื่อใช้ในตัวกรอง
  const availableSchools = useMemo(() => {
    const list = students.map((s) => s.school).filter(Boolean).map((s) => s.trim());
    return Array.from(new Set(list)).sort();
  }, [students]);

  // กรองข้อมูลนักเรียนตาม คำค้นหา, ระดับชั้น, โรงเรียน, และช่วงเวลา
  const filteredStudents = useMemo(() => {
    const list = students.filter((s) => {
      const matchSearch =
        !searchQuery ||
        s.realName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nickname?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.idCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.school?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchGrade =
        selectedGrade === 'all' ||
        s.grade === selectedGrade ||
        (selectedGrade === 'ปวช.' && s.grade?.startsWith('ปวช.'));
      const matchSchool = selectedSchool === 'all' || s.school?.trim() === selectedSchool;

      let matchPeriod = true;
      if (selectedPeriod !== 'all') {
        const rawDate = s.postTestAt || s.preTestAt || s.createdAt || s.lastActiveAt;
        if (!rawDate) {
          matchPeriod = false;
        } else {
          const d = new Date(rawDate);
          if (isNaN(d.getTime())) {
            matchPeriod = false;
          } else if (selectedPeriod === 'today' || selectedPeriod === 'today_morning' || selectedPeriod === 'today_afternoon') {
            const today = new Date();
            const isToday =
              d.getFullYear() === today.getFullYear() &&
              d.getMonth() === today.getMonth() &&
              d.getDate() === today.getDate();
            if (!isToday) {
              matchPeriod = false;
            } else if (selectedPeriod === 'today_morning') {
              matchPeriod = d.getHours() < 12;
            } else if (selectedPeriod === 'today_afternoon') {
              matchPeriod = d.getHours() >= 12;
            }
          } else if (selectedPeriod === '7days') {
            matchPeriod = Date.now() - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
          } else if (selectedPeriod === '30days') {
            matchPeriod = Date.now() - d.getTime() <= 30 * 24 * 60 * 60 * 1000;
          } else if (selectedPeriod === 'custom') {
            const fallbackDay = new Date().toISOString().slice(0, 10);
            if (customStartDate || customStartTime !== '00:00') {
              const sDate = customStartDate || fallbackDay;
              const start = new Date(`${sDate}T${customStartTime || '00:00'}:00`);
              if (d < start) matchPeriod = false;
            }
            if (customEndDate || customEndTime !== '23:59') {
              const eDate = customEndDate || customStartDate || fallbackDay;
              const end = new Date(`${eDate}T${customEndTime || '23:59'}:59`);
              if (d > end) matchPeriod = false;
            }
          }
        }
      }

      let matchStatus = true;
      if (statusFilter === 'both') {
        matchStatus = s.preTestScore !== undefined && s.postTestScore !== undefined;
      } else if (statusFilter === 'pre_only') {
        matchStatus = s.preTestScore !== undefined && s.postTestScore === undefined;
      } else if (statusFilter === 'post_only') {
        matchStatus = s.postTestScore !== undefined && s.preTestScore === undefined;
      } else if (statusFilter === 'hero_done') {
        matchStatus = (s.heroStagesCount !== undefined ? s.heroStagesCount >= 8 : s.stagesCompletedCount >= 8);
      } else if (statusFilter === 'certified') {
        matchStatus = !!s.certificateNo;
      }

      return matchSearch && matchGrade && matchSchool && matchPeriod && matchStatus;
    });

    if (sortBy === 'post_desc') {
      return [...list].sort((a, b) => (b.postTestScore ?? -1) - (a.postTestScore ?? -1) || (b.totalXP ?? 0) - (a.totalXP ?? 0));
    }
    if (sortBy === 'post_asc') {
      return [...list].sort((a, b) => (a.postTestScore ?? 999) - (b.postTestScore ?? 999));
    }
    if (sortBy === 'pre_desc') {
      return [...list].sort((a, b) => (b.preTestScore ?? -1) - (a.preTestScore ?? -1) || (b.totalXP ?? 0) - (a.totalXP ?? 0));
    }
    if (sortBy === 'gain_desc') {
      return [...list].sort((a, b) => (b.gainDelta ?? -999) - (a.gainDelta ?? -999) || (b.postTestScore ?? -1) - (a.postTestScore ?? -1));
    }
    if (sortBy === 'xp_desc') {
      return [...list].sort((a, b) => (b.totalXP ?? 0) - (a.totalXP ?? 0));
    }
    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => (a.realName || '').localeCompare(b.realName || '', 'th'));
    }
    return list;
  }, [students, searchQuery, selectedGrade, selectedSchool, selectedPeriod, customStartDate, customEndDate, customStartTime, customEndTime, statusFilter, sortBy]);

  // Reset pagination to page 1 whenever any filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedGrade, selectedSchool, selectedPeriod, customStartDate, customEndDate, customStartTime, customEndTime, statusFilter, sortBy]);

  // Total pages and sliced students for ultra-smooth DOM rendering (no lag even with 1,600+ students)
  const totalPages = useMemo(() => {
    if (pageSize === 'all') return 1;
    return Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  }, [filteredStudents.length, pageSize]);

  const displayedStudents = useMemo(() => {
    if (pageSize === 'all') return filteredStudents;
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  // Active Preset Mode calculation for Tab 2
  const currentPreset = useMemo<'public' | 'pre_only' | 'gameplay' | 'post_only' | 'bypass_all' | 'custom'>(() => {
    // 1. โหมดเปิดสาธารณะ (Public / Self-Paced) - ทำ Pre -> เล่นเกม -> ทำ Post -> รับเกียรติบัตรอัตโนมัติ
    if (
      admin.preTestEnabled &&
      admin.requirePreTestBeforePlaying &&
      admin.postTestEnabled &&
      !admin.allowBypassStages
    ) {
      return 'public';
    }
    // 2. โหมดคุมสอบก่อนเรียนในห้องเรียน
    if (
      admin.preTestEnabled &&
      admin.requirePreTestBeforePlaying &&
      !admin.postTestEnabled &&
      !admin.allowBypassStages
    ) {
      return 'pre_only';
    }
    // 2.5 โหมดเรียนรู้ในคาบ (เล่นด่าน 1-8 + AI โดยไม่บังคับติด Pre-test และยังไม่เปิด Post-test)
    if (
      !admin.preTestEnabled &&
      !admin.requirePreTestBeforePlaying &&
      !admin.postTestEnabled &&
      !admin.allowBypassStages
    ) {
      return 'gameplay';
    }
    // 3. โหมดคุมสอบหลังเรียนในห้องเรียน
    if (
      !admin.preTestEnabled &&
      admin.postTestEnabled &&
      !admin.allowBypassStages
    ) {
      return 'post_only';
    }
    // 4. โหมดทดสอบระบบอิสระ
    if (
      admin.preTestEnabled &&
      admin.postTestEnabled &&
      !admin.requirePreTestBeforePlaying &&
      admin.allowBypassStages
    ) {
      return 'bypass_all';
    }
    return 'custom';
  }, [admin.preTestEnabled, admin.requirePreTestBeforePlaying, admin.postTestEnabled, admin.allowBypassStages]);

  // Apply 1-Click Preset Modes (รองรับทั้งโหมดเปิดสาธารณะ และโหมดคุมสอบในห้องเรียน)
  const handleApplyPreset = async (presetKey: 'public' | 'pre_only' | 'gameplay' | 'post_only' | 'bypass_all') => {
    sfx.click();
    let updates: Partial<AdminSettings> = {};
    let title = '';
    if (presetKey === 'public') {
      updates = {
        preTestEnabled: true,
        requirePreTestBeforePlaying: true,
        postTestEnabled: true,
        allowBypassStages: false,
      };
      title = 'โหมดเปิดสาธารณะ (Public / Self-Paced)';
    } else if (presetKey === 'pre_only') {
      updates = {
        preTestEnabled: true,
        requirePreTestBeforePlaying: true,
        postTestEnabled: false,
        allowBypassStages: false,
      };
      title = 'โหมดสอบก่อนเรียนในชั้นเรียน (Pre-test Only)';
    } else if (presetKey === 'gameplay') {
      updates = {
        preTestEnabled: false,
        requirePreTestBeforePlaying: false,
        postTestEnabled: false,
        allowBypassStages: false,
      };
      title = 'โหมดเข้าเรียนเนื้อหา/เล่นเกม (Gameplay)';
    } else if (presetKey === 'post_only') {
      updates = {
        preTestEnabled: false,
        requirePreTestBeforePlaying: false,
        postTestEnabled: true,
        allowBypassStages: false,
      };
      title = 'โหมดสอบหลังเรียนในชั้นเรียน (Post-test Mode)';
    } else if (presetKey === 'bypass_all') {
      updates = {
        preTestEnabled: true,
        requirePreTestBeforePlaying: false,
        postTestEnabled: true,
        allowBypassStages: true,
      };
      title = 'โหมดทดสอบระบบอิสระ (Bypass All)';
    }

    const nextSettings = {
      preTestEnabled: admin.preTestEnabled,
      postTestEnabled: admin.postTestEnabled,
      requirePreTestBeforePlaying: admin.requirePreTestBeforePlaying,
      allowBypassStages: admin.allowBypassStages,
      part2Enabled: admin.part2Enabled,
      part3Enabled: admin.part3Enabled,
      knowledgeQuestionCount: admin.knowledgeQuestionCount,
      part4Enabled: admin.part4Enabled,
      part5Enabled: admin.part5Enabled,
      finalExamEnabled: admin.finalExamEnabled,
      dailyChallengeEnabled: admin.dailyChallengeEnabled,
      showExplanations: admin.showExplanations,
      randomizeQuestions: admin.randomizeQuestions,
      googleSheetUrl: admin.googleSheetUrl,
      ...updates,
    };
    admin.updateSettings(updates);
    const ok = await saveAppSettingsToCloud(nextSettings, admin.activePasscode);
    if (ok) {
      sfx.correct();
      recordActivity('⚡ เปลี่ยนโหมดสอบ', `สลับเป็น "${title}"`);
      setEditSuccessToast(`✅ เปิดใช้งาน "${title}" เรียบร้อยแล้ว (ซิงค์ไปยังผู้เรียนทุกคนทันที)`);
      setTimeout(() => setEditSuccessToast(null), 3500);
    }
  };

  // 1-Tap Copy Item Analysis Table to Clipboard
  const handleCopyItemAnalysis = () => {
    sfx.click();
    const headers = [
      'ข้อที่',
      'ข้อคำถาม',
      'เฉลย',
      'ก่อนเรียน ถูก (คน)',
      'ก่อนเรียน ถูก (%)',
      'หลังเรียน ถูก (คน)',
      'หลังเรียน ถูก (%)',
      'พัฒนาการ (Δ %)',
    ];
    const rows = itemAnalysisData.map((item) => [
      item.no,
      `"${item.question.question.replace(/"/g, '""')}"`,
      `"${item.correctChoiceLabel.replace(/"/g, '""')}"`,
      item.preCorrectCount,
      item.prePct !== null ? `${item.prePct}%` : '-',
      item.postCorrectCount,
      item.postPct !== null ? `${item.postPct}%` : '-',
      item.deltaPct !== null ? `${item.deltaPct > 0 ? '+' : ''}${item.deltaPct}%` : '-',
    ]);
    const tsvContent = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
    navigator.clipboard.writeText(tsvContent).then(() => {
      setCopyItemAnalysisSuccess(true);
      setTimeout(() => setCopyItemAnalysisSuccess(false), 3000);
    });
  };

  // Analytics & Educational Research Statistics helper (reusable for any student slice)
  const computeAnalytics = (list: StudentRecord[]) => {
    const total = list.length;
    const preScores = list
      .filter((s) => s.preTestScore !== undefined && s.preTestScore !== null && !isNaN(s.preTestScore))
      .map((s) => s.preTestScore!);
    const postScores = list
      .filter((s) => s.postTestScore !== undefined && s.postTestScore !== null && !isNaN(s.postTestScore))
      .map((s) => s.postTestScore!);
    const certCount = list.filter((s) => !!s.certificateNo).length;

    // Helper function for Mean & Standard Deviation (SD)
    const calcStats = (vals: number[]) => {
      if (vals.length === 0) return { mean: 0, sd: 0, str: '-' };
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (vals.length === 1) return { mean: Number(mean.toFixed(2)), sd: 0, str: `${mean.toFixed(1)} ± 0.00` };
      const variance = vals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (vals.length - 1);
      const sd = Math.sqrt(variance);
      return {
        mean: Number(mean.toFixed(2)),
        sd: Number(sd.toFixed(2)),
        str: `${mean.toFixed(2)} ± ${sd.toFixed(2)}`,
      };
    };

    // Overall Averages
    const avgPre =
      preScores.length > 0
        ? Math.round(preScores.reduce((a, b) => a + b, 0) / preScores.length)
        : null;
    const avgPost =
      postScores.length > 0
        ? Math.round(postScores.reduce((a, b) => a + b, 0) / postScores.length)
        : null;

    // Paired Students (Students who took BOTH Pre and Post test) - Core research sample
    const paired = list.filter(
      (s) =>
        s.preTestScore !== undefined &&
        s.preTestScore !== null &&
        !isNaN(s.preTestScore) &&
        s.postTestScore !== undefined &&
        s.postTestScore !== null &&
        !isNaN(s.postTestScore)
    );

    const pairedCount = paired.length;
    const pairedPreScores = paired.map((s) => s.preTestScore!);
    const pairedPostScores = paired.map((s) => s.postTestScore!);
    const pairedPreStats = calcStats(pairedPreScores);
    const pairedPostStats = calcStats(pairedPostScores);

    // Paired Gain Deltas (Post - Pre)
    const pairedDeltas = paired.map((s) => s.postTestScore! - s.preTestScore!);
    const pairedDeltaStats = calcStats(pairedDeltas);

    // 1. Hake's Normalized Gain <g> = (Post% - Pre%) / (100 - Pre%)
    let hakeGainAvg: number | null = null;
    let hakeGainCategory = '-';
    if (paired.length > 0) {
      const individualGains = paired
        .map((s) => {
          const pre = s.preTestScore!;
          const post = s.postTestScore!;
          if (pre >= 100) return 1.0;
          return (post - pre) / (100 - pre);
        })
        .filter((g) => !isNaN(g));

      if (individualGains.length > 0) {
        hakeGainAvg = Number((individualGains.reduce((a, b) => a + b, 0) / individualGains.length).toFixed(2));
        if (hakeGainAvg >= 0.70) {
          hakeGainCategory = 'ระดับสูง (High Gain: g ≥ 0.70)';
        } else if (hakeGainAvg >= 0.30) {
          hakeGainCategory = 'ระดับปานกลาง (Medium Gain: 0.30 ≤ g < 0.70)';
        } else {
          hakeGainCategory = 'ระดับต่ำ (Low Gain: g < 0.30)';
        }
      }
    }

    // 2. Cohen's d Effect Size (for paired comparisons)
    let cohensD: number | null = null;
    let cohensCategory = '-';
    if (pairedCount > 1) {
      const meanDiff = pairedDeltaStats.mean;
      const sdDiff = pairedDeltaStats.sd;
      if (sdDiff > 0) {
        cohensD = Number((meanDiff / sdDiff).toFixed(2));
        if (Math.abs(cohensD) >= 0.8) {
          cohensCategory = 'ระดับสูงมาก (Large Effect: d ≥ 0.8)';
        } else if (Math.abs(cohensD) >= 0.5) {
          cohensCategory = 'ระดับปานกลาง (Medium Effect: 0.5 ≤ d < 0.8)';
        } else {
          cohensCategory = 'ระดับเล็กน้อย (Small Effect: d < 0.5)';
        }
      }
    }

    // 3. Refusal Skills Stats (Part 4)
    const pairedSkills = list.filter(
      (s) =>
        s.preTestSkillScore !== undefined &&
        !isNaN(s.preTestSkillScore) &&
        s.postTestSkillScore !== undefined &&
        !isNaN(s.postTestSkillScore)
    );
    const preSkillStats = calcStats(pairedSkills.map((s) => s.preTestSkillScore!));
    const postSkillStats = calcStats(pairedSkills.map((s) => s.postTestSkillScore!));
    const skillDeltaStats = calcStats(pairedSkills.map((s) => s.postTestSkillScore! - s.preTestSkillScore!));

    // 4. Chatbot Evaluation (Part 5 - 7 Items Likert 1-5)
    const evalScores = list
      .filter((s) => s.evalPart5Avg !== undefined && !isNaN(s.evalPart5Avg))
      .map((s) => s.evalPart5Avg!);
    const evalStats = calcStats(evalScores);

    return {
      total,
      avgPre,
      avgPost,
      avgDelta: pairedDeltaStats.mean,
      certCount,
      preDoneCount: preScores.length,
      postDoneCount: postScores.length,
      pairedCount,
      pairedPreStats,
      pairedPostStats,
      pairedDeltaStats,
      hakeGainAvg,
      hakeGainCategory,
      cohensD,
      cohensCategory,
      pairedSkillsCount: pairedSkills.length,
      preSkillStats,
      postSkillStats,
      skillDeltaStats,
      evalStats,
      evalCount: evalScores.length,
    };
  };

  const analytics = useMemo(() => computeAnalytics(filteredStudents), [filteredStudents]);

  // Independent Export Target List for Tab 4 (คลาวด์ & ส่งออก)
  const exportTargetStudents = useMemo(() => {
    if (exportScope === 'sync_tab') return filteredStudents;
    let list = students;
    if (exportScope === 'custom') {
      list = students.filter((s) => {
        const matchSchool = exportSchool === 'all' || s.school?.trim() === exportSchool;
        let matchPeriod = true;
        if (exportPeriod !== 'all') {
          const rawDate = s.postTestAt || s.preTestAt || s.createdAt || s.lastActiveAt;
          const d = rawDate ? new Date(rawDate) : null;
          if (!d || isNaN(d.getTime())) {
            matchPeriod = false;
          } else if (exportPeriod === 'today' || exportPeriod === 'today_morning' || exportPeriod === 'today_afternoon') {
            const today = new Date();
            const isToday =
              d.getFullYear() === today.getFullYear() &&
              d.getMonth() === today.getMonth() &&
              d.getDate() === today.getDate();
            if (!isToday) matchPeriod = false;
            else if (exportPeriod === 'today_morning') matchPeriod = d.getHours() < 12;
            else if (exportPeriod === 'today_afternoon') matchPeriod = d.getHours() >= 12;
          } else if (exportPeriod === '7days') {
            matchPeriod = Date.now() - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
          } else if (exportPeriod === '30days') {
            matchPeriod = Date.now() - d.getTime() <= 30 * 24 * 60 * 60 * 1000;
          }
        }
        return matchSchool && matchPeriod;
      });
    }

    if (exportSortBy === 'post_desc') {
      return [...list].sort((a, b) => (b.postTestScore ?? -1) - (a.postTestScore ?? -1));
    }
    if (exportSortBy === 'xp_desc') {
      return [...list].sort((a, b) => (b.totalXP ?? 0) - (a.totalXP ?? 0));
    }
    if (exportSortBy === 'name_asc') {
      return [...list].sort((a, b) => (a.realName || '').localeCompare(b.realName || '', 'th'));
    }
    return list;
  }, [exportScope, exportSchool, exportPeriod, exportSortBy, students, filteredStudents]);

  const exportTargetAnalytics = useMemo(
    () => computeAnalytics(exportTargetStudents),
    [exportTargetStudents]
  );

  // Open Edit Student Modal
  const handleOpenEdit = (student: StudentRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    sfx.click();
    setEditingStudent(student);
    setEditRealName(student.realName || '');
    setEditNickname(student.nickname || '');
    setEditIdCode(student.idCode || '');
    setEditGrade(student.grade || 'ม.1');

    const curSchool = student.school ? student.school.trim() : '';
    if (ALL_PRESET_SCHOOLS.includes(curSchool)) {
      setEditSchool(curSchool);
      setEditCustomSchool('');
    } else if (curSchool) {
      setEditSchool(OTHER_SCHOOL_VALUE);
      setEditCustomSchool(curSchool);
    } else {
      setEditSchool('');
      setEditCustomSchool('');
    }
  };

  // Save Student Updates (shows warning/confirmation modal before writing to cloud)
  const handleSaveEdit = () => {
    if (!editingStudent) return;
    sfx.click();

    const target = editingStudent;
    const finalSchool =
      editSchool === OTHER_SCHOOL_VALUE ? editCustomSchool.trim() : (editSchool || editCustomSchool.trim());

    const updates = {
      realName: editRealName.trim() || target.realName,
      nickname: editNickname.trim() || target.nickname,
      idCode: editIdCode.trim() || target.idCode,
      grade: editGrade.trim() || target.grade,
      school: finalSchool || target.school,
    };

    setConfirmDialog({
      title: '⚠️ ยืนยันการแก้ไขข้อมูลนักศึกษา',
      message: `ต้องการบันทึกการเปลี่ยนแปลงข้อมูลของ "${target.realName}" หรือไม่?`,
      detail: `ชื่อ: ${updates.realName} · รหัส: ${updates.idCode} · ชั้น: ${updates.grade} · โรงเรียน: ${updates.school}`,
      tone: 'primary',
      confirmLabel: '✓ ยืนยันบันทึกการแก้ไข',
      onConfirm: async () => {
        setIsSavingEdit(true);
        setStudents((prev) =>
          prev.map((s) => {
            if (
              (s.userIdHash && s.userIdHash === target.userIdHash) ||
              (s.idCode && s.idCode === target.idCode)
            ) {
              return { ...s, ...updates };
            }
            return s;
          })
        );

        if (
          selectedStudent &&
          ((selectedStudent.userIdHash && selectedStudent.userIdHash === target.userIdHash) ||
            (selectedStudent.idCode && selectedStudent.idCode === target.idCode))
        ) {
          setSelectedStudent((prev) => (prev ? { ...prev, ...updates } : null));
        }

        try {
          await updateStudentProfileCloud(
            target.userIdHash,
            target.idCode,
            updates,
            target.realName,
            admin.activePasscode
          );
          sfx.correct();
          recordActivity('✏️ แก้ไขข้อมูล', `แก้ไขข้อมูล "${updates.realName}" (ID: ${updates.idCode})`);
          setEditSuccessToast('✅ บันทึกการแก้ไขข้อมูลเรียบร้อยแล้ว!');
          setTimeout(() => setEditSuccessToast(null), 3000);
        } catch (err) {
          console.warn('[TeacherAdmin] cloud save error:', err);
        } finally {
          setIsSavingEdit(false);
          setEditingStudent(null);
        }
      },
    });
  };

  // Toggle selection for bulk delete in Manage Mode
  const toggleSelectHash = (hash: string) => {
    setSelectedHashes((prev) =>
      prev.includes(hash) ? prev.filter((h) => h !== hash) : [...prev, hash]
    );
  };

  // Bulk delete selected students (with In-App Warning Modal)
  const handleBulkDelete = () => {
    if (selectedHashes.length === 0) return;
    sfx.click();
    const hashesToDelete = [...selectedHashes];
    setConfirmDialog({
      title: `⚠️ ยืนยันการลบข้อมูล ${hashesToDelete.length} รายการ`,
      message: `คุณกำลังจะลบรายชื่อนักศึกษาที่เลือกทั้งหมด ${hashesToDelete.length} คน ออกจากระบบและฐานข้อมูลคลาวด์`,
      detail: 'การลบข้อมูลนี้จะลบทั้งประวัติคะแนนและสถิติของรายชื่อที่เลือกออกถาวร ไม่สามารถกู้คืนได้',
      tone: 'danger',
      confirmLabel: `🗑️ ยืนยันลบ ${hashesToDelete.length} คน`,
      onConfirm: async () => {
        setIsBulkDeleting(true);
        try {
          const ok = await deleteStudentsBatchCloud(hashesToDelete, admin.activePasscode);
          if (ok) {
            setStudents((prev) => prev.filter((s) => !hashesToDelete.includes(s.userIdHash)));
            setSelectedHashes([]);
            setManageMode(false);
            sfx.correct();
            recordActivity('🗑️ ลบหลายคน', `ลบรายชื่อนักศึกษาที่เลือก ${hashesToDelete.length} คน`);
            setEditSuccessToast(`🗑️ ลบรายชื่อที่เลือก ${hashesToDelete.length} คนเรียบร้อยแล้ว`);
            setTimeout(() => setEditSuccessToast(null), 3500);
          } else {
            sfx.wrong();
            setEditSuccessToast('⚠️ ไม่สามารถลบข้อมูลบางส่วนได้ กรุณาลองใหม่อีกครั้ง');
            setTimeout(() => setEditSuccessToast(null), 3500);
          }
        } finally {
          setIsBulkDeleting(false);
        }
      },
    });
  };

  // Open & Save Add Student Modal
  const openAddStudentModal = () => {
    sfx.click();
    setAddRealName('');
    setAddNickname('');
    setAddIdCode('');
    setAddGrade('ม.2');
    setAddSchool(selectedSchool !== 'all' ? selectedSchool : '');
    setAddCustomSchool('');
    setAddPreScore('');
    setAddPostScore('');
    setShowAddModal(true);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalSchool = addSchool === OTHER_SCHOOL_VALUE ? addCustomSchool.trim() : addSchool.trim();
    if (!addRealName.trim() || !addIdCode.trim() || !finalSchool) {
      sfx.wrong();
      setEditSuccessToast('⚠️ กรุณากรอกชื่อ-นามสกุลจริง, รหัสประจำตัว และโรงเรียนให้ครบถ้วน');
      setTimeout(() => setEditSuccessToast(null), 3500);
      return;
    }

    const preVal = addPreScore.trim() !== '' ? Number(addPreScore) : undefined;
    const postVal = addPostScore.trim() !== '' ? Number(addPostScore) : undefined;
    if ((preVal !== undefined && (isNaN(preVal) || preVal < 0 || preVal > 100)) ||
        (postVal !== undefined && (isNaN(postVal) || postVal < 0 || postVal > 100))) {
      sfx.wrong();
      setEditSuccessToast('⚠️ คะแนน Pre-test / Post-test ต้องอยู่ระหว่าง 0 ถึง 100');
      setTimeout(() => setEditSuccessToast(null), 3500);
      return;
    }

    setIsSavingAdd(true);
    try {
      const res = await createStudentCloud(
        {
          realName: addRealName.trim(),
          nickname: addNickname.trim() || undefined,
          idCode: addIdCode.trim(),
          grade: addGrade,
          school: finalSchool,
          preTestScore: preVal,
          postTestScore: postVal,
        },
        admin.activePasscode
      );
      if (res.ok && res.userIdHash) {
        const nowIso = new Date().toISOString();
        const newRecord: StudentRecord = {
          no: 1,
          userIdHash: res.userIdHash,
          idCode: addIdCode.trim(),
          realName: addRealName.trim(),
          nickname: (addNickname.trim() || addRealName.trim().split(' ')[0] || 'นักสืบ'),
          grade: addGrade,
          school: finalSchool,
          preTestScore: preVal,
          preTestAt: preVal !== undefined ? nowIso : undefined,
          postTestScore: postVal,
          postTestAt: postVal !== undefined ? nowIso : undefined,
          gainDelta: preVal !== undefined && postVal !== undefined ? postVal - preVal : undefined,
          stagesCompletedCount: 0,
          totalStages: 20,
          totalXP: 0,
          level: 1,
          lastActiveAt: nowIso,
          createdAt: nowIso,
        };
        setStudents((prev) => [newRecord, ...prev]);
        setShowAddModal(false);
        sfx.correct();
        recordActivity('➕ เพิ่มนักศึกษา', `เพิ่ม "${newRecord.realName}" (ID: ${newRecord.idCode}, ${newRecord.school})`);
        setEditSuccessToast(`✅ เพิ่มรายชื่อ "${newRecord.realName}" เข้าระบบเรียบร้อยแล้ว!`);
        setTimeout(() => setEditSuccessToast(null), 3500);
      } else {
        sfx.wrong();
        setEditSuccessToast('⚠️ เกิดข้อผิดพลาดในการบันทึกข้อมูลลงคลาวด์ กรุณาลองใหม่');
        setTimeout(() => setEditSuccessToast(null), 3500);
      }
    } finally {
      setIsSavingAdd(false);
    }
  };

  // Delete Student (with In-App Warning Modal)
  const handleDeleteStudent = (student: StudentRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    sfx.click();
    setConfirmDialog({
      title: '⚠️ ยืนยันการลบข้อมูลนักศึกษา',
      message: `ต้องการลบข้อมูลของ "${student.realName}" (ID: ${student.idCode || '-'}) ออกจากระบบใช่หรือไม่?`,
      detail: 'ระบบจะลบข้อมูลและคะแนนออกจากฐานข้อมูลคลาวด์ Supabase ถาวร เพื่อให้ข้อมูลสถิติสะอาดถูกต้อง',
      tone: 'danger',
      confirmLabel: '🗑️ ยืนยันลบข้อมูล',
      onConfirm: async () => {
        setStudents((prev) =>
          prev.filter(
            (s) =>
              !(
                (s.userIdHash && s.userIdHash === student.userIdHash) ||
                (s.idCode && s.idCode === student.idCode && s.realName === student.realName)
              )
          )
        );

        if (
          selectedStudent &&
          ((selectedStudent.userIdHash && selectedStudent.userIdHash === student.userIdHash) ||
            (selectedStudent.idCode && selectedStudent.idCode === student.idCode))
        ) {
          setSelectedStudent(null);
        }

        try {
          await deleteStudentCloud(student.userIdHash, student.idCode, admin.activePasscode);
          sfx.correct();
          recordActivity('🗑️ ลบข้อมูล', `ลบ "${student.realName}" (ID: ${student.idCode || '-'})`);
          setEditSuccessToast(`🗑️ ลบข้อมูล "${student.realName}" เรียบร้อยแล้ว`);
          setTimeout(() => setEditSuccessToast(null), 3000);
        } catch (err) {
          console.warn('[TeacherAdmin] delete error:', err);
        }
      },
    });
  };

  // Copy Complete Academic Research Summary to Clipboard
  const handleCopyResearchSummary = () => {
    sfx.click();
    const text = [
      `📊 ผลการวิเคราะห์สถิติวิจัย: โครงการแชตบอตเกมมิฟิเคชัน ม.วลัยลักษณ์`,
      `กลุ่มตัวอย่าง: ${selectedSchool !== 'all' ? selectedSchool : 'ทุกโรงเรียน'} | ระดับชั้น: ${selectedGrade !== 'all' ? selectedGrade : 'ทุกระดับชั้น'}`,
      `จำนวนผู้เรียนทั้งหมดในระบบ: ${analytics.total} คน`,
      `----------------------------------------------------------------`,
      `1. ผลการทดสอบความรู้บุหรี่ไฟฟ้า (Part 3: ${PART3_KNOWLEDGE_QUESTIONS.length} ข้อ)`,
      `- กลุ่มตัวอย่างคู่สมบูรณ์ (N_paired): ${analytics.pairedCount} คน`,
      `- คะแนนก่อนเรียน (Pre-test Mean ± SD): ${analytics.pairedPreStats.str}%`,
      `- คะแนนหลังเรียน (Post-test Mean ± SD): ${analytics.pairedPostStats.str}%`,
      `- ค่าเฉลี่ยพัฒนาการ (Mean Gain Delta): ${analytics.pairedDeltaStats.mean >= 0 ? '+' : ''}${analytics.pairedDeltaStats.mean}% (SD = ${analytics.pairedDeltaStats.sd})`,
      `- ดัชนีประสิทธิผลของเฮค (Hake's <g>): ${analytics.hakeGainAvg !== null ? analytics.hakeGainAvg : '-'} (${analytics.hakeGainCategory})`,
      `- ขนาดอิทธิพล (Cohen's d): ${analytics.cohensD !== null ? analytics.cohensD : '-'} (${analytics.cohensCategory})`,
      `----------------------------------------------------------------`,
      `2. ทักษะการปฏิเสธบุหรี่ไฟฟ้า (Part 4: ${PART4_REFUSAL_SKILLS.length} ข้อ, เต็ม 100%)`,
      `- กลุ่มตัวอย่างที่ทำครบ (N): ${analytics.pairedSkillsCount} คน`,
      `- ทักษะก่อนเรียน (Mean ± SD): ${analytics.preSkillStats.str}`,
      `- ทักษะหลังเรียน (Mean ± SD): ${analytics.postSkillStats.str}`,
      `- พัฒนาการทักษะ (Mean Gain): ${analytics.skillDeltaStats.mean >= 0 ? '+' : ''}${analytics.skillDeltaStats.mean} คะแนน`,
      `----------------------------------------------------------------`,
      `3. การประเมินความพึงพอใจต่อแชตบอต (Part 5: ${PART5_CHATBOT_EVALUATION.length} ข้อ, เต็ม 5.00)`,
      `- จำนวนผู้ประเมิน (N): ${analytics.evalCount} คน`,
      `- คะแนนความพึงพอใจเฉลี่ย (Mean ± SD): ${analytics.evalStats.str} / 5.00`,
      `- เกียรติบัตรที่ออกแล้ว: ${analytics.certCount} คน`,
    ].join('\n');

    navigator.clipboard.writeText(text).then(() => {
      setCopyResearchSuccess(true);
      setTimeout(() => setCopyResearchSuccess(false), 3000);
    });
  };

  // คำนวณการกระจายตัวของคำตอบ ถูก/ผิด และอัตราความถูกต้อง สำหรับกลุ่มนักเรียนที่กรอง
  const itemAnalysisData = useMemo(() => {
    return PART3_KNOWLEDGE_QUESTIONS.map((q, qIdx) => {
      const choiceCount = q.choices.length || 2;
      const preAnswers = filteredStudents
        .map((s) => (s.preTestKnowledgeAnswers && s.preTestKnowledgeAnswers[qIdx] !== undefined ? s.preTestKnowledgeAnswers[qIdx] : -1))
        .filter((ans) => ans >= 0 && ans < choiceCount);

      const postAnswers = filteredStudents
        .map((s) => (s.postTestKnowledgeAnswers && s.postTestKnowledgeAnswers[qIdx] !== undefined ? s.postTestKnowledgeAnswers[qIdx] : -1))
        .filter((ans) => ans >= 0 && ans < choiceCount);

      const preDist = new Array(choiceCount).fill(0);
      preAnswers.forEach((ans) => { if (ans >= 0 && ans < choiceCount) preDist[ans]++; });

      const postDist = new Array(choiceCount).fill(0);
      postAnswers.forEach((ans) => { if (ans >= 0 && ans < choiceCount) postDist[ans]++; });

      const preTotal = preAnswers.length;
      const postTotal = postAnswers.length;

      const preCorrectCount = preDist[q.correctIndex] || 0;
      const postCorrectCount = postDist[q.correctIndex] || 0;

      const prePct = preTotal > 0 ? Math.round((preCorrectCount / preTotal) * 100) : null;
      const postPct = postTotal > 0 ? Math.round((postCorrectCount / postTotal) * 100) : null;
      const deltaPct = prePct !== null && postPct !== null ? postPct - prePct : null;

      const preDistPct = preDist.map((cnt) => (preTotal > 0 ? Math.round((cnt / preTotal) * 100) : 0));
      const postDistPct = postDist.map((cnt) => (postTotal > 0 ? Math.round((cnt / postTotal) * 100) : 0));

      return {
        question: q,
        qIdx,
        no: q.no,
        correctIndex: q.correctIndex,
        correctChoiceLabel: q.choices[q.correctIndex] || (q.correctIndex === 0 ? 'ถูก' : 'ผิด'),
        preTotal,
        postTotal,
        preCorrectCount,
        postCorrectCount,
        prePct,
        postPct,
        deltaPct,
        preDist,
        postDist,
        preDistPct,
        postDistPct,
      };
    });
  }, [filteredStudents]);

  // คำนวณค่าเฉลี่ยทักษะการปฏิเสธ 20 ข้อ (1-5)
  const refusalSkillsAnalysis = useMemo(() => {
    return PART4_REFUSAL_SKILLS.map((item, idx) => {
      const preVals = filteredStudents
        .map((s) => (s.preTestSkillAnswers && s.preTestSkillAnswers[idx] ? s.preTestSkillAnswers[idx] : null))
        .filter((v): v is number => v !== null && !isNaN(v));

      const postVals = filteredStudents
        .map((s) => (s.postTestSkillAnswers && s.postTestSkillAnswers[idx] ? s.postTestSkillAnswers[idx] : null))
        .filter((v): v is number => v !== null && !isNaN(v));

      const preAvg = preVals.length > 0 ? Number((preVals.reduce((a, b) => a + b, 0) / preVals.length).toFixed(2)) : null;
      const postAvg = postVals.length > 0 ? Number((postVals.reduce((a, b) => a + b, 0) / postVals.length).toFixed(2)) : null;
      const delta = preAvg !== null && postAvg !== null ? Number((postAvg - preAvg).toFixed(2)) : null;

      return {
        item,
        no: item.no,
        preAvg,
        postAvg,
        delta,
        preCount: preVals.length,
        postCount: postVals.length,
      };
    });
  }, [filteredStudents]);

  // คำนวณค่าเฉลี่ยประเมินแอป 7 ข้อ (1-5)
  const appEvalAnalysis = useMemo(() => {
    return PART5_CHATBOT_EVALUATION.map((item, idx) => {
      const vals = filteredStudents
        .map((s) => (s.evalPart5Details && s.evalPart5Details[idx] ? s.evalPart5Details[idx] : null))
        .filter((v): v is number => v !== null && !isNaN(v));

      const avg = vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;

      return {
        item,
        no: item.no,
        avg,
        count: vals.length,
      };
    });
  }, [filteredStudents]);

  // 1-Tap TSV Clipboard Copy
  const handleCopyTableToClipboard = (targetList?: StudentRecord[] | React.MouseEvent) => {
    sfx.click();
    const list = Array.isArray(targetList) ? targetList : filteredStudents;
    if (list.length === 0) {
      sfx.wrong();
      setEditSuccessToast('⚠️ ยังไม่มีข้อมูลนักเรียนในกลุ่มที่เลือก');
      setTimeout(() => setEditSuccessToast(null), 3000);
      return;
    }

    const headers = [
      'ลำดับ',
      'รหัสประจำตัว (ID Code)',
      'ชื่อ-นามสกุลจริง',
      'ชื่อเล่น',
      'โปรไฟล์ LINE',
      'ชั้น',
      'โรงเรียน',
      'Pre-test ความรู้ (%)',
      'ทักษะก่อนเรียน (เต็ม 100)',
      'วันเวลา Pre-test',
      'ด่านที่ผ่าน',
      'คะแนนรวม (XP)',
      'Post-test ความรู้ (%)',
      'ทักษะหลังเรียน (เต็ม 100)',
      'วันเวลา Post-test',
      'พัฒนาการ (Gain Delta %)',
      'ประเมินแชตบอต (ตอนที่ 5)',
      'เลขที่เกียรติบัตร',
      'วันเวลาเข้าใช้งานล่าสุด',
    ];

    const rows = list.map((s, idx) => [
      idx + 1,
      s.idCode || '-',
      s.realName || '-',
      s.nickname || '-',
      s.lineName || '-',
      s.grade || '-',
      s.school || '-',
      s.preTestScore !== undefined ? `${s.preTestScore}%` : '-',
      s.preTestSkillScore !== undefined ? s.preTestSkillScore : '-',
      s.preTestAt ? new Date(s.preTestAt).toLocaleDateString('th-TH') : '-',
      `${s.stagesCompletedCount}/${s.totalStages}`,
      s.totalXP,
      s.postTestScore !== undefined ? `${s.postTestScore}%` : '-',
      s.postTestSkillScore !== undefined ? s.postTestSkillScore : '-',
      s.postTestAt ? new Date(s.postTestAt).toLocaleDateString('th-TH') : '-',
      s.gainDelta !== undefined ? `${s.gainDelta > 0 ? '+' : ''}${s.gainDelta}%` : '-',
      s.evalPart5Avg !== undefined ? s.evalPart5Avg : '-',
      s.certificateNo || '-',
      s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString('th-TH') : '-',
    ]);

    const tsvContent = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');

    navigator.clipboard.writeText(tsvContent).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    });
  };

  // 1-Tap SPSS Binary (1/0) TSV Clipboard Copy
  const handleCopyBinaryToClipboard = () => {
    sfx.click();
    const list = filteredStudents;
    if (list.length === 0) {
      sfx.wrong();
      setEditSuccessToast('⚠️ ยังไม่มีข้อมูลนักเรียนที่ตรงกับตัวกรอง');
      setTimeout(() => setEditSuccessToast(null), 3000);
      return;
    }

    const kCount = PART3_KNOWLEDGE_QUESTIONS.length;
    const sCount = PART4_REFUSAL_SKILLS.length;
    const eCount = PART5_CHATBOT_EVALUATION.length;

    const headers = [
      'idCode', 'realName', 'nickname', 'grade', 'school',
      'Pre_Score%', 'Post_Score%', 'GainDelta%',
    ];
    for (let i = 1; i <= kCount; i++) headers.push(`Pre_K${i}`);
    for (let i = 1; i <= kCount; i++) headers.push(`Post_K${i}`);
    for (let i = 1; i <= sCount; i++) headers.push(`Pre_S${i}`);
    for (let i = 1; i <= sCount; i++) headers.push(`Post_S${i}`);
    for (let i = 1; i <= eCount; i++) headers.push(`App_Eval${i}`);
    headers.push('App_Eval_Avg', 'Pre_Test_Date', 'Post_Test_Date');

    const KNOWLEDGE_KEYS = PART3_KNOWLEDGE_QUESTIONS.map((q) => q.correctIndex);

    const rows = list.map((s) => {
      const preK = s.preTestKnowledgeAnswers || [];
      const postK = s.postTestKnowledgeAnswers || [];
      const preS = s.preTestSkillAnswers || [];
      const postS = s.postTestSkillAnswers || [];
      const evalP5 = s.evalPart5Details || [];

      const r: (string | number)[] = [
        s.idCode || '-',
        s.realName || '-',
        s.nickname || '-',
        s.grade || '-',
        s.school || '-',
        s.preTestScore !== undefined ? s.preTestScore : '',
        s.postTestScore !== undefined ? s.postTestScore : '',
        s.gainDelta !== undefined ? s.gainDelta : '',
      ];

      for (let i = 0; i < kCount; i++) {
        r.push(preK.length > i && preK[i] !== undefined && preK[i] >= 0 ? (preK[i] === KNOWLEDGE_KEYS[i] ? 1 : 0) : '');
      }
      for (let i = 0; i < kCount; i++) {
        r.push(postK.length > i && postK[i] !== undefined && postK[i] >= 0 ? (postK[i] === KNOWLEDGE_KEYS[i] ? 1 : 0) : '');
      }
      for (let i = 0; i < sCount; i++) {
        r.push(preS[i] !== undefined ? preS[i] : '');
      }
      for (let i = 0; i < sCount; i++) {
        r.push(postS[i] !== undefined ? postS[i] : '');
      }
      for (let i = 0; i < eCount; i++) {
        r.push(evalP5[i] !== undefined ? evalP5[i] : '');
      }
      r.push(s.evalPart5Avg !== undefined ? s.evalPart5Avg : '');
      r.push(s.preTestAt ? new Date(s.preTestAt).toLocaleDateString('th-TH') : '');
      r.push(s.postTestAt ? new Date(s.postTestAt).toLocaleDateString('th-TH') : '');
      return r;
    });

    const tsvContent = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
    navigator.clipboard.writeText(tsvContent).then(() => {
      setCopyBinarySuccess(true);
      setTimeout(() => setCopyBinarySuccess(false), 3000);
    });
  };

  // ดาวน์โหลดไฟล์ CSV รูปแบบ 1/0 สำหรับ SPSS / Excel
  const handleDownloadBinaryCsv = (
    targetList?: StudentRecord[] | React.MouseEvent,
    schoolTag?: string,
    periodTag?: string
  ) => {
    sfx.click();
    const list = Array.isArray(targetList) ? targetList : filteredStudents;
    if (list.length === 0) {
      sfx.wrong();
      setEditSuccessToast('⚠️ ยังไม่มีข้อมูลนักเรียนที่ตรงกับตัวกรอง');
      setTimeout(() => setEditSuccessToast(null), 3000);
      return;
    }

    const kCount = PART3_KNOWLEDGE_QUESTIONS.length;
    const sCount = PART4_REFUSAL_SKILLS.length;
    const eCount = PART5_CHATBOT_EVALUATION.length;

    const headers = [
      'idCode', 'realName', 'nickname', 'grade', 'school',
      'Pre_Score%', 'Post_Score%', 'GainDelta%',
    ];
    for (let i = 1; i <= kCount; i++) headers.push(`Pre_K${i}`);
    for (let i = 1; i <= kCount; i++) headers.push(`Post_K${i}`);
    for (let i = 1; i <= sCount; i++) headers.push(`Pre_S${i}`);
    for (let i = 1; i <= sCount; i++) headers.push(`Post_S${i}`);
    for (let i = 1; i <= eCount; i++) headers.push(`App_Eval${i}`);
    headers.push('App_Eval_Avg', 'Pre_Test_Date', 'Post_Test_Date');

    const KNOWLEDGE_KEYS = PART3_KNOWLEDGE_QUESTIONS.map((q) => q.correctIndex);

    const rows = list.map((s) => {
      const preK = s.preTestKnowledgeAnswers || [];
      const postK = s.postTestKnowledgeAnswers || [];
      const preS = s.preTestSkillAnswers || [];
      const postS = s.postTestSkillAnswers || [];
      const evalP5 = s.evalPart5Details || [];

      const r: (string | number)[] = [
        s.idCode || '-',
        s.realName || '-',
        s.nickname || '-',
        s.grade || '-',
        s.school || '-',
        s.preTestScore !== undefined ? s.preTestScore : '',
        s.postTestScore !== undefined ? s.postTestScore : '',
        s.gainDelta !== undefined ? s.gainDelta : '',
      ];

      for (let i = 0; i < kCount; i++) {
        r.push(preK.length > i && preK[i] !== undefined && preK[i] >= 0 ? (preK[i] === KNOWLEDGE_KEYS[i] ? 1 : 0) : '');
      }
      for (let i = 0; i < kCount; i++) {
        r.push(postK.length > i && postK[i] !== undefined && postK[i] >= 0 ? (postK[i] === KNOWLEDGE_KEYS[i] ? 1 : 0) : '');
      }
      for (let i = 0; i < sCount; i++) {
        r.push(preS[i] !== undefined ? preS[i] : '');
      }
      for (let i = 0; i < sCount; i++) {
        r.push(postS[i] !== undefined ? postS[i] : '');
      }
      for (let i = 0; i < eCount; i++) {
        r.push(evalP5[i] !== undefined ? evalP5[i] : '');
      }
      r.push(s.evalPart5Avg !== undefined ? s.evalPart5Avg : '');
      r.push(s.preTestAt ? new Date(s.preTestAt).toLocaleDateString('th-TH') : '');
      r.push(s.postTestAt ? new Date(s.postTestAt).toLocaleDateString('th-TH') : '');

      return r.map((val) => {
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      }).join(',');
    });

    const csvContent = '\uFEFF' + [headers.map((h) => `"${h}"`).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const schoolVal = schoolTag ?? selectedSchool;
    const periodVal = periodTag ?? selectedPeriod;
    const schoolLabel = schoolVal !== 'all' ? schoolVal.replace(/[^a-zA-Z0-9ก-๙]/g, '_') : 'all';
    link.setAttribute('download', `health_detective_spss_binary_${schoolLabel}_${periodVal}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    recordActivity('📥 ส่งออก CSV (1/0)', `ดาวน์โหลด CSV สำหรับ SPSS (${list.length} คน)`);
  };

  // 1-Click Direct Excel (.xlsx) Exporter with All Sheets
  const handleExportExcel = (
    targetList?: StudentRecord[] | React.MouseEvent,
    targetAnalytics?: any,
    targetOptions?: { school?: string; period?: string; sheets?: typeof exportSheets }
  ) => {
    sfx.click();
    const list = Array.isArray(targetList) ? targetList : filteredStudents;
    const stats = Array.isArray(targetList) && targetAnalytics ? targetAnalytics : analytics;
    setIsExportingExcel(true);
    setTimeout(async () => {
      try {
        const errMsg = await exportFullExcelWorkbook(list, stats, {
          school: targetOptions?.school ?? selectedSchool,
          period: targetOptions?.period ?? selectedPeriod,
          sheets: targetOptions?.sheets,
        });
        if (errMsg) {
          sfx.wrong();
          setEditSuccessToast(`⚠️ ${errMsg}`);
          setTimeout(() => setEditSuccessToast(null), 3500);
        } else {
          recordActivity('📊 ส่งออก Excel', `ดาวน์โหลดไฟล์ .xlsx (${list.length} คน)`);
        }
      } finally {
        setIsExportingExcel(false);
      }
    }, 60);
  };

  // Toggle single admin setting with instant cloud sync
  const handleToggleSetting = (key: string, value: any) => {
    sfx.click();
    const next = {
      preTestEnabled: key === 'preTestEnabled' ? value : admin.preTestEnabled,
      postTestEnabled: key === 'postTestEnabled' ? value : admin.postTestEnabled,
      requirePreTestBeforePlaying: key === 'requirePreTestBeforePlaying' ? value : admin.requirePreTestBeforePlaying,
      allowBypassStages: key === 'allowBypassStages' ? value : admin.allowBypassStages,
      part2Enabled: key === 'part2Enabled' ? value : admin.part2Enabled,
      part3Enabled: key === 'part3Enabled' ? value : admin.part3Enabled,
      knowledgeQuestionCount: key === 'knowledgeQuestionCount' ? value : admin.knowledgeQuestionCount,
      part4Enabled: key === 'part4Enabled' ? value : admin.part4Enabled,
      part5Enabled: key === 'part5Enabled' ? value : admin.part5Enabled,
      finalExamEnabled: key === 'finalExamEnabled' ? value : admin.finalExamEnabled,
      dailyChallengeEnabled: key === 'dailyChallengeEnabled' ? value : admin.dailyChallengeEnabled,
      showExplanations: key === 'showExplanations' ? value : admin.showExplanations,
      randomizeQuestions: key === 'randomizeQuestions' ? value : admin.randomizeQuestions,
      googleSheetUrl: key === 'googleSheetUrl' ? value : admin.googleSheetUrl,
    };
    admin.updateSettings(next);
    saveAppSettingsToCloud(next, admin.activePasscode).then((ok) => {
      if (ok) {
        recordActivity('⚙️ ปรับสวิตช์ตั้งค่า', `ตั้งค่า "${key}" เป็น ${String(value)}`);
        setSaveSuccessMsg(true);
        setTimeout(() => setSaveSuccessMsg(false), 2500);
      }
    });
  };

  // Shared Pagination Controls for both "รายชื่อ & คะแนน" and "จัดการรายชื่อ"
  const renderPaginationBar = () => {
    if (filteredStudents.length === 0) return null;
    const goPage = (p: number) => {
      sfx.click();
      setCurrentPage(p);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    return (
      <div className="bg-white rounded-3xl p-3.5 shadow-sm border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="text-slate-600 text-xs text-center sm:text-left">
          แสดง{' '}
          <b className="text-blue-700 font-extrabold">
            {pageSize === 'all'
              ? `1 - ${filteredStudents.length}`
              : `${Math.min((currentPage - 1) * pageSize + 1, filteredStudents.length)} - ${Math.min(
                  currentPage * pageSize,
                  filteredStudents.length
                )}`}
          </b>{' '}
          จากทั้งหมด <b className="text-slate-900 font-extrabold">{filteredStudents.length}</b> คน
        </div>

        {pageSize !== 'all' && totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              onClick={() => goPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              ‹
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) =>
                  p === 1 ||
                  p === totalPages ||
                  (p >= currentPage - 1 && p <= currentPage + 1)
              )
              .map((p, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev && p - prev > 1;
                return (
                  <React.Fragment key={p}>
                    {showEllipsis && <span className="px-1 text-slate-400 font-bold">...</span>}
                    <button
                      type="button"
                      onClick={() => goPage(p)}
                      className={`w-8 h-8 rounded-xl font-bold text-xs transition-all ${
                        currentPage === p
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              type="button"
              onClick={() => goPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="w-8 h-8 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              ›
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 font-semibold">แสดงหน้าละ:</span>
          {[25, 50, 100, 'all'].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => {
                sfx.click();
                setPageSize(sz as any);
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                pageSize === sz
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 border border-transparent'
              }`}
            >
              {sz === 'all' ? 'ทั้งหมด' : sz}
            </button>
          ))}
        </div>
      </div>
    );
  };

  // =========================================================================
  // VIEW: Modern Mobile App Login Screen (Dribbble/iOS Style)
  // =========================================================================
  if (!admin.isTeacherAuthenticated && sessionStorage.getItem('hd_teacher_auth') !== '1') {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-sm bg-white rounded-3xl p-7 shadow-xl shadow-slate-200/60 border border-slate-100 text-center space-y-5">
          {/* Top Icon */}
          <div className="w-16 h-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-3xl shadow-sm mx-auto">
            👨‍🏫
          </div>

          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
              Teacher Admin Portal
            </span>
            <h1 className="text-xl font-display font-extrabold text-slate-900 mt-2">
              แดชบอร์ดอาจารย์ผู้สอน
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              โครงการวิจัยแชตบอตเกมมิฟิเคชัน ม.วลัยลักษณ์
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5 pt-1">
            <div>
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    setPassError(false);
                  }}
                  placeholder="กรุณากรอกรหัสผ่านอาจารย์"
                  className={`w-full pl-10 pr-10 py-3.5 rounded-2xl border text-center font-bold tracking-widest text-sm focus:outline-none transition-all ${
                    passError
                      ? 'border-rose-400 bg-rose-50 text-rose-800 ring-2 ring-rose-200'
                      : 'border-slate-200 bg-slate-50/80 text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-400 focus:border-blue-500'
                  }`}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm p-1 rounded-lg transition-colors"
                >
                  {showPasscode ? '🙈' : '👁️'}
                </button>
              </div>
              {passError && (
                <p className="text-xs font-bold text-rose-500 mt-1.5 animate-fade-in">
                  ❌ รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-display font-extrabold text-sm shadow-sm active:scale-98 transition-all flex items-center justify-center gap-2"
            >
              <span>🔓</span>
              <span>เข้าสู่แดชบอร์ด</span>
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={() => nav('/')}
              className="text-xs font-semibold text-slate-400 hover:text-slate-700 transition-colors inline-flex items-center gap-1"
            >
              <span>←</span>
              <span>กลับสู่หน้าแรกของเกม</span>
            </button>
          </div>
        </div>

        <div className="text-center text-[11px] text-slate-400 mt-6">
          Health Detective • ระบบฐานข้อมูลคลาวด์ความเร็วสูง Supabase
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: Main Teacher Admin Dashboard
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#F4F6FB] pb-12 sm:pb-16">
      {/* Modern Responsive Top Header (Phone / iPad / PC) - มีข้อความภาษาไทยชัดเจนทุกปุ่ม ไม่ใช้แต่อิโมจิ */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 shadow-sm">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Left: Title & Cloud Status */}
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center text-lg sm:text-xl shadow-sm flex-shrink-0">
                👨‍🏫
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Teacher Dashboard
                  </p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    ออนไลน์
                  </span>
                </div>
                <h1 className="font-display font-black text-slate-900 text-sm sm:text-base leading-tight truncate">
                  อาจารย์ผู้สอน ({analytics.total} คน)
                </h1>
              </div>
            </div>
          </div>

          {/* Right: Action Buttons (Clean, Non-Redundant across all devices) */}
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setShowTeacherGuide(true);
              }}
              title="เปิดคู่มือสอนใช้งานแดชบอร์ดอาจารย์"
              className="px-2 sm:px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/90 text-[11px] sm:text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1 sm:gap-1.5 active:scale-95"
            >
              <span>❓</span>
              <span className="truncate">คู่มือใช้งาน</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                handleRefreshData();
              }}
              disabled={isLoading}
              title="ดึงข้อมูลล่าสุดจากฐานข้อมูลคลาวด์"
              className="px-2 sm:px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/90 text-[11px] sm:text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1 sm:gap-1.5 active:scale-95"
            >
              <span className={isLoading ? 'animate-spin' : ''}>🔄</span>
              <span className="truncate">{isLoading ? 'กำลังโหลด' : 'รีเฟรชข้อมูล'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                nav('/');
              }}
              className="px-2 sm:px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] sm:text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1 sm:gap-1.5 active:scale-95"
              title="กลับไปหน้าแรกของเกม"
            >
              <span>🏠</span>
              <span className="truncate">กลับหน้าเกม</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.click();
                recordActivity('🚪 ออกจากระบบ', 'ออกจากหน้าแดชบอร์ดอาจารย์');
                admin.logoutTeacher();
                setPasscode('');
              }}
              className="px-2 sm:px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 active:scale-95"
              title="ออกจากระบบอาจารย์"
            >
              <span>🚪</span>
              <span className="truncate">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* 5-Tab Navigation Bar: Each tab has ONE clear job */}
        <div className="max-w-5xl mx-auto px-2.5 sm:px-6 pb-2">
          <div className="bg-slate-100/90 p-1 rounded-2xl grid grid-cols-5 gap-1">
            {[
              { id: 'hub', label: 'หน้าหลัก', shortLabel: 'หน้าหลัก', icon: '📊' },
              { id: 'analytics', label: 'รายชื่อ & คะแนน', shortLabel: 'คะแนน', icon: '👥', count: analytics.total },
              { id: 'manage', label: 'จัดการรายชื่อ', shortLabel: 'จัดการ', icon: '✏️' },
              { id: 'exam', label: 'จัดสอบ & ข้อสอบ', shortLabel: 'จัดสอบ', icon: '🎯' },
              { id: 'sheets', label: 'คลาวด์ & ส่งออก', shortLabel: 'ส่งออก', icon: '☁️' },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    sfx.click();
                    setActiveTab(tab.id as any);
                  }}
                  className={`py-2 px-1 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 ${
                    isActive
                      ? 'bg-white text-blue-600 shadow-sm font-extrabold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span className="text-sm sm:text-base leading-none">{tab.icon}</span>
                  <span className="sm:hidden text-[10px] leading-tight truncate max-w-full">{tab.shortLabel}</span>
                  <span className="hidden sm:inline whitespace-nowrap">{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`hidden md:inline-block px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                        isActive ? 'bg-blue-50 text-blue-700' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4 sm:space-y-5">
        {/* Load Test Active Banner & 1-Click Safe Cleanup */}
        {hasLoadTestData && (
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/90 border border-amber-200 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 shadow-sm animate-fade-in">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-amber-200/70 text-amber-900 flex items-center justify-center text-xl flex-shrink-0">
                🧪
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-display font-extrabold text-xs sm:text-sm text-amber-950">
                    ตรวจพบข้อมูลจำลองทดสอบ 1,600 คน ในระบบ
                  </p>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-extrabold text-[10px]">
                    โหมดทดสอบโหลด
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                  คุณครูสามารถทดสอบคลิกดูรายชื่อ, ค้นหา, สลับหน้า, และดาวน์โหลดไฟล์ Excel (.xlsx) ได้ทันที เมื่อทดสอบเสร็จสิ้นสามารถกดปุ่มล้างข้อมูลด้านขวาได้ทันที
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCleanupLoadTest}
              disabled={isCleaningLoadTest}
              className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white font-bold text-xs shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 flex-shrink-0"
            >
              <span>{isCleaningLoadTest ? '⏳' : '🧹'}</span>
              <span>{isCleaningLoadTest ? 'กำลังล้างข้อมูล...' : 'ล้างข้อมูลทดสอบ 1,600 คน'}</span>
            </button>
          </div>
        )}

        {/* Global Cloud Fetch Error Banner (Visible across all tabs) */}
        {fetchError && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2 shadow-sm animate-fade-in">
            <span className="font-medium">⚠️ {fetchError}</span>
            <button
              type="button"
              onClick={handleRefreshData}
              className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 font-bold text-amber-900 transition-colors"
            >
              ลองใหม่
            </button>
          </div>
        )}
        {/* =================================================================== */}
        {/* TAB 0: Modern Mobile / Tablet / PC Dashboard                        */}
        {/* =================================================================== */}
        {activeTab === 'hub' && (
          <div className="space-y-4 sm:space-y-5 animate-fade-in">
            {/* 1. HERO STATUS BANNER (บนสุดของหน้าหลัก) */}
            <div className="bg-gradient-to-br from-[#0284C7] to-[#0369A1] rounded-3xl p-5 sm:p-6 text-white shadow-sm border border-sky-400/30 space-y-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-blue-100 uppercase tracking-wider">
                    สถานะระบบปัจจุบัน
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold text-white backdrop-blur-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                    Supabase Live
                  </span>
                </div>
                <h2 className="text-lg sm:text-2xl font-display font-black text-white mt-1 leading-snug">
                  {currentPreset === 'public' && '🌐 โหมดเปิดบริการสู่สาธารณะ (Public 24 ชม.)'}
                  {currentPreset === 'pre_only' && '📝 โหมดสอบก่อนเรียน (Pre-test Only)'}
                  {currentPreset === 'gameplay' && '🎮 โหมดเรียนรู้เนื้อหา (Gameplay 1-8)'}
                  {currentPreset === 'post_only' && '🎯 โหมดสอบหลังเรียน (Post-test Mode)'}
                  {currentPreset === 'bypass_all' && '🔓 โหมดทดสอบอิสระ (Bypass All)'}
                  {currentPreset === 'custom' && '⚙️ โหมดกำหนดค่าเอง (Custom)'}
                </h2>
                <p className="text-xs text-white/90 mt-1 max-w-2xl leading-relaxed">
                  {currentPreset === 'public' && 'ผู้เรียนเข้าใช้งานได้ตลอด 24 ชม. ทำ Pre-test ➔ ด่าน 1-8 ➔ ปลดล็อก Post-test ➔ รับเกียรติบัตรอัตโนมัติ'}
                  {currentPreset === 'pre_only' && 'บังคับทำ Pre-test ก่อนเริ่มด่าน 1 และล็อก Post-test ไว้ก่อนสำหรับคุมสอบในห้อง'}
                  {currentPreset === 'gameplay' && 'ผู้เรียนตะลุยเนื้อหาด่าน 1-8 ตามลำดับ พร้อมพูดคุยกับ AI Chatbot'}
                  {currentPreset === 'post_only' && 'เปิดให้ทำ Post-test เมื่อผ่านด่านครบตามเกณฑ์ พร้อมออกเกียรติบัตรทันที'}
                  {currentPreset === 'bypass_all' && 'ปลดล็อกทุกด่านและข้อสอบ เพื่อให้อาจารย์และกรรมการตรวจทานระบบได้อิสระ'}
                  {currentPreset === 'custom' && 'เปิด-ปิดส่วนประกอบข้อสอบตามการตั้งค่าแบบละเอียด'}
                </p>
              </div>

              <div className="pt-3 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 text-white/95">
                  <span>ผู้เรียน: <b className="text-white font-mono text-sm">{analytics.total}</b> คน</span>
                  <span>·</span>
                  <span>เกียรติบัตร: <b className="text-amber-300 font-mono text-sm">{analytics.certCount}</b> ใบ</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('exam');
                    setExamSubTab('controls');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 font-display font-extrabold text-xs shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <span>⚡ ตั้งค่าโหมดสอบ</span>
                  <span>→</span>
                </button>
              </div>
            </div>

            {/* 2. ANALYTICS OVERVIEW + DONUT CHART */}
            {(() => {
              const totalCount = students.length;
              const certN = students.filter((s) => !!s.certificateNo).length;
              const postNoCertN = students.filter((s) => !s.certificateNo && s.postTestScore !== undefined).length;
              const preOnlyN = students.filter((s) => !s.certificateNo && s.postTestScore === undefined && s.preTestScore !== undefined).length;
              const notStartedN = Math.max(0, totalCount - certN - postNoCertN - preOnlyN);

              const slices = [
                { label: 'ได้เกียรติบัตรแล้ว', count: certN, color: '#10B981', dot: 'bg-emerald-500' },
                { label: 'ทำ Post-test แล้ว', count: postNoCertN, color: '#0284C7', dot: 'bg-sky-600' },
                { label: 'ทำ Pre-test (กำลังเรียน)', count: preOnlyN, color: '#F59E0B', dot: 'bg-amber-500' },
                { label: 'ยังไม่เริ่มทำแบบทดสอบ', count: notStartedN, color: '#CBD5E1', dot: 'bg-slate-300' },
              ];

              const r = 38;
              const circ = 2 * Math.PI * r;
              let acc = 0;

              return (
                <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200/80 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-display font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-1.5">
                        <span>📊</span> ผลสัมฤทธิ์ภาพรวม (Overview)
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        ทำครบทั้งก่อนและหลังเรียน N = <b>{analytics.pairedCount}</b> คน (จากทั้งหมด {totalCount} คน)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyResearchSummary}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] sm:text-xs font-bold transition-colors"
                    >
                      {copyResearchSuccess ? '✓ คัดลอกแล้ว' : '📋 คัดลอกสรุปบทที่ 4'}
                    </button>
                  </div>

                  {/* Donut Chart + Legend + 3 Score Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    {/* Left: SVG Donut Chart & Legend */}
                    <div className="md:col-span-6 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 flex flex-col sm:flex-row items-center gap-4">
                      <div className="relative w-32 h-32 flex-shrink-0">
                        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                          <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth="14" />
                          {totalCount > 0 &&
                            slices.map((sl) => {
                              if (sl.count <= 0) return null;
                              const len = (sl.count / totalCount) * circ;
                              const offset = acc;
                              acc += len;
                              return (
                                <circle
                                  key={sl.label}
                                  cx="50"
                                  cy="50"
                                  r={r}
                                  fill="none"
                                  stroke={sl.color}
                                  strokeWidth="14"
                                  strokeDasharray={`${len} ${circ}`}
                                  strokeDashoffset={-offset}
                                />
                              );
                            })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-lg font-display font-black text-slate-900 leading-none">
                            {totalCount}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 mt-0.5">คนทั้งหมด</span>
                        </div>
                      </div>

                      <div className="flex-1 w-full space-y-1.5 text-[11px]">
                        <p className="font-extrabold text-slate-700 text-xs mb-1">สัดส่วนความก้าวหน้าผู้เรียน</p>
                        {slices.map((sl) => {
                          const pct = totalCount > 0 ? Math.round((sl.count / totalCount) * 100) : 0;
                          return (
                            <div key={sl.label} className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${sl.dot}`} />
                                <span className="text-slate-600 truncate">{sl.label}</span>
                              </div>
                              <span className="font-mono font-bold text-slate-800 flex-shrink-0">
                                {sl.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right: 3 Score Cards */}
                    <div className="md:col-span-6 grid grid-cols-3 gap-2 text-center">
                      <div className="p-3 rounded-2xl bg-blue-50/60 border border-blue-100/70">
                        <p className="text-[10px] sm:text-[11px] font-bold text-slate-500">ก่อนเรียน (Pre)</p>
                        <p className="text-xl sm:text-2xl font-display font-black text-blue-600 mt-1">
                          {analytics.avgPre !== null ? `${analytics.avgPre}%` : '-'}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{analytics.preDoneCount} คน</p>
                      </div>

                      <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100/70">
                        <p className="text-[10px] sm:text-[11px] font-bold text-slate-500">หลังเรียน (Post)</p>
                        <p className="text-xl sm:text-2xl font-display font-black text-emerald-600 mt-1">
                          {analytics.avgPost !== null ? `${analytics.avgPost}%` : '-'}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{analytics.postDoneCount} คน</p>
                      </div>

                      <div className="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100/70">
                        <p className="text-[10px] sm:text-[11px] font-bold text-slate-500">พัฒนาการ (Gain)</p>
                        <p className="text-xl sm:text-2xl font-display font-black text-indigo-600 mt-1">
                          {analytics.avgDelta !== null ? `${analytics.avgDelta > 0 ? '+' : ''}${analytics.avgDelta}%` : '-'}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">เพิ่มขึ้นเฉลี่ย</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                    <div>Hake's ⟨g⟩: <b className="text-amber-700 font-mono">{analytics.hakeGainAvg !== null ? analytics.hakeGainAvg : '-'}</b></div>
                    <div>Cohen's d: <b className="text-purple-700 font-mono">{analytics.cohensD !== null ? analytics.cohensD : '-'}</b></div>
                    <div>ทักษะปฏิเสธ: <b className="text-slate-800 font-mono">{analytics.postSkillStats.mean || '-'}/100</b></div>
                    <div>ประเมินบอท: <b className="text-amber-600 font-mono">⭐ {analytics.evalStats.mean || '-'}/5.0</b></div>
                  </div>

                  {/* School / Institution & Grade Level Summary */}
                  {(() => {
                    const schoolMap = new Map<string, number>();
                    const gradeMap = new Map<string, number>();
                    students.forEach((s) => {
                      const sch = (s.school || '').trim() || 'ไม่ระบุสถาบัน';
                      schoolMap.set(sch, (schoolMap.get(sch) || 0) + 1);
                      const gr = (s.grade || '').trim() || 'ไม่ระบุชั้น';
                      gradeMap.set(gr, (gradeMap.get(gr) || 0) + 1);
                    });
                    const topSchools = Array.from(schoolMap.entries()).sort((a, b) => b[1] - a[1]);
                    const topGrades = Array.from(gradeMap.entries()).sort((a, b) => b[1] - a[1]);
                    const distinctSchoolCount = Array.from(schoolMap.keys()).filter((k) => k !== 'ไม่ระบุสถาบัน').length;

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {/* Left: Schools / Institutions */}
                        <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-100 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                              <span>🏫</span> สถาบัน / โรงเรียนที่เข้าร่วม
                            </p>
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold">
                              รวม {distinctSchoolCount || topSchools.length} แห่ง
                            </span>
                          </div>

                          {topSchools.length === 0 ? (
                            <p className="text-[11px] text-slate-400">ยังไม่มีข้อมูลสถาบัน</p>
                          ) : (
                            <div className="space-y-1.5">
                              {topSchools.slice(0, 5).map(([sch, cnt], idx) => {
                                const pct = totalCount > 0 ? Math.round((cnt / totalCount) * 100) : 0;
                                return (
                                  <button
                                    key={sch}
                                    type="button"
                                    onClick={() => {
                                      if (sch !== 'ไม่ระบุสถาบัน') {
                                        sfx.click();
                                        setSelectedSchool(sch);
                                        setActiveTab('analytics');
                                      }
                                    }}
                                    className="w-full text-left group"
                                    title={sch !== 'ไม่ระบุสถาบัน' ? `คลิกเพื่อดูรายชื่อจาก ${sch}` : undefined}
                                  >
                                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                                      <span className="font-semibold text-slate-700 group-hover:text-blue-700 truncate pr-2">
                                        {idx + 1}. {sch}
                                      </span>
                                      <span className="font-mono font-bold text-slate-800 flex-shrink-0">
                                        {cnt} คน <span className="text-slate-400 font-normal">({pct}%)</span>
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-sky-500 transition-all"
                                        style={{ width: `${Math.max(4, pct)}%` }}
                                      />
                                    </div>
                                  </button>
                                );
                              })}
                              {topSchools.length > 5 && (
                                <p className="text-[10px] text-slate-400 pt-0.5">
                                  และสถาบันอื่นๆ อีก {topSchools.length - 5} แห่ง
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Right: Grade Levels Horizontal Bar Chart */}
                        <div className="p-3.5 rounded-2xl bg-indigo-50/40 border border-indigo-100 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                              <span>🎓</span> สัดส่วนตามระดับชั้น
                            </p>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                              {topGrades.length} ระดับชั้น
                            </span>
                          </div>

                          {topGrades.length === 0 ? (
                            <p className="text-[11px] text-slate-400">ยังไม่มีข้อมูลระดับชั้น</p>
                          ) : (
                            <div className="space-y-1.5">
                              {topGrades.map(([gr, cnt], idx) => {
                                const pct = totalCount > 0 ? Math.round((cnt / totalCount) * 100) : 0;
                                const barColors = [
                                  'bg-indigo-500',
                                  'bg-violet-500',
                                  'bg-blue-500',
                                  'bg-teal-500',
                                  'bg-amber-500',
                                  'bg-slate-400',
                                ];
                                const barCls = barColors[idx % barColors.length];
                                return (
                                  <button
                                    key={gr}
                                    type="button"
                                    onClick={() => {
                                      if (gr !== 'ไม่ระบุชั้น') {
                                        sfx.click();
                                        setSelectedGrade(gr.startsWith('ปวช.') ? 'ปวช.' : gr);
                                        setActiveTab('analytics');
                                      }
                                    }}
                                    className="w-full text-left group"
                                    title={gr !== 'ไม่ระบุชั้น' ? `คลิกเพื่อดูรายชื่อชั้น ${gr}` : undefined}
                                  >
                                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                                      <span className="font-bold text-slate-700 group-hover:text-indigo-700 truncate pr-2">
                                        {gr}
                                      </span>
                                      <span className="font-mono font-bold text-slate-800 flex-shrink-0">
                                        {cnt} คน <span className="text-slate-400 font-normal">({pct}%)</span>
                                      </span>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-indigo-100/80 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all ${barCls}`}
                                        style={{ width: `${Math.max(4, pct)}%` }}
                                      />
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* 3. SERVICES ACTION GRID (โหมดการใช้งานจริง: สาธารณะ + 4 โหมดห้องเรียน) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-extrabold text-slate-700">
                  ⚡ สลับโหมดด่วน (แตะครั้งเดียวมีผลทันที)
                </h3>
                <span className="text-[11px] text-slate-400">ซิงค์ทุกเครื่องอัตโนมัติ</span>
              </div>

              {/* 2.1 FEATURED: โหมดเปิดสาธารณะ */}
              <div
                onClick={() => handleApplyPreset('public')}
                className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl cursor-pointer transition-all active:scale-[0.99] flex items-center justify-between gap-3 border ${
                  currentPreset === 'public'
                    ? 'bg-blue-50/60 border-blue-600 ring-2 ring-blue-100 shadow-sm'
                    : 'bg-white border-slate-200/90 hover:border-blue-300 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-xl sm:text-2xl shadow-sm flex-shrink-0 ${
                    currentPreset === 'public' ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-700'
                  }`}>
                    🌐
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display font-extrabold text-xs sm:text-sm text-slate-900">
                        โหมดเปิดสาธารณะ (24 ชม.)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px]">
                        ⭐ แนะนำ
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
                      เล่นตามขั้นตอนอัตโนมัติ: Pre-test ➔ ด่าน 1-8 ➔ Post-test ➔ เกียรติบัตร
                    </p>
                  </div>
                </div>

                <div className="flex-shrink-0">
                  {currentPreset === 'public' ? (
                    <span className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-blue-600 text-white text-[11px] sm:text-xs font-bold shadow-sm flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-white" />
                      <span>เปิดใช้อยู่</span>
                    </span>
                  ) : (
                    <span className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold">
                      เลือกโหมดนี้
                    </span>
                  )}
                </div>
              </div>

              {/* 2.2 4 โหมดควบคุมในห้องเรียน (2x2 on Phone, 4 cols on iPad/PC) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    key: 'pre_only',
                    icon: '📝',
                    title: 'คุมสอบก่อนเรียน',
                    sub: 'ทำเฉพาะ Pre-test',
                  },
                  {
                    key: 'gameplay',
                    icon: '🎮',
                    title: 'คุมเรียนในคาบ',
                    sub: 'เล่นด่าน 1-8 + AI',
                  },
                  {
                    key: 'post_only',
                    icon: '🎯',
                    title: 'คุมสอบหลังเรียน',
                    sub: 'เปิดสอบ Post-test',
                  },
                  {
                    key: 'bypass_all',
                    icon: '🔓',
                    title: 'ทดสอบอิสระ',
                    sub: 'ปลดล็อกทุกด่าน',
                  },
                ].map((m) => {
                  const isCurrent = currentPreset === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => handleApplyPreset(m.key as any)}
                      className={`p-3.5 rounded-2xl transition-all active:scale-95 text-left sm:text-center flex sm:flex-col items-center gap-2.5 sm:gap-1.5 relative border ${
                        isCurrent
                          ? 'bg-blue-50/40 border-blue-600 ring-2 ring-blue-100 shadow-sm'
                          : 'bg-white border-slate-200/80 shadow-sm hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-lg sm:text-xl shadow-sm flex-shrink-0 ${
                        isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {m.icon}
                      </div>
                      <div className="min-w-0">
                        <p className={`font-display font-extrabold text-xs truncate ${isCurrent ? 'text-blue-900' : 'text-slate-800'}`}>
                          {m.title}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                          {m.sub}
                        </p>
                      </div>
                      {isCurrent && (
                        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-blue-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. FAST EXPORT TOOLS (Balanced 2x2 on Phone, 4 cols on iPad/PC) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-extrabold text-slate-700">
                  ☁️ ส่งออกข้อมูล & ซิงค์คลาวด์ด่วน
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('sheets')}
                  className="text-[11px] font-bold text-blue-600 hover:underline"
                >
                  ดูเครื่องมือทั้งหมด →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={isExportingExcel}
                  className="p-3.5 sm:p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-sm transition-all text-left flex items-center gap-3 active:scale-95 border border-emerald-500/80"
                  title="ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ Excel (.xlsx) ครบ 4 ชีต"
                >
                  <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center text-xl flex-shrink-0">
                    <span className={isExportingExcel ? 'animate-spin' : ''}>📊</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold leading-tight truncate">
                      {isExportingExcel ? 'กำลังสร้างไฟล์...' : 'ไฟล์ Excel (.xlsx)'}
                    </p>
                    <p className="text-[10px] text-white/85 mt-0.5 truncate">
                      {isExportingExcel ? 'โปรดรอสักครู่' : 'ครบ 4 ชีตในปุ่มเดียว'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadBinaryCsv}
                  className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-indigo-300 transition-all text-left flex items-center gap-3 active:scale-95"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl flex-shrink-0">
                    📥
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-800 leading-tight truncate">ไฟล์ CSV (1/0)</p>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">สำหรับโปรแกรม SPSS</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleCopyTableToClipboard}
                  className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-300 transition-all text-left flex items-center gap-3 active:scale-95"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-xl flex-shrink-0">
                    📋
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-800 leading-tight truncate">
                      {copySuccess ? 'คัดลอกแล้ว!' : 'คัดลอกตาราง'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">กดวางใน Excel ทันที</p>
                  </div>
                </button>
              </div>
            </div>

            {/* 5. RECENT STUDENTS LIST */}
            <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="font-display font-extrabold text-slate-900 text-xs sm:text-sm">
                    👥 ผู้เรียนล่าสุด (Recent Students)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    แตะที่รายชื่อเพื่อดูผลสอบรายข้อและแก้ไขข้อมูล
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-extrabold flex items-center gap-1 transition-colors"
                >
                  <span>ดูทั้งหมด ({analytics.total})</span>
                  <span>→</span>
                </button>
              </div>

              {isLoading && students.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="p-3 rounded-2xl border border-slate-100 bg-slate-50/70 animate-pulse flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-200 flex-shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 bg-slate-200 rounded w-1/2" />
                        <div className="h-2.5 bg-slate-200/70 rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : students.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center space-y-1.5">
                  <p className="text-2xl">📝</p>
                  <p className="font-bold text-slate-700 text-xs sm:text-sm">ยังไม่มีข้อมูลผู้เรียนในระบบ</p>
                  <p className="text-[11px] text-slate-500">
                    เมื่อนักเรียนเริ่มทำแบบทดสอบก่อนเรียนหรือเข้าเล่นเกม รายชื่อจะปรากฏที่นี่อัตโนมัติ
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {students.slice(0, 6).map((s, idx) => (
                    <div
                      key={s.userIdHash || idx}
                      onClick={() => setSelectedStudent(s)}
                      className="p-3 rounded-2xl border border-slate-100 bg-slate-50/40 hover:border-blue-200 hover:bg-blue-50/30 transition-all flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-100/80 text-blue-700 font-display font-black flex items-center justify-center text-xs flex-shrink-0">
                          {s.nickname ? s.nickname.slice(0, 1) : idx + 1}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-xs truncate">
                            {s.realName} {s.nickname && s.nickname !== s.realName && `(${s.nickname})`}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">
                            ID: <b className="text-slate-700">{s.idCode || '-'}</b> · {s.grade}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0 text-right">
                        <span className="px-2 py-1 rounded-lg bg-blue-50 border border-blue-100 text-blue-800 text-[10px] font-bold">
                          Pre {s.preTestScore !== undefined ? `${s.preTestScore}%` : '-'}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Post {s.postTestScore !== undefined ? `${s.postTestScore}%` : '-'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1: Student Analytics & Progress (รายชื่อผู้เรียน & สถิติ)        */}
        {/* =================================================================== */}
        {activeTab === 'analytics' && (
          <div className="space-y-4 animate-fade-in">
            {/* 1. COMPACT STUDENT TOOLBAR (ย่อเหลือ 2 แถวหลัก + แผงตัวกรองพับเก็บได้) */}
            {(() => {
              const activeFilterCount =
                (selectedSchool !== 'all' ? 1 : 0) +
                (selectedPeriod !== 'all' ? 1 : 0) +
                (selectedGrade !== 'all' ? 1 : 0) +
                (statusFilter !== 'all' ? 1 : 0);
              const prePostCount = students.filter((s) => s.preTestScore !== undefined && s.postTestScore !== undefined).length;
              const preOnlyCount = students.filter((s) => s.preTestScore !== undefined && s.postTestScore === undefined).length;
              const certCount = students.filter((s) => !!s.certificateNo).length;
              const heroDoneCount = students.filter((s) => (s.heroStagesCount !== undefined ? s.heroStagesCount >= 8 : s.stagesCompletedCount >= 8)).length;

              return (
                <div className="bg-white rounded-3xl p-3.5 sm:p-4 shadow-sm border border-slate-100 space-y-2.5">
                  {/* Row 1: Search + Filter Drawer Toggle + Sort Dropdown */}
                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="🔍 ค้นหาชื่อจริง, ชื่อเล่น, รหัส ID..."
                        className="w-full pl-3.5 pr-8 py-2 text-xs rounded-2xl border border-slate-200 bg-slate-50/80 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition-all shadow-inner"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
                          aria-label="ล้างคำค้นหา"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.click();
                          setShowAdvancedFilter(!showAdvancedFilter);
                        }}
                        className={`px-3 py-2 rounded-2xl border text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                          showAdvancedFilter || activeFilterCount > 0
                            ? 'bg-blue-50 text-blue-700 border-blue-300 ring-1 ring-blue-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>🎛️</span>
                        <span>ตัวกรอง</span>
                        {activeFilterCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white leading-none">
                            {activeFilterCount}
                          </span>
                        )}
                        <span className="text-[10px] opacity-60">{showAdvancedFilter ? '▲' : '▼'}</span>
                      </button>

                      <select
                        value={sortBy}
                        onChange={(e) => {
                          sfx.click();
                          setSortBy(e.target.value as any);
                        }}
                        aria-label="จัดอันดับรายชื่อ"
                        className="px-3 py-2 text-xs font-bold rounded-2xl border border-amber-200 bg-amber-50/70 text-amber-900 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                      >
                        <option value="recent">🕒 เรียง: ล่าสุด</option>
                        <option value="post_desc">🏆 เรียง: Post-test สูงสุด</option>
                        <option value="xp_desc">⭐ เรียง: XP สูงสุด</option>
                        <option value="gain_desc">📈 เรียง: พัฒนาการสูงสุด</option>
                        <option value="name_asc">🔤 เรียง: ชื่อ ก–ฮ</option>
                      </select>
                    </div>
                  </div>

                  {/* Collapsible Filter Drawer: School, Time Period, Status, Grade */}
                  {showAdvancedFilter && (
                    <div className="p-3 bg-slate-50/90 rounded-2xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2 animate-fade-in">
                      <select
                        value={selectedSchool}
                        onChange={(e) => setSelectedSchool(e.target.value)}
                        aria-label="กรองตามโรงเรียน"
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                      >
                        <option value="all">🏫 ทุกโรงเรียน ({availableSchools.length} แห่ง)</option>
                        {availableSchools.map((sch) => (
                          <option key={sch} value={sch}>
                            🏫 {sch}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedPeriod}
                        onChange={(e) => setSelectedPeriod(e.target.value)}
                        aria-label="กรองตามช่วงเวลาสอบ"
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                      >
                        <option value="all">🕒 ทุกช่วงเวลา</option>
                        <option value="today_morning">☀️ วันนี้ — รอบเช้า (ก่อน 12:00)</option>
                        <option value="today_afternoon">🌤️ วันนี้ — รอบบ่าย (12:00 เป็นต้นไป)</option>
                        <option value="today">📅 วันนี้ (ทั้งวัน)</option>
                        <option value="7days">📅 7 วันล่าสุด</option>
                        <option value="30days">📅 30 วันล่าสุด</option>
                        <option value="custom">⚙️ กำหนดวันและเวลาเอง</option>
                      </select>

                      <select
                        value={statusFilter}
                        onChange={(e) => {
                          sfx.click();
                          setStatusFilter(e.target.value as any);
                        }}
                        aria-label="กรองตามสถานะการเรียน"
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                      >
                        <option value="all">👥 สถานะ: ทั้งหมด ({students.length})</option>
                        <option value="both">✨ ทำครบ Pre & Post ({prePostCount})</option>
                        <option value="pre_only">⏳ ค้าง Post-test ({preOnlyCount})</option>
                        <option value="certified">🏆 ได้เกียรติบัตร ({certCount})</option>
                        <option value="hero_done">🕹️ จบด่าน 1-8 ({heroDoneCount})</option>
                      </select>

                      <select
                        value={selectedGrade}
                        onChange={(e) => setSelectedGrade(e.target.value)}
                        aria-label="กรองตามระดับชั้น"
                        className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                      >
                        <option value="all">🎓 ทุกระดับชั้น</option>
                        <option value="ป.4">🎓 ป.4</option>
                        <option value="ป.5">🎓 ป.5</option>
                        <option value="ป.6">🎓 ป.6</option>
                        <option value="ม.1">🎓 ม.1</option>
                        <option value="ม.2">🎓 ม.2</option>
                        <option value="ม.3">🎓 ม.3</option>
                        <option value="ม.4">🎓 ม.4</option>
                        <option value="ม.5">🎓 ม.5</option>
                        <option value="ม.6">🎓 ม.6</option>
                        <option value="ปวช.">🎓 ปวช.</option>
                        <option value="อื่นๆ">🎓 อื่นๆ</option>
                      </select>
                    </div>
                  )}

                  {/* Custom Date + Time Range Picker (Shown when 'custom' is selected) */}
                  {selectedPeriod === 'custom' && (
                    <div className="p-3 bg-blue-50/50 rounded-2xl border border-blue-200/70 space-y-2 text-xs animate-fade-in">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-blue-800">
                          🕒 กำหนดช่วงวัน-เวลาสอบ (แยกตามคาบ/รอบสอบ)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPeriod('all');
                            setCustomStartDate('');
                            setCustomEndDate('');
                            setCustomStartTime('00:00');
                            setCustomEndTime('23:59');
                          }}
                          className="text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          ล้างช่วงเวลา
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 px-1.5">เริ่ม:</span>
                          <input
                            type="date"
                            value={customStartDate}
                            onChange={(e) => setCustomStartDate(e.target.value)}
                            className="flex-1 min-w-0 text-xs text-slate-700 focus:outline-none"
                          />
                          <input
                            type="time"
                            value={customStartTime}
                            onChange={(e) => setCustomStartTime(e.target.value)}
                            className="w-24 text-xs text-slate-700 border-l border-slate-200 pl-1.5 focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 px-1.5">ถึง:</span>
                          <input
                            type="date"
                            value={customEndDate}
                            onChange={(e) => setCustomEndDate(e.target.value)}
                            className="flex-1 min-w-0 text-xs text-slate-700 focus:outline-none"
                          />
                          <input
                            type="time"
                            value={customEndTime}
                            onChange={(e) => setCustomEndTime(e.target.value)}
                            className="w-24 text-xs text-slate-700 border-l border-slate-200 pl-1.5 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Row 2 (Footer): Count, Clear, View Mode Switcher & Excel Export */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-slate-500 font-medium">
                        แสดง <b className="text-blue-700 font-extrabold">{filteredStudents.length}</b> จาก {students.length} คน
                      </span>
                      {(searchQuery || activeFilterCount > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedSchool('all');
                            setSelectedPeriod('all');
                            setSelectedGrade('all');
                            setStatusFilter('all');
                            setCustomStartDate('');
                            setCustomEndDate('');
                            setCustomStartTime('00:00');
                            setCustomEndTime('23:59');
                          }}
                          className="px-2 py-1 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 text-[10px] font-bold transition-colors"
                        >
                          ✕ ล้างตัวกรอง
                        </button>
                      )}
                      <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/70">
                        <button
                          type="button"
                          onClick={() => setStudentViewMode('cards')}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${
                            studentViewMode === 'cards' || studentViewMode === 'auto'
                              ? 'bg-white text-blue-600 shadow-sm'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          🗂️ การ์ด
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudentViewMode('table')}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all ${
                            studentViewMode === 'table'
                              ? 'bg-white text-blue-600 shadow-sm'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          📋 ตาราง
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 flex items-center gap-1.5 transition-all shadow-sm"
                      title="ดาวน์โหลดไฟล์ Excel (.xlsx) ตามรายชื่อที่กรองและเรียงอันดับไว้"
                    >
                      <span>📊</span>
                      <span>โหลด Excel</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 2. COMPACT STATS STRIP + COLLAPSIBLE RESEARCH STATS */}
            <div className="bg-white rounded-3xl px-4 py-3 shadow-sm border border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-slate-500">
                    Pre เฉลี่ย: <b className="text-blue-700 font-extrabold">{analytics.avgPre !== null ? `${analytics.avgPre}%` : '-'}</b>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500">
                    Post เฉลี่ย: <b className="text-emerald-700 font-extrabold">{analytics.avgPost !== null ? `${analytics.avgPost}%` : '-'}</b>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500">
                    Gain: <b className="text-indigo-700 font-extrabold">{analytics.avgDelta !== null ? `${analytics.avgDelta > 0 ? '+' : ''}${analytics.avgDelta}%` : '-'}</b>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500">
                    🏆 เกียรติบัตร: <b className="text-amber-700 font-extrabold">{analytics.certCount}/{analytics.total}</b>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowResearchStats(!showResearchStats)}
                  className="px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200/80 flex items-center gap-1.5 transition-all"
                >
                  <span>📊 สถิติวิจัย (N={analytics.pairedCount})</span>
                  <span className="text-slate-400 font-mono text-[10px]">{showResearchStats ? '▲' : '▼'}</span>
                </button>
              </div>

              {/* Research Statistics Expanded Box */}
              {showResearchStats && (
                <div className="pt-2 space-y-3 animate-fade-in border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      สรุปข้อมูลเปรียบเทียบก่อน-หลังเรียนสำหรับนำไปเขียนเล่มวิจัย/วิทยานิพนธ์
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyResearchSummary}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                    >
                      <span>📋</span>
                      <span>{copyResearchSuccess ? 'คัดลอกสำเร็จ!' : 'คัดลอกสรุปสถิติใส่ Word'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    {/* Column 1 */}
                    <div className="bg-sky-50/70 border border-sky-100 rounded-2xl p-3 space-y-2">
                      <p className="font-extrabold text-sky-900">🎯 1. ผลสัมฤทธิ์ความรู้ ({PART3_KNOWLEDGE_QUESTIONS.length} ข้อ)</p>
                      <div className="space-y-1 text-slate-700 text-[11px]">
                        <div className="flex justify-between">
                          <span>ก่อนเรียน (Pre):</span>
                          <b>{analytics.pairedPreStats.str}%</b>
                        </div>
                        <div className="flex justify-between">
                          <span>หลังเรียน (Post):</span>
                          <b className="text-emerald-700">{analytics.pairedPostStats.str}%</b>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-sky-200">
                          <span>Mean Gain:</span>
                          <b className="text-indigo-700">
                            {analytics.pairedDeltaStats.mean >= 0 ? `+${analytics.pairedDeltaStats.mean}%` : `${analytics.pairedDeltaStats.mean}%`}
                          </b>
                        </div>
                      </div>
                    </div>

                    {/* Column 2 */}
                    <div className="bg-amber-50/70 border border-amber-100 rounded-2xl p-3 space-y-2">
                      <p className="font-extrabold text-amber-900">📈 2. ประสิทธิผล & ขนาดอิทธิพล</p>
                      <div className="space-y-1 text-slate-700 text-[11px]">
                        <div className="flex justify-between">
                          <span>Hake's Gain ⟨g⟩:</span>
                          <b className="text-amber-800">{analytics.hakeGainAvg !== null ? analytics.hakeGainAvg : '-'}</b>
                        </div>
                        <p className="text-[10px] text-amber-700">{analytics.hakeGainCategory}</p>
                        <div className="flex justify-between pt-1 border-t border-amber-200">
                          <span>Cohen's d:</span>
                          <b className="text-purple-700">{analytics.cohensD !== null ? analytics.cohensD : '-'}</b>
                        </div>
                        <p className="text-[10px] text-purple-700">{analytics.cohensCategory}</p>
                      </div>
                    </div>

                    {/* Column 3 */}
                    <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-3 space-y-2">
                      <p className="font-extrabold text-emerald-900">🛡️ 3. ทักษะปฏิเสธ & พึงพอใจ</p>
                      <div className="space-y-1 text-slate-700 text-[11px]">
                        <div className="flex justify-between">
                          <span>ทักษะก่อน:</span>
                          <b>{analytics.preSkillStats.str}</b>
                        </div>
                        <div className="flex justify-between">
                          <span>ทักษะหลัง:</span>
                          <b>{analytics.postSkillStats.str}</b>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-emerald-200">
                          <span>ความพึงพอใจบอท:</span>
                          <b className="text-amber-600">⭐ {analytics.evalStats.str}/5.0</b>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Empty State when no real students exist */}
            {filteredStudents.length === 0 && (
              <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 shadow-sm space-y-3">
                <span className="text-4xl">📝</span>
                <h3 className="font-display font-bold text-slate-800 text-base">
                  ยังไม่มีข้อมูลผู้เรียนที่ตรงกับเงื่อนไข
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  เมื่อนักเรียนเริ่มเข้าใช้งาน ทำแบบทดสอบก่อนเรียน หรือเล่นเกม ข้อมูลคะแนนและพัฒนาการจะปรากฏที่นี่ทันที
                </p>
              </div>
            )}

            {/* =============================================================== */}
            {/* 1.2 A: CARDS VIEW (1 col on Phone, 2 cols on Tablet/iPad/PC) */}
            {/* =============================================================== */}
            {filteredStudents.length > 0 && studentViewMode !== 'table' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {displayedStudents.map((s, idx) => {
                  const globalIdx = pageSize === 'all' ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
                  const isRankSort = sortBy === 'post_desc' || sortBy === 'pre_desc' || sortBy === 'gain_desc' || sortBy === 'xp_desc';
                  const rankBadge =
                    isRankSort && globalIdx === 1
                      ? { text: '🥇', cls: 'bg-amber-100 text-amber-800 border-amber-300 text-base' }
                      : isRankSort && globalIdx === 2
                      ? { text: '🥈', cls: 'bg-slate-200 text-slate-800 border-slate-300 text-base' }
                      : isRankSort && globalIdx === 3
                      ? { text: '🥉', cls: 'bg-orange-100 text-orange-800 border-orange-300 text-base' }
                      : { text: `#${globalIdx}`, cls: 'bg-blue-50 text-blue-700 border-blue-100 text-xs' };
                  return (
                  <div
                    key={s.userIdHash || idx}
                    onClick={() => setSelectedStudent(s)}
                    className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80 space-y-3 cursor-pointer hover:border-blue-300 active:scale-[0.99] transition-all flex flex-col justify-between"
                  >
                    {/* Row 1: Student avatar + name + cert */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-10 h-10 rounded-2xl font-display font-black flex items-center justify-center flex-shrink-0 border ${rankBadge.cls}`}>
                          {rankBadge.text}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                            {s.realName} {s.nickname && s.nickname !== s.realName && `(${s.nickname})`}
                          </h4>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            ID: <b className="text-blue-700">{s.idCode || '-'}</b> · {s.grade} · {s.school}
                          </p>
                        </div>
                      </div>

                      {s.certificateNo ? (
                        <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200/80 flex items-center gap-1 flex-shrink-0">
                          🏆 {s.certificateNo.slice(-4)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 bg-slate-50 border border-slate-200/60 px-2 py-0.5 rounded-full flex-shrink-0">
                          กำลังเรียน
                        </span>
                      )}
                    </div>

                    {/* Row 2: 3 Score Pillars */}
                    <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-50/90 p-2.5 rounded-2xl border border-slate-100">
                      <div>
                        <p className="text-[10px] text-slate-500 font-bold">ก่อนเรียน (Pre)</p>
                        <p className="font-display font-black text-sm text-blue-600 mt-0.5">
                          {s.preTestScore !== undefined ? `${s.preTestScore}%` : '-'}
                        </p>
                      </div>
                      <div className="border-x border-slate-200/70">
                        <p className="text-[10px] text-slate-500 font-bold">หลังเรียน (Post)</p>
                        <p className="font-display font-black text-sm text-emerald-600 mt-0.5">
                          {s.postTestScore !== undefined ? `${s.postTestScore}%` : '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500 font-bold">พัฒนาการ</p>
                        <p className={`font-display font-black text-sm mt-0.5 ${
                          s.gainDelta !== undefined && s.gainDelta >= 0 ? 'text-indigo-600' : 'text-rose-600'
                        }`}>
                          {s.gainDelta !== undefined ? `${s.gainDelta > 0 ? '+' : ''}${s.gainDelta}%` : '-'}
                        </p>
                      </div>
                    </div>

                    {/* Row 3: Action Buttons */}
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span className="text-[11px] text-slate-500 font-medium">
                        🎮 ด่าน {s.stagesCompletedCount}/{s.totalStages || 20} · <b className="text-slate-700">{(s.totalXP ?? 0).toLocaleString()} XP</b>
                      </span>
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => handleOpenEdit(s, e)}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200/80 transition-colors"
                        >
                          ✏️ แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteStudent(s, e)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold border border-rose-200/80 transition-colors"
                          title="ลบข้อมูล"
                        >
                          🗑️ ลบ
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {/* =============================================================== */}
            {/* 1.2 B: RESPONSIVE TABLE VIEW (Phone / Tablet / iPad / PC)        */}
            {/* =============================================================== */}
            {filteredStudents.length > 0 && studentViewMode === 'table' && (
              <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] sm:text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 whitespace-nowrap">
                        <th className="py-2.5 px-2.5 sm:px-3 text-center">อันดับ</th>
                        <th className="py-2.5 px-2.5 sm:px-3">รหัส</th>
                        <th className="py-2.5 px-2.5 sm:px-3">ชื่อ-นามสกุล</th>
                        <th className="hidden lg:table-cell py-2.5 px-3">ชื่อเล่น</th>
                        <th className="hidden sm:table-cell py-2.5 px-2">ชั้น</th>
                        <th
                          onClick={() => setSortBy('pre_desc')}
                          className="py-2.5 px-2 sm:px-3 text-center cursor-pointer hover:text-blue-600 select-none"
                          title="คลิกเพื่อเรียงตามคะแนน Pre-test"
                        >
                          Pre {sortBy === 'pre_desc' ? '▼' : ''}
                        </th>
                        <th className="hidden lg:table-cell py-2.5 px-3 text-center">ทักษะก่อน</th>
                        <th
                          onClick={() => setSortBy((prev) => (prev === 'post_desc' ? 'post_asc' : 'post_desc'))}
                          className="py-2.5 px-2 sm:px-3 text-center cursor-pointer hover:text-blue-600 select-none"
                          title="คลิกเพื่อเรียงตามคะแนน Post-test"
                        >
                          Post {sortBy === 'post_desc' ? '▼' : sortBy === 'post_asc' ? '▲' : ''}
                        </th>
                        <th className="hidden lg:table-cell py-2.5 px-3 text-center">ทักษะหลัง</th>
                        <th
                          onClick={() => setSortBy('gain_desc')}
                          className="py-2.5 px-2 sm:px-3 text-center cursor-pointer hover:text-blue-600 select-none"
                          title="คลิกเพื่อเรียงตามพัฒนาการ"
                        >
                          Gain {sortBy === 'gain_desc' ? '▼' : ''}
                        </th>
                        <th className="hidden md:table-cell py-2.5 px-2 text-center">ด่าน</th>
                        <th
                          onClick={() => setSortBy('xp_desc')}
                          className="hidden sm:table-cell py-2.5 px-3 text-right cursor-pointer hover:text-blue-600 select-none"
                          title="คลิกเพื่อเรียงตามคะแนน XP"
                        >
                          XP {sortBy === 'xp_desc' ? '▼' : ''}
                        </th>
                        <th className="hidden lg:table-cell py-2.5 px-3 text-center">ประเมิน</th>
                        <th className="hidden md:table-cell py-2.5 px-3 text-center">เกียรติบัตร</th>
                        <th className="py-2.5 px-2.5 text-center">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedStudents.map((s, idx) => {
                        const globalIdx = pageSize === 'all' ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
                        const isRankSort = sortBy === 'post_desc' || sortBy === 'pre_desc' || sortBy === 'gain_desc' || sortBy === 'xp_desc';
                        const rankLabel =
                          isRankSort && globalIdx === 1 ? '🥇' :
                          isRankSort && globalIdx === 2 ? '🥈' :
                          isRankSort && globalIdx === 3 ? '🥉' :
                          globalIdx;
                        return (
                        <tr
                          key={s.userIdHash || idx}
                          onClick={() => setSelectedStudent(s)}
                          className="hover:bg-sky-50/40 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-2.5 sm:px-3 text-center font-bold text-slate-500 whitespace-nowrap">
                            {rankLabel}
                          </td>
                          <td className="py-2.5 px-2.5 sm:px-3 font-extrabold text-blue-700 whitespace-nowrap">
                            {s.idCode || '-'}
                          </td>
                          <td className="py-2.5 px-2.5 sm:px-3 font-semibold text-slate-800 max-w-[130px] sm:max-w-[200px] truncate">
                            {s.realName || '-'}
                          </td>
                          <td className="hidden lg:table-cell py-2.5 px-3 text-slate-600 whitespace-nowrap">{s.nickname || '-'}</td>
                          <td className="hidden sm:table-cell py-2.5 px-2 font-medium text-slate-600 whitespace-nowrap">{s.grade || '-'}</td>
                          <td className="py-2.5 px-2 sm:px-3 text-center whitespace-nowrap">
                            {s.preTestScore !== undefined ? (
                              <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 font-bold border border-sky-200">
                                {s.preTestScore}%
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="hidden lg:table-cell py-2.5 px-3 text-center font-semibold text-slate-700">
                            {s.preTestSkillScore !== undefined ? s.preTestSkillScore : '-'}
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center whitespace-nowrap">
                            {s.postTestScore !== undefined ? (
                              <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                {s.postTestScore}%
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="hidden lg:table-cell py-2.5 px-3 text-center font-semibold text-slate-700">
                            {s.postTestSkillScore !== undefined ? s.postTestSkillScore : '-'}
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center font-extrabold whitespace-nowrap">
                            {s.gainDelta !== undefined ? (
                              <span
                                className={`px-1.5 sm:px-2 py-0.5 rounded-md ${
                                  s.gainDelta >= 0
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {s.gainDelta > 0 ? `+${s.gainDelta}%` : `${s.gainDelta}%`}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="hidden md:table-cell py-2.5 px-2 text-center text-slate-600 font-semibold whitespace-nowrap">
                            {s.stagesCompletedCount}/{s.totalStages}
                          </td>
                          <td className="hidden sm:table-cell py-2.5 px-3 text-right font-display font-bold text-blue-800 whitespace-nowrap">
                            {(s.totalXP ?? 0).toLocaleString()}
                          </td>
                          <td className="hidden lg:table-cell py-2.5 px-3 text-center font-semibold text-amber-700 whitespace-nowrap">
                            {s.evalPart5Avg !== undefined ? `⭐ ${s.evalPart5Avg}` : '-'}
                          </td>
                          <td className="hidden md:table-cell py-2.5 px-3 text-center whitespace-nowrap">
                            {s.certificateNo ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                                ✓ {s.certificateNo.slice(-4)}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => handleOpenEdit(s, e)}
                                className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-bold transition-colors"
                                title="แก้ไขข้อมูล"
                              >
                                ✏️
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteStudent(s, e)}
                                className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold transition-colors"
                                title="ลบข้อมูล"
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* PAGINATION CONTROLS */}
            {renderPaginationBar()}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB: Student Management (เพิ่ม / แก้ไข / ลบรายชื่อนักศึกษา แยกเฉพาะ)  */}
        {/* =================================================================== */}
        {activeTab === 'manage' && (
          <div className="space-y-4 animate-fade-in">
            {/* Top Bar: Search + School + Add Student */}
            <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h2 className="font-display font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                    <span>✏️</span> จัดการรายชื่อนักศึกษา ({students.length} คน)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    เพิ่มรายชื่อใหม่, แก้ไขข้อมูลส่วนตัว หรือเลือกติ๊กลบหลายรายการพร้อมกัน
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setImportRows([]);
                      setImportFileName('');
                      setImportError(null);
                      setShowImportModal(true);
                    }}
                    className="px-3.5 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    <span>📥</span>
                    <span>นำเข้า Excel/CSV</span>
                  </button>

                  <button
                    type="button"
                    onClick={openAddStudentModal}
                    className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    <span>➕</span>
                    <span>เพิ่มนักศึกษาเข้าระบบ</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍 ค้นหาชื่อ, ชื่อเล่น, รหัส ID..."
                    className="w-full pl-3.5 pr-8 py-2 text-xs rounded-2xl border border-slate-200 bg-slate-50 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <select
                  value={selectedSchool}
                  onChange={(e) => setSelectedSchool(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-2xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                >
                  <option value="all">🏫 ทุกโรงเรียน ({availableSchools.length} แห่ง)</option>
                  {availableSchools.map((sch) => (
                    <option key={sch} value={sch}>
                      🏫 {sch}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bulk Selection Bar */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const pageHashes = displayedStudents.map((s) => s.userIdHash).filter(Boolean);
                      const allSelected = pageHashes.length > 0 && pageHashes.every((h) => selectedHashes.includes(h));
                      if (allSelected) {
                        setSelectedHashes((prev) => prev.filter((h) => !pageHashes.includes(h)));
                      } else {
                        setSelectedHashes((prev) => Array.from(new Set([...prev, ...pageHashes])));
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors"
                  >
                    {displayedStudents.length > 0 &&
                    displayedStudents.every((s) => selectedHashes.includes(s.userIdHash))
                      ? '☐ ยกเลิกเลือกหน้านี้'
                      : '☑️ เลือกทั้งหมดในหน้านี้'}
                  </button>
                  <span className="text-[11px] text-slate-500">
                    เลือกแล้ว <b className="text-rose-600 font-extrabold">{selectedHashes.length}</b> คน
                  </span>
                </div>

                <button
                  type="button"
                  disabled={selectedHashes.length === 0 || isBulkDeleting}
                  onClick={handleBulkDelete}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold transition-all shadow-sm"
                >
                  {isBulkDeleting ? '⏳ กำลังลบ...' : `🗑️ ลบที่เลือก (${selectedHashes.length})`}
                </button>
              </div>
            </div>

            {/* Clean Student List for Management */}
            {displayedStudents.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 shadow-sm space-y-2">
                <p className="text-3xl">📝</p>
                <p className="font-bold text-slate-800 text-sm">ไม่พบรายชื่อนักศึกษา</p>
                <p className="text-xs text-slate-500">ลองเปลี่ยนคำค้นหา หรือกดปุ่ม "➕ เพิ่มนักศึกษาเข้าระบบ" ด้านบน</p>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm divide-y divide-slate-100 overflow-hidden">
                {displayedStudents.map((s, idx) => {
                  const globalIdx = pageSize === 'all' ? idx + 1 : (currentPage - 1) * pageSize + idx + 1;
                  const isSelected = selectedHashes.includes(s.userIdHash);
                  return (
                    <div
                      key={s.userIdHash || idx}
                      onClick={() => toggleSelectHash(s.userIdHash)}
                      className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected ? 'bg-rose-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectHash(s.userIdHash)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 rounded accent-rose-600 flex-shrink-0 cursor-pointer"
                        />
                        <span className="text-xs font-mono font-bold text-slate-400 w-7 flex-shrink-0">
                          #{globalIdx}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                            {s.realName} {s.nickname && s.nickname !== s.realName && `(${s.nickname})`}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            ID: <b className="text-blue-700">{s.idCode || '-'}</b> · {s.grade} · {s.school}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => handleOpenEdit(s, e)}
                          title="แก้ไขข้อมูล"
                          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1"
                        >
                          <span>✏️</span>
                          <span className="hidden sm:inline">แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteStudent(s, e)}
                          title="ลบข้อมูล"
                          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-xs font-bold transition-colors flex items-center gap-1"
                        >
                          <span>🗑️</span>
                          <span className="hidden sm:inline">ลบ</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PAGINATION CONTROLS */}
            {renderPaginationBar()}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: Exam Controls & Item Analysis (รวมโหมดจัดสอบ + วิเคราะห์ข้อสอบ) */}
        {/* =================================================================== */}
        {activeTab === 'exam' && (
          <div className="space-y-4 sm:space-y-5 animate-fade-in">
            {/* Top 2-Option Mode Switcher */}
            <div className="max-w-md mx-auto bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-sm grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setExamSubTab('controls');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  examSubTab === 'controls'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>⚡</span>
                <span>โหมดจัดสอบ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setExamSubTab('item_analysis');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  examSubTab === 'item_analysis'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>🎯</span>
                <span>วิเคราะห์ผลข้อสอบ</span>
              </button>
            </div>

        {examSubTab === 'item_analysis' && (
          <div className="space-y-4 sm:space-y-5">
            {/* Sub-tabs & Export Bar for Item Analysis */}
            <div className="bg-white p-3.5 sm:p-4 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
              {/* Row 1: 3-Column Sub-tab Switcher (Fits 100% on Phone, iPad, PC) */}
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100/90 p-1 rounded-2xl">
                {[
                  { id: 'knowledge', label: `🎯 ความรู้ (${PART3_KNOWLEDGE_QUESTIONS.length} ข้อ)`, shortLabel: `🎯 ความรู้ (${PART3_KNOWLEDGE_QUESTIONS.length})` },
                  { id: 'skills', label: `🛡️ ทักษะปฏิเสธ (${PART4_REFUSAL_SKILLS.length} ข้อ)`, shortLabel: `🛡️ ทักษะ (${PART4_REFUSAL_SKILLS.length})` },
                  { id: 'app_eval', label: `⭐ ประเมินบอท (${PART5_CHATBOT_EVALUATION.length} ข้อ)`, shortLabel: `⭐ ประเมิน (${PART5_CHATBOT_EVALUATION.length})` },
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      sfx.click();
                      setItemAnalysisSubTab(st.id as any);
                    }}
                    className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all text-center truncate ${
                      itemAnalysisSubTab === st.id
                        ? 'bg-blue-600 text-white shadow-sm font-extrabold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <span className="sm:hidden">{st.shortLabel}</span>
                    <span className="hidden sm:inline">{st.label}</span>
                  </button>
                ))}
              </div>

              {/* Row 2: School Filter + SPSS Quick Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {availableSchools.length > 1 ? (
                  <div className="w-full sm:w-52">
                    <select
                      value={selectedSchool}
                      onChange={(e) => setSelectedSchool(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                    >
                      <option value="all">🏫 ทุกโรงเรียน ({availableSchools.length} แห่ง)</option>
                      {availableSchools.map((sch) => (
                        <option key={sch} value={sch}>
                          🏫 {sch}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 font-medium">
                    ส่งออกข้อมูลวิเคราะห์รายข้อ (SPSS / Excel):
                  </span>
                )}

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="px-2.5 py-2 sm:py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 flex items-center justify-center gap-1 transition-all shadow-sm"
                  >
                    <span>📊</span>
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyItemAnalysis}
                    className="px-2.5 py-2 sm:py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold hover:bg-sky-100 flex items-center justify-center gap-1 transition-all"
                  >
                    <span>📋</span>
                    <span>{copyItemAnalysisSuccess ? 'คัดลอกแล้ว!' : 'คัดลอกตารางรายข้อ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBinaryToClipboard}
                    className="px-2.5 py-2 sm:py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 flex items-center justify-center gap-1 transition-all"
                  >
                    <span>📋</span>
                    <span>{copyBinarySuccess ? 'คัดลอก 1/0 แล้ว!' : 'คัดลอก 1/0 (SPSS)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBinaryCsv}
                    className="px-2.5 py-2 sm:py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-200 flex items-center justify-center gap-1 transition-all"
                  >
                    <span>📥</span>
                    <span>CSV 1/0</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sub-tab 1: Knowledge Questions & Distractor Breakdown */}
            {itemAnalysisSubTab === 'knowledge' && (
              <div className="space-y-4">
                {/* Information Header Card - Light Theme */}
                <div className="bg-white rounded-3xl p-5 shadow-sm space-y-2 border border-slate-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base sm:text-lg font-display font-extrabold text-slate-900 flex items-center gap-2">
                        <span>🎯</span> การวิเคราะห์ข้อสอบรายข้อและความถี่ตัวเลือก (ถูก / ผิด)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        คำนวณจากผู้เรียนกลุ่มนี้ {filteredStudents.length} คน (ทำ Pre-test {itemAnalysisData[0]?.preTotal || 0} คน / ทำ Post-test {itemAnalysisData[0]?.postTotal || 0} คน)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="flex items-center gap-1.5 bg-sky-50 border border-sky-200 text-sky-700 px-2.5 py-1 rounded-xl">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> ก่อนเรียน (Pre)
                      </span>
                      <span className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-1 rounded-xl">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> หลังเรียน (Post)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Knowledge Question Cards */}
                <div className="space-y-4">
                  {itemAnalysisData.map((item) => {
                    // Difficulty index (p) calculation
                    const preP = item.prePct !== null ? (item.prePct / 100).toFixed(2) : null;
                    const postP = item.postPct !== null ? (item.postPct / 100).toFixed(2) : null;

                    return (
                      <div
                        key={item.no}
                        className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-4 transition-all hover:border-blue-200"
                      >
                        {/* Top: Question No, Metrics Badges */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="space-y-1 max-w-2xl">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-xl bg-blue-100 text-blue-800 font-extrabold text-xs">
                                ข้อที่ {item.no} จาก {PART3_KNOWLEDGE_QUESTIONS.length}
                              </span>
                              <span className="text-[11px] text-slate-500 font-medium">
                                (คำตอบที่ถูกต้อง: <b className="text-emerald-700">{item.correctChoiceLabel}</b>)
                              </span>
                            </div>
                            <h3 className="font-bold text-slate-900 text-sm leading-snug">
                              {item.question.question}
                            </h3>
                          </div>

                          {/* Scores & Difficulty Stats */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <div className="px-3 py-1.5 rounded-2xl bg-sky-50 border border-sky-100 text-center">
                              <p className="text-[10px] text-sky-700 font-bold">Pre-test (ก่อน)</p>
                              <p className="font-display font-extrabold text-sky-900 text-sm">
                                {item.prePct !== null ? `${item.prePct}%` : '-'}
                              </p>
                              <p className="text-[9px] text-sky-600 font-medium">
                                ถูก {item.preCorrectCount}/{item.preTotal} คน (p={preP || '-'})
                              </p>
                            </div>

                            <div className="px-3 py-1.5 rounded-2xl bg-emerald-50 border border-emerald-100 text-center">
                              <p className="text-[10px] text-emerald-700 font-bold">Post-test (หลัง)</p>
                              <p className="font-display font-extrabold text-emerald-900 text-sm">
                                {item.postPct !== null ? `${item.postPct}%` : '-'}
                              </p>
                              <p className="text-[9px] text-emerald-600 font-medium">
                                ถูก {item.postCorrectCount}/{item.postTotal} คน (p={postP || '-'})
                              </p>
                            </div>

                            <div className="px-3 py-1.5 rounded-2xl bg-indigo-50 border border-indigo-100 text-center">
                              <p className="text-[10px] text-indigo-700 font-bold">พัฒนาการ (Δ)</p>
                              <p
                                className={`font-display font-extrabold text-sm ${
                                  item.deltaPct !== null && item.deltaPct >= 0
                                    ? 'text-emerald-600'
                                    : 'text-rose-600'
                                }`}
                              >
                                {item.deltaPct !== null
                                  ? `${item.deltaPct > 0 ? '+' : ''}${item.deltaPct}%`
                                  : '-'}
                              </p>
                              <p className="text-[9px] text-indigo-600 font-medium">
                                {item.deltaPct !== null && item.deltaPct > 0 ? 'ความรู้เพิ่มขึ้น' : 'คงที่ / ลดลง'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Correct Answer Highlight Banner */}
                        <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2 text-xs">
                          <span className="text-emerald-600 font-bold text-sm leading-none mt-0.5">✓</span>
                          <div>
                            <span className="font-bold text-emerald-900 mr-1.5">เฉลยข้อที่ถูกต้อง:</span>
                            <span className="font-extrabold text-emerald-800 underline mr-1.5">
                              {item.correctChoiceLabel}
                            </span>
                            {item.question.explain && (
                              <span className="text-emerald-950 font-medium ml-1">
                                — {item.question.explain}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Breakdown per choice */}
                        <div className="space-y-3 pt-1">
                          <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                            <span>📊</span> สัดส่วนนักเรียนที่เลือกแต่ละข้อ (เปรียบเทียบก่อนเรียน vs หลังเรียน):
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {item.question.choices.map((choiceText, cIdx) => {
                              const isCorrect = cIdx === item.correctIndex;
                              const preCnt = item.preDist[cIdx];
                              const prePct = item.preDistPct[cIdx];
                              const postCnt = item.postDist[cIdx];
                              const postPct = item.postDistPct[cIdx];

                              return (
                                <div
                                  key={cIdx}
                                  className={`p-3.5 rounded-2xl border transition-all ${
                                    isCorrect
                                      ? 'bg-emerald-50/40 border-emerald-300 ring-1 ring-emerald-200'
                                      : 'bg-slate-50/70 border-slate-200/80'
                                  }`}
                                >
                                  {/* Choice Title */}
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex items-start gap-2">
                                      <span
                                        className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                                          isCorrect
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {choiceText === 'ถูก' ? '✓' : choiceText === 'ผิด' ? '✗' : cIdx + 1}
                                      </span>
                                      <span
                                        className={`text-xs leading-snug ${
                                          isCorrect ? 'font-bold text-slate-900' : 'text-slate-700'
                                        }`}
                                      >
                                        {choiceText}
                                      </span>
                                    </div>
                                    {isCorrect && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold whitespace-nowrap flex-shrink-0">
                                        ✓ คำตอบถูก (1)
                                      </span>
                                    )}
                                  </div>

                                  {/* Dual Bars: Pre vs Post */}
                                  <div className="space-y-1.5 text-[11px]">
                                    {/* Pre-test bar */}
                                    <div className="space-y-0.5">
                                      <div className="flex justify-between text-slate-500 font-medium">
                                        <span>ก่อนเรียน (Pre):</span>
                                        <span className="font-bold text-sky-800">
                                          {preCnt} คน ({prePct}%)
                                        </span>
                                      </div>
                                      <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-sky-500 h-full rounded-full transition-all duration-500"
                                          style={{ width: `${prePct}%` }}
                                        />
                                      </div>
                                    </div>

                                    {/* Post-test bar */}
                                    <div className="space-y-0.5">
                                      <div className="flex justify-between text-slate-500 font-medium">
                                        <span>หลังเรียน (Post):</span>
                                        <span className="font-bold text-emerald-800">
                                          {postCnt} คน ({postPct}%)
                                        </span>
                                      </div>
                                      <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                                          style={{ width: `${postPct}%` }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Explanation Note */}
                        {item.question.explain && (
                          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 leading-relaxed">
                            <span className="font-bold text-slate-800 mr-1.5">💡 คำอธิบายเชิงวิชาการ:</span>
                            {item.question.explain}
                            {item.question.source && (
                              <span className="block mt-1 text-[10px] text-slate-400">
                                📚 แหล่งอ้างอิง: {item.question.source}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sub-tab 2: Refusal Skills (20 Items) */}
            {itemAnalysisSubTab === 'skills' && (
              <div className="space-y-3.5">
                <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-1">
                  <h2 className="text-sm sm:text-base font-display font-extrabold text-slate-900 flex items-center gap-2">
                    <span>🛡️</span> การประเมินทักษะการปฏิเสธบุหรี่ไฟฟ้า ({PART4_REFUSAL_SKILLS.length} ข้อ)
                  </h2>
                  <p className="text-xs text-slate-500">
                    เกณฑ์ Likert Scale 1 - 5 ระดับ เปรียบเทียบค่าเฉลี่ยก่อนเรียน (Pre) และหลังเรียน (Post)
                  </p>
                </div>

                {/* Mobile & iPad Card View */}
                <div className="grid grid-cols-1 md:hidden gap-2.5">
                  {refusalSkillsAnalysis.map((sk) => (
                    <div
                      key={sk.no}
                      className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm space-y-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-extrabold text-xs flex-shrink-0">
                          ข้อ {sk.no}
                        </span>
                        <p className="text-xs font-bold text-slate-800 leading-snug">
                          {sk.item.text}
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-50 p-2 rounded-xl border border-slate-100 text-[11px]">
                        <div>
                          <span className="text-[10px] text-slate-400 block">ก่อนเรียน</span>
                          <b className="text-sky-700">{sk.preAvg !== null ? sk.preAvg.toFixed(2) : '-'}</b>
                        </div>
                        <div className="border-x border-slate-200/70">
                          <span className="text-[10px] text-slate-400 block">หลังเรียน</span>
                          <b className="text-emerald-700">{sk.postAvg !== null ? sk.postAvg.toFixed(2) : '-'}</b>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">ผลต่าง (Δ)</span>
                          <b className={sk.delta !== null && sk.delta >= 0 ? 'text-indigo-700' : 'text-rose-600'}>
                            {sk.delta !== null ? (sk.delta > 0 ? `+${sk.delta.toFixed(2)}` : sk.delta.toFixed(2)) : '-'}
                          </b>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                          <th className="py-3 px-3 text-center w-12">ข้อ</th>
                          <th className="py-3 px-3">ข้อคำถามทักษะการปฏิเสธ</th>
                          <th className="py-3 px-3 text-center w-28">ก่อนเรียน (Pre Mean)</th>
                          <th className="py-3 px-3 text-center w-28">หลังเรียน (Post Mean)</th>
                          <th className="py-3 px-3 text-center w-28">ผลต่าง (Δ Mean)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {refusalSkillsAnalysis.map((sk) => (
                          <tr key={sk.no} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-3 text-center font-bold text-slate-400">
                              {sk.no}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-800">
                              {sk.item.text}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {sk.preAvg !== null ? (
                                <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-800 font-bold border border-sky-200">
                                  {sk.preAvg.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center">
                              {sk.postAvg !== null ? (
                                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                  {sk.postAvg.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold">
                              {sk.delta !== null ? (
                                <span
                                  className={`px-2.5 py-1 rounded-xl border ${
                                    sk.delta >= 0
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-rose-100 text-rose-800 border-rose-300'
                                  }`}
                                >
                                  {sk.delta > 0 ? `+${sk.delta.toFixed(2)}` : sk.delta.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-tab 3: Chatbot App Evaluation (7 Items) */}
            {itemAnalysisSubTab === 'app_eval' && (
              <div className="space-y-4">
                <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-2">
                  <h2 className="text-base font-display font-extrabold text-slate-900 flex items-center gap-2">
                    <span>⭐</span> การประเมินความพึงพอใจต่อแอปพลิเคชันแชตบอต (ตอนที่ 5 จำนวน 7 ข้อ)
                  </h2>
                  <p className="text-xs text-slate-500">
                    เกณฑ์การให้คะแนน Likert Scale 1 - 5 ระดับ (1 = น้อยที่สุด, 5 = มากที่สุด)
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {appEvalAnalysis.map((ev) => (
                    <div
                      key={ev.no}
                      className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 font-bold text-xs border border-amber-200">
                            ข้อที่ {ev.no}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-800 text-sm leading-snug">
                          {ev.item.text}
                        </h4>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-[11px] text-slate-400">คะแนนเฉลี่ย</p>
                          <p className="text-xl font-display font-extrabold text-amber-600">
                            {ev.avg !== null ? `${ev.avg.toFixed(2)} / 5.0` : 'ยังไม่มีข้อมูล'}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="px-2.5 py-1 rounded-xl bg-slate-50 text-slate-600 text-xs font-semibold border border-slate-200">
                            ประเมินแล้ว {ev.count} คน
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: Exam & App Controls (โหมดจัดสอบ & ตั้งค่าระบบแบบ Mobile-First) */}
        {/* =================================================================== */}
        {examSubTab === 'controls' && (
          <div className="space-y-4 animate-fade-in max-w-2xl mx-auto">
            {/* 1. STATUS HEADER CARD (บอกสถานะปัจจุบันชัดเจน ไม่ว่างเปล่า) */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-display font-extrabold text-slate-900 flex items-center gap-2">
                  <span>⚡</span> โหมดควบคุมระบบ (System Preset Modes)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  แตะปุ่มเพื่อสลับโหมดทันที ซิงค์ไปยังนักเรียนทุกคนแบบเรียลไทม์
                </p>
              </div>

              {/* Status Badge with Live Indicator */}
              <div className="flex items-center gap-1.5 self-start sm:self-center flex-shrink-0">
                <span className="text-[11px] font-bold text-slate-400">สถานะขณะนี้:</span>
                <span className="px-3 py-1.5 rounded-2xl text-xs font-bold border border-blue-200 bg-blue-50 text-blue-700 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  {currentPreset === 'public' && '🌐 โหมดเปิดสาธารณะ (24 ชม.)'}
                  {currentPreset === 'pre_only' && '📝 โหมดสอบก่อนเรียน (Pre-test)'}
                  {currentPreset === 'gameplay' && '🎮 โหมดเรียนรู้ในคาบ (Gameplay)'}
                  {currentPreset === 'post_only' && '🎯 โหมดสอบหลังเรียน (Post-test)'}
                  {currentPreset === 'bypass_all' && '🔓 โหมดทดสอบอิสระ (Bypass All)'}
                  {currentPreset === 'custom' && '⚙️ กำหนดค่าเอง (Custom)'}
                </span>
              </div>
            </div>

            {/* 2. FEATURED: โหมดเปิดบริการสู่สาธารณะ */}
            <div
              onClick={() => handleApplyPreset('public')}
              className={`p-4 sm:p-5 rounded-3xl cursor-pointer transition-all active:scale-[0.98] border shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                currentPreset === 'public'
                  ? 'bg-blue-50/50 border-blue-600 ring-2 ring-blue-100 shadow-sm text-slate-900'
                  : 'bg-white hover:border-blue-300 text-slate-800 border-slate-200/90'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 shadow-sm ${
                  currentPreset === 'public' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'
                }`}>
                  🌐
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display font-extrabold text-sm sm:text-base text-slate-900">
                      โหมดเปิดบริการสู่สาธารณะ (Public Release)
                    </span>
                    <span className="px-2 py-0.5 rounded-full font-extrabold text-[10px] bg-blue-100 text-blue-800">
                      ⭐ แนะนำสำหรับปล่อยจริง
                    </span>
                  </div>
                  <p className="text-xs mt-1 leading-relaxed text-slate-500">
                    ผู้เรียนเล่นเองได้ 24 ชั่วโมง: <b>Pre-test ➔ ผจญภัยด่าน 1-8 ➔ ปลดล็อก Post-test อัตโนมัติ ➔ รับเกียรติบัตร</b>
                  </p>
                </div>
              </div>

              <div className="self-end sm:self-center flex-shrink-0">
                <span className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 ${
                  currentPreset === 'public'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}>
                  {currentPreset === 'public' ? '✓ กำลังเปิดใช้งาน' : 'แตะสลับเป็นโหมดนี้'}
                </span>
              </div>
            </div>

            {/* 3. IN-CLASS 4 PRESETS GRID */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  โหมดคุมสอบในชั้นเรียน & ทดสอบระบบ (In-Class & Sandbox)
                </span>
                <span className="text-[11px] text-slate-400">แตะเพื่อสลับทันที</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    key: 'pre_only',
                    icon: '📝',
                    title: 'คุมสอบก่อนเรียน',
                    sub: 'เปิดเฉพาะ Pre-test ล็อกเกม',
                  },
                  {
                    key: 'gameplay',
                    icon: '🎮',
                    title: 'เรียนรู้ในคาบ',
                    sub: 'ด่าน 1-8 พร้อม AI',
                  },
                  {
                    key: 'post_only',
                    icon: '🎯',
                    title: 'คุมสอบหลังเรียน',
                    sub: 'เปิด Post ออกเกียรติบัตร',
                  },
                  {
                    key: 'bypass_all',
                    icon: '🔓',
                    title: 'ทดสอบอิสระ',
                    sub: 'ปลดล็อกทุกด่านตรวจงาน',
                  },
                ].map((m) => {
                  const isCurrent = currentPreset === m.key;
                  return (
                    <div
                      key={m.key}
                      onClick={() => handleApplyPreset(m.key as any)}
                      className={`p-3.5 sm:p-4 rounded-3xl cursor-pointer transition-all active:scale-95 text-center flex flex-col items-center justify-between gap-2 border min-h-[135px] relative ${
                        isCurrent
                          ? 'bg-blue-50/40 border-blue-600 ring-2 ring-blue-100 shadow-sm text-slate-900'
                          : 'bg-white hover:border-slate-300 text-slate-800 border-slate-200/90 shadow-sm'
                      }`}
                    >
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl shadow-sm ${
                        isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {m.icon}
                      </div>
                      <div>
                        <p className={`font-display font-extrabold text-xs sm:text-sm ${isCurrent ? 'text-blue-900' : 'text-slate-800'}`}>
                          {m.title}
                        </p>
                        <p className="text-[10px] mt-0.5 leading-tight text-slate-400">
                          {m.sub}
                        </p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isCurrent ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {isCurrent ? '✓ เปิดอยู่' : 'เลือก'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. ADVANCED SETTINGS ACCORDION (การตั้งค่าสวิตช์แบบละเอียด - พับเก็บได้ ไม่รกหน้าจอ) */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
              <button
                type="button"
                onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
                className="w-full flex items-center justify-between text-left text-xs font-bold text-slate-700 hover:text-slate-900 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">⚙️</span>
                  <span className="font-extrabold text-sm">การตั้งค่าสวิตช์แบบละเอียด (Fine-grained Controls)</span>
                </div>
                <span className="text-slate-400 font-mono text-xs">
                  {showAdvancedSettings ? '▲ ซ่อนการตั้งค่า' : '▼ เปิดดูสวิตช์ (11 รายการ)'}
                </span>
              </button>

              {showAdvancedSettings && (
                <div className="space-y-4 pt-3 border-t border-slate-100 animate-fade-in text-xs">
                  {/* Group 1: Core Exam Access */}
                  <div className="space-y-2">
                    <p className="font-extrabold text-slate-800 flex items-center gap-1.5">
                      <span>📌 1.</span> การเข้าถึงแบบทดสอบวิจัย (Pre-test / Post-test)
                    </p>
                    <div className="space-y-2">
                      {/* Control 1: Pre-test */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">📝 เปิดให้ทำแบบทดสอบก่อนเรียน (Pre-test)</p>
                          <p className="text-[10px] text-slate-500">เปิดให้นักเรียนทำแบบทดสอบวัดผลก่อนเริ่มเล่นเนื้อหา</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('preTestEnabled', !admin.preTestEnabled)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.preTestEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.preTestEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Control 1.1: Mandatory Pre-test Gatekeeping */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🔒 บังคับทำ Pre-test ก่อนเริ่มเกม</p>
                          <p className="text-[10px] text-slate-500">นักเรียนต้องทำ Pre-test ให้เสร็จก่อนจึงจะปลดล็อกด่านแรก</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('requirePreTestBeforePlaying', !admin.requirePreTestBeforePlaying)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.requirePreTestBeforePlaying ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.requirePreTestBeforePlaying ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Control 2: Post-test */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🎯 เปิดให้ทำแบบทดสอบหลังเรียน (Post-test)</p>
                          <p className="text-[10px] text-slate-500">เปิดให้นักเรียนทำแบบทดสอบวัดผลหลังเรียนจบ</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('postTestEnabled', !admin.postTestEnabled)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.postTestEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.postTestEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Control 3: Bypass stage requirement */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🔓 ปลดล็อกให้ข้ามด่านมาทำข้อสอบได้ทันที</p>
                          <p className="text-[10px] text-slate-500">สามารถกดทำ Post-test ได้ทันทีแม้ยังเล่นไม่จบ 8 ด่าน</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('allowBypassStages', !admin.allowBypassStages)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.allowBypassStages ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.allowBypassStages ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Group 2: Modular Test Sections */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="font-extrabold text-slate-800 flex items-center gap-1.5">
                      <span>✂️ 2.</span> ปรับลด/เลือกตอนของแบบทดสอบ
                    </p>
                    <div className="space-y-2">
                      {/* Part 2 Toggle */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🚬 ตอนที่ 2: แบบสำรวจพฤติกรรม (3 ข้อ)</p>
                          <p className="text-[10px] text-slate-500">สำรวจประวัติการสูบบุหรี่ไฟฟ้า</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('part2Enabled', !admin.part2Enabled)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.part2Enabled ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.part2Enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Part 3 Toggle */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🧠 ตอนที่ 3: แบบทดสอบความรู้บุหรี่ไฟฟ้า</p>
                          <p className="text-[10px] text-slate-500">แบบทดสอบวัดผลสัมฤทธิ์ความรู้</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('part3Enabled', !admin.part3Enabled)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.part3Enabled ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.part3Enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Group 3: Anti-Cheat & Display */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="font-extrabold text-slate-800 flex items-center gap-1.5">
                      <span>🛡️ 3.</span> การแสดงผลและการป้องกันการลอก
                    </p>
                    <div className="space-y-2">
                      {/* Randomize Questions */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">🔀 สลับลำดับข้อสอบอัตโนมัติ (Randomize)</p>
                          <p className="text-[10px] text-slate-500">สลับข้อสอบแบบสุ่ม ป้องกันการลอกกันในห้อง</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('randomizeQuestions', !admin.randomizeQuestions)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.randomizeQuestions ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.randomizeQuestions ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Show Explanations */}
                      <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-slate-50/50">
                        <div>
                          <p className="font-bold text-slate-800">📖 แสดงเฉลยและคำอธิบายหลังทำแบบทดสอบ</p>
                          <p className="text-[10px] text-slate-500">แสดงเฉลยละเอียดเมื่อทำข้อสอบเสร็จ</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSetting('showExplanations', !admin.showExplanations)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                            admin.showExplanations ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform ${
                              admin.showExplanations ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 5. TEACHER PASSCODE CHANGE CARD */}
            <form
              onSubmit={handleChangeTeacherPasscode}
              className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="font-display font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                    <span>🔐</span> เปลี่ยนรหัสผ่านเข้าแดชบอร์ดอาจารย์
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    บันทึกลงคลาวด์ Supabase ทันที — มีผลกับทุกเครื่องที่เปิดใช้งาน
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  type="password"
                  value={oldPassInput}
                  onChange={(e) => {
                    setOldPassInput(e.target.value);
                    setPassChangeMsg(null);
                  }}
                  placeholder="รหัสผ่านเดิม"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="password"
                  value={newPassInput}
                  onChange={(e) => {
                    setNewPassInput(e.target.value);
                    setPassChangeMsg(null);
                  }}
                  placeholder="รหัสผ่านใหม่ (4+ ตัว)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="password"
                  value={confirmPassInput}
                  onChange={(e) => {
                    setConfirmPassInput(e.target.value);
                    setPassChangeMsg(null);
                  }}
                  placeholder="ยืนยันรหัสผ่านใหม่"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>

              {passChangeMsg && (
                <p
                  className={`text-xs font-bold ${
                    passChangeMsg.type === 'ok' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {passChangeMsg.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isChangingPass}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
                >
                  {isChangingPass ? '⏳ กำลังบันทึก...' : '🔐 บันทึกรหัสผ่านใหม่'}
                </button>
              </div>
            </form>
          </div>
        )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 4: Cloud Database & Academic Export Hub (Responsive Bento UI)   */}
        {/* =================================================================== */}
        {activeTab === 'sheets' && (
          <div className="space-y-4 sm:space-y-5 animate-fade-in">
            {/* 1. PRIMARY HERO CARD: 1-CLICK EXCEL (.XLSX) WORKBOOK (บนสุด กดโหลดได้ทันที) */}
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 rounded-3xl p-5 sm:p-6 text-white shadow-md shadow-emerald-900/10 border border-emerald-400/30 space-y-4">
              <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-xl">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-[10px] font-extrabold tracking-wide">
                    ⭐ แนะนำสำหรับอาจารย์และงานวิจัย
                  </div>
                  <h3 className="text-lg sm:text-xl font-display font-black leading-snug">
                    📊 ดาวน์โหลดรายงานผลไฟล์ Excel (.xlsx)
                  </h3>
                  <p className="text-xs text-emerald-50/95 leading-relaxed">
                    เลือกแผ่นชีตที่ต้องการด้านล่าง แล้วกดดาวน์โหลด ({exportTargetStudents.length} คน)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleExportExcel(exportTargetStudents, exportTargetAnalytics, {
                      school: exportScope === 'sync_tab' ? selectedSchool : exportSchool,
                      period: exportScope === 'sync_tab' ? selectedPeriod : exportPeriod,
                      sheets: exportSheets,
                    })
                  }
                  disabled={isExportingExcel || exportTargetStudents.length === 0}
                  className="w-full md:w-auto px-5 py-3.5 rounded-2xl bg-white text-teal-800 hover:bg-emerald-50 disabled:opacity-70 font-display font-black text-xs sm:text-sm shadow-lg shadow-black/10 active:scale-95 transition-all flex items-center justify-center gap-2 flex-shrink-0"
                >
                  <span className={`text-lg ${isExportingExcel ? 'animate-spin' : ''}`}>
                    {isExportingExcel ? '⏳' : '📥'}
                  </span>
                  <span>
                    {isExportingExcel
                      ? 'กำลังสร้างไฟล์ Excel...'
                      : `โหลด Excel (${exportTargetStudents.length} คน)`}
                  </span>
                </button>
              </div>

              {/* 4 Clickable Sheet Checkboxes */}
              <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-white/20 text-[11px]">
                {[
                  { key: 'players', title: '1. Players', sub: 'รายชื่อ & คะแนนรวม' },
                  { key: 'itemBinary', title: '2. Item_Binary', sub: 'คะแนนรายข้อ 1/0 (SPSS)' },
                  { key: 'research', title: '3. Research', sub: 'สถิติวิจัย บทที่ 4' },
                  { key: 'certificates', title: '4. Certificates', sub: 'ทะเบียนเกียรติบัตร' },
                ].map((sh) => {
                  const checked = exportSheets[sh.key as keyof typeof exportSheets];
                  return (
                    <button
                      key={sh.key}
                      type="button"
                      onClick={() => {
                        sfx.click();
                        setExportSheets((prev) => ({ ...prev, [sh.key]: !checked }));
                      }}
                      className={`text-left rounded-2xl px-3 py-2.5 border transition-all backdrop-blur-sm ${
                        checked
                          ? 'bg-white/20 border-white/50 text-white shadow-sm'
                          : 'bg-black/10 border-white/10 text-emerald-100/60 opacity-70 hover:opacity-90'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <b className="block truncate">{sh.title}</b>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-extrabold flex-shrink-0 ${
                            checked ? 'bg-white text-teal-700' : 'border border-white/50 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                      </div>
                      <span className="text-[10px] opacity-90 block truncate mt-0.5">{sh.sub}</span>
                    </button>
                  );
                })}
              </div>

              {/* LINE LIFF / In-App Browser Detection Banner & Download Note */}
              {inLineApp ? (
                <div className="relative rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 p-3.5 space-y-2.5 shadow-sm">
                  <div className="flex items-start gap-2.5">
                    <span className="text-lg leading-none flex-shrink-0">⚠️</span>
                    <div className="text-[11px] leading-relaxed">
                      <p className="font-extrabold text-amber-900">
                        ตรวจพบว่ากำลังเปิดผ่านแอป LINE (LIFF) — ไม่สามารถดาวน์โหลดไฟล์ได้โดยตรง
                      </p>
                      <p className="text-amber-800 mt-0.5">
                        เบราว์เซอร์ภายในแอป LINE บล็อกการบันทึกไฟล์ .xlsx / .csv กรุณากดปุ่มด้านล่างเพื่อเปิดใน Chrome / Safari หรือเปิดลิงก์นี้บนคอมพิวเตอร์ครับ
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.click();
                        openInExternalBrowser();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shadow-sm transition-colors flex items-center gap-1.5"
                    >
                      <span>🌐</span>
                      <span>เปิดในเบราว์เซอร์ (Chrome / Safari)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.click();
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          navigator.clipboard.writeText(window.location.href).then(() => {
                            setEditSuccessToast('📋 คัดลอกลิงก์แล้ว! นำไปวางเปิดในเบราว์เซอร์หรือคอมพิวเตอร์ได้เลย');
                            setTimeout(() => setEditSuccessToast(null), 3500);
                          });
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] transition-colors flex items-center gap-1.5"
                    >
                      <span>📋</span>
                      <span>คัดลอกลิงก์ไปเปิดในคอม</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-xl bg-black/15 px-3 py-2 text-[11px] text-emerald-50/95 leading-relaxed flex items-center gap-2">
                  <span>💡</span>
                  <span>
                    <b>หมายเหตุ:</b> หากเปิดผ่านแอป <b>LINE (LIFF)</b> จะไม่สามารถดาวน์โหลดไฟล์ได้ กรุณาเปิดผ่านเว็บเบราว์เซอร์ (Chrome / Safari) หรือบนคอมพิวเตอร์
                  </span>
                </div>
              )}
            </div>

            {/* 2. CLEAN CLOUD STATUS, CAPACITY & EXPORT SCOPE CARD */}
            {(() => {
              const now = new Date();
              const curYear = now.getFullYear();
              const curMonth = now.getMonth();
              const curDay = now.getDate();
              const monthNamesTh = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
              const curMonthLabel = `${monthNamesTh[curMonth]} ${curYear + 543}`;
              const todayLabel = `${curDay} ${monthNamesTh[curMonth]}`;

              let todayCount = 0;
              const thisMonthCount = students.filter((s) => {
                const dateStr = s.lastActiveAt || s.createdAt;
                if (!dateStr) return false;
                const d = new Date(dateStr);
                if (isNaN(d.getTime())) return false;
                const sameMonth = d.getFullYear() === curYear && d.getMonth() === curMonth;
                if (sameMonth && d.getDate() === curDay) todayCount += 1;
                return sameMonth;
              }).length;

              const realPayloadBytes = new Blob([JSON.stringify(students)]).size;
              const avgBytesPerStudent = students.length > 0 ? Math.round(realPayloadBytes / students.length) : 2000;
              // คำนวณลิมิตจากสเปกจริงของ Supabase Free Tier (500 MB DB / 5 GB Egress ต่อเดือน) อ้างอิงขนาดข้อมูลเฉลี่ยจริงต่อคน
              const SUPABASE_DB_LIMIT_BYTES = 500 * 1024 * 1024;
              const SUPABASE_EGRESS_LIMIT_BYTES = 5 * 1024 * 1024 * 1024;
              const estDbBytesPerStudent = Math.max(4096, avgBytesPerStudent * 4); // รวม Postgres tuple, JSONB, index และ system overhead
              const estEgressBytesPerStudent = Math.max(200 * 1024, avgBytesPerStudent * 180); // รวมทราฟฟิกทั้งรอบ (เล่นเกม + สอบ Pre/Post + ครูรีเฟรชข้อมูล)
              const maxStudentsByStorage = Math.floor(SUPABASE_DB_LIMIT_BYTES / estDbBytesPerStudent);
              const maxStudentsPerMonth = Math.floor(SUPABASE_EGRESS_LIMIT_BYTES / estEgressBytesPerStudent);
              const remainingByStorage = Math.max(0, maxStudentsByStorage - students.length);
              const remainingThisMonth = Math.max(0, maxStudentsPerMonth - thisMonthCount);
              const estUsedDbMB = ((students.length * estDbBytesPerStudent) / (1024 * 1024)).toFixed(2);
              const monthlyPct = Math.min(100, Math.round((thisMonthCount / Math.max(1, maxStudentsPerMonth)) * 1000) / 10);
              const storagePct = Math.min(100, Math.round((students.length / Math.max(1, maxStudentsByStorage)) * 1000) / 10);
              const isNearLimit = monthlyPct >= 85 || storagePct >= 85;
              const isModerate = !isNearLimit && (monthlyPct >= 65 || storagePct >= 65);

              return (
                <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-4">
                  {/* Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-50 to-emerald-50 border border-emerald-200/70 text-emerald-600 flex items-center justify-center text-2xl flex-shrink-0 shadow-sm">
                        ☁️
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-sm sm:text-base font-display font-extrabold text-slate-900">
                            ฐานข้อมูลคลาวด์ & ขอบเขตส่งออก
                          </h2>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Supabase Live
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isNearLimit
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : isModerate
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {isNearLimit
                              ? '🔴 ใกล้ถึงลิมิต Supabase แล้ว'
                              : isModerate
                                ? '🟡 ใช้งานปานกลาง'
                                : '🟢 ปกติ ไม่ใกล้ลิมิต'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          ข้อมูลจริงในระบบ <b className="text-slate-800">{students.length.toLocaleString()} คน</b> (เฉลี่ย <b className="text-slate-700">{avgBytesPerStudent.toLocaleString()} B/คน</b>) ·{' '}
                          <a
                            href="https://supabase.com/dashboard/project/yxljxtlgnjwqxhjgfhdv/settings/billing/usage"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline font-bold"
                          >
                            เช็ค Usage จริงบน Supabase ↗
                          </a>
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold self-start sm:self-center flex-shrink-0">
                      <span>📦 พร้อมส่งออก:</span>
                      <span className="font-mono">{exportTargetStudents.length.toLocaleString()} คน</span>
                    </div>
                  </div>

                  {/* Flat 3-Column Cloud Metrics Linked to Supabase Free Limits */}
                  <div className="rounded-2xl bg-slate-50/80 border border-slate-100 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/70">
                    <div className="p-3 sm:px-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold text-slate-700 truncate">⚡ วันนี้ ({todayLabel})</span>
                        <span className="font-mono font-extrabold text-indigo-700 whitespace-nowrap">
                          {todayCount.toLocaleString()} คน
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${Math.max(2, Math.min(100, (todayCount / Math.max(1, remainingThisMonth)) * 100))}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        วันนี้รองรับได้อีกสูงสุด ~<b className="text-slate-700">{remainingThisMonth.toLocaleString()} คน</b> (ตามโควต้าที่เหลือของเดือนนี้)
                      </p>
                    </div>

                    <div className="p-3 sm:px-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold text-slate-700 truncate">📅 เดือนนี้ ({curMonthLabel})</span>
                        <span className="font-mono font-extrabold text-blue-700 whitespace-nowrap">
                          {thisMonthCount.toLocaleString()} / ~{maxStudentsPerMonth.toLocaleString()} คน
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            monthlyPct >= 85 ? 'bg-rose-500' : monthlyPct >= 65 ? 'bg-amber-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.max(2, monthlyPct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        รับได้อีก ~<b className="text-slate-700">{remainingThisMonth.toLocaleString()} คน</b> (อิง 5 GB Egress ÷ ข้อมูลจริง)
                      </p>
                    </div>

                    <div className="p-3 sm:px-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold text-slate-700 truncate">💾 พื้นที่สะสม (500 MB)</span>
                        <span className="font-mono font-extrabold text-emerald-700 whitespace-nowrap">
                          ~{estUsedDbMB} / 500 MB
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            storagePct >= 85 ? 'bg-rose-500' : storagePct >= 65 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(2, storagePct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        เก็บสะสมได้อีก ~<b className="text-slate-700">{remainingByStorage.toLocaleString()} คน</b> (จาก ~{maxStudentsByStorage.toLocaleString()} คน)
                      </p>
                    </div>
                  </div>

                  {/* Independent Export Scope Controls */}
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 mr-1">ขอบเขตข้อมูลที่จะส่งออก:</span>
                      {[
                        { id: 'all', label: `🌐 ทั้งหมดทุกคน (${students.length})` },
                        { id: 'custom', label: '🏫 เลือกโรงเรียน / ช่วงเวลาเอง' },
                        { id: 'sync_tab', label: `👥 ใช้ตามแท็บรายชื่อ (${filteredStudents.length})` },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            sfx.click();
                            setExportScope(opt.id as any);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            exportScope === opt.id
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {exportScope === 'custom' && (
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2 animate-fade-in">
                        <select
                          value={exportSchool}
                          onChange={(e) => setExportSchool(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800"
                        >
                          <option value="all">🏫 ทุกโรงเรียน ({availableSchools.length} แห่ง)</option>
                          {availableSchools.map((sch) => (
                            <option key={sch} value={sch}>
                              🏫 {sch}
                            </option>
                          ))}
                        </select>

                        <select
                          value={exportPeriod}
                          onChange={(e) => setExportPeriod(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800"
                        >
                          <option value="all">🕒 ทุกช่วงเวลา</option>
                          <option value="today_morning">☀️ วันนี้ — รอบเช้า</option>
                          <option value="today_afternoon">🌤️ วันนี้ — รอบบ่าย</option>
                          <option value="today">📅 วันนี้ (ทั้งวัน)</option>
                          <option value="7days">📅 7 วันล่าสุด</option>
                          <option value="30days">📅 30 วันล่าสุด</option>
                        </select>

                        <select
                          value={exportSortBy}
                          onChange={(e) => setExportSortBy(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800"
                        >
                          <option value="recent">เรียงตาม: 🕒 ล่าสุด</option>
                          <option value="post_desc">เรียงตาม: 🏆 Post-test สูง→ต่ำ</option>
                          <option value="xp_desc">เรียงตาม: ⭐ XP สูง→ต่ำ</option>
                          <option value="name_asc">เรียงตาม: 🔤 ชื่อ ก–ฮ</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 3. COMPACT HORIZONTAL ACTION TILES */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-600 px-1">
                🛠️ เครื่องมือส่งออกและจัดการข้อมูล ({exportTargetStudents.length} คน)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Tile 1: SPSS CSV (1/0) */}
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadBinaryCsv(
                      exportTargetStudents,
                      exportScope === 'sync_tab' ? selectedSchool : exportSchool,
                      exportScope === 'sync_tab' ? selectedPeriod : exportPeriod
                    )
                  }
                  className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-indigo-300 hover:shadow-md active:scale-[0.98] transition-all text-left flex items-center gap-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center text-xl flex-shrink-0">
                    📥
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                      ดาวน์โหลด CSV (1/0)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      ไฟล์รหัส 1/0 สำหรับ SPSS
                    </p>
                  </div>
                </button>

                {/* Tile 2: 1-Tap TSV Copy */}
                <button
                  type="button"
                  onClick={() => handleCopyTableToClipboard(exportTargetStudents)}
                  className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-300 hover:shadow-md active:scale-[0.98] transition-all text-left flex items-center gap-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center text-xl flex-shrink-0">
                    📋
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                      {copySuccess ? '✓ คัดลอกตารางแล้ว!' : 'คัดลอกตาราง (TSV)'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      วาง (Ctrl+V) ใน Excel ทันที
                    </p>
                  </div>
                </button>

                {/* Tile 3: Open Supabase Dashboard */}
                <a
                  href="https://supabase.com/dashboard/project/yxljxtlgnjwqxhjgfhdv/editor"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-blue-300 hover:shadow-md active:scale-[0.98] transition-all text-left flex items-center gap-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center text-xl flex-shrink-0">
                    🌐
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                      เปิด Supabase Studio ↗
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      ดูฐานข้อมูลคลาวด์โดยตรง
                    </p>
                  </div>
                </a>
              </div>
            </div>

            {/* 4. COLLAPSIBLE GUIDES & ACTIVITY LOG */}
            <TeacherExportExtras
              showExportGuide={showExportGuide}
              setShowExportGuide={setShowExportGuide}
              showDataDictionary={showDataDictionary}
              setShowDataDictionary={setShowDataDictionary}
              activityLogs={activityLogs}
              isLoadingLogs={isLoadingLogs}
              onRefreshLogs={() => {
                sfx.click();
                loadActivityLogs();
              }}
            />
          </div>
        )}
      </main>

      {/* =================================================================== */}
      {/* Student Detail Modal                                                */}
      {/* =================================================================== */}
      <AnimatePresence>
        {selectedStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-5 sm:p-6 max-w-3xl w-full shadow-xl border border-slate-200/90 space-y-4 max-h-[90vh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-3 flex-shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                      ID: {selectedStudent.idCode || '-'}
                    </span>
                    {selectedStudent.certificateNo && (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                        🏆 {selectedStudent.certificateNo}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-display font-extrabold text-slate-900 mt-1">
                    {selectedStudent.realName} {selectedStudent.nickname && selectedStudent.nickname !== selectedStudent.realName && `(${selectedStudent.nickname})`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ระดับชั้น {selectedStudent.grade || '-'} · {selectedStudent.school || '-'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(selectedStudent)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 text-xs font-bold flex items-center gap-1 transition-colors"
                    title="แก้ไขข้อมูลนักเรียนคนนี้"
                  >
                    <span>✏️</span> แก้ไขข้อมูล
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStudent(selectedStudent)}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 text-xs font-bold flex items-center gap-1 transition-colors"
                    title="ลบข้อมูลทดสอบ"
                  >
                    <span>🗑️</span>
                    <span>ลบ</span>
                  </button>
                  <button
                    onClick={() => setSelectedStudent(null)}
                    className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-sm font-bold transition-colors ml-1"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Modal Sub-Tabs */}
              <div className="flex gap-1.5 border-b border-slate-100 pb-2 overflow-x-auto flex-shrink-0">
                {[
                  { id: 'summary', label: '📊 สรุปผลสอบ' },
                  { id: 'knowledge', label: `🎯 ความรู้ ${PART3_KNOWLEDGE_QUESTIONS.length} ข้อ (ถูก/ผิด)` },
                  { id: 'skills', label: `🛡️ ทักษะปฏิเสธ ${PART4_REFUSAL_SKILLS.length} ข้อ` },
                  { id: 'app_eval', label: `⭐ ประเมินแอป ${PART5_CHATBOT_EVALUATION.length} ข้อ` },
                ].map((mt) => (
                  <button
                    key={mt.id}
                    onClick={() => {
                      sfx.click();
                      setStudentModalTab(mt.id as any);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                      studentModalTab === mt.id
                        ? 'bg-blue-600 text-white shadow-sm font-extrabold'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {mt.label}
                  </button>
                ))}
              </div>

              {/* Modal Body: Scrollable */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
                {/* 1. Summary Tab */}
                {studentModalTab === 'summary' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-100 space-y-1">
                        <span className="font-bold text-sky-900 block text-xs">Pre-test (ก่อนเรียน)</span>
                        <p className="font-display font-bold text-base text-sky-800">
                          {selectedStudent.preTestScore !== undefined ? `${selectedStudent.preTestScore}%` : 'ยังไม่ทำ'}
                        </p>
                        <p className="text-[11px] text-sky-700">
                          ทักษะก่อนเรียน: <b>{selectedStudent.preTestSkillScore !== undefined ? `${selectedStudent.preTestSkillScore}/100` : '-'}</b>
                        </p>
                        <p className="text-[10px] text-sky-600">
                          {selectedStudent.preTestAt ? `ทำเมื่อ: ${new Date(selectedStudent.preTestAt).toLocaleString('th-TH')}` : ''}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100 space-y-1">
                        <span className="font-bold text-emerald-900 block text-xs">Post-test (หลังเรียน)</span>
                        <p className="font-display font-bold text-base text-emerald-800">
                          {selectedStudent.postTestScore !== undefined ? `${selectedStudent.postTestScore}%` : 'ยังไม่ทำ'}
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          ทักษะหลังเรียน: <b>{selectedStudent.postTestSkillScore !== undefined ? `${selectedStudent.postTestSkillScore}/100` : '-'}</b>
                        </p>
                        <p className="text-[10px] text-emerald-600">
                          {selectedStudent.postTestAt ? `ทำเมื่อ: ${new Date(selectedStudent.postTestAt).toLocaleString('th-TH')}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-indigo-900 block text-xs">🚀 พัฒนาการ (Gain Delta)</span>
                        <span className="text-[11px] text-indigo-700">คะแนนความรู้หลังเรียนเทียบก่อนเรียน</span>
                      </div>
                      <span className="font-display font-extrabold text-lg text-indigo-700">
                        {selectedStudent.gainDelta !== undefined
                          ? `${selectedStudent.gainDelta > 0 ? '+' : ''}${selectedStudent.gainDelta}%`
                          : 'รอข้อมูลเปรียบเทียบ'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-amber-900 block text-xs">⭐ การประเมินแชตบอต (ตอนที่ 5)</span>
                        <span className="text-[11px] text-amber-700">คะแนนความพึงพอใจต่อระบบเฉลี่ย</span>
                      </div>
                      <span className="font-display font-bold text-base text-amber-800">
                        {selectedStudent.evalPart5Avg ? `${selectedStudent.evalPart5Avg} / 5.0` : 'ยังไม่ประเมิน'}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-700 block text-xs">🎮 ด่านที่ผ่าน & คะแนน XP</span>
                        <span className="text-[11px] text-slate-500">
                          ผ่านแล้ว {selectedStudent.stagesCompletedCount}/{selectedStudent.totalStages} ด่าน
                        </span>
                      </div>
                      <span className="font-display font-bold text-base text-blue-800">
                        {selectedStudent.totalXP.toLocaleString()} XP
                      </span>
                    </div>
                  </div>
                )}

                {/* 2. Knowledge Items (1/0) Tab */}
                {studentModalTab === 'knowledge' && (
                  <div className="space-y-3">
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">
                        เฉลยและตรวจข้อสอบรายบุคคล {PART3_KNOWLEDGE_QUESTIONS.length} ข้อ (1 = ถูก, 0 = ผิด)
                      </span>
                      <div className="flex gap-2">
                        <span className="text-[11px] font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded-md">
                          Pre: {selectedStudent.preTestScore !== undefined ? `${selectedStudent.preTestScore}%` : '-'}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                          Post: {selectedStudent.postTestScore !== undefined ? `${selectedStudent.postTestScore}%` : '-'}
                        </span>
                      </div>
                    </div>

                    {(!selectedStudent.preTestKnowledgeAnswers && !selectedStudent.postTestKnowledgeAnswers) ? (
                      <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">
                        ยังไม่มีข้อมูลคำตอบรายข้อของนักเรียนคนนี้ในระบบ หรือเป็นข้อมูลที่บันทึกก่อนเปิดระบบตรวจคำตอบละเอียด
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {PART3_KNOWLEDGE_QUESTIONS.map((q, idx) => {
                          const preAns = selectedStudent.preTestKnowledgeAnswers ? selectedStudent.preTestKnowledgeAnswers[idx] : undefined;
                          const postAns = selectedStudent.postTestKnowledgeAnswers ? selectedStudent.postTestKnowledgeAnswers[idx] : undefined;
                          const correctIdx = q.correctIndex;

                          const preScore = preAns !== undefined && preAns >= 0 ? (preAns === correctIdx ? 1 : 0) : null;
                          const postScore = postAns !== undefined && postAns >= 0 ? (postAns === correctIdx ? 1 : 0) : null;

                          return (
                            <div
                              key={q.no}
                              className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2 hover:border-blue-300 transition-colors"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 font-extrabold text-slate-700 text-xs flex-shrink-0">
                                    ข้อ {q.no}
                                  </span>
                                  <span className="font-bold text-slate-800 text-xs leading-snug">
                                    {q.question}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-100">
                                {/* Pre choice */}
                                <div className="p-2 rounded-xl bg-sky-50/70 border border-sky-100 flex items-center justify-between">
                                  <div>
                                    <span className="text-slate-500 font-medium mr-1">ตอบก่อนเรียน:</span>
                                    <span className="font-bold text-slate-800">
                                      {preAns !== undefined && preAns >= 0 ? `${q.choices[preAns]}` : 'ไม่ได้ตอบ'}
                                    </span>
                                  </div>
                                  {preScore !== null && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-bold text-[10px] flex-shrink-0 ml-1.5 ${
                                        preScore === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                      }`}
                                    >
                                      {preScore === 1 ? '✓ 1 ถูก' : '✗ 0 ผิด'}
                                    </span>
                                  )}
                                </div>

                                {/* Post choice */}
                                <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between">
                                  <div>
                                    <span className="text-slate-500 font-medium mr-1">ตอบหลังเรียน:</span>
                                    <span className="font-bold text-slate-800">
                                      {postAns !== undefined && postAns >= 0 ? `${q.choices[postAns]}` : 'ไม่ได้ตอบ'}
                                    </span>
                                  </div>
                                  {postScore !== null && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-bold text-[10px] flex-shrink-0 ml-1.5 ${
                                        postScore === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                      }`}
                                    >
                                      {postScore === 1 ? '✓ 1 ถูก' : '✗ 0 ผิด'}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="text-[10px] text-emerald-700 bg-emerald-50/40 px-2 py-1 rounded-lg">
                                <b>เฉลยที่ถูก:</b> {q.choices[correctIdx]}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Refusal Skills Items Tab */}
                {studentModalTab === 'skills' && (
                  <div className="space-y-3">
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 font-bold">
                      คะแนนประเมินทักษะการปฏิเสธบุหรี่ไฟฟ้า ({PART4_REFUSAL_SKILLS.length} ข้อ, Likert Scale 1 - 5 ระดับ)
                    </div>

                    {(!selectedStudent.preTestSkillAnswers && !selectedStudent.postTestSkillAnswers) ? (
                      <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">
                        ยังไม่มีข้อมูลคำตอบรายข้อของนักเรียนคนนี้ในระบบ
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                        {PART4_REFUSAL_SKILLS.map((sk, idx) => {
                          const preVal = selectedStudent.preTestSkillAnswers ? selectedStudent.preTestSkillAnswers[idx] : undefined;
                          const postVal = selectedStudent.postTestSkillAnswers ? selectedStudent.postTestSkillAnswers[idx] : undefined;

                          return (
                            <div key={sk.no} className="p-3 flex items-center justify-between gap-2 hover:bg-slate-50/50">
                              <div className="flex items-start gap-2 max-w-lg">
                                <span className="text-slate-400 font-bold text-xs">{sk.no}.</span>
                                <span className="text-slate-700 text-xs">{sk.text}</span>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className="text-[11px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg">
                                  Pre: {preVal !== undefined ? preVal : '-'}
                                </span>
                                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                                  Post: {postVal !== undefined ? postVal : '-'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Chatbot Evaluation 7 Items Tab */}
                {studentModalTab === 'app_eval' && (
                  <div className="space-y-3">
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 font-bold">
                      ผลประเมินความพึงพอใจต่อแอปพลิเคชันแชตบอต (Likert Scale 1 - 5 ระดับ)
                    </div>

                    {!selectedStudent.evalPart5Details || selectedStudent.evalPart5Details.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">
                        นักเรียนยังไม่ได้ทำแบบประเมินแอปพลิเคชัน (ตอนที่ 5)
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                        {PART5_CHATBOT_EVALUATION.map((ev, idx) => {
                          const val = selectedStudent.evalPart5Details ? selectedStudent.evalPart5Details[idx] : undefined;

                          return (
                            <div key={ev.no} className="p-3 flex items-center justify-between gap-2 hover:bg-slate-50/50">
                              <div className="flex items-start gap-2 max-w-lg">
                                <span className="text-slate-400 font-bold text-xs">{ev.no}.</span>
                                <span className="text-slate-700 text-xs">{ev.text}</span>
                              </div>
                              <span className="text-xs font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg flex-shrink-0">
                                {val !== undefined ? `⭐ ${val} / 5` : '-'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="pt-2 border-t border-slate-100 flex justify-end flex-shrink-0">
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="btn-primary py-2 px-5 text-xs font-bold"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* =================================================================== */}
      {/* Edit Student Profile Modal                                          */}
      {/* =================================================================== */}
      <AnimatePresence>
        {editingStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-xl border border-slate-200/90 space-y-4 max-h-[90vh] flex flex-col"
            >
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-3 flex-shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl">✏️</span>
                    <h3 className="text-base font-display font-extrabold text-slate-900">
                      แก้ไขข้อมูลผู้เรียน
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    แก้ไขชื่อ, รหัส, ระดับชั้น, หรือโรงเรียน (ซิงค์ขึ้นฐานข้อมูลคลาวด์ทันที)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-sm font-bold transition-colors"
                >
                  ✕
                </button>
              </div>

              {/* Form Body */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-3.5 text-xs">
                {/* Field 1: Real Name */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">ชื่อ-นามสกุลจริง</label>
                  <input
                    type="text"
                    value={editRealName}
                    onChange={(e) => setEditRealName(e.target.value)}
                    placeholder="เช่น ด.ช.รักเรียน ดีเลิศ"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-detective-400"
                  />
                </div>

                {/* Field 2: Nickname */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">ชื่อเล่นในเกม</label>
                  <input
                    type="text"
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    placeholder="เช่น น้องอาร์ท"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-detective-400"
                  />
                </div>

                {/* Field 3: ID Code */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">รหัสประจำตัว / รหัสนักศึกษา (idCode)</label>
                  <input
                    type="text"
                    value={editIdCode}
                    onChange={(e) => setEditIdCode(e.target.value)}
                    placeholder="เช่น 65123456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-detective-400"
                  />
                </div>

                {/* Field 4: Grade Level */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">ระดับชั้นเรียน</label>
                  <select
                    value={editGrade}
                    onChange={(e) => setEditGrade(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-detective-400 cursor-pointer"
                  >
                    <optgroup label="🌱 ประถมศึกษา">
                      <option value="ป.4">ป.4</option>
                      <option value="ป.5">ป.5</option>
                      <option value="ป.6">ป.6</option>
                    </optgroup>
                    <optgroup label="🌿 มัธยมศึกษาตอนต้น">
                      <option value="ม.1">ม.1</option>
                      <option value="ม.2">ม.2</option>
                      <option value="ม.3">ม.3</option>
                    </optgroup>
                    <optgroup label="🌳 มัธยมศึกษาตอนปลาย & อาชีวะ">
                      <option value="ม.4">ม.4</option>
                      <option value="ม.5">ม.5</option>
                      <option value="ม.6">ม.6</option>
                      <option value="ปวช.1">ปวช.1</option>
                      <option value="ปวช.2">ปวช.2</option>
                      <option value="ปวช.3">ปวช.3</option>
                      <option value="อื่นๆ">อื่นๆ</option>
                    </optgroup>
                  </select>
                </div>

                {/* Field 5: School */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center justify-between">
                    <span>โรงเรียน / สถาบันการศึกษา</span>
                    <span className="text-[10px] text-blue-600 font-semibold">แตะเพื่อค้นหา</span>
                  </label>
                  <SchoolSelectorModal
                    selectedSchool={editSchool}
                    customSchoolText={editCustomSchool}
                    onSelectSchool={(sch) => setEditSchool(sch)}
                    onChangeCustomText={(txt) => setEditCustomSchool(txt)}
                  />
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 text-xs"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={isSavingEdit}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all"
                >
                  {isSavingEdit ? (
                    <>
                      <span className="animate-spin">🔄</span>
                      <span>กำลังบันทึก...</span>
                    </>
                  ) : (
                    <>
                      <span>💾</span>
                      <span>บันทึกการเปลี่ยนแปลง</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Student Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
            <motion.form
              onSubmit={handleAddStudent}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-xl shadow-sm">
                    ➕
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-slate-900 text-base">
                      เพิ่มรายชื่อนักศึกษาเข้าระบบ
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      บันทึกลงฐานข้อมูลคลาวด์ Supabase ทันที
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="overflow-y-auto pr-1 space-y-3 text-xs flex-1">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">ชื่อ-นามสกุลจริง *</label>
                  <input
                    type="text"
                    required
                    value={addRealName}
                    onChange={(e) => setAddRealName(e.target.value)}
                    placeholder="เช่น ด.ช. สมชาย ใจดี"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">รหัสประจำตัว (ID) *</label>
                    <input
                      type="text"
                      required
                      value={addIdCode}
                      onChange={(e) => setAddIdCode(e.target.value)}
                      placeholder="เช่น พร15"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ชื่อเล่น</label>
                    <input
                      type="text"
                      value={addNickname}
                      onChange={(e) => setAddNickname(e.target.value)}
                      placeholder="เช่น บอล"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">ระดับชั้น</label>
                  <select
                    value={addGrade}
                    onChange={(e) => setAddGrade(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 font-semibold"
                  >
                    <optgroup label="ประถมศึกษา">
                      <option value="ป.4">ป.4</option>
                      <option value="ป.5">ป.5</option>
                      <option value="ป.6">ป.6</option>
                    </optgroup>
                    <optgroup label="มัธยมศึกษา / อาชีวะ">
                      <option value="ม.1">ม.1</option>
                      <option value="ม.2">ม.2</option>
                      <option value="ม.3">ม.3</option>
                      <option value="ม.4">ม.4</option>
                      <option value="ม.5">ม.5</option>
                      <option value="ม.6">ม.6</option>
                      <option value="ปวช.1">ปวช.1</option>
                      <option value="ปวช.2">ปวช.2</option>
                      <option value="ปวช.3">ปวช.3</option>
                      <option value="อื่นๆ">อื่นๆ</option>
                    </optgroup>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center justify-between">
                    <span>โรงเรียน / สถาบันการศึกษา *</span>
                    <span className="text-[10px] text-blue-600 font-semibold">แตะเพื่อค้นหา</span>
                  </label>
                  <SchoolSelectorModal
                    selectedSchool={addSchool}
                    customSchoolText={addCustomSchool}
                    onSelectSchool={(sch) => setAddSchool(sch)}
                    onChangeCustomText={(txt) => setAddCustomSchool(txt)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600">คะแนน Pre-test (%) <span className="font-normal text-slate-400">(ถ้ามี)</span></label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={addPreScore}
                      onChange={(e) => setAddPreScore(e.target.value)}
                      placeholder="0–100"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600">คะแนน Post-test (%) <span className="font-normal text-slate-400">(ถ้ามี)</span></label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={addPostScore}
                      onChange={(e) => setAddPostScore(e.target.value)}
                      placeholder="0–100"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 text-xs"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdd}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all"
                >
                  <span>{isSavingAdd ? '⏳ กำลังบันทึก...' : '✓ เพิ่มรายชื่อเข้าระบบ'}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Excel/CSV Student Import Modal */}
      <AnimatePresence>
        {showImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center text-xl shadow-sm">
                    📥
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-slate-900 text-base">
                      นำเข้ารายชื่อนักศึกษาจาก Excel / CSV
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      อัปโหลดไฟล์ .xlsx, .xls หรือ .csv เพื่อเพิ่มทีเดียวหลายคน
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="overflow-y-auto pr-1 space-y-3 text-xs flex-1">
                <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-[11px] text-sky-900">
                      <b>คอลัมน์ที่รองรับ:</b> รหัสประจำตัว (ID)<span className="text-rose-600 font-bold">*</span>, ชื่อ-นามสกุลจริง<span className="text-rose-600 font-bold">*</span>, ชื่อเล่น, ระดับชั้น, โรงเรียน, Pre-test, Post-test
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadImportTemplate}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-[11px] flex-shrink-0 shadow-sm transition-colors"
                    >
                      📊 โหลดไฟล์ตัวอย่าง (.xlsx)
                    </button>
                  </div>

                  {/* ตัวอย่างหน้าตาไฟล์ Excel ที่อาจารย์ใช้กรอกข้อมูล */}
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-inner">
                    <div className="px-2.5 py-1.5 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between text-[10px] font-bold text-emerald-800">
                      <span>📋 ตัวอย่างตารางใน Excel (ใส่ได้ทั้งห้องไม่จำกัดจำนวนคน)</span>
                      <span className="text-slate-500 font-normal">* จำเป็นต้องมี</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">รหัสประจำตัว (ID)*</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">ชื่อ-นามสกุลจริง*</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">ชื่อเล่น</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">ระดับชั้น</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">โรงเรียน</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap border-r border-slate-200">Pre-test (%)</th>
                            <th className="px-2 py-1.5 font-bold whitespace-nowrap">Post-test (%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-600">
                          <tr>
                            <td className="px-2 py-1 font-mono text-blue-700 border-r border-slate-100">67001</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">ด.ช. สมชาย ใจดี</td>
                            <td className="px-2 py-1 border-r border-slate-100">บอล</td>
                            <td className="px-2 py-1 border-r border-slate-100">ม.2</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">โรงเรียนตัวอย่างวิทยา</td>
                            <td className="px-2 py-1 text-center text-slate-400 border-r border-slate-100">-</td>
                            <td className="px-2 py-1 text-center text-slate-400">-</td>
                          </tr>
                          <tr className="bg-slate-50/50">
                            <td className="px-2 py-1 font-mono text-blue-700 border-r border-slate-100">67002</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">ด.ญ. สุดา รักเรียน</td>
                            <td className="px-2 py-1 border-r border-slate-100">ฟ้า</td>
                            <td className="px-2 py-1 border-r border-slate-100">ม.2</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">โรงเรียนตัวอย่างวิทยา</td>
                            <td className="px-2 py-1 text-center font-semibold text-blue-700 border-r border-slate-100">60</td>
                            <td className="px-2 py-1 text-center text-slate-400">-</td>
                          </tr>
                          <tr>
                            <td className="px-2 py-1 font-mono text-blue-700 border-r border-slate-100">67003</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">นาย กิตติพงษ์ มั่นคง</td>
                            <td className="px-2 py-1 border-r border-slate-100">กิต</td>
                            <td className="px-2 py-1 border-r border-slate-100">ม.3</td>
                            <td className="px-2 py-1 whitespace-nowrap border-r border-slate-100">โรงเรียนตัวอย่างวิทยา</td>
                            <td className="px-2 py-1 text-center font-semibold text-blue-700 border-r border-slate-100">55</td>
                            <td className="px-2 py-1 text-center font-semibold text-emerald-700">90</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <label className="block border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl p-5 text-center cursor-pointer bg-slate-50/60 transition-colors">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportFileChange}
                    className="hidden"
                  />
                  <p className="text-2xl mb-1">📂</p>
                  <p className="font-bold text-slate-700 text-xs">
                    {importFileName ? `ไฟล์ที่เลือก: ${importFileName}` : 'คลิกเพื่อเลือกไฟล์ Excel (.xlsx) หรือ CSV'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    รองรับทั้งภาษาไทยและอังกฤษ
                  </p>
                </label>

                {importError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs">
                    ⚠️ {importError}
                  </div>
                )}

                {importRows.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-bold text-emerald-700 text-xs">
                      ✓ พบข้อมูลพร้อมนำเข้าทั้งหมด {importRows.length} คน (ตัวอย่าง 5 คนแรก):
                    </p>
                    <div className="rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
                      {importRows.slice(0, 5).map((r, i) => (
                        <div key={i} className="px-3 py-2 bg-slate-50/50 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-800 truncate">
                            {i + 1}. {r.realName} <span className="text-blue-700">({r.idCode})</span>
                          </span>
                          <span className="text-slate-500 flex-shrink-0">
                            {r.grade} · {r.school}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 text-xs"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={importRows.length === 0 || isImportingBatch}
                  onClick={handleConfirmBulkImport}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-xs shadow-sm transition-all"
                >
                  {isImportingBatch ? '⏳ กำลังนำเข้า...' : `✓ นำเข้าทั้งหมด (${importRows.length} คน)`}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Teacher Quick-Start Guide Modal */}
      <TeacherGuideModal open={showTeacherGuide} onClose={() => setShowTeacherGuide(false)} />

      {/* Unified In-App Warning / Confirmation Modal */}
      <TeacherConfirmModal
        dialog={confirmDialog}
        isRunning={isConfirmRunning}
        onClose={() => setConfirmDialog(null)}
        onConfirmClick={async () => {
          if (!confirmDialog) return;
          setIsConfirmRunning(true);
          try {
            await confirmDialog.onConfirm();
          } finally {
            setIsConfirmRunning(false);
            setConfirmDialog(null);
          }
        }}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {(editSuccessToast || saveSuccessMsg) && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-lg border border-slate-700 text-xs font-bold flex items-center gap-2 max-w-[calc(100vw-3rem)]"
          >
            <span>{editSuccessToast || '✓ บันทึกและซิงค์การตั้งค่าไปยังผู้เรียนแล้ว'}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
