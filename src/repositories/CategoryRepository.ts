import { getDatabase } from '../services/database';
import database from '../services/database';

export interface Category {
  id: string;
  name: string;
  createdAt?: number;
  updatedAt?: number;
  synced?: number;
}

/**
 * Category Repository
 * Manages category data in SQLite
 */
class CategoryRepository {
  /**
   * Get all categories
   */
  async getAll(): Promise<Category[]> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM categories ORDER BY name ASC'
      );

      const categories: Category[] = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        categories.push({
          id: row.id,
          name: row.name,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          synced: row.synced,
        });
      }

      return categories;
    } catch (error) {
      console.error('[CategoryRepository] Error getting categories:', error);
      return [];
    }
  }

  /**
   * Create new category
   */
  async create(name: string): Promise<Category> {
    try {
      const id = this.generateId();
      const now = Date.now();
      const version = 1;

      await database.executeSql(
        `INSERT INTO categories (id, name, created_at, updated_at, synced, version, state)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, name, now, now, 0, version, 'pending']
      );

      // Write to action_log
      const { actionLogger } = await import('../services/actionLogger');
      await actionLogger.recordAction('category', id, 'CREATE', { name }, version);

      return { id, name, createdAt: now, updatedAt: now, synced: 0 };
    } catch (error) {
      console.error('[CategoryRepository] Error creating category:', error);
      throw error;
    }
  }

  /**
   * Delete category
   */
  async delete(id: string): Promise<void> {
    try {
      await database.executeSql('DELETE FROM categories WHERE id = ?', [id]);

      // Add to sync queue
      await this.addToSyncQueue(id, 'DELETE', {});
    } catch (error) {
      console.error('[CategoryRepository] Error deleting category:', error);
      throw error;
    }
  }

  /**
   * Sync categories from server
   */
  async syncFromServer(categories: any[]): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();
      
      // Get list of server category IDs
      const serverIds = categories.map(c => c._id);
      
      // Delete local categories that don't exist on server anymore
      if (serverIds.length > 0) {
        const placeholders = serverIds.map(() => '?').join(',');
        await db.executeSql(
          `DELETE FROM categories WHERE id NOT IN (${placeholders})`,
          serverIds
        );
      } else {
        await db.executeSql('DELETE FROM categories');
      }
      
      // Execute each insert/update sequentially to avoid transaction issues
      for (const category of categories) {
        await db.executeSql(
          `INSERT OR REPLACE INTO categories (id, name, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?)`,
          [category._id, category.name, now, now, 1]
        );
      }
      
      console.log(`[CategoryRepository] Synced ${categories.length} categories from server`);
    } catch (error) {
      console.error('[CategoryRepository] Error syncing from server:', error);
      throw error;
    }
  }

  /**
   * Mark category as synced
   */
  async markSynced(id: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE categories SET synced = 1 WHERE id = ?',
        [id]
      );
    } catch (error) {
      console.error('[CategoryRepository] Error marking as synced:', error);
    }
  }

  /**
   * Add operation to sync queue
   */
  private async addToSyncQueue(
    entityId: string,
    operation: string,
    payload: any
  ): Promise<void> {
    try {
      await database.executeSql(
        `INSERT INTO sync_queue (entity_type, entity_id, operation, payload, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        ['category', entityId, operation, JSON.stringify(payload), Date.now()]
      );
    } catch (error) {
      console.error('[CategoryRepository] Error adding to sync queue:', error);
    }
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

export const categoryRepository = new CategoryRepository();
export default categoryRepository;
