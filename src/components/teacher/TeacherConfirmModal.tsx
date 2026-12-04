import { motion, AnimatePresence } from 'framer-motion';

export interface ConfirmDialogState {
  title: string;
  message: string;
  detail?: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
}

interface TeacherConfirmModalProps {
  dialog: ConfirmDialogState | null;
  isRunning: boolean;
  onClose: () => void;
  onConfirmClick: () => Promise<void>;
}

export default function TeacherConfirmModal({
  dialog,
  isRunning,
  onClose,
  onConfirmClick,
}: TeacherConfirmModalProps) {
  return (
    <AnimatePresence>
      {dialog && (
        <div
          onClick={() => !isRunning && onClose()}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0 ${
                  dialog.tone === 'danger' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {dialog.tone === 'danger' ? '🗑️' : '⚠️'}
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-slate-900 text-sm sm:text-base leading-snug">
                  {dialog.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{dialog.message}</p>
              </div>
            </div>

            {dialog.detail && (
              <div
                className={`p-3 rounded-2xl text-[11px] leading-relaxed border ${
                  dialog.tone === 'danger'
                    ? 'bg-rose-50/70 border-rose-200/80 text-rose-800'
                    : 'bg-slate-50 border-slate-200/80 text-slate-700'
                }`}
              >
                {dialog.detail}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isRunning}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={onConfirmClick}
                className={`px-4 py-2 rounded-xl text-white font-bold text-xs shadow-sm transition-all active:scale-95 ${
                  dialog.tone === 'danger' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isRunning ? '⏳ กำลังดำเนินการ...' : dialog.confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
