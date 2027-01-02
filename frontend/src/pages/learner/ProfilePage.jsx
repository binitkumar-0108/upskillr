import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Mail, Shield, Lock, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

const ROLE_LABELS = { learner:'Learner', instructor:'Instructor', admin:'Admin', superAdmin:'Super Admin' };
const EMPTY_PASSWORD_FORM = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function ProfilePage() {
  const { user, updateProfile, changePassword } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [passwordForm, setPasswordForm] = useState(EMPTY_PASSWORD_FORM);
  const [showPasswords, setShowPasswords] = useState({ current: false, next: false, confirm: false });
  const [savingPassword, setSavingPassword] = useState(false);

  const minPasswordLength = ['admin', 'superAdmin'].includes(user?.role) ? 8 : 6;

  const startEditing = () => {
    setName(user?.name || '');
    setEditing(true);
  };

  const cancelEditing = () => {
    setName(user?.name || '');
    setEditing(false);
  };

  const handleSaveName = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Name cannot be empty');
      return;
    }
    if (trimmed === user?.name) {
      setEditing(false);
      return;
    }
    setSavingName(true);
    const res = await updateProfile(trimmed);
    setSavingName(false);
    if (res.success) {
      toast.success('Profile updated');
      setEditing(false);
    } else {
      toast.error(res.message);
    }
  };

  const handlePasswordChange = (field) => (e) => {
    setPasswordForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const toggleShow = (key) => {
    setShowPasswords((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < minPasswordLength) {
      toast.error(`New password must be at least ${minPasswordLength} characters`);
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    if (passwordForm.currentPassword === passwordForm.newPassword) {
      toast.error('New password must be different from current password');
      return;
    }
    setSavingPassword(true);
    const res = await changePassword(passwordForm.currentPassword, passwordForm.newPassword);
    setSavingPassword(false);
    if (res.success) {
      toast.success('Password updated');
      setPasswordForm(EMPTY_PASSWORD_FORM);
    } else {
      toast.error(res.message);
    }
  };

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">Profile</h1>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* Profile card */}
        <form onSubmit={handleSaveName} className="bg-pg-surface border border-ui-border rounded-lg p-6">
          <div className="flex flex-col sm:flex-row items-start gap-4">
            <div className="w-14 h-14 rounded-lg bg-action flex items-center justify-center
                            text-white text-xl font-bold flex-shrink-0">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div className="w-full sm:flex-1 min-w-0">
              {editing ? (
                <input
                  className="field text-base font-semibold mb-2"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  maxLength={100}
                  disabled={savingName}
                  placeholder="Your name"
                  aria-label="Full name"
                  autoFocus
                  required
                />
              ) : (
                <h2 className="text-base font-semibold text-ink">{user?.name}</h2>
              )}
              <p className="text-sm text-ink-secondary flex items-center gap-1.5 mt-1">
                <Mail className="w-3.5 h-3.5" /> {user?.email}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <Shield className="w-3.5 h-3.5 text-ink-muted" />
                <span className="badge badge-blue">{ROLE_LABELS[user?.role] || user?.role}</span>
              </div>
            </div>
            <div>
              {editing ? (
                <div className="flex gap-2">
                  <button type="submit" disabled={savingName} className="btn-primary btn-sm">
                    {savingName ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" disabled={savingName} onClick={cancelEditing} className="btn-secondary btn-sm">
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" onClick={startEditing} className="btn-secondary btn-sm">Edit</button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mt-6 pt-6 border-t border-ui-border">
            <div>
              <p className="field-label">User ID</p>
              <p className="text-xs font-mono text-ink-secondary bg-pg-canvas border border-ui-border
                            rounded px-2 py-1.5 truncate">{user?._id}</p>
            </div>
            <div>
              <p className="field-label">Account Type</p>
              <p className="text-sm text-ink capitalize">{ROLE_LABELS[user?.role] || user?.role}</p>
            </div>
          </div>
        </form>

        {/* Change password card */}
        <form onSubmit={handleSavePassword} className="bg-pg-surface border border-ui-border rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-ui-border">
            <Lock className="w-4 h-4 text-ink-secondary" />
            <h2 className="text-base font-semibold text-ink">Change Password</h2>
          </div>

          <div className="field-group">
            <label htmlFor="current-password" className="field-label">Current password</label>
            <div className="relative">
              <input
                id="current-password"
                type={showPasswords.current ? 'text' : 'password'}
                autoComplete="current-password"
                className="field pr-9"
                placeholder="Enter current password"
                value={passwordForm.currentPassword}
                onChange={handlePasswordChange('currentPassword')}
                disabled={savingPassword}
                required
              />
              <button
                type="button"
                onClick={() => toggleShow('current')}
                aria-label={showPasswords.current ? 'Hide current password' : 'Show current password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                {showPasswords.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="field-group">
              <label htmlFor="new-password" className="field-label">New password</label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showPasswords.next ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={minPasswordLength}
                  className="field pr-9"
                  placeholder={`At least ${minPasswordLength} characters`}
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChange('newPassword')}
                  disabled={savingPassword}
                  required
                />
                <button
                  type="button"
                  onClick={() => toggleShow('next')}
                  aria-label={showPasswords.next ? 'Hide new password' : 'Show new password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  {showPasswords.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="confirm-password" className="field-label">Confirm new password</label>
              <div className="relative">
                <input
                  id="confirm-password"
                  type={showPasswords.confirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={minPasswordLength}
                  className="field pr-9"
                  placeholder="Re-enter new password"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordChange('confirmPassword')}
                  disabled={savingPassword}
                  required
                />
                <button
                  type="button"
                  onClick={() => toggleShow('confirm')}
                  aria-label={showPasswords.confirm ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  {showPasswords.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-1">
            <button type="submit" disabled={savingPassword} className="btn-primary btn-sm">
              {savingPassword ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
