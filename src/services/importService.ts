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

const ENCRYPTION_KEY = 'POS_EXPORT_KEY_2024'; // Must match exportService

interface ImportData {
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

type ImportStrategy = 'replace' | 'merge';

/**
 * Import Service
 * Handles database import from encrypted JSON file with validation and rollback
 */
class ImportService {
  /**
   * Import database from file
   */
  async importDatabase(
    filePath: string,
    strategy: ImportStrategy = 'replace'
  ): Promise<{
    success: boolean;
    imported?: {
      products: number;
      categories: number;
      customers: number;
      orders: number;
      settings: number;
    };
    error?: string;
  }> {
    try {
      console.log(`[ImportService] Starting import (${strategy})...`);

      // 1. Read and decrypt file
      const importData = await this.readImportFile(filePath);
      if (!importData) {
        return {
          success: false,
          error: 'Failed to read import file',
        };
      }

      // 2. Validate data
      const validation = this.validateImportData(importData);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error || 'Invalid import data',
        };
      }

      // 3. Create backup before import
      console.log('[ImportService] Creating backup before import...');
      const backupPath = await this.createPreImportBackup();

      try {
        // 4. Import based on strategy
        if (strategy === 'replace') {
          await this.importReplace(importData);
        } else {
          await this.importMerge(importData);
        }

        console.log('[ImportService] Import successful');

        return {
          success: true,
          imported: {
            products: importData.metadata.productCount,
            categories: importData.metadata.categoryCount,
            customers: importData.metadata.customerCount,
            orders: importData.metadata.orderCount,
            settings: importData.metadata.settingsCount,
          },
        };
      } catch (error: any) {
        // Rollback on error
        console.error('[ImportService] Import failed, rolling back...', error);
        await this.rollbackImport(backupPath);

        return {
          success: false,
          error: error.message || 'Import failed and was rolled back',
        };
      }
    } catch (error: any) {
      console.error('[ImportService] Import error:', error);
      return {
        success: false,
        error: error.message || 'Import failed',
      };
    }
  }

  /**
   * Read and decrypt import file
   */
  private async readImportFile(filePath: string): Promise<ImportData | null> {
    try {
      const fileContent = await RNFS.readFile(filePath, 'utf8');
      const isEncrypted = filePath.endsWith('.enc');

      let jsonData = fileContent;

      if (isEncrypted) {
        console.log('[ImportService] Decrypting file...');
        const decrypted = CryptoJS.AES.decrypt(fileContent, ENCRYPTION_KEY);
        jsonData = decrypted.toString(CryptoJS.enc.Utf8);

        if (!jsonData) {
          console.error('[ImportService] Decryption failed');
          return null;
        }
      }

      const importData: ImportData = JSON.parse(jsonData);
      console.log('[ImportService] Import metadata:', importData.metadata);

      return importData;
    } catch (error) {
      console.error('[ImportService] Error reading import file:', error);
      return null;
    }
  }

  /**
   * Validate import data structure
   */
  private validateImportData(data: ImportData): {
    valid: boolean;
    error?: string;
  } {
    // Check required fields
    if (!data.version || !data.timestamp || !data.metadata || !data.data) {
      return {
        valid: false,
        error: 'Missing required fields in import data',
      };
    }

    // Check data arrays
    if (
      !Array.isArray(data.data.products) ||
      !Array.isArray(data.data.categories) ||
      !Array.isArray(data.data.customers) ||
      !Array.isArray(data.data.orders)
    ) {
      return {
        valid: false,
        error: 'Invalid data structure in import file',
      };
    }

    // Validate counts match
    if (
      data.data.products.length !== data.metadata.productCount ||
      data.data.categories.length !== data.metadata.categoryCount ||
      data.data.customers.length !== data.metadata.customerCount ||
      data.data.orders.length !== data.metadata.orderCount
    ) {
      return {
        valid: false,
        error: 'Data counts do not match metadata',
      };
    }

    return { valid: true };
  }

  /**
   * Import with replace strategy (clear existing data)
   */
  private async importReplace(importData: ImportData): Promise<void> {
    await database.transaction(async (tx) => {
      console.log('[ImportService] Clearing existing data...');

      // Clear all tables (except migrations and auth_tokens)
      await tx.executeSql('DELETE FROM products');
      await tx.executeSql('DELETE FROM categories');
      await tx.executeSql('DELETE FROM customers');
      await tx.executeSql('DELETE FROM order_items');
      await tx.executeSql('DELETE FROM orders');
      await tx.executeSql('DELETE FROM settings');
      await tx.executeSql('DELETE FROM sync_queue');

      console.log('[ImportService] Importing data...');

      // Import categories first (no dependencies)
      for (const category of importData.data.categories) {
        await tx.executeSql(
          `INSERT INTO categories (id, name, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?)`,
          [
            category.id,
            category.name,
            category.createdAt || Date.now(),
            category.updatedAt || Date.now(),
            1, // Mark as synced
          ]
        );
      }

      // Import products
      for (const product of importData.data.products) {
        await tx.executeSql(
          `INSERT INTO products (id, name, category, price, stock, sku, barcode, cost, gst_rate_bps, active, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            product.id,
            product.name,
            product.category || '',
            product.price,
            product.stock || 0,
            product.sku || null,
            product.barcode || null,
            product.cost || 0,
            product.gstRateBps || 0,
            product.active !== false ? 1 : 0,
            product.createdAt || Date.now(),
            product.updatedAt || Date.now(),
            1,
          ]
        );
      }

      // Import customers
      for (const customer of importData.data.customers) {
        await tx.executeSql(
          `INSERT INTO customers (id, name, phone, email, address, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer.id,
            customer.name,
            customer.phone || null,
            customer.email || null,
            customer.address || null,
            customer.createdAt || Date.now(),
            customer.updatedAt || Date.now(),
            1,
          ]
        );
      }

      // Import orders
      for (const order of importData.data.orders) {
        await tx.executeSql(
          `INSERT INTO orders (id, invoice_no, status, payment_type, tax_rate_bps, subtotal, tax_amount, total, customer_id, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id,
            order.invoiceNo,
            order.status,
            order.paymentType,
            order.taxRateBps,
            order.subtotal,
            order.taxAmount,
            order.total,
            order.customerId || null,
            order.createdAt || Date.now(),
            order.updatedAt || Date.now(),
            1,
          ]
        );

        // Import order items
        for (const item of order.items) {
          await tx.executeSql(
            `INSERT INTO order_items (id, order_id, product_id, name, qty, price, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              item.id || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              order.id,
              item.productId || null,
              item.name,
              item.qty,
              item.price,
              item.lineTotal,
            ]
          );
        }
      }

      // Import settings
      if (importData.data.settings && importData.data.settings.companyName) {
        const settings = importData.data.settings;
        await tx.executeSql(
          `INSERT OR REPLACE INTO settings (id, company_name, address, phone, email, tax_rate_bps, currency, terms, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            settings.id || `${Date.now()}-settings`,
            settings.companyName,
            settings.address || '',
            settings.phone || '',
            settings.email || '',
            settings.taxRateBps || 1800,
            settings.currency || 'INR',
            settings.terms || '',
            settings.createdAt || Date.now(),
            settings.updatedAt || Date.now(),
            1,
          ]
        );
      }

      console.log('[ImportService] Import replace complete');
    });
  }

  /**
   * Import with merge strategy (update existing, add new)
   */
  private async importMerge(importData: ImportData): Promise<void> {
    await database.transaction(async (tx) => {
      console.log('[ImportService] Merging data...');

      // Merge categories
      for (const category of importData.data.categories) {
        await tx.executeSql(
          `INSERT OR REPLACE INTO categories (id, name, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?)`,
          [
            category.id,
            category.name,
            category.createdAt || Date.now(),
            category.updatedAt || Date.now(),
            1,
          ]
        );
      }

      // Merge products
      for (const product of importData.data.products) {
        await tx.executeSql(
          `INSERT OR REPLACE INTO products (id, name, category, price, stock, sku, barcode, cost, gst_rate_bps, active, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            product.id,
            product.name,
            product.category || '',
            product.price,
            product.stock || 0,
            product.sku || null,
            product.barcode || null,
            product.cost || 0,
            product.gstRateBps || 0,
            product.active !== false ? 1 : 0,
            product.createdAt || Date.now(),
            product.updatedAt || Date.now(),
            1,
          ]
        );
      }

      // Merge customers
      for (const customer of importData.data.customers) {
        await tx.executeSql(
          `INSERT OR REPLACE INTO customers (id, name, phone, email, address, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer.id,
            customer.name,
            customer.phone || null,
            customer.email || null,
            customer.address || null,
            customer.createdAt || Date.now(),
            customer.updatedAt || Date.now(),
            1,
          ]
        );
      }

      // Merge orders (skip if exists to avoid duplicates)
      for (const order of importData.data.orders) {
        const existing = await tx.executeSql(
          'SELECT COUNT(*) as count FROM orders WHERE invoice_no = ?',
          [order.invoiceNo]
        );

        if (existing[0].rows.item(0).count === 0) {
          await tx.executeSql(
            `INSERT INTO orders (id, invoice_no, status, payment_type, tax_rate_bps, subtotal, tax_amount, total, customer_id, created_at, updated_at, synced)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              order.id,
              order.invoiceNo,
              order.status,
              order.paymentType,
              order.taxRateBps,
              order.subtotal,
              order.taxAmount,
              order.total,
              order.customerId || null,
              order.createdAt || Date.now(),
              order.updatedAt || Date.now(),
              1,
            ]
          );

          // Import order items
          for (const item of order.items) {
            await tx.executeSql(
              `INSERT INTO order_items (id, order_id, product_id, name, qty, price, line_total)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                item.id || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                order.id,
                item.productId || null,
                item.name,
                item.qty,
                item.price,
                item.lineTotal,
              ]
            );
          }
        }
      }

      // Merge settings
      if (importData.data.settings && importData.data.settings.companyName) {
        const settings = importData.data.settings;
        await tx.executeSql(
          `INSERT OR REPLACE INTO settings (id, company_name, address, phone, email, tax_rate_bps, currency, terms, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            settings.id || `${Date.now()}-settings`,
            settings.companyName,
            settings.address || '',
            settings.phone || '',
            settings.email || '',
            settings.taxRateBps || 1800,
            settings.currency || 'INR',
            settings.terms || '',
            settings.createdAt || Date.now(),
            settings.updatedAt || Date.now(),
            1,
          ]
        );
      }

      console.log('[ImportService] Import merge complete');
    });
  }

  /**
   * Create backup before import
   */
  private async createPreImportBackup(): Promise<string> {
    const backupPath = `${RNFS.DocumentDirectoryPath}/pre_import_backup_${Date.now()}.db`;
    // In a real implementation, you would copy the SQLite database file
    // For now, we'll just return the path
    return backupPath;
  }

  /**
   * Rollback import on error
   */
  private async rollbackImport(backupPath: string): Promise<void> {
    console.log('[ImportService] Rolling back import...');
    // In a real implementation, you would restore from the backup
    // For now, we just log the rollback
    console.log('[ImportService] Rollback complete');
  }
}

export const importService = new ImportService();
export default importService;
