import type { TeacherActivityLog } from '../../lib/cloudSync';

interface TeacherExportExtrasProps {
  showExportGuide: boolean;
  setShowExportGuide: (v: boolean) => void;
  showDataDictionary: boolean;
  setShowDataDictionary: (v: boolean) => void;
  activityLogs: TeacherActivityLog[];
  isLoadingLogs: boolean;
  onRefreshLogs: () => void;
}

export default function TeacherExportExtras({
  showExportGuide,
  setShowExportGuide,
  showDataDictionary,
  setShowDataDictionary,
  activityLogs,
  isLoadingLogs,
  onRefreshLogs,
}: TeacherExportExtrasProps) {
  return (
    <>
      {/* COLLAPSIBLE GUIDES */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-3 self-start">
          <div
            onClick={() => setShowExportGuide(!showExportGuide)}
            className="flex items-center justify-between cursor-pointer select-none"
          >
            <h3 className="font-display font-extrabold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
              <span>📚</span> คู่มือการนำข้อมูลไปใช้งานวิจัย
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">
              {showExportGuide ? '▲ ซ่อน' : '▼ เปิดดู'}
            </span>
          </div>

          {showExportGuide && (
            <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100 animate-fade-in">
              <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100 space-y-1">
                <p className="font-bold text-emerald-900">📊 1. ไฟล์ Excel (.xlsx) ครบ 4 ชีต</p>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  กดปุ่มสีเขียวด้านบนเพื่อรับไฟล์ Excel ที่รวมรายชื่อนักเรียน, คะแนนรายข้อ 1/0, สรุปสถิติบทที่ 4 และทะเบียนเกียรติบัตรไว้ในไฟล์เดียว
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-1">
                <p className="font-bold text-indigo-900">🔢 2. ไฟล์ CSV (1/0) สำหรับ SPSS</p>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  แปลงข้อที่ตอบถูกเป็น 1 และตอบผิดเป็น 0 พร้อมตั้งชื่อตัวแปร Pre_K1 - Post_K8 สำหรับนำเข้าโปรแกรม SPSS หาค่า p, r และ Alpha ได้ทันที
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-3 self-start">
          <div
            onClick={() => setShowDataDictionary(!showDataDictionary)}
            className="flex items-center justify-between cursor-pointer select-none"
          >
            <h3 className="font-display font-extrabold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
              <span>📋</span> โครงสร้างข้อมูลหลัก 18 คอลัมน์
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">
              {showDataDictionary ? '▲ ซ่อน' : '▼ เปิดดู'}
            </span>
          </div>

          {showDataDictionary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-100 animate-fade-in">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-slate-800">1. ข้อมูลผู้เรียน</p>
                <p className="text-[11px] text-slate-500">ลำดับ, รหัส ID, ชื่อ-นามสกุล, ชื่อเล่น, ชั้น, โรงเรียน</p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-sky-800">2. ก่อนเรียน & หลังเรียน</p>
                <p className="text-[11px] text-slate-500">Pre/Post ความรู้ (%), ทักษะปฏิเสธ (/100), พัฒนาการ (Delta %)</p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-indigo-800">3. ภารกิจเกม & แชตบอต</p>
                <p className="text-[11px] text-slate-500">ด่านที่ผ่าน (1-8), คะแนน XP, ประเมินความพึงพอใจบอท (1-5)</p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-amber-800">4. ทะเบียนเกียรติบัตร</p>
                <p className="text-[11px] text-slate-500">เลขที่เกียรติบัตร, วันที่ออกเกียรติบัตร, เวลาใช้งานล่าสุด</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TEACHER ACTIVITY & ACCESS LOG */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display font-extrabold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
              <span>🕵️</span> ประวัติการเข้าใช้งาน & การจัดการระบบ (Activity Log)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              บันทึกอัตโนมัติว่าใครเข้าสู่ระบบ ปรับโหมด แก้ไข/ลบ หรือส่งออกข้อมูลเมื่อไหร่ (ล่าสุด {activityLogs.length} รายการ)
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshLogs}
            disabled={isLoadingLogs}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors"
          >
            <span className={isLoadingLogs ? 'animate-spin' : ''}>🔄</span>
            <span>{isLoadingLogs ? 'กำลังโหลด...' : 'รีเฟรชประวัติ'}</span>
          </button>
        </div>

        {activityLogs.length === 0 ? (
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs text-slate-500">
            ยังไม่มีประวัติการทำรายการในระบบ (เมื่อมีการล็อกอิน แก้ไข หรือส่งออกข้อมูล ประวัติจะแสดงที่นี่ทันที)
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/40">
            {activityLogs.map((log) => {
              const isWarn = log.action.includes('รหัสผิด') || log.action.includes('ลบ');
              return (
                <div
                  key={log.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs bg-white/70"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex-shrink-0 border ${
                        isWarn
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="text-slate-800 font-medium leading-snug break-words">{log.detail}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 flex-shrink-0 sm:text-right">
                    <span className="font-semibold text-slate-600">{log.actor}</span>
                    <span>·</span>
                    <span className="font-mono">
                      {new Date(log.at).toLocaleString('th-TH', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
