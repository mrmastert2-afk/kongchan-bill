import React, { useState } from 'react';
import { Eye, EyeOff, Store, Mail, Lock, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthPageProps {
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ';
  if (m.includes('email not confirmed')) return 'ກະລຸນາໄປກົດຢືນຢັນລິ້ງໃນອີເມວຂອງເຈົ້າກ່ອນເຂົ້າສູ່ລະບົບ';
  if (m.includes('user already registered')) return 'ອີເມວນີ້ຖືກລົງທະບຽນໄວ້ແລ້ວ ກະລຸນາເລືອກ "ເຂົ້າສູ່ລະບົບ"';
  if (m.includes('password should be at least')) return 'ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ';
  if (m.includes('email') && m.includes('invalid')) {
    return 'ອີເມວບໍ່ຖືກຕ້ອງ ຫຼື ບໍ່ຮອງຮັບໂດເມນນີ້ (ກະລຸນາໃຊ້ Gmail ຫຼື ອີເມວຈິງ)';
  }
  if (m.includes('rate limit')) return 'ກົດຫຼາຍເທື່ອເກີນໄປ ກະລຸນາລໍຖ້າຈັກໜ່ອຍແລ້ວລອງໃໝ່';
  return message;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onToast }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNeedsConfirm(false);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('ກະລຸນາໃສ່ອີເມວ ແລະ ລະຫັດຜ່ານໃຫ້ຄົບ');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setErrorMsg('ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(translateAuthError(error.message));
          return;
        }
        onToast('ເຂົ້າສູ່ລະບົບຮ້ານສຳເລັດແລ້ວ!', 'success');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(translateAuthError(error.message));
          return;
        }
        if (data.session) {
          onToast('ສ້າງບັນຊີຮ້ານ ແລະ ເຂົ້າສູ່ລະບົບສຳເລັດ!', 'success');
        } else {
          setNeedsConfirm(true);
        }
      }
    } catch {
      setErrorMsg('ບໍ່ສາມາດເຊື່ອມຕໍ່ອິນເຕີເນັດໄດ້ ກະລຸນາລອງໃໝ່');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto space-y-5">
        {/* Brand Header */}
        <div className="bg-[#1B3A5C] text-white rounded-3xl p-6 text-center shadow-lg border-b-4 border-[#132B45]">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#C84B14] flex items-center justify-center shadow-md mb-3">
            <Store className="w-9 h-9 text-white" strokeWidth={2.2} />
          </div>
          <h1 className="text-2xl font-bold leading-snug">ກອງຈັນ ວັດສະດຸກໍ່ສ້າງ</h1>
          <p className="text-sm text-white/90 font-semibold mt-1 tabular">
            ໂທ: 02055988559 / 02059688455
          </p>
          <p className="text-sm text-amber-200 font-semibold mt-2">
            ລະບົບອອກບິນຮ້ານ · ໃຊ້ງ່າຍ · ຊິ້ງຂ້າມມືຖືທຸກເຄື່ອງ
          </p>
        </div>

        {/* Auth Form Card */}
        <div className="bg-white rounded-3xl border-2 border-[#DDD6C8] shadow-md p-5 space-y-4">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#F1EFE9] p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setNeedsConfirm(false);
              }}
              className={`min-h-[48px] rounded-xl font-bold text-base cursor-pointer transition ${
                mode === 'login'
                  ? 'bg-[#1B3A5C] text-white shadow'
                  : 'text-[#525B66] hover:text-[#1A1C1E]'
              }`}
            >
              ເຂົ້າສູ່ລະບົບ
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
                setNeedsConfirm(false);
              }}
              className={`min-h-[48px] rounded-xl font-bold text-base cursor-pointer transition ${
                mode === 'signup'
                  ? 'bg-[#1B3A5C] text-white shadow'
                  : 'text-[#525B66] hover:text-[#1A1C1E]'
              }`}
            >
              ສ້າງບັນຊີໃໝ່
            </button>
          </div>

          {needsConfirm ? (
            <div className="p-4 rounded-2xl bg-[#E7F6EE] border-2 border-[#157A45]/35 space-y-2 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#157A45] mx-auto" />
              <div className="text-lg font-bold text-[#157A45]">ສົ່ງລິ້ງຢືນຢັນໄປທີ່ອີເມວແລ້ວ!</div>
              <p className="text-base text-[#1A1C1E] leading-relaxed">
                ກະລຸນາເປີດອີເມວ <span className="font-bold">{email}</span> ແລ້ວກົດລິ້ງຢືນຢັນ,
                ຈາກນັ້ນກັບມາກົດ <strong>ເຂົ້າສູ່ລະບົບ</strong> ໄດ້ເລີຍ.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setNeedsConfirm(false);
                }}
                className="w-full min-h-[52px] mt-2 rounded-2xl bg-[#157A45] text-white font-bold text-lg cursor-pointer"
              >
                ກັບໄປໜ້າເຂົ້າສູ່ລະບົບ
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-base font-bold text-[#1A1C1E] mb-1.5"
                >
                  ອີເມວຂອງຮ້ານ
                </label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-[#525B66] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full min-h-[54px] pl-12 pr-4 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-semibold text-[#1A1C1E] focus:border-[#1B3A5C]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-base font-bold text-[#1A1C1E] mb-1.5"
                >
                  ລະຫັດຜ່ານ
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-[#525B66] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="ຢ່າງໜ້ອຍ 6 ຕົວ"
                    className="w-full min-h-[54px] pl-12 pr-14 rounded-2xl border-2 border-[#CBD5E1] bg-[#FAF9F6] text-lg font-semibold text-[#1A1C1E] focus:border-[#1B3A5C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl flex items-center justify-center text-[#525B66] hover:bg-black/5 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-[#FDECEE] border-2 border-[#C1272D]/35 text-[#C1272D] font-bold text-base">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[60px] rounded-2xl bg-[#C84B14] hover:bg-[#B23E0E] text-white text-xl font-bold shadow-lg border-b-4 border-[#9C380C] cursor-pointer active:scale-[0.98] disabled:opacity-60"
              >
                {loading
                  ? 'ກຳລັງດຳເນີນການ...'
                  : mode === 'login'
                    ? 'ເຂົ້າສູ່ລະບົບຮ້ານ'
                    : 'ສ້າງບັນຊີຮ້ານໃໝ່'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-[#EFECE4] text-sm text-[#525B66] leading-relaxed text-center font-semibold">
            💡 ລ໋ອກອິນຄັ້ງດຽວ ລະບົບຈະຈຳໄວ້ຕະຫຼອດ — ພໍ່, ແມ່ ແລະ ລູກ
            ສາມາດໃຊ້ບັນຊີດຽວກັນເພື່ອຊິ້ງລາຄາ ແລະ ບິນທຸກເຄື່ອງໄດ້ທັນທີ.
          </div>
        </div>
      </div>
    </div>
  );
};
