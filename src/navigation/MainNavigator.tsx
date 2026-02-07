import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { 
  LayoutDashboard, 
  ShoppingCart, 
  Package, 
  FileText,
  MoreHorizontal
} from 'lucide-react-native';

import DashboardScreen from '../screens/DashboardScreen';
import BillingScreen from '../screens/BillingScreen';
import OrdersScreen from '../screens/OrdersScreen';
import ProductsScreen from '../screens/ProductsScreen';
import MoreScreen from '../screens/MoreScreen';
import TransactionDetailsScreen from '../screens/TransactionDetailsScreen';
import CartScreen from '../screens/CartScreen';
import AddProductScreen from '../screens/AddProductScreen';
import EditProductScreen from '../screens/EditProductScreen';
import CustomersScreen from '../screens/CustomersScreen';
import CustomerDetailScreen from '../screens/CustomerDetailScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import BackupRestoreScreen from '../screens/BackupRestoreScreen';

import { COLORS, SIZES, SPACING } from '../constants/theme';

type RootTabParamList = {
  Dashboard: undefined;
  POS: undefined;
  Orders: undefined;
  Products: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();
const Stack = createStackNavigator();

interface MainNavigatorProps {
  onLogout: () => void;
}

const DashboardStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DashboardMain" component={DashboardScreen} />
      <Stack.Screen name="TransactionDetails" component={TransactionDetailsScreen} />
    </Stack.Navigator>
  );
};

const POSStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="POSMain" component={BillingScreen} />
      <Stack.Screen name="Cart" component={CartScreen} />
    </Stack.Navigator>
  );
};

const ProductsStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProductsMain" component={ProductsScreen} />
      <Stack.Screen name="AddProduct" component={AddProductScreen} />
      <Stack.Screen name="EditProduct" component={EditProductScreen} />
    </Stack.Navigator>
  );
};

const MoreStack = ({ onLogout }: { onLogout: () => void }) => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MoreMain">
        {(props) => <MoreScreen {...props} onLogout={onLogout} />}
      </Stack.Screen>
      <Stack.Screen name="Customers" component={CustomersScreen} />
      <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} />
      <Stack.Screen name="Reports" component={ReportsScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="BackupRestore" component={BackupRestoreScreen} />
    </Stack.Navigator>
  );
};

const MainNavigator: React.FC<MainNavigatorProps> = ({ onLogout }) => {
  return (
    <Tab.Navigator
      id="MainTabs"
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let IconComponent: any;

          switch (route.name) {
            case 'Dashboard':
              IconComponent = LayoutDashboard;
              break;
            case 'POS':
              IconComponent = ShoppingCart;
              break;
            case 'Orders':
              IconComponent = FileText;
              break;
            case 'Products':
              IconComponent = Package;
              break;
            case 'More':
              IconComponent = MoreHorizontal;
              break;
            default:
              IconComponent = LayoutDashboard;
          }

          return <IconComponent size={20} color={color} strokeWidth={2.5} />;
        },
        tabBarActiveTintColor: '#3B82F6',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2E8F0',
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        headerShown: false,
      })}
    >
      <Tab.Screen 
        name="Dashboard" 
        component={DashboardStack}
      />
      <Tab.Screen 
        name="POS" 
        component={POSStack}
      />
      <Tab.Screen 
        name="Orders" 
        component={OrdersScreen}
      />
      <Tab.Screen 
        name="Products" 
        component={ProductsStack}
      />
      <Tab.Screen 
        name="More"
        children={() => <MoreStack onLogout={onLogout} />}
      />
    </Tab.Navigator>
  );
};

export default MainNavigator;
