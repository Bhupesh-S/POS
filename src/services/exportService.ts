import database from './database';
import { productRepository } from '../repositories/ProductRepository';
import { categoryRepository } from '../repositories/CategoryRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { orderRepository } from '../repositories/OrderRepository';
import { settingsRepository } from '../repositories/SettingsRepository';
// @ts-ignore - RNFS types will be available after npm install
import RNFS from 'react-native-fs';
// @ts-ignore - CryptoJS types will be available after npm install
import CryptoJS from 'crypto-js';

const EXPORT_VERSION = '1.0';
const ENCRYPTION_KEY = 'POS_EXPORT_KEY_2024'; // In production, use secure key management

interface ExportData {
  version: string;
  timestamp: number;
  metadata: {
    productCount: number;
    categoryCount: number;
    customerCount: number;
    orderCount: number;
    settingsCount: number;
  };
  data: {
    products: any[];
    categories: any[];
    customers: any[];
    orders: any[];
    settings: any;
  };
}

/**
 * Export Service
 * Handles full database export to encrypted JSON file
 */
class ExportService {
  /**
   * Export entire database to JSON file
   */
  async exportDatabase(encrypt: boolean = true): Promise<{
    success: boolean;
    filePath?: string;
    error?: string;
  }> {
    try {
      console.log('[ExportService] Starting database export...');

      // 1. Gather all data
      const products = await productRepository.getAll();
      const categories = await categoryRepository.getAll();
      const customers = await customerRepository.getAll();
      const orders = await orderRepository.getAll();
      const settings = await settingsRepository.get();

      // 2. Create export data structure
      const exportData: ExportData = {
        version: EXPORT_VERSION,
        timestamp: Date.now(),
        metadata: {
          productCount: products.length,
          categoryCount: categories.length,
          customerCount: customers.length,
          orderCount: orders.length,
          settingsCount: settings ? 1 : 0,
        },
        data: {
          products,
          categories,
          customers,
          orders,
          settings: settings || {},
        },
      };

      console.log('[ExportService] Export metadata:', exportData.metadata);

      // 3. Convert to JSON
      let jsonData = JSON.stringify(exportData, null, 2);

      // 4. Encrypt if requested
      if (encrypt) {
        console.log('[ExportService] Encrypting export data...');
        jsonData = CryptoJS.AES.encrypt(jsonData, ENCRYPTION_KEY).toString();
      }

      // 5. Save to file
      const fileName = `pos_backup_${Date.now()}.${encrypt ? 'enc' : 'json'}`;
      const filePath = `${RNFS.DocumentDirectoryPath}/${fileName}`;

      await RNFS.writeFile(filePath, jsonData, 'utf8');

      console.log('[ExportService] Export successful:', filePath);

      return {
        success: true,
        filePath,
      };
    } catch (error: any) {
      console.error('[ExportService] Export failed:', error);
      return {
        success: false,
        error: error.message || 'Export failed',
      };
    }
  }

  /**
   * Export to specific file path
   */
  async exportToPath(
    filePath: string,
    encrypt: boolean = true
  ): Promise<{ success: boolean; error?: string }> {
    try {
      console.log('[ExportService] Exporting to:', filePath);

      // Gather all data
      const products = await productRepository.getAll();
      const categories = await categoryRepository.getAll();
      const customers = await customerRepository.getAll();
      const orders = await orderRepository.getAll();
      const settings = await settingsRepository.get();

      const exportData: ExportData = {
        version: EXPORT_VERSION,
        timestamp: Date.now(),
        metadata: {
          productCount: products.length,
          categoryCount: categories.length,
          customerCount: customers.length,
          orderCount: orders.length,
          settingsCount: settings ? 1 : 0,
        },
        data: {
          products,
          categories,
          customers,
          orders,
          settings: settings || {},
        },
      };

      let jsonData = JSON.stringify(exportData, null, 2);

      if (encrypt) {
        jsonData = CryptoJS.AES.encrypt(jsonData, ENCRYPTION_KEY).toString();
      }

      await RNFS.writeFile(filePath, jsonData, 'utf8');

      console.log('[ExportService] Export to path successful');

      return { success: true };
    } catch (error: any) {
      console.error('[ExportService] Export to path failed:', error);
      return {
        success: false,
        error: error.message || 'Export failed',
      };
    }
  }

  /**
   * Get list of export files
   */
  async listExports(): Promise<
    Array<{
      name: string;
      path: string;
      size: number;
      modifiedTime: number;
    }>
  > {
    try {
      const files = await RNFS.readDir(RNFS.DocumentDirectoryPath);

      const exports = files
        .filter(
          (file) =>
            file.name.startsWith('pos_backup_') &&
            (file.name.endsWith('.json') || file.name.endsWith('.enc'))
        )
        .map((file) => ({
          name: file.name,
          path: file.path,
          size: file.size,
          modifiedTime: new Date(file.mtime!).getTime(),
        }))
        .sort((a, b) => b.modifiedTime - a.modifiedTime);

      return exports;
    } catch (error) {
      console.error('[ExportService] Error listing exports:', error);
      return [];
    }
  }

  /**
   * Delete export file
   */
  async deleteExport(filePath: string): Promise<boolean> {
    try {
      await RNFS.unlink(filePath);
      console.log('[ExportService] Deleted export:', filePath);
      return true;
    } catch (error) {
      console.error('[ExportService] Error deleting export:', error);
      return false;
    }
  }

  /**
   * Get export file info
   */
  async getExportInfo(filePath: string): Promise<{
    success: boolean;
    metadata?: ExportData['metadata'];
    version?: string;
    timestamp?: number;
    error?: string;
  }> {
    try {
      const fileContent = await RNFS.readFile(filePath, 'utf8');
      const isEncrypted = filePath.endsWith('.enc');

      let jsonData = fileContent;

      if (isEncrypted) {
        const decrypted = CryptoJS.AES.decrypt(fileContent, ENCRYPTION_KEY);
        jsonData = decrypted.toString(CryptoJS.enc.Utf8);
      }

      const exportData: ExportData = JSON.parse(jsonData);

      return {
        success: true,
        metadata: exportData.metadata,
        version: exportData.version,
        timestamp: exportData.timestamp,
      };
    } catch (error: any) {
      console.error('[ExportService] Error reading export info:', error);
      return {
        success: false,
        error: error.message || 'Failed to read export info',
      };
    }
  }
}

export const exportService = new ExportService();
export default exportService;
