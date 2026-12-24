import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  CircleRole,
  FiveSecondDashboard,
  PoolDto,
  ROLE_LABELS,
  TransactionDto,
  formatVnd,
  getCategoryLabel,
} from '@homepay/shared';
import { COLORS, SPACING } from '../theme';

interface Props {
  circleName: string;
  role: CircleRole;
  dashboard: FiveSecondDashboard;
  pools: PoolDto[];
  transactions: TransactionDto[];
  onQuickAdd: () => void;
}

export function DashboardScreen({
  circleName,
  role,
  dashboard,
  pools,
  transactions,
  onQuickAdd,
}: Props) {
  const isChild = role === CircleRole.CHILD;
  const totalBalance = pools.reduce((sum, p) => sum + p.balance, 0);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.headerCard, isChild && styles.vaultCard]}>
        <Text style={styles.circleTitle}>{circleName}</Text>
        <Text style={styles.roleBadge}>
          {isChild ? '🔐 Chế độ Két sắt — Chỉ hiện dữ liệu của con' : ROLE_LABELS[role]}
        </Text>

        <Text style={styles.bigLabel}>{isChild ? 'Số dư két sắt của con' : 'Tổng chi tiêu tháng này'}</Text>
        <Text style={styles.bigValue}>
          {isChild ? formatVnd(totalBalance) : formatVnd(dashboard.totalSpentThisMonth)}
        </Text>

        {!isChild && dashboard.totalBudgetThisMonth > 0 && (
          <Text style={styles.subInfo}>
            Ngân sách tháng: {formatVnd(dashboard.totalBudgetThisMonth)}
            {dashboard.monthOverMonthDeltaPercent !== null
              ? ` • So với tháng trước: ${dashboard.monthOverMonthDeltaPercent > 0 ? '+' : ''}${dashboard.monthOverMonthDeltaPercent}%`
              : ''}
          </Text>
        )}

        <TouchableOpacity style={styles.quickBtn} onPress={onQuickAdd}>
          <Text style={styles.quickBtnText}>⚡ Ghi chi tiêu nhanh (&lt;10 giây)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>2. Chi cho gì? (Theo danh mục)</Text>
        {dashboard.topCategories.length === 0 ? (
          <Text style={styles.empty}>Chưa có giao dịch chi tiêu tháng này.</Text>
        ) : (
          dashboard.topCategories.map((cat) => (
            <View key={cat.category} style={styles.rowItem}>
              <View style={styles.rowHeader}>
                <Text style={styles.rowName}>{cat.label}</Text>
                <Text style={styles.rowAmount}>
                  {formatVnd(cat.amount)} ({cat.percent}%)
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.min(cat.percent, 100)}%` }]} />
              </View>
            </View>
          ))
        )}
      </View>

      {!isChild && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>3. Ai chi? (Theo thành viên)</Text>
          {dashboard.spendingByMember.map((m) => (
            <View key={m.memberId} style={styles.memberRow}>
              <Text style={styles.rowName}>{m.displayName}</Text>
              <Text style={styles.rowAmount}>
                {formatVnd(m.amount)} ({m.percent}%)
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Giao dịch gần đây</Text>
        {transactions.slice(0, 6).map((tx) => (
          <View key={tx.id} style={styles.txRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.txNote}>{tx.note || getCategoryLabel(tx.category)}</Text>
              <Text style={styles.txMeta}>
                {getCategoryLabel(tx.category)} • {new Date(tx.occurredAt).toLocaleDateString('vi-VN')}
              </Text>
            </View>
            <Text style={styles.txAmount}>-{formatVnd(tx.amount)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.md, gap: SPACING.md },
  headerCard: { backgroundColor: COLORS.primary, borderRadius: 18, padding: SPACING.lg },
  vaultCard: { backgroundColor: '#B45309' },
  circleTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  roleBadge: { color: '#E2E8F0', fontSize: 12, marginTop: 2, marginBottom: 14 },
  bigLabel: { color: '#CCFBF1', fontSize: 13, fontWeight: '600' },
  bigValue: { color: '#fff', fontSize: 30, fontWeight: '900', marginVertical: 4 },
  subInfo: { color: '#E2E8F0', fontSize: 12, marginBottom: 12 },
  quickBtn: { backgroundColor: '#fff', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  quickBtnText: { color: COLORS.primary, fontWeight: '800', fontSize: 14 },
  section: { backgroundColor: COLORS.card, borderRadius: 14, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  empty: { color: COLORS.muted, fontSize: 13 },
  rowItem: { marginBottom: 10 },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  rowName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  rowAmount: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  progressTrack: { height: 7, backgroundColor: COLORS.background, borderRadius: 6, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: COLORS.primary },
  memberRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.background },
  txRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.background },
  txNote: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  txMeta: { fontSize: 12, color: COLORS.muted },
  txAmount: { fontSize: 14, fontWeight: '800', color: COLORS.danger },
});
