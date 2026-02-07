import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { ArrowLeft, Phone, Mail, MapPin, ShoppingBag, IndianRupee, Calendar, FileText, Package } from 'lucide-react-native';
import { SHADOWS, COLORS, SPACING, SIZES } from '../constants/theme';
import api from '../services/api';

interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  totalVisits: number;
  totalSpent: number;
  lastVisit: string;
}

interface OrderHistory {
  invoiceNo: string;
  date: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  status: string;
  itemsCount: number;
}

interface CustomerDetailScreenProps {
  route: any;
  navigation: any;
}

const CustomerDetailScreen: React.FC<CustomerDetailScreenProps> = ({ route, navigation }) => {
  const customer: Customer = route.params?.customer;
  const [orderHistory, setOrderHistory] = useState<OrderHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const fetchOrderHistory = async (customerId: string) => {
    try {
      setLoadingHistory(true);
      const response = await api.getCustomerHistory(customerId);
      setOrderHistory(response.orders || []);
    } catch (err: any) {
      console.error('Error fetching order history:', err);
      setOrderHistory([]);
    } finally {
      setLoadingHistory(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (customer) {
      fetchOrderHistory(customer.id);
    }
  }, [customer]);

  const onRefresh = () => {
    setRefreshing(true);
    if (customer) {
      fetchOrderHistory(customer.id);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'Never';
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - date.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) return 'Today';
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays} days ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
      
      return date.toLocaleDateString('en-IN', { 
        day: 'numeric', 
        month: 'short', 
        year: 'numeric' 
      });
    } catch {
      return 'Invalid date';
    }
  };

  const formatOrderDate = (dateString: string) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-IN', { 
        day: 'numeric', 
        month: 'short', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateString;
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (!customer) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>Customer Details</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>Customer not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color={COLORS.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Customer Details</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Profile Section */}
        <View style={styles.profileSection}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>{getInitials(customer.name)}</Text>
          </View>
          <Text style={styles.profileName}>{customer.name}</Text>
          
          <View style={styles.contactInfo}>
            {customer.phone ? (
              <View style={styles.contactItem}>
                <View style={styles.contactIcon}>
                  <Phone size={16} color={COLORS.primary} strokeWidth={2.5} />
                </View>
                <Text style={styles.contactText}>{customer.phone}</Text>
              </View>
            ) : null}
            {customer.email ? (
              <View style={styles.contactItem}>
                <View style={styles.contactIcon}>
                  <Mail size={16} color={COLORS.primary} strokeWidth={2.5} />
                </View>
                <Text style={styles.contactText}>{customer.email}</Text>
              </View>
            ) : null}
            {customer.address ? (
              <View style={styles.contactItem}>
                <View style={styles.contactIcon}>
                  <MapPin size={16} color={COLORS.primary} strokeWidth={2.5} />
                </View>
                <Text style={styles.contactText}>{customer.address}</Text>
              </View>
            ) : null}
            {!customer.phone && !customer.email && !customer.address && (
              <Text style={styles.noContactInfo}>No contact information available</Text>
            )}
          </View>
        </View>

        {/* Stats Section */}
        <View style={styles.statsSection}>
          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: COLORS.primarySoft }]}>
              <ShoppingBag size={24} color={COLORS.primary} strokeWidth={2} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {customer.totalVisits || 0}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>
              Total Visits
            </Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: COLORS.successLight }]}>
              <IndianRupee size={24} color={COLORS.success} strokeWidth={2} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              ₹{(customer.totalSpent || 0).toLocaleString('en-IN')}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>
              Total Spent
            </Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: COLORS.warningLight }]}>
              <Calendar size={24} color={COLORS.warning} strokeWidth={2} />
            </View>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {formatDate(customer.lastVisit)}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>
              Last Visit
            </Text>
          </View>
        </View>

        {/* Order History Section */}
        <View style={styles.historySection}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <View style={styles.sectionIconContainer}>
                <FileText size={20} color={COLORS.primary} strokeWidth={2} />
              </View>
              <Text style={styles.sectionTitle}>Order History</Text>
            </View>
            {orderHistory.length > 0 && (
              <View style={styles.historyBadge}>
                <Text style={styles.historyBadgeText}>{orderHistory.length}</Text>
              </View>
            )}
          </View>

          {loadingHistory ? (
            <View style={styles.historyLoading}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.historyLoadingText}>Loading history...</Text>
            </View>
          ) : orderHistory.length === 0 ? (
            <View style={styles.emptyHistoryState}>
              <View style={styles.emptyHistoryIcon}>
                <FileText size={40} color={COLORS.textTertiary} strokeWidth={1.5} />
              </View>
              <Text style={styles.emptyHistoryText}>No orders yet</Text>
              <Text style={styles.emptyHistorySubtext}>Order history will appear here</Text>
            </View>
          ) : (
            <View style={styles.orderList}>
              {orderHistory.map((order, index) => (
                <Pressable 
                  key={order.invoiceNo || index} 
                  style={styles.orderCard}
                  onPress={() => navigation.navigate('TransactionDetails', {
                    transaction: {
                      invoiceNo: order.invoiceNo,
                      date: order.date,
                      total: order.total,
                    }
                  })}
                >
                  <View style={styles.orderHeader}>
                    <View style={styles.orderHeaderLeft}>
                      <Text style={styles.orderInvoice}>#{order.invoiceNo}</Text>
                      <View style={[
                        styles.orderStatusBadge,
                        order.status === 'PAID' ? styles.orderStatusPaid : styles.orderStatusPending
                      ]}>
                        <View style={styles.orderStatusDot} />
                        <Text style={styles.orderStatusText}>
                          {order.status === 'PAID' ? 'Paid' : order.status}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.orderTotal}>₹{(order.total || 0).toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.orderDetails}>
                    <View style={styles.orderDetailItem}>
                      <Calendar size={14} color={COLORS.textSecondary} strokeWidth={2} />
                      <Text style={styles.orderDetailText}>{formatOrderDate(order.date)}</Text>
                    </View>
                    <View style={styles.orderDetailItem}>
                      <Package size={14} color={COLORS.textSecondary} strokeWidth={2} />
                      <Text style={styles.orderDetailText}>
                        {order.itemsCount} {order.itemsCount === 1 ? 'item' : 'items'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.orderBreakdown}>
                    <View style={styles.orderBreakdownRow}>
                      <Text style={styles.orderBreakdownLabel}>Subtotal:</Text>
                      <Text style={styles.orderBreakdownValue}>₹{(order.subtotal || 0).toLocaleString('en-IN')}</Text>
                    </View>
                    {order.taxAmount > 0 && (
                      <View style={styles.orderBreakdownRow}>
                        <Text style={styles.orderBreakdownLabel}>Tax:</Text>
                        <Text style={styles.orderBreakdownValue}>₹{(order.taxAmount || 0).toLocaleString('en-IN')}</Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    ...SHADOWS.sm,
  },
  backButton: {
    padding: SPACING.xs,
  },
  headerTitle: {
    fontSize: SIZES.fontXl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  profileSection: {
    padding: SPACING.xxl,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  profileAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
    borderWidth: 4,
    borderColor: COLORS.primaryLight,
    ...SHADOWS.md,
  },
  profileAvatarText: {
    fontSize: SIZES.font2xl,
    fontWeight: '700',
    color: COLORS.textOnPrimary,
  },
  profileName: {
    fontSize: SIZES.font2xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xl,
    textAlign: 'center',
    includeFontPadding: false,
  },
  contactInfo: {
    width: '100%',
    gap: SPACING.md,
    alignItems: 'flex-start',
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    width: '100%',
  },
  contactIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactText: {
    flex: 1,
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  noContactInfo: {
    fontSize: SIZES.fontBase,
    color: COLORS.textTertiary,
    fontStyle: 'italic',
    width: '100%',
    textAlign: 'center',
  },
  statsSection: {
    flexDirection: 'row',
    padding: SPACING.lg,
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.inputBackground,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    minHeight: 140,
    ...SHADOWS.sm,
  },
  statIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  statValue: {
    fontSize: SIZES.fontXl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    width: '100%',
    includeFontPadding: false,
    textAlignVertical: 'center',
    paddingHorizontal: SPACING.xs,
  },
  statLabel: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontWeight: '500',
    width: '100%',
    includeFontPadding: false,
    paddingHorizontal: SPACING.xs,
  },
  historySection: {
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  historyBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusSm + 4,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    minWidth: 32,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.sm,
  },
  historyBadgeText: {
    fontSize: SIZES.fontSm,
    fontWeight: '700',
    color: COLORS.textOnPrimary,
  },
  historyLoading: {
    padding: SPACING.xxxl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  historyLoadingText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  emptyHistoryState: {
    padding: SPACING.xxxl * 1.5,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyHistoryIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHistoryText: {
    fontSize: SIZES.fontMd,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  emptyHistorySubtext: {
    fontSize: SIZES.fontBase,
    color: COLORS.textTertiary,
    textAlign: 'center',
  },
  orderList: {
    gap: SPACING.md,
  },
  orderCard: {
    backgroundColor: COLORS.inputBackground,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  orderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  orderHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  orderInvoice: {
    fontSize: SIZES.fontMd,
    fontWeight: '700',
    color: COLORS.textPrimary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  orderStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: SIZES.radiusSm,
    gap: SPACING.xs,
  },
  orderStatusPaid: {
    backgroundColor: COLORS.successLight,
  },
  orderStatusPending: {
    backgroundColor: COLORS.warningLight,
  },
  orderStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.textPrimary,
  },
  orderStatusText: {
    fontSize: SIZES.fontXs,
    fontWeight: '600',
    color: COLORS.textPrimary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  orderTotal: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.primary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  orderDetails: {
    flexDirection: 'row',
    gap: SPACING.lg,
    marginBottom: SPACING.md,
  },
  orderDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  orderDetailText: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  orderBreakdown: {
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: SPACING.xs + 2,
  },
  orderBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  orderBreakdownLabel: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  orderBreakdownValue: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textPrimary,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxxl,
  },
  emptyStateText: {
    fontSize: SIZES.fontLg,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});

export default CustomerDetailScreen;

