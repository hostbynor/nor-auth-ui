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

const COPY = {
  vi: {
    ssoBadge: 'Yêu cầu SSO',
    signInTitle: 'Đăng nhập HostByNor',
    signInSub: 'Một tài khoản dùng chung cho toàn bộ ứng dụng trên hostbynor.id.vn',
    consentTitle: 'Xác nhận đăng nhập',
    consentSub: 'Xem xét quyền truy cập trước khi tiếp tục',
    appRequesting: 'Ứng dụng đang yêu cầu truy cập',
    switchAccount: 'Đổi tài khoản',
    allowBtn: 'Cho phép & Tiếp tục',
    cancelBtn: 'Hủy',
    continueBtn: 'Tiếp tục',
    usernameLabel: 'Tên đăng nhập hoặc Email',
    passwordLabel: 'Mật khẩu',
    mfaTitle: 'Xác thực 2 lớp (MFA)',
    mfaSub: 'Nhập mã xác thực 6 số từ ứng dụng Authenticator hoặc mã khôi phục',
    mfaLabel: 'Mã xác thực / Mã khôi phục',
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
    defaultPerms: ['Đọc thông tin tài khoản cơ bản', 'Duy trì phiên đăng nhập an toàn'],
  },
  en: {
    ssoBadge: 'SSO Request',
    signInTitle: 'Sign in to HostByNor',
    signInSub: 'One shared account across all apps on hostbynor.id.vn',
    consentTitle: 'Confirm sign in',
    consentSub: 'Review requested permissions before continuing',
    appRequesting: 'Application requesting access',
    switchAccount: 'Switch account',
    allowBtn: 'Allow & Continue',
    cancelBtn: 'Cancel',
    continueBtn: 'Continue',
    usernameLabel: 'Username or Email',
    passwordLabel: 'Password',
    mfaTitle: 'Two-factor authentication',
    mfaSub: 'Enter the 6-digit code from your Authenticator app or a recovery code',
    mfaLabel: 'Authentication / Recovery code',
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
    defaultPerms: ['Read basic account profile', 'Maintain secure sign-in session'],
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
  if (params.get('display') === 'popup') return true;
  const nextVal = params.get('next') || '';
  return nextVal.includes('display=popup') || Boolean(window.opener);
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

function AutosubmitStage({ url, attrs, label }: { url: string; attrs: Record<string, string>; label: string }) {
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (isSafeRedirectUrl(url)) {
      formRef.current?.submit();
    }
  }, [url]);
  return (
    <div className="card-head">
      <span className="pill">HostByNor SSO</span>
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

  // Authentik FlowExecutorView expects original query params encoded inside `?query=...`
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
    setChallenge(data);
    setError(extractError(data));
    if (data.fields) {
      const init: Record<string, string> = {};
      for (const f of data.fields) {
        init[f.field_key] = f.initial_value ?? '';
      }
      setFormValues(init);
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
      void submitStage(formValues);
    }
  };

  const renderCardBody = () => {
    if (loading || !challenge) {
      return (
        <div className="card-head">
          <span className="pill">HostByNor SSO</span>
          <h1>{flowSlug.includes('invalidation') ? t.signingOut : '...'}</h1>
          <div className="spinner" />
          {error && <div className="error-box">{error}</div>}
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
            <span className="pill">{t.ssoBadge}</span>
            <h1>{t.consentTitle}</h1>
            <p className="subtitle">{t.consentSub}</p>
          </div>

          {error && <div className="error-box">{error}</div>}

          <div className="info-box">
            <div className="info-box-left">
              <div className="avatar">✓</div>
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
              className="icon-btn"
              title={t.switchAccount}
              onClick={() => window.location.assign(switchAccountUrl)}
            >
              {t.switchAccount}
            </button>
          </div>

          <ul className="perms">
            {perms.map((p, i) => (
              <li key={i}>
                <span className="perm-check">✓</span>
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
      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            <span className="pill">HostByNor SSO</span>
            <h1>{t.signInTitle}</h1>
            <p className="subtitle">{t.signInSub}</p>
          </div>
          {error && <div className="error-box">{error}</div>}
          <div className="field">
            <label htmlFor="uid_field">{t.usernameLabel}</label>
            <input
              id="uid_field"
              type="text"
              autoComplete="username"
              autoFocus
              required
              value={formValues.uid_field || ''}
              onChange={(e) => setFormValues((v) => ({ ...v, uid_field: e.target.value }))}
            />
          </div>
          {challenge.password_fields && (
            <div className="field">
              <label htmlFor="id_password">{t.passwordLabel}</label>
              <input
                id="id_password"
                type="password"
                autoComplete="current-password"
                required
                value={formValues.password || ''}
                onChange={(e) => setFormValues((v) => ({ ...v, password: e.target.value }))}
              />
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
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
      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            <span className="pill">{challenge.pending_user || 'HostByNor SSO'}</span>
            <h1>{t.passwordLabel}</h1>
          </div>
          {error && <div className="error-box">{error}</div>}
          <div className="field">
            <label htmlFor="password">{t.passwordLabel}</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={formValues.password || ''}
              onChange={(e) => setFormValues((v) => ({ ...v, password: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {t.continueBtn}
          </button>
          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                window.location.assign(
                  rawQuery
                    ? `/if/flow/default-authentication-flow/?${rawQuery}`
                    : '/if/flow/default-authentication-flow/'
                )
              }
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

      if (devices.length === 0 && configStages.length > 0) {
        return (
          <div>
            <div className="card-head">
              <span className="pill">{challenge.pending_user || 'MFA'}</span>
              <h1>{t.mfaSelectSetup}</h1>
            </div>
            {error && <div className="error-box">{error}</div>}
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
            <span className="pill">{challenge.pending_user ? `MFA · ${challenge.pending_user}` : 'MFA'}</span>
            <h1>{t.mfaTitle}</h1>
            <p className="subtitle">{supportsCode ? t.mfaSub : t.mfaUnsupported}</p>
          </div>
          {error && <div className="error-box">{error}</div>}
          {supportsCode && (
            <>
              <div className="field">
                <label htmlFor="mfa_code">{t.mfaLabel}</label>
                <input
                  id="mfa_code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={formValues.code || ''}
                  onChange={(e) => setFormValues((v) => ({ ...v, code: e.target.value }))}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {t.continueBtn}
              </button>
            </>
          )}
          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                window.location.assign(
                  rawQuery
                    ? `/if/flow/default-authentication-flow/?${rawQuery}`
                    : '/if/flow/default-authentication-flow/'
                )
              }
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
            <span className="pill">HostByNor SSO</span>
            <h1>{challenge.flow_info?.title || t.signInTitle}</h1>
          </div>
          {error && <div className="error-box">{error}</div>}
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
            return (
              <div className="field" key={f.field_key}>
                <label htmlFor={f.field_key}>{f.label}</label>
                <input
                  id={f.field_key}
                  type={f.type === 'password' ? 'password' : f.type === 'email' ? 'email' : 'text'}
                  required={f.required}
                  placeholder={f.placeholder}
                  value={formValues[f.field_key] || ''}
                  onChange={(e) => setFormValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                />
              </div>
            );
          })}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {t.continueBtn}
          </button>
          <div className="links-row">
            <button
              type="button"
              className="link-btn"
              onClick={() => window.location.assign('/if/flow/default-authentication-flow/')}
            >
              {t.backToLogin}
            </button>
          </div>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-email') {
      return (
        <div className="card-head">
          <span className="pill">Email</span>
          <h1>{t.emailSentTitle}</h1>
          <p className="subtitle">{t.emailSentSub}</p>
        </div>
      );
    }

    return (
      <div className="card-head">
        <span className="pill">SSO</span>
        <h1>{challenge.title || t.accessDeniedTitle}</h1>
        {error && <div className="error-box">{error}</div>}
        <div className="links-row">
          <button
            type="button"
            className="link-btn"
            onClick={() => window.location.assign('/if/flow/default-authentication-flow/')}
          >
            {t.backToLogin}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={`auth-shell${popupMode ? ' is-popup' : ''}`}>
      {!popupMode && (
        <div className="hud-tl">
          <span className="rec-dot" />
          <span>REC // SSO</span>
        </div>
      )}

      <div className="hud-tr">
        <button type="button" className="hud-btn" onClick={toggleTheme} aria-label="Toggle theme">
          {theme === 'dark' ? 'DARK' : 'LIGHT'}
        </button>
        <button type="button" className="hud-btn" onClick={toggleLang} aria-label="Toggle language">
          {lang.toUpperCase()}
        </button>
      </div>

      {!popupMode && <div className="hud-bl">HOSTBYNOR.ID.VN</div>}

      <main className="card-wrap">
        <section className="card">
          <a className="nor-logo" href="https://hostbynor.id.vn">
            nor<b>_</b>
            <i />
          </a>
          {renderCardBody()}
        </section>
      </main>
    </div>
  );
}
