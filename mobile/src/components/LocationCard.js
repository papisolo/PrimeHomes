import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const LocationCard = ({ locationDetails, onOrderPress }) => {
  if (!locationDetails) return null;

  const {
    detectedLocation,
    formattedAddress,
    query,
    city,
    resolvedCoordinates,
    latitude,
    longitude,
    vendorSuggestions,
    estimatedDistanceKm,
    deliveryNote,
  } = locationDetails;

  const displayLocation = detectedLocation || formattedAddress || query || city || 'Lagos, Nigeria';
  const coords = resolvedCoordinates || (latitude != null && longitude != null ? { lat: latitude, lng: longitude } : null);

  return (
    <View style={styles.card}>
      {/* Route Badge Header */}
      <View style={styles.header}>
        <View style={styles.badge}>
          <Ionicons name="navigate" size={14} color="#10B981" />
          <Text style={styles.badgeText}>Lagos Delivery Route Mapped</Text>
        </View>

        {estimatedDistanceKm != null && (
          <View style={styles.distanceChip}>
            <Ionicons name="speedometer-outline" size={12} color="#F59E0B" />
            <Text style={styles.distanceText}>{estimatedDistanceKm} km</Text>
          </View>
        )}
      </View>

      {/* Target Location */}
      <View style={styles.locationRow}>
        <View style={styles.dotDestination} />
        <View style={{ flex: 1 }}>
          <Text style={styles.locationLabel}>Delivery Destination</Text>
          <Text style={styles.locationValue}>{displayLocation}</Text>
          {coords && (
            <Text style={styles.coords}>
              {coords.lat?.toFixed(4)}° N, {coords.lng?.toFixed(4)}° E
            </Text>
          )}
        </View>
      </View>

      {/* Vendors */}
      {vendorSuggestions && vendorSuggestions.length > 0 && (
        <View style={styles.vendorsBox}>
          <Text style={styles.vendorsTitle}>Nearby Lagos Vendors / Hubs:</Text>
          {vendorSuggestions.map((v, i) => (
            <View key={i} style={styles.vendorItem}>
              <Ionicons name="storefront-outline" size={14} color="#3B82F6" />
              <View style={{ flex: 1, marginLeft: 6 }}>
                <Text style={styles.vendorName}>{v.name}</Text>
                <Text style={styles.vendorAddress}>{v.address || v.area}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {deliveryNote ? (
        <Text style={styles.noteText}>{deliveryNote}</Text>
      ) : null}

      {onOrderPress && (
        <TouchableOpacity style={styles.actionBtn} onPress={onOrderPress} activeOpacity={0.8}>
          <Ionicons name="cart-outline" size={16} color="#FFF" />
          <Text style={styles.actionBtnText}>Confirm Order for this Location</Text>
        </TouchableOpacity>
      )}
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
    marginVertical: 8,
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
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  badgeText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },
  distanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  distanceText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '700',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  dotDestination: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10B981',
    marginTop: 4,
  },
  locationLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  locationValue: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  coords: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
    fontFamily: 'monospace',
  },
  vendorsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  vendorsTitle: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
  },
  vendorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  vendorName: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
  },
  vendorAddress: {
    color: '#64748B',
    fontSize: 10,
  },
  noteText: {
    color: '#475569',
    fontSize: 11,
    fontStyle: 'italic',
    marginBottom: 8,
  },
  actionBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
