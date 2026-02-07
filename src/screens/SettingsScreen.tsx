import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Save, Building } from 'lucide-react-native';
import { COLORS, SPACING, SIZES, SHADOWS } from '../constants/theme';
import api from '../services/api';

interface Settings {
  storeName: string;
  address: string;
  phone: string;
  email: string;
  taxRate: string;
  currency: string;
  receiptFooter: string;
}

const SettingsScreen: React.FC = () => {
  const [settings, setSettings] = useState<Settings>({
    storeName: '',
    address: '',
    phone: '',
    email: '',
    taxRate: '',
    currency: 'INR',
    receiptFooter: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const response = await api.getSettings();
      if (response.settings) {
        setSettings({
          storeName: response.settings.storeName || '',
          address: response.settings.address || '',
          phone: response.settings.phone || '',
          email: response.settings.email || '',
          taxRate: response.settings.taxRate?.toString() || '18',
          currency: response.settings.currency || 'INR',
          receiptFooter: response.settings.receiptFooter || '',
        });
      }
    } catch (err: any) {
      console.error('Error fetching settings:', err);
      Alert.alert('Error', 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: keyof Settings, value: string) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const settingsData = {
        storeName: settings.storeName,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        taxRate: parseFloat(settings.taxRate) || 18,
        currency: settings.currency,
        receiptFooter: settings.receiptFooter,
      };

      await api.updateSettings(settingsData);
      Alert.alert('Success', 'Settings saved successfully!');
    } catch (err: any) {
      console.error('Error saving settings:', err);
      Alert.alert('Error', err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading settings...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>System Settings</Text>
            <Pressable 
              style={[styles.saveButton, saving && styles.saveButtonDisabled]} 
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={COLORS.textOnPrimary} />
              ) : (
                <>
                  <Save size={18} color={COLORS.textOnPrimary} />
                  <Text style={styles.saveButtonText}>Save</Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Company Information */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Building size={20} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Company Information</Text>
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, styles.formGroupFull]}>
                <Text style={styles.formLabel}>Company Name</Text>
                <TextInput
                  style={styles.formInput}
                  value={settings.storeName}
                  onChangeText={(value) => handleChange('storeName', value)}
                  placeholder="Enter company name"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, styles.formGroupFull]}>
                <Text style={styles.formLabel}>Phone Number</Text>
                <TextInput
                  style={styles.formInput}
                  value={settings.phone}
                  onChangeText={(value) => handleChange('phone', value)}
                  keyboardType="phone-pad"
                  placeholder="+91 99999 88888"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, styles.formGroupFull]}>
                <Text style={styles.formLabel}>Email</Text>
                <TextInput
                  style={styles.formInput}
                  value={settings.email}
                  onChangeText={(value) => handleChange('email', value)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="contact@pos.com"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, styles.formGroupFull]}>
                <Text style={styles.formLabel}>Address</Text>
                <TextInput
                  style={styles.formInput}
                  value={settings.address}
                  onChangeText={(value) => handleChange('address', value)}
                  multiline
                  placeholder="123, Tech Plaza, Silicon Valley"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Financial & Tax */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Financial & Tax</Text>
            </View>
            
            <View style={styles.formRow}>
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Currency</Text>
                <View style={styles.pickerContainer}>
                  <Text style={styles.pickerText}>{settings.currency} (₹)</Text>
                </View>
              </View>
              
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Default Tax Rate (%)</Text>
                <TextInput
                  style={styles.formInput}
                  value={settings.taxRate}
                  onChangeText={(value) => handleChange('taxRate', value)}
                  keyboardType="numeric"
                  placeholder="18"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Invoice Terms */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Invoice Terms</Text>
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, styles.formGroupFull]}>
                <Text style={styles.formLabel}>Footer Text</Text>
                <TextInput
                  style={[styles.formInput, styles.textArea]}
                  value={settings.receiptFooter}
                  onChangeText={(value) => handleChange('receiptFooter', value)}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  placeholder="Thank you for your business!"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
          </View>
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
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  content: {
    flex: 1,
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    ...SHADOWS.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
    paddingBottom: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  cardTitle: {
    fontSize: SIZES.fontXl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: SIZES.radiusMd,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: COLORS.textOnPrimary,
    fontSize: SIZES.fontBase,
    fontWeight: '600',
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.lg,
  },
  formRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  formGroup: {
    flex: 1,
  },
  formGroupFull: {
    width: '100%',
  },
  formLabel: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  formInput: {
    backgroundColor: COLORS.inputBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusMd,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
  textArea: {
    height: 100,
    paddingTop: SPACING.md,
  },
  pickerContainer: {
    backgroundColor: COLORS.inputBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusMd,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
  },
  pickerText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
});

export default SettingsScreen;
