import database from './database';
import { API_BASE_URL } from './api';
import { productRepository } from '../repositories/ProductRepository';
import { categoryRepository } from '../repositories/CategoryRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { orderRepository } from '../repositories/OrderRepository';
import { settingsRepository } from '../repositories/SettingsRepository';

// Note: NetInfo will be installed via npm install @react-native-community/netinfo
// @ts-ignore - NetInfo types will be available after npm install
import NetInfo from '@react-native-community/netinfo';

interface SyncQueueItem {
  id: number;
  entityType: string;
  entityId: string;
  operation: string;
  payload: string;
  createdAt: number;
  attempts: number;
}

/**
 * MongoDB Sync Service
 * Handles background synchronization of local changes to MongoDB
 */
class SyncService {
  private isSyncing = false;
  private syncInterval: any = null; // Using any to avoid NodeJS.Timeout type issue
  private maxRetries = 5;
  private baseRetryDelay = 1000; // 1 second

  /**
   * Start background sync service
   */
  async start(): Promise<void> {
    console.log('[SyncService] Starting background sync...');

    // Initial sync
    await this.syncAll();

    // Set up periodic sync (every 5 minutes)
    this.syncInterval = setInterval(() => {
      this.syncAll();
    }, 5 * 60 * 1000);

    // Listen for network state changes
    NetInfo.addEventListener(state => {
      if (state.isConnected && !this.isSyncing) {
        console.log('[SyncService] Network reconnected, syncing...');
        this.syncAll();
      }
    });

    console.log('[SyncService] Background sync started');
  }

  /**
   * Stop background sync service
   */
  stop(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    console.log('[SyncService] Background sync stopped');
  }

  /**
   * Manually trigger sync
   */
  async syncNow(): Promise<void> {
    await this.syncAll();
  }

