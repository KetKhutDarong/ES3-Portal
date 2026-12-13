import React, { useState } from 'react';
import { X, Copy, Check, KeyRound, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Button } from './common/index.js';
import { useAuth } from '../context/AuthContext.js';

interface TemporaryPasswordModalProps {
  student: {
    studentId: string;
    nameEnglish: string;
    nameKhmer?: string;
  };
  temporaryPassword: string;
  onClose: () => void;
}

export const TemporaryPasswordModal: React.FC<TemporaryPasswordModalProps> = ({
  student,
  temporaryPassword,
  onClose,
}) => {
  const { tr, language } = useAuth();
  const [copied, setCopied] = useState<boolean>(false);
  const displayName = language === 'km' && student.nameKhmer ? student.nameKhmer : student.nameEnglish;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#07090D] border-b border-[#263247] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {tr('Temporary Password Issued', 'ពាក្យសម្ងាត់បណ្តោះអាសន្នត្រូវបានចេញ')}
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                {displayName} ({student.studentId})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            {tr('A temporary password has been successfully generated for ', 'ពាក្យសម្ងាត់បណ្តោះអាសន្នត្រូវបានបង្កើតដោយជោគជ័យសម្រាប់ ')}
            <strong>{displayName}</strong>
            {tr('. Provide this code securely to the student.', '។ សូមផ្តល់កូដនេះដោយសុវត្ថិភាពទៅកាន់និស្សិត។')}
          </p>

          {/* Temporary Password Box */}
          <div className="p-4 bg-[#07090D] border border-amber-500/40 rounded-xl relative">
            <div className="text-[10px] uppercase font-mono tracking-wider text-amber-400 font-semibold mb-1">
              {tr('Temporary Access Code', 'កូដចូលប្រើបណ្តោះអាសន្ន')}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-lg font-bold text-[#F8FAFC] tracking-wider select-all break-all">
                {temporaryPassword}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="shrink-0 px-3 py-1.5 bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] border border-[#263247] hover:border-[#3B82F6]/50 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                title={tr('Copy temporary password', 'ចម្លងពាក្យសម្ងាត់បណ្តោះអាសន្ន')}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#00C896]" />
                    <span className="text-[#00C896]">{tr('Copied!', 'បានចម្លង!')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#3B82F6]" />
                    <span>{tr('Copy', 'ចម្លង')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Security Notice */}
          <div className="p-3 bg-[#1E293B]/70 border border-[#263247] rounded-xl space-y-2 text-xs text-[#94A3B8]">
            <div className="flex items-start gap-2 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div className="text-[11px] leading-relaxed">
                <strong>{tr('One-Time Display:', 'ការបង្ហាញតែម្តងគត់៖')}</strong>{' '}
                {tr(
                  'For security reasons, this temporary password will not be shown again. Please communicate it directly to the student in person.',
                  'ដើម្បីសុវត្ថិភាព ពាក្យសម្ងាត់បណ្តោះអាសន្ននេះនឹងមិនត្រូវបានបង្ហាញម្តងទៀតទេ។ សូមប្រាប់និស្សិតដោយផ្ទាល់។'
                )}
              </div>
            </div>
            <div className="flex items-start gap-2 text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#00C896]" />
              <div className="text-[11px] leading-relaxed">
                <strong>{tr('Mandatory Password Reset:', 'តម្រូវឱ្យប្តូរពាក្យសម្ងាត់ជាចាំបាច់៖')}</strong>{' '}
                {tr(
                  'When the student signs in with this temporary password, the system will immediately require them to create their own new personal password (at least 12 characters).',
                  'នៅពេលនិស្សិតចូលប្រើប្រាស់ដោយប្រើពាក្យសម្ងាត់បណ្តោះអាសន្ននេះ ប្រព័ន្ធនឹងតម្រូវឱ្យពួកគេបង្កើតពាក្យសម្ងាត់ផ្ទាល់ខ្លួនថ្មីភ្លាមៗ (យ៉ាងតិច ១២ តួអក្សរ)។'
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button variant="primary" size="sm" onClick={onClose}>
              {tr('Done & Dismiss', 'រួចរាល់ & បិទ')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
