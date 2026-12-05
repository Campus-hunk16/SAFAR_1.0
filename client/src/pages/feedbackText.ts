import type { FeedbackItem } from '../services/adminService';

export const FEEDBACK_TYPES: Record<FeedbackItem['type'], string> = {
  feedback: 'General feedback',
  bug: 'Bug report',
  suggestion: 'Suggestion',
};

export const FEEDBACK_STATUS: Record<FeedbackItem['status'], { label: string; tone: 'primary' | 'warning' | 'success' | 'neutral' }> = {
  new: { label: 'New', tone: 'primary' },
  in_review: { label: 'In review', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  dismissed: { label: 'Closed', tone: 'neutral' },
};
