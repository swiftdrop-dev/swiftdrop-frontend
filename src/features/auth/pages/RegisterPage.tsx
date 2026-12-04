import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { Mail, Lock, Eye, EyeOff, User, Phone, ArrowRight, Package, Store, Bike, Headset, Clock } from 'lucide-react';
import { AuthAside, AuthMobileLogo } from '../../../components/shared/AuthAside';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import type { SignupRole } from '../../../services/auth.service';

// admin is deliberately not offered; the server rejects it as well.
const ROLE_OPTIONS: { value: SignupRole; label: string; hint: string; icon: React.ReactNode; needsApproval: boolean }[] = [
  { value: 'customer', label: 'Customer', hint: 'Send & track parcels', icon: <Package size={18} />, needsApproval: false },
  { value: 'merchant', label: 'Merchant', hint: 'Ship for your business', icon: <Store size={18} />, needsApproval: false },
  { value: 'courier', label: 'Courier', hint: 'Deliver parcels', icon: <Bike size={18} />, needsApproval: true },
  { value: 'dispatcher', label: 'Dispatcher', hint: 'Assign deliveries', icon: <Headset size={18} />, needsApproval: true },
];

const RegisterPage: React.FC = () => {
  const { register, googleLogin, isAuthenticated, user } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [role, setRole] = useState<SignupRole>('customer');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingRole, setPendingRole] = useState<SignupRole | null>(null);
  const selectedNeedsApproval = ROLE_OPTIONS.find(o => o.value === role)?.needsApproval ?? false;

  if (isAuthenticated && user) {
    const redirects: Record<string, string> = {
      customer: '/customer',
      merchant: '/merchant',
      courier: '/courier',
      dispatcher: '/dispatcher',
      admin: '/admin/merchants',
    };
    return <Navigate to={redirects[user.role] ?? '/'} replace />;
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const result = await register({ ...form, role });
      if (!result.success) setError(result.error ?? 'Registration failed');
      else if (result.pendingApproval) setPendingRole(role);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError('');
    setGoogleLoading(true);
    try {
      const result = await googleLogin(credential);
      if (!result.success) {
        setError(result.error ?? 'Google sign-up failed');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  if (pendingRole) {
    return (
      <div className="auth-page">
        <AuthAside
          headline={<>Almost<br /><span>there.</span></>}
          lead="An admin reviews every courier and dispatcher account before it can be used."
        />
        <main className="auth-main">
          <div className="auth-box" style={{ maxWidth: 460 }} role="status">
            <AuthMobileLogo />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, color: 'var(--signal)' }}>
              <Clock size={20} />
              <p className="eyebrow" style={{ margin: 0, color: 'inherit' }}>Waiting for approval</p>
            </div>
            <h1 className="auth-title">Account created</h1>
            <p className="auth-subtitle">
              Your {pendingRole} account for <strong>{form.email}</strong> needs to be approved by an admin.
              You can sign in once it has been activated.
            </p>
            <Link to="/login" className="btn btn-primary btn-lg w-full" style={{ marginTop: 16 }}>
              Go to sign in <ArrowRight size={16} />
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <AuthAside
        headline={<>Open your<br /><span>account</span><br />in a minute.</>}
        lead="Create an account to book, ship, deliver or dispatch parcels with SwiftDrop."
      />
      <main className="auth-main">
      <div className="auth-box" style={{ maxWidth: 460 }}>
        <AuthMobileLogo />
        <p className="eyebrow" style={{ marginBottom: 14, color: 'var(--signal)' }}>Get started</p>
        <h1 className="auth-title">Create your account</h1>
        <p className="auth-subtitle">Join SwiftDrop — fast, reliable delivery</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <fieldset className="form-group" style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend className="form-label">I want to join as</legend>
            <div role="radiogroup" aria-label="Account type" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {ROLE_OPTIONS.map(option => {
                const selected = role === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setRole(option.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                      padding: '10px 12px', borderRadius: 12, cursor: 'pointer',
                      border: `1px solid ${selected ? 'var(--primary)' : 'var(--border-strong)'}`,
                      background: selected ? 'var(--primary-bg, var(--bg-overlay))' : 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      boxShadow: selected ? '0 0 0 1px var(--primary)' : 'none',
                    }}
                  >
                    <span style={{ color: selected ? 'var(--primary)' : 'var(--text-muted)', display: 'flex' }}>{option.icon}</span>
                    <span>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: 13 }}>{option.label}</span>
                      <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)' }}>{option.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedNeedsApproval && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
                <Clock size={13} /> An admin must approve this account before you can sign in.
              </p>
            )}
          </fieldset>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-name">Full Name</label>
            <div className="form-input-icon">
              <User className="icon" size={16} />
              <input id="reg-name" name="name" type="text" className="form-input"
                placeholder="Amal Perera" value={form.name} onChange={handleChange} required minLength={2} maxLength={100} autoComplete="name" />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">Email</label>
              <div className="form-input-icon">
                <Mail className="icon" size={16} />
                <input id="reg-email" name="email" type="email" className="form-input"
                  placeholder="you@email.com" value={form.email} onChange={handleChange} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-phone">Phone</label>
              <div className="form-input-icon">
                <Phone className="icon" size={16} />
                <input id="reg-phone" name="phone" type="tel" className="form-input"
                  placeholder="077-XXXXXXX" value={form.phone} onChange={handleChange} />
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-password">Password</label>
            <div className="form-input-icon" style={{ position: 'relative' }}>
              <Lock className="icon" size={16} />
              <input id="reg-password" name="password" type={showPass ? 'text' : 'password'}
                className="form-input" placeholder="Min 6 characters" value={form.password}
                onChange={handleChange} required minLength={6} autoComplete="new-password" style={{ paddingRight: 40 }} />
              <button type="button" onClick={() => setShowPass(p => !p)}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 0 }}>
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && <div className="alert-error">{error}</div>}

          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={loading} style={{ marginTop: 4 }}>
            {loading ? (
              <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Creating account…</>
            ) : (
              <>Create Account <ArrowRight size={16} /></>
            )}
          </button>
        </form>

        {/* Google Sign In */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            margin: '20px 0',
            gap: 12,
          }}
        >
          <div style={{ flex: 1, height: 1, backgroundColor: 'var(--border)' }} />
          <span
            style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            or continue with
          </span>
          <div style={{ flex: 1, height: 1, backgroundColor: 'var(--border)' }} />
        </div>

        <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', margin: '0 0 8px' }}>
          Google sign-up creates a customer account.
        </p>
        <GoogleSignInButton
          label="Sign up with Google"
          onCredential={handleGoogleCredential}
          onError={(err) => setError(err)}
          disabled={loading || googleLoading}
          loading={googleLoading}
        />

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/login">Sign in</Link>
        </p>
      </div>
      </main>
    </div>
  );
};

export default RegisterPage;
