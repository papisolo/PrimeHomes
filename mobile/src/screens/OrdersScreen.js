import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PaystackModal } from '../components/PaystackModal';

export const OrdersScreen = () => {
  const { token, user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Paystack Modal State
  const [paystackVisible, setPaystackVisible] = useState(false);
  const [paystackInitData, setPaystackInitData] = useState(null);
  const [isInitializingPayment, setIsInitializingPayment] = useState(false);

  // Delivery PIN & AI Dispute State
  const [pinInputs, setPinInputs] = useState({});
  const [disputeModalOrder, setDisputeModalOrder] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputePhotoBase64, setDisputePhotoBase64] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  useEffect(() => {
    fetchOrders();
  }, [token]);

  const fetchOrders = async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const data = await api.getOrders(token);
      setOrders(data || []);
    } catch (err) {
      console.warn('Failed to load orders:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const handlePaystackPay = async (order) => {
    setIsInitializingPayment(true);
    try {
      const res = await api.initializePayment(order.id, token);
      setPaystackInitData({
        ...res,
        orderId: order.id,
        orderNumber: order.orderNumber,
        amount: order.totalAmount,
        email: user?.email || 'customer@primehomes.com',
      });
      setPaystackVisible(true);
    } catch (err) {
      Alert.alert('Payment Error', err.message || 'Could not initialize Paystack checkout.');
    } finally {
      setIsInitializingPayment(false);
    }
  };

  const handleConfirmDelivery = async (order) => {
    const pin = (pinInputs[order.id] ?? order.deliveryPin ?? '').trim();
    if (!pin) {
      Alert.alert('PIN Required', 'Please enter the 4-digit Delivery PIN.');
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await api.confirmOrderDelivery(order.id, pin, token);
      Alert.alert('Delivery Verified', res.message || 'Exact item delivered and Escrow released!');
      fetchOrders();
    } catch (err) {
      Alert.alert('Verification Failed', err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleMismatchDecision = async (orderId, approveSubstitution) => {
    setSubmittingAction(true);
    try {
      const res = await api.approveOrderMismatch(orderId, { approveSubstitution }, token);
      Alert.alert('Updated', res.message);
      fetchOrders();
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePickDisputePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Photo access is required to submit wrong-item proof.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.65, base64: true });
    if (!res.canceled && res.assets?.[0]?.base64) {
      setDisputePhotoBase64(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  const handleSubmitDispute = async () => {
    if (!disputeModalOrder || !disputeReason.trim() || !disputePhotoBase64) {
      Alert.alert('Missing Proof', 'Please attach an arrival photo and describe what differs from your order.');
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await api.disputeOrder(disputeModalOrder.id, {
        photoBase64: disputePhotoBase64,
        reason: disputeReason.trim(),
      }, token);
      setDisputeModalOrder(null);
      setDisputeReason('');
      setDisputePhotoBase64('');
      Alert.alert('AI Dispute Verdict', res.verdict || 'Dispute audited.');
      fetchOrders();
    } catch (err) {
      Alert.alert('Dispute Error', err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  const parseSpecs = (jsonStr) => {
    if (!jsonStr) return {};
    try {
      return JSON.parse(jsonStr);
    } catch {
      return {};
    }
  };

  const renderOrderItem = ({ item }) => {
    const isPaid = item.paymentStatus === 'Paid';
    const formattedAmount = Number(item.totalAmount || 0).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    return (
      <View style={styles.card}>
        {/* Top Header */}
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.orderNumber}>{item.orderNumber}</Text>
            <Text style={styles.orderDate}>
              {new Date(item.createdAt).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
          </View>

          {/* Payment Status Badge */}
          <View style={[styles.paymentBadge, isPaid ? styles.paidBadge : styles.pendingBadge]}>
            <Ionicons
              name={isPaid ? 'checkmark-circle' : 'time-outline'}
              size={12}
              color={isPaid ? '#10B981' : '#F59E0B'}
            />
            <Text style={[styles.paymentBadgeText, isPaid ? styles.paidText : styles.pendingText]}>
              {isPaid ? 'Paid via Paystack' : 'Pending Payment'}
            </Text>
          </View>
        </View>

        {/* Order Items */}
        <View style={styles.itemsList}>
          {item.items && item.items.length > 0 ? (
            item.items.map((it, idx) => {
              const specs = parseSpecs(it.specificationsJson);
              return (
                <View key={idx} style={{ marginBottom: 4 }}>
                  <View style={styles.itemRow}>
                    <Ionicons name="cube-outline" size={14} color="#64748B" />
                    <Text style={styles.itemName} numberOfLines={1}>
                      {it.itemName || (it.product && it.product.name) || 'PrimeHomes Item'} (x{it.quantity})
                    </Text>
                    <Text style={styles.itemPrice}>
                      ₦{Number(it.totalPrice || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                    </Text>
                  </View>
                  {Object.keys(specs).length > 0 && (
                    <View style={styles.specsRow}>
                      {Object.entries(specs).map(([k, v]) => (
                        <Text key={k} style={styles.specChip}>{k}: {v}</Text>
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={styles.noItemsText}>1 Item included in order</Text>
          )}
        </View>

        {/* Zero-Surprise Verification & Escrow Card */}
        <View style={styles.verificationBox}>
          <View style={styles.verificationTopRow}>
            <Text style={styles.verificationLabel}>
              🛡️ {item.verificationStatus || 'PendingProof'}
            </Text>
            <Text style={styles.escrowLabel}>
              Escrow: {item.escrowStatus || 'Pending'}
            </Text>
          </View>

          {item.preDispatchAiNotes ? (
            <Text style={styles.verificationNote}>{item.preDispatchAiNotes}</Text>
          ) : null}

          {item.disputeAiVerdict ? (
            <Text style={[styles.verificationNote, { color: '#DC2626', marginTop: 4 }]}>
              AI Verdict: {item.disputeAiVerdict}
            </Text>
          ) : null}

          {item.verificationStatus === 'FlaggedMismatch' && (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.miniBtn, { backgroundColor: '#10B981' }]}
                disabled={submittingAction}
                onPress={() => handleMismatchDecision(item.id, true)}
              >
                <Text style={styles.miniBtnText}>Approve Substitution</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.miniBtn, { backgroundColor: '#EF4444' }]}
                disabled={submittingAction}
                onPress={() => handleMismatchDecision(item.id, false)}
              >
                <Text style={styles.miniBtnText}>Reject & Refund</Text>
              </TouchableOpacity>
            </View>
          )}

          {item.status !== 'Cancelled' && (
            <View style={{ marginTop: 8, gap: 8 }}>
              {item.deliveryPin && item.verificationStatus !== 'DeliveryConfirmed' && (
                <View style={styles.pinRow}>
                  <Text style={styles.pinBadge}>PIN: {item.deliveryPin}</Text>
                  <TextInput
                    style={styles.pinInput}
                    placeholder="PIN"
                    value={pinInputs[item.id] ?? ''}
                    onChangeText={(txt) => setPinInputs((prev) => ({ ...prev, [item.id]: txt }))}
                    keyboardType="numeric"
                    maxLength={4}
                  />
                  <TouchableOpacity
                    style={[styles.miniBtn, { backgroundColor: '#10B981' }]}
                    disabled={submittingAction}
                    onPress={() => handleConfirmDelivery(item)}
                  >
                    <Text style={styles.miniBtnText}>Confirm Delivery</Text>
                  </TouchableOpacity>
                </View>
              )}

              {item.verificationStatus !== 'Disputed' && (
                <TouchableOpacity
                  style={styles.disputeBtn}
                  onPress={() => {
                    setDisputeModalOrder(item);
                    setDisputeReason('');
                    setDisputePhotoBase64('');
                  }}
                >
                  <Ionicons name="camera-outline" size={13} color="#D97706" />
                  <Text style={styles.disputeBtnText}>Wrong Item? AI Photo Dispute</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Delivery / Geolocation Addresses */}
        <View style={styles.addressBox}>
          {item.pickupAddress ? (
            <View style={styles.addressRow}>
              <Ionicons name="storefront-outline" size={12} color="#3B82F6" />
              <Text style={styles.addressText} numberOfLines={1}>
                Pickup: {item.pickupAddress}
              </Text>
            </View>
          ) : null}

          {item.deliveryAddress ? (
            <View style={styles.addressRow}>
              <Ionicons name="location-outline" size={12} color="#10B981" />
              <Text style={styles.addressText} numberOfLines={1}>
                Delivery: {item.deliveryAddress}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Footer & Pay Action */}
        <View style={styles.cardFooter}>
          <View>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalAmount}>₦{formattedAmount}</Text>
          </View>

          {!isPaid ? (
            <TouchableOpacity
              style={styles.payBtn}
              onPress={() => handlePaystackPay(item)}
              disabled={isInitializingPayment}
              activeOpacity={0.8}
            >
              <Ionicons name="card" size={15} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.payBtnText}>Pay with Paystack</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.paidReceiptChip}>
              <Ionicons name="shield-checkmark" size={14} color="#10B981" />
              <Text style={styles.paidReceiptText}>Payment Verified</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Loading your orders...</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderOrderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchOrders();
              }}
              tintColor="#10B981"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No orders yet</Text>
              <Text style={styles.emptySub}>
                Browse the Catalog or ask the AI Assistant to place your first order!
              </Text>
            </View>
          }
        />
      )}

      {/* Paystack Checkout Modal */}
      <PaystackModal
        visible={paystackVisible}
        onClose={() => setPaystackVisible(false)}
        initData={paystackInitData}
        onPaymentSuccess={() => {
          fetchOrders();
        }}
      />

      {/* AI Wrong-Item Dispute Modal */}
      <Modal
        visible={Boolean(disputeModalOrder)}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setDisputeModalOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Report Wrong Item (#{disputeModalOrder?.orderNumber})
            </Text>
            <Text style={styles.modalSub}>
              Attach an unboxing photo of what arrived. AI compares it against your locked specs and the vendor&apos;s pre-dispatch packing proof.
            </Text>
            <TouchableOpacity style={styles.pickProofBtn} onPress={handlePickDisputePhoto}>
              <Ionicons name="camera" size={16} color="#10B981" />
              <Text style={styles.pickProofBtnText}>
                {disputePhotoBase64 ? '✓ Arrival Photo Attached' : 'Attach Arrival Photo'}
              </Text>
            </TouchableOpacity>
            {disputePhotoBase64 ? (
              <Image source={{ uri: disputePhotoBase64 }} style={styles.disputeImg} />
            ) : null}
            <TextInput
              style={styles.disputeInput}
              placeholder="Describe mismatch (e.g. Received 128GB Black instead of 256GB Titanium)"
              placeholderTextColor="#94A3B8"
              value={disputeReason}
              onChangeText={setDisputeReason}
              multiline
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelModalBtn} onPress={() => setDisputeModalOrder(null)}>
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitModalBtn}
                disabled={submittingAction}
                onPress={handleSubmitDispute}
              >
                <Text style={styles.submitModalBtnText}>
                  {submittingAction ? 'Auditing...' : 'Submit AI Audit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  listContent: {
    padding: 16,
    paddingBottom: 24,
    backgroundColor: '#FFFFFF',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  orderNumber: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  orderDate: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  paymentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  paidBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  pendingBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  paymentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  paidText: {
    color: '#10B981',
  },
  pendingText: {
    color: '#F59E0B',
  },
  itemsList: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  itemName: {
    color: '#334155',
    fontSize: 12,
    flex: 1,
    marginLeft: 6,
  },
  itemPrice: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
  },
  noItemsText: {
    color: '#64748B',
    fontSize: 11,
  },
  addressBox: {
    marginBottom: 12,
    gap: 4,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressText: {
    color: '#475569',
    fontSize: 11,
    flex: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  totalLabel: {
    color: '#64748B',
    fontSize: 10,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  totalAmount: {
    color: '#10B981',
    fontSize: 18,
    fontWeight: '800',
  },
  payBtn: {
    backgroundColor: '#09A5DB',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  payBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  paidReceiptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  paidReceiptText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
    marginLeft: 20,
  },
  specChip: {
    fontSize: 10,
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verificationBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  verificationTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  verificationLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  escrowLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  verificationNote: {
    fontSize: 11,
    color: '#475569',
    marginTop: 4,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#065F46',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  pinInput: {
    width: 58,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 12,
    color: '#0F172A',
  },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  miniBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  disputeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  disputeBtnText: {
    color: '#D97706',
    fontSize: 11,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  pickProofBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  pickProofBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
  disputeImg: {
    width: '100%',
    height: 120,
    borderRadius: 8,
  },
  disputeInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    color: '#0F172A',
    minHeight: 70,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  cancelModalBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  cancelModalBtnText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  submitModalBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#10B981',
  },
  submitModalBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
