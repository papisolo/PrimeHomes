import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';

export const PaystackModal = ({ visible, onClose, initData, onPaymentSuccess }) => {
  const [channel, setChannel] = useState('card'); // 'card' | 'bank' | 'ussd'
  const [cardNumber, setCardNumber] = useState('4084 0840 0000 0408');
  const [cardExpiry, setCardExpiry] = useState('08/28');
  const [cardCvv, setCardCvv] = useState('408');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [successData, setSuccessData] = useState(null);

  if (!initData) return null;

  const isLiveGateway = !initData.isSimulation && !!initData.authorizationUrl && !initData.authorizationUrl.includes('/simulated/');

  const formattedAmount = Number(initData.amount || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const handleOpenLivePaystack = async () => {
    setError(null);
    try {
      const supported = await Linking.canOpenURL(initData.authorizationUrl);
      if (!supported) {
        setError('Unable to open Paystack checkout URL on this device.');
        return;
      }
      await Linking.openURL(initData.authorizationUrl);
    } catch (err) {
      setError(err.message || 'Could not launch Paystack checkout.');
    }
  };

  const handlePay = async () => {
    setIsProcessing(true);
    setError(null);

    try {
      // Trigger verification against PrimeHomes backend
      const res = await api.verifyPayment(initData.reference);
      if (res && res.success) {
        setSuccessData(res);
        if (onPaymentSuccess) {
          onPaymentSuccess(res);
        }
      } else {
        setError(res?.message || 'Payment verification failed');
      }
    } catch (err) {
      setError(err.message || 'Payment failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    setSuccessData(null);
    setError(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.paystackLogoBadge}>
                <Ionicons name="card" size={16} color="#FFF" />
              </View>
              <View>
                <Text style={styles.paystackTitle}>paystack</Text>
                <Text style={styles.securedTag}>SECURED CHECKOUT</Text>
              </View>
            </View>

            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {successData ? (
            /* Success State */
            <View style={styles.successContainer}>
              <View style={styles.successIconCircle}>
                <Ionicons name="checkmark-circle" size={54} color="#10B981" />
              </View>
              <Text style={styles.successTitle}>Payment Successful!</Text>
              <Text style={styles.successSub}>
                ₦{formattedAmount} has been processed via Paystack.
              </Text>

              <View style={styles.receiptBox}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Reference:</Text>
                  <Text style={styles.receiptValue}>{initData.reference}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Order Number:</Text>
                  <Text style={styles.receiptValue}>{initData.orderNumber || `#${initData.orderId}`}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Status:</Text>
                  <Text style={[styles.receiptValue, { color: '#10B981', fontWeight: '700' }]}>
                    Paid / Processing
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.doneBtn} onPress={handleClose}>
                <Text style={styles.doneBtnText}>Back to Orders</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Payment Entry */
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Order Info Banner */}
              <View style={styles.amountBanner}>
                <Text style={styles.bannerEmail}>{initData.email || 'Customer'}</Text>
                <Text style={styles.bannerAmount}>₦{formattedAmount}</Text>
                <Text style={styles.bannerRef}>Ref: {initData.reference}</Text>
              </View>

              {isLiveGateway ? (
                <View style={styles.formContainer}>
                  <View style={styles.bankBox}>
                    <Text style={styles.bankBoxLabel}>Live Paystack Hosted Checkout</Text>
                    <Text style={styles.bankNote}>
                      Tap below to complete payment securely via Paystack (Card, Bank Transfer, or USSD), then return and tap Verify Payment.
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.payBtn, { marginBottom: 10, backgroundColor: '#09A5DB' }]}
                    onPress={handleOpenLivePaystack}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="open-outline" size={16} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={styles.payBtnText}>Open Paystack Checkout (₦{formattedAmount})</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {/* Channels */}
                  <View style={styles.channelRow}>
                    <TouchableOpacity
                      style={[styles.channelTab, channel === 'card' && styles.channelTabActive]}
                      onPress={() => setChannel('card')}
                    >
                      <Ionicons
                        name="card-outline"
                        size={18}
                        color={channel === 'card' ? '#09A5DB' : '#64748B'}
                      />
                      <Text style={[styles.channelText, channel === 'card' && styles.channelTextActive]}>
                        Card
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.channelTab, channel === 'bank' && styles.channelTabActive]}
                      onPress={() => setChannel('bank')}
                    >
                      <Ionicons
                        name="business-outline"
                        size={18}
                        color={channel === 'bank' ? '#09A5DB' : '#64748B'}
                      />
                      <Text style={[styles.channelText, channel === 'bank' && styles.channelTextActive]}>
                        Transfer
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.channelTab, channel === 'ussd' && styles.channelTabActive]}
                      onPress={() => setChannel('ussd')}
                    >
                      <Ionicons
                        name="phone-portrait-outline"
                        size={18}
                        color={channel === 'ussd' ? '#09A5DB' : '#64748B'}
                      />
                      <Text style={[styles.channelText, channel === 'ussd' && styles.channelTextActive]}>
                        USSD
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Channel View */}
                  {channel === 'card' && (
                    <View style={styles.formContainer}>
                      <Text style={styles.label}>Card Number</Text>
                      <View style={styles.inputBox}>
                        <Ionicons name="card-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
                        <TextInput
                          style={styles.input}
                          value={cardNumber}
                          onChangeText={setCardNumber}
                          placeholder="0000 0000 0000 0000"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>

                      <View style={styles.rowInputs}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={styles.label}>Valid Till</Text>
                          <TextInput
                            style={styles.inputBoxSingle}
                            value={cardExpiry}
                            onChangeText={setCardExpiry}
                            placeholder="MM/YY"
                            placeholderTextColor="#94A3B8"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>CVV</Text>
                          <TextInput
                            style={styles.inputBoxSingle}
                            value={cardCvv}
                            onChangeText={setCardCvv}
                            placeholder="123"
                            placeholderTextColor="#94A3B8"
                            secureTextEntry
                          />
                        </View>
                      </View>

                      <View style={styles.testBadge}>
                        <Ionicons name="flask-outline" size={14} color="#F59E0B" />
                        <Text style={styles.testBadgeText}>
                          Test Mode Active: Pre-filled standard Paystack test credentials.
                        </Text>
                      </View>
                    </View>
                  )}

                  {channel === 'bank' && (
                    <View style={styles.bankBox}>
                      <Text style={styles.bankBoxLabel}>Pay to Wema Bank / Paystack</Text>
                      <Text style={styles.bankAccountNum}>9982 401 238</Text>
                      <Text style={styles.bankDetails}>Beneficiary: SendAI / Paystack Checkout</Text>
                      <Text style={styles.bankNote}>Account expires in 30 minutes. Real-time confirmation.</Text>
                    </View>
                  )}

                  {channel === 'ussd' && (
                    <View style={styles.bankBox}>
                      <Text style={styles.bankBoxLabel}>Dial on registered mobile phone:</Text>
                      <Text style={styles.bankAccountNum}>*737*000*499#</Text>
                      <Text style={styles.bankDetails}>Supported: GTBank, Zenith, Access, UBA, FirstBank</Text>
                    </View>
                  )}
                </>
              )}

              {error && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={16} color="#EF4444" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Pay / Verify Button */}
              <TouchableOpacity
                style={styles.payBtn}
                onPress={handlePay}
                disabled={isProcessing}
                activeOpacity={0.8}
              >
                {isProcessing ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="lock-closed" size={16} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={styles.payBtnText}>
                      {isLiveGateway ? 'Verify Payment Completed' : `Pay ₦${formattedAmount}`}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paystackLogoBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#09A5DB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  paystackTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  securedTag: {
    fontSize: 9,
    color: '#10B981',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  amountBanner: {
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  bannerEmail: {
    color: '#0369A1',
    fontSize: 12,
  },
  bannerAmount: {
    color: '#0F172A',
    fontSize: 26,
    fontWeight: '800',
    marginVertical: 4,
  },
  bannerRef: {
    color: '#64748B',
    fontSize: 11,
    fontFamily: 'monospace',
  },
  channelRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  channelTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  channelTabActive: {
    backgroundColor: 'rgba(9, 165, 219, 0.1)',
    borderColor: '#09A5DB',
  },
  channelText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  channelTextActive: {
    color: '#09A5DB',
    fontWeight: '700',
  },
  formContainer: {
    marginBottom: 16,
  },
  label: {
    color: '#475569',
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
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
  },
  rowInputs: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  inputBoxSingle: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: '#0F172A',
    fontSize: 14,
  },
  testBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    borderRadius: 8,
    padding: 10,
  },
  testBadgeText: {
    color: '#D97706',
    fontSize: 11,
    flex: 1,
  },
  bankBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  bankBoxLabel: {
    color: '#64748B',
    fontSize: 12,
    marginBottom: 4,
  },
  bankAccountNum: {
    color: '#09A5DB',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1,
    marginVertical: 4,
  },
  bankDetails: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  bankNote: {
    color: '#64748B',
    fontSize: 11,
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
  payBtn: {
    backgroundColor: '#09A5DB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 6,
    marginBottom: 20,
  },
  payBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  successIconCircle: {
    marginBottom: 12,
  },
  successTitle: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
  },
  successSub: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 20,
  },
  receiptBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    gap: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  receiptLabel: {
    color: '#64748B',
    fontSize: 12,
  },
  receiptValue: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
  },
  doneBtn: {
    backgroundColor: '#10B981',
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
