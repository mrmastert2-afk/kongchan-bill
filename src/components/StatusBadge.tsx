import React from 'react';
import type { PaymentStatus } from '../types';

interface StatusBadgeProps {
  status: PaymentStatus;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const sizeClass =
    size === 'md' ? 'px-3.5 py-1.5 text-sm font-bold' : 'px-3 py-1 text-xs font-bold';

  if (status === 'paid') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EE] text-[#157A45] border-2 border-[#157A45]/30 whitespace-nowrap ${sizeClass}`}
      >
        <span aria-hidden="true">✅</span>
        <span>ຈ່າຍແລ້ວ</span>
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-[#FEF3DC] text-[#A65E00] border-2 border-[#D98200]/40 whitespace-nowrap ${sizeClass}`}
      >
        <span aria-hidden="true">🟡</span>
        <span>ມັດຈຳ</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-[#FDECEE] text-[#C1272D] border-2 border-[#C1272D]/35 whitespace-nowrap ${sizeClass}`}
    >
      <span aria-hidden="true">🔴</span>
      <span>ຍັງບໍ່ຈ່າຍ</span>
    </span>
  );
};
