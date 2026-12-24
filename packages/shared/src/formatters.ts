import { EXPENSE_CATEGORIES } from './constants';

export function formatVnd(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('vi-VN')} đ`;
}

export function suggestCategoryFromNote(note?: string | null): string {
  if (!note) return 'other';
  const normalized = note.toLowerCase().trim();
  for (const cat of EXPENSE_CATEGORIES) {
    if (cat.keywords.some((kw) => normalized.includes(kw))) {
      return cat.key;
    }
  }
  return 'other';
}

export function getCategoryLabel(key: string): string {
  return EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? 'Chi phí khác';
}

export function calculatePercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}
