import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../services/api';

const PRODUCT_TYPES = ['Phone', 'Smart Tech', 'Furniture', 'Food & Dining', 'Electronics', 'Services'];

const LAGOS_PRESETS = [
  { label: 'Surulere', address: 'Adeniran Ogunsanya St, Surulere, Lagos' },
  { label: 'Computer Village', address: 'Otigba Street, Computer Village, Ikeja, Lagos' },
  { label: 'Lekki Phase 1', address: 'Admiralty Way, Lekki Phase 1, Lagos' },
  { label: 'Victoria Island', address: 'Adeola Odeku Street, Victoria Island, Lagos' },
];

export const VendorRegistrationModal = ({ visible, onClose, onVendorRegistered }) => {
  const [vendorName, setVendorName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [address, setAddress] = useState('');
  const [productName, setProductName] = useState('');
  const [productType, setProductType] = useState('Phone');
  const [productDescription, setProductDescription] = useState('');
  const [price, setPrice] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const resetForm = () => {
    setVendorName('');
    setStoreName('');
    setAddress('');
    setProductName('');
    setProductType('Phone');
    setProductDescription('');
    setPrice('');
    setPhoneNumber('');
    setEmail('');
    setImageUrl('');
    setError('');
    setSuccess(false);
  };

  const handlePickProductPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Photo library access is needed to attach a reference product photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.65,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]?.base64) {
        setImageUrl(`data:image/jpeg;base64,${res.assets[0].base64}`);
      }
    } catch (err) {
      Alert.alert('Photo Error', err.message);
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    setError('');

    if (!vendorName.trim()) {
      setError('Please enter your vendor/owner name.');
      return;
    }
    if (!storeName.trim()) {
      setError('Please enter your store or business name.');
      return;
    }
    if (!address.trim()) {
      setError('Please provide your physical store address in Lagos.');
      return;
    }
    if (!productName.trim()) {
      setError('Please enter your main product name.');
      return;
    }
    if (!productDescription.trim()) {
      setError('Please describe your product.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        vendorName: vendorName.trim(),
        storeName: storeName.trim(),
        address: address.trim(),
        productName: productName.trim(),
        productType: productType.trim(),
        productDescription: productDescription.trim(),
        price: price ? parseFloat(price) : null,
        phoneNumber: phoneNumber.trim() || null,
        email: email.trim() || null,
        imageUrl: imageUrl.trim() || null,
      };

      const result = await api.registerVendor(payload);
      setSuccess(true);
      if (onVendorRegistered) {
        onVendorRegistered(result);
      }
    } catch (err) {
      setError(err.message || 'Vendor registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.badgeIcon}>
              <Ionicons name="storefront" size={20} color="#10B981" />
            </View>
            <View>
              <Text style={styles.title}>Vendor Registration</Text>
              <Text style={styles.subtitle}>Register your physical store & products on PrimeHomes</Text>
            </View>
          </View>

          <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#64748B" />
          </TouchableOpacity>
        </View>

        {success ? (
          /* Success Screen */
          <View style={styles.successBox}>
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark-circle" size={56} color="#10B981" />
            </View>
            <Text style={styles.successTitle}>Store Registered Successfully!</Text>
            <Text style={styles.successSub}>
              **{storeName}** has been mapped and verified on PrimeHomes. The AI Concierge can now search and route customer orders directly to your store!
            </Text>
            <TouchableOpacity style={styles.doneBtn} onPress={handleClose}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color="#EF4444" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Vendor Owner Name */}
            <Text style={styles.label}>Vendor / Owner Name *</Text>
            <View style={styles.inputBox}>
              <Ionicons name="person-outline" size={16} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={vendorName}
                onChangeText={setVendorName}
                placeholder="e.g. Chidi Okafor"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Store Name */}
            <Text style={styles.label}>Vendor Store Name *</Text>
            <View style={styles.inputBox}>
              <Ionicons name="business-outline" size={16} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={storeName}
                onChangeText={setStoreName}
                placeholder="e.g. Surulere Gadget & Phone Hub"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Store Address */}
            <Text style={styles.label}>Vendor Store Address (Lagos) *</Text>
            <View style={styles.inputBox}>
              <Ionicons name="location-outline" size={16} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={address}
                onChangeText={setAddress}
                placeholder="e.g. 56 Adeniran Ogunsanya St, Surulere, Lagos"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Quick Lagos Presets */}
            <Text style={styles.presetLabel}>Quick Location Suggestions:</Text>
            <View style={styles.presetRow}>
              {LAGOS_PRESETS.map((p, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.presetChip}
                  onPress={() => setAddress(p.address)}
                >
                  <Ionicons name="pin" size={10} color="#10B981" />
                  <Text style={styles.presetChipText}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Product Offered */}
            <Text style={styles.label}>Product Name *</Text>
            <View style={styles.inputBox}>
              <Ionicons name="cube-outline" size={16} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={productName}
                onChangeText={setProductName}
                placeholder="e.g. iPhone 15 Pro Max 256GB"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Product Type Selector */}
            <Text style={styles.label}>Product Type / Category *</Text>
            <View style={styles.typeRow}>
              {PRODUCT_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typePill, productType === t && styles.typePillActive]}
                  onPress={() => setProductType(t)}
                >
                  <Text style={[styles.typePillLabel, productType === t && styles.typePillLabelActive]}>
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Product Description */}
            <Text style={styles.label}>Product Description *</Text>
            <View style={[styles.inputBox, styles.textAreaBox]}>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={productDescription}
                onChangeText={setProductDescription}
                placeholder="Briefly describe specifications, warranty, condition..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Price & Contact */}
            <View style={styles.twoColumnRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.label}>Price (₦ NGN)</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.input}
                    value={price}
                    onChangeText={setPrice}
                    placeholder="1850000"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Phone Number</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.input}
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    placeholder="+234 800 000 0000"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                  />
                </View>
              </View>
            </View>

            {/* Product Reference Photo */}
            <Text style={styles.label}>Product Reference Photo (Exact-Match Protection)</Text>
            <TouchableOpacity style={styles.photoPickerBtn} onPress={handlePickProductPhoto} activeOpacity={0.8}>
              <Ionicons name="camera-outline" size={18} color="#10B981" />
              <Text style={styles.photoPickerBtnText}>
                {imageUrl ? '✓ Product Photo Attached (Tap to Change)' : 'Attach Stock Photo for Buyer Verification'}
              </Text>
            </TouchableOpacity>
            {imageUrl ? (
              <Image source={{ uri: imageUrl }} style={styles.previewImg} />
            ) : null}

            {/* Submit Button */}
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.submitBtnText}>Register Vendor & Inventory</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  badgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  photoPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  photoPickerBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
  previewImg: {
    width: 80,
    height: 80,
    borderRadius: 10,
    marginBottom: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 8,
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
    marginBottom: 6,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
  },
  textAreaBox: {
    height: 76,
    alignItems: 'flex-start',
    paddingVertical: 8,
  },
  textArea: {
    height: '100%',
    textAlignVertical: 'top',
  },
  presetLabel: {
    fontSize: 10,
    color: '#64748B',
    marginBottom: 6,
    marginTop: 2,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  presetChipText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '600',
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  typePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typePillActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  typePillLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  typePillLabelActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  twoColumnRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    flex: 1,
  },
  submitBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 18,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  successBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  successIconCircle: {
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  successSub: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  doneBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 12,
    paddingHorizontal: 40,
    borderRadius: 10,
  },
  doneBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

