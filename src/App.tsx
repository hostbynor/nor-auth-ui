import { useEffect, useState, type FormEvent } from 'react';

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

interface FlowChallenge {
  component: string;
  type?: string;
  to?: string;
  flow_info?: {
    title?: string;
    cancel_url?: string;
  };
  pending_user?: string;
  pending_user_avatar?: string;
  user_fields?: string[];
  enroll_url?: string;
  recovery_url?: string;
  fields?: PromptField[];
  header_text?: string;
  permissions?: Array<{ name?: string; uid?: string }>;
  title?: string;
  device_challenges?: Array<{ device_class?: string }>;
  response_errors?: Record<string, Array<{ string?: string }>>;
  non_field_errors?: Array<{ string?: string }>;
  error_message?: string;
}

declare global {
  interface Window {
    NorPrefs?: {
      getTheme: () => Theme;
      setTheme: (t: Theme) => void;
      getLang: () => Lang;
      setLang: (l: Lang) => void;
    };
    NorAudio?: {
      play: (event: string, fromGesture?: boolean) => void;
    };
  }
}

const COPY = {
  vi: {
    ssoBadge: 'Yêu cầu SSO',
    signInTitle: 'Đăng nhập HostByNor',
    signInSub: 'Một tài khoản cho toàn hệ sinh thái hostbynor.id.vn',
    consentTitle: 'Xác nhận đăng nhập',
    consentSub: 'Xem xét quyền trước khi cho phép',
    appRequesting: 'Ứng dụng đang yêu cầu truy cập',
    switchAccount: 'Đổi tài khoản',
    allowBtn: 'Cho phép & Tiếp tục',
    cancelBtn: 'Hủy',
    continueBtn: 'Tiếp tục',
    usernameLabel: 'Tên đăng nhập hoặc Email',
    passwordLabel: 'Mật khẩu',
    mfaTitle: 'Xác thực 2 lớp (MFA)',
    mfaSub: 'Nhập mã 6 số từ ứng dụng Authenticator',
    mfaLabel: 'Mã xác thực 6 số',
    registerLink: 'Tạo tài khoản mới',
    forgotLink: 'Quên mật khẩu?',
    backToLogin: 'Quay lại đăng nhập',
    emailSentTitle: 'Kiểm tra hộp thư của bạn',
    emailSentSub: 'Chúng tôi đã gửi liên kết xác thực / đặt lại mật khẩu tới email của bạn.',
    accessDeniedTitle: 'Truy cập bị từ chối',
    defaultPerms: ['Đọc thông tin tài khoản cơ bản', 'Duy trì phiên đăng nhập an toàn'],
  },
  en: {
    ssoBadge: 'SSO Request',
    signInTitle: 'Sign in to HostByNor',
    signInSub: 'One account for the entire hostbynor.id.vn ecosystem',
    consentTitle: 'Confirm sign in',
    consentSub: 'Review permissions before allowing',
    appRequesting: 'Application requesting access',
    switchAccount: 'Switch account',
    allowBtn: 'Allow & Continue',
    cancelBtn: 'Cancel',
    continueBtn: 'Continue',
    usernameLabel: 'Username or Email',
    passwordLabel: 'Password',
    mfaTitle: 'Two-factor authentication',
    mfaSub: 'Enter the 6-digit code from your Authenticator app',
    mfaLabel: '6-digit code',
    registerLink: 'Create account',
    forgotLink: 'Forgot password?',
    backToLogin: 'Back to sign in',
    emailSentTitle: 'Check your inbox',
    emailSentSub: 'We sent a verification / password reset link to your email.',
    accessDeniedTitle: 'Access denied',
    defaultPerms: ['Read basic account profile', 'Maintain secure sign-in session'],
  },
} as const;

