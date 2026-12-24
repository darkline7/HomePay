import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CircleRole } from '@homepay/shared';
import { apiClient } from './src/services/api';
import { useHomePay } from './src/hooks/useHomePay';
import { AuthScreen } from './src/screens/AuthScreen';
import { OnboardingCircleScreen } from './src/screens/OnboardingCircleScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { PoolsScreen } from './src/screens/PoolsScreen';
import { ChoresScreen } from './src/screens/ChoresScreen';
import { IousAndGoalsScreen } from './src/screens/IousAndGoalsScreen';
import { CircleSettingsScreen } from './src/screens/CircleSettingsScreen';
import { QuickExpenseModal } from './src/screens/QuickExpenseModal';
import { COLORS, SPACING } from './src/theme';

type TabKey = 'home' | 'pools' | 'chores' | 'ious' | 'settings';

export default function App() {
  const hp = useHomePay();
  const [tab, setTab] = useState<TabKey>('home');
  const [quickModalOpen, setQuickModalOpen] = useState(false);

  if (!hp.authenticated) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="dark" />
        <AuthScreen onLogin={hp.login} onRegister={hp.register} onEnterDemo={(r) => { hp.enterDemo(r); setTab('home'); }} />
      </SafeAreaView>
    );
  }

  if (!hp.state) {
    return (
      <OnboardingCircleScreen
        onCreateCircle={async (name) => hp.loadCircleData((await apiClient.createCircle(name)).id)}
        onJoinCircle={async (code) => hp.loadCircleData((await apiClient.joinCircle(code)).circle.id)}
        onLogout={hp.logout}
      />
    );
  }

  const { state, isDemo } = hp;
  const { circle } = state;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        {tab === 'home' && (
          <DashboardScreen circleName={circle.name} role={circle.myRole} dashboard={state.dashboard} pools={state.pools} transactions={state.transactions} onQuickAdd={() => setQuickModalOpen(true)} />
        )}
        {tab === 'pools' && <PoolsScreen pools={state.pools} role={circle.myRole} onCreatePool={hp.createPool} />}
        {tab === 'chores' && (
          <ChoresScreen
            role={circle.myRole}
            members={circle.members ?? []}
            chores={state.chores}
            allowances={state.allowances}
            onCreateChore={hp.createChore}
            onSubmitChore={hp.submitChore}
            onReviewChore={hp.reviewChore}
            onPayAllowance={hp.payAllowance}
          />
        )}
        {tab === 'ious' && (
          <IousAndGoalsScreen
            role={circle.myRole}
            members={circle.members ?? []}
            ious={state.ious}
            netBalances={state.netBalances}
            goals={state.goals}
            onCreateIou={hp.createIou}
            onSettleSplit={hp.settleSplit}
            onCreateGoal={hp.createGoal}
            onDepositGoal={hp.depositGoal}
          />
        )}
        {tab === 'settings' && <CircleSettingsScreen circle={circle} isDemo={isDemo} onSwitchDemoRole={hp.switchDemoRole} onLogout={hp.logout} />}
      </View>

      <View style={styles.tabBar}>
        {[
          { key: 'home' as const, label: 'Tổng quan' },
          { key: 'pools' as const, label: circle.myRole === CircleRole.CHILD ? 'Két sắt' : 'Hũ quỹ' },
          { key: 'chores' as const, label: 'Việc nhà' },
          { key: 'ious' as const, label: circle.myRole === CircleRole.CHILD ? 'Mục tiêu' : 'Chia chi' },
          { key: 'settings' as const, label: 'Vòng tròn' },
        ].map((item) => (
          <TouchableOpacity key={item.key} style={styles.tabItem} onPress={() => setTab(item.key)}>
            <Text style={[styles.tabLabel, tab === item.key && styles.tabLabelActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <QuickExpenseModal visible={quickModalOpen} pools={state.pools} members={circle.members ?? []} myMemberId={circle.myMemberId} role={circle.myRole} onClose={() => setQuickModalOpen(false)} onSubmit={hp.recordExpense} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1 },
  tabBar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: SPACING.sm },
  tabItem: { flex: 1, alignItems: 'center' },
  tabLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  tabLabelActive: { color: COLORS.primary, fontWeight: '800' },
});
