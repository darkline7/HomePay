import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CircleDto, CircleRole, ROLE_LABELS } from '@homepay/shared';
import { COLORS, SPACING } from '../theme';

interface Props {
  circle: CircleDto & { myRole: CircleRole };
  isDemo: boolean;
  onSwitchDemoRole: (role: CircleRole) => void;
  onLogout: () => void;
}

export function CircleSettingsScreen({ circle, isDemo, onSwitchDemoRole, onLogout }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>⚙️ Vòng tròn gia đình & Bảo mật</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Tên vòng tròn</Text>
        <Text style={styles.value}>{circle.name}</Text>

        <Text style={[styles.label, { marginTop: 10 }]}>Mã mời thành viên / QR</Text>
        <View style={styles.inviteBox}>
          <Text style={styles.inviteCode}>{circle.inviteCode}</Text>
          <Text style={styles.muted}>homepay://join?code={circle.inviteCode}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Thành viên trong vòng tròn</Text>
        {(circle.members ?? []).map((m) => (
          <View key={m.id} style={styles.memberRow}>
            <Text style={styles.memberName}>{m.displayName}</Text>
            <Text style={styles.roleTag}>{ROLE_LABELS[m.role]}</Text>
          </View>
        ))}
      </View>

      {isDemo && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Chuyển nhanh góc nhìn (Demo RBAC)</Text>
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.switchBtn} onPress={() => onSwitchDemoRole(CircleRole.OWNER)}>
              <Text style={styles.switchText}>Phụ huynh</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.switchBtnChild} onPress={() => onSwitchDemoRole(CircleRole.CHILD)}>
              <Text style={styles.switchTextChild}>Trẻ em (Két sắt)</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Pháp lý & Dữ liệu cá nhân</Text>
        <Text style={styles.muted}>
          • Mọi số dư và giao dịch là số ghi sổ, không giữ hoặc xử lý tiền thật (Nghị định 52/2024/NĐ-CP).
          {'\n'}• Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15: trẻ em chỉ xem dữ liệu két sắt của mình.
        </Text>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: SPACING.md, gap: SPACING.md },
  heading: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  card: { backgroundColor: COLORS.card, borderRadius: 14, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8, color: COLORS.text },
  label: { fontSize: 12, color: COLORS.muted },
  value: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  inviteBox: { marginTop: 4, padding: 12, borderRadius: 10, backgroundColor: COLORS.primaryLight },
  inviteCode: { fontSize: 20, fontWeight: '900', color: COLORS.primary, letterSpacing: 1.5 },
  muted: { fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  memberRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.background },
  memberName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  roleTag: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  btnRow: { flexDirection: 'row', gap: 10 },
  switchBtn: { flex: 1, backgroundColor: COLORS.primary, padding: 11, borderRadius: 10, alignItems: 'center' },
  switchText: { color: '#fff', fontWeight: '700' },
  switchBtnChild: { flex: 1, backgroundColor: COLORS.secondaryLight, padding: 11, borderRadius: 10, alignItems: 'center' },
  switchTextChild: { color: '#92400E', fontWeight: '700' },
  logoutBtn: { backgroundColor: COLORS.dangerLight, padding: 14, borderRadius: 12, alignItems: 'center' },
  logoutText: { color: COLORS.danger, fontWeight: '800' },
});
