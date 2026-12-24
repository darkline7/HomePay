import { StyleSheet } from 'react-native';

export const COLORS = {
  primary: '#0F766E',
  primaryLight: '#CCFBF1',
  secondary: '#F59E0B',
  secondaryLight: '#FEF3C7',
  background: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  success: '#16A34A',
  successLight: '#DCFCE7',
  vaultBg: '#FFFBEB',
  vaultBorder: '#FCD34D',
};

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
};

export const commonStyles = StyleSheet.create({
  container: { padding: SPACING.md, gap: SPACING.md },
  heading: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderRadius: 14, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8, color: COLORS.text },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 11, marginBottom: 8, fontSize: 14, backgroundColor: '#fff' },
  primaryBtn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  muted: { fontSize: 12, color: COLORS.muted },
  bold: { fontWeight: '700', color: COLORS.text },
});
