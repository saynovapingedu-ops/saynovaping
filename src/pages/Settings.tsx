import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../store/settingsStore';
import { useAdminStore } from '../store/adminStore';
import { sfx } from '../lib/sound';
import { startBgm, stopBgm } from '../lib/bgm';
import PageHeader from '../components/PageHeader';
import { SCENARIO_META, CERT_STAGE_COUNT } from '../scenarios';
import { APP_VERSION } from '../lib/changelog';
import { usePlayerStore } from '../store/playerStore';
import { logTeacherActivity, fetchTeacherPasscode } from '../lib/cloudSync';

interface ToggleRowProps {
  icon: string;
  iconBg: string;
  label: string;
  description?: string;
  value: boolean;
  onToggle: () => void;
}

function ToggleRow({ icon, iconBg, label, description, value, onToggle }: ToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => {
        sfx.click();
        onToggle();
      }}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors"
    >
      <div
        className={`w-9 h-9 min-w-[36px] rounded-xl flex items-center justify-center text-base ${iconBg} shadow-clay-sm flex-shrink-0`}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-slate-800 text-sm leading-snug">{label}</p>
        {description && (
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <div
        className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex-shrink-0 ${
          value ? 'bg-sky-500 shadow-inner' : 'bg-slate-200'
        }`}
      >
        <div
          className={`w-5 h-5 bg-white rounded-full shadow-sm transform transition-transform duration-200 ${
            value ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </div>
    </button>
  );
}

export default function Settings() {
  const nav = useNavigate();
  const s = useSettingsStore();
  const admin = useAdminStore();
  const player = usePlayerStore();

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passError, setPassError] = useState(false);

  const isTeacherLoggedIn =
    admin.isTeacherAuthenticated && sessionStorage.getItem('hd_teacher_auth') === '1';

  const openAdminModal = () => {
    setPasscode('');
    setShowPasscode(false);
    setPassError(false);
    setShowAdminModal(true);
    fetchTeacherPasscode().then((code) => admin.setActivePasscode(code)).catch(() => {});
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const actor = player.lineName || player.realName || player.nickname || 'ผู้ใช้งาน';
    const latestCode = await fetchTeacherPasscode().catch(() => admin.activePasscode);
    admin.setActivePasscode(latestCode);
    if (admin.loginTeacher(passcode, latestCode)) {
      sfx.correct();
      logTeacherActivity('🔓 เข้าสู่ระบบ', 'เข้าสู่แดชบอร์ดอาจารย์ผ่านหน้าการตั้งค่า', actor);
      setShowAdminModal(false);
      setPasscode('');
      nav('/teacher-admin');
    } else {
      sfx.wrong();
      logTeacherActivity('⚠️ รหัสผิด', 'พยายามเข้าสู่แดชบอร์ดอาจารย์ (กรอกรหัสไม่ถูกต้อง)', actor);
      setPassError(true);
    }
  };

  return (
    <div className="min-h-screen pb-14 bg-[#FBF3EA] relative">
      <PageHeader title="⚙️ การตั้งค่า" backTo="/" />

      <main className="max-w-md md:max-w-xl lg:max-w-2xl mx-auto px-4 pt-5 space-y-4">
        {/* Section 1: เสียงและการสั่น */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 mb-2">
            เสียงและการสั่น
          </p>
          <div className="bg-[#FFFCF7] rounded-3xl border border-stone-200/80 shadow-clay overflow-hidden divide-y divide-stone-100">
            <ToggleRow
              icon="🔊"
              iconBg="bg-sky-50 text-sky-600"
              label="เสียงเอฟเฟกต์"
              description="เสียงแตะปุ่ม ตอบถูก-ผิด และเสียงฉลองผ่านด่าน"
              value={s.soundEnabled}
              onToggle={s.toggleSound}
            />
            <ToggleRow
              icon="🎵"
              iconBg="bg-indigo-50 text-indigo-600"
              label="เพลงประกอบ"
              description="ดนตรีบรรเลงสืบสวนเบาๆ สังเคราะห์ในเครื่อง ไม่ใช้อินเทอร์เน็ต"
              value={s.musicEnabled}
              onToggle={() => {
                const next = !s.musicEnabled;
                s.toggleMusic();
                if (next) startBgm();
                else stopBgm();
              }}
            />
            <ToggleRow
              icon="📳"
              iconBg="bg-amber-50 text-amber-600"
              label="ระบบสั่นตอบสนอง"
              description="สั่นเบาๆ เมื่อเลือกคำตอบหรือได้รับรางวัล"
              value={s.vibrationEnabled}
              onToggle={s.toggleVibration}
            />
          </div>
        </div>

        {/* Section 2: การแสดงผลและการเข้าถึง */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 mb-2">
            การแสดงผลและการเข้าถึง
          </p>
          <div className="bg-[#FFFCF7] rounded-3xl border border-stone-200/80 shadow-clay overflow-hidden divide-y divide-stone-100">
            {/* ขนาดตัวอักษร */}
            <div className="p-4">
              <div className="flex items-center gap-3.5 mb-3">
                <div className="w-9 h-9 min-w-[36px] rounded-xl flex items-center justify-center text-sm font-bold bg-teal-50 text-teal-700 shadow-clay-sm flex-shrink-0">
                  Aa
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-800 text-sm leading-snug">ขนาดตัวอักษร</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    ปรับขนาดข้อความในเกมให้อ่านสบายตา
                  </p>
                </div>
              </div>

              {/* Segmented control */}
              <div className="bg-slate-100/90 p-1 rounded-2xl grid grid-cols-3 gap-1">
                {(['sm', 'md', 'lg'] as const).map((size) => {
                  const active = s.fontSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        sfx.click();
                        s.setFontSize(size);
                      }}
                      className={`py-2 rounded-xl text-center transition-all ${
                        active
                          ? 'bg-white text-sky-700 font-extrabold shadow-clay-sm'
                          : 'text-slate-600 font-medium hover:text-slate-900'
                      }`}
                    >
                      <span
                        className={`block font-bold ${
                          size === 'sm' ? 'text-xs' : size === 'md' ? 'text-sm' : 'text-base'
                        }`}
                      >
                        Aa
                      </span>
                      <span className="text-[10px] opacity-80">
                        {size === 'sm' ? 'เล็ก' : size === 'md' ? 'ปกติ' : 'ใหญ่'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ลดการเคลื่อนไหว */}
            <ToggleRow
              icon="🎬"
              iconBg="bg-purple-50 text-purple-600"
              label="ลดการเคลื่อนไหว"
              description="ปิดเอฟเฟกต์เคลื่อนไหวและกระดาษโปรย สำหรับผู้ที่เวียนหัวง่าย"
              value={s.reducedMotion}
              onToggle={s.toggleReducedMotion}
            />
          </div>
        </div>

        {/* Section 3: สำหรับครู / อาจารย์ */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 mb-2">
            สำหรับครู / อาจารย์
          </p>
          <div className="bg-gradient-to-br from-[#FFFCF7] via-[#F7FBFF] to-[#EEF6FF] rounded-3xl border border-sky-200/80 shadow-clay overflow-hidden">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                if (isTeacherLoggedIn) {
                  nav('/teacher-admin');
                } else {
                  openAdminModal();
                }
              }}
              className="w-full flex items-center gap-3.5 p-4 text-left hover:bg-sky-50/60 active:scale-[0.995] transition-all group"
            >
              <div className="w-12 h-12 min-w-[48px] rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-clay-blue flex items-center justify-center text-2xl flex-shrink-0 group-hover:scale-105 transition-transform">
                👨‍🏫
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-display font-extrabold text-slate-900 text-sm sm:text-[15px] leading-snug">
                    แดชบอร์ดอาจารย์
                  </p>
                  {isTeacherLoggedIn ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/90 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                      <span>✓</span>
                      <span>เข้าสู่ระบบแล้ว</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                      <span>🔒</span>
                      <span>มีรหัสผ่าน</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  ดูคะแนนนักเรียน วิเคราะห์สถิติ และส่งออก Excel
                </p>
              </div>
              <div className="flex-shrink-0 flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-600 group-hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition-colors">
                <span>{isTeacherLoggedIn ? 'เปิด' : 'เข้าสู่ระบบ'}</span>
                <span aria-hidden="true">→</span>
              </div>
            </button>

            {isTeacherLoggedIn && (
              <div className="px-4 py-2.5 bg-white/70 border-t border-sky-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 font-medium">
                  สถานะ: ปลดล็อกสิทธิ์อาจารย์ชั่วคราวในแท็บนี้
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click();
                    admin.logoutTeacher();
                  }}
                  className="font-bold text-rose-600 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-rose-50 transition-colors"
                >
                  🚪 ออกจากระบบ
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Section 4: เกี่ยวกับแอปพลิเคชัน & กองทุนสนับสนุน */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 mb-2">
            เกี่ยวกับแอปพลิเคชัน
          </p>
          <div className="bg-[#FFFCF7] rounded-3xl border border-stone-200/80 shadow-clay p-4 space-y-3">
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500 font-medium">เวอร์ชันระบบ</span>
                <span className="font-mono font-bold text-sky-700 bg-sky-50 border border-sky-100 px-2 py-0.5 rounded-lg">
                  v{APP_VERSION} (Research Edition)
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-t border-slate-100">
                <span className="text-slate-500 font-medium">เนื้อหาบทเรียน</span>
                <span className="font-bold text-slate-800">
                  {SCENARIO_META.length} ด่าน (บทหลัก {CERT_STAGE_COUNT} + เสริม {SCENARIO_META.length - CERT_STAGE_COUNT})
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-t border-slate-100">
                <span className="text-slate-500 font-medium">มินิเกมฝึกทักษะ</span>
                <span className="font-bold text-slate-800">16 รูปแบบการเรียนรู้</span>
              </div>
            </div>

            {/* TMF Funding Credit */}
            <div className="pt-3.5 border-t border-slate-100 text-center">
              <p className="text-[11px] text-slate-500">
                โครงการ <strong className="text-slate-800 font-bold">"SayNo: สู้บุหรี่ไฟฟ้า"</strong> ได้รับทุนสนับสนุนจาก
              </p>
              <p className="font-display font-extrabold text-sky-700 text-sm mt-0.5">
                กองทุนพัฒนาสื่อปลอดภัยและสร้างสรรค์
              </p>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                Thai Media Fund
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Passcode Modal */}
      {showAdminModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowAdminModal(false)}
        >
          <div
            className="bg-[#FFFCF7] rounded-[28px] p-6 max-w-sm w-full shadow-2xl border border-stone-200/80 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center text-2xl shadow-clay-sm">
                🔒
              </div>
              <h3 className="font-display font-extrabold text-slate-900 text-base">
                เข้าสู่แดชบอร์ดอาจารย์
              </h3>
              <p className="text-xs text-slate-500">
                กรุณาใส่รหัสผ่านเพื่อเข้าใช้งานแดชบอร์ด
              </p>
            </div>

            <form onSubmit={handleAdminAuth} className="space-y-3 pt-1">
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    setPassError(false);
                  }}
                  placeholder="ใส่รหัสผ่านอาจารย์"
                  className={`w-full pl-10 pr-10 py-2.5 rounded-2xl border text-center font-bold tracking-widest text-sm focus:outline-none focus:ring-2 bg-white transition-all ${
                    passError
                      ? 'border-rose-400 focus:ring-rose-200 text-rose-600'
                      : 'border-slate-200 focus:ring-sky-300 text-slate-800'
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
                <p className="text-[11px] font-bold text-rose-500 text-center animate-shake">
                  ❌ รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all active:scale-95"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-clay-blue transition-all active:scale-95"
                >
                  เข้าสู่ระบบ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
