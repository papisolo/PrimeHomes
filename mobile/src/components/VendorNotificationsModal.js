import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../services/api';

export const VendorNotificationsModal = ({ visible, onClose }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [proofNotes, setProofNotes] = useState({});
  const [verifyingId, setVerifyingId] = useState(null);
  const [verifyResults, setVerifyResults] = useState({});

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const data = await api.getVendorNotifications();
      if (Array.isArray(data)) {
        setNotifications(data);
      }
    } catch (err) {
      console.warn('Failed to load notifications in mobile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      fetchNotifications();
    }
  }, [visible]);

  const handleMarkRead = async (id) => {
    try {
      await api.markVendorNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (err) {
      console.warn('Failed to mark notification read:', err);
    }
  };

  const handleUploadPackingProof = async (orderId, useCamera = false) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert('Permission Required', 'Camera or photo access is needed for AI Proof-of-Pack verification.');
        return;
      }

      const pickerRes = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.65, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.65, base64: true });

      if (pickerRes.canceled || !pickerRes.assets?.[0]?.base64) return;

      setVerifyingId(orderId);
      const res = await api.verifyOrderDispatch(orderId, {
        photoBase64: `data:image/jpeg;base64,${pickerRes.assets[0].base64}`,
        observedLabelOrNotes: proofNotes[orderId] || '',
      });
      setVerifyResults((prev) => ({ ...prev, [orderId]: res }));
      fetchNotifications();
    } catch (err) {
      Alert.alert('AI Verification Error', err.message || 'Could not verify packing photo.');
    } finally {
      setVerifyingId(null);
    }
  };

  const renderItem = ({ item }) => (
    <View style={[styles.card, item.isRead && styles.cardRead]}>
      <View style={styles.cardHeader}>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: item.isRead ? '#94A3B8' : '#10B981' },
            ]}
          />
          <Text style={[styles.badgeText, item.isRead && styles.badgeTextRead]}>
            {item.isRead ? 'Seen' : 'New Order Dispatch'}
          </Text>
        </View>
        <Text style={styles.timeText}>
          {new Date(item.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>

      <Text style={styles.titleText}>{item.title}</Text>
      <Text style={styles.messageText}>{item.message}</Text>

      {item.vendor && (
        <View style={styles.metaRow}>
          <Ionicons name="storefront-outline" size={14} color="#10B981" />
          <Text style={styles.metaText}>
            Store: <Text style={styles.boldText}>{item.vendor.storeName}</Text> ({item.vendor.address})
          </Text>
        </View>
      )}

      {item.customerDestination && (
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={14} color="#0284C7" />
          <Text style={styles.metaText}>
            Deliver to: <Text style={styles.boldText}>{item.customerDestination}</Text>
          </Text>
        </View>
      )}

      {item.transitDistanceKm && (
        <View style={styles.metaRow}>
          <Ionicons name="navigate-outline" size={14} color="#D97706" />
          <Text style={[styles.metaText, { color: '#D97706' }]}>
            {item.transitDistanceKm.toFixed(1)} km transit distance
          </Text>
        </View>
      )}

      {item.orderId && (
        <View style={styles.proofBox}>
          <View style={styles.proofHeader}>
            <Ionicons name="shield-checkmark-outline" size={14} color="#065F46" />
            <Text style={styles.proofTitle}>AI Proof-of-Pack Dispatch Gate</Text>
          </View>
          <TextInput
            style={styles.proofInput}
            placeholder="Box label / IMEI / variant (e.g. 256GB Titanium)"
            placeholderTextColor="#94A3B8"
            value={proofNotes[item.orderId] || ''}
            onChangeText={(txt) => setProofNotes((prev) => ({ ...prev, [item.orderId]: txt }))}
          />
          <View style={styles.proofBtnRow}>
            <TouchableOpacity
              style={styles.proofBtn}
              disabled={verifyingId === item.orderId}
              onPress={() => handleUploadPackingProof(item.orderId, true)}
            >
              <Ionicons name="camera" size={13} color="#FFF" />
              <Text style={styles.proofBtnText}>
                {verifyingId === item.orderId ? 'Checking...' : 'Snap Packing Photo'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.proofBtn, { backgroundColor: '#0F172A' }]}
              disabled={verifyingId === item.orderId}
              onPress={() => handleUploadPackingProof(item.orderId, false)}
            >
              <Ionicons name="images-outline" size={13} color="#FFF" />
              <Text style={styles.proofBtnText}>Gallery</Text>
            </TouchableOpacity>
          </View>

          {verifyResults[item.orderId] && (
            <View style={[styles.verifyResultBox, !verifyResults[item.orderId].passed && styles.verifyFailBox]}>
              <Text style={[styles.verifyResultText, !verifyResults[item.orderId].passed && { color: '#B45309' }]}>
                {verifyResults[item.orderId].summary}
              </Text>
              {verifyResults[item.orderId].deliveryPin && (
                <Text style={styles.pinText}>Handover PIN: {verifyResults[item.orderId].deliveryPin}</Text>
              )}
            </View>
          )}
        </View>
      )}

      {!item.isRead && (
        <TouchableOpacity
          style={styles.ackBtn}
          onPress={() => handleMarkRead(item.id)}
          activeOpacity={0.8}
        >
          <Ionicons name="checkmark-done" size={14} color="#FFF" style={{ marginRight: 4 }} />
          <Text style={styles.ackBtnText}>Acknowledge Receipt</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalBox}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="notifications" size={18} color="#10B981" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Vendor Order Alerts</Text>
                <Text style={styles.headerSubtitle}>Real-time dispatch orders from customers</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* List */}
          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#10B981" />
              <Text style={styles.loadingText}>Fetching dispatch alerts...</Text>
            </View>
          ) : notifications.length === 0 ? (
            <View style={styles.centerContainer}>
              <Ionicons name="file-tray-outline" size={44} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No vendor alerts yet</Text>
              <Text style={styles.emptySubtitle}>
                When customers order items from registered vendors (e.g. Computer Village or Surulere), store alerts will appear here.
              </Text>
            </View>
          ) : (
            <FlatList
              data={notifications}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
            />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    minHeight: '40%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  closeBtn: {
    padding: 6,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
    padding: 14,
    gap: 6,
  },
  cardRead: {
    borderLeftColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  badgeTextRead: {
    color: '#64748B',
  },
  timeText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  titleText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  messageText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
    flex: 1,
  },
  boldText: {
    fontWeight: '600',
    color: '#0F172A',
  },
  ackBtn: {
    alignSelf: 'flex-end',
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 6,
  },
  ackBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  proofBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  proofHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  proofTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
  proofInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    color: '#0F172A',
  },
  proofBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  proofBtn: {
    flex: 1,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
  },
  proofBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  verifyResultBox: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  verifyFailBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  verifyResultText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#065F46',
  },
  pinText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  centerContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748B',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    paddingHorizontal: 20,
  },
});

