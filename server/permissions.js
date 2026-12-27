// Role-based access. Role = what you may manage. Experience track = how you learn. They are independent.
export const ROLES = {
  learner: { name: 'Learner', can: [], d: 'Takes the course and sees only their own record.' },
  lead: { name: 'Team Lead', can: ['people.team', 'signoff'], d: 'Sees their own team’s progress and signs the 30-day on-the-job check.' },
  trainer: { name: 'Training Admin', can: ['people.all', 'signoff', 'invite', 'user.edit', 'items', 'settings.read', 'settings.write', 'preview', 'blueprint'], d: 'Invites people, sets experience tracks and due dates, tunes the course. Cannot create admins.' },
  auditor: { name: 'Auditor', can: ['people.all', 'items', 'settings.read', 'audit', 'preview', 'blueprint'], d: 'Read-only view of records, item analysis and the audit log.' },
  admin: { name: 'System Admin', can: ['people.all', 'signoff', 'invite', 'invite.staff', 'user.edit', 'user.role', 'items', 'settings.read', 'settings.write', 'audit', 'preview', 'blueprint'], d: 'Full control, including roles and access.' },
};
export const can = (user, p) => !!user && ROLES[user.role]?.can.includes(p);
