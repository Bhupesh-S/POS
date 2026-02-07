import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Users, FileText, Settings, LogOut, BarChart3, Database } from 'lucide-react-native';
import { COLORS, SPACING, SIZES, SHADOWS } from '../constants/theme';

interface MoreScreenProps {
  navigation: any;
  onLogout?: () => void;
}

const MoreScreen: React.FC<MoreScreenProps> = ({ navigation, onLogout }) => {
  const menuItems = [
    { title: 'Customers', icon: Users, route: 'Customers', color: '#3B82F6' },
    { title: 'Reports', icon: BarChart3, route: 'Reports', color: '#8B5CF6' },
    { title: 'Backup & Restore', icon: Database, route: 'BackupRestore', color: '#10B981' },
    { title: 'Settings', icon: Settings, route: 'Settings', color: '#64748B' },
  ];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>More</Text>
        
        <View style={styles.menuGrid}>
          {menuItems.map((item, index) => (
            <Pressable
              key={index}
              style={({ pressed }) => [
                styles.menuItem,
                pressed && styles.menuItemPressed,
              ]}
              onPress={() => navigation.navigate(item.route)}
            >
              <View style={[styles.iconContainer, { backgroundColor: item.color + '15' }]}>
                <item.icon size={24} color={item.color} />
              </View>
              <Text style={styles.menuText}>{item.title}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.logoutButton,
            pressed && styles.logoutButtonPressed,
          ]}
          onPress={onLogout}
        >
          <LogOut size={20} color="#EF4444" />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FC',
  },
  content: {
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1A1D2E',
    marginBottom: 20,
  },
  menuGrid: {
    gap: 12,
  },
  menuItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    ...SHADOWS.sm,
  },
  menuItemPressed: {
    opacity: 0.7,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1D2E',
  },
  logoutButton: {
    marginTop: 32,
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutButtonPressed: {
    opacity: 0.7,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#EF4444',
  },
});

export default MoreScreen;