  /**
   * Sync all pending changes
   */
  private async syncAll(): Promise<void> {
    if (this.isSyncing) {
      console.log('[SyncService] Sync already in progress, skipping');
      return;
    }

    // Check network connectivity
    const netInfo = await NetInfo.fetch();
    if (!netInfo.isConnected) {
      console.log('[SyncService] No network connection, skipping sync');
      return;
    }

    this.isSyncing = true;

    try {
      console.log('[SyncService] Starting sync...');

      // Get all pending sync items
      const items = await this.getSyncQueue();
      console.log(`[SyncService] Found ${items.length} items to sync`);

      if (items.length === 0) {
        return;
      }

      // Process each item
      let successCount = 0;
      let failCount = 0;

      for (const item of items) {
        const success = await this.syncItem(item);
        if (success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      console.log(`[SyncService] Sync complete: ${successCount} success, ${failCount} failed`);
    } catch (error: any) {
      // Only log non-network errors to avoid console spam
      if (!error?.message?.includes('Network request failed')) {
        console.error('[SyncService] Sync error:', error);
      }
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Get all items from sync queue
   */
  private async getSyncQueue(): Promise<SyncQueueItem[]> {
    try {
      const result = await database.executeSql(
        'SELECT * FROM sync_queue ORDER BY created_at ASC'
      );

      const items: SyncQueueItem[] = [];
      for (let i = 0; i < result.rows.length; i++) {
        const row = result.rows.item(i);
        items.push({
          id: row.id,
          entityType: row.entity_type,
          entityId: row.entity_id,
          operation: row.operation,
          payload: row.payload,
          createdAt: row.created_at,
          attempts: row.attempts,
        });
      }

      return items;
    } catch (error: any) {
      // Check if error is due to missing table (database not initialized yet)
      if (error?.message?.includes('no such table') || error?.message?.includes('sync_queue')) {
        console.log('[SyncService] Sync queue table not ready yet, skipping...');
      } else {
        console.error('[SyncService] Error getting sync queue:', error);
      }
      return [];
    }
  }

  /**
   * Sync a single item
   */
  private async syncItem(item: SyncQueueItem): Promise<boolean> {
    try {
      // Check if max retries exceeded
      if (item.attempts >= this.maxRetries) {
        console.warn(`[SyncService] Max retries exceeded for ${item.entityType}:${item.entityId}, removing from queue`);
        await this.removeFromQueue(item.id);
        return false;
      }

      console.log(`[SyncService] Syncing ${item.operation} ${item.entityType}:${item.entityId}`);

      // Increment attempts
      await this.incrementAttempts(item.id);

      // Sync based on entity type
      const success = await this.syncByEntityType(item);

      if (success) {
        // Remove from queue
        await this.removeFromQueue(item.id);
        
        // Mark entity as synced
        await this.markEntitySynced(item.entityType, item.entityId);
        
        console.log(`[SyncService] Successfully synced ${item.entityType}:${item.entityId}`);
        return true;
      } else {
        // Retry with exponential backoff
        const delay = this.baseRetryDelay * Math.pow(2, item.attempts);
        console.log(`[SyncService] Sync failed, will retry in ${delay}ms`);
        return false;
      }
    } catch (error) {
      console.error(`[SyncService] ❌ Error syncing ${item.entityType}:${item.entityId}:`, error);
      return false;
    }
  }

  /**
   * Sync based on entity type
   */
  private async syncByEntityType(item: SyncQueueItem): Promise<boolean> {
    const payload = JSON.parse(item.payload);

    switch (item.entityType) {
      case 'product':
        return await this.syncProduct(item.entityId, item.operation, payload);
      
      case 'category':
        return await this.syncCategory(item.entityId, item.operation, payload);
      
      case 'customer':
        return await this.syncCustomer(item.entityId, item.operation, payload);
      
      case 'order':
        return await this.syncOrder(item.entityId, item.operation, payload);
      
      case 'settings':
        return await this.syncSettings(item.entityId, item.operation, payload);
      
      default:
        console.warn(`[SyncService] Unknown entity type: ${item.entityType}`);
        return false;
    }
  }

  /**
   * Sync product to MongoDB
   */
  private async syncProduct(id: string, operation: string, payload: any): Promise<boolean> {
    try {
      const product = await productRepository.getById(id);
      if (!product && operation !== 'DELETE') {
        console.warn('[SyncService] Product not found locally:', id);
        return false;
      }

      const token = await this.getAuthToken();
      if (!token) {
        console.warn('[SyncService] No auth token, skipping sync');
        return false;
      }

      let response;

      switch (operation) {
        case 'CREATE':
        case 'UPDATE':
          response = await fetch(`${API_BASE_URL}/api/products${operation === 'UPDATE' ? `/${id}` : ''}`, {
            method: operation === 'CREATE' ? 'POST' : 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: product!.name,
              category: product!.category,
              price: product!.price,
              stock: product!.stock,
              sku: product!.sku,
              barcode: product!.barcode,
              cost: product!.cost,
              gstRateBps: product!.gstRateBps,
              active: product!.active,
            }),
          });
          break;

        case 'DELETE':
          response = await fetch(`${API_BASE_URL}/api/products/${id}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });
          break;

        default:
          return false;
      }

      return response.ok;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later
      }
      console.error('[SyncService] Product sync error:', error);
      return false;
    }
  }

  /**
   * Sync category to MongoDB
   */
  private async syncCategory(id: string, operation: string, payload: any): Promise<boolean> {
    try {
      const token = await this.getAuthToken();
      if (!token) return false;

      let response;

      switch (operation) {
        case 'CREATE':
          response = await fetch(`${API_BASE_URL}/api/categories`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ name: payload.name }),
          });
          break;

        case 'DELETE':
          response = await fetch(`${API_BASE_URL}/api/categories/${id}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });
          break;

        default:
          return false;
      }

      return response.ok;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later
      }
      console.error('[SyncService] Category sync error:', error);
      return false;
    }
  }

  /**
   * Sync customer to MongoDB
   */
  private async syncCustomer(id: string, operation: string, payload: any): Promise<boolean> {
    try {
      const customer = await customerRepository.getById(id);
      if (!customer && operation !== 'DELETE') return false;

      const token = await this.getAuthToken();
      if (!token) return false;

      let response;

      switch (operation) {
        case 'CREATE':
        case 'UPDATE':
          response = await fetch(`${API_BASE_URL}/api/customers${operation === 'UPDATE' ? `/${id}` : ''}`, {
            method: operation === 'CREATE' ? 'POST' : 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: customer!.name,
              phone: customer!.phone,
              email: customer!.email,
              address: customer!.address,
            }),
          });
          break;

        default:
          return false;
      }

