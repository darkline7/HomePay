import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CircleRole, POOL_TYPE_LABELS, PoolDto, PoolType, canManagePools, formatVnd } from '@homepay/shared';
import { COLORS, SPACING } from '../theme';

interface Props {
  pools: PoolDto[];
  role: CircleRole;
  onCreatePool: (payload: { name: string; type: PoolType; initialBalance: number; monthlyLimit?: number }) => Promise<void>;
}

export function PoolsScreen({ pools, role, onCreatePool }: Props) {
  const [name, setName] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [type, setType] = useState<PoolType>(PoolType.CUSTOM);

  async function handleAdd() {
    if (!name.trim()) return;
    await onCreatePool({
      name: name.trim(),
      type,
      initialBalance: Number(initialBalance || 0),
      monthlyLimit: monthlyLimit ? Number(monthlyLimit) : undefined,
    });
    setName('');
    setInitialBalance('');
    setMonthlyLimit('');
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>
        {role === CircleRole.CHILD ? '🔐 Két sắt của con' : '🏺 Các hũ quỹ & Ngân sách tháng'}
      </Text>

      {pools.map((pool) => {
        const usage = pool.budgetUsagePercent ?? 0;
        const isWarn = usage >= 80 && usage < 100;
        const isOver = usage >= 100;
        return (
          <View key={pool.id} style={styles.card}>
            <View style={styles.row}>
              <View>
                <Text style={styles.poolName}>{pool.name}</Text>
                <Text style={styles.poolType}>{POOL_TYPE_LABELS[pool.type]}</Text>
              </View>
              <Text style={styles.balance}>{formatVnd(pool.balance)}</Text>
            </View>

            {pool.monthlyLimit ? (
              <View style={{ marginTop: 10 }}>
                <View style={styles.row}>
                  <Text style={styles.limitText}>
                    Đã chi tháng: {formatVnd(pool.spentThisMonth ?? 0)} / {formatVnd(pool.monthlyLimit)}
                  </Text>
                  <Text style={[styles.limitPct, isOver && styles.over, isWarn && styles.warn]}>{usage}%</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.min(usage, 100)}%` }, isOver && styles.fillOver, isWarn && styles.fillWarn]} />
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      {canManagePools(role) && (
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>+ Tạo hũ quỹ mới</Text>
          <TextInput style={styles.input} placeholder="Tên quỹ (ví dụ: Quỹ du lịch hè)" value={name} onChangeText={setName} />
          <TextInput style={styles.input} placeholder="Số dư ban đầu (VNĐ)" keyboardType="numeric" value={initialBalance} onChangeText={setInitialBalance} />
          <TextInput style={styles.input} placeholder="Hạn mức chi/tháng (tùy chọn)" keyboardType="numeric" value={monthlyLimit} onChangeText={setMonthlyLimit} />
          <View style={styles.chipRow}>
            {[PoolType.LIVING, PoolType.EDUCATION, PoolType.TRAVEL, PoolType.CUSTOM].map((t) => (
              <TouchableOpacity key={t} style={[styles.chip, type === t && styles.chipActive]} onPress={() => setType(t)}>
                <Text style={[styles.chipText, type === t && styles.chipTextActive]}>{POOL_TYPE_LABELS[t]}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.btn} onPress={handleAdd}>
            <Text style={styles.btnText}>Tạo quỹ</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.md, gap: SPACING.md },
  heading: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderRadius: 14, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  poolName: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  poolType: { fontSize: 12, color: COLORS.muted },
  balance: { fontSize: 17, fontWeight: '900', color: COLORS.primary },
  limitText: { fontSize: 12, color: COLORS.muted },
  limitPct: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  warn: { color: COLORS.secondary },
  over: { color: COLORS.danger },
  track: { height: 7, backgroundColor: COLORS.background, borderRadius: 6, marginTop: 6, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: COLORS.primary },
  fillWarn: { backgroundColor: COLORS.secondary },
  fillOver: { backgroundColor: COLORS.danger },
  formCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  formTitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: COLORS.background },
  chipActive: { backgroundColor: COLORS.primaryLight },
  chipText: { fontSize: 12, color: COLORS.muted },
  chipTextActive: { color: COLORS.primary, fontWeight: '700' },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700' },
});
