const ROLE_LABELS = {
  instructor: 'Instructor',
  admin: 'Admin',
  superAdmin: 'Super Admin',
};

export default function VideoPublisher({ addedBy, className = 'text-2xs text-ink-muted' }) {
  if (!addedBy?.name) return <p className={className}>Publisher not recorded</p>;
  return <p className={className}>Published by {addedBy.name} · {ROLE_LABELS[addedBy.role] || 'Staff'}</p>;
}
