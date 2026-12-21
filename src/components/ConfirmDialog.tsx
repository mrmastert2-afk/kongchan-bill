import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmText = 'ຢືນຢັນ',
  cancelText = 'ຍົກເລີກ',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-sm rounded-3xl border-2 border-[#DDD6C8] shadow-2xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-[#FDECEE] text-[#C1272D]' : 'bg-[#FEF3DC] text-[#A65E00]'
            }`}
          >
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-bold text-[#1A1C1E] leading-snug">{title}</h3>
            <p className="text-base text-[#525B66] leading-relaxed">{message}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[54px] rounded-2xl bg-[#F1EFE9] hover:bg-[#E6E2D8] text-[#1A1C1E] font-bold text-lg border-2 border-[#DDD6C8] cursor-pointer active:scale-[0.98]"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`min-h-[54px] rounded-2xl text-white font-bold text-lg border-b-4 cursor-pointer active:scale-[0.98] disabled:opacity-60 ${
              danger
                ? 'bg-[#C1272D] hover:bg-[#A61E24] border-[#88161B]'
                : 'bg-[#1B3A5C] hover:bg-[#132B45] border-[#0E2034]'
            }`}
          >
            {loading ? 'ກຳລັງເຮັດ...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
