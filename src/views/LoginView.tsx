import React, { useState } from "react";
import { useAuth } from "../context/AuthContext.js";
import { api } from "../services/api.js";
import { Mail, ArrowRight, Sparkles, QrCode } from "lucide-react";
import { ForgotPasswordModal } from "../components/ForgotPasswordModal.js";
import { MandatoryPasswordChangeModal } from "../components/MandatoryPasswordChangeModal.js";
import { Button, Input, PasswordInput } from "../components/common/index.js";
import {
  getPendingCheckin,
  extractCheckinParamsFromUrl,
  hasOpenScannerIntent,
  extractOpenScannerIntentFromUrl,
} from "../utils/qrPayload.js";
import { PWAInstallButton } from "../components/PWAInstallButton.js";

interface LoginViewProps {
  onGoToActivate?: () => void;
  onGoToResetPassword?: (token: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onGoToActivate }) => {
  const { login, showToast, language, setLanguage, t, tr } = useAuth();
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);
  const [pendingChangeUser, setPendingChangeUser] = useState<any | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Login form state (clean empty inputs; no pre-filled credentials)
  const [identifier, setIdentifier] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const hasQueuedCheckin = Boolean(
    getPendingCheckin() || extractCheckinParamsFromUrl(window.location.search),
  );
  const hasPendingScannerOpen = Boolean(
    !hasQueuedCheckin &&
    (hasOpenScannerIntent() ||
      extractOpenScannerIntentFromUrl(window.location.search)),
  );

  const handleGoToActivation = () => {
    if (onGoToActivate) {
      onGoToActivate();
    } else {
      window.history.replaceState(
        {},
        document.title,
        `${window.location.pathname}?activate=true`,
      );
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!identifier.trim()) {
      setLoginError(
        tr(
          "Please enter your Student ID or email address.",
          "សូមបញ្ចូលលេខសម្គាល់និស្សិត ឬអាសយដ្ឋានអ៊ីមែលរបស់អ្នក។",
        ),
      );
      return;
    }
    if (!password.trim()) {
      setLoginError(
        tr("Please enter your password.", "សូមបញ្ចូលពាក្យសម្ងាត់របស់អ្នក។"),
      );
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.login(identifier.trim(), password.trim());
      const user = res.user || (res as any).data?.user;
      const token = res.token || (res as any).data?.token;

      if (res.success && user && token) {
        // If user must change password, store token in memory and open mandatory change modal
        if (user.mustChangePassword || (res as any).mustChangePassword) {
          api.setAuthToken(token);
          setPendingChangeUser({ user, token });
          return;
        }

        login(token, user);
      } else {
        throw new Error(
          res.message ||
            tr(
              "Authentication succeeded but user profile was missing.",
              "ការផ្ទៀងផ្ទាត់បានជោគជ័យ ប៉ុន្តែព័ត៌មានគណនីបាត់បង់។",
            ),
        );
      }
    } catch (err: any) {
      const msg =
        err.message ||
        tr(
          "Login failed. Please check your credentials.",
          "ការចូលប្រើប្រាស់បរាជ័យ។ សូមពិនិត្យមើលព័ត៌មានសម្ងាត់របស់អ្នក។",
        );
      setLoginError(msg);
      showToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const isPendingActivationError =
    loginError && loginError.toLowerCase().includes("not been activated");

  return (
    <div className="min-h-screen bg-[#07090D] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative text-[#F8FAFC]">
      {/* Background ambient glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#3B82F6]/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -right-40 w-96 h-96 bg-[#8B5CF6]/10 rounded-full blur-3xl" />
      </div>

      {/* Top right install & language switch */}
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <PWAInstallButton />
        <button
          onClick={() => setLanguage(language === "en" ? "km" : "en")}
          className="px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] bg-[#0D1424] border border-[#263247] rounded-lg hover:bg-[#1E293B] hover:border-[#3B82F6]/50 transition-colors cursor-pointer shadow-sm"
        >
          {language === "en" ? "ភាសាខ្មែរ (KM)" : "English (EN)"}
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl overflow-hidden bg-[#080E1E] border border-[#263247] mb-3 shadow-lg shadow-blue-500/20">
            <img
              src="/assets/aistudio/ES3_Verification_Scan_Logo_f283c70a.png"
              alt="ES3 Monitor Logo"
              className="w-full h-full object-cover scale-[1.18]"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {t.appName}
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">{t.subtitle}</p>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#0D1424] py-6 px-6 sm:px-8 shadow-xl border border-[#263247] rounded-xl">
          <div className="mb-5 pb-3 border-b border-[#263247]">
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {tr("Sign In to Your Account", "ចូលប្រើប្រាស់គណនីរបស់អ្នក")}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {tr(
                "Enter your Student ID or registered university email",
                "បញ្ចូលលេខសម្គាល់និស្សិត ឬ អ៊ីមែលសាកលវិទ្យាល័យដែលបានចុះឈ្មោះ",
              )}
            </p>
          </div>

          {(hasQueuedCheckin || hasPendingScannerOpen) && (
            <div className="mb-4 p-3 bg-[#00C896]/10 border border-[#00C896]/30 rounded-xl flex items-start gap-2.5 text-xs text-[#F8FAFC]">
              <QrCode className="w-4 h-4 text-[#00C896] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#00C896]">
                  {hasQueuedCheckin
                    ? tr(
                        "Classroom QR Check-in Queued",
                        "បានរក្សាទុកកូដ QR ចុះវត្តមាន",
                      )
                    : tr(
                        "Attendance Scanner Ready",
                        "ម៉ាស៊ីនស្កេនវត្តមានរួចរាល់",
                      )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-relaxed">
                  {hasQueuedCheckin
                    ? tr(
                        "Sign in once in this browser (Safari/Chrome) to jump straight to check-in. Future Phone Camera scans will open your account directly without signing in again.",
                        "សូមចូលគណនីម្តងក្នុងកម្មវិធីរុករកនេះ (Safari/Chrome) ដើម្បីបន្តចុះវត្តមានភ្លាមៗ។ លើកក្រោយការស្កេន QR តាមកាមេរ៉ាទូរស័ព្ទនឹងបើកចូលគណនីដោយស្វ័យប្រវត្តិ។",
                      )
                    : tr(
                        "Sign in once in this browser (Safari/Chrome) to go straight to the camera attendance scanner.",
                        "សូមចូលគណនីម្តងក្នុងកម្មវិធីរុករកនេះ (Safari/Chrome) ដើម្បីបើកកាមេរ៉ាស្កេនវត្តមានភ្លាមៗ។",
                      )}
                </p>
              </div>
            </div>
          )}

          {loginError && (
            <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
              <p>{loginError}</p>
              {isPendingActivationError && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={handleGoToActivation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#00C896] hover:bg-[#00b085] text-[#07090D] font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {tr("Activate Account Now", "បើកដំណើរការគណនីឥឡូវនេះ")}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
            <Input
              label={tr("Student ID or Email", "លេខសម្គាល់និស្សិត ឬ អ៊ីមែល")}
              required
              autoComplete="username"
              placeholder={tr(
                "e.g. STU-1001 or user@university.edu",
                "ឧ. STU-1001 ឬ user@university.edu",
              )}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
            />

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#94A3B8]">
                  {t.password} *
                </span>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-[11px] text-[#3B82F6] hover:text-blue-400 hover:underline transition-colors cursor-pointer"
                >
                  {t.forgotPassword}
                </button>
              </div>
              <PasswordInput
                required
                autoComplete="current-password"
                placeholder={tr(
                  "Enter your account password",
                  "បញ្ចូលពាក្យសម្ងាត់គណនីរបស់អ្នក",
                )}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isLoading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {t.login}
            </Button>

            {/* Self-Service Account Activation Callout */}
            <div className="p-3 bg-gradient-to-r from-[#00C896]/10 to-[#3B82F6]/10 border border-[#00C896]/30 rounded-xl flex items-center justify-between gap-2 mt-4">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#F8FAFC]">
                  {tr("New Student Account?", "គណនីនិស្សិតថ្មីមែនទេ?")}
                </div>
                <div className="text-[11px] text-[#94A3B8]">
                  {tr(
                    "Activate with Student ID & Personal Email",
                    "បើកដំណើរការជាមួយលេខសម្គាល់និស្សិត និងអ៊ីមែលផ្ទាល់ខ្លួន",
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoToActivation}
                className="shrink-0 px-3 py-1.5 bg-[#00C896] hover:bg-[#00b085] text-[#07090D] font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                {tr("Activate Account", "បើកដំណើរការគណនី")}
              </button>
            </div>
          </form>
        </div>
      </div>

      {showForgotModal && (
        <ForgotPasswordModal onClose={() => setShowForgotModal(false)} />
      )}

      {pendingChangeUser && (
        <MandatoryPasswordChangeModal
          initialIdentifier={identifier}
          onSuccess={(updatedUser, newToken) => {
            login(newToken, updatedUser);
            setPendingChangeUser(null);
          }}
          onCancel={() => {
            api.setAuthToken(null);
            setPendingChangeUser(null);
          }}
        />
      )}
    </div>
  );
};
