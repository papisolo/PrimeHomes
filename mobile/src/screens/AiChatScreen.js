import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LocationCard } from '../components/LocationCard';
import { PaystackModal } from '../components/PaystackModal';
import { VendorCard } from '../components/VendorCard';
import { VendorRegistrationModal } from '../components/VendorRegistrationModal';

const QUICK_PROMPTS = [
  '🍽️ Order rice 200, beans 500, beef 500 from Mama Put',
  '📸 🛋️ Match Living Room Decor',
  '📸 📱 Repair Cracked Phone Screen',
  'I want to Order phone from Surulere Lagos',
  'Find phone vendors in Surulere',
  'I want to order Smart Home Hub to Lekki Phase 1',
  'Show luxury properties in Lagos',
];

export const AiChatScreen = ({ onNavigateToOrders }) => {
  const { token, user } = useAuth();
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! I am your SendAI Smart Concierge.

You can:
1. Provide an item you want to order — I'll explore options, live store locations, and transit distance.
2. Provide an address to order from (e.g. "Order a laptop from 25 Medical Road, Ikeja").
3. Take or upload a photo to:
   • 🛋️ Match room furniture & Nordic decor
   • 📱 Identify cracked gadgets & match Computer Village repair vendors
4. Specify your delivery destination for door-to-door courier dispatch!

What can I assist you with today?`,
      timestamp: new Date(),
    },
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [selectedPhoto, setSelectedPhoto] = useState(null); // { uri, base64 }
  const [visualMode, setVisualMode] = useState('auto'); // 'auto' | 'interior_furniture' | 'gadget_repair'

  // Paystack Modal State
  const [paystackVisible, setPaystackVisible] = useState(false);
  const [paystackInitData, setPaystackInitData] = useState(null);

  // Vendor Registration Modal State
  const [vendorModalVisible, setVendorModalVisible] = useState(false);

  // Direct Vendor Order Modal State (bypasses AI re-prompting)
  const [selectedVendorOrder, setSelectedVendorOrder] = useState(null);
  const [vendorOrderQty, setVendorOrderQty] = useState(1);
  const [vendorDeliveryAddress, setVendorDeliveryAddress] = useState('Plot 14 Admiralty Way, Lekki Phase 1, Lagos');
  const [vendorOrderNotes, setVendorOrderNotes] = useState('');
  const [isPlacingVendorOrder, setIsPlacingVendorOrder] = useState(false);

  const flatListRef = useRef(null);

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Access to photos is required for AI Visual Search.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedPhoto({
          uri: result.assets[0].uri,
          base64: result.assets[0].base64,
        });
      }
    } catch (err) {
      Alert.alert('Image Picker Error', err.message);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Camera access is required to take photos of your room or gadget.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedPhoto({
          uri: result.assets[0].uri,
          base64: result.assets[0].base64,
        });
      }
    } catch (err) {
      Alert.alert('Camera Error', err.message);
    }
  };

  const handleSendVisualSearch = async () => {
    if (!selectedPhoto || isSending) return;

    const userText = inputMessage.trim() || (visualMode === 'gadget_repair'
      ? 'Diagnose damaged tech device & find replacement parts in Computer Village / Surulere'
      : visualMode === 'interior_furniture'
        ? 'Analyze living room aesthetic and match vendor furniture pieces'
        : 'Analyze photo to match items and find vendors');

    const photoToSend = selectedPhoto;
    setSelectedPhoto(null);
    setInputMessage('');

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: userText,
      imageUri: photoToSend.uri,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    try {
      const res = await api.analyzeVisualSearch({
        imageBase64: `data:image/jpeg;base64,${photoToSend.base64}`,
        mode: visualMode,
        userPrompt: userText,
        deliveryAddress: 'Lagos, Nigeria',
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.summaryMessage,
        visualSearchResult: res,
        matchedVendors: res.matchedVendors,
        suggestedProducts: res.suggestedProducts,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: `Visual AI analysis error: ${err.message || 'Check connection'}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsSending(false);
    }
  };

  const sendMessage = async (textToSend) => {
    if (selectedPhoto) {
      return handleSendVisualSearch();
    }

    const text = (textToSend || inputMessage).trim();
    if (!text || isSending) return;

    setInputMessage('');

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    try {
      const res = await api.sendChatMessage(text, conversationId, 'Lagos, Nigeria', token);
      if (res.conversationId) {
        setConversationId(res.conversationId);
      }

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.message || res.reply || 'I processed your request.',
        locationDetails: res.locationDetails || res.location,
        orderPreview: res.orderPreview || (res.placedOrder ? {
          orderId: res.placedOrder.id,
          orderNumber: res.placedOrder.orderNumber,
          totalAmount: res.placedOrder.totalAmount,
          deliveryAddress: res.placedOrder.deliveryAddress,
          verificationStatus: res.placedOrder.verificationStatus,
          deliveryPin: res.placedOrder.deliveryPin,
          items: res.placedOrder.items,
        } : null),
        pendingOrderConfirmation: res.pendingOrderConfirmation,
        suggestedProducts: res.suggestedProducts,
        matchedVendors: res.matchedVendors,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: `Error communicating with AI service: ${err.message || 'Check connection'}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmExactOrder = async (pending) => {
    if (!pending || isSending) return;
    setIsSending(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-conf-${Date.now()}`,
        role: 'user',
        content: `✓ Lock exact specs & confirm order: ${pending.itemName}`,
        timestamp: new Date(),
      },
    ]);

    try {
      const res = await api.sendChatMessage(
        pending.confirmPrompt || `Order ${pending.itemName}`,
        conversationId,
        pending.deliveryAddress || 'Lagos, Nigeria',
        token,
        {
          confirmOrder: true,
          selectedVendorId: pending.vendorId || null,
          confirmedSpecifications: pending.lockedSpecifications || null,
          pickupAddress: pending.pickupAddress || undefined,
          deliveryAddress: pending.deliveryAddress || undefined,
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.message || res.reply || 'Order placed!',
          locationDetails: res.locationDetails || res.location,
          orderPreview: res.placedOrder ? {
            orderId: res.placedOrder.id,
            orderNumber: res.placedOrder.orderNumber,
            totalAmount: res.placedOrder.totalAmount,
            deliveryAddress: res.placedOrder.deliveryAddress,
            verificationStatus: res.placedOrder.verificationStatus,
            deliveryPin: res.placedOrder.deliveryPin,
            items: res.placedOrder.items,
          } : res.orderPreview,
          matchedVendors: res.matchedVendors,
          timestamp: new Date(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: `Error confirming order: ${err.message}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handlePayOrder = async (orderId, amount, orderNumber) => {
    try {
      setIsSending(true);
      const res = await api.initializePayment(orderId, token);
      setPaystackInitData({
        ...res,
        orderId,
        orderNumber,
        amount,
        email: user?.email || 'customer@primehomes.com',
      });
      setPaystackVisible(true);
    } catch (err) {
      Alert.alert(
        err?.status === 401 ? 'Session Expired' : 'Paystack Error',
        err?.status === 401
          ? 'Your session has expired. Please sign in again to complete payment.'
          : `Could not initialize Paystack: ${err.message}`
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenVendorOrderModal = (vendor) => {
    setSelectedVendorOrder(vendor);
    setVendorOrderQty(1);
    setVendorOrderNotes('');
  };

  const handleConfirmDirectVendorOrder = async () => {
    if (!selectedVendorOrder || isPlacingVendorOrder) return;
    const deliveryAddr = vendorDeliveryAddress.trim() || 'Plot 14 Admiralty Way, Lekki Phase 1, Lagos';
    setIsPlacingVendorOrder(true);

    try {
      const unitPrice = Number(selectedVendorOrder.price || 100);
      const orderPayload = {
        deliveryAddress: deliveryAddr,
        pickupAddress: selectedVendorOrder.address || '',
        contactPhone: '',
        notes: vendorOrderNotes.trim() || `Direct vendor order from ${selectedVendorOrder.storeName}`,
        items: [
          {
            vendorId: selectedVendorOrder.id,
            itemName: selectedVendorOrder.productName,
            unitPrice,
            quantity: vendorOrderQty,
          },
        ],
      };

      const createdOrder = await api.createOrder(orderPayload, token);
      const vendorSnapshot = selectedVendorOrder;
      setSelectedVendorOrder(null);

      setMessages((prev) => [
        ...prev,
        {
          id: `v-ord-${Date.now()}`,
          role: 'assistant',
          content: `Direct order #${createdOrder.orderNumber} placed with **${vendorSnapshot.storeName}**! Your vendor has been notified and Paystack checkout is ready.`,
          orderPreview: {
            orderId: createdOrder.id,
            orderNumber: createdOrder.orderNumber,
            totalAmount: createdOrder.totalAmount,
            deliveryAddress: createdOrder.deliveryAddress,
            verificationStatus: createdOrder.verificationStatus,
            deliveryPin: createdOrder.deliveryPin,
            items: createdOrder.items,
          },
          timestamp: new Date(),
        },
      ]);

      await handlePayOrder(createdOrder.id, createdOrder.totalAmount, createdOrder.orderNumber);
    } catch (err) {
      Alert.alert(
        err?.status === 401 ? 'Session Expired' : 'Order Error',
        err?.status === 401
          ? 'Your session has expired. Please sign in again to place an order.'
          : (err.message || 'Could not place vendor order.')
      );
    } finally {
      setIsPlacingVendorOrder(false);
    }
  };

  const renderListHeader = () => (
    <View style={styles.heroBanner}>
      {/* Robot Hero Section with Image & Overlay */}
      <View style={styles.heroImageFrame}>
        <Image
          source={require('../../assets/robot-concierge.jpg')}
          style={styles.heroRobotImg}
          resizeMode="cover"
        />
        <View style={styles.heroBadgeOverlay}>
          <View style={styles.statusDotGreen} />
          <Text style={styles.heroBadgeText}>AI Butler Online</Text>
        </View>
      </View>

      <View style={styles.heroContent}>
        <View style={styles.heroEyebrow}>
          <Ionicons name="sparkles" size={13} color="#C59B4E" />
          <Text style={styles.heroEyebrowText}>Autonomous Living Companion</Text>
        </View>

        <Text style={styles.heroTitle}>
          Meet Your Luxury <Text style={styles.heroTitleAccent}>AI Concierge</Text>
        </Text>

        <Text style={styles.heroSubtitle}>
          Search the net for product options, view store locations on map, or tell your butler to order directly from any merchant address with doorstep courier dispatch.
        </Text>

        {/* Feature Pills */}
        <View style={styles.heroPillsRow}>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>⚡ Direct AI Procurement</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>🗺️ Interactive Store Map</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>📍 Order from Any Address</Text>
          </View>
        </View>

        {/* Status Line */}
        <View style={styles.heroStatusRow}>
          <View style={styles.modelPill}>
            <View style={styles.statusDotGreen} />
            <Text style={styles.modelPillText}>qwen2.5 Online</Text>
          </View>
          <Text style={styles.heroTagline}>SendAI Spatial Intelligence</Text>
        </View>
      </View>
    </View>
  );

  const renderMessageItem = ({ item }) => {
    const isUser = item.role === 'user';

    return (
      <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowAssistant]}>
        {!isUser && (
          <View style={styles.assistantAvatar}>
            <Image
              source={require('../../assets/robot-concierge.jpg')}
              style={styles.avatarRobotImg}
            />
          </View>
        )}

        <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAssistant]}>
          {item.imageUri && (
            <View style={styles.imageWrapper}>
              <Image source={{ uri: item.imageUri }} style={styles.msgPhoto} resizeMode="cover" />
            </View>
          )}

          <Text style={[styles.bubbleText, isUser ? styles.bubbleTextUser : styles.bubbleTextAssistant]}>
            {item.content}
          </Text>

          {/* Render Visual AI Search Result Card */}
          {item.visualSearchResult && (
            <View style={styles.visualSearchCard}>
              <View style={styles.visualCardHeader}>
                <View style={[styles.visualCategoryPill, item.visualSearchResult.category?.includes('Furniture') ? styles.furniturePill : styles.gadgetPill]}>
                  <Ionicons 
                    name={item.visualSearchResult.category?.includes('Furniture') ? 'bed-outline' : 'construct-outline'} 
                    size={12} 
                    color={item.visualSearchResult.category?.includes('Furniture') ? '#0284C7' : '#D97706'} 
                  />
                  <Text style={[styles.visualCategoryText, item.visualSearchResult.category?.includes('Furniture') ? { color: '#0284C7' } : { color: '#D97706' }]}>
                    {item.visualSearchResult.category}
                  </Text>
                </View>
                <Text style={styles.confidenceScore}>
                  ✓ {(item.visualSearchResult.confidenceScore * 100).toFixed(0)}% Match
                </Text>
              </View>

              <Text style={styles.visualTitleText}>{item.visualSearchResult.detectedItemOrStyle}</Text>
              <Text style={styles.visualDescText}>{item.visualSearchResult.diagnosisOrAesthetic}</Text>

              {item.visualSearchResult.estimatedPrice && (
                <View style={styles.priceEstimateRow}>
                  <Text style={styles.priceEstimateLabel}>Estimated Price / Part:</Text>
                  <Text style={styles.priceEstimateVal}>
                    ₦{Number(item.visualSearchResult.estimatedPrice).toLocaleString()}
                  </Text>
                </View>
              )}

              {item.visualSearchResult.suggestedOrderPrompt && (
                <TouchableOpacity
                  style={styles.visualActionBtn}
                  onPress={() => sendMessage(item.visualSearchResult.suggestedOrderPrompt)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="cart" size={15} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.visualActionBtnText}>
                    {item.visualSearchResult.category?.includes('Furniture') ? 'Order Matching Furniture' : 'Order Replacement Parts Now'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Render Lagos Location & Route Card if detected */}
          {item.locationDetails && (
            <LocationCard
              locationDetails={item.locationDetails}
              onOrderPress={() => {
                const dest =
                  item.locationDetails.formattedAddress ||
                  item.locationDetails.query ||
                  item.locationDetails.city ||
                  item.locationDetails.detectedLocation ||
                  'Lagos, Nigeria';
                const query = `Please confirm order for delivery to ${dest}`;
                sendMessage(query);
              }}
            />
          )}

          {/* Render Matched Lagos Vendors & Products */}
          {item.matchedVendors && item.matchedVendors.length > 0 && (
            <View style={styles.vendorsContainer}>
              <View style={styles.vendorsHeader}>
                <Ionicons name="storefront" size={15} color="#10B981" />
                <Text style={styles.vendorsHeaderTitle}>
                  Available Lagos Vendors ({item.matchedVendors.length}):
                </Text>
              </View>
              {item.matchedVendors.map((vendor, idx) => (
                <VendorCard
                  key={vendor.id || `v-${idx}`}
                  vendor={vendor}
                  onOrderPress={handleOpenVendorOrderModal}
                />
              ))}
            </View>
          )}

          {/* Render Spec-Lock Confirmation Card Before Ordering */}
          {item.pendingOrderConfirmation && (
            <View style={styles.specLockCard}>
              <View style={styles.specLockHeader}>
                <Ionicons name="shield-checkmark" size={16} color="#10B981" />
                <Text style={styles.specLockTitle}>Zero-Surprise Spec Lock</Text>
              </View>
              <Text style={styles.specLockItem}>
                {item.pendingOrderConfirmation.itemName} (×{item.pendingOrderConfirmation.quantity})
              </Text>
              {item.pendingOrderConfirmation.storeName ? (
                <Text style={styles.specLockStore}>
                  {item.pendingOrderConfirmation.storeName} • {Number(item.pendingOrderConfirmation.exactMatchRate ?? 100).toFixed(0)}% Exact Match
                </Text>
              ) : null}
              <Text style={styles.specLockPrice}>
                ₦{Number(item.pendingOrderConfirmation.totalAmount || 0).toLocaleString()}
              </Text>
              {item.pendingOrderConfirmation.lockedSpecifications && (
                <View style={styles.specChipsRow}>
                  {Object.entries(item.pendingOrderConfirmation.lockedSpecifications).map(([k, v]) => (
                    <Text key={k} style={styles.specChip}>{k}: {v}</Text>
                  ))}
                </View>
              )}
              <TouchableOpacity
                style={styles.confirmSpecBtn}
                onPress={() => handleConfirmExactOrder(item.pendingOrderConfirmation)}
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.confirmSpecBtnText}>Lock Exact Specs & Place Order</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Render Order Preview Card with Paystack Button */}
          {item.orderPreview && (
            <View style={styles.orderPreviewBox}>
              <View style={styles.orderPreviewHeader}>
                <Ionicons name="receipt-outline" size={16} color="#10B981" />
                <Text style={styles.orderPreviewTitle}>
                  Order Created: {item.orderPreview.orderNumber || `#${item.orderPreview.orderId}`}
                </Text>
              </View>

              <Text style={styles.orderPreviewAmount}>
                ₦{Number(item.orderPreview.totalAmount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>

              {Array.isArray(item.orderPreview.items) && item.orderPreview.items.length > 0 && (
                <View style={{ marginBottom: 6, gap: 2 }}>
                  {item.orderPreview.items.map((it, idx) => (
                    <Text key={idx} style={{ fontSize: 11, color: '#334155', fontWeight: '600' }}>
                      • {it.itemName} (×{it.quantity}): ₦{Number(it.totalPrice || 0).toLocaleString()}
                    </Text>
                  ))}
                </View>
              )}

              {item.orderPreview.deliveryAddress ? (
                <Text style={styles.orderPreviewAddress}>
                  Destination: {item.orderPreview.deliveryAddress}
                </Text>
              ) : null}

              {item.orderPreview.verificationStatus ? (
                <Text style={[styles.orderPreviewAddress, { color: '#065F46', fontWeight: '700' }]}>
                  🛡️ Protection: {item.orderPreview.verificationStatus}
                  {item.orderPreview.deliveryPin ? ` • PIN: ${item.orderPreview.deliveryPin}` : ''}
                </Text>
              ) : null}

              <TouchableOpacity
                style={styles.paystackBtn}
                onPress={() =>
                  handlePayOrder(
                    item.orderPreview.orderId,
                    item.orderPreview.totalAmount,
                    item.orderPreview.orderNumber
                  )
                }
                activeOpacity={0.8}
              >
                <Ionicons name="card" size={16} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.paystackBtnText}>Pay with Paystack</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.msgTime}>
            {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Quick Prompt Chips */}
      <View style={styles.quickPromptsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickPromptsScroll}>
          <TouchableOpacity
            style={[styles.promptChip, styles.vendorRegisterChip]}
            onPress={() => setVendorModalVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="storefront" size={13} color="#10B981" style={{ marginRight: 5 }} />
            <Text style={styles.vendorRegisterText}>+ Register Vendor</Text>
          </TouchableOpacity>

          {QUICK_PROMPTS.map((prompt, i) => (
            <TouchableOpacity
              key={i}
              style={styles.promptChip}
              onPress={() => sendMessage(prompt)}
              activeOpacity={0.7}
            >
              <Ionicons name="bulb-outline" size={12} color="#10B981" style={{ marginRight: 4 }} />
              <Text style={styles.promptText}>{prompt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Messages Feed */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessageItem}
        ListHeaderComponent={renderListHeader}
        contentContainerStyle={styles.messagesList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      {/* Image Preview & Mode Strip if a photo is attached */}
      {selectedPhoto && (
        <View style={styles.photoPreviewStrip}>
          <Image source={{ uri: selectedPhoto.uri }} style={styles.photoThumb} />
          <View style={styles.photoInfoCol}>
            <Text style={styles.photoTitle}>Visual AI Match Ready</Text>
            <View style={styles.modePillRow}>
              <TouchableOpacity
                style={[styles.modePill, visualMode === 'interior_furniture' && styles.modePillActive]}
                onPress={() => setVisualMode('interior_furniture')}
              >
                <Text style={[styles.modePillText, visualMode === 'interior_furniture' && styles.modePillTextActive]}>
                  🛋️ Furniture
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modePill, visualMode === 'gadget_repair' && styles.modePillActive]}
                onPress={() => setVisualMode('gadget_repair')}
              >
                <Text style={[styles.modePillText, visualMode === 'gadget_repair' && styles.modePillTextActive]}>
                  📱 Repair Parts
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modePill, visualMode === 'auto' && styles.modePillActive]}
                onPress={() => setVisualMode('auto')}
              >
                <Text style={[styles.modePillText, visualMode === 'auto' && styles.modePillTextActive]}>
                  ⚡ Auto
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity onPress={() => setSelectedPhoto(null)} style={styles.photoClearBtn}>
            <Ionicons name="close-circle" size={20} color="#64748B" />
          </TouchableOpacity>
        </View>
      )}

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TouchableOpacity
          style={[styles.cameraBtn, selectedPhoto && styles.cameraBtnActive]}
          onPress={() => {
            Alert.alert(
              'Visual AI Multimodal Photo',
              'Take a photo or pick from library for Furniture Match or Gadget Repair:',
              [
                { text: '📷 Take Photo', onPress: handleTakePhoto },
                { text: '🖼️ Choose from Gallery', onPress: handlePickImage },
                { text: 'Cancel', style: 'cancel' }
              ]
            );
          }}
          activeOpacity={0.7}
        >
          <Ionicons name={selectedPhoto ? "camera" : "camera-outline"} size={20} color={selectedPhoto ? "#10B981" : "#64748B"} />
        </TouchableOpacity>

        <TextInput
          style={styles.textInput}
          placeholder={selectedPhoto ? "Optional prompt for photo..." : "Ask AI (e.g. Order phone from Surulere)..."}
          placeholderTextColor="#94A3B8"
          value={inputMessage}
          onChangeText={setInputMessage}
          onSubmitEditing={() => sendMessage()}
          returnKeyType="send"
        />

        <TouchableOpacity
          style={[styles.sendBtn, (!inputMessage.trim() && !selectedPhoto) || isSending ? styles.sendBtnDisabled : null]}
          onPress={() => sendMessage()}
          disabled={(!inputMessage.trim() && !selectedPhoto) || isSending}
          activeOpacity={0.8}
        >
          {isSending ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Ionicons name="arrow-up" size={18} color="#FFF" />
          )}
        </TouchableOpacity>
      </View>

      {/* Paystack Modal */}
      <PaystackModal
        visible={paystackVisible}
        onClose={() => setPaystackVisible(false)}
        initData={paystackInitData}
        onPaymentSuccess={() => {
          setMessages((prev) => [
            ...prev,
            {
              id: `paid-${Date.now()}`,
              role: 'assistant',
              content: `Payment confirmed via Paystack for Order ${paystackInitData?.orderNumber}! Your items are being prepared for delivery.`,
              timestamp: new Date(),
            },
          ]);
        }}
      />

      {/* Vendor Registration Modal */}
      <VendorRegistrationModal
        visible={vendorModalVisible}
        onClose={() => setVendorModalVisible(false)}
        onVendorRegistered={(vendor) => {
          setVendorModalVisible(false);
          setMessages((prev) => [
            ...prev,
            {
              id: `v-reg-${Date.now()}`,
              role: 'assistant',
              content: `🎉 Congratulations! Your store "${vendor.storeName}" by ${vendor.vendorName} is now registered on SendAI with product "${vendor.productName}" (${vendor.productType}).\n\nYour address at ${vendor.address} is geocoded and visible to buyers across Lagos!`,
              matchedVendors: [vendor],
              timestamp: new Date(),
            },
          ]);
        }}
      />

      {/* Direct Vendor Order Modal (No AI Re-Prompt) */}
      <Modal
        visible={!!selectedVendorOrder}
        transparent
        animationType="slide"
        onRequestClose={() => !isPlacingVendorOrder && setSelectedVendorOrder(null)}
      >
        <View style={styles.vendorModalOverlay}>
          <View style={styles.vendorOrderModal}>
            <View style={styles.vendorModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="storefront" size={18} color="#10B981" />
                <Text style={styles.vendorModalTitle}>Direct Vendor Order</Text>
              </View>
              <TouchableOpacity
                onPress={() => !isPlacingVendorOrder && setSelectedVendorOrder(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            {selectedVendorOrder && (
              <View>
                <View style={styles.vendorSummaryCard}>
                  <View style={styles.vendorSummaryRow}>
                    {selectedVendorOrder.imageUrl ? (
                      <Image
                        source={{ uri: selectedVendorOrder.imageUrl }}
                        style={styles.vendorSummaryImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.vendorSummaryImgFallback}>
                        <Ionicons name="cube-outline" size={26} color="#10B981" />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.vendorSummaryStore}>{selectedVendorOrder.storeName}</Text>
                      <Text style={styles.vendorSummaryProduct}>{selectedVendorOrder.productName}</Text>
                      {selectedVendorOrder.productDescription ? (
                        <Text style={styles.vendorSummaryDesc} numberOfLines={2}>
                          {selectedVendorOrder.productDescription}
                        </Text>
                      ) : null}
                      <Text style={styles.vendorSummaryAddress} numberOfLines={2}>
                        Pickup: {selectedVendorOrder.address}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.vendorSummaryPriceRow}>
                    <Text style={styles.vendorSummaryUnitPrice}>
                      ₦{Number(selectedVendorOrder.price || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })} each
                    </Text>
                    <Text style={styles.vendorSummaryMatch}>
                      ✓ {Number(selectedVendorOrder.exactMatchRate ?? 100).toFixed(0)}% Match
                    </Text>
                  </View>
                </View>

                <View style={styles.vendorQtyRow}>
                  <Text style={styles.vendorInputLabel}>Quantity</Text>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => setVendorOrderQty((q) => Math.max(1, q - 1))}
                    >
                      <Ionicons name="remove" size={16} color="#0F172A" />
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{vendorOrderQty}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => setVendorOrderQty((q) => q + 1)}
                    >
                      <Ionicons name="add" size={16} color="#0F172A" />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.vendorInputLabel}>Delivery Destination</Text>
                <TextInput
                  style={styles.vendorModalInput}
                  value={vendorDeliveryAddress}
                  onChangeText={setVendorDeliveryAddress}
                  placeholder="Enter delivery address in Lagos"
                  placeholderTextColor="#94A3B8"
                />

                <Text style={styles.vendorInputLabel}>Exact Spec / Order Note (Optional)</Text>
                <TextInput
                  style={styles.vendorModalInput}
                  value={vendorOrderNotes}
                  onChangeText={setVendorOrderNotes}
                  placeholder="e.g. Color, size, or delivery instructions"
                  placeholderTextColor="#94A3B8"
                />

                <View style={styles.vendorTotalBar}>
                  <Text style={styles.vendorTotalLabel}>Total Amount</Text>
                  <Text style={styles.vendorTotalValue}>
                    ₦{(Number(selectedVendorOrder.price || 0) * vendorOrderQty).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.vendorPayBtn}
                  onPress={handleConfirmDirectVendorOrder}
                  disabled={isPlacingVendorOrder}
                  activeOpacity={0.85}
                >
                  {isPlacingVendorOrder ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="card" size={17} color="#FFF" style={{ marginRight: 8 }} />
                      <Text style={styles.vendorPayBtnText}>Place Order & Pay with Paystack</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  quickPromptsContainer: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  quickPromptsScroll: {
    paddingHorizontal: 12,
    gap: 8,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  vendorRegisterChip: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  vendorRegisterText: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: '700',
  },
  specLockCard: {
    marginTop: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  specLockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  specLockTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065F46',
  },
  specLockItem: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  specLockStore: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  specLockPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10B981',
  },
  specChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginVertical: 2,
  },
  specChip: {
    fontSize: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    color: '#334155',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  confirmSpecBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  confirmSpecBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  promptText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
  },
  messagesList: {
    padding: 14,
    paddingBottom: 20,
    backgroundColor: '#FFFFFF',
  },
  msgRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'flex-end',
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgRowAssistant: {
    justifyContent: 'flex-start',
  },
  assistantAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginBottom: 4,
  },
  avatarRobotImg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 16,
    padding: 12,
  },
  bubbleUser: {
    backgroundColor: '#2563EB',
    borderBottomRightRadius: 4,
  },
  bubbleAssistant: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 19,
  },
  bubbleTextUser: {
    color: '#FFF',
  },
  bubbleTextAssistant: {
    color: '#0F172A',
  },
  msgTime: {
    fontSize: 9,
    color: '#94A3B8',
    alignSelf: 'flex-end',
    marginTop: 6,
  },
  vendorsContainer: {
    marginTop: 10,
    marginBottom: 4,
  },
  vendorsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 6,
  },
  vendorsHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  orderPreviewBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  orderPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderPreviewTitle: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '700',
  },
  orderPreviewAmount: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
    marginVertical: 4,
  },
  orderPreviewAddress: {
    color: '#475569',
    fontSize: 11,
    marginBottom: 10,
  },
  paystackBtn: {
    backgroundColor: '#09A5DB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  paystackBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  textInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    color: '#0F172A',
    fontSize: 13,
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  // Visual AI & Photo Styles
  imageWrapper: {
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  msgPhoto: {
    width: 220,
    height: 160,
    borderRadius: 8,
  },
  visualSearchCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    gap: 6,
  },
  visualCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  visualCategoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  furniturePill: {
    backgroundColor: '#E0F2FE',
  },
  gadgetPill: {
    backgroundColor: '#FEF3C7',
  },
  visualCategoryText: {
    fontSize: 10,
    fontWeight: '700',
  },
  confidenceScore: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  visualTitleText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  visualDescText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  priceEstimateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: 8,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  priceEstimateLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  priceEstimateVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#059669',
  },
  visualActionBtn: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  visualActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  photoPreviewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderTopWidth: 1,
    borderTopColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  photoThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  photoInfoCol: {
    flex: 1,
    gap: 4,
  },
  photoTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  modePillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  modePillActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  modePillText: {
    fontSize: 10,
    color: '#475569',
    fontWeight: '600',
  },
  modePillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  photoClearBtn: {
    padding: 4,
  },
  cameraBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  cameraBtnActive: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  // Hero Showcase Banner matching Web
  heroBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  heroImageFrame: {
    width: '100%',
    height: 165,
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  heroRobotImg: {
    width: '100%',
    height: '100%',
  },
  heroBadgeOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.5)',
  },
  statusDotGreen: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroContent: {
    padding: 14,
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  heroEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroEyebrowText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C59B4E',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 23,
  },
  heroTitleAccent: {
    color: '#10B981',
  },
  heroSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  heroPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  heroPill: {
    backgroundColor: 'rgba(197, 155, 78, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(197, 155, 78, 0.28)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  heroPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#78350F',
  },
  heroStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  modelPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  heroTagline: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '500',
  },
  vendorModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  vendorOrderModal: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  vendorModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  vendorModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  vendorSummaryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 14,
  },
  vendorSummaryRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  vendorSummaryImg: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  vendorSummaryImgFallback: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  vendorSummaryStore: {
    fontSize: 12,
    fontWeight: '700',
    color: '#10B981',
    marginBottom: 2,
  },
  vendorSummaryProduct: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 3,
  },
  vendorSummaryDesc: {
    fontSize: 11.5,
    color: '#475569',
    marginBottom: 3,
    lineHeight: 15,
  },
  vendorSummaryAddress: {
    fontSize: 11.5,
    color: '#64748B',
  },
  vendorSummaryPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vendorSummaryUnitPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  vendorSummaryMatch: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  vendorQtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    minWidth: 20,
    textAlign: 'center',
  },
  vendorInputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 5,
  },
  vendorModalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    marginBottom: 12,
  },
  vendorTotalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginBottom: 12,
  },
  vendorTotalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  vendorTotalValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#10B981',
  },
  vendorPayBtn: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  vendorPayBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
