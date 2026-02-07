import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { ArrowLeft, Monitor, Shirt, Coffee, Book, Package, Save, ChevronDown } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import api from '../services/api';

interface EditProductScreenProps {
  route: any;
  navigation: any;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  cost?: number;
  gstRateBps?: number;
  barcode?: string;
}

const categoryMap: { [key: string]: { id: string; icon: any; color: string; bg: string } } = {
  'Electronics': { id: 'electronics', icon: Monitor, color: '#3B82F6', bg: '#EFF6FF' },
  'Clothing': { id: 'clothing', icon: Shirt, color: '#8B5CF6', bg: '#F5F3FF' },
  'Food': { id: 'food', icon: Coffee, color: '#10B981', bg: '#D1FAE5' },
  'Books': { id: 'books', icon: Book, color: '#F59E0B', bg: '#FEF3C7' },
};

const categories = [
  { id: 'electronics', name: 'Electronics', icon: Monitor, color: '#3B82F6', bg: '#EFF6FF' },
  { id: 'clothing', name: 'Clothing', icon: Shirt, color: '#8B5CF6', bg: '#F5F3FF' },
  { id: 'food', name: 'Food', icon: Coffee, color: '#10B981', bg: '#D1FAE5' },
  { id: 'books', name: 'Books', icon: Book, color: '#F59E0B', bg: '#FEF3C7' },
];

const EditProductScreen: React.FC<EditProductScreenProps> = ({ route, navigation }) => {
  const product: Product = route.params?.product;
  
  const [productName, setProductName] = useState(product?.name || '');
  const [sku, setSku] = useState(product?.sku || '');
  const [price, setPrice] = useState(product?.price?.toString() || '');
  const [stock, setStock] = useState(product?.stock?.toString() || '');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(false);

  // Initialize category selection based on product category
  useEffect(() => {
    if (product?.category) {
      const categoryInfo = categoryMap[product.category];
      if (categoryInfo) {
        setSelectedCategory(categoryInfo.id);
      }
    }
  }, [product]);

  const handleSave = async () => {
    if (!productName || !sku || !price || !stock || !selectedCategory) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    const selectedCat = categories.find(c => c.id === selectedCategory);
    if (!selectedCat) {
      Alert.alert('Error', 'Please select a category');
      return;
    }

    const priceNum = parseFloat(price);
    const stockNum = parseInt(stock);

    if (isNaN(priceNum) || priceNum < 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }

    if (isNaN(stockNum) || stockNum < 0) {
      Alert.alert('Error', 'Please enter a valid stock quantity');
      return;
    }

    setLoading(true);
    try {
      const updateData = {
        name: productName.trim(),
        sku: sku.trim().toUpperCase(),
        category: selectedCat.name,
        price: priceNum,
        stock: stockNum,
        // Include optional fields if they exist
        ...(product.cost !== undefined && { cost: product.cost }),
        ...(product.gstRateBps !== undefined && { gstRateBps: product.gstRateBps }),
        ...(product.barcode && { barcode: product.barcode }),
      };

      await api.updateProduct(product.id, updateData);
      
      Alert.alert('Success', 'Product updated successfully', [
        {
          text: 'OK',
          onPress: () => {
            navigation.navigate('ProductsMain', { refresh: true });
          },
        },
      ]);
    } catch (error: any) {
      console.error('Error updating product:', error);
      Alert.alert('Error', error.message || 'Failed to update product');
    } finally {
      setLoading(false);
    }
  };

  if (!product) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.header}>
          <Pressable 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <ArrowLeft size={24} color="#1A1D2E" />
          </Pressable>
          <Text style={styles.headerTitle}>Edit Product</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Product not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <Pressable 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <ArrowLeft size={24} color="#1A1D2E" />
        </Pressable>
        <Text style={styles.headerTitle}>Edit Product</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Product Name */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Product Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter product name"
            placeholderTextColor="#94A3B8"
            value={productName}
            onChangeText={setProductName}
          />
        </View>

        {/* SKU */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>SKU</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., LAP-001"
            placeholderTextColor="#94A3B8"
            value={sku}
            onChangeText={setSku}
            autoCapitalize="characters"
          />
        </View>

        {/* Category */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Category</Text>
          <View style={styles.categoryDropdown}>
            {categories.map(cat => {
              const IconComponent = cat.icon;
              const isSelected = selectedCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  style={[
                    styles.categoryDropdownItem,
                    isSelected && styles.categoryDropdownItemSelected
                  ]}
                  onPress={() => setSelectedCategory(cat.id)}
                >
                  <View style={styles.categoryDropdownLeft}>
                    <View style={[styles.categoryIconSmall, { backgroundColor: cat.bg }]}>
                      <IconComponent size={20} color={cat.color} strokeWidth={2} />
                    </View>
                    <Text style={[
                      styles.categoryDropdownText,
                      isSelected && styles.categoryDropdownTextSelected
                    ]}>
                      {cat.name}
                    </Text>
                  </View>
                  {isSelected && (
                    <View style={[styles.selectedIndicator, { backgroundColor: cat.color }]} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Price and Stock Row */}
        <View style={styles.row}>
          <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
            <Text style={styles.label}>Price (₹)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
            />
          </View>

          <View style={[styles.formGroup, { flex: 1, marginLeft: 8 }]}>
            <Text style={styles.label}>Stock</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              placeholderTextColor="#94A3B8"
              value={stock}
              onChangeText={setStock}
              keyboardType="number-pad"
            />
          </View>
        </View>

        {/* Save Button */}
        <Pressable 
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Save size={20} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.saveButtonText}>Update Product</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F5',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  formGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: '#1A1D2E',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...SHADOWS.sm,
  },
  categoryDropdown: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    ...SHADOWS.sm,
  },
  categoryDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  categoryDropdownItemSelected: {
    backgroundColor: '#F8FAFC',
  },
  categoryDropdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryIconSmall: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  categoryDropdownText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#64748B',
  },
  categoryDropdownTextSelected: {
    color: '#1A1D2E',
    fontWeight: '600',
  },
  selectedIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  saveButton: {
    backgroundColor: '#3B82F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 12,
    marginBottom: 40,
    ...SHADOWS.lg,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: '#EF4444',
    fontWeight: '600',
  },
});

export default EditProductScreen;

