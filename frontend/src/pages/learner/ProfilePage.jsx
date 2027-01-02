import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { User, Mail, Shield } from 'lucide-react';
import toast from 'react-hot-toast';

const ROLE_LABELS = { learner:'Learner', instructor:'Instructor', admin:'Admin', superAdmin:'Super Admin' };

export default function ProfilePage() {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');

  const handleSave = () => {
    toast.success('Profile updated (demo mode)');
    setEditing(false);
  };

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">Profile</h1>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* Profile card */}
        <div className="bg-pg-surface border border-ui-border rounded-lg p-6">
          <div className="flex flex-col sm:flex-row items-start gap-4">
            <div className="w-14 h-14 rounded-lg bg-action flex items-center justify-center
                            text-white text-xl font-bold flex-shrink-0">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div className="w-full sm:flex-1 min-w-0">
              {editing ? (
                <input className="field text-base font-semibold mb-2" value={name}
                  onChange={e => setName(e.target.value)} autoFocus />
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
                  <button onClick={handleSave} className="btn-primary btn-sm">Save</button>
                  <button onClick={() => setEditing(false)} className="btn-secondary btn-sm">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setEditing(true)} className="btn-secondary btn-sm">Edit</button>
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
        </div>

      </div>
    </div>
  );
}
