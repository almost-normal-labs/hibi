import { useI18n } from "../i18n/index.jsx";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { HibiLogo, HibiStamp } from "../components/BrandMark";
import { LanguageToggle } from "../i18n";
import { useAppearance } from "../theme/appearance";
import "./auth.css";

// The security check only renders when a site key is configured, so it loads on demand.
const HCaptcha = lazy(() => import("@hcaptcha/react-hcaptcha"));

function GoogleMark() {
  return (
    <svg className="auth-google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285f4"
        d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.4 2.9-7.5Z"
      />
      <path
        fill="#34a853"
        d="M12 22c2.7 0 5-.9 6.7-2.3l-3.3-2.6c-.9.6-2.1 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3v2.7A10 10 0 0 0 12 22Z"
      />
      <path fill="#fbbc05" d="M6.4 14a6 6 0 0 1 0-3.9V7.4H3a10 10 0 0 0 0 9.3L6.4 14Z" />
      <path
        fill="#ea4335"
        d="M12 6a5.4 5.4 0 0 1 3.8 1.5l2.9-2.9A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.4l3.4 2.7A5.9 5.9 0 0 1 12 6Z"
      />
    </svg>
  );
}

const SIGN_IN_COPY = {
  title: "Welcome back",
  description: "Sign in to continue with your classes.",
  action: "Sign in",
};

const RESET_COPY = {
  title: "Choose a new password",
  description: "Use a strong password you haven’t used for this account before.",
  action: "Update password",
};

const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (value) => value.length >= 8 },
  { id: "lowercase", label: "One lowercase letter", test: (value) => /[a-z]/.test(value) },
  { id: "uppercase", label: "One uppercase letter", test: (value) => /[A-Z]/.test(value) },
  { id: "number", label: "One number", test: (value) => /\d/.test(value) },
];

function readableMessage(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  return "Something went wrong. Please try again.";
}

function AuthField({
  autoComplete,
  describedBy,
  icon: Icon,
  id,
  label,
  onChange,
  required = true,
  type = "text",
  value,
  children = undefined,
}) {
  return (
    <div className="auth-field">
      <label className="auth-field-label" htmlFor={id}>
        {label}
      </label>
      <span className="auth-control-wrap">
        <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
        <input
          id={id}
          className="auth-control"
          type={type}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          aria-describedby={describedBy || undefined}
          required={required}
        />
        {children}
      </span>
    </div>
  );
}

function PasswordField({ autoComplete, describedBy = undefined, id, label, onChange, value }) {
  const { t: uiT } = useI18n();
  const [visible, setVisible] = useState(false);

  return (
    <AuthField
      id={id}
      label={label}
      icon={LockKeyhole}
      type={visible ? "text" : "password"}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      describedBy={describedBy}
    >
      <button
        className="auth-reveal-button"
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? uiT("Hide password") : uiT("Show password")}
        aria-pressed={visible}
      >
        {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
      </button>
    </AuthField>
  );
}

