import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
} from 'react-native';
import { ArrowLeft, Monitor, Shirt, Coffee, Book, Package } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';

interface AddProductScreenProps {
  route: any;
  navigation: any;
}

const categories = [
  { id: 'electronics', name: 'Electronics', icon: Monitor, color: '#3B82F6', bg: '#EFF6FF' },
  { id: 'clothing', name: 'Clothing', icon: Shirt, color: '#8B5CF6', bg: '#F5F3FF' },
  { id: 'food', name: 'Food', icon: Coffee, color: '#10B981', bg: '#D1FAE5' },
  { id: 'books', name: 'Books', icon: Book, color: '#F59E0B', bg: '#FEF3C7' },
];

const AddProductScreen: React.FC<AddProductScreenProps> = ({ navigation }) => {
  const [productName, setProductName] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  const handleSave = () => {
    if (!productName || !sku || !price || !stock || !selectedCategory) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    const selectedCat = categories.find(c => c.id === selectedCategory);
    if (!selectedCat) return;

    const newProduct = {
      id: Date.now(), // Use timestamp as unique ID
      name: productName.trim(),
      sku: sku.trim().toUpperCase(),
      category: selectedCat.name,
      price: parseFloat(price),
      stock: parseInt(stock),
      iconColor: selectedCat.color,
      iconBg: selectedCat.bg,
    };

    // Navigate back and pass the new product
    navigation.navigate('ProductsMain', { newProduct });
  };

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
        <Text style={styles.headerTitle}>Add Product</Text>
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
          <View style={styles.categoryGrid}>
            {categories.map(cat => {
              const IconComponent = cat.icon;
              const isSelected = selectedCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  style={[
                    styles.categoryOption,
                    isSelected && styles.categoryOptionSelected,
                    { borderColor: isSelected ? cat.color : '#E2E8F0' }
                  ]}
                  onPress={() => setSelectedCategory(cat.id)}
                >
                  <View style={[styles.categoryIcon, { backgroundColor: cat.bg }]}>
                    <IconComponent size={24} color={cat.color} strokeWidth={2} />
                  </View>
                  <Text style={[
                    styles.categoryName,
                    isSelected && { color: cat.color, fontWeight: '700' }
                  ]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Price and Stock Row */}
        <View style={styles.row}>
          <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
            <Text style={styles.label}>Price ($)</Text>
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
          style={styles.saveButton}
          onPress={handleSave}
        >
          <Package size={20} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.saveButtonText}>Add Product</Text>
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
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  categoryOption: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  categoryOptionSelected: {
    borderWidth: 2,
  },
  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  categoryName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  row: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  saveButton: {
    backgroundColor: '#10B981',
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
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default AddProductScreen;
