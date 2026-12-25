import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getStoredApiBase } from '../config/apiConfig';

export const AuthScreen = ({ onOpenSettings }) => {
  const { login, register, isLoading } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('demo');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('Demo123!');
  const [errorMessage, setErrorMessage] = useState('');
  const [currentApiHost, setCurrentApiHost] = useState('');

  useEffect(() => {
    getStoredApiBase().then((url) => setCurrentApiHost(url));
  }, []);

  const handleSubmit = async () => {
    setErrorMessage('');
    const host = await getStoredApiBase();
    setCurrentApiHost(host);

    if (isRegister) {
      if (!username || !email || !password) {
        setErrorMessage('Please fill in all required fields.');
        return;
      }
      const res = await register(username, email, password, fullName);
      if (!res.success) {
        setErrorMessage(`${res.message} (Target: ${host})`);
      }
    } else {
      if (!username || !password) {
        setErrorMessage('Please enter username/email and password.');
        return;
      }
      const res = await login(username, password);
      if (!res.success) {
        setErrorMessage(`${res.message} (Target: ${host})`);
      }
    }
  };

  const handleQuickDemo = async () => {
    setErrorMessage('');
    const host = await getStoredApiBase();
    setCurrentApiHost(host);

    setUsername('demo');
    setPassword('Demo123!');
    const res = await login('demo', 'Demo123!');
    if (!res.success) {
      setErrorMessage(`${res.message} (Target: ${host})`);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Top Header with Server Settings */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.serverChip}
            onPress={onOpenSettings}
            activeOpacity={0.7}
          >
            <Ionicons name="server-outline" size={14} color="#10B981" />
            <Text style={styles.serverChipText} numberOfLines={1}>
              {currentApiHost ? currentApiHost.replace('http://', '') : 'Configure Server'}
            </Text>
            <Ionicons name="chevron-forward" size={12} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* Brand Icon */}
        <View style={styles.brandContainer}>
          <View style={styles.logoBadge}>
            <Ionicons name="home" size={32} color="#10B981" />
          </View>
          <Text style={styles.brandTitle}>Prime<Text style={styles.brandAccent}>Homes</Text></Text>
          <Text style={styles.brandSubtitle}>Luxury Real Estate & AI Smart Living</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          {/* Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, !isRegister && styles.tabActive]}
              onPress={() => { setIsRegister(false); setErrorMessage(''); }}
            >
              <Text style={[styles.tabText, !isRegister && styles.tabTextActive]}>Sign In</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tab, isRegister && styles.tabActive]}
              onPress={() => { setIsRegister(true); setErrorMessage(''); }}
            >
              <Text style={[styles.tabText, isRegister && styles.tabTextActive]}>Register</Text>
            </TouchableOpacity>
          </View>

          {/* Form */}
          <View style={styles.form}>
            <Text style={styles.inputLabel}>{isRegister ? 'Username' : 'Username or Email'}</Text>
            <View style={styles.inputBox}>
              <Ionicons name="person-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                placeholder={isRegister ? 'Enter username' : 'demo or user@primehomes.com'}
                placeholderTextColor="#94A3B8"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>

            {isRegister && (
              <>
                <Text style={styles.inputLabel}>Full Name</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="id-card-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Solomon Adebayo"
                    placeholderTextColor="#94A3B8"
                    value={fullName}
                    onChangeText={setFullName}
                  />
                </View>

                <Text style={styles.inputLabel}>Email</Text>
                <View style={styles.inputBox}>
                  <Ionicons name="mail-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="user@example.com"
                    placeholderTextColor="#94A3B8"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
              </>
            )}

            <Text style={styles.inputLabel}>Password</Text>
            <View style={styles.inputBox}>
              <Ionicons name="lock-closed-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color="#EF4444" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmit}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>{isRegister ? 'Create Account' : 'Sign In'}</Text>
              )}
            </TouchableOpacity>

            {!isRegister && (
              <TouchableOpacity
                style={styles.demoBtn}
                onPress={handleQuickDemo}
                disabled={isLoading}
                activeOpacity={0.8}
              >
                <Ionicons name="flash" size={16} color="#10B981" style={{ marginRight: 6 }} />
                <Text style={styles.demoBtnText}>Instant Demo Sign In (1-Click)</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Server Config Notice */}
        <TouchableOpacity style={styles.serverNoticeRow} onPress={onOpenSettings}>
          <Ionicons name="wifi-outline" size={14} color="#64748B" />
          <Text style={styles.serverNoticeText}>
            Connecting to {currentApiHost || 'http://localhost:5022/api'} (Tap to change)
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    padding: 20,
    justifyContent: 'center',
    minHeight: '100%',
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    alignItems: 'flex-end',
    marginBottom: 10,
  },
  serverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    maxWidth: '80%',
  },
  serverChipText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  brandAccent: {
    color: '#10B981',
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  tabText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  form: {},
  inputLabel: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    flex: 1,
  },
  submitBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 12,
  },
  demoBtnText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },
  serverNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
  },
  serverNoticeText: {
    color: '#64748B',
    fontSize: 11,
  },
});
