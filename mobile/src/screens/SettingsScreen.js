import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getStoredApiBase, setStoredApiBase, getDefaultApiBase, getLanApiBase } from '../config/apiConfig';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export const SettingsScreen = ({ onClose, onOpenVendorRegister }) => {
  const { user, logout } = useAuth();
  const [apiUrl, setApiUrl] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [pingResult, setPingResult] = useState(null);
  const [aiProvider, setAiProvider] = useState({ provider: 'Gemini', model: 'gemini-3.5-flash-lite' });

  useEffect(() => {
    loadCurrentConfig();
    api.getAiProvider()
      .then((info) => {
        if (info?.provider) setAiProvider(info);
      })
      .catch(() => {});
  }, []);

  const loadCurrentConfig = async () => {
    const current = await getStoredApiBase();
    setApiUrl(current);
  };

  const handleSave = async (urlToSave) => {
    const target = urlToSave || apiUrl;
    await setStoredApiBase(target);
    setApiUrl(target);
    Alert.alert('Settings Saved', `API server configured to: ${target}`);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setPingResult(null);

    try {
      const config = await api.getPaymentConfig();
      setPingResult({
        success: true,
        message: `Connected! Backend online. Paystack test mode: ${config.isTestMode ? 'Yes' : 'No'}`,
      });
    } catch (err) {
      setPingResult({
        success: false,
        message: `Connection failed: ${err.message}`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="settings-outline" size={20} color="#10B981" />
          <Text style={styles.title}>System & Network Settings</Text>
        </View>

        {onClose && (
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#64748B" />
          </TouchableOpacity>
        )}
      </View>

      {/* User Profile Card */}
      {user && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Signed In Customer</Text>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user.fullName ? user.fullName[0].toUpperCase() : 'U'}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.profileName}>{user.fullName || user.username}</Text>
              <Text style={styles.profileEmail}>{user.email || 'customer@primehomes.com'}</Text>
              <Text style={styles.profileRole}>Role: {user.role || 'User'}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={16} color="#EF4444" style={{ marginRight: 6 }} />
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* API Server Configuration */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Backend Server Host (API Base)</Text>
        <Text style={styles.cardSub}>
          Connect the mobile app to your PrimeHomes .NET 10 API server.
        </Text>

        <TextInput
          style={styles.input}
          value={apiUrl}
          onChangeText={setApiUrl}
          placeholder="http://192.168.100.24:5022/api"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Quick Presets */}
        <Text style={styles.presetsLabel}>Quick Switch Host Presets:</Text>
        <View style={styles.presetButtons}>
          <TouchableOpacity
            style={styles.presetBtn}
            onPress={() => {
              const url = getLanApiBase();
              setApiUrl(url);
              handleSave(url);
            }}
          >
            <Ionicons name="phone-portrait-outline" size={14} color="#3B82F6" />
            <Text style={styles.presetText}>Physical Phone Wi-Fi (192.168.100.24)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.presetBtn}
            onPress={() => {
              const url = getDefaultApiBase();
              setApiUrl(url);
              handleSave(url);
            }}
          >
            <Ionicons name="hardware-chip-outline" size={14} color="#10B981" />
            <Text style={styles.presetText}>Localhost / Simulator (5022)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.presetBtn}
            onPress={() => {
              const url = 'http://10.0.2.2:5022/api';
              setApiUrl(url);
              handleSave(url);
            }}
          >
            <Ionicons name="logo-android" size={14} color="#F59E0B" />
            <Text style={styles.presetText}>Android Emulator (10.0.2.2)</Text>
          </TouchableOpacity>
        </View>

        {/* Ping / Test */}
        <TouchableOpacity
          style={styles.testBtn}
          onPress={handleTestConnection}
          disabled={isTesting}
          activeOpacity={0.8}
        >
          {isTesting ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <>
              <Ionicons name="pulse" size={16} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.testBtnText}>Test Server Connection</Text>
            </>
          )}
        </TouchableOpacity>

        {pingResult && (
          <View style={[styles.pingBox, pingResult.success ? styles.pingSuccess : styles.pingFail]}>
            <Ionicons
              name={pingResult.success ? 'checkmark-circle' : 'alert-circle'}
              size={16}
              color={pingResult.success ? '#10B981' : '#EF4444'}
            />
            <Text style={[styles.pingText, pingResult.success ? styles.pingTextSuccess : styles.pingTextFail]}>
              {pingResult.message}
            </Text>
          </View>
        )}
      </View>

      {/* Merchant & Vendor Network */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Ionicons name="storefront-outline" size={18} color="#10B981" />
          <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Merchant & Vendor Network</Text>
        </View>
        <Text style={styles.cardSub}>
          Register your physical store, products, and Lagos address. The PrimeHomes AI concierge searches registered inventory and calculates door-to-door courier dispatch automatically.
        </Text>

        {onOpenVendorRegister && (
          <TouchableOpacity
            style={styles.vendorActionBtn}
            onPress={onOpenVendorRegister}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle-outline" size={16} color="#FFF" style={{ marginRight: 6 }} />
            <Text style={styles.vendorActionBtnText}>Register Store & Inventory</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Stack Diagnostic Info */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ecosystem Components</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>AI Assistant Engine:</Text>
          <Text style={styles.infoValue}>{aiProvider.provider} ({aiProvider.model})</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Database:</Text>
          <Text style={styles.infoValue}>PostgreSQL (Docker: 5433)</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Payment Gateway:</Text>
          <Text style={styles.infoValue}>Paystack (Inline / NGN)</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Geolocation Routing:</Text>
          <Text style={styles.infoValue}>Lagos / Surulere Geo Engine</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSub: {
    color: '#64748B',
    fontSize: 12,
    marginBottom: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '800',
  },
  profileName: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  profileEmail: {
    color: '#64748B',
    fontSize: 12,
  },
  profileRole: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  logoutText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: '#0F172A',
    fontSize: 13,
    marginBottom: 12,
  },
  presetsLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  presetButtons: {
    gap: 8,
    marginBottom: 16,
  },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    borderRadius: 10,
    gap: 8,
  },
  presetText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  testBtn: {
    backgroundColor: '#3B82F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  testBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  pingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    marginTop: 12,
  },
  pingSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  pingFail: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  pingText: {
    fontSize: 12,
    flex: 1,
  },
  pingTextSuccess: {
    color: '#059669',
  },
  pingTextFail: {
    color: '#EF4444',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: {
    color: '#64748B',
    fontSize: 12,
  },
  infoValue: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
  },
  vendorActionBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 10,
  },
  vendorActionBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
