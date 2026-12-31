import { useEffect, useRef, useState, type FormEvent } from 'react';

type Lang = 'vi' | 'en';
type Theme = 'dark' | 'light';

interface PromptField {
  field_key: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  initial_value?: string;
}

interface DeviceChallengeItem {
  device_class?: string;
  device_uid?: string;
  challenge?: Record<string, unknown>;
}

interface ConfigStageItem {
  pk: string;
  name?: string;
  verbose_name?: string;
}

interface FlowSource {
  name: string;
  icon_url?: string;
  promoted?: boolean;
  challenge?: {
    component?: string;
    to?: string;
    url?: string;
  };
}

interface FlowChallenge {
  component: string;
  type?: string;
  to?: string;
  token?: string;
  url?: string;
  attrs?: Record<string, string>;
  flow_info?: {
    title?: string;
    cancel_url?: string;
  };
  pending_user?: string;
  pending_user_avatar?: string;
  user_fields?: string[];
  password_fields?: boolean;
  sources?: FlowSource[];
  enroll_url?: string;
  recovery_url?: string;
  fields?: PromptField[];
  header_text?: string;
  permissions?: Array<{ name?: string; uid?: string }>;
  title?: string;
  device_challenges?: DeviceChallengeItem[];
  configuration_stages?: ConfigStageItem[];
  response_errors?: Record<string, Array<{ string?: string }>>;
  non_field_errors?: Array<{ string?: string }>;
  error_message?: string;
  detail?: string;
}

const THEME_STORAGE_KEY = 'nor_auth_theme';
const LANG_STORAGE_KEY = 'nor_auth_lang';
const POPUP_STORAGE_KEY = 'nor_auth_popup';

const COPY = {
  vi: {
    signInTitle: 'Đăng nhập HostByNor',
    signInSub: 'Một tài khoản cho toàn bộ ứng dụng trên hostbynor.id.vn',
    continueWithGoogle: 'Tiếp tục với Google',
    continueWithProvider: (name: string) => `Tiếp tục với ${name}`,
    socialDivider: 'hoặc tiếp tục với tài khoản HostByNor',
    consentTitle: 'Xác nhận đăng nhập',
    consentSub: 'Xem xét quyền truy cập trước khi tiếp tục',
    appRequesting: 'Ứng dụng đang yêu cầu truy cập',
    switchAccount: 'Đổi tài khoản',
    allowBtn: 'Cho phép & Tiếp tục',
    cancelBtn: 'Hủy',
    continueBtn: 'Tiếp tục',
    usernameLabel: 'Tên đăng nhập hoặc Email',
    usernamePlaceholder: 'name@example.com',
    passwordLabel: 'Mật khẩu',
    passwordTitle: 'Nhập mật khẩu',
    showPassword: 'Hiện mật khẩu',
    hidePassword: 'Ẩn mật khẩu',
    mfaTitle: 'Xác thực 2 lớp',
    mfaSub: 'Nhập mã 6 số từ ứng dụng Authenticator hoặc mã khôi phục',
    mfaLabel: 'Mã xác thực / Mã khôi phục',
    mfaPlaceholder: '000000',
    mfaUnsupported: 'Tài khoản này chỉ dùng thiết bị bảo mật không hỗ trợ mã số (Passkey/Duo).',
    mfaSelectSetup: 'Chọn phương thức thiết lập MFA',
    registerLink: 'Tạo tài khoản mới',
    forgotLink: 'Quên mật khẩu?',
    backToLogin: 'Quay lại đăng nhập',
    emailSentTitle: 'Kiểm tra hộp thư của bạn',
    emailSentSub: 'Liên kết xác thực hoặc đặt lại mật khẩu đã được gửi tới email của bạn.',
    accessDeniedTitle: 'Không thể tiếp tục',
    signingOut: 'Đang đăng xuất...',
    redirecting: 'Đang chuyển hướng...',
    loading: 'Đang tải...',
    defaultPerms: ['Đọc thông tin tài khoản cơ bản', 'Duy trì phiên đăng nhập an toàn'],
    switchToLight: 'Chuyển sang giao diện sáng',
    switchToDark: 'Chuyển sang giao diện tối',
    switchLang: 'Đổi ngôn ngữ sang Tiếng Anh',
  },
  en: {
    signInTitle: 'Sign in to HostByNor',
    signInSub: 'One account across all apps on hostbynor.id.vn',
    continueWithGoogle: 'Continue with Google',
    continueWithProvider: (name: string) => `Continue with ${name}`,
    socialDivider: 'or continue with HostByNor',
    consentTitle: 'Confirm sign in',
    consentSub: 'Review requested permissions before continuing',
    appRequesting: 'Application requesting access',
    switchAccount: 'Switch account',
    allowBtn: 'Allow & Continue',
    cancelBtn: 'Cancel',
    continueBtn: 'Continue',
    usernameLabel: 'Username or Email',
    usernamePlaceholder: 'name@example.com',
    passwordLabel: 'Password',
    passwordTitle: 'Enter your password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    mfaTitle: 'Two-factor authentication',
    mfaSub: 'Enter the 6-digit code from your Authenticator app or a recovery code',
    mfaLabel: 'Authentication / Recovery code',
    mfaPlaceholder: '000000',
    mfaUnsupported: 'This account only has non-code MFA devices (Passkey/Duo) configured.',
    mfaSelectSetup: 'Choose an MFA setup method',
    registerLink: 'Create account',
    forgotLink: 'Forgot password?',
    backToLogin: 'Back to sign in',
    emailSentTitle: 'Check your inbox',
    emailSentSub: 'A verification or password reset link has been sent to your email.',
    accessDeniedTitle: 'Unable to continue',
    signingOut: 'Signing out...',
    redirecting: 'Redirecting...',
    loading: 'Loading...',
    defaultPerms: ['Read basic account profile', 'Maintain secure sign-in session'],
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    switchLang: 'Switch language to Vietnamese',
  },
} as const;