function PasswordRequirements({ password, id }) {
  const { t: uiT } = useI18n();
  return (
    <div id={id} className="auth-password-rules" aria-label={uiT("Password requirements")}>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <span key={rule.id} className={met ? "is-met" : undefined}>
            <Check aria-hidden="true" size={13} strokeWidth={2.4} />
            {uiT(rule.label)}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Provider-agnostic authentication screen.
 *
 * Async callbacks receive:
 * - onGoogleSignIn()
 * - onSignIn({ email, password, captchaToken })
 * - onResetPassword({ password })
 *
 * A callback may throw, or return { error } / { message } for inline feedback.
 */
export function AuthScreen({
  resetting = false,
  captchaSiteKey = "",
  error = "",
  onBack = undefined,
  onGoogleSignIn = undefined,
  onSignIn = undefined,
  onResetPassword = undefined,
}) {
  const { t: uiT, language } = useI18n();
  const { resolvedTheme } = useAppearance();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [localSuccess, setLocalSuccess] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef(null);
  const formId = useId();
  const copy = resetting ? RESET_COPY : SIGN_IN_COPY;
  const needsCaptcha = Boolean(captchaSiteKey) && !resetting;
  const messageError = readableMessage(error) || localError;
  const passwordRulesMet = PASSWORD_RULES.every((rule) => rule.test(password));

  useEffect(() => {
    setPassword("");
    setConfirmation("");
    setLocalError("");
    setLocalSuccess("");
    setCaptchaToken("");
    captchaRef.current?.resetCaptcha();
  }, [resetting]);

  const handleGoogleSignIn = async () => {
    if (busy || !onGoogleSignIn) return;
    setLocalError("");
    setLocalSuccess("");
    setBusy(true);
    try {
      const result = await onGoogleSignIn();
      if (result?.error) setLocalError(readableMessage(result.error));
    } catch (submitError) {
      setLocalError(readableMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;

    setLocalError("");
    setLocalSuccess("");

    if (resetting && !passwordRulesMet) {
      setLocalError("Your password doesn’t meet all the requirements yet.");
      return;
    }

    if (resetting && password !== confirmation) {
      setLocalError("The passwords don’t match.");
      return;
    }

    if (needsCaptcha && !captchaToken) {
      setLocalError("Complete the security check before continuing.");
      return;
    }

    const handler = resetting ? onResetPassword : onSignIn;

    if (!handler) {
      setLocalError("This action isn’t available right now.");
      return;
    }

    const payload = resetting ? { password } : { email: email.trim().toLowerCase(), password, captchaToken };

    setBusy(true);
    try {
      const result = await handler(payload);
      if (result?.error) {
        setLocalError(readableMessage(result.error));
      } else if (result?.message) {
        setLocalSuccess(readableMessage(result.message));
      }
    } catch (submitError) {
      setLocalError(readableMessage(submitError));
    } finally {
      setBusy(false);
      if (needsCaptcha) {
        setCaptchaToken("");
        captchaRef.current?.resetCaptcha();
      }
    }
  };

  const feedbackId = `${formId}-feedback`;
  const requirementsId = `${formId}-password-rules`;

  return (
    <main className="auth-screen">
      <section className="auth-frame" aria-labelledby={`${formId}-title`}>
        <aside className="auth-brand-panel" aria-label={uiT("hibi")}>
          <HibiLogo className="auth-logo" height={44} />
          <h2>
            {uiT("Teaching organized.")} <span>{uiT("Time reclaimed.")}</span>
          </h2>
          <p>{uiT("One calm place for your students, grades, classes, and payments.")}</p>
          <ul className="auth-points">
            <li>
              <Check aria-hidden="true" size={18} />
              {uiT("Take attendance in seconds: present or absent.")}
            </li>
            <li>
              <Check aria-hidden="true" size={18} />
              {uiT("Payments and pending items always in sight.")}
            </li>
            <li>
              <ShieldCheck aria-hidden="true" size={18} />
              {uiT("Your data, end-to-end encrypted.")}
            </li>
          </ul>
          <HibiStamp className="auth-mascot" size={150} />
          <img className="auth-watermark" src="/brand/hibi-sello-plano.svg" alt="" aria-hidden="true" />
        </aside>

        <div className="auth-form-panel">
          <div className="auth-language-row">
            <LanguageToggle className="auth-language-toggle" />
          </div>
          {resetting ? (
            <button className="auth-back-button" type="button" onClick={onBack}>
              <ArrowLeft aria-hidden="true" size={17} />
              {uiT("Back to sign in")}
            </button>
          ) : null}

          <div className="auth-heading">
            <h1 id={`${formId}-title`}>{uiT(copy.title)}</h1>
            <p>{uiT(copy.description)}</p>
          </div>

          {messageError ? (
            <div id={feedbackId} className="auth-feedback auth-feedback-error" role="alert">
              {uiT(messageError)}
            </div>
          ) : null}
          {!messageError && localSuccess ? (
            <div id={feedbackId} className="auth-feedback auth-feedback-success" role="status">
              {uiT(localSuccess)}
            </div>
          ) : null}

          {!resetting && onGoogleSignIn ? (
            <>
              <button className="auth-google-button" type="button" onClick={handleGoogleSignIn} disabled={busy}>
                <GoogleMark />
                {uiT("Continue with Google")}
              </button>
              <div className="auth-divider">
                <span>{uiT("or with your email")}</span>
              </div>
            </>
          ) : null}

          <form className="auth-form" onSubmit={handleSubmit} aria-busy={busy}>
            {!resetting ? (
              <AuthField
                id={`${formId}-email`}
                label={uiT("Email address")}
                icon={Mail}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                describedBy={messageError || localSuccess ? feedbackId : undefined}
              />
            ) : null}

            <PasswordField
              id={`${formId}-password`}
              label={resetting ? uiT("New password") : uiT("Password")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={resetting ? "new-password" : "current-password"}
              describedBy={resetting ? requirementsId : undefined}
            />

            {resetting ? (
              <>
                <PasswordRequirements password={password} id={requirementsId} />
                <PasswordField
                  id={`${formId}-confirmation`}
                  label={uiT("Confirm password")}
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="new-password"
                />
              </>
            ) : null}

            {needsCaptcha ? (
              <div className="auth-captcha" aria-label={uiT("Security check")}>
                <Suspense fallback={null}>
                  <HCaptcha
                    ref={captchaRef}
                    sitekey={captchaSiteKey}
                    languageOverride={language}
                    theme={resolvedTheme}
                    size="compact"
                    reCaptchaCompat={false}
                    onVerify={(token) => {
                      setCaptchaToken(token);
                      setLocalError("");
                    }}
                    onExpire={() => setCaptchaToken("")}
                    onError={() => {
                      setCaptchaToken("");
                      setLocalError("The security check could not load. Check your connection and try again.");
                    }}
                  />
                </Suspense>
              </div>
            ) : null}

            <button className="auth-submit-button" type="submit" disabled={busy}>
              {busy ? <span className="auth-spinner" aria-hidden="true" /> : null}
              {busy ? uiT("Please wait…") : uiT(copy.action)}
            </button>
          </form>

          <footer className="auth-legal-links" aria-label={uiT("Legal and support links")}>
            <a href="/privacy.html">{uiT("Privacy")}</a>
            <a href="/terms.html">{uiT("Terms")}</a>
            <a href="mailto:hibicontact.old339@passinbox.com">{uiT("Support")}</a>
          </footer>
        </div>
      </section>
    </main>
  );
}
