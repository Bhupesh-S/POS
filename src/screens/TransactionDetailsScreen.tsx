import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { ArrowLeft, Calendar, IndianRupee, ShoppingBag, CheckCircle } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import api from '../services/api';

interface TransactionDetailsScreenProps {
  route: any;
  navigation: any;
}

const TransactionDetailsScreen: React.FC<TransactionDetailsScreenProps> = ({ route, navigation }) => {
  const { transaction } = route.params;
  const [orderDetails, setOrderDetails] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchOrderDetails = async () => {
      try {
        setLoading(true);
        const data = await api.getOrderByInvoice(transaction.invoiceNo);
        setOrderDetails(data); // API returns order directly, not wrapped
      } catch (err: any) {
        console.error('Error fetching order details:', err);
        Alert.alert('Error', err.message || 'Failed to load order details');
      } finally {
        setLoading(false);
      }
    };
    fetchOrderDetails();
  }, [transaction.invoiceNo]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const items = orderDetails?.items || [];
  const subtotal = orderDetails?.subtotal || 0;
  const tax = orderDetails?.taxAmount || 0;
  const total = orderDetails?.total || transaction.total || 0;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <ArrowLeft size={24} color="#1A1D2E" />
        </Pressable>
        <Text style={styles.headerTitle}>Transaction Details</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Transaction Info Card */}
        <View style={styles.card}>
          <View style={styles.invoiceHeader}>
            <Text style={styles.invoiceNumber}>{transaction.invoiceNo}</Text>
            <View style={styles.statusBadge}>
              <CheckCircle size={14} color="#10B981" />
              <Text style={styles.statusText}>Paid</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Calendar size={16} color="#8B92A8" />
              <Text style={styles.infoLabel}>Date</Text>
            </View>
            <Text style={styles.infoValue}>{formatDate(transaction.date)}</Text>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <IndianRupee size={16} color="#8B92A8" />
              <Text style={styles.infoLabel}>Total Amount</Text>
            </View>
            <Text style={styles.totalAmount}>₹{total.toFixed(2)}</Text>
          </View>
        </View>

        {/* Items */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <ShoppingBag size={20} color="#1A1D2E" />
            <Text style={styles.sectionTitle}>Items</Text>
          </View>

          {items.map((item, index) => (
            <View key={`item-${item.name}-${index}`} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemQuantity}>Qty: {item.qty}</Text>
              </View>
              <Text style={styles.itemPrice}>₹{(item.price * item.qty).toFixed(2)}</Text>
            </View>
          ))}

          <View style={styles.divider} />

          {/* Summary */}
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text style={styles.summaryValue}>₹{subtotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Tax (10%)</Text>
            <Text style={styles.summaryValue}>₹{tax.toFixed(2)}</Text>
          </View>
          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>₹{total.toFixed(2)}</Text>
          </View>
        </View>

        {/* Payment Method */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment Method</Text>
          <View style={styles.paymentMethod}>
            <View style={styles.paymentIcon}>
              <IndianRupee size={20} color="#3B82F6" />
            </View>
            <Text style={styles.paymentText}>Cash</Text>
          </View>
        </View>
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    ...SHADOWS.sm,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  invoiceNumber: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#10B981',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#8B92A8',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
  },
  totalAmount: {
    fontSize: 18,
    fontWeight: '700',
    color: '#10B981',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  itemQuantity: {
    fontSize: 12,
    color: '#8B92A8',
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  divider: {
    height: 1,
    backgroundColor: '#F0F1F5',
    marginVertical: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#8B92A8',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
  },
  totalRow: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F1F5',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#10B981',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 12,
  },
  paymentMethod: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paymentIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1D2E',
  },
});

export default TransactionDetailsScreen;
