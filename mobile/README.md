# PrimeHomes Mobile App (React Native & Expo)

A cross-platform mobile app for **PrimeHomes** (iOS & Android) featuring:
- **AI Conversational Assistant**: Connected to PrimeHomes Ollama/LLM backend with Lagos & Surulere geolocation routing, vendor suggestions, and distance calculations.
- **Luxury Real Estate & Smart Tech Catalog**: Filter by category (Properties, Smart Tech), search by keyword, and instant quick-order.
- **Paystack Mobile Checkout**: In-app Paystack checkout sheet supporting Card, Bank Transfer, and USSD with real-time verification against the .NET 10 API.
- **Order Management & Tracking**: Real-time order history, delivery routes, and payment badges.
- **Smart Network Switcher**: In-app Settings to toggle between Localhost, Android Emulator (`10.0.2.2`), and Physical Phone LAN IP (`10.128.59.115`).

---

## Quick Start

### 1. Start the Expo Development Server
Inside the project root:
```bash
cd mobile
npm start
```
Or with specific targets:
```bash
npm run ios       # Opens in iOS Simulator (requires Xcode)
npm run android   # Opens in Android Emulator (requires Android Studio)
```

### 2. Testing on a Physical Device (iPhone / Android)
1. Download the **Expo Go** app from the App Store (iOS) or Google Play Store (Android).
2. Connect your phone to the same Wi-Fi network as this computer.
3. Scan the QR code displayed in your terminal when you run `npm start`.
4. The mobile app automatically defaults to your computer's local Wi-Fi IP (`http://10.128.59.115:5022/api`). You can also tap the server settings icon in the top header to test connectivity.

---

## Demo Customer Login
For testing without signing up:
- Tap **Instant Demo Sign In (1-Click)** on the authentication screen, or enter:
  - **Username / Email:** `demo`
  - **Password:** `Demo123!`

---

## Project Structure
```
mobile/
├── App.js                     # Root navigator & dark luxury theme
├── src/
│   ├── config/
│   │   └── apiConfig.js       # Dynamic API host config with auto IP detection
│   ├── context/
│   │   └── AuthContext.js     # JWT session management with AsyncStorage
│   ├── services/
│   │   └── api.js             # HTTP client for Products, Orders, Chat AI, Paystack
│   ├── components/
│   │   ├── Header.js          # App header with branding and server settings modal
│   │   ├── PaystackModal.js   # Mobile Paystack checkout sheet (Card, Transfer, USSD)
│   │   ├── LocationCard.js    # Lagos/Surulere geolocation & vendor routing card
│   │   └── ProductCard.js     # Real estate & smart tech product card
│   └── screens/
│       ├── AuthScreen.js      # Sign in, registration, and 1-click demo
│       ├── CatalogScreen.js   # Property & tech search with category filter pills
│       ├── AiChatScreen.js    # AI conversation, location cards & Paystack triggers
│       ├── OrdersScreen.js    # Order tracking and Pay with Paystack buttons
│       └── SettingsScreen.js  # Network host switcher & live ping diagnostics
```
