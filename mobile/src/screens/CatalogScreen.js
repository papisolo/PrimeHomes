import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ProductCard } from '../components/ProductCard';

const CATEGORIES = ['All', 'Properties', 'Smart Tech'];

export const CatalogScreen = ({ onNavigateToOrders }) => {
  const { token } = useAuth();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Order Placement Modal
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [deliveryAddress, setDeliveryAddress] = useState('Plot 14 Admiralty Way, Lekki Phase 1, Lagos');
  const [isOrdering, setIsOrdering] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, [selectedCategory]);

  const fetchProducts = async () => {
    setIsLoading(true);
    try {
      const data = await api.getProducts(selectedCategory, searchQuery);
      setProducts(data || []);
    } catch (err) {
      console.warn('Failed to load products:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const handleSearchSubmit = () => {
    fetchProducts();
  };

  const handleOpenOrder = (product) => {
    setSelectedProduct(product);
  };

  const handleConfirmOrder = async () => {
    if (!selectedProduct) return;
    setIsOrdering(true);

    try {
      const orderPayload = {
        deliveryAddress: deliveryAddress || 'Default Address, Lagos',
        contactPhone: '+234 800 000 0000',
        notes: `Mobile order for ${selectedProduct.name}`,
        items: [
          {
            productId: selectedProduct.id,
            quantity: 1,
            unitPrice: selectedProduct.price,
          },
        ],
      };

      const res = await api.createOrder(orderPayload, token);
      setSelectedProduct(null);
      Alert.alert(
        'Order Placed!',
        `Order ${res.orderNumber || ''} has been created. You can now proceed to Pay with Paystack in your Orders tab.`,
        [
          { text: 'View in Orders', onPress: () => onNavigateToOrders && onNavigateToOrders() },
          { text: 'OK' },
        ]
      );
    } catch (err) {
      Alert.alert('Order Failed', err.message || 'Could not place order');
    } finally {
      setIsOrdering(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Search Bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search villas, penthouses, smart hubs..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => { setSearchQuery(''); fetchProducts(); }}>
              <Ionicons name="close-circle" size={16} color="#64748B" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Category Pills */}
      <View style={styles.categoryRow}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.catPill, selectedCategory === cat && styles.catPillActive]}
            onPress={() => setSelectedCategory(cat)}
            activeOpacity={0.7}
          >
            <Text style={[styles.catText, selectedCategory === cat && styles.catTextActive]}>
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Product List */}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Fetching luxury collection...</Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ProductCard product={item} onOrderPress={handleOpenOrder} />
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchProducts(); }}
              tintColor="#10B981"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="cube-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No listings found</Text>
              <Text style={styles.emptySub}>Try searching for another keyword or category.</Text>
            </View>
          }
        />
      )}

      {/* Order Confirmation Modal */}
      <Modal visible={!!selectedProduct} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.orderModal}>
            <View style={styles.orderModalHeader}>
              <Text style={styles.orderModalTitle}>Confirm Order</Text>
              <TouchableOpacity onPress={() => setSelectedProduct(null)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {selectedProduct && (
              <View>
                <Text style={styles.modalProdName}>{selectedProduct.name}</Text>
                <Text style={styles.modalProdPrice}>
                  ₦{Number(selectedProduct.price).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                </Text>

                <Text style={styles.modalLabel}>Delivery Address (Lagos)</Text>
                <View style={styles.modalInputBox}>
                  <TextInput
                    style={styles.modalInput}
                    value={deliveryAddress}
                    onChangeText={setDeliveryAddress}
                    placeholder="Enter delivery address in Lagos"
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                <TouchableOpacity
                  style={styles.modalConfirmBtn}
                  onPress={handleConfirmOrder}
                  disabled={isOrdering}
                >
                  {isOrdering ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.modalConfirmText}>Create Order & Proceed</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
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
  searchRow: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
  },
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  catPill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catPillActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  catText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  catTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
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
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  orderModal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  orderModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  orderModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalProdName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  modalProdPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: '#10B981',
    marginBottom: 16,
  },
  modalLabel: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 6,
    fontWeight: '600',
  },
  modalInputBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    justifyContent: 'center',
    marginBottom: 20,
  },
  modalInput: {
    color: '#0F172A',
    fontSize: 13,
  },
  modalConfirmBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalConfirmText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
