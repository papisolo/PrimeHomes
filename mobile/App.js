import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { Header } from './src/components/Header';
import { AuthScreen } from './src/screens/AuthScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { AiChatScreen } from './src/screens/AiChatScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { VendorRegistrationModal } from './src/components/VendorRegistrationModal';
import { VendorNotificationsModal } from './src/components/VendorNotificationsModal';
import { api } from './src/services/api';

const MainNavigator = () => {
  const { user, token, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState('chat'); // 'catalog' | 'chat' | 'orders'
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [vendorModalVisible, setVendorModalVisible] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);

  // Poll for vendor order alerts
  const checkNotifications = async () => {
    try {
      const data = await api.getVendorNotifications();
      if (Array.isArray(data)) {
        const unread = data.filter((n) => !n.isRead).length;
        setUnreadNotificationsCount(unread);
      }
    } catch (e) {
      // quiet catch
    }
  };

  React.useEffect(() => {
    if (token) {
      checkNotifications();
      const interval = setInterval(checkNotifications, 12000);
      return () => clearInterval(interval);
    }
  }, [token]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
        <Text style={styles.loadingText}>Initializing PrimeHomes Mobile...</Text>
      </View>
    );
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" backgroundColor="#FFFFFF" />
        <AuthScreen onOpenSettings={() => setSettingsVisible(true)} />
        <Modal visible={settingsVisible} animationType="slide" presentationStyle="pageSheet">
          <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
            <SettingsScreen onClose={() => setSettingsVisible(false)} />
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" />

      {/* Header */}
      <Header
        activeTab={activeTab}
        onOpenSettings={() => setSettingsVisible(true)}
        onOpenVendorRegister={() => setVendorModalVisible(true)}
        onOpenNotifications={() => setNotificationsVisible(true)}
        unreadCount={unreadNotificationsCount}
      />

      {/* Screen Body */}
      <View style={styles.screenContainer}>
        {activeTab === 'catalog' && (
          <CatalogScreen onNavigateToOrders={() => setActiveTab('orders')} />
        )}
        {activeTab === 'chat' && (
          <AiChatScreen onNavigateToOrders={() => setActiveTab('orders')} />
        )}
        {activeTab === 'orders' && <OrdersScreen />}
      </View>

      {/* Bottom Luxury Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => setActiveTab('catalog')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={activeTab === 'catalog' ? 'business' : 'business-outline'}
            size={22}
            color={activeTab === 'catalog' ? '#10B981' : '#64748B'}
          />
          <Text style={[styles.tabLabel, activeTab === 'catalog' && styles.tabLabelActive]}>
            Catalog
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => setActiveTab('chat')}
          activeOpacity={0.7}
        >
          <View style={[styles.chatTabBadge, activeTab === 'chat' && styles.chatTabBadgeActive]}>
            <Ionicons
              name={activeTab === 'chat' ? 'sparkles' : 'sparkles-outline'}
              size={20}
              color={activeTab === 'chat' ? '#FFF' : '#10B981'}
            />
          </View>
          <Text style={[styles.tabLabel, activeTab === 'chat' && styles.tabLabelActive]}>
            AI Assistant
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => setActiveTab('orders')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={activeTab === 'orders' ? 'receipt' : 'receipt-outline'}
            size={22}
            color={activeTab === 'orders' ? '#10B981' : '#64748B'}
          />
          <Text style={[styles.tabLabel, activeTab === 'orders' && styles.tabLabelActive]}>
            Orders & Pay
          </Text>
        </TouchableOpacity>
      </View>

      {/* Settings Modal */}
      <Modal visible={settingsVisible} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
          <SettingsScreen
            onClose={() => setSettingsVisible(false)}
            onOpenVendorRegister={() => {
              setSettingsVisible(false);
              setVendorModalVisible(true);
            }}
          />
        </SafeAreaView>
      </Modal>

      {/* Global Vendor Registration Modal */}
      <VendorRegistrationModal
        visible={vendorModalVisible}
        onClose={() => setVendorModalVisible(false)}
        onVendorRegistered={(vendor) => {
          setVendorModalVisible(false);
          setActiveTab('chat');
        }}
      />

      {/* Vendor Dispatch Notifications Modal */}
      <VendorNotificationsModal
        visible={notificationsVisible}
        onClose={() => {
          setNotificationsVisible(false);
          checkNotifications();
        }}
      />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MainNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#64748B',
    marginTop: 12,
    fontSize: 13,
  },
  screenContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  tabBar: {
    flexDirection: 'row',
    height: 64,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingBottom: 4,
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatTabBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    marginBottom: 2,
  },
  chatTabBadgeActive: {
    backgroundColor: '#10B981',
  },
  tabLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#10B981',
    fontWeight: '700',
  },
});
