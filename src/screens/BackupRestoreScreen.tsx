import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  Share,
  Platform,
} from 'react-native';
import { ArrowLeft, Download, Upload, Database, HardDrive, AlertCircle } from 'lucide-react-native';
import DocumentPicker from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import { SHADOWS, COLORS, SPACING, SIZES } from '../constants/theme';
import api from '../services/api';
import { productRepository } from '../repositories/ProductRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { orderRepository } from '../repositories/OrderRepository';
import { categoryRepository } from '../repositories/CategoryRepository';

interface BackupRestoreScreenProps {
  navigation: any;
}

const BackupRestoreScreen: React.FC<BackupRestoreScreenProps> = ({ navigation }) => {
  const [loading, setLoading] = useState(false);
  const [operation, setOperation] = useState<'export' | 'import' | null>(null);

  const handleExportBackup = async () => {
    setLoading(true);
    setOperation('export');
    try {
      // Fetch data from local SQLite database
      const products = await productRepository.getAll();
      const customers = await customerRepository.getAll();
      const orders = await orderRepository.getAll();
      const categories = await categoryRepository.getAll();
      
      // Create backup structure
      const backupData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        exportDate: new Date().toLocaleDateString('en-US', { 
          year: 'numeric', 
          month: 'long', 
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }),
        data: {
          products,
          customers,
          orders,
          categories,
        },
      };
      
      // Create filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `pos-backup-${timestamp}.json`;
      
      // Convert to JSON string
      const jsonString = JSON.stringify(backupData, null, 2);
      
      // Determine save path based on platform
      const savePath = Platform.OS === 'android' 
        ? `${RNFS.DownloadDirectoryPath}/${filename}`
        : `${RNFS.DocumentDirectoryPath}/${filename}`;
      
      // Save to device
      await RNFS.writeFile(savePath, jsonString, 'utf8');
      
      console.log('Backup saved to:', savePath);
      
      // For Android, try to share the file from Downloads folder
      if (Platform.OS === 'android') {
        try {
          await Share.share({
            url: `file://${savePath}`,
            title: 'POS Backup File',
            message: `Backup created on ${backupData.exportDate}\n\nProducts: ${products.length}\nCustomers: ${customers.length}\nOrders: ${orders.length}\nCategories: ${categories.length}`,
          });
        } catch (shareError) {
          console.log('Share error:', shareError);
        }
      } else {
        // iOS
        await Share.share({
          url: savePath,
          title: 'POS Backup File',
        });
      }
      
      Alert.alert(
        '✓ Backup Created Successfully',
        `File saved to: ${Platform.OS === 'android' ? 'Downloads' : 'Documents'}\n\nFilename: ${filename}\n\n📊 Data Summary:\nProducts: ${products.length}\nCustomers: ${customers.length}\nOrders: ${orders.length}\nCategories: ${categories.length}\n\nYou can now transfer this file to another device.`,
        [{ text: 'OK' }]
      );
    } catch (error: any) {
      console.error('Export error:', error);
      Alert.alert(
        'Export Failed', 
        `Unable to create backup file.\n\nError: ${error.message}\n\nPlease check storage permissions.`
      );
    } finally {
      setLoading(false);
      setOperation(null);
    }
  };

  const handleImportBackup = async (mode: 'merge' | 'replace') => {
    try {
      // Pick backup file
      const result = await DocumentPicker.pick({
        type: [DocumentPicker.types.allFiles],
        copyTo: 'cachesDirectory',
      });

      if (!result || result.length === 0) return;

      const file = result[0];
      
      // Use the copied file path for reliable reading
      const filePath = file.fileCopyUri || file.uri;
      
      console.log('Reading backup file from:', filePath);
      
      // Read file content
      let fileContent: string;
      try {
        fileContent = await RNFS.readFile(
          filePath.replace('file://', ''), 
          'utf8'
        );
      } catch (readError) {
        console.error('Read error:', readError);
        Alert.alert('Error', 'Could not read the backup file. Please try again.');
        return;
      }
      
      // Parse JSON
      let backupData: any;
      try {
        backupData = JSON.parse(fileContent);
      } catch (parseError) {
        console.error('Parse error:', parseError);
        Alert.alert('Error', 'Invalid backup file format. The file may be corrupted.');
        return;
      }

      // Validate backup data
      if (!backupData.data || !backupData.version) {
        Alert.alert('Error', 'Invalid backup file format. Missing required data structure.');
        return;
      }

      const { products = [], customers = [], orders = [], categories = [] } = backupData.data;
      const backupDate = backupData.exportDate || new Date(backupData.timestamp).toLocaleDateString();

      // Show backup info and confirm import
      Alert.alert(
        'Confirm Import',
        `${mode === 'replace' ? '⚠️ REPLACE MODE' : '📥 MERGE MODE'}\n\nBackup Date: ${backupDate}\n\nData to import:\n• Products: ${products.length}\n• Customers: ${customers.length}\n• Orders: ${orders.length}\n• Categories: ${categories.length}\n\n${
          mode === 'replace' 
            ? 'This will DELETE all existing data and replace it with the backup. This cannot be undone!' 
            : 'This will add/update data from the backup. Existing items may be updated.'
        }\n\nContinue?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: mode === 'replace' ? 'Replace All' : 'Merge',
            style: mode === 'replace' ? 'destructive' : 'default',
            onPress: async () => {
              setLoading(true);
              setOperation('import');
              try {
                // Clear existing data if replace mode
                if (mode === 'replace') {
                  Alert.alert('Please Wait', 'Clearing existing data...');
                  
                  const existingProducts = await productRepository.getAll();
                  const existingCustomers = await customerRepository.getAll();
                  const existingOrders = await orderRepository.getAll();
                  const existingCategories = await categoryRepository.getAll();
                  
                  for (const product of existingProducts) {
                    if (product.id) await productRepository.delete(product.id);
                  }
                  for (const customer of existingCustomers) {
                    if (customer.id) await customerRepository.delete(customer.id);
                  }
                  for (const order of existingOrders) {
                    if (order.id) await orderRepository.delete(order.id);
                  }
                  for (const category of existingCategories) {
                    if (category.id) await categoryRepository.delete(category.id);
                  }
                }
                
                // Import data
                let importedCounts = {
                  products: 0,
                  customers: 0,
                  orders: 0,
                  categories: 0,
                };
                
                let errors = 0;
                
                // Import categories first (products depend on them)
                for (const category of categories) {
                  try {
                    await categoryRepository.create(category);
                    importedCounts.categories++;
                  } catch (error) {
                    console.log('Error importing category:', error);
                    errors++;
                  }
                }
                
                // Import customers
                for (const customer of customers) {
                  try {
                    await customerRepository.create(customer);
                    importedCounts.customers++;
                  } catch (error) {
                    console.log('Error importing customer:', error);
                    errors++;
                  }
                }
                
                // Import products
                for (const product of products) {
                  try {
                    await productRepository.create(product);
                    importedCounts.products++;
                  } catch (error) {
                    console.log('Error importing product:', error);
                    errors++;
                  }
                }
                
                // Import orders
                for (const order of orders) {
                  try {
                    await orderRepository.create(order);
                    importedCounts.orders++;
                  } catch (error) {
                    console.log('Error importing order:', error);
                    errors++;
                  }
                }
                
                let message = `✓ Import completed successfully!\n\n📊 Imported:\n`;
                message += `• Products: ${importedCounts.products}\n`;
                message += `• Customers: ${importedCounts.customers}\n`;
                message += `• Orders: ${importedCounts.orders}\n`;
                message += `• Categories: ${importedCounts.categories}`;
                
                if (errors > 0) {
                  message += `\n\n⚠️ ${errors} item(s) could not be imported (possibly duplicates)`;
                }
                
                Alert.alert('Import Complete', message, [
                  {
                    text: 'OK',
                    onPress: () => navigation.goBack(),
                  },
                ]);
              } catch (error: any) {
                console.error('Import error:', error);
                Alert.alert('Import Failed', `Unable to import backup.\n\nError: ${error.message}`);
              } finally {
                setLoading(false);
                setOperation(null);
              }
            },
          },
        ]
      );
    } catch (error: any) {
      if (DocumentPicker.isCancel(error)) {
        // User cancelled
        return;
      }
      console.error('Import error:', error);
      Alert.alert('Error', `Failed to select backup file.\n\nError: ${error.message}`);
    }
  };

  const showImportOptions = () => {
    Alert.alert(
      'Import Mode',
      'Choose how to import the backup data:',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          onPress: () => handleImportBackup('merge'),
        },
        {
          text: 'Replace All',
          style: 'destructive',
          onPress: () => handleImportBackup('replace'),
        },
      ]
    );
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
          <ArrowLeft size={24} color={COLORS.text} strokeWidth={2.5} />
        </Pressable>
        <Text style={styles.headerTitle}>Backup & Restore</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Info Card */}
        <View style={styles.infoCard}>
          <AlertCircle size={24} color={COLORS.primary} strokeWidth={2} />
          <Text style={styles.infoText}>
            Backup your data to transfer it to another device or create a safety copy. Restore from a previous backup to recover your data.
          </Text>
        </View>

        {/* Export Backup */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconContainer, { backgroundColor: COLORS.blueLight }]}>
              <Download size={24} color={COLORS.blue} strokeWidth={2} />
            </View>
            <View style={styles.cardHeaderText}>
              <Text style={styles.cardTitle}>Export Backup</Text>
              <Text style={styles.cardSubtitle}>Create a backup file of all your data</Text>
            </View>
          </View>
          
          <View style={styles.featureList}>
            <View style={styles.featureItem}>
              <Database size={16} color={COLORS.textSecondary} strokeWidth={2} />
              <Text style={styles.featureText}>All products, orders, and customers</Text>
            </View>
            <View style={styles.featureItem}>
              <HardDrive size={16} color={COLORS.textSecondary} strokeWidth={2} />
              <Text style={styles.featureText}>Saved as JSON file</Text>
            </View>
          </View>

          <Pressable 
            style={[styles.actionButton, styles.exportButton, loading && operation === 'export' && styles.buttonDisabled]}
            onPress={handleExportBackup}
            disabled={loading}
          >
            {loading && operation === 'export' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Download size={20} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.buttonText}>Export Backup</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Import Backup */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconContainer, { backgroundColor: COLORS.greenLight }]}>
              <Upload size={24} color={COLORS.green} strokeWidth={2} />
            </View>
            <View style={styles.cardHeaderText}>
              <Text style={styles.cardTitle}>Import Backup</Text>
              <Text style={styles.cardSubtitle}>Restore data from a backup file</Text>
            </View>
          </View>
          
          <View style={styles.featureList}>
            <View style={styles.featureItem}>
              <Text style={styles.bulletPoint}>•</Text>
              <Text style={styles.featureText}><Text style={styles.bold}>Merge:</Text> Add backup data to existing</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.bulletPoint}>•</Text>
              <Text style={styles.featureText}><Text style={styles.bold}>Replace:</Text> Delete all and restore backup</Text>
            </View>
          </View>

          <Pressable 
            style={[styles.actionButton, styles.importButton, loading && operation === 'import' && styles.buttonDisabled]}
            onPress={showImportOptions}
            disabled={loading}
          >
            {loading && operation === 'import' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Upload size={20} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.buttonText}>Import Backup</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Warning */}
        <View style={styles.warningCard}>
          <Text style={styles.warningText}>
            ⚠️ <Text style={styles.bold}>Important:</Text> Always test your backup by importing it on another device to ensure it works correctly.
          </Text>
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
    padding: SPACING.sm,
  },
  headerTitle: {
    fontSize: SIZES.font2xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  content: {
    flex: 1,
    padding: SPACING.xl,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    padding: SPACING.lg,
    borderRadius: 12,
    marginBottom: SPACING.xl,
    alignItems: 'flex-start',
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textSecondary,
    marginLeft: SPACING.md,
    lineHeight: 20,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.xl,
    marginBottom: SPACING.xl,
    ...SHADOWS.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  cardTitle: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  featureList: {
    marginBottom: SPACING.lg,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  featureText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginLeft: SPACING.sm,
  },
  bulletPoint: {
    fontSize: 18,
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  bold: {
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: 14,
    borderRadius: 12,
    ...SHADOWS.sm,
  },
  exportButton: {
    backgroundColor: COLORS.blue,
  },
  importButton: {
    backgroundColor: COLORS.green,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  warningCard: {
    backgroundColor: '#FEF3C7',
    padding: SPACING.lg,
    borderRadius: 12,
    marginBottom: SPACING.xl,
  },
  warningText: {
    fontSize: 14,
    color: '#92400E',
    lineHeight: 20,
  },
});

export default BackupRestoreScreen;
