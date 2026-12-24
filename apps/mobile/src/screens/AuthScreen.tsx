import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CircleRole } from '@homepay/shared';
import { COLORS, SPACING, commonStyles } from '../theme';

interface Props {
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (p: { email: string; password: string; fullName: string; age?: number; parentalConsent?: boolean }) => Promise<void>;
  onEnterDemo: (role: CircleRole) => void;
}

export function AuthScreen({ onLogin, onRegister, onEnterDemo }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [parentalConsent, setParentalConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedAge = age ? Number(age) : undefined;
  const isMinor = parsedAge !== undefined && parsedAge < 18;

  async function handleSubmit() {
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await onLogin(email.trim(), password);
      } else {
        await onRegister({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          age: parsedAge,
          parentalConsent: isMinor ? parentalConsent : true,
        });
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.badge}>FAMILY PAYMENT CIRCLE</Text>
        <Text style={styles.title}>Vòng tròn chi tiêu gia đình</Text>
        <Text style={styles.subtitle}>Quản lý quỹ chung, chia chi nội bộ và dạy con về tài chính.</Text>
      </View>

      <View style={commonStyles.card}>
        <View style={styles.tabs}>
          <TouchableOpacity style={[styles.tab, mode === 'login' && styles.tabActive]} onPress={() => setMode('login')}>
            <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Đăng nhập</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tab, mode === 'register' && styles.tabActive]} onPress={() => setMode('register')}>
            <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Đăng ký</Text>
          </TouchableOpacity>
        </View>

        {mode === 'register' && (
          <>
            <TextInput style={commonStyles.input} placeholder="Họ và tên" value={fullName} onChangeText={setFullName} />
            <TextInput style={commonStyles.input} placeholder="Tuổi (trống nếu >= 18)" keyboardType="numeric" value={age} onChangeText={setAge} />
          </>
        )}

        <TextInput style={commonStyles.input} placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput style={commonStyles.input} placeholder="Mật khẩu (>= 6 ký tự)" secureTextEntry value={password} onChangeText={setPassword} />

        {mode === 'register' && isMinor && (
          <View style={styles.consentRow}>
            <Switch value={parentalConsent} onValueChange={setParentalConsent} />
            <Text style={styles.consentText}>Cha mẹ đồng ý cho trẻ &lt;18 tuổi tham gia.</Text>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={commonStyles.primaryBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={commonStyles.primaryBtnText}>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.demoBox}>
        <Text style={styles.demoTitle}>Dùng thử nhanh (Offline Demo)</Text>
        <View style={styles.demoButtons}>
          <TouchableOpacity style={styles.demoBtnParent} onPress={() => onEnterDemo(CircleRole.OWNER)}>
            <Text style={styles.demoBtnText}>👨‍👩‍👧 Phụ huynh</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.demoBtnChild} onPress={() => onEnterDemo(CircleRole.CHILD)}>
            <Text style={styles.demoBtnChildText}>🔐 Trẻ em (Két sắt)</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: SPACING.lg, backgroundColor: COLORS.background, justifyContent: 'center' },
  hero: { marginBottom: SPACING.lg },
  badge: { color: COLORS.primary, fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text, marginVertical: 4 },
  subtitle: { fontSize: 14, color: COLORS.muted },
  tabs: { flexDirection: 'row', marginBottom: SPACING.md, backgroundColor: COLORS.background, borderRadius: 10, padding: 4 },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: COLORS.card },
  tabText: { fontWeight: '600', color: COLORS.muted },
  tabTextActive: { color: COLORS.primary },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.sm },
  consentText: { flex: 1, fontSize: 12, color: COLORS.muted },
  error: { color: COLORS.danger, fontSize: 13, marginBottom: SPACING.sm },
  demoBox: { marginTop: SPACING.lg, padding: SPACING.md, borderRadius: 14, backgroundColor: COLORS.primaryLight },
  demoTitle: { fontWeight: '700', color: COLORS.primary, marginBottom: 10, textAlign: 'center' },
  demoButtons: { flexDirection: 'row', gap: 10 },
  demoBtnParent: { flex: 1, backgroundColor: COLORS.primary, padding: 12, borderRadius: 10, alignItems: 'center' },
  demoBtnChild: { flex: 1, backgroundColor: COLORS.secondaryLight, padding: 12, borderRadius: 10, alignItems: 'center' },
  demoBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  demoBtnChildText: { color: '#92400E', fontWeight: '700', fontSize: 13 },
});
