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
import RNPrint from 'react-native-print';
import { Search, ChevronDown, ChevronUp, Printer, Trash2, X } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import api from '../services/api';
import NetworkStatusIndicator from '../components/NetworkStatusIndicator';

interface OrderItem {
  name: string;
  qty: number;
  price: number;
}

interface Order {
  id: string;
  date: string;
  customer: string;
  total: number;
  subtotal: number;
  taxAmount: number;
  status: 'Paid' | 'Pending';
  items: OrderItem[];
}

type FilterStatus = 'All' | 'Paid' | 'Pending' | 'Cancelled';

const OrdersScreen: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<FilterStatus>('All');

  // Fetch orders from API
  const fetchOrders = async (isRefreshing = false) => {
    try {
      if (!isRefreshing) setLoading(true);
      const response = await api.getOrders();
      console.log('[OrdersScreen] Fetched orders count:', response.orders?.length || 0);
      setOrders(response.orders || []);
    } catch (err: any) {
      console.error('[OrdersScreen] Error fetching orders:', err);
      Alert.alert('Error', err.message || 'Failed to load orders');
      setOrders([]); // Set empty array on error
    } finally {
      setLoading(false);
      if (isRefreshing) setRefreshing(false);
    }
  };

  // Auto-load orders when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchOrders(true);
  };

  const handleDeleteOrder = async (invoiceNo: string) => {
    Alert.alert(
      'Delete Order',
      'Are you sure you want to delete this order?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.deleteOrder(invoiceNo);
              Alert.alert('Success', 'Order deleted successfully');
              fetchOrders();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to delete order');
            }
          }
        }
      ]
    );
  };

  const handlePrintOrder = async (order: Order) => {
    try {
      // Generate HTML content for the invoice
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #333;
            }
            .header {
              text-align: center;
              margin-bottom: 40px;
              border-bottom: 2px solid #3B82F6;
              padding-bottom: 20px;
            }
            .header h1 {
              color: #3B82F6;
              margin: 0;
              font-size: 32px;
            }
            .invoice-info {
              margin-bottom: 30px;
            }
            .invoice-info table {
              width: 100%;
            }
            .invoice-info td {
              padding: 8px 0;
            }
            .invoice-info .label {
              font-weight: bold;
              width: 150px;
              color: #666;
            }
            .status {
              display: inline-block;
              padding: 4px 12px;
              border-radius: 12px;
              font-size: 12px;
              font-weight: 600;
              background-color: ${order.status === 'Paid' ? '#D1FAE5' : '#FEF3C7'};
              color: ${order.status === 'Paid' ? '#10B981' : '#F59E0B'};
            }
            .items-table {
              width: 100%;
              border-collapse: collapse;
              margin: 30px 0;
            }
            .items-table th {
              background-color: #F1F5F9;
              padding: 12px;
              text-align: left;
              font-weight: 600;
              border-bottom: 2px solid #E2E8F0;
            }
            .items-table td {
              padding: 12px;
              border-bottom: 1px solid #E2E8F0;
            }
            .items-table .text-right {
              text-align: right;
            }
            .totals {
              margin-top: 20px;
              float: right;
              width: 300px;
            }
            .totals table {
              width: 100%;
            }
            .totals td {
              padding: 8px 0;
            }
            .totals .label {
              text-align: left;
              color: #666;
            }
            .totals .value {
              text-align: right;
              font-weight: 600;
            }
            .totals .total-row {
              border-top: 2px solid #E2E8F0;
              font-size: 18px;
              color: #3B82F6;
            }
            .footer {
              clear: both;
              margin-top: 60px;
              text-align: center;
              color: #999;
              font-size: 12px;
              padding-top: 20px;
              border-top: 1px solid #E2E8F0;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>INVOICE</h1>
            <p style="margin: 10px 0 0 0; color: #666;">Point of Sale System</p>
          </div>
          
          <div class="invoice-info">
            <table>
              <tr>
                <td class="label">Invoice Number:</td>
                <td>${order.id}</td>
              </tr>
              <tr>
                <td class="label">Date:</td>
                <td>${order.date}</td>
              </tr>
              <tr>
                <td class="label">Customer:</td>
                <td>${order.customer}</td>
              </tr>
              <tr>
                <td class="label">Status:</td>
                <td><span class="status">${order.status}</span></td>
              </tr>
            </table>
          </div>
          
          <table class="items-table">
            <thead>
              <tr>
                <th>Item</th>
                <th class="text-right">Quantity</th>
                <th class="text-right">Price</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              ${order.items.map(item => `
                <tr>
                  <td>${item.name}</td>
                  <td class="text-right">${item.qty}</td>
                  <td class="text-right">₹${item.price.toFixed(2)}</td>
                  <td class="text-right">₹${(item.qty * item.price).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          
          <div class="totals">
            <table>
              <tr>
                <td class="label">Subtotal:</td>
                <td class="value">₹${order.subtotal.toFixed(2)}</td>
              </tr>
              <tr>
                <td class="label">Tax:</td>
                <td class="value">₹${order.taxAmount.toFixed(2)}</td>
              </tr>
              <tr class="total-row">
                <td class="label">Total:</td>
                <td class="value">₹${order.total.toFixed(2)}</td>
              </tr>
            </table>
          </div>
          
          <div class="footer">
            <p>Thank you for your business!</p>
            <p>Generated on ${new Date().toLocaleString()}</p>
          </div>
        </body>
        </html>
      `;

      // Print or save as PDF
      await RNPrint.print({
        html: htmlContent,
      });

    } catch (error: any) {
      console.error('Error printing order:', error);
      Alert.alert('Error', error.message || 'Failed to print order');
    }
  };

  const toggleRow = (id: string) => {
    setExpandedRow(expandedRow === id ? null : id);
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'Paid':
        return { bg: '#D1FAE5', text: '#10B981' };
      case 'Pending':
        return { bg: '#FEF3C7', text: '#F59E0B' };
      case 'Cancelled':
        return { bg: '#FEE2E2', text: '#EF4444' };
      default:
        return { bg: '#F1F5F9', text: '#64748B' };
    }
  };

  const filteredOrders = orders.filter(order => {
    const matchesSearch = order.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         order.customer.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = activeFilter === 'All' || order.status === activeFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Orders</Text>
        <NetworkStatusIndicator />
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading orders...</Text>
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
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Search size={20} color="#64748B" strokeWidth={2.5} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search orders..."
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
            style={styles.filtersContainer}
            contentContainerStyle={styles.filtersContent}
          >
            {(['All', 'Paid', 'Pending', 'Cancelled'] as FilterStatus[]).map(filter => (
              <Pressable
                key={filter}
                onPress={() => setActiveFilter(filter)}
                style={({ pressed }) => [
                  styles.filterTab,
                  activeFilter === filter && styles.filterTabActive,
                  pressed && styles.filterTabPressed
                ]}
              >
                <Text style={[
                  styles.filterTabText,
                  activeFilter === filter && styles.filterTabTextActive
                ]}>
                  {filter}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.ordersList}>
            {filteredOrders.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateIcon}>📦</Text>
                <Text style={styles.emptyStateTitle}>
                  {searchQuery || activeFilter !== 'All' ? 'No orders found' : 'No orders yet'}
                </Text>
                <Text style={styles.emptyStateText}>
                  {searchQuery || activeFilter !== 'All' 
                    ? 'Try adjusting your search or filters'
                    : 'Orders will appear here once you make a sale'}
                </Text>
              </View>
            ) : (
              filteredOrders.map(order => {
                const isExpanded = expandedRow === order.id;
                const statusStyle = getStatusStyle(order.status);
                
                return (
                  <View key={order.id} style={styles.orderCard}>
                  <Pressable
                    onPress={() => toggleRow(order.id)}
                    style={styles.orderHeader}
                  >
                    <View style={styles.orderHeaderLeft}>
                      <View style={styles.orderTitleRow}>
                        <Text style={styles.orderId}>{order.id}</Text>
                        <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                          <Text style={[styles.statusText, { color: statusStyle.text }]}>
                            {order.status.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.customerName}>{order.customer}</Text>
                      <Text style={styles.orderDate}>{order.date}</Text>
                    </View>
                    
                    <View style={styles.orderHeaderRight}>
                      <Text style={styles.orderTotal}>₹{order.total.toFixed(2)}</Text>
                      {isExpanded ? (
                        <ChevronUp size={20} color="#94A3B8" strokeWidth={2.5} />
                      ) : (
                        <ChevronDown size={20} color="#94A3B8" strokeWidth={2.5} />
                      )}
                    </View>
                  </Pressable>

                  {isExpanded && (
                    <View style={styles.orderDetails}>
                      <View style={styles.divider} />
                      
                      <Text style={styles.orderItemsTitle}>Order Items</Text>
                      
                      {order.items.map((item, index) => (
                        <View key={`${item.name}-${item.qty}-${index}`} style={styles.orderItem}>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <View style={styles.itemRight}>
                            <Text style={styles.itemQty}>x{item.qty}</Text>
                            <Text style={styles.itemPrice}>₹{item.price.toFixed(2)}</Text>
                          </View>
                        </View>
                      ))}
                      
                      <View style={styles.orderActions}>
                        <Pressable 
                          style={styles.actionButton}
                          onPress={() => handlePrintOrder(order)}
                        >
                          <Printer size={16} color="#3B82F6" strokeWidth={2.5} />
                          <Text style={styles.actionButtonTextPrimary}>Print</Text>
                        </Pressable>
                        
                        <Pressable 
                          style={styles.actionButton}
                          onPress={() => handleDeleteOrder(order.id)}
                        >
                          <Trash2 size={16} color="#EF4444" strokeWidth={2.5} />
                          <Text style={styles.actionButtonTextDanger}>Delete</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              );
            }))}
          </View>
        </ScrollView>
      )}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  filtersContainer: {
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  filtersContent: {
    gap: 12,
    paddingRight: 16,
  },
  filterTab: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterTabActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  filterTabPressed: {
    opacity: 0.7,
  },
  filterTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
  },
  ordersList: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 20,
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    ...SHADOWS.sm,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
  },
  orderHeaderLeft: {
    flex: 1,
  },
  orderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  orderId: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  customerName: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 4,
  },
  orderDate: {
    fontSize: 12,
    color: '#94A3B8',
  },
  orderHeaderRight: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  orderTotal: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 8,
  },
  orderDetails: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 16,
  },
  orderItemsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 12,
  },
  orderItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  itemName: {
    fontSize: 14,
    color: '#64748B',
    flex: 1,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  itemQty: {
    fontSize: 14,
    color: '#94A3B8',
    minWidth: 30,
    textAlign: 'right',
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
    minWidth: 70,
    textAlign: 'right',
  },
  orderActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  actionButtonTextPrimary: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3B82F6',
  },
  actionButtonTextDanger: {
    fontSize: 14,
    fontWeight: '700',
    color: '#EF4444',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 32,
  },
  emptyStateIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default OrdersScreen;

