import database from './database';
import { API_BASE_URL } from './api';
import { actionLogger } from './actionLogger';
import { productRepository } from '../repositories/ProductRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { orderRepository } from '../repositories/OrderRepository';
import { categoryRepository } from '../repositories/CategoryRepository';

// @ts-ignore
import NetInfo from '@react-native-community/netinfo';

/**
 * New Action-Based Sync Service
 * Implements event sourcing with push/pull phases and version-based conflict resolution
 */
class ActionSyncService {
  private isSyncing = false;
  private syncInterval: any = null;
  private maxRetries = 7; // Increased retries
  private retryDelays = [1000, 2000, 4000, 8000, 16000, 32000, 60000]; // Progressive delays

  /**
   * Start background sync service
   */
  async start(): Promise<void> {
    console.log('[ActionSync] Starting action-based sync service...');

    // Initial sync
    await this.syncAll();

    // Set up periodic sync (every 5 minutes)
    this.syncInterval = setInterval(() => {
      this.syncAll();
    }, 5 * 60 * 1000);

    // Listen for network state changes
    NetInfo.addEventListener(state => {
      if (state.isConnected && !this.isSyncing) {
        console.log('[ActionSync] Network reconnected, syncing...');
        this.syncAll();
      }
    });

    console.log('[ActionSync] ✅ Action-based sync service started');
  }

  /**
   * Stop background sync service
   */
  stop(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    console.log('[ActionSync] Sync service stopped');
  }

  /**
   * Manually trigger sync
   */
  async syncNow(): Promise<void> {
    await this.syncAll();
  }

