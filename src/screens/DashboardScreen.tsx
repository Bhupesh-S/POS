import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Pressable,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { LineChart } from 'react-native-chart-kit';
import { IndianRupee, ShoppingCart, Package, AlertTriangle, TrendingUp, TrendingDown, ChevronRight, ArrowUpRight, ArrowDownRight, AlertCircle, FileText, X, Calendar } from 'lucide-react-native';
import { COLORS, SPACING, SIZES, SHADOWS } from '../constants/theme';
import api from '../services/api';
import NetworkStatusIndicator from '../components/NetworkStatusIndicator';

const { width } = Dimensions.get('window');

type TimePeriod = 'today' | '7d' | '30d' | 'custom';

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: any;
  iconColor: string;
  iconBg: string;
  change: number;
  changeType: 'increase' | 'decrease';
}

const DashboardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [error, setError] = useState('');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('7d');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [customFromDate, setCustomFromDate] = useState('');
  const [customToDate, setCustomToDate] = useState('');
  const [tempFromDate, setTempFromDate] = useState('');
  const [tempToDate, setTempToDate] = useState('');

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      
      // For custom period, use sales report API with custom dates
      if (timePeriod === 'custom' && customFromDate && customToDate) {
        const fromDate = new Date(customFromDate);
        const toDate = new Date(customToDate);
        fromDate.setHours(0, 0, 0, 0);
        toDate.setHours(23, 59, 59, 999);
        
        const [salesReport, ordersData, products, lowStockData] = await Promise.all([
          api.getSalesReport(fromDate.toISOString(), toDate.toISOString()),
          api.getOrders(),
          api.getProducts(),
          api.getLowStock(10)
        ]);
        
        // Filter orders by custom date range
        const filteredOrders = ordersData.orders.filter((order: any) => {
          const orderDate = new Date(order.date);
          return orderDate >= fromDate && orderDate <= toDate;
        });
        
        // Build custom dashboard data
        const customData = {
          stats: {
            totalRevenue: salesReport.totalRevenue || 0,
            totalOrders: filteredOrders.length || 0,
            totalProducts: products.products.length || 0,
            lowStock: lowStockData.products.length || 0,
            taxCollected: salesReport.taxCollected || 0,
            profit: salesReport.profit || 0,
            revenueChange: 0,
            ordersChange: 0,
            productsChange: 0,
            lowStockChange: 0,
          },
          weeklySales: salesReport.series?.map((item: any) => {
            const date = new Date(item.date);
            const dayLabel = `${date.getDate()}/${date.getMonth() + 1}`;
            return { day: dayLabel, sales: item.total };
          }) || [],
          recentTransactions: filteredOrders
            .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 5)
            .map((o: any) => ({ invoiceNo: o.id, date: o.date, total: o.total })),
          topSelling: [],
        };
        
        setDashboardData(customData);
      } else {
        // Use regular dashboard API for today, 7d, 30d
        const data = await api.getDashboardAnalytics(timePeriod);
        setDashboardData(data);
      }
      
      setError('');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to load dashboard';
      setError(errorMessage);
      console.error('Dashboard error:', err);
      if (!dashboardData) {
        Alert.alert('Error', errorMessage);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchDashboard();
  }, []);

  useEffect(() => {
    if (dashboardData) {
      setRefreshing(true);
      fetchDashboard();
    }
  }, [timePeriod, customFromDate, customToDate]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboard();
  };

  const formatDateForInput = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const openDatePicker = () => {
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    setTempFromDate(customFromDate || formatDateForInput(defaultFrom));
    setTempToDate(customToDate || formatDateForInput(now));
    setShowDatePicker(true);
  };

  const applyCustomDateRange = () => {
    if (!tempFromDate || !tempToDate) {
      Alert.alert('Error', 'Please select both start and end dates');
      return;
    }

    const from = new Date(tempFromDate);
    const to = new Date(tempToDate);

    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      Alert.alert('Error', 'Invalid date format. Use YYYY-MM-DD');
      return;
    }

    if (from > to) {
      Alert.alert('Error', 'Start date must be before end date');
      return;
    }

    setCustomFromDate(tempFromDate);
    setCustomToDate(tempToDate);
    setShowDatePicker(false);
    setTimePeriod('custom');
  };

  const setQuickRange = (range: 'today' | 'week' | 'month' | 'year') => {
    const now = new Date();
    const end = new Date(now);
    let start = new Date(now);

    switch (range) {
      case 'today':
        start.setHours(0, 0, 0, 0);
        break;
      case 'week':
        start.setDate(now.getDate() - 7);
        break;
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1);
        break;
    }

    setTempFromDate(formatDateForInput(start));
    setTempToDate(formatDateForInput(end));
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  if (error && !dashboardData) {
    return (
      <View style={styles.centerContainer}>
        <AlertCircle size={48} color={COLORS.error} />
        <Text style={styles.errorText}>{error}</Text>
        <Text style={styles.errorSubtext}>Pull down to retry</Text>
      </View>
    );
  }

  const stats = dashboardData?.stats || {};
  const getComparisonText = () => {
    switch (timePeriod) {
      case 'today':
        return 'vs yesterday';
      case '7d':
        return 'vs last 7 days';
      case '30d':
        return 'vs last 30 days';
      default:
        return 'vs previous period';
    }
  };

  const comparisonText = getComparisonText();

  const statsArray = [
    {
      title: 'Total Sales',
      value: `₹${(stats.totalRevenue || 0).toLocaleString('en-IN')}`,
      subtitle: comparisonText,
      icon: IndianRupee,
      iconColor: '#3B82F6',
      iconBg: '#EFF6FF',
      change: stats.revenueChange || 0,
      changeType: (stats.revenueChange || 0) >= 0 ? 'increase' as const : 'decrease' as const,
    },
    {
      title: 'Orders',
      value: (stats.totalOrders || 0).toString(),
      subtitle: comparisonText,
      icon: ShoppingCart,
      iconColor: '#10B981',
      iconBg: '#D1FAE5',
      change: stats.ordersChange || 0,
      changeType: (stats.ordersChange || 0) >= 0 ? 'increase' as const : 'decrease' as const,
    },
    {
      title: 'Products',
      value: (stats.totalProducts || 0).toString(),
      subtitle: 'active',
      icon: Package,
      iconColor: '#F59E0B',
      iconBg: '#FEF3C7',
      change: 0,
      changeType: 'increase' as const,
    },
    {
      title: 'Low Stock',
      value: (stats.lowStock || 0).toString(),
      subtitle: 'items',
      icon: AlertTriangle,
      iconColor: '#EF4444',
      iconBg: '#FEE2E2',
      change: stats.lowStockChange || 0,
      changeType: (stats.lowStockChange || 0) >= 0 ? 'decrease' as const : 'increase' as const,
    },
  ];

  const recentTransactions = dashboardData?.recentTransactions?.slice(0, 5) || [];
  const topSelling = dashboardData?.topSelling || [];

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} mins ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)} hours ago`;
    return date.toLocaleDateString();
  };

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[COLORS.primary]}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.dashboardTitle}>Dashboard</Text>
        <NetworkStatusIndicator />
      </View>

      <View style={styles.content}>
        {/* Greeting Card */}
        <View style={styles.greetingCard}>
          <Text style={styles.greetingText}>{getGreeting()}, Bhupesh</Text>
          
          {/* Time Period Tabs */}
          <View style={styles.timePeriodContainer}>
            <Pressable
              style={[styles.timePeriodTab, timePeriod === 'today' && styles.timePeriodTabActive]}
              onPress={() => setTimePeriod('today')}
            >
              <Text style={[styles.timePeriodText, timePeriod === 'today' && styles.timePeriodTextActive]}>
                Today
              </Text>
            </Pressable>
            <Pressable
              style={[styles.timePeriodTab, timePeriod === '7d' && styles.timePeriodTabActive]}
              onPress={() => setTimePeriod('7d')}
            >
              <Text style={[styles.timePeriodText, timePeriod === '7d' && styles.timePeriodTextActive]}>
                7D
              </Text>
            </Pressable>
            <Pressable
              style={[styles.timePeriodTab, timePeriod === '30d' && styles.timePeriodTabActive]}
              onPress={() => setTimePeriod('30d')}
            >
              <Text style={[styles.timePeriodText, timePeriod === '30d' && styles.timePeriodTextActive]}>
                30D
              </Text>
            </Pressable>
            <Pressable
              style={[styles.timePeriodTab, timePeriod === 'custom' && styles.timePeriodTabActive]}
              onPress={() => openDatePicker()}
            >
              <Text style={[styles.timePeriodText, timePeriod === 'custom' && styles.timePeriodTextActive]}>
                Custom
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          {statsArray.map((stat, index) => (
            <StatCard key={`stat-${stat.title}-${index}`} {...stat} />
          ))}
        </View>

        {/* Weekly Sales Trends */}
        {dashboardData?.weeklySales && dashboardData.weeklySales.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Weekly Sales Trends</Text>
            <LineChart
              data={{
                labels: dashboardData.weeklySales.map((item: any) => item.day || ''),
                datasets: [
                  {
                    data: dashboardData.weeklySales.map((item: any) => item.sales || 0),
                  },
                ],
              }}
              width={width - 64}
              height={180}
              chartConfig={{
                backgroundColor: '#F5F7FF',
                backgroundGradientFrom: '#F5F7FF',
                backgroundGradientTo: '#F5F7FF',
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(59, 130, 246, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(139, 146, 168, ${opacity})`,
                style: {
                  borderRadius: 12,
                },
                propsForDots: {
                  r: '5',
                  strokeWidth: '2',
                  stroke: '#3B82F6',
                  fill: '#FFFFFF',
                },
                propsForBackgroundLines: {
                  strokeDasharray: '',
                  stroke: '#E5E7EB',
                  strokeWidth: 1,
                },
              }}
              bezier
              style={{
                borderRadius: 12,
              }}
              withVerticalLabels={true}
              withHorizontalLabels={true}
              withInnerLines={true}
              withOuterLines={false}
              withVerticalLines={false}
              withHorizontalLines={true}
              fromZero={true}
              segments={4}
              formatYLabel={(value) => `$${(parseInt(value) / 1000).toFixed(0)}k`}
            />
          </View>
        )}

        {/* Recent Transactions */}
        {recentTransactions.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Recent Transactions</Text>
              <Pressable>
                <View style={styles.viewAllContainer}>
                  <Text style={styles.viewAll}>View All</Text>
                  <ChevronRight size={16} color={COLORS.primary} />
                </View>
              </Pressable>
            </View>

            <View style={styles.transactionsList}>
              {recentTransactions.map((transaction: any, index: number) => (
                <Pressable 
                  key={transaction.invoiceNo || `transaction-${index}`} 
                  style={({ pressed }) => [
                    styles.transactionItem,
                    pressed && styles.transactionItemPressed,
                  ]}
                  onPress={() => navigation.navigate('TransactionDetails', { transaction })}
                >
                  <View style={styles.transactionLeft}>
                    <View>
                      <Text style={styles.transactionId}>{transaction.invoiceNo}</Text>
                      <Text style={styles.transactionTime}>
                        {formatDate(transaction.date)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.transactionRight}>
                    <View style={styles.transactionAmountContainer}>
                      <Text style={styles.transactionAmount}>
                        ₹{transaction.total?.toLocaleString('en-IN') || '0'}
                      </Text>
                      <View style={styles.statusBadge}>
                        <Text style={styles.statusText}>Paid</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Top Selling Products */}
        {topSelling.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Top Selling Products</Text>
            <View style={styles.topSellingList}>
              {topSelling.map((product: any, index: number) => (
                <View key={`product-${product.name}-${index}`} style={styles.topSellingItem}>
                  <View style={styles.topSellingRank}>
                    <Text style={styles.topSellingRankText}>{index + 1}</Text>
                  </View>
                  <Text style={styles.topSellingName}>{product.name}</Text>
                  <Text style={styles.topSellingQty}>{product.qty} sold</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Tax Collected Info */}
        {stats.taxCollected > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.infoCardTitle}>Tax Collected</Text>
            <Text style={styles.infoCardValue}>
              ₹{stats.taxCollected.toLocaleString('en-IN')}
            </Text>
          </View>
        )}
      </View>

      {/* Date Picker Modal */}
      <Modal
        visible={showDatePicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Date Range</Text>
              <Pressable onPress={() => setShowDatePicker(false)}>
                <X size={24} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            {/* Quick Range Buttons */}
            <View style={styles.quickRangeContainer}>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('today')}>
                <Text style={styles.quickRangeText}>Today</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('week')}>
                <Text style={styles.quickRangeText}>Last 7 Days</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('month')}>
                <Text style={styles.quickRangeText}>This Month</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('year')}>
                <Text style={styles.quickRangeText}>This Year</Text>
              </Pressable>
            </View>

            {/* Date Inputs */}
            <View style={styles.dateInputsContainer}>
              <View style={styles.dateInputWrapper}>
                <Text style={styles.dateInputLabel}>From Date</Text>
                <TextInput
                  style={styles.dateInput}
                  value={tempFromDate}
                  onChangeText={setTempFromDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={COLORS.textTertiary}
                />
              </View>

              <View style={styles.dateInputWrapper}>
                <Text style={styles.dateInputLabel}>To Date</Text>
                <TextInput
                  style={styles.dateInput}
                  value={tempToDate}
                  onChangeText={setTempToDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={COLORS.textTertiary}
                />
              </View>
            </View>

            {/* Apply Button */}
            <Pressable style={styles.applyButton} onPress={applyCustomDateRange}>
              <Text style={styles.applyButtonText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  iconColor,
  iconBg,
  change,
  changeType,
}) => {
  const ChangeIcon = changeType === 'increase' ? ArrowUpRight : ArrowDownRight;
  const changeColor = changeType === 'increase' ? COLORS.success : COLORS.error;
  
  return (
    <Pressable style={({ pressed }) => [
      styles.statCard,
      pressed && styles.statCardPressed,
    ]}>
      <View style={styles.statCardContent}>
        <View style={[styles.statIcon, { backgroundColor: iconBg }]}>
          <Icon size={24} color={iconColor} strokeWidth={2} />
        </View>
        
        <Text style={styles.statTitle}>{title}</Text>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statSubtitle}>{subtitle}</Text>
        
        <View style={[styles.changeContainer, { backgroundColor: changeType === 'increase' ? '#D1FAE5' : '#FEE2E2' }]}>
          <ChangeIcon size={12} color={changeColor} strokeWidth={3} />
          <Text style={[styles.changeText, { color: changeColor }]}>
            {Math.abs(change)}%
          </Text>
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FC',
  },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F5',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dashboardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    marginTop: SPACING.md,
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  errorText: {
    marginTop: SPACING.md,
    fontSize: SIZES.fontLg,
    color: COLORS.error,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorSubtext: {
    marginTop: SPACING.sm,
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  content: {
    padding: 16,
    gap: 12,
  },
  greetingCard: {
    backgroundColor: '#EBF0FF',
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  greetingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 12,
  },
  timePeriodContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  timePeriodTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  timePeriodTabActive: {
    backgroundColor: COLORS.primary,
  },
  timePeriodText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  timePeriodTextActive: {
    color: '#FFFFFF',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    width: (width - SPACING.lg * 2 - SPACING.md) / 2,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    ...SHADOWS.sm,
  },
  statCardPressed: {
    opacity: 0.9,
  },
  statCardContent: {
    padding: 16,
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statTitle: {
    fontSize: 12,
    color: '#8B92A8',
    fontWeight: '500',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 2,
  },
  statSubtitle: {
    fontSize: 10,
    color: '#8B92A8',
    marginBottom: 8,
  },
  changeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  changeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    ...SHADOWS.sm,
    marginBottom: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 16,
  },
  viewAll: {
    fontSize: 13,
    color: '#3B82F6',
    fontWeight: '600',
  },
  transactionsList: {
    gap: SPACING.md,
  },
  transactionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F5',
  },
  transactionItemPressed: {
    opacity: 0.7,
  },
  transactionLeft: {
    flex: 1,
  },
  transactionRight: {
    alignItems: 'flex-end',
  },
  transactionAmountContainer: {
    alignItems: 'flex-end',
    gap: SPACING.xs,
  },
  transactionId: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 4,
  },
  transactionTime: {
    fontSize: 11,
    color: '#8B92A8',
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1D2E',
  },
  statusBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  topSellingList: {
    gap: SPACING.sm,
  },
  topSellingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    borderRadius: SIZES.radiusMd,
    backgroundColor: COLORS.surfaceVariant,
    marginBottom: SPACING.xs,
  },
  topSellingRank: {
    width: 36,
    height: 36,
    borderRadius: SIZES.radiusFull,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topSellingRankText: {
    fontSize: SIZES.fontSm,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  topSellingName: {
    flex: 1,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  topSellingQty: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    fontWeight: '600',
    backgroundColor: COLORS.successLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: SIZES.radiusSm,
  },
  infoCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  infoCardTitle: {
    fontSize: SIZES.fontSm,
    color: COLORS.primary,
    fontWeight: '500',
    marginBottom: SPACING.xs,
  },
  infoCardValue: {
    fontSize: SIZES.font2xl,
    color: COLORS.primary,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.xl,
    width: '100%',
    maxWidth: 400,
    ...SHADOWS.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  modalTitle: {
    fontSize: SIZES.fontXl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  quickRangeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  quickRangeButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: SIZES.radiusMd,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickRangeText: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  dateInputsContainer: {
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  dateInputWrapper: {
    gap: SPACING.xs,
  },
  dateInputLabel: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dateInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusMd,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
  applyButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: SIZES.fontBase,
    fontWeight: '700',
    color: COLORS.textOnPrimary,
  },
});

export default DashboardScreen;

