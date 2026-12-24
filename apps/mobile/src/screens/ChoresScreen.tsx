import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  AllowanceFrequency,
  ChoreDto,
  ChoreStatus,
  CircleMemberDto,
  CircleRole,
  canApproveChores,
  formatVnd,
} from '@homepay/shared';
import { COLORS, commonStyles } from '../theme';

interface Props {
  role: CircleRole;
  members: CircleMemberDto[];
  chores: ChoreDto[];
  allowances: Array<{
    id: string;
    amount: number;
    frequency: AllowanceFrequency;
    childMember: { id: string; displayName: string };
  }>;
  onCreateChore: (payload: { title: string; rewardAmount: number; assignedToMemberId: string }) => Promise<void>;
  onSubmitChore: (choreId: string, proofNote: string) => Promise<void>;
  onReviewChore: (choreId: string, approved: boolean) => Promise<void>;
  onPayAllowance: (allowanceId: string) => Promise<void>;
}

export function ChoresScreen({
  role,
  members,
  chores,
  allowances,
  onCreateChore,
  onSubmitChore,
  onReviewChore,
  onPayAllowance,
}: Props) {
  const [title, setTitle] = useState('');
  const [reward, setReward] = useState('20000');
  const [proofNote, setProofNote] = useState('');
  const isParent = canApproveChores(role);
  const childMembers = members.filter((m) => m.role === CircleRole.CHILD);

  async function handleCreate() {
    const target = childMembers[0];
    if (!title.trim() || !target) return;
    await onCreateChore({
      title: title.trim(),
      rewardAmount: Number(reward || 20000),
      assignedToMemberId: target.id,
    });
    setTitle('');
  }

  return (
    <ScrollView contentContainerStyle={commonStyles.container}>
      <Text style={commonStyles.heading}>🧹 Nhiệm vụ có thưởng & Tiêu vặt</Text>

      <View style={commonStyles.card}>
        <Text style={commonStyles.sectionTitle}>Lịch tiền tiêu vặt định kỳ</Text>
        {allowances.length === 0 ? (
          <Text style={commonStyles.muted}>Chưa có lịch tiêu vặt.</Text>
        ) : (
          allowances.map((al) => (
            <View key={al.id} style={styles.rowBetween}>
              <View>
                <Text style={commonStyles.bold}>{al.childMember.displayName}</Text>
                <Text style={commonStyles.muted}>
                  {formatVnd(al.amount)} / {al.frequency === AllowanceFrequency.WEEKLY ? 'Tuần' : 'Tháng'}
                </Text>
              </View>
              {isParent && (
                <TouchableOpacity style={styles.smallBtn} onPress={() => onPayAllowance(al.id)}>
                  <Text style={styles.smallBtnText}>Phát ngay</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>

      {isParent && childMembers.length > 0 && (
        <View style={commonStyles.card}>
          <Text style={commonStyles.sectionTitle}>+ Giao nhiệm vụ mới cho con</Text>
          <TextInput style={commonStyles.input} placeholder="Tên việc nhà (vd: Quét nhà, tưới cây)" value={title} onChangeText={setTitle} />
          <TextInput style={commonStyles.input} placeholder="Tiền thưởng (VNĐ)" keyboardType="numeric" value={reward} onChangeText={setReward} />
          <TouchableOpacity style={commonStyles.primaryBtn} onPress={handleCreate}>
            <Text style={commonStyles.primaryBtnText}>Giao việc</Text>
          </TouchableOpacity>
        </View>
      )}

      {chores.map((chore) => (
        <View key={chore.id} style={commonStyles.card}>
          <View style={styles.rowBetween}>
            <Text style={commonStyles.bold}>{chore.title}</Text>
            <Text style={styles.reward}>+{formatVnd(chore.rewardAmount)}</Text>
          </View>
          <Text style={styles.status}>Trạng thái: {chore.status}</Text>
          {chore.proofNote && <Text style={styles.proof}>Minh chứng: "{chore.proofNote}"</Text>}

          {role === CircleRole.CHILD && (chore.status === ChoreStatus.OPEN || chore.status === ChoreStatus.REJECTED) && (
            <View style={{ marginTop: 8 }}>
              <TextInput style={commonStyles.input} placeholder="Ghi chú hoàn thành..." value={proofNote} onChangeText={setProofNote} />
              <TouchableOpacity style={commonStyles.primaryBtn} onPress={() => onSubmitChore(chore.id, proofNote || 'Con đã làm xong!')}>
                <Text style={commonStyles.primaryBtnText}>Nộp hoàn thành</Text>
              </TouchableOpacity>
            </View>
          )}

          {isParent && chore.status === ChoreStatus.SUBMITTED && (
            <View style={styles.actionRow}>
              <TouchableOpacity style={[styles.smallBtn, { flex: 1 }]} onPress={() => onReviewChore(chore.id, true)}>
                <Text style={styles.smallBtnText}>✓ Duyệt & Thưởng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.rejectBtn, { flex: 1 }]} onPress={() => onReviewChore(chore.id, false)}>
                <Text style={styles.rejectText}>Làm lại</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  reward: { fontSize: 14, fontWeight: '800', color: COLORS.success },
  status: { fontSize: 12, color: COLORS.primary, fontWeight: '600', marginTop: 2 },
  proof: { fontSize: 12, fontStyle: 'italic', color: COLORS.muted, marginTop: 4 },
  smallBtn: { backgroundColor: COLORS.primary, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center' },
  smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  rejectBtn: { backgroundColor: COLORS.dangerLight, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  rejectText: { color: COLORS.danger, fontWeight: '700', fontSize: 12 },
});