  /**
   * Main sync orchestrator: Push then Pull
   */
  private async syncAll(): Promise<void> {
    if (this.isSyncing) {
      console.log('[ActionSync] Sync already in progress, skipping');
      return;
    }

    // Check network connectivity
    const netInfo = await NetInfo.fetch();
    if (!netInfo.isConnected) {
      console.log('[ActionSync] 📴 Offline - skipping sync');
      return;
    }

    this.isSyncing = true;

    try {
      console.log('[ActionSync] 🔄 Starting sync cycle...');

      // Phase 1: Push local actions to server
      await this.pushPhase();

      // Phase 2: Pull server changes
      await this.pullPhase();

      console.log('[ActionSync] ✅ Sync cycle complete');
    } catch (error) {
      console.error('[ActionSync] ❌ Sync cycle error:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * PUSH PHASE: Send local actions to server
   */
  private async pushPhase(): Promise<void> {
    try {
      const pendingActions = await actionLogger.getPendingActions();
      
      if (pendingActions.length === 0) {
        console.log('[ActionSync] No pending actions to push');
        return;
      }

      console.log(`[ActionSync] 📤 Pushing ${pendingActions.length} actions...`);

      let successCount = 0;
      let failCount = 0;

      for (const action of pendingActions) {
        const success = await this.pushAction(action);
        if (success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      console.log(`[ActionSync] Push complete: ${successCount} success, ${failCount} failed`);
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return; // Will retry later when online
      }
      console.error('[ActionSync] Push phase error:', error);
    }
  }

  /**
   * Push single action to server
   */
  private async pushAction(action: any): Promise<boolean> {
    try {
      console.log(`[ActionSync] Pushing ${action.actionType} ${action.entityType}:${action.entityId} (v${action.version})`);

      const token = await this.getAuthToken();
      if (!token) {
        console.log('[ActionSync] No auth token, marking action as failed');
        await actionLogger.markFailed(action.id, 'No authentication token');
        return false;
      }

      // Send action to server
      const response = await fetch(`${API_BASE_URL}/api/sync/actions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          actionId: action.id,
          entityType: action.entityType,
          entityId: action.entityId,
          actionType: action.actionType,
          payload: action.payload,
          version: action.version,
          timestamp: action.timestamp,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        
        if (response.status === 409) {
          // Conflict: server has newer version
          console.log(`[ActionSync] ⚠️  Conflict detected for ${action.entityType}:${action.entityId}`);
          await this.resolveConflict(action, errorData);
          return true; // Conflict resolved, mark as success
        }
        
        if (response.status === 401) {
          await actionLogger.markFailed(action.id, 'Unauthorized');
          return false;
        }

        // Check retry count
        if (action.retryCount >= this.maxRetries) {
          await actionLogger.markFailed(action.id, errorData.error || 'Max retries exceeded');
          console.log(`[ActionSync] ⚠️  Action ${action.id} marked as failed (max retries)`);
          return false;
        }

        throw new Error(errorData.error || 'Server error');
      }

      const result = await response.json();
      
      if (result.status === 'already_processed') {
        // Idempotency: action already processed
        console.log(`[ActionSync] Action ${action.id} already processed (idempotent)`);
        await actionLogger.markCompleted(action.id);
        return true;
      }

      if (result.status === 'success') {
        await actionLogger.markCompleted(action.id);
        console.log(`[ActionSync] ✅ Action ${action.id} completed`);
        return true;
      }

      return false;
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return false; // Will retry later when online
      }
      console.error(`[ActionSync] Error pushing action ${action.id}:`, error.message);
      
      // Check retry count before failing
      if (action.retryCount >= this.maxRetries) {
        await actionLogger.markFailed(action.id, error.message);
        console.log(`[ActionSync] ⚠️  Action ${action.id} marked as failed after ${this.maxRetries} retries`);
      }
      
      return false;
    }
  }

  /**
   * Resolve version conflict (server wins)
   */
  private async resolveConflict(action: any, serverData: any): Promise<void> {
    console.log(`[ActionSync] Resolving conflict: Server version ${serverData.serverVersion} > Local version ${action.version}`);
    
    // Server version wins - overwrite local data
    // Mark action as completed (server already has newer data)
    await actionLogger.markCompleted(action.id);
    
    // TODO: Optionally notify user about conflict resolution
  }

  /**
   * PULL PHASE: Get server changes
   */
  private async pullPhase(): Promise<void> {
    try {
      const token = await this.getAuthToken();
      if (!token) {
        console.log('[ActionSync] No auth token for pull phase');
        return;
      }

      // Get last sync time
      const lastSyncTime = await this.getLastSyncTime();
      
      console.log(`[ActionSync] 📥 Pulling changes since ${new Date(lastSyncTime).toISOString()}...`);

      const response = await fetch(`${API_BASE_URL}/api/sync/changes?since=${lastSyncTime}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          console.log('[ActionSync] Unauthorized for pull phase');
          return;
        }
        const errorText = await response.text().catch(() => 'Unknown error');
        console.error(`[ActionSync] Pull phase HTTP error: ${response.status} - ${errorText}`);
        throw new Error(`Pull phase failed: ${response.status}`);
      }

      const changes = await response.json();
      
      console.log(`[ActionSync] Received ${changes.products?.length || 0} products, ${changes.customers?.length || 0} customers, ${changes.orders?.length || 0} orders, ${changes.categories?.length || 0} categories`);

      // Apply changes to local database
      if (changes.products?.length > 0) {
        await productRepository.syncFromServer(changes.products);
      }
      if (changes.customers?.length > 0) {
        await customerRepository.syncFromServer(changes.customers);
      }
      if (changes.orders?.length > 0) {
        await orderRepository.syncFromServer(changes.orders);
      }
      if (changes.categories?.length > 0) {
        await categoryRepository.syncFromServer(changes.categories);
      }

      // Update last sync time
      await this.setLastSyncTime(Date.now());
      
      console.log('[ActionSync] ✅ Pull phase complete');
    } catch (error: any) {
      // Silently handle network errors - app works offline
      if (error?.message?.includes('Network request failed')) {
        return; // Will retry later when online
      }
      console.error('[ActionSync] Pull phase error:', error);
    }
  }

  /**
   * Get authentication token
   */
  private async getAuthToken(): Promise<string | null> {
    try {
      const { tokenManager } = await import('./api');
      return await tokenManager.getToken();
    } catch (error) {
      console.error('[ActionSync] Error getting auth token:', error);
      return null;
    }
  }

  /**
   * Get last sync timestamp
   */
  private async getLastSyncTime(): Promise<number> {
    try {
      const result = await database.executeSql(
        'SELECT value FROM sync_metadata WHERE key = ?',
        ['last_sync_time']
      );
      
      if (result.rows.length > 0) {
        return parseInt(result.rows.item(0).value, 10);
      }
      
      return 0; // Never synced
    } catch (error) {
      // Table might not exist yet
      return 0;
    }
  }

  /**
   * Set last sync timestamp
   */
  private async setLastSyncTime(timestamp: number): Promise<void> {
    try {
      // Create table if not exists
      await database.executeSql(
        'CREATE TABLE IF NOT EXISTS sync_metadata (key TEXT PRIMARY KEY, value TEXT)'
      );
      
      await database.executeSql(
        'INSERT OR REPLACE INTO sync_metadata (key, value) VALUES (?, ?)',
        ['last_sync_time', timestamp.toString()]
      );
    } catch (error) {
      console.error('[ActionSync] Error setting last sync time:', error);
    }
  }

  /**
   * Get sync statistics
   */
  async getStats(): Promise<{ pending: number; failed: number; completed: number }> {
    return await actionLogger.getStats();
  }
}

export const actionSyncService = new ActionSyncService();
export default actionSyncService;
