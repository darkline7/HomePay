import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CircleMemberDto, CircleRole, GoalDto, IOUDto, NetDebtSummary, formatVnd } from '@homepay/shared';
import { COLORS, commonStyles } from '../theme';

interface Props {
  role: CircleRole;
  members: CircleMemberDto[];
  ious: IOUDto[];
  netBalances: NetDebtSummary[];
  goals: GoalDto[];
  onCreateIou: (p: { title: string; totalAmount: number; participants: Array<{ memberId: string }> }) => Promise<void>;
  onSettleSplit: (splitId: string) => Promise<void>;
  onCreateGoal: (p: { title: string; targetAmount: number; bonusRatePercent?: number }) => Promise<void>;
  onDepositGoal: (goalId: string, amount: number) => Promise<void>;
}

export function IousAndGoalsScreen({
  role,
  members,
  ious,
  netBalances,
  goals,
  onCreateIou,
  onSettleSplit,
  onCreateGoal,
  onDepositGoal,
}: Props) {
  const [iouTitle, setIouTitle] = useState('');
  const [iouAmount, setIouAmount] = useState('');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const isChild = role === CircleRole.CHILD;
  const adults = members.filter((m) => m.role !== CircleRole.CHILD);

  async function handleAddIou() {
    if (!iouTitle.trim() || !iouAmount || adults.length === 0) return;
    await onCreateIou({ title: iouTitle.trim(), totalAmount: Number(iouAmount), participants: adults.map((m) => ({ memberId: m.id })) });
    setIouTitle('');
    setIouAmount('');
  }

  async function handleAddGoal() {
    if (!goalTitle.trim() || !goalTarget) return;
    await onCreateGoal({ title: goalTitle.trim(), targetAmount: Number(goalTarget), bonusRatePercent: isChild ? 0 : 10 });
    setGoalTitle('');
    setGoalTarget('');
  }

  return (
    <ScrollView contentContainerStyle={commonStyles.container}>
      {!isChild && (
        <>
          <Text style={commonStyles.heading}>🤝 Chia chi & Nợ nội bộ</Text>
          <View style={commonStyles.card}>
            <Text style={commonStyles.sectionTitle}>Tổng hợp Ai nợ Ai</Text>
            {netBalances.length === 0 ? (
              <Text style={commonStyles.muted}>Không có khoản nợ nội bộ nào.</Text>
            ) : (
              netBalances.map((nb, idx) => (
                <Text key={idx} style={styles.debtLine}>
                  • {nb.fromMemberName} nợ {nb.toMemberName}: <Text style={commonStyles.bold}>{formatVnd(nb.amount)}</Text>
                </Text>
              ))
            )}
          </View>
          <View style={commonStyles.card}>
            <Text style={commonStyles.sectionTitle}>+ Chia hóa đơn chung (chia đều)</Text>
            <TextInput style={commonStyles.input} placeholder="Tên khoản chi" value={iouTitle} onChangeText={setIouTitle} />
            <TextInput style={commonStyles.input} placeholder="Tổng tiền (VNĐ)" keyboardType="numeric" value={iouAmount} onChangeText={setIouAmount} />
            <TouchableOpacity style={commonStyles.primaryBtn} onPress={handleAddIou}><Text style={commonStyles.primaryBtnText}>Tạo chia chi</Text></TouchableOpacity>
          </View>
          {ious.map((iou) => (
            <View key={iou.id} style={commonStyles.card}>
              <Text style={commonStyles.bold}>{iou.title} — {formatVnd(iou.totalAmount)}</Text>
              {iou.splits.map((sp) => (
                <View key={sp.id} style={styles.splitRow}>
                  <Text style={commonStyles.muted}>{members.find((m) => m.id === sp.memberId)?.displayName || 'Thành viên'}: {formatVnd(sp.shareAmount)}</Text>
                  {sp.settled ? (
                    <Text style={styles.settled}>✓ Đã tất toán</Text>
                  ) : (
                    <TouchableOpacity style={styles.settleBtn} onPress={() => onSettleSplit(sp.id)}>
                      <Text style={styles.settleText}>Tất toán</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          ))}
        </>
      )}

      <Text style={commonStyles.heading}>🎯 Mục tiêu tiết kiệm</Text>
      {goals.map((g) => {
        const pct = Math.min(Math.round((g.currentAmount / g.targetAmount) * 100), 100);
        return (
          <View key={g.id} style={commonStyles.card}>
            <View style={styles.splitRow}><Text style={commonStyles.bold}>{g.title}</Text><Text style={styles.settled}>{pct}%</Text></View>
            <Text style={commonStyles.muted}>{formatVnd(g.currentAmount)} / {formatVnd(g.targetAmount)}</Text>
            <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
            <TouchableOpacity style={[commonStyles.primaryBtn, { marginTop: 10 }]} onPress={() => onDepositGoal(g.id, 50000)}>
              <Text style={commonStyles.primaryBtnText}>+ Nạp 50.000 đ</Text>
            </TouchableOpacity>
          </View>
        );
      })}
      <View style={commonStyles.card}>
        <Text style={commonStyles.sectionTitle}>+ Tạo mục tiêu mới</Text>
        <TextInput style={commonStyles.input} placeholder="Vd: Mua xe đạp..." value={goalTitle} onChangeText={setGoalTitle} />
        <TextInput style={commonStyles.input} placeholder="Số tiền mục tiêu" keyboardType="numeric" value={goalTarget} onChangeText={setGoalTarget} />
        <TouchableOpacity style={commonStyles.primaryBtn} onPress={handleAddGoal}><Text style={commonStyles.primaryBtnText}>Đặt mục tiêu</Text></TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  debtLine: { fontSize: 14, color: COLORS.text, marginVertical: 3 },
  splitRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  settled: { color: COLORS.success, fontWeight: '700', fontSize: 12 },
  settleBtn: { backgroundColor: COLORS.secondaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  settleText: { color: '#92400E', fontWeight: '700', fontSize: 12 },
  track: { height: 7, backgroundColor: COLORS.background, borderRadius: 6, marginTop: 8, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: COLORS.success },
});
