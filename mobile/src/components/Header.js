import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

export const Header = ({ onOpenSettings, onOpenVendorRegister, onOpenNotifications, unreadCount = 0, activeTab }) => {
  const { user, logout } = useAuth();

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.logoBadge}>
          <Ionicons name="home" size={18} color="#10B981" />
        </View>
        <View>
          <Text style={styles.brandTitle}>Prime<Text style={styles.brandAccent}>Homes</Text></Text>
          <Text style={styles.brandSubtitle}>AI Smart Concierge</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        {onOpenVendorRegister && (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onOpenVendorRegister}
            activeOpacity={0.7}
            accessibilityLabel="Vendor Store Registration"
          >
            <Ionicons name="storefront-outline" size={18} color="#059669" />
          </TouchableOpacity>
        )}

        {onOpenNotifications && (
          <TouchableOpacity style={styles.iconBtn} onPress={onOpenNotifications} activeOpacity={0.7}>
            <View style={{ position: 'relative' }}>
              <Ionicons name="notifications-outline" size={18} color="#475569" />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.iconBtn} onPress={onOpenSettings} activeOpacity={0.7}>
          <Ionicons name="server-outline" size={18} color="#475569" />
        </TouchableOpacity>

        {user && (
          <TouchableOpacity style={styles.logoutBtn} onPress={logout} activeOpacity={0.7} accessibilityLabel="Log out">
            <Ionicons name="log-out-outline" size={16} color="#DC2626" />
            <Text style={styles.logoutBtnText}>Logout</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  brandAccent: {
    color: '#10B981',
  },
  brandSubtitle: {
    fontSize: 9.5,
    color: '#64748B',
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  notificationBadge: {
    position: 'absolute',
    top: -5,
    right: -6,
    backgroundColor: '#EF4444',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    minWidth: 16,
    alignItems: 'center',
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 4,
  },
  logoutBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
});
