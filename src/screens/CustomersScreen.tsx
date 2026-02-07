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
import { Search, User, X, ArrowLeft } from 'lucide-react-native';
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

interface CustomersScreenProps {
  navigation: any;
}

const CustomersScreen: React.FC<CustomersScreenProps> = ({ navigation }) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchCustomers = async (isRefreshing = false) => {
    try {
      if (!isRefreshing) setLoading(true);
      const response = await api.getCustomers(searchQuery);
      setCustomers(response.customers);
    } catch (err: any) {
      console.error('Error fetching customers:', err);
      Alert.alert('Error', err.message || 'Failed to load customers');
    } finally {
      setLoading(false);
      if (isRefreshing) setRefreshing(false);
    }
  };

  // Auto-load customers when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchCustomers();
    }, [])
  );

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => {
        fetchCustomers();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [searchQuery]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCustomers(true);
  };

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.phone.includes(searchQuery) ||
    c.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <ArrowLeft size={24} color={COLORS.textPrimary} strokeWidth={2.5} />
          </Pressable>
          <Text style={styles.headerTitle}>Customers</Text>
        </View>
        <Text style={styles.headerSubtitle}>{customers.length} total customers</Text>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading customers...</Text>
        </View>
      ) : (
        <View style={styles.content}>
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Search size={18} color={COLORS.textSecondary} strokeWidth={2.5} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search customers..."
                placeholderTextColor={COLORS.textTertiary}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} style={styles.clearButton}>
                  <X size={18} color={COLORS.textTertiary} strokeWidth={2.5} />
                </Pressable>
              )}
            </View>
          </View>

          {/* Customer List */}
          <ScrollView
            style={styles.customerList}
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
            {filteredCustomers.length === 0 ? (
              <View style={styles.emptyListState}>
                <View style={styles.emptyListIcon}>
                  <User size={32} color={COLORS.textTertiary} strokeWidth={1.5} />
                </View>
                <Text style={styles.emptyListText}>
                  {searchQuery ? 'No customers found' : 'No customers yet'}
                </Text>
                <Text style={styles.emptyListSubtext}>
                  {searchQuery ? 'Try a different search term' : 'Customers will appear here'}
                </Text>
              </View>
            ) : (
              filteredCustomers.map(customer => (
                <Pressable
                  key={customer.id}
                  style={({ pressed }) => [
                    styles.customerItem,
                    pressed && styles.customerItemPressed
                  ]}
                  onPress={() => navigation.navigate('CustomerDetail', { customer })}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{getInitials(customer.name)}</Text>
                  </View>
                  <View style={styles.customerInfo}>
                    <Text style={styles.customerName}>{customer.name}</Text>
                    <Text style={styles.customerPhone}>
                      {customer.phone || 'No phone'}
                    </Text>
                  </View>
                  <View style={styles.arrowContainer}>
                    <Text style={styles.arrow}>›</Text>
                  </View>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      )}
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
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    ...SHADOWS.sm,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  backButton: {
    padding: SPACING.sm,
    marginRight: SPACING.sm,
    marginLeft: -SPACING.sm,
  },
  headerTitle: {
    fontSize: SIZES.font2xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: SPACING.md,
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  content: {
    flex: 1,
  },
  searchContainer: {
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBackground,
    borderRadius: SIZES.radiusMd,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  clearButton: {
    padding: SPACING.xs,
  },
  customerList: {
    flex: 1,
  },
  customerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  customerItemPressed: {
    backgroundColor: COLORS.inputBackground,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.primaryLight,
  },
  avatarText: {
    fontSize: SIZES.fontMd,
    fontWeight: '700',
    color: COLORS.primary,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: SIZES.fontMd,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  customerPhone: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
  },
  visitBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusSm + 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.sm,
  },
  visitBadgeText: {
    fontSize: SIZES.fontXs,
    fontWeight: '700',
    color: COLORS.textOnPrimary,
  },
  arrowContainer: {
    paddingLeft: SPACING.sm,
  },
  arrow: {
    fontSize: SIZES.font2xl,
    color: COLORS.textTertiary,
    fontWeight: '300',
  },
  emptyListState: {
    padding: SPACING.xxxl * 1.5,
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.xxxl,
  },
  emptyListIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyListText: {
    fontSize: SIZES.fontMd,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  emptyListSubtext: {
    fontSize: SIZES.fontBase,
    color: COLORS.textTertiary,
    textAlign: 'center',
  },
});

export default CustomersScreen;
