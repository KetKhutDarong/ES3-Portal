import React, { useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  User,
  Mail,
  Phone,
  GraduationCap,
  Calendar,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  KeyRound,
  Edit2,
  Save,
  X,
} from 'lucide-react';
import { Button, Input, Select, PageHeader } from '../components/common/index.js';

export const StudentProfileView: React.FC = () => {
  const { user, updateUser, refreshUser, logout, showToast, language, tr } = useAuth();
  const [activeTab, setActiveTab] = useState<'details' | 'security'>('details');

  // Edit details form state
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [email, setEmail] = useState<string>(user?.email || '');
  const [nameEnglish, setNameEnglish] = useState<string>(user?.nameEnglish || user?.name || '');
  const [nameKhmer, setNameKhmer] = useState<string>(user?.nameKhmer || '');
  const [phone, setPhone] = useState<string>(user?.phone || '');
  const [gender, setGender] = useState<string>(user?.gender || 'PREFER_NOT_TO_SAY');
  const [major, setMajor] = useState<string>(user?.major || 'Software Development');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [showPhotoModal, setShowPhotoModal] = useState<boolean>(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showCurrentPassword, setShowCurrentPassword] = useState<boolean>(false);
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  if (!user) return null;

  const isStudent = user.role === 'STUDENT';

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast(tr('Please enter a valid email address.', 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលដែលត្រឹមត្រូវ។'), 'error');
      return;
    }

    if (!isStudent && !nameEnglish.trim()) {
      showToast(tr('English full name is required.', 'តម្រូវឱ្យបញ្ចូលឈ្មោះពេញជាភាសាអង់គ្លេស។'), 'error');
      return;
    }

    try {
      setIsSavingProfile(true);
      const res = await api.updateSelfProfile(
        isStudent
          ? { email: cleanEmail }
          : {
              email: cleanEmail,
              nameEnglish: nameEnglish.trim(),
              nameKhmer: nameKhmer.trim(),
              phone: phone.trim(),
              gender,
              major: major.trim(),
            }
      );

      if (res.success) {
        if (res.user) {
          updateUser(res.user);
        }
        showToast(
          isStudent
            ? tr('Your email address has been updated.', 'អាសយដ្ឋានអ៊ីមែលរបស់អ្នកត្រូវបានធ្វើបច្ចុប្បន្នភាព។')
            : tr('Your academic profile has been updated.', 'ព័ត៌មានសិក្សារបស់អ្នកត្រូវបានធ្វើបច្ចុប្បន្នភាព។'),
          'success'
        );
        setIsEditing(false);
        void refreshUser();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to update profile.', 'បរាជ័យក្នុងការធ្វើបច្ចុប្បន្នភាពប្រវត្តិរូប។'), 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const compressImageToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read selected image file.'));
      reader.onload = () => {
        const rawDataUrl = reader.result as string;
        const img = new Image();
        img.onerror = () => {
          // If browser cannot decode image onto canvas (e.g. uncommon format) and under 1.5MB, upload raw
          if (file.size <= 1.5 * 1024 * 1024 && /^data:image\//i.test(rawDataUrl)) {
            resolve(rawDataUrl);
          } else {
            reject(new Error('Unsupported or unreadable image format. Please choose a JPG or PNG photo.'));
          }
        };
        img.onload = () => {
          const maxDim = 512;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.85);
          resolve(compressed);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Always reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
      showToast(tr('Please select a valid image file (JPG, PNG, or WebP).', 'សូមជ្រើសរើសឯកសាររូបភាពត្រឹមត្រូវ (JPG, PNG ឬ WebP)។'), 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast(tr('Image file must be under 15MB.', 'ទំហំឯកសាររូបភាពត្រូវតែតូចជាង ១៥ មេកាបៃ។'), 'error');
      return;
    }

    try {
      setIsSavingProfile(true);
      const compressedBase64 = await compressImageToDataUrl(file);
      const res = await api.updateSelfProfile({
        profilePicture: compressedBase64,
      });
      if (res.success) {
        updateUser(res.user ? { ...res.user, profilePicture: res.user.profilePicture || compressedBase64 } : { profilePicture: compressedBase64 });
        showToast(tr('Profile picture updated successfully.', 'រូបភាពប្រវត្តិរូបត្រូវបានធ្វើបច្ចុប្បន្នភាពដោយជោគជ័យ។'), 'success');
        void refreshUser();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to upload profile picture.', 'បរាជ័យក្នុងការបញ្ជូនរូបភាពប្រវត្តិរូប។'), 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRemovePhoto = async () => {
    try {
      setIsSavingProfile(true);
      const res = await api.updateSelfProfile({ profilePicture: null });
      if (res.success) {
        updateUser({ profilePicture: undefined });
        setShowPhotoModal(false);
        showToast(tr('Profile picture removed.', 'បានលុបរូបភាពប្រវត្តិរូប។'), 'success');
        void refreshUser();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to remove profile picture.', 'បរាជ័យក្នុងការលុបរូបភាពប្រវត្តិរូប។'), 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError(tr('Please provide your current password.', 'សូមផ្តល់ពាក្យសម្ងាត់បច្ចុប្បន្នរបស់អ្នក។'));
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError(
        tr('New password must be 8–128 characters long.', 'ពាក្យសម្ងាត់ថ្មីត្រូវតែមានប្រវែងពី ៨–១២៨ តួអក្សរ។')
      );
      return;
    }
    if (
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword) ||
      !/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword)
    ) {
      setPasswordError(
        tr(
          'New password must include an uppercase letter, lowercase letter, number, and special character.',
          'ពាក្យសម្ងាត់ថ្មីត្រូវតែរួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស។'
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(
        tr('New password and confirmation do not match.', 'ពាក្យសម្ងាត់ថ្មី និងការបញ្ជាក់មិនត្រូវគ្នាទេ។')
      );
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordError(
        tr(
          'New password must be different from your current password.',
          'ពាក្យសម្ងាត់ថ្មីត្រូវតែខុសពីពាក្យសម្ងាត់បច្ចុប្បន្នរបស់អ្នក។'
        )
      );
      return;
    }

    try {
      setIsChangingPassword(true);
      const res = await api.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.success) {
        if (res.token) {
          api.setAuthToken(res.token);
        }
        showToast(
          tr(
            'Password changed successfully. Your account is secured.',
            'បានផ្លាស់ប្តូរពាក្យសម្ងាត់ដោយជោគជ័យ។ គណនីរបស់អ្នកមានសុវត្ថិភាព។'
          ),
          'success'
        );
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      setPasswordError(err.message || tr('Failed to change password.', 'បរាជ័យក្នុងការផ្លាស់ប្តូរពាក្យសម្ងាត់។'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        title={tr('Account Profile & Security', 'ប្រវត្តិរូបគណនី និងសុវត្ថិភាព')}
        subtitle={tr(
          'Manage verified personal details, communication preferences, and security credentials',
          'គ្រប់គ្រងព័ត៌មានផ្ទាល់ខ្លួនដែលបានផ្ទៀងផ្ទាត់ ទំនាក់ទំនង និងព័ត៌មានសុវត្ថិភាព'
        )}
      />

      {/* Profile Header Badge Card */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] shadow-xs p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {user.profilePicture ? (
            <img
              src={user.profilePicture}
              alt={user.nameEnglish}
              className="w-14 h-14 rounded-full object-cover border-2 border-[#3B82F6] shadow-md cursor-pointer shrink-0"
              onClick={() => setShowPhotoModal(true)}
              title={tr('Click to see full profile picture', 'ចុចเพื่อดูรูปภาพโปรไฟล์เต็ม')}
            />
          ) : (
            <div
              className="w-14 h-14 rounded-full bg-[#1E293B] border-2 border-[#263247] text-[#3B82F6] flex items-center justify-center text-lg font-bold shrink-0 shadow-xs cursor-pointer"
              onClick={() => setShowPhotoModal(true)}
              title={tr('Click to add profile picture', 'ចុចដើម្បីបន្ថែមរូបភាពប្រវត្តិរូប')}
            >
              {(user.nameEnglish || user.name || 'U').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-semibold text-[#F8FAFC]">
                {user.nameEnglish || user.name}
              </h2>
              {user.nameKhmer && (
                <span className="text-xs text-[#94A3B8] font-medium font-khmer">
                  ({user.nameKhmer})
                </span>
              )}
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#1E293B] text-[#3B82F6] border border-[#263247]">
                {user.role === 'CLASS_MONITOR' ? tr('Class Monitor', 'ប្រធានថ្នាក់') : tr('Student', 'និស្សិត')}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] font-mono mt-0.5">
              {tr('Student ID:', 'លេខសម្គាល់និស្សិត៖')}{' '}
              <strong className="text-[#3B82F6]">{user.studentId || 'N/A'}</strong> ·{' '}
              {tr('Major:', 'ជំនាញ៖')} {user.major || 'Software Development'} ·{' '}
              {tr('Group:', 'ក្រុម៖')} {user.classGroup || 'ES3'} ·{' '}
              {tr(`Year ${user.year || 4}`, `ឆ្នាំទី ${user.year || 4}`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
          />
          <Button
            variant={isEditing ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => {
              if (!isEditing) {
                setEmail(user.email || '');
              }
              setIsEditing(!isEditing);
            }}
            leftIcon={<Edit2 className="w-3.5 h-3.5" />}
          >
            {isEditing
              ? tr('Cancel Edit', 'បោះបង់ការកែប្រែ')
              : isStudent
              ? tr('Edit Email', 'កែប្រែអ៊ីមែល')
              : tr('Edit Information', 'កែប្រែព័ត៌មាន')}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#263247] bg-[#0D1424] rounded-t-xl px-4 pt-1.5 border-x border-t">
        <button
          onClick={() => setActiveTab('details')}
          className={`py-2.5 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'details'
              ? 'border-[#3B82F6] text-[#F8FAFC]'
              : 'border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          <User className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>{tr('Profile Information', 'ព័ត៌មានប្រវត្តិរូប')}</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`py-2.5 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'security'
              ? 'border-[#3B82F6] text-[#F8FAFC]'
              : 'border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          <Lock className="w-3.5 h-3.5 text-[#8B5CF6]" />
          <span>{tr('Security & Password', 'សុវត្ថិភាព និងពាក្យសម្ងាត់')}</span>
        </button>
      </div>

      {/* TAB 1: Profile Information */}
      {activeTab === 'details' && (
        <div className="bg-[#0D1424] rounded-b-xl border border-t-0 border-[#263247] shadow-xs p-5 sm:p-6 space-y-5">
          {isEditing ? (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-xs text-[#94A3B8]">
                {isStudent ? (
                  language === 'km' ? (
                    <>
                      <strong className="text-[#3B82F6]">សេចក្តីជូនដំណឹងគោលការណ៍៖</strong> និស្សិតអាចកែប្រែបានតែ{' '}
                      <span className="text-[#F8FAFC] font-medium">អ៊ីមែល</span> និង{' '}
                      <span className="text-[#F8FAFC] font-medium">ពាក្យសម្ងាត់</span> ប៉ុណ្ណោះ។ ព័ត៌មានសិក្សា (ឈ្មោះ លេខសម្គាល់និស្សិត ជំនាញ ក្រុម ឆ្នាំទី ភេទ) ត្រូវបានគ្រប់គ្រងដោយប្រធានថ្នាក់។
                    </>
                  ) : (
                    <>
                      <strong className="text-[#3B82F6]">Policy Notice:</strong> Students can only edit their{' '}
                      <span className="text-[#F8FAFC] font-medium">Registered Email</span> and{' '}
                      <span className="text-[#F8FAFC] font-medium">Password</span>. Roster details (Name, Student ID, Major, Group, Year, Gender) are locked — contact your Class Monitor for changes.
                    </>
                  )
                ) : language === 'km' ? (
                  <>
                    <strong className="text-[#3B82F6]">សេចក្តីជូនដំណឹង៖</strong> លេខសម្គាល់ (<span className="font-mono text-[#F8FAFC]">{user.studentId}</span>) គឺជាព័ត៌មានដែលបានផ្ទៀងផ្ទាត់។
                  </>
                ) : (
                  <>
                    <strong className="text-[#3B82F6]">Policy Notice:</strong> Account ID (<span className="font-mono text-[#F8FAFC]">{user.studentId}</span>) is a verified identifier.
                  </>
                )}
              </div>

              <Input
                label={tr('Registered Email', 'អ៊ីមែលដែលបានចុះឈ្មោះ')}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                leftIcon={<Mail className="w-4 h-4" />}
              />

              {isStudent ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 opacity-75">
                  <Input
                    label={tr('Full Name (English) — Locked', 'ឈ្មោះពេញ (ភាសាអង់គ្លេស) — បានចាក់សោ')}
                    value={user.nameEnglish || user.name || ''}
                    disabled
                  />
                  <Input
                    label={tr('Major & Group — Locked', 'ជំនាញ និងក្រុម — បានចាក់សោ')}
                    value={`${user.major || 'Software Development'} · ${user.classGroup || 'ES3'} · ${tr(`Year ${user.year || 4}`, `ឆ្នាំទី ${user.year || 4}`)}`}
                    disabled
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label={tr('Full Name (English)', 'ឈ្មោះពេញ (ភាសាអង់គ្លេស)')}
                      required
                      value={nameEnglish}
                      onChange={(e) => setNameEnglish(e.target.value)}
                      placeholder="e.g. Soklay Rath"
                    />
                    <Input
                      label={tr('Full Name (Khmer)', 'ឈ្មោះពេញ (ភាសាខ្មែរ)')}
                      value={nameKhmer}
                      onChange={(e) => setNameKhmer(e.target.value)}
                      placeholder="ឧ. សុខឡាយ រ័ត្ន"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label={tr('Phone Number', 'លេខទូរស័ព្ទ')}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+855 12 345 678"
                      leftIcon={<Phone className="w-4 h-4" />}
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
                  </div>

                  <Input
                    label={tr('Department & Major', 'ដេប៉ាតឺម៉ង់ និងជំនាញ')}
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    placeholder={tr('Computer Science', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ')}
                    leftIcon={<GraduationCap className="w-4 h-4" />}
                  />
                </>
              )}

              <div className="pt-3 border-t border-[#263247] flex items-center justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setIsEditing(false)}>
                  {tr('Cancel', 'បោះបង់')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  isLoading={isSavingProfile}
                  leftIcon={<Save className="w-4 h-4" />}
                >
                  {isStudent
                    ? tr('Save Email', 'រក្សាទុកអ៊ីមែល')
                    : tr('Save Profile Changes', 'រក្សាទុកការផ្លាស់ប្តូរប្រវត្តិរូប')}
                </Button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Registered Email', 'អ៊ីមែលដែលបានចុះឈ្មោះ')}</span>
                <div className="flex items-center gap-1.5 font-medium text-[#F8FAFC]">
                  <Mail className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>{user.email}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Phone Number', 'លេខទូរស័ព្ទ')}</span>
                <div className="flex items-center gap-1.5 font-medium text-[#F8FAFC]">
                  <Phone className="w-3.5 h-3.5 text-[#00C896]" />
                  <span className="font-mono">{user.phone || tr('Not specified', 'មិនបានបញ្ជាក់')}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Department & Major', 'ដេប៉ាតឺម៉ង់ និងជំនាញ')}</span>
                <div className="flex items-center gap-1.5 font-medium text-[#F8FAFC]">
                  <GraduationCap className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>{user.major || tr('Computer Science', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ')}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Academic Year', 'ឆ្នាំសិក្សា')}</span>
                <div className="flex items-center gap-1.5 font-medium text-[#F8FAFC]">
                  <Calendar className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>{tr(`Year ${user.year || 3}`, `ឆ្នាំទី ${user.year || 3}`)}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Gender', 'ភេទ')}</span>
                <span className="font-medium text-[#F8FAFC]">
                  {user.gender === 'MALE'
                    ? tr('Male', 'ប្រុស')
                    : user.gender === 'FEMALE'
                    ? tr('Female', 'ស្រី')
                    : user.gender === 'OTHER'
                    ? tr('Other', 'ផ្សេងទៀត')
                    : tr('Prefer not to say', 'មិនបញ្ជាក់')}
                </span>
              </div>

              <div className="p-3.5 rounded-xl border border-[#263247] bg-[#1E293B]">
                <span className="text-[#94A3B8] block mb-1">{tr('Account Role & Permissions', 'តួនាទីគណនី និងសិទ្ធិប្រើប្រាស់')}</span>
                <span className="font-mono font-bold text-[#3B82F6]">
                  {user.role === 'CLASS_MONITOR' ? tr('CLASS MONITOR', 'ប្រធានថ្នាក់') : tr('STUDENT', 'និស្សិត')}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Security & Password */}
      {activeTab === 'security' && (
        <div className="bg-[#0D1424] rounded-b-2xl border border-t-0 border-[#263247] shadow-sm p-6 space-y-6">
          <div>
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              {tr('Change Account Password', 'ផ្លាស់ប្តូរពាក្យសម្ងាត់គណនី')}
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {tr(
                'Enter your current password followed by your new password to maintain account integrity.',
                'បញ្ចូលពាក្យសម្ងាត់បច្ចុប្បន្នរបស់អ្នក បន្ទាប់មកបញ្ចូលពាក្យសម្ងាត់ថ្មី ដើម្បីរក្សាសុវត្ថិភាពគណនី។'
              )}
            </p>
          </div>

          {passwordError && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div className="relative">
              <Input
                label={tr('Current Password', 'ពាក្យសម្ងាត់បច្ចុប្បន្ន')}
                type={showCurrentPassword ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                className="absolute right-3 top-8 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="relative">
              <Input
                label={tr(
                  'New Password (8+ chars, upper/lower/number/special)',
                  'ពាក្យសម្ងាត់ថ្មី (៨+ តួអក្សរ អក្សរធំ/តូច/លេខ/ពិសេស)'
                )}
                type={showNewPassword ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-8 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <Input
              label={tr('Confirm New Password', 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី')}
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />

            <Button
              variant="primary"
              size="md"
              type="submit"
              isLoading={isChangingPassword}
              leftIcon={<KeyRound className="w-4 h-4" />}
            >
              {tr('Update Password', 'ធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់')}
            </Button>
          </form>

          {/* Role-Based Security Notice */}
          <div className="pt-4 border-t border-[#263247] p-4 bg-[#1E293B] border rounded-xl text-xs text-[#94A3B8] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#F8FAFC]">
              <Lock className="w-3.5 h-3.5 text-[#00C896]" />
              <span>{tr('Security Boundary', 'ដែនសុវត្ថិភាព')}</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              {tr(
                'Student accounts are strictly non-administrative. All attendance scans require live server validation of rotating cryptographic nonces and 6-digit Secret Codes.',
                'គណនីនិស្សិតមិនមានសិទ្ធិគ្រប់គ្រងរដ្ឋបាលទេ។ ការស្កេនវត្តមានទាំងអស់តម្រូវឱ្យមានការផ្ទៀងផ្ទាត់ផ្ទាល់ពីម៉ាស៊ីនមេ និងលេខកូដសម្ងាត់ ៦ ខ្ទង់។'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Sign Out Footer */}
      <div className="p-4 bg-[#0D1424] rounded-2xl border border-[#263247] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-[#94A3B8]">
          {tr(
            'End your active session cleanly when finished on a shared workstation.',
            'បញ្ចប់សម័យប្រើប្រាស់របស់អ្នកដោយសុវត្ថិភាព នៅពេលប្រើប្រាស់រួចរាល់លើកុំព្យូទ័ររួម។'
          )}
        </div>
        <Button variant="danger" size="sm" onClick={logout}>
          {tr('Sign Out', 'ចាកចេញ')}
        </Button>
      </div>

      {showPhotoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/90 backdrop-blur-md">
          <div className="bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] max-w-md w-full p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {tr('Student Profile Picture', 'រូបភាពប្រវត្តិរូបនិស្សិត')}
              </h3>
              <button
                onClick={() => setShowPhotoModal(false)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex justify-center">
              {user.profilePicture ? (
                <img
                  src={user.profilePicture}
                  alt="Profile"
                  className="max-h-80 max-w-full rounded-xl object-contain border border-[#263247] shadow-lg"
                />
              ) : (
                <div className="w-32 h-32 rounded-full bg-[#1E293B] border-2 border-[#263247] text-[#3B82F6] flex items-center justify-center text-4xl font-bold shadow-inner">
                  {(user.nameEnglish || user.name || 'U').charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <p className="text-xs text-[#94A3B8]">
              {user.profilePicture
                ? tr('Verified profile photo for student identification.', 'រូបថតប្រវត្តិរូបដែលបានផ្ទៀងផ្ទាត់សម្រាប់ការសម្គាល់និស្សិត។')
                : tr('No profile picture uploaded yet. Choose one using the button below.', 'មិនទាន់បានបង្ហោះរូបភាពប្រវត្តិរូបទេ។ សូមជ្រើសរើសមួយដោយប្រើប៊ូតុងខាងក្រោម។')}
            </p>
            <div className="flex justify-center gap-2 pt-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowPhotoModal(false);
                  fileInputRef.current?.click();
                }}
              >
                {tr('Choose Picture', 'ជ្រើសរើសរូបភាព')}
              </Button>
              {user.profilePicture && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleRemovePhoto}
                  isLoading={isSavingProfile}
                >
                  {tr('Remove Photo', 'លុបរូបភាព')}
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowPhotoModal(false)}
              >
                {tr('Close', 'បិទ')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
