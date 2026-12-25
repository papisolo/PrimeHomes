import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const ProductCard = ({ product, onOrderPress }) => {
  if (!product) return null;

  const formattedPrice = Number(product.price || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const isProperty = product.category === 'Properties';

  return (
    <View style={styles.card}>
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: product.imageUrl || 'https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=800&q=80' }}
          style={styles.image}
          resizeMode="cover"
        />
        <View style={[styles.categoryBadge, isProperty ? styles.badgeProperty : styles.badgeTech]}>
          <Text style={[styles.badgeText, isProperty ? styles.badgeTextProperty : styles.badgeTextTech]}>
            {product.category || 'Luxury'}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>{product.name}</Text>
        <Text style={styles.description} numberOfLines={2}>{product.description}</Text>

        <View style={styles.footer}>
          <View>
            <Text style={styles.priceLabel}>Price (NGN)</Text>
            <Text style={styles.price}>₦{formattedPrice}</Text>
          </View>

          <TouchableOpacity style={styles.orderBtn} onPress={() => onOrderPress(product)} activeOpacity={0.8}>
            <Ionicons name="cart-outline" size={16} color="#FFF" />
            <Text style={styles.orderBtnText}>Order</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  imageContainer: {
    width: '100%',
    height: 180,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  categoryBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeProperty: {
    backgroundColor: 'rgba(16, 185, 129, 0.9)',
  },
  badgeTech: {
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFF',
  },
  badgeTextProperty: {},
  badgeTextTech: {},
  body: {
    padding: 14,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  description: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 12,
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
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  price: {
    fontSize: 18,
    fontWeight: '800',
    color: '#10B981',
  },
  orderBtn: {
    backgroundColor: '#3B82F6',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  orderBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
