import { motion, AnimatePresence } from 'framer-motion';

interface TeacherGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export default function TeacherGuideModal({ open, onClose }: TeacherGuideModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center text-xl">
                  📖
                </span>
                <div>
                  <h3 className="font-display font-black text-base leading-tight">
                    คู่มือการใช้งานแดชบอร์ดอาจารย์
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    สรุปวิธีใช้งานทุกปุ่มและทุกเมนูแบบเข้าใจง่าย
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-sm font-bold transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-2">
                <p className="font-display font-extrabold text-blue-900 text-xs sm:text-sm">
                  ⚡ วิธีใช้คุมสอบในห้องเรียน (3 ขั้นตอน)
                </p>
                <ol className="space-y-1.5 text-[11px] sm:text-xs text-slate-700 list-decimal list-inside">
                  <li>
                    <b>ก่อนเริ่มสอน:</b> ไปที่แท็บ <b>🎯 จัดสอบ & ข้อสอบ</b> เลือก <span className="font-bold text-blue-700">"คุมสอบก่อนเรียน"</span> เพื่อให้นักเรียนทำ Pre-test พร้อมกัน
                  </li>
                  <li>
                    <b>ระหว่างเรียน / ท้ายคาบ:</b> สลับเป็น <span className="font-bold text-blue-700">"เรียนรู้ในคาบ"</span> และเมื่อเรียนจบให้สลับเป็น <span className="font-bold text-blue-700">"คุมสอบหลังเรียน"</span> (ระบบจะซิงค์ไปยังเครื่องนักเรียนทุกคนอัตโนมัติ)
                  </li>
                  <li>
                    <b>สรุปคะแนน & ตัดเกรด:</b> ไปที่แท็บ <b>👥 รายชื่อ & คะแนน</b> เลือกโรงเรียนและรอบเวลา แล้วกดจัดอันดับคะแนน หรือกด <b>📊 โหลด Excel</b> ได้ทันที
                  </li>
                </ol>
              </div>

              <div className="space-y-2">
                <p className="font-display font-extrabold text-slate-900 text-xs sm:text-sm">
                  🧭 หน้าที่ของแต่ละแท็บ (5 แท็บหลัก)
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <b className="text-slate-900">📊 หน้าหลัก:</b> ดูสถานะระบบปัจจุบัน, ภาพรวมคะแนนเฉลี่ย Pre/Post, ค่าพัฒนาการ และปุ่มสลับโหมดด่วน
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <b className="text-slate-900">👥 รายชื่อ & คะแนน:</b> ค้นหาชื่อ/รหัส, <b>กรองตามโรงเรียน + ช่วงเวลาสอบ + สถานะ + ระดับชั้น</b>, <b>จัดอันดับคะแนน</b> และแตะที่ชื่อเพื่อดูคำตอบรายข้อ
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <b className="text-slate-900">✏️ จัดการรายชื่อ:</b> เพิ่มรายชื่อนักศึกษาทีละคน, นำเข้าจากไฟล์ Excel/CSV ทีเดียวทั้งห้อง, แก้ไข หรือลบข้อมูล
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <b className="text-slate-900">🎯 จัดสอบ & ข้อสอบ:</b> ตั้งค่า <b>⚡ โหมดจัดสอบ</b>, เปลี่ยนรหัสผ่านอาจารย์ และวิเคราะห์ผลข้อสอบรายข้อ
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <b className="text-slate-900">☁️ คลาวด์ & ส่งออก:</b> ดาวน์โหลด Excel (.xlsx) 4 ชีต, CSV สำหรับ SPSS, ดูโควต้าฐานข้อมูล และประวัติการใช้งาน
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-display font-extrabold text-slate-900 text-xs sm:text-sm">
                  🔘 ปุ่มเมนูด้านบน
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-sky-50 border border-sky-100">
                    <b>🔄 รีเฟรชข้อมูล:</b> ดึงคะแนนล่าสุดของนักเรียนจากคลาวด์
                  </div>
                  <div className="p-2 rounded-xl bg-rose-50 border border-rose-100">
                    <b>🚪 ออกจากระบบ:</b> ล็อกหน้าจออาจารย์เมื่อเลิกใช้งาน
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm active:scale-95 transition-all"
              >
                เข้าใจแล้ว — เริ่มใช้งาน
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
