import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { commonStyles } from '../theme';

interface Props {
  onCreateCircle: (name: string) => Promise<void>;
  onJoinCircle: (inviteCode: string) => Promise<void>;
  onLogout: () => void;
}

export function OnboardingCircleScreen({ onCreateCircle, onJoinCircle, onLogout }: Props) {
  const [circleName, setCircleName] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  return (
    <SafeAreaView style={styles.root}>
      <View style={commonStyles.container}>
        <Text style={commonStyles.heading}>Chào mừng đến Family Payment Circle</Text>

        <View style={commonStyles.card}>
          <Text style={commonStyles.sectionTitle}>Tạo vòng tròn gia đình mới</Text>
          <TextInput
            style={commonStyles.input}
            placeholder="Tên gia đình (vd: Gia đình Minh & Lan)"
            value={circleName}
            onChangeText={setCircleName}
          />
          <TouchableOpacity
            style={commonStyles.primaryBtn}
            onPress={() => circleName.trim() && onCreateCircle(circleName.trim())}
          >
            <Text style={commonStyles.primaryBtnText}>Tạo vòng tròn</Text>
          </TouchableOpacity>
        </View>

        <View style={commonStyles.card}>
          <Text style={commonStyles.sectionTitle}>Hoặc tham gia bằng mã mời</Text>
          <TextInput
            style={commonStyles.input}
            placeholder="Mã mời (vd: FPC-DEMO01)"
            value={inviteCode}
            onChangeText={setInviteCode}
          />
          <TouchableOpacity
            style={commonStyles.primaryBtn}
            onPress={() => inviteCode.trim() && onJoinCircle(inviteCode.trim())}
          >
            <Text style={commonStyles.primaryBtnText}>Tham gia</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={onLogout}>
          <Text style={styles.logout}>Đăng xuất</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
  logout: { textAlign: 'center', color: '#DC2626', fontWeight: '700', marginTop: 12 },
});