      return response.ok;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later
      }
      console.error('[SyncService] Customer sync error:', error);
      return false;
    }
  }

  /**
   * Sync order to MongoDB
   */
  private async syncOrder(id: string, operation: string, payload: any): Promise<boolean> {
    try {
      const order = await orderRepository.getByInvoice(payload.invoiceNo || id);
      if (!order && operation !== 'DELETE') return false;

      const token = await this.getAuthToken();
      if (!token) return false;

      let response;

      switch (operation) {
        case 'CREATE':
          response = await fetch(`${API_BASE_URL}/api/orders`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({
              invoiceNo: order!.invoiceNo,
              status: order!.status,
              paymentType: order!.paymentType,
              taxRateBps: order!.taxRateBps,
              subtotal: order!.subtotal,
              taxAmount: order!.taxAmount,
              total: order!.total,
              customerId: order!.customerId,
              items: order!.items.map(i => ({
                productId: i.productId,
                name: i.name,
                qty: i.qty,
                price: i.price,
                lineTotal: i.lineTotal,
              })),
            }),
          });
          break;

        case 'UPDATE':
          // For order updates (e.g., cancel)
          if (payload.status === 'CANCELLED') {
            response = await fetch(`${API_BASE_URL}/api/orders/${order!.invoiceNo}/cancel`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${token}`,
              },
            });
          } else {
            return false;
          }
          break;

        case 'DELETE':
          response = await fetch(`${API_BASE_URL}/api/orders/${payload.invoiceNo || id}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });
          break;

        default:
          return false;
      }

      return response.ok;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later
      }
      console.error('[SyncService] Order sync error:', error);
      return false;
    }
  }

  /**
   * Sync settings to MongoDB
   */
  private async syncSettings(id: string, operation: string, payload: any): Promise<boolean> {
    try {
      const settings = await settingsRepository.get();
      if (!settings) return false;

      const token = await this.getAuthToken();
      if (!token) return false;

      const response = await fetch(`${API_BASE_URL}/api/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyName: settings.companyName,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          taxRate: String(Math.round((settings.taxRateBps || 0) / 100)),
          currency: settings.currency,
          terms: settings.terms,
        }),
      });

      return response.ok;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later
      }
      console.error('[SyncService] Settings sync error:', error);
      return false;
    }
  }

  /**
   * Get auth token from SQLite
   */
  private async getAuthToken(): Promise<string | null> {
    try {
      const result = await database.executeSql(
        'SELECT value FROM auth_tokens WHERE key = ?',
        ['auth_token']
      );

      if (result.rows.length > 0) {
        return result.rows.item(0).value;
      }
      return null;
    } catch (error) {
      console.error('[SyncService] Error getting auth token:', error);
      return null;
    }
  }

  /**
   * Increment sync attempts
   */
  private async incrementAttempts(queueId: number): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE sync_queue SET attempts = attempts + 1 WHERE id = ?',
        [queueId]
      );
    } catch (error) {
      console.error('[SyncService] Error incrementing attempts:', error);
    }
  }

  /**
   * Remove item from sync queue
   */
  private async removeFromQueue(queueId: number): Promise<void> {
    try {
      await database.executeSql(
        'DELETE FROM sync_queue WHERE id = ?',
        [queueId]
      );
    } catch (error) {
      console.error('[SyncService] Error removing from queue:', error);
    }
  }

  /**
   * Mark entity as synced
   */
  private async markEntitySynced(entityType: string, entityId: string): Promise<void> {
    try {
      const table = this.getTableName(entityType);
      if (!table) return;

      await database.executeSql(
        `UPDATE ${table} SET synced = 1 WHERE id = ?`,
        [entityId]
      );
    } catch (error) {
      console.error('[SyncService] Error marking as synced:', error);
    }
  }

  /**
   * Get table name from entity type
   */
  private getTableName(entityType: string): string | null {
    const tableMap: Record<string, string> = {
      product: 'products',
      category: 'categories',
      customer: 'customers',
      order: 'orders',
      settings: 'settings',
    };

    return tableMap[entityType] || null;
  }

  /**
   * Get sync queue status
   */
  async getSyncStatus(): Promise<{
    pending: number;
    failed: number;
  }> {
    try {
      const result = await database.executeSql(
        'SELECT COUNT(*) as total, SUM(CASE WHEN attempts >= ? THEN 1 ELSE 0 END) as failed FROM sync_queue',
        [this.maxRetries]
      );

      const row = result.rows.item(0);
      return {
        pending: row.total || 0,
        failed: row.failed || 0,
      };
    } catch (error) {
      console.error('[SyncService] Error getting sync status:', error);
      return { pending: 0, failed: 0 };
    }
  }

  /**
   * Clear failed sync items
   */
  async clearFailedItems(): Promise<void> {
    try {
      await database.executeSql(
        'DELETE FROM sync_queue WHERE attempts >= ?',
        [this.maxRetries]
      );
      console.log('[SyncService] Cleared failed sync items');
    } catch (error) {
      console.error('[SyncService] Error clearing failed items:', error);
    }
  }
}

export const syncService = new SyncService();
export default syncService;
