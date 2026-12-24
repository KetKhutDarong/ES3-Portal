import React, { useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { X, User, Mail, Phone, GraduationCap, ShieldCheck, AlertCircle, Check } from 'lucide-react';
import { Button, Input, Select } from './common/index.js';

interface StudentEditModalProps {
  student: any;
  onClose: () => void;
  onUpdated: () => void;
}

export const StudentEditModal: React.FC<StudentEditModalProps> = ({
  student,
  onClose,
  onUpdated,
}) => {
  const { showToast, tr } = useAuth();
  const [nameEnglish, setNameEnglish] = useState<string>(student.nameEnglish || student.name || '');
  const [nameKhmer, setNameKhmer] = useState<string>(student.nameKhmer || '');
  const [studentId, setStudentId] = useState<string>(student.studentId || '');
  const [dateOfBirth, setDateOfBirth] = useState<string>(student.dateOfBirth || '2004-05-15');
  const [joinedDate, setJoinedDate] = useState<string>(student.joinedDate || '');
  const [email, setEmail] = useState<string>(student.email || '');
  const [phone, setPhone] = useState<string>(student.phone || '');
  const [gender, setGender] = useState<string>(student.gender || 'PREFER_NOT_TO_SAY');
  const [major, setMajor] = useState<string>(student.major || 'Computer Science');
  const [year, setYear] = useState<number>(student.year || 3);
  const [classGroup, setClassGroup] = useState<string>(student.classGroup || '');
  const [accountStatus, setAccountStatus] = useState<string>(
    student.accountStatus ||
      (student.isActive === false
        ? 'DEACTIVATED'
        : student.activatedAt
        ? 'ACTIVE'
        : 'PENDING_ACTIVATION')
  );

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!nameEnglish.trim() || !studentId.trim()) {
      setErrorMessage(tr('English Full Name and Student ID are required.', 'តម្រូវឱ្យបំពេញ ឈ្មោះពេញជាភាសាអង់គ្លេស និងលេខសម្គាល់និស្សិត។'));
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
    if (dateOfBirth.trim() && (dateOfBirth.trim() > todayIso || dateOfBirth.trim() < '1940-01-01')) {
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
      const res = await api.updateStudent(student.id, {
        nameEnglish: nameEnglish.trim(),
        nameKhmer: nameKhmer.trim(),
        studentId: studentId.trim().toUpperCase(),
        dateOfBirth: dateOfBirth ? dateOfBirth.trim() : undefined,
        joinedDate: joinedDate.trim() ? joinedDate.trim() : null,
        email: email.trim() ? email.trim().toLowerCase() : '',
        phone: phone.trim(),
        gender,
        major: major.trim(),
        department: major.trim(),
        year: Number(year),
        classGroup: classGroup.trim(),
        accountStatus,
        isActive: accountStatus !== 'DEACTIVATED',
      });

      if (res.success) {
        showToast(tr('Student credentials updated successfully.', 'ព័ត៌មាននិស្សិតត្រូវបានកែប្រែដោយជោគជ័យ។'), 'success');
        onUpdated();
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || tr('Failed to update student profile.', 'មិនអាចកែប្រែប្រវត្តិរូបនិស្សិតបានទេ។'));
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
              {tr('Edit Student Information', 'កែសម្រួលព័ត៌មាននិស្សិត')}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {tr(
                'Updates preserve all historical attendance records and lecture enrollments.',
                'ការកែប្រែនឹងរក្សាទុកកំណត់ត្រាវត្តមាន និងការចុះឈ្មោះចូលរៀនពីមុនទាំងអស់។'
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
              placeholder="e.g. Soklay Rath"
              leftIcon={<User className="w-4 h-4" />}
            />
            <Input
              label={tr('Full Name (Khmer)', 'ឈ្មោះពេញ (ខ្មែរ)')}
              value={nameKhmer}
              onChange={(e) => setNameKhmer(e.target.value)}
              placeholder="e.g. សុខឡាយ រ័ត្ន"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={tr('Student ID *', 'លេខសម្គាល់និស្សិត *')}
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g. STU-1001"
            />
            <Select
              label={tr('Gender', 'ភេទ')}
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
              placeholder={tr('student@example.com (optional)', 'student@example.com (ជាជម្រើស)')}
              leftIcon={<Mail className="w-4 h-4" />}
            />
            <Input
              label={tr('Phone Number (Optional)', 'លេខទូរស័ព្ទ (ជាជម្រើស)')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +855 12 345 678"
              leftIcon={<Phone className="w-4 h-4" />}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label={tr('Program / Major', 'កម្មវិធីសិក្សា / ជំនាញ')}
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

          {/* Account Status */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#94A3B8]">
              {tr('Account Status *', 'ស្ថានភាពគណនី *')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setAccountStatus('ACTIVE')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  accountStatus === 'ACTIVE'
                    ? 'bg-[#00C896]/20 text-[#00C896] border-[#00C896] font-bold'
                    : 'bg-[#1E293B] text-[#94A3B8] border-[#263247] hover:text-[#F8FAFC]'
                }`}
              >
                {tr('Active', 'សកម្ម')}
              </button>
              <button
                type="button"
                onClick={() => setAccountStatus('PENDING_ACTIVATION')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  accountStatus === 'PENDING_ACTIVATION' || accountStatus === 'INVITED'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500 font-bold'
                    : 'bg-[#1E293B] text-[#94A3B8] border-[#263247] hover:text-[#F8FAFC]'
                }`}
              >
                {tr('Pending Activation', 'រង់ចាំការធ្វើឱ្យសកម្ម')}
              </button>
              <button
                type="button"
                onClick={() => setAccountStatus('DEACTIVATED')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  accountStatus === 'DEACTIVATED'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500 font-bold'
                    : 'bg-[#1E293B] text-[#94A3B8] border-[#263247] hover:text-[#F8FAFC]'
                }`}
              >
                {tr('Deactivated', 'បានបិទដំណើរការ')}
              </button>
            </div>
            <p className="text-[11px] text-[#94A3B8] pt-1">
              {tr(
                'Deactivated students cannot sign in or check in for attendance.',
                'និស្សិតដែលត្រូវបានបិទដំណើរការមិនអាចចូលប្រើប្រាស់ ឬចុះឈ្មោះវត្តមានបានទេ។'
              )}
            </p>
          </div>

          {/* Modal Actions */}
          <div className="pt-3 border-t border-[#263247] flex items-center justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {tr('Cancel', 'បោះបង់')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isLoading}
              leftIcon={<Check className="w-4 h-4" />}
            >
              {tr('Save Changes', 'រក្សាទុកការផ្លាស់ប្តូរ')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
