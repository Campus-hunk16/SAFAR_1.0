import type { ActivityEntry } from '../../services/adminService';

const VERBS: Record<string, string> = {
  'user.suspend': 'suspended',
  'user.activate': 'reactivated',
  'user.promote': 'made an admin:',
  'user.demote': 'removed admin rights from',
  'destination.create': 'created destination',
  'destination.update': 'updated destination',
  'destination.delete': 'deleted destination',
  'category.create': 'created category',
  'category.update': 'updated category',
  'category.delete': 'deleted category',
  'recommendation.create': 'created recommendation',
  'recommendation.update': 'updated recommendation',
  'recommendation.delete': 'deleted recommendation',
  'feedback.update': 'updated feedback',
  'post.moderate': 'moderated a community post',
  'comment.moderate': 'moderated a comment',
  'circle.moderate': 'moderated travel circle',
  'report.resolve': 'resolved a report',
  'seed.create_admin': 'was created as the first admin',
  'seed.promote_admin': 'was promoted to admin by the seed script',
};

/** Human-readable sentence for an audit entry, using only the safe details it stored. */
export function describeAction(a: ActivityEntry) {
  const d = (a.details ?? {}) as Record<string, unknown>;
  const subject = (d.email ?? d.name ?? d.title ?? '') as string;
  const verb = VERBS[a.action] ?? a.action;
  const withStatus = ['feedback.update', 'post.moderate', 'comment.moderate', 'circle.moderate', 'report.resolve'];
  const extra = withStatus.includes(a.action) && d.status ? ` → ${String(d.status).replace('_', ' ')}` : '';
  return `${verb}${subject ? ` ${subject}` : ''}${extra}`;
}
