import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  Dimensions,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Search, ShoppingCart, Monitor, Shirt, Coffee, Book, X, Package } from 'lucide-react-native';
import { COLORS, SPACING, SIZES, SHADOWS } from '../constants/theme';
import api from '../services/api';

const { width } = Dimensions.get('window');

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  category: string;
}

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sku: string;
  status: string;
}

interface Category {
  _id: string;
  name: string;
}

// Helper function to get category icon
const getCategoryIcon = (category: string) => {
  switch(category) {
    case 'Electronics': return Monitor;
    case 'Clothing': return Shirt;
    case 'Food': return Coffee;
    case 'Books': return Book;
    default: return Package;
  }
};

const BillingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Fetch products and categories from API
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [productsResponse, categoriesResponse] = await Promise.all([
          api.getProducts(searchQuery, activeCategory !== 'All' ? activeCategory : undefined),
          api.getCategories(),
        ]);
        setProducts(productsResponse.products);
        setCategories(categoriesResponse.categories);
      } catch (err: any) {
        console.error('Error fetching data:', err);
        Alert.alert('Error', err.message || 'Failed to load products');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [activeCategory]);

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const addToCart = (product: Product) => {
    // Check stock availability
    if (product.stock <= 0) {
      Alert.alert('Out of Stock', `${product.name} is currently out of stock`);
      return;
    }

    setCartItems(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        // Check if adding more would exceed stock
        if (existing.quantity >= product.stock) {
          Alert.alert('Stock Limit', `Only ${product.stock} units available`);
          return prev;
        }
        return prev.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { id: product.id, name: product.name, price: product.price, quantity: 1, category: product.category }];
    });
  };

  const cartItemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  
  // Prepare serializable cart items for navigation (remove any remaining non-serializable data)
  const serializableCartItems = cartItems.map(({ id, name, price, quantity, category }) => ({
    id,
    name,
    price,
    quantity,
    category
  }));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>POS</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading products...</Text>
        </View>
      ) : (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Search size={20} color="#64748B" strokeWidth={2.5} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search products..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} style={styles.clearButton}>
                  <X size={18} color="#94A3B8" strokeWidth={2.5} />
                </Pressable>
              )}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.categoriesContainer}
            contentContainerStyle={styles.categoriesContent}
          >
            <Pressable
              onPress={() => setActiveCategory('All')}
              style={({ pressed }) => [
                styles.categoryTab,
                activeCategory === 'All' && styles.categoryTabActive,
                pressed && styles.categoryTabPressed
              ]}
            >
              <Text style={[
                styles.categoryTabText,
                activeCategory === 'All' && styles.categoryTabTextActive
              ]}>
                All
              </Text>
            </Pressable>
            {categories.map(cat => (
              <Pressable
                key={cat._id}
                onPress={() => setActiveCategory(cat.name)}
                style={({ pressed }) => [
                  styles.categoryTab,
                  activeCategory === cat.name && styles.categoryTabActive,
                  pressed && styles.categoryTabPressed
                ]}
              >
                <Text style={[
                  styles.categoryTabText,
                  activeCategory === cat.name && styles.categoryTabTextActive
                ]}>
                  {cat.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.productsGrid}>
            {filteredProducts.map(product => {
              const IconComponent = getCategoryIcon(product.category);
              return (
                <Pressable 
                  key={product.id} 
                  style={({ pressed }) => [
                    styles.productCard,
                    pressed && styles.productCardPressed
                  ]}
                  onPress={() => addToCart(product)}
                >
                  <View style={[styles.iconContainer, { backgroundColor: '#EFF6FF' }]}>
                    <IconComponent size={36} color="#3B82F6" strokeWidth={1.5} />
                  </View>
                  <Text style={styles.productCategory}>{product.category.toUpperCase()}</Text>
                  <Text style={styles.productName}>{product.name}</Text>
                  <Text style={styles.productPrice}>₹{product.price}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      <Pressable 
        style={({ pressed }) => [
          styles.floatingCartButton,
          cartItemCount === 0 && styles.floatingCartButtonDisabled,
          pressed && styles.floatingCartButtonPressed
        ]}
        onPress={() => navigation.navigate('Cart', { cartItems: serializableCartItems })}
      >
        <ShoppingCart size={26} color="#FFFFFF" strokeWidth={2.5} />
        {cartItemCount > 0 && (
          <View style={styles.cartBadge}>
            <Text style={styles.cartBadgeText}>{cartItemCount}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FC',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F5',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  content: {
    flex: 1,
    paddingTop: 20,
  },
  searchContainer: {
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 11.5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...SHADOWS.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#1A1D2E',
    marginLeft: 12,
    fontWeight: '500',
  },
  clearButton: {
    padding: 4,
  },
  categoriesContainer: {
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  categoriesContent: {
    gap: 12,
    paddingRight: 16,
  },
  categoryTab: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryTabActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  categoryTabPressed: {
    opacity: 0.7,
  },
  categoryTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  categoryTabTextActive: {
    color: '#FFFFFF',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  productCard: {
    width: (width - 48) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    ...SHADOWS.sm,
  },
  productCardPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  iconContainer: {
    width: 70,
    height: 70,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  productCategory: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 8,
    textAlign: 'center',
  },
  productPrice: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3B82F6',
  },
  floatingCartButton: {
    position: 'absolute',
    bottom: 85,
    right: 20,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.lg,
    elevation: 10,
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  floatingCartButtonDisabled: {
    backgroundColor: '#94A3B8',
    opacity: 0.6,
  },
  floatingCartButtonPressed: {
    transform: [{ scale: 0.92 }],
    opacity: 0.9,
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cartBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default BillingScreen;