function readCookie(name: string): string {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : '';
}

function getSafeFlowSlug(): string {
  const match = window.location.pathname.match(/\/if\/flow\/([^/]+)/);
  const raw = match?.[1] || 'default-authentication-flow';
  return /^[a-z0-9-]+$/i.test(raw) ? raw : 'default-authentication-flow';
}

function isSafeRedirectUrl(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isPopupDisplay(): boolean {
  const params = new URLSearchParams(window.location.search);
  const nextVal = params.get('next') || '';
  const detected =
    params.get('display') === 'popup' ||
    nextVal.includes('display=popup') ||
    Boolean(window.opener);
  if (detected) {
    try {
      sessionStorage.setItem(POPUP_STORAGE_KEY, '1');
    } catch {}
    return true;
  }
  try {
    return sessionStorage.getItem(POPUP_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function extractError(c: FlowChallenge | null): string | null {
  if (!c) return null;
  if (c.error_message) return c.error_message;
  if (c.detail) return c.detail;
  if (c.non_field_errors?.length) {
    return c.non_field_errors.map((e) => e.string).filter(Boolean).join(' ');
  }
  if (c.response_errors) {
    const msgs: string[] = [];
    for (const arr of Object.values(c.response_errors)) {
      for (const item of arr) {
        if (item.string) msgs.push(item.string);
      }
    }
    if (msgs.length) return msgs.join(' ');
  }
  return null;
}

function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {}
  return 'vi';
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="hbn-bg" x1="32" y1="0" x2="32" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1B4B" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#09090B" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hbn-acc" x1="22" y1="20" x2="42" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#09090B" />
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#hbn-bg)" />
      <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="14.25" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
      <path
        d="M32 13L47 19.2V31.5C47 41.2 40.6 48.8 32 52C23.4 48.8 17 41.2 17 31.5V19.2L32 13Z"
        stroke="#FAFAFA"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="29.5" r="5" stroke="url(#hbn-acc)" strokeWidth="2.8" />
      <path d="M32 34.5V41.5" stroke="url(#hbn-acc)" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg className="btn-social-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.86 8.88 4.75 12 4.75z"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}

function ThemeIcon({ theme }: { theme: Theme }) {
  if (theme === 'dark') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="perm-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  required,
  autoFocus,
  placeholder,
  showLabel,
  hideLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  showLabel: string;
  hideLabel: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          id={id}
          className="has-trailing"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          autoFocus={autoFocus}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="eye-btn"
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </div>
  );
}

function AutosubmitStage({ url, attrs, label }: { url: string; attrs: Record<string, string>; label: string }) {
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (isSafeRedirectUrl(url)) {
      formRef.current?.submit();
    }
  }, [url]);
  return (
    <div className="card-head centered">
      <h1>{label}</h1>
      <div className="spinner" />
      {isSafeRedirectUrl(url) && (
        <form ref={formRef} method="POST" action={url}>
          {Object.entries(attrs).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
        </form>
      )}
    </div>
  );
}

export function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [challenge, setChallenge] = useState<FlowChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});

  const t = COPY[lang];
  const flowSlug = getSafeFlowSlug();
  const popupMode = isPopupDisplay();

  const rawQuery = window.location.search.startsWith('?')
    ? window.location.search.slice(1)
    : window.location.search;
  const executorUrl = rawQuery
    ? `/api/v3/flows/executor/${flowSlug}/?query=${encodeURIComponent(rawQuery)}`
    : `/api/v3/flows/executor/${flowSlug}/`;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return;
      } catch {}
      setTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {}
      return next;
    });
  };

  const toggleLang = () => {
    setLang((prev) => {
      const next: Lang = prev === 'vi' ? 'en' : 'vi';
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {}
      return next;
    });
  };

  const handleChallengeResponse = (data: FlowChallenge) => {
    if (data.component === 'xak-flow-redirect' && isSafeRedirectUrl(data.to)) {
      window.location.assign(data.to);
      return;
    }
    const nextError = extractError(data);
    const sameComponent = challenge?.component === data.component;
    setChallenge(data);
    setError(nextError);
    if (data.fields) {
      const init: Record<string, string> = {};
      for (const f of data.fields) {
        init[f.field_key] = f.initial_value ?? '';
      }
      setFormValues(init);
    } else if (data.component === 'ak-stage-identification' && sameComponent && nextError) {
      setFormValues((prev) => ({ uid_field: prev.uid_field || '' }));
    } else {
      setFormValues({});
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(executorUrl, { credentials: 'same-origin' })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as FlowChallenge;
        if (!active) return;
        if (!res.ok) {
          setError(extractError(data) || `Lỗi xác thực (${res.status}).`);
          return;
        }
        handleChallengeResponse(data);
      })
      .catch(() => {
        if (active) setError('Không thể kết nối tới máy chủ xác thực.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [executorUrl]);

  const submitStage = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    setError(null);
    try {
      const csrf = readCookie('authentik_csrf');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (csrf) {
        headers['X-authentik-CSRF'] = csrf;
      }
      const body = challenge?.component
        ? { component: challenge.component, ...payload }
        : payload;
      const res = await fetch(executorUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as FlowChallenge;
      if (!res.ok && !data.component) {
        setError(extractError(data) || `Yêu cầu bị từ chối (${res.status}).`);
        return;
      }
      handleChallengeResponse(data);
    } catch {
      setError('Lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    if (challenge.component === 'ak-stage-identification') {
      const payload: Record<string, string> = {
        uid_field: (formValues.uid_field || '').trim(),
      };
      if (challenge.password_fields) {
        payload.password = formValues.password || '';
      }
      void submitStage(payload);
    } else if (challenge.component === 'ak-stage-password') {
      void submitStage({ password: formValues.password || '' });
    } else if (challenge.component === 'ak-stage-authenticator-validate') {
      void submitStage({ code: (formValues.code || '').trim() });
    } else if (challenge.component === 'ak-stage-prompt') {
      const payload: Record<string, unknown> = { ...formValues };
      for (const f of challenge.fields || []) {
        if (f.type === 'checkbox') {
          payload[f.field_key] = formValues[f.field_key] === 'true';
        }
      }
      void submitStage(payload);
    }
  };

  const resetToLogin = async () => {
    await fetch(challenge?.flow_info?.cancel_url || '/flows/-/cancel/', {
      credentials: 'same-origin',
    }).catch(() => {});
    window.location.assign(
      rawQuery
        ? `/if/flow/default-authentication-flow/?${rawQuery}`
        : '/if/flow/default-authentication-flow/'
    );
  };

  const handleSourceLogin = (source: FlowSource) => {
    let targetUrl = source.challenge?.to || source.challenge?.url;
    if (!isSafeRedirectUrl(targetUrl)) return;
    if (targetUrl.startsWith('/source/oauth/login/')) {
      const parsed = new URL(targetUrl, window.location.origin);
      if (!parsed.searchParams.has('next')) {
        const currentNext = new URLSearchParams(window.location.search).get('next');
        if (currentNext) {
          parsed.searchParams.set('next', currentNext);
          targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      }
    }
    window.location.assign(targetUrl);
  };

  const renderError = () =>
    error ? (
      <div className="error-box" role="alert">
        <AlertIcon />
        <span>{error}</span>
      </div>
    ) : null;

  const renderCardBody = () => {
    if (loading || !challenge) {
      return (
        <div className="card-head centered">
          <h1>{flowSlug.includes('invalidation') ? t.signingOut : t.loading}</h1>
          <div className="spinner" />
          {renderError()}
        </div>
      );
    }

    if (challenge.component === 'ak-stage-autosubmit' && challenge.url) {
      return (
        <AutosubmitStage
          url={challenge.url}
          attrs={challenge.attrs || {}}
          label={t.redirecting}
        />
      );
    }

    if (challenge.component === 'ak-stage-consent') {
      const appName =
        challenge.header_text?.replace(/^You're about to sign into\s+/i, '').replace(/\.$/, '') ||
        'HostByNor App';
      const userLabel = challenge.pending_user || 'User';
      const perms = challenge.permissions?.length
        ? challenge.permissions.map((p) => p.name || p.uid || '')
        : [...t.defaultPerms];

      const switchAccountUrl = rawQuery
        ? `/if/flow/default-invalidation-flow/?${rawQuery}`
        : '/if/flow/default-invalidation-flow/';

      return (
        <>
          <div className="card-head">
            <h1>{t.consentTitle}</h1>
            <p className="subtitle">{t.consentSub}</p>
          </div>

          {renderError()}

          <div className="info-box">
            <div className="info-box-left">
              <div className="avatar is-accent">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="18" height="18" x="3" y="3" rx="4" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
              </div>
              <div>
                <div className="info-title">{appName}</div>
                <div className="info-sub">{t.appRequesting}</div>
              </div>
            </div>
          </div>

          <div className="info-box">
            <div className="info-box-left">
              <div className="avatar">{userLabel.slice(0, 1).toUpperCase()}</div>
              <div>
                <div className="info-title">{userLabel}</div>
              </div>
            </div>
            <button
              type="button"
              className="switch-btn"
              onClick={() => window.location.assign(switchAccountUrl)}
            >
              {t.switchAccount}
            </button>
          </div>

          <ul className="perms">
            {perms.map((p, i) => (
              <li key={i}>
                <CheckIcon />
                <span>{p}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            className="btn btn-primary"
            disabled={submitting}
            onClick={() => void submitStage({ token: challenge.token || '' })}
          >
            {submitting && <span className="btn-spinner" aria-hidden="true" />}
            {t.allowBtn}
          </button>
          {isSafeRedirectUrl(challenge.flow_info?.cancel_url) && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => window.location.assign(challenge.flow_info!.cancel_url!)}
            >
              {t.cancelBtn}
            </button>
          )}
        </>
      );
    }

    if (challenge.component === 'ak-stage-identification') {
      const validSources = (challenge.sources || []).filter((s) =>
        isSafeRedirectUrl(s.challenge?.to || s.challenge?.url)
      );

      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            <h1>{t.signInTitle}</h1>
            <p className="subtitle">{t.signInSub}</p>
          </div>

          {renderError()}

          {validSources.length > 0 && (
            <>
              <div className="social-group">
                {validSources.map((source) => {
                  const isGoogle = source.name.toLowerCase().includes('google');
                  return (
                    <button
                      key={source.name}
                      type="button"
                      className="btn-social"
                      disabled={submitting}
                      onClick={() => handleSourceLogin(source)}
                    >
                      {isGoogle ? (
                        <GoogleIcon />
                      ) : isSafeRedirectUrl(source.icon_url) ? (
                        <img
                          className="btn-social-icon"
                          src={source.icon_url}
                          alt=""
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>
                        {isGoogle
                          ? t.continueWithGoogle
                          : t.continueWithProvider(source.name)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="divider">
                <span>{t.socialDivider}</span>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="uid_field">{t.usernameLabel}</label>
            <input
              id="uid_field"
              type="text"
              autoComplete="username"
              autoFocus={validSources.length === 0}
              placeholder={t.usernamePlaceholder}
              required
              value={formValues.uid_field || ''}
              onChange={(e) => setFormValues((v) => ({ ...v, uid_field: e.target.value }))}
            />
          </div>

          {challenge.password_fields && (
            <PasswordField
              id="id_password"
              label={t.passwordLabel}
              value={formValues.password || ''}
              onChange={(val) => setFormValues((v) => ({ ...v, password: val }))}
              required
              showLabel={t.showPassword}
              hideLabel={t.hidePassword}
            />
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting && <span className="btn-spinner" aria-hidden="true" />}
            {t.continueBtn}
          </button>

          <div className="links-row">
            {isSafeRedirectUrl(challenge.enroll_url) ? (
              <button
                type="button"
                className="link-btn"
                onClick={() => window.location.assign(challenge.enroll_url!)}
              >
                {t.registerLink}
              </button>
            ) : (
              <span />
            )}
            {isSafeRedirectUrl(challenge.recovery_url) && (
              <button
                type="button"
                className="link-btn"
                onClick={() => window.location.assign(challenge.recovery_url!)}
              >
                {t.forgotLink}
              </button>
            )}
          </div>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-password') {
      const userLabel = challenge.pending_user;
      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            {userLabel && (
              <div className="account-pill">
                <span className="account-pill-avatar">{userLabel.slice(0, 1).toUpperCase()}</span>
                <span className="account-pill-text">{userLabel}</span>
              </div>
            )}
            <h1>{t.passwordTitle}</h1>
          </div>

          {renderError()}

          <PasswordField
            id="password"
            label={t.passwordLabel}
            value={formValues.password || ''}
            onChange={(val) => setFormValues((v) => ({ ...v, password: val }))}
            required
            autoFocus
            showLabel={t.showPassword}
            hideLabel={t.hidePassword}
          />

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting && <span className="btn-spinner" aria-hidden="true" />}
            {t.continueBtn}
          </button>

          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() => void resetToLogin()}
            >
              {t.backToLogin}
            </button>
            {isSafeRedirectUrl(challenge.recovery_url) && (
              <button
                type="button"
                className="link-btn"
                onClick={() => window.location.assign(challenge.recovery_url!)}
              >
                {t.forgotLink}
              </button>
            )}
          </div>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-authenticator-validate') {
      const devices = challenge.device_challenges || [];
      const codeClasses = new Set(['totp', 'static', 'sms', 'email']);
      const supportsCode = devices.length === 0 || devices.some((d) => codeClasses.has(String(d.device_class || '')));
      const configStages = challenge.configuration_stages || [];
      const userLabel = challenge.pending_user;

      if (devices.length === 0 && configStages.length > 0) {
        return (
          <div>
            <div className="card-head">
              {userLabel && (
                <div className="account-pill">
                  <span className="account-pill-avatar">{userLabel.slice(0, 1).toUpperCase()}</span>
                  <span className="account-pill-text">{userLabel}</span>
                </div>
              )}
              <h1>{t.mfaSelectSetup}</h1>
            </div>
            {renderError()}
            {configStages.map((stage) => (
              <button
                key={stage.pk}
                type="button"
                className="btn btn-ghost"
                disabled={submitting}
                onClick={() => void submitStage({ selected_stage: stage.pk })}
              >
                {stage.verbose_name || stage.name || stage.pk}
              </button>
            ))}
          </div>
        );
      }

      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            {userLabel && (
              <div className="account-pill">
                <span className="account-pill-avatar">{userLabel.slice(0, 1).toUpperCase()}</span>
                <span className="account-pill-text">{userLabel}</span>
              </div>
            )}
            <h1>{t.mfaTitle}</h1>
            <p className="subtitle">{supportsCode ? t.mfaSub : t.mfaUnsupported}</p>
          </div>

          {renderError()}

          {supportsCode && (
            <>
              <div className="field">
                <label htmlFor="mfa_code">{t.mfaLabel}</label>
                <input
                  id="mfa_code"
                  className="code-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder={t.mfaPlaceholder}
                  autoFocus
                  required
                  value={formValues.code || ''}
                  onChange={(e) => setFormValues((v) => ({ ...v, code: e.target.value }))}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting && <span className="btn-spinner" aria-hidden="true" />}
                {t.continueBtn}
              </button>
            </>
          )}

          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() => void resetToLogin()}
            >
              {t.backToLogin}
            </button>
          </div>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-prompt') {
      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            <h1>{challenge.flow_info?.title || t.signInTitle}</h1>
          </div>
          {renderError()}
          {(challenge.fields || []).map((f) => {
            if (f.type === 'hidden') {
              return <input key={f.field_key} type="hidden" value={formValues[f.field_key] || ''} />;
            }
            if (f.type === 'static') {
              return (
                <p key={f.field_key} className="subtitle" style={{ marginBottom: 14 }}>
                  {f.initial_value || f.label}
                </p>
              );
            }
            if (f.type === 'checkbox') {
              return (
                <label className="field-checkbox" key={f.field_key}>
                  <input
                    type="checkbox"
                    checked={formValues[f.field_key] === 'true'}
                    onChange={(e) =>
                      setFormValues((v) => ({ ...v, [f.field_key]: e.target.checked ? 'true' : 'false' }))
                    }
                  />
                  <span>{f.label}</span>
                </label>
              );
            }
            if (f.type === 'password') {
              return (
                <PasswordField
                  key={f.field_key}
                  id={f.field_key}
                  label={f.label}
                  value={formValues[f.field_key] || ''}
                  onChange={(val) => setFormValues((v) => ({ ...v, [f.field_key]: val }))}
                  required={f.required}
                  placeholder={f.placeholder}
                  showLabel={t.showPassword}
                  hideLabel={t.hidePassword}
                />
              );
            }
            return (
              <div className="field" key={f.field_key}>
                <label htmlFor={f.field_key}>{f.label}</label>
                <input
                  id={f.field_key}
                  type={f.type === 'email' ? 'email' : 'text'}
                  required={f.required}
                  placeholder={f.placeholder}
                  value={formValues[f.field_key] || ''}
                  onChange={(e) => setFormValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                />
              </div>
            );
          })}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting && <span className="btn-spinner" aria-hidden="true" />}
            {t.continueBtn}
          </button>
          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() => void resetToLogin()}
            >
              {t.backToLogin}
            </button>
          </div>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-email') {
      return (
        <div>
          <div className="status-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          </div>
          <div className="card-head">
            <h1>{t.emailSentTitle}</h1>
            <p className="subtitle">{t.emailSentSub}</p>
          </div>
          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() => void resetToLogin()}
            >
              {t.backToLogin}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div>
        <div className="status-icon is-danger">
          <AlertIcon />
        </div>
        <div className="card-head">
          <h1>{challenge.title || t.accessDeniedTitle}</h1>
        </div>
        {renderError()}
        <div className="links-row">
          <button
            type="button"
            className="link-btn"
            onClick={() => void resetToLogin()}
          >
            {t.backToLogin}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={`auth-shell${popupMode ? ' is-popup' : ''}`}>
      <div className="topbar">
        <button
          type="button"
          className="control-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? t.switchToLight : t.switchToDark}
          title={theme === 'dark' ? t.switchToLight : t.switchToDark}
        >
          <ThemeIcon theme={theme} />
        </button>
        <button
          type="button"
          className="control-btn"
          onClick={toggleLang}
          aria-label={t.switchLang}
        >
          {lang.toUpperCase()}
        </button>
      </div>

      <main className="card-wrap">
        <section className="card">
          <a className="brand-row" href="https://hostbynor.id.vn">
            <BrandMark />
            <span className="brand-name">HostByNor</span>
          </a>
          {renderCardBody()}
        </section>

        {!popupMode && (
          <footer className="footer-note">
            <a href="https://hostbynor.id.vn">hostbynor.id.vn</a>
          </footer>
        )}
      </main>
    </div>
  );
}
