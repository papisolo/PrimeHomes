import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, ShoppingBag, Store, ExternalLink, Maximize2, Minimize2 } from 'lucide-react';

export const InteractiveProductMap = ({
  deliveryLocation,
  pickupLocation,
  webProducts = [],
  onSelectStore,
  activeProduct = null,
  routeDistanceKm = null
}) => {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const routeLineRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedPin, setSelectedPin] = useState(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Default center: Lagos, Nigeria (or delivery location if present)
    const initialLat = deliveryLocation?.latitude || pickupLocation?.latitude || 6.5244;
    const initialLon = deliveryLocation?.longitude || pickupLocation?.longitude || 3.3792;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLon],
      zoom: 12,
      scrollWheelZoom: false,
      zoomControl: true,
    });

    // Luxury CartoDB Voyager tiles (clean, high-res, works seamlessly in dark/light UI)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update markers, route lines, and view bounds whenever locations or products change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear existing markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }

    const bounds = [];

    // 1. Delivery Destination Pin (Home / Office)
    if (deliveryLocation && deliveryLocation.isFound && deliveryLocation.latitude && deliveryLocation.longitude) {
      const destLatLng = [deliveryLocation.latitude, deliveryLocation.longitude];
      bounds.push(destLatLng);

      const deliveryIcon = L.divIcon({
        className: 'custom-leaflet-marker delivery-marker',
        html: `
          <div class="marker-pulse destination-pulse"></div>
          <div class="marker-bubble destination-bubble" title="Deliver to: ${deliveryLocation.formattedAddress}">
            <span class="marker-icon-badge">🏠</span>
            <span class="marker-label">Deliver To</span>
          </div>
        `,
        iconSize: [110, 40],
        iconAnchor: [55, 36],
      });

      const marker = L.marker(destLatLng, { icon: deliveryIcon })
        .addTo(map)
        .bindPopup(`
          <div class="map-popup-card">
            <div class="map-popup-tag tag-delivery">📍 Delivery Destination</div>
            <div class="map-popup-address">${deliveryLocation.formattedAddress}</div>
            <div class="map-popup-coords">Lat: ${deliveryLocation.latitude.toFixed(4)}, Lon: ${deliveryLocation.longitude.toFixed(4)}</div>
          </div>
        `);

      markersRef.current.push(marker);
    }

    // 2. Specific Pickup / Merchant Pin (Order From Address)
    if (pickupLocation && pickupLocation.isFound && pickupLocation.latitude && pickupLocation.longitude) {
      const pickupLatLng = [pickupLocation.latitude, pickupLocation.longitude];
      bounds.push(pickupLatLng);

      const pickupIcon = L.divIcon({
        className: 'custom-leaflet-marker pickup-marker',
        html: `
          <div class="marker-pulse store-pulse"></div>
          <div class="marker-bubble store-bubble" title="Order from: ${pickupLocation.formattedAddress}">
            <span class="marker-icon-badge">🏪</span>
            <span class="marker-label">Order From</span>
          </div>
        `,
        iconSize: [110, 40],
        iconAnchor: [55, 36],
      });

      const marker = L.marker(pickupLatLng, { icon: pickupIcon })
        .addTo(map)
        .bindPopup(`
          <div class="map-popup-card">
            <div class="map-popup-tag tag-pickup">🏪 Store / Pickup Source</div>
            <div class="map-popup-address">${pickupLocation.formattedAddress}</div>
            <div class="map-popup-coords">Lat: ${pickupLocation.latitude.toFixed(4)}, Lon: ${pickupLocation.longitude.toFixed(4)}</div>
            ${routeDistanceKm ? `<div class="map-popup-distance">🚗 ${routeDistanceKm.toFixed(1)} km to delivery destination</div>` : ''}
          </div>
        `);

      markersRef.current.push(marker);
    }

    // Draw route line between Pickup and Delivery if both exist
    if (
      pickupLocation?.isFound && pickupLocation.latitude &&
      deliveryLocation?.isFound && deliveryLocation.latitude
    ) {
      const routeLine = L.polyline(
        [
          [pickupLocation.latitude, pickupLocation.longitude],
          [deliveryLocation.latitude, deliveryLocation.longitude]
        ],
        {
          color: '#c59b4e',
          weight: 4,
          dashArray: '8, 8',
          opacity: 0.85
        }
      ).addTo(map);

      routeLineRef.current = routeLine;
    }

    // 3. Product Options & Retailer Branches on Map
    if (webProducts && webProducts.length > 0) {
      webProducts.forEach((item, index) => {
        if (!item.latitude || !item.longitude) return;

        const storeLatLng = [item.latitude, item.longitude];
        bounds.push(storeLatLng);

        const isActive = activeProduct && (activeProduct.title === item.title || activeProduct.source === item.source);

        const productIcon = L.divIcon({
          className: `custom-leaflet-marker product-marker ${isActive ? 'active-marker' : ''}`,
          html: `
            <div class="marker-bubble product-bubble ${isActive ? 'highlighted' : ''}">
              <span class="marker-source">${item.source}</span>
              ${item.price ? `<span class="marker-price">${item.price}</span>` : ''}
            </div>
          `,
          iconSize: [130, 36],
          iconAnchor: [65, 32],
        });

        const popupContent = document.createElement('div');
        popupContent.className = 'map-popup-card';
        popupContent.innerHTML = `
          <div class="map-popup-tag tag-product">🛍️ Option #${index + 1} • ${item.source}</div>
          <div class="map-popup-title">${item.title}</div>
          ${item.price ? `<div class="map-popup-price">${item.price}</div>` : ''}
          <div class="map-popup-address">${item.storeLocation || 'Branch Location'}</div>
          ${item.distanceKm ? `<div class="map-popup-distance">📍 ${item.distanceKm.toFixed(1)} km from your location</div>` : ''}
        `;

        if (onSelectStore) {
          const btn = document.createElement('button');
          btn.className = 'btn-popup-order';
          btn.innerHTML = `<span>Order from this Store</span> &rarr;`;
          btn.onclick = () => {
            onSelectStore(item);
            map.closePopup();
          };
          popupContent.appendChild(btn);
        }

        const marker = L.marker(storeLatLng, { icon: productIcon })
          .addTo(map)
          .bindPopup(popupContent);

        marker.on('click', () => {
          setSelectedPin(item);
        });

        markersRef.current.push(marker);
      });
    }

    // Adjust view bounds to fit all markers
    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [deliveryLocation, pickupLocation, webProducts, activeProduct, routeDistanceKm]);

  // Handle active product focus pan
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !activeProduct?.latitude || !activeProduct?.longitude) return;

    map.flyTo([activeProduct.latitude, activeProduct.longitude], 14, {
      duration: 1.2
    });
  }, [activeProduct]);

  return (
    <div className={`map-wrapper ${isFullscreen ? 'map-fullscreen' : ''}`}>
      {/* Map Control Bar */}
      <div className="map-toolbar">
        <div className="map-toolbar-info">
          <Navigation size={14} className="map-toolbar-icon" />
          <span>Interactive Location & Stores Map</span>
          {routeDistanceKm && (
            <span className="route-badge">Direct Route: {routeDistanceKm.toFixed(1)} km</span>
          )}
        </div>
        <button
          type="button"
          className="map-fullscreen-btn"
          onClick={() => {
            setIsFullscreen(prev => !prev);
            setTimeout(() => mapInstanceRef.current?.invalidateSize(), 300);
          }}
          title={isFullscreen ? 'Exit Fullscreen' : 'Expand Map'}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>

      {/* Leaflet Map DOM Element */}
      <div ref={mapContainerRef} className="leaflet-map-canvas" />

      {/* Legend Footer */}
      <div className="map-legend">
        {deliveryLocation?.isFound && (
          <div className="legend-item">
            <span className="legend-dot delivery-dot"></span>
            <span>Delivery Destination</span>
          </div>
        )}
        {pickupLocation?.isFound && (
          <div className="legend-item">
            <span className="legend-dot pickup-dot"></span>
            <span>Store Ordered From</span>
          </div>
        )}
        {webProducts?.length > 0 && (
          <div className="legend-item">
            <span className="legend-dot product-dot"></span>
            <span>{webProducts.length} Retailer Options</span>
          </div>
        )}
      </div>
    </div>
  );
};
