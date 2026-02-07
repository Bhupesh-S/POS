import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { ArrowLeft, Plus, Minus, Trash2, User, X } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import api from '../services/api';

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  category: string;
}

interface CartScreenProps {
  route: any;
  navigation: any;
}

interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
}

const CartScreen: React.FC<CartScreenProps> = ({ route, navigation }) => {
  const { cartItems: initialCartItems = [] } = route.params || {};
  const [cartItems, setCartItems] = useState<CartItem[]>(initialCartItems);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCustomerSearch, setShowCustomerSearch] = useState<boolean>(false);
  const [taxRate, setTaxRate] = useState<number>(0.1);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const response = await api.getSettings();
      if (response.settings?.taxRate) {
        setTaxRate(response.settings.taxRate / 100);
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    }
  };

  const searchCustomers = async (query: string) => {
    if (!query) {
      setCustomers([]);
      return;
    }
    try {
      const response = await api.getCustomers(query);
      setCustomers(response.customers || []);
    } catch (err) {
      console.error('Error searching customers:', err);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      searchCustomers(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const updateQuantity = (id: string, delta: number) => {
    setCartItems(prev =>
      prev.map(item =>
        item.id === id
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item
      )
    );
  };

  const removeItem = (id: string) => {
    setCartItems(prev => prev.filter(item => item.id !== id));
  };

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const tax = subtotal * taxRate;
  const total = subtotal + tax;

  const handleCheckout = async () => {
    if (cartItems.length === 0) {
      Alert.alert('Empty Cart', 'Please add items to your cart');
      return;
    }

    if (!selectedCustomer) {
      Alert.alert('Select Customer', 'Please select a customer for this order');
      return;
    }

    try {
      setLoading(true);
      const orderData = {
        customer: selectedCustomer.name,
        customerId: selectedCustomer.id,
        items: cartItems.map(item => ({
          productId: item.id,
          name: item.name,
          qty: item.quantity,
          price: item.price,
        })),
        subtotal,
        taxAmount: tax,
        total,
        paymentMethod: 'Cash',
        status: 'Paid',
      };

      const response = await api.createOrder(orderData);
      
      // Clear cart after successful order
      setCartItems([]);
      
      Alert.alert(
        'Success',
        'Order created successfully!',
        [
          {
            text: 'View Details',
            onPress: () => {
              navigation.navigate('TransactionDetails', {
                transaction: {
                  invoiceNo: response.invoiceNo,
                  date: response.date || new Date().toISOString(),
                  total: response.total || total,
                }
              });
            }
          },
          {
            text: 'New Order',
            onPress: () => {
              navigation.navigate('Billing');
            }
          }
        ]
      );
    } catch (err: any) {
      console.error('Error creating order:', err);
      Alert.alert('Error', err.message || 'Failed to create order');
    } finally {
      setLoading(false);
    }
  };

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
        <Text style={styles.headerTitle}>Shopping Cart</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {cartItems.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Your cart is empty</Text>
            <Text style={styles.emptySubtext}>Add some products to get started</Text>
            <Pressable 
              style={styles.shopButton}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.shopButtonText}>Continue Shopping</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.itemsContainer}>
              {cartItems.map((item) => (
                <View key={item.id} style={styles.cartItem}>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemCategory}>{item.category}</Text>
                    <Text style={styles.itemPrice}>₹{item.price.toFixed(2)}</Text>
                  </View>
                  
                  <View style={styles.itemActions}>
                    <View style={styles.qtyControls}>
                      <Pressable
                        onPress={() => updateQuantity(item.id, -1)}
                        style={styles.qtyButton}
                      >
                        <Minus size={16} color="#1A1D2E" strokeWidth={2.5} />
                      </Pressable>
                      <Text style={styles.qtyText}>{item.quantity}</Text>
                      <Pressable
                        onPress={() => updateQuantity(item.id, 1)}
                        style={styles.qtyButton}
                      >
                        <Plus size={16} color="#1A1D2E" strokeWidth={2.5} />
                      </Pressable>
                    </View>
                    
                    <Pressable
                      onPress={() => removeItem(item.id)}
                      style={styles.deleteButton}
                    >
                      <Trash2 size={18} color="#EF4444" strokeWidth={2} />
                    </Pressable>
                  </View>
                  
                  <Text style={styles.itemTotal}>₹{(item.price * item.quantity).toFixed(2)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.customerCard}>
              <Text style={styles.customerTitle}>Customer</Text>
              {selectedCustomer ? (
                <View style={styles.selectedCustomer}>
                  <View style={styles.customerInfo}>
                    <Text style={styles.customerName}>{selectedCustomer.name}</Text>
                    <Text style={styles.customerPhone}>{selectedCustomer.phone}</Text>
                  </View>
                  <Pressable onPress={() => setSelectedCustomer(null)}>
                    <X size={20} color="#64748B" strokeWidth={2} />
                  </Pressable>
                </View>
              ) : (
                <Pressable 
                  style={styles.selectCustomerButton}
                  onPress={() => setShowCustomerSearch(true)}
                >
                  <User size={20} color="#3B82F6" strokeWidth={2} />
                  <Text style={styles.selectCustomerText}>Select Customer</Text>
                </Pressable>
              )}
            </View>

            {showCustomerSearch && !selectedCustomer && (
              <View style={styles.customerSearchCard}>
                <View style={styles.searchHeader}>
                  <Text style={styles.searchTitle}>Search Customer</Text>
                  <Pressable onPress={() => setShowCustomerSearch(false)}>
                    <X size={20} color="#64748B" strokeWidth={2} />
                  </Pressable>
                </View>
                <View style={styles.searchBar}>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search by name or phone..."
                    placeholderTextColor="#94A3B8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoFocus
                  />
                </View>
                <ScrollView style={styles.customerList} nestedScrollEnabled>
                  {customers.map(customer => (
                    <Pressable
                      key={customer.id}
                      style={styles.customerItem}
                      onPress={() => {
                        setSelectedCustomer(customer);
                        setShowCustomerSearch(false);
                        setSearchQuery('');
                      }}
                    >
                      <Text style={styles.customerItemName}>{customer.name}</Text>
                      <Text style={styles.customerItemPhone}>{customer.phone}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Order Summary</Text>
              
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal</Text>
                <Text style={styles.summaryValue}>₹{subtotal.toFixed(2)}</Text>
              </View>
              
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Tax ({(taxRate * 100).toFixed(0)}%)</Text>
                <Text style={styles.summaryValue}>₹{tax.toFixed(2)}</Text>
              </View>
              
              <View style={styles.divider} />
              
              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>₹{total.toFixed(2)}</Text>
              </View>
            </View>

            <Pressable 
              style={[styles.checkoutButton, loading && styles.checkoutButtonDisabled]}
              onPress={handleCheckout}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.checkoutButtonText}>Complete Order</Text>
              )}
            </Pressable>
          </>
        )}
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
    padding: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 24,
  },
  shopButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
    ...SHADOWS.md,
  },
  shopButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itemsContainer: {
    gap: 12,
    marginBottom: 20,
  },
  cartItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...SHADOWS.sm,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  itemCategory: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 6,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  itemActions: {
    alignItems: 'center',
    gap: 12,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 6,
  },
  qtyButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1D2E',
    minWidth: 24,
    textAlign: 'center',
  },
  deleteButton: {
    padding: 4,
  },
  itemTotal: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
    minWidth: 70,
    textAlign: 'right',
  },
  customerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...SHADOWS.sm,
  },
  customerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 12,
  },
  selectedCustomer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  customerPhone: {
    fontSize: 13,
    color: '#64748B',
  },
  selectCustomerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: '#F7F8FC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  selectCustomerText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#3B82F6',
  },
  customerSearchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    maxHeight: 300,
    ...SHADOWS.sm,
  },
  searchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  searchTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  searchBar: {
    backgroundColor: '#F7F8FC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  searchInput: {
    fontSize: 14,
    color: '#1A1D2E',
    fontWeight: '500',
  },
  customerList: {
    maxHeight: 180,
  },
  customerItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F5',
  },
  customerItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  customerItemPhone: {
    fontSize: 12,
    color: '#64748B',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    ...SHADOWS.sm,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#64748B',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 12,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#10B981',
  },
  checkoutButton: {
    backgroundColor: '#10B981',
    paddingVertical: 18,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 20,
    ...SHADOWS.lg,
  },
  checkoutButtonDisabled: {
    opacity: 0.6,
  },
  checkoutButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default CartScreen;
