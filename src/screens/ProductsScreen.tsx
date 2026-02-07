import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Search, Monitor, Shirt, Coffee, Book, Edit2, Plus, CheckCircle, AlertTriangle, XCircle, X, Package, BarChart3 } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import api from '../services/api';

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  status: string;
  cost?: number;
  gstRateBps?: number;
  barcode?: string;
}

interface Category {
  id?: string;    // Local SQLite format
  _id?: string;   // MongoDB format
  name: string;
}

// Helper function to get category icon based on category name

const getCategoryIcon = (category: string) => {
  switch(category) {
    case 'Electronics': return Monitor;
    case 'Clothing': return Shirt;
    case 'Food': return Coffee;
    case 'Books': return Book;
    default: return Package;
  }
};

const ProductsScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Fetch products and categories from API
  const fetchData = async (isRefreshing = false) => {
    try {
      if (!isRefreshing) setLoading(true);
      setError('');

      const [productsResponse, categoriesResponse] = await Promise.all([
        api.getProducts(searchQuery, activeCategory !== 'All' ? activeCategory : undefined),
        api.getCategories(),
      ]);

      setProducts(productsResponse.products);
      setCategories(categoriesResponse.categories);
    } catch (err: any) {
      console.error('Error fetching data:', err);
      setError(err.message || 'Failed to load data');
      Alert.alert('Error', err.message || 'Failed to load products and categories');
    } finally {
      setLoading(false);
      if (isRefreshing) setRefreshing(false);
    }
  };

  // Auto-load products when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  // Refetch when category or search changes
  useEffect(() => {
    if (!loading) {
      fetchData();
    }
  }, [activeCategory]);

  // Handle new product from AddProductScreen or refresh from EditProductScreen
  useEffect(() => {
    if (route.params?.newProduct) {
      fetchData(); // Refresh the list
      navigation.setParams({ newProduct: undefined });
    }
    if (route.params?.refresh) {
      fetchData(); // Refresh the list
      navigation.setParams({ refresh: undefined });
    }
  }, [route.params?.newProduct, route.params?.refresh]);

  // Handle pull-to-refresh
  const onRefresh = () => {
    setRefreshing(true);
    fetchData(true);
  };

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         product.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         product.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = activeCategory === 'All' || product.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const getStockStatus = (stock: number) => {
    if (stock === 0) return { icon: XCircle, color: '#EF4444', bg: '#FEE2E2' };
    if (stock <= 10) return { icon: AlertTriangle, color: '#F59E0B', bg: '#FEF3C7' };
    return { icon: CheckCircle, color: '#10B981', bg: '#D1FAE5' };
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Products</Text>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading products...</Text>
        </View>
      ) : (
        <ScrollView 
          style={styles.content} 
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={['#3B82F6']}
              tintColor="#3B82F6"
            />
          }
        >
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Search size={20} color="#64748B" strokeWidth={2.5} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by name, SKU, or category..."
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

          {/* Category Filters */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.categoriesContainer}
            contentContainerStyle={styles.categoriesContent}
          >
            <Pressable
              onPress={() => setActiveCategory('All')}
              style={({ pressed }) => [
                styles.categoryChip,
                activeCategory === 'All' && styles.categoryChipActive,
                pressed && styles.categoryChipPressed
              ]}
            >
              <Text style={[
                styles.categoryChipText,
                activeCategory === 'All' && styles.categoryChipTextActive
              ]}>
                All
              </Text>
            </Pressable>
            {categories.map(cat => (
              <Pressable
                key={cat.id || cat._id}
                onPress={() => setActiveCategory(cat.name)}
                style={({ pressed }) => [
                  styles.categoryChip,
                  activeCategory === cat.name && styles.categoryChipActive,
                  pressed && styles.categoryChipPressed
                ]}
              >
                <Text style={[
                  styles.categoryChipText,
                  activeCategory === cat.name && styles.categoryChipTextActive
                ]}>
                  {cat.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Products List */}
          <View style={styles.productsList}>
            {filteredProducts.length === 0 ? (
              <View style={styles.emptyState}>
                <Package size={64} color="#CBD5E1" strokeWidth={1.5} />
                <Text style={styles.emptyStateText}>
                  {searchQuery || activeCategory !== 'All' 
                    ? 'No products found' 
                    : 'No products available'}
                </Text>
                <Text style={styles.emptyStateSubtext}>
                  {searchQuery || activeCategory !== 'All'
                    ? 'Try adjusting your search or filter'
                    : 'Add your first product to get started'}
                </Text>
              </View>
            ) : (
              filteredProducts.map(product => {
                const IconComponent = getCategoryIcon(product.category);
                const stockStatus = getStockStatus(product.stock);
                const StockIcon = stockStatus.icon;

                return (
                  <View key={product.id} style={styles.productCard}>
                    <View style={styles.productContent}>
                      {/* Icon */}
                      <View style={[styles.productIcon, { backgroundColor: '#EFF6FF' }]}>
                        <IconComponent size={28} color="#3B82F6" strokeWidth={1.5} />
                      </View>

                      {/* Product Info */}
                      <View style={styles.productInfo}>
                        <Text style={styles.productName}>{product.name}</Text>
                        <Text style={styles.productSku}>SKU: {product.sku}</Text>
                        <View style={styles.categoryBadge}>
                          <Package size={12} color="#64748B" strokeWidth={2.5} />
                          <Text style={styles.productCategory}>{product.category}</Text>
                        </View>
                        
                        <View style={styles.productFooter}>
                          <Text style={styles.productPrice}>₹{product.price.toFixed(2)}</Text>
                          <View style={styles.stockContainer}>
                            <BarChart3 size={12} color="#64748B" strokeWidth={2.5} />
                            <Text style={styles.stockText}>{product.stock} in stock</Text>
                            <StockIcon size={14} color={stockStatus.color} strokeWidth={2.5} />
                          </View>
                        </View>
                      </View>

                      {/* Edit Button */}
                      <Pressable 
                        style={styles.editButton}
                        onPress={() => navigation.navigate('EditProduct', { product })}
                      >
                        <Edit2 size={18} color="#3B82F6" strokeWidth={2} />
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      {/* Floating Add Button */}
      <Pressable 
        style={styles.floatingAddButton}
        onPress={() => navigation.navigate('AddProduct')}
      >
        <Plus size={28} color="#FFFFFF" strokeWidth={2.5} />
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
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  categoriesContent: {
    gap: 8,
    paddingRight: 16,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryChipActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  categoryChipPressed: {
    opacity: 0.7,
  },
  categoryChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
  },
  categoryCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  productsList: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 100,
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    ...SHADOWS.sm,
  },
  productContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  productIcon: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  productSku: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 6,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  productCategory: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  productFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  productPrice: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3B82F6',
  },
  stockContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stockText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  editButton: {
    padding: 8,
    marginLeft: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 16,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
  },
  floatingAddButton: {
    position: 'absolute',
    bottom: 120,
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
});

export default ProductsScreen;

