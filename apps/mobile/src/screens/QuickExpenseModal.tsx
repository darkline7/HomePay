import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  CircleMemberDto,
  CircleRole,
  EXPENSE_CATEGORIES,
  PoolDto,
  formatVnd,
  suggestCategoryFromNote,
} from '@homepay/shared';
import { COLORS, SPACING, commonStyles } from '../theme';

interface Props {
  visible: boolean;
  pools: PoolDto[];
  members: CircleMemberDto[];
  myMemberId: string;
  role: CircleRole;
  onClose: () => void;
  onSubmit: (p: { poolId: string; amount: number; category: string; paidByMemberId: string; note: string }) => Promise<void>;
}

const QUICK_AMOUNTS = [20000, 50000, 100000, 250000, 500000];

export function QuickExpenseModal({ visible, pools, members, myMemberId, role, onClose, onSubmit }: Props) {
  const [poolId, setPoolId] = useState(pools[0]?.id ?? '');
  const [amount, setAmount] = useState('50000');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('food');
  const [paidByMemberId, setPaidByMemberId] = useState(myMemberId);
  const [submitting, setSubmitting] = useState(false);

  const activePoolId = poolId || pools[0]?.id || '';

  function handleNoteChange(text: string) {
    setNote(text);
    const suggested = suggestCategoryFromNote(text);
    if (suggested !== 'other') setCategory(suggested);
  }

  async function handleSave() {
    const parsed = Number(amount);
    if (!activePoolId || !parsed || parsed <= 0) return;
    setSubmitting(true);
    try {
      await onSubmit({
        poolId: activePoolId,
        amount: parsed,
        category,
        paidByMemberId: role === CircleRole.CHILD ? myMemberId : paidByMemberId,
        note,
      });
      setNote('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>⚡ Ghi chi tiêu nhanh</Text>
            <TouchableOpacity onPress={onClose}><Text style={styles.close}>Đóng</Text></TouchableOpacity>
          </View>
          <ScrollView>
            <Text style={styles.label}>Số tiền (VNĐ)</Text>
            <TextInput style={styles.amountInput} keyboardType="numeric" value={amount} onChangeText={setAmount} />
            <View style={styles.chipRow}>
              {QUICK_AMOUNTS.map((val) => (
                <TouchableOpacity key={val} style={styles.chip} onPress={() => setAmount(String(val))}>
                  <Text style={styles.chipText}>{formatVnd(val)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Ghi chú (tự gợi ý danh mục)</Text>
            <TextInput style={commonStyles.input} placeholder="Vd: Đi siêu thị, tiền điện..." value={note} onChangeText={handleNoteChange} />
            <Text style={styles.label}>Quỹ / Hũ tiền</Text>
            <View style={styles.chipRow}>
              {pools.map((p) => (
                <TouchableOpacity key={p.id} style={[styles.chip, activePoolId === p.id && styles.chipActive]} onPress={() => setPoolId(p.id)}>
                  <Text style={[styles.chipText, activePoolId === p.id && styles.chipTextActive]}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Danh mục</Text>
            <View style={styles.chipRow}>
              {EXPENSE_CATEGORIES.map((c) => (
                <TouchableOpacity key={c.key} style={[styles.chip, category === c.key && styles.chipActive]} onPress={() => setCategory(c.key)}>
                  <Text style={[styles.chipText, category === c.key && styles.chipTextActive]}>{c.icon} {c.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {role !== CircleRole.CHILD && (
              <>
                <Text style={styles.label}>Người chi (ghi hộ)</Text>
                <View style={styles.chipRow}>
                  {members.map((m) => (
                    <TouchableOpacity key={m.id} style={[styles.chip, paidByMemberId === m.id && styles.chipActive]} onPress={() => setPaidByMemberId(m.id)}>
                      <Text style={[styles.chipText, paidByMemberId === m.id && styles.chipTextActive]}>{m.displayName}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
            <TouchableOpacity style={[commonStyles.primaryBtn, { marginTop: 16 }]} onPress={handleSave} disabled={submitting}>
              <Text style={commonStyles.primaryBtnText}>{submitting ? 'Đang lưu...' : 'Lưu giao dịch'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: SPACING.lg, maxHeight: '88%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  close: { color: COLORS.muted, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 10, marginBottom: 6 },
  amountInput: { fontSize: 22, fontWeight: '800', color: COLORS.primary, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: COLORS.background },
  chipActive: { backgroundColor: COLORS.primaryLight },
  chipText: { fontSize: 12, color: COLORS.text, fontWeight: '600' },
  chipTextActive: { color: COLORS.primary, fontWeight: '700' },
});
