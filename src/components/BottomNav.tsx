import React from 'react';
import { Home, ReceiptText, ClipboardList, Settings } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  unpaidCount: number;
  onChange: (tab: AppTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, unpaidCount, onChange }) => {
  const tabs: { id: AppTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: 'ໜ້າຫຼັກ', icon: <Home className="w-7 h-7" strokeWidth={2.2} /> },
    { id: 'create', label: 'ອອກບິນ', icon: <ReceiptText className="w-7 h-7" strokeWidth={2.2} /> },
    {
      id: 'history',
      label: 'ປະຫວັດ',
      icon: <ClipboardList className="w-7 h-7" strokeWidth={2.2} />,
      badge: unpaidCount,
    },
    { id: 'settings', label: 'ຕັ້ງຄ່າ', icon: <Settings className="w-7 h-7" strokeWidth={2.2} /> },
  ];

  return (
    <nav
      aria-label="ເມນູຫຼັກ"
      className="no-print fixed bottom-0 left-0 right-0 z-40 bg-white border-t-2 border-[#DDD6C8] shadow-[0_-4px_18px_rgba(27,58,92,0.08)] pb-safe"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 gap-1 px-2 pt-1.5 pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`relative min-h-[62px] rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-[0.97] ${
                active
                  ? 'bg-[#EBF2FA] text-[#1B3A5C] font-bold border-2 border-[#1B3A5C]/25'
                  : 'text-[#525B66] font-semibold hover:bg-[#F6F4EF] border-2 border-transparent'
              }`}
            >
              <span className="relative">
                {tab.icon}
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[22px] h-[22px] px-1 rounded-full bg-[#C1272D] text-white text-xs font-bold flex items-center justify-center tabular border-2 border-white">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </span>
              <span className="text-[14px] leading-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
