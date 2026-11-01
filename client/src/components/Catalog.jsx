import React, { useState, useEffect } from 'react';
import { Search, ShoppingBag, Sparkles, Tag, ArrowRight } from 'lucide-react';
import { api } from '../utils/api';

export const Catalog = ({ onOrderViaAI }) => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(['All']);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCatalog = async () => {
      setLoading(true);
      try {
        const [items, cats] = await Promise.all([
          api.getProducts(selectedCategory, searchQuery),
          api.getCategories()
        ]);
        setProducts(items || []);
        if (cats && cats.length > 0) {
          setCategories(['All', ...cats]);
        }
      } catch (err) {
        console.error('Error fetching catalog:', err);
      } finally {
        setLoading(false);
      }
    };

    const timer = setTimeout(fetchCatalog, 250);
    return () => clearTimeout(timer);
  }, [selectedCategory, searchQuery]);

  return (
    <div>
      {/* Header */}
      <div className="catalog-header">
        <div className="catalog-title-row">
          <div>
            <h1>Curated <span className="gradient-text">Offerings</span></h1>
            <p style={{ color: 'var(--text-muted)' }}>Browse properties, intelligent technology, and design packages ready to order via AI.</p>
          </div>

          <div className="search-input-wrapper">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search properties, gadgets, services..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              id="catalog-search-input"
            />
          </div>
        </div>

        {/* Categories */}
        <div className="categories-pills">
          {categories.map((cat) => (
            <button
              key={cat}
              className={`category-pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
          <Sparkles size={28} className="gradient-text" style={{ animation: 'spin 2s linear infinite', margin: '0 auto 12px auto', display: 'block' }} />
          <p>Loading curated catalog...</p>
        </div>
      ) : products.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <Tag size={32} style={{ margin: '0 auto 12px auto', opacity: 0.5 }} />
          <h3>No matching items found</h3>
          <p style={{ marginTop: 6, fontSize: '0.9rem' }}>Remember you can ask the AI Concierge to order or source custom items directly!</p>
          <button
            className="btn-primary"
            onClick={() => onOrderViaAI(`I want to order ${searchQuery}`)}
            style={{ marginTop: 16 }}
          >
            <Sparkles size={16} />
            <span>Order "{searchQuery}" via AI</span>
          </button>
        </div>
      ) : (
        <div className="products-grid">
          {products.map((item) => (
            <div key={item.id} className="product-card glass-panel">
              <div className="product-media">
                <img src={item.imageUrl} alt={item.name} className="product-img" loading="lazy" />
                <span className="product-category-tag">{item.category}</span>
              </div>

              <div className="product-body">
                <h3 className="product-title">{item.name}</h3>
                <p className="product-desc">{item.description}</p>

                <div className="product-footer">
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Price</span>
                    <span className="product-price">${item.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>

                  <button
                    className="btn-primary"
                    onClick={() => onOrderViaAI(`I'd like to place an order for the ${item.name}`)}
                    style={{ padding: '8px 16px', fontSize: '0.85rem' }}
                    title={`Order ${item.name} with AI`}
                  >
                    <Sparkles size={14} />
                    <span>Order via AI</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
