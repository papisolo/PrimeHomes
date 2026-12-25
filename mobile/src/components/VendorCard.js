import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const VendorCard = ({ vendor, onOrderPress }) => {
  if (!vendor) return null;

  const formattedPrice = vendor.price != null
    ? Number(vendor.price).toLocaleString('en-NG', { minimumFractionDigits: 2 })
    : null;

  return (
    <View style={styles.card}>
      {/* Header with Store and Rating */}
      <View style={styles.header}>
        <View style={styles.storeBadgeRow}>
          {vendor.imageUrl ? (
            <Image source={{ uri: vendor.imageUrl }} style={styles.vendorThumb} />
          ) : (
            <View style={styles.storeIconCircle}>
              <Ionicons name="storefront" size={14} color="#10B981" />
            </View>
          )}
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.storeName} numberOfLines={1}>{vendor.storeName}</Text>
            <Text style={styles.vendorOwner}>Vendor: {vendor.vendorName}</Text>
          </View>
        </View>

        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={12} color="#F59E0B" />
            <Text style={styles.ratingText}>{vendor.rating ? vendor.rating.toFixed(1) : '4.8'}</Text>
          </View>
          <Text style={styles.exactMatchText}>
            ✓ {Number(vendor.exactMatchRate ?? 100).toFixed(0)}% Match
          </Text>
        </View>
      </View>

      {/* Product Highlight */}
      <View style={styles.productBox}>
        <View style={styles.productRow}>
          <Text style={styles.productName} numberOfLines={1}>{vendor.productName}</Text>
          <View style={styles.typePill}>
            <Text style={styles.typePillText}>{vendor.productType || 'Product'}</Text>
          </View>
        </View>
        <Text style={styles.productDesc} numberOfLines={2}>{vendor.productDescription}</Text>
      </View>

      {/* Address Info */}
      <View style={styles.detailsBox}>
        <View style={styles.detailRow}>
          <Ionicons name="location-outline" size={14} color="#64748B" />
          <Text style={styles.detailText} numberOfLines={2}>{vendor.address}</Text>
        </View>
      </View>

      {/* Footer & Order Button */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.priceLabel}>Vendor Price</Text>
          <Text style={styles.priceText}>
            {formattedPrice ? `₦${formattedPrice}` : 'Inquire Store'}
          </Text>
        </View>

        {onOrderPress && (
          <TouchableOpacity
            style={styles.orderBtn}
            onPress={() => onOrderPress(vendor)}
            activeOpacity={0.8}
          >
            <Ionicons name="bag-check-outline" size={15} color="#FFF" />
            <Text style={styles.orderBtnText}>Order from Vendor</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  storeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  storeIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  vendorThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  exactMatchText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#10B981',
  },
  storeName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  vendorOwner: {
    fontSize: 11,
    color: '#64748B',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  productBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 6,
  },
  typePill: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563EB',
  },
  productDesc: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
  },
  detailsBox: {
    marginBottom: 10,
    gap: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 11,
    color: '#475569',
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  priceLabel: {
    fontSize: 9,
    color: '#64748B',
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10B981',
  },
  orderBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  orderBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
});

