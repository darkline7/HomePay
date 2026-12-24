import { CircleRole, PoolType } from './types';

export interface ExpenseCategory {
  key: string;
  label: string;
  icon: string;
  keywords: string[];
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { key: 'food', label: 'Ăn uống & Chợ', icon: '🍲', keywords: ['chợ', 'cơm', 'ăn', 'siêu thị', 'trà sữa', 'phở', 'bữa'] },
  { key: 'education', label: 'Học tập & Học phí', icon: '📚', keywords: ['học', 'sách', 'vở', 'trường', 'tiếng anh', 'bút'] },
  { key: 'bills', label: 'Hóa đơn & Nhà cửa', icon: '🏠', keywords: ['điện', 'nước', 'internet', 'wifi', 'thuê nhà', 'gas'] },
  { key: 'transport', label: 'Đi lại & Xăng xe', icon: '🛵', keywords: ['xăng', 'grab', 'xe', 'gửi xe', 'vé'] },
  { key: 'shopping', label: 'Mua sắm gia dụng', icon: '🛍️', keywords: ['mua', 'quần áo', 'đồ chơi', 'giày', 'shopee'] },
  { key: 'health', label: 'Sức khỏe & Thuốc', icon: '💊', keywords: ['thuốc', 'khám', 'bệnh viện', 'vitamin'] },
  { key: 'travel', label: 'Du lịch & Giải trí', icon: '✈️', keywords: ['du lịch', 'xem phim', 'công viên', 'vé'] },
  { key: 'savings', label: 'Tiết kiệm & Mục tiêu', icon: '🐷', keywords: ['tiết kiệm', 'heo đất', 'mục tiêu'] },
  { key: 'other', label: 'Chi phí khác', icon: '🧾', keywords: [] },
];

export const ROLE_LABELS: Record<CircleRole, string> = {
  [CircleRole.OWNER]: 'Chủ vòng tròn',
  [CircleRole.PARENT]: 'Phụ huynh',
  [CircleRole.MEMBER]: 'Thành viên',
  [CircleRole.CHILD]: 'Trẻ em (Két sắt)',
};

export const POOL_TYPE_LABELS: Record<PoolType, string> = {
  [PoolType.LIVING]: 'Quỹ sinh hoạt',
  [PoolType.EDUCATION]: 'Quỹ học tập',
  [PoolType.TRAVEL]: 'Quỹ du lịch / Tết',
  [PoolType.ALLOWANCE]: 'Ví tiêu vặt của con',
  [PoolType.CUSTOM]: 'Quỹ tùy chỉnh',
};

export function canManageCircle(role: CircleRole): boolean {
  return role === CircleRole.OWNER || role === CircleRole.PARENT;
}

export function canManagePools(role: CircleRole): boolean {
  return role === CircleRole.OWNER || role === CircleRole.PARENT;
}

export function canApproveChores(role: CircleRole): boolean {
  return role === CircleRole.OWNER || role === CircleRole.PARENT;
}

export function canViewAllCircleData(role: CircleRole): boolean {
  return role !== CircleRole.CHILD;
}

export function isVaultRestricted(role: CircleRole): boolean {
  return role === CircleRole.CHILD;
}
