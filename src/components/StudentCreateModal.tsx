import React, { useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { X, User, Mail, Phone, AlertCircle, Plus, Send, Info } from 'lucide-react';
import { Button, Input, Select } from './common/index.js';

interface StudentCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export const StudentCreateModal: React.FC<StudentCreateModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { showToast, tr } = useAuth();
  const [nameEnglish, setNameEnglish] = useState<string>('');
  const [nameKhmer, setNameKhmer] = useState<string>('');
  const [studentId, setStudentId] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('2004-05-15');
  const [joinedDate, setJoinedDate] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [gender, setGender] = useState<string>('MALE');
  const [major, setMajor] = useState<string>('Computer Science');
  const [year, setYear] = useState<number>(3);
  const [classGroup, setClassGroup] = useState<string>('CS-Year3-A');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!nameEnglish.trim() || !studentId.trim() || !dateOfBirth.trim()) {
      setErrorMessage(
        tr(
          'English Full Name, Student ID, and Date of Birth are required.',
          'តម្រូវឱ្យបំពេញ ឈ្មោះពេញជាភាសាអង់គ្លេស លេខសម្គាល់និស្សិត និងថ្ងៃខែឆ្នាំកំណើត។'
        )
      );
      return;
    }
    if (!/^[A-Za-z0-9-]{4,30}$/.test(studentId.trim())) {
      setErrorMessage(
        tr(
          'Student ID must be 4–30 characters using letters, numbers, or hyphens only.',
          'លេខសម្គាល់និស្សិតត្រូវមាន ៤–៣០ តួអក្សរ (អក្សរ លេខ ឬសញ្ញា - ប៉ុណ្ណោះ)។'
        )
      );
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (dateOfBirth.trim() > todayIso || dateOfBirth.trim() < '1940-01-01') {
      setErrorMessage(
        tr(
          'Please enter a valid Date of Birth (cannot be in the future).',
          'សូមបញ្ចូលថ្ងៃខែឆ្នាំកំណើតដែលត្រឹមត្រូវ (មិនអាចជាថ្ងៃអនាគតបានទេ)។'
        )
      );
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setErrorMessage(
        tr('Please enter a valid email address.', 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលដែលត្រឹមត្រូវ។')
      );
      return;
    }
    if (phone.trim() && !/^[+]?[0-9\s\-()]{8,20}$/.test(phone.trim())) {
      setErrorMessage(
        tr(
          'Please enter a valid phone number (digits, spaces, +, or - only).',
          'សូមបញ្ចូលលេខទូរស័ព្ទដែលត្រឹមត្រូវ (លេខ ដកឃ្លា + ឬ - ប៉ុណ្ណោះ)។'
        )
      );
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.createStudent({
        studentId: studentId.trim().toUpperCase(),
        nameEnglish: nameEnglish.trim(),
        nameKhmer: nameKhmer.trim(),
        gender,
        dateOfBirth: dateOfBirth.trim(),
        joinedDate: joinedDate.trim() || null,
        email: email.trim().toLowerCase() || undefined,
        phone: phone.trim() || undefined,
        department: major.trim(),
        major: major.trim(),
        year: Number(year),
        classGroup: classGroup.trim() || undefined,
      });

      if (res.success) {
        showToast(
          res.message || tr('Student account created in PENDING_ACTIVATION status!', 'គណនីនិស្សិតត្រូវបានបង្កើតក្នុងស្ថានភាពរង់ចាំការធ្វើឱ្យសកម្ម!'),
          'success'
        );
        onCreated();
        onClose();
        // Reset form
        setNameEnglish('');
        setNameKhmer('');
        setStudentId('');
        setDateOfBirth('2004-05-15');
        setJoinedDate('');
        setEmail('');
        setPhone('');
        setClassGroup('CS-Year3-A');
      }
    } catch (err: any) {
      setErrorMessage(err.message || tr('Failed to create student account.', 'មិនអាចបង្កើតគណនីនិស្សិតបានទេ។'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/90 backdrop-blur-md">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] max-w-lg w-full max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#263247] bg-[#07090D]">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {tr('Create Student Account & Send Invitation', 'បង្កើតគណនីនិស្សិត និងផ្ញើលិខិតអញ្ជើញ')}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {tr(
                'Add a student to the directory. A single-use activation invitation will be sent to their email.',
                'បន្ថែមនិស្សិតទៅក្នុងបញ្ជី។ លិខិតអញ្ជើញប្រើបានម្តងនឹងត្រូវបានផ្ញើទៅកាន់អ៊ីមែលរបស់ពួកគេ។'
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error notification if any */}
        {errorMessage && (
          <div className="mx-5 mt-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2.5 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={tr('Full Name (English) *', 'ឈ្មោះពេញ (អង់គ្លេស) *')}
              required
              value={nameEnglish}
              onChange={(e) => setNameEnglish(e.target.value)}
              placeholder={tr('e.g. Chan Dara', 'ឧ. Chan Dara')}
              leftIcon={<User className="w-4 h-4" />}
            />
            <Input
              label={tr('Full Name (Khmer)', 'ឈ្មោះពេញ (ខ្មែរ)')}
              value={nameKhmer}
              onChange={(e) => setNameKhmer(e.target.value)}
              placeholder={tr('e.g. ចាន់ តារា', 'ឧ. ចាន់ តារា')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={tr('Student ID (Unique) *', 'លេខសម្គាល់និស្សិត *')}
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g. STU-1025"
            />
            <Select
              label={tr('Sex / Gender *', 'ភេទ *')}
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              options={[
                { value: 'MALE', label: tr('Male', 'ប្រុស') },
                { value: 'FEMALE', label: tr('Female', 'ស្រី') },
                { value: 'OTHER', label: tr('Other', 'ផ្សេងទៀត') },
                { value: 'PREFER_NOT_TO_SAY', label: tr('Prefer not to say', 'មិនបញ្ជាក់') },
              ]}
            />
            <Input
              label={tr('Date of Birth *', 'ថ្ងៃខែឆ្នាំកំណើត *')}
              type="date"
              required
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={tr('Email Address (Optional)', 'អាសយដ្ឋានអ៊ីមែល (ជាជម្រើស)')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr('student@university.edu (optional)', 'student@university.edu (ជាជម្រើស)')}
              leftIcon={<Mail className="w-4 h-4" />}
            />
            <Input
              label={tr('Phone Number (Optional)', 'លេខទូរស័ព្ទ (ជាជម្រើស)')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={tr('e.g. +855 12 999 888 (optional)', 'ឧ. +855 12 999 888 (ជាជម្រើស)')}
              leftIcon={<Phone className="w-4 h-4" />}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label={tr('Department / Major', 'ដេប៉ាតឺម៉ង់ / ជំនាញ')}
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              options={[
                { value: 'Computer Science', label: tr('Computer Science', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ') },
                { value: 'Software Engineering', label: tr('Software Engineering', 'វិស្វកម្មសូហ្វវែរ') },
                { value: 'Data Science', label: tr('Data Science', 'វិទ្យាសាស្ត្រទិន្នន័យ') },
                { value: 'Information Technology', label: tr('Information Technology', 'បច្ចេកវិទ្យាព័ត៌មាន') },
              ]}
            />
            <Select
              label={tr('Academic Year', 'ឆ្នាំសិក្សា')}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              options={[
                { value: 1, label: tr('Year 1', 'ឆ្នាំទី ១') },
                { value: 2, label: tr('Year 2', 'ឆ្នាំទី ២') },
                { value: 3, label: tr('Year 3', 'ឆ្នាំទី ៣') },
                { value: 4, label: tr('Year 4', 'ឆ្នាំទី ៤') },
              ]}
            />
            <Input
              label={tr('Class / Group', 'ថ្នាក់ / ក្រុម')}
              value={classGroup}
              onChange={(e) => setClassGroup(e.target.value)}
              placeholder="e.g. CS-Year3-A"
            />
          </div>

          <div className="space-y-1">
            <Input
              label={tr('Join Date (Late Transfer, Optional)', 'ថ្ងៃចូលរៀន (ផ្ទេរចូលពាក់កណ្តាលឆមាស)')}
              type="date"
              value={joinedDate}
              onChange={(e) => setJoinedDate(e.target.value)}
            />
            <p className="text-[11px] text-[#94A3B8]">
              {tr(
                'Leave blank if enrolled from semester start. Sessions before this date will never auto-mark Absent.',
                'ទុកទទេប្រសិនបើចូលរៀនពីដើមឆមាស។ ម៉ោងរៀនមុនថ្ងៃនេះនឹងមិនត្រូវបានកត់ត្រា A ដោយស្វ័យប្រវត្តិទេ។'
              )}
            </p>
          </div>

          {/* Self-service activation notice */}
          <div className="p-3.5 bg-[#1E293B]/70 border border-[#263247] rounded-xl flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <Info className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold text-[#F8FAFC]">
                {tr('Self-Service Account Activation:', 'ការធ្វើឱ្យគណនីសកម្មដោយខ្លួនឯង៖')}
              </span>
              <p>
                {tr(
                  'The student account will be initialized in PENDING_ACTIVATION status. Neither an email address nor phone number is required. The student will self-activate their account on the "Activate Account" page using their Student ID and Date of Birth to create their personal password (minimum 8 characters).',
                  'គណនីនិស្សិតនឹងត្រូវបានបង្កើតក្នុងស្ថានភាពរង់ចាំការធ្វើឱ្យសកម្ម។ មិនតម្រូវឱ្យមានអ៊ីមែល ឬលេខទូរស័ព្ទទេ។ និស្សិតអាចធ្វើឱ្យគណនីសកម្មដោយខ្លួនឯងនៅលើទំព័រ "ធ្វើឱ្យគណនីសកម្ម" ដោយប្រើលេខសម្គាល់និស្សិត និងថ្ងៃខែឆ្នាំកំណើតដើម្បីបង្កើតពាក្យសម្ងាត់ផ្ទាល់ខ្លួន (យ៉ាងតិច ៨ តួអក្សរ)។'
                )}
              </p>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="pt-3 border-t border-[#263247] flex items-center justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={isLoading}>
              {tr('Cancel', 'បោះបង់')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isLoading}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              {tr('Create Student Account', 'បង្កើតគណនីនិស្សិត')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
