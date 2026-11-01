# PrimeHomes — Fullstack AI Ordering Platform

PrimeHomes is a fullstack application where users can converse with a local AI assistant (**Ollama**) to browse, customize, and order properties, smart home automation products, luxury furniture, and bespoke living services.

---

## 🏛️ System Architecture

```mermaid
graph TD
    Client[React + Vite Frontend\nhttp://localhost:5173] -->|HTTP / REST + JWT| API[ASP.NET Core Web API\nhttp://localhost:5022]
    API -->|Entity Framework Core| DB[(PostgreSQL Database\nprimehomes_db:5433)]
    API -->|HTTP Inference Prompt| Ollama[Ollama Local LLM\nqwen2.5:1.5b:11434]
```

### Tech Stack
- **Backend**: ASP.NET Core (.NET 10), Entity Framework Core, JWT Bearer Auth, BCrypt password hashing, Swashbuckle Swagger.
- **Frontend**: React 19, Vite, Vanilla CSS (Glassmorphism, Outfit & Inter typography), Lucide Icons.
- **Database**: PostgreSQL 16 (Port 5433 via Docker).
- **AI Engine**: Ollama running `qwen2.5:1.5b`.

---

## 🚀 Getting Started

### 1. Start the PostgreSQL Database
A Docker Compose configuration is provided:
```bash
docker compose up -d
```
*(Or start the existing container: `docker start primehomes-postgres`)*

- **Host**: `localhost`
- **Port**: `5433`
- **Database**: `primehomes_db`
- **User**: `primeuser`
- **Password**: `primepassword123`

### 2. Start Ollama AI
Make sure Ollama is installed and running:
```bash
ollama run qwen2.5:1.5b
```

### 3. Start the Backend API
```bash
cd PrimeHomes.API
dotnet run --launch-profile http
```
- API Endpoint: `http://localhost:5022`
- Swagger UI: `http://localhost:5022/swagger`

### 4. Start the React Frontend
```bash
cd client
npm install
npm run dev
```
- Web Application: `http://localhost:5173`

---

## 🔑 Demo Account Credentials
For rapid testing, you can use the built-in **"One-Click Demo Login"** button in the app or log in with:
- **Username / Email**: `demo` (or `demo@primehomes.com`)
- **Password**: `Demo123!`

---

## 📦 API Endpoints

### Authentication
- `POST /api/auth/register` — Create a new customer account
- `POST /api/auth/login` — Sign in and receive a JWT token
- `GET /api/auth/me` — Retrieve current authenticated user profile

### AI Chat, Geolocation & Live Web Ordering
- `POST /api/chat` — Conversational query to Ollama with intelligent agent features:
  - **Address Geocoding**: Automatically parses delivery addresses (from payload or chat text) and geocodes them using OpenStreetMap Nominatim into formatted addresses, coordinates (latitude/longitude), and map links.
  - **Live Internet Product Surfing**: Scrapes and searches the web for related products, prices, and online retailers (Amazon, Best Buy, Home Depot, Wayfair, etc.) and injects live market findings into the AI conversation.
  - **Direct Ordering**: Detects purchase intent and automatically records confirmed orders in PostgreSQL.
- `GET /api/chat/history` — Get conversation history for authenticated user
- `DELETE /api/chat/history` — Clear conversation history

### Offerings Catalog
- `GET /api/products` — List all products with optional `?category=` and `?search=` filters
- `GET /api/products/{id}` — Get single product details
- `GET /api/products/categories` — Get list of distinct categories

### Orders Management
- `GET /api/orders` — List all orders for the authenticated user
- `GET /api/orders/{id}` — Get specific order details
- `POST /api/orders` — Direct checkout order placement
- `PUT /api/orders/{id}/cancel` — Cancel an order