function getCookiePref(key: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${key}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function setCookiePref(key: string, val: string) {
  const host = window.location.hostname;
  const dom = host === 'hostbynor.id.vn' || host.endsWith('.hostbynor.id.vn') ? '; Domain=.hostbynor.id.vn' : '';
  document.cookie = `${key}=${encodeURIComponent(val)}; Path=/; Max-Age=31536000; SameSite=Lax${dom}`;
}

function getFlowSlug(): string {
  const match = window.location.pathname.match(/\/if\/flow\/([^/]+)/);
  return match?.[1] || 'default-authentication-flow';
}

function extractError(c: FlowChallenge | null): string | null {
  if (!c) return null;
  if (c.error_message) return c.error_message;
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

export function App() {
  const [theme, setTheme] = useState<Theme>(() => (getCookiePref('nor_theme') === 'light' ? 'light' : 'dark'));
  const [lang, setLang] = useState<Lang>(() => (getCookiePref('nor_lang') === 'en' ? 'en' : 'vi'));
  const [challenge, setChallenge] = useState<FlowChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});

  const t = COPY[lang];
  const flowSlug = getFlowSlug();
  const executorUrl = `/api/v3/flows/executor/${flowSlug}/${window.location.search}`;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (window.NorPrefs) window.NorPrefs.setTheme(next);
    else setCookiePref('nor_theme', next);
  };

  const toggleLang = () => {
    const next: Lang = lang === 'vi' ? 'en' : 'vi';
    setLang(next);
    if (window.NorPrefs) window.NorPrefs.setLang(next);
    else setCookiePref('nor_lang', next);
  };

  const handleChallengeResponse = async (data: FlowChallenge) => {
    if (data.component === 'xak-flow-redirect' && data.to) {
      window.NorAudio?.play('form-success', false);
      if (flowSlug.includes('invalidation')) {
        const appLogouts = [
          'https://kaiwatube.hostbynor.id.vn/api/auth/logout',
          'https://boardgames.hostbynor.id.vn/api/auth/logout',
        ];
        await Promise.race([
          Promise.allSettled(
            appLogouts.map((url) =>
              fetch(url, { method: 'POST', credentials: 'include', mode: 'no-cors' }),
            ),
          ),
          new Promise((r) => setTimeout(r, 450)),
        ]);
      }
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
      .then((r) => r.json())
      .then((data: FlowChallenge) => {
        if (active) handleChallengeResponse(data);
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
      const res = await fetch(executorUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as FlowChallenge;
      handleChallengeResponse(data);
    } catch {
      window.NorAudio?.play('form-error', true);
      setError('Lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    if (challenge.component === 'ak-stage-identification') {
      void submitStage({ uid_field: formValues.uid_field || '' });
    } else if (challenge.component === 'ak-stage-password') {
      void submitStage({ password: formValues.password || '' });
    } else if (challenge.component === 'ak-stage-authenticator-validate') {
      void submitStage({ code: formValues.code || '' });
    } else if (challenge.component === 'ak-stage-prompt') {
      void submitStage(formValues);
    }
  };

  const renderCardBody = () => {
    if (loading || !challenge) {
      return (
        <div className="card-head">
          <span className="pill">HostByNor SSO</span>
          <h1>...</h1>
        </div>
      );
    }

    if (challenge.component === 'ak-stage-consent') {
      const appName = challenge.header_text?.replace(/^You're about to sign into\s+/i, '').replace(/\.$/, '') || 'HostByNor App';
      const userLabel = challenge.pending_user || 'User';
      const perms = challenge.permissions?.length
        ? challenge.permissions.map((p) => p.name || p.uid || '')
        : [...t.defaultPerms];

      return (
        <>
          <div className="card-head">
            <span className="pill">{t.ssoBadge}</span>
            <h1>{t.consentTitle}</h1>
            <p className="subtitle">{t.consentSub}</p>
          </div>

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
              onClick={() => window.location.assign('/if/flow/default-invalidation-flow/')}
            >
              ⇄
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
            onClick={() => void submitStage({})}
          >
            {t.allowBtn}
          </button>
          {challenge.flow_info?.cancel_url && (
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
              autoFocus
              required
              value={formValues.uid_field || ''}
              onChange={(e) => setFormValues((v) => ({ ...v, uid_field: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {t.continueBtn}
          </button>
          <div className="links-row">
            {challenge.enroll_url ? (
              <button type="button" className="link-btn" onClick={() => window.location.assign(challenge.enroll_url!)}>
                {t.registerLink}
              </button>
            ) : <span />}
            {challenge.recovery_url && (
              <button type="button" className="link-btn" onClick={() => window.location.assign(challenge.recovery_url!)}>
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
              autoFocus
              required
              value={formValues.password || ''}
              onChange={(e) => setFormValues((v) => ({ ...v, password: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {t.continueBtn}
          </button>
        </form>
      );
    }

    if (challenge.component === 'ak-stage-authenticator-validate') {
      return (
        <form onSubmit={handleFormSubmit}>
          <div className="card-head">
            <span className="pill">MFA</span>
            <h1>{t.mfaTitle}</h1>
            <p className="subtitle">{t.mfaSub}</p>
          </div>
          {error && <div className="error-box">{error}</div>}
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
          {(challenge.fields || []).map((f) => (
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
          ))}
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
        <h1>{t.accessDeniedTitle}</h1>
        {error && <div className="error-box">{error}</div>}
      </div>
    );
  };

  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return Boolean((window as unknown as { NorAudio?: { isEnabled?: () => boolean } }).NorAudio?.isEnabled?.());
    } catch {
      return false;
    }
  });

  const toggleSound = () => {
    const audio = (window as unknown as { NorAudio?: { toggle?: () => boolean; play?: (k: string, f?: boolean) => void } }).NorAudio;
    if (audio?.toggle) {
      const next = audio.toggle();
      setSoundOn(Boolean(next));
      if (next) audio.play?.('click', false);
    } else {
      setSoundOn((s) => !s);
    }
  };

  return (
    <div className="auth-shell">
      <div className="hud-tl">
        <span className="rec-dot" />
        <span>REC // SSO</span>
      </div>

      <div className="hud-tr">
        <button type="button" className="hud-btn" onClick={toggleTheme} aria-label="Toggle theme">
          {theme === 'dark' ? 'DARK' : 'LIGHT'}
        </button>
        <button type="button" className="hud-btn" onClick={toggleLang} aria-label="Toggle language">
          {lang.toUpperCase()}
        </button>
      </div>

      <div className="hud-bl">HOSTBYNOR.ID.VN</div>

      <div className="hud-br">
        <button type="button" className="hud-btn" onClick={toggleSound}>
          {soundOn ? '♪ SOUND ON' : '♪ SOUND OFF'}
        </button>
      </div>

      <main className="card-wrap">
        <section className="card">
          <div className="nor-logo">
            nor<b>_</b>
            <i />
          </div>
          {renderCardBody()}
        </section>
      </main>
    </div>
  );
}
