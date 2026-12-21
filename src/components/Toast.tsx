import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'bg-[#C1272D] text-white border-[#991B1B]'
      : toast.tone === 'success'
        ? 'bg-[#157A45] text-white border-[#0F5A32]'
        : 'bg-[#1B3A5C] text-white border-[#132B45]';

  return (
    <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-2rem)] max-w-md pointer-events-auto">
      <div
        role="status"
        className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border-2 shadow-xl ${toneClass}`}
      >
        {toast.tone === 'error' ? (
          <AlertCircle className="w-6 h-6 shrink-0" />
        ) : (
          <CheckCircle2 className="w-6 h-6 shrink-0" />
        )}
        <p className="flex-1 text-base font-bold leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="ປິດການແຈ້ງເຕືອນ"
          className="p-1 rounded-lg hover:bg-white/20 cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
