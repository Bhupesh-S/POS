import { getDatabase } from '../services/database';
import database from '../services/database';

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sku?: string;
  barcode?: string;
  cost?: number;
  gstRateBps?: number;
  active?: boolean;
  createdAt?: number;
  updatedAt?: number;
  synced?: number;
}

/**
 * Product Repository
 * Manages product data in SQLite
 */
class ProductRepository {
  /**
   * Get all products with optional filtering
   */
  async getAll(query?: string, category?: string): Promise<Product[]> {
    try {
      const db = getDatabase();
      let sql = 'SELECT * FROM products WHERE active = 1';
      const params: any[] = [];

      if (category && category !== 'All') {
        sql += ' AND category = ?';
        params.push(category);
      }

      if (query) {
        sql += ' AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ?)';
        const searchTerm = `%${query}%`;
        params.push(searchTerm, searchTerm, searchTerm);
      }

      sql += ' ORDER BY name ASC';

      const result = await db.executeSql(sql, params);
      const products: Product[] = [];

      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        products.push(this.mapRowToProduct(row));
      }

      return products;
    } catch (error) {
      console.error('[ProductRepository] Error getting products:', error);
      return [];
    }
  }

  /**
   * Get product by ID
   */
  async getById(id: string): Promise<Product | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM products WHERE id = ?',
        [id]
      );

      if (result[0].rows.length > 0) {
        return this.mapRowToProduct(result[0].rows.item(0));
      }
      return null;
    } catch (error) {
      console.error('[ProductRepository] Error getting product:', error);
      return null;
    }
  }

  /**
   * Create new product
   */
  async create(product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    try {
      const id = this.generateId();
      const now = Date.now();
      const version = 1; // Initial version

      await database.executeSql(
        `INSERT INTO products (
          id, name, category, price, stock, sku, barcode, cost, gst_rate_bps, active, created_at, updated_at, synced, version, state
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          product.name,
          product.category || '',
          product.price,
          product.stock || 0,
          product.sku || null,
          product.barcode || null,
          product.cost || 0,
          product.gstRateBps || 0,
          product.active !== false ? 1 : 0,
          now,
          now,
          0, // not synced yet
          version,
          'pending', // state
        ]
      );

      // Write to action_log (event sourcing)
      // Clean payload: remove local SQLite ID
      const { actionLogger } = await import('../services/actionLogger');
      const cleanPayload = {
        name: product.name,
        category: product.category,
        price: product.price,
        stock: product.stock || 0,
        sku: product.sku || '',
        barcode: product.barcode || '',
        cost: product.cost || 0,
        gstRateBps: product.gstRateBps || 0,
        active: product.active !== false,
      };
      await actionLogger.recordAction('product', id, 'CREATE', cleanPayload, version);

      return {
        id,
        ...product,
        createdAt: now,
        updatedAt: now,
        synced: 0,
      } as Product;
    } catch (error) {
      console.error('[ProductRepository] Error creating product:', error);
      throw error;
    }
  }

  /**
   * Update product
   */
  async update(id: string, updates: Partial<Product>): Promise<Product | null> {
    try {
      const now = Date.now();
      const fields: string[] = [];
      const params: any[] = [];

      // Build dynamic update query
      if (updates.name !== undefined) {
        fields.push('name = ?');
        params.push(updates.name);
      }
      if (updates.category !== undefined) {
        fields.push('category = ?');
        params.push(updates.category);
      }
      if (updates.price !== undefined) {
        fields.push('price = ?');
        params.push(updates.price);
      }
      if (updates.stock !== undefined) {
        fields.push('stock = ?');
        params.push(updates.stock);
      }
      if (updates.sku !== undefined) {
        fields.push('sku = ?');
        params.push(updates.sku);
      }
      if (updates.barcode !== undefined) {
        fields.push('barcode = ?');
        params.push(updates.barcode);
      }
      if (updates.cost !== undefined) {
        fields.push('cost = ?');
        params.push(updates.cost);
      }
      if (updates.gstRateBps !== undefined) {
        fields.push('gst_rate_bps = ?');
        params.push(updates.gstRateBps);
      }
      if (updates.active !== undefined) {
        fields.push('active = ?');
        params.push(updates.active ? 1 : 0);
      }

      fields.push('updated_at = ?', 'synced = ?', 'version = version + 1', 'state = ?');
      params.push(now, 0, 'pending');
      params.push(id);

      const sql = `UPDATE products SET ${fields.join(', ')} WHERE id = ?`;
      await database.executeSql(sql, params);

      const result = await database.executeSql('SELECT version FROM products WHERE id = ?', [id]);
      const newVersion = result.rows.item(0)?.version || 1;

      // Write to action_log (event sourcing)
      const { actionLogger } = await import('../services/actionLogger');
      await actionLogger.recordAction('product', id, 'UPDATE', updates, newVersion);

      return await this.getById(id);
    } catch (error) {
      console.error('[ProductRepository] Error updating product:', error);
      throw error;
    }
  }

  /**
   * Soft delete product (set active = 0)
   */
  async delete(id: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE products SET active = 0, updated_at = ?, synced = 0 WHERE id = ?',
        [Date.now(), id]
      );

      // Add to sync queue
      await this.addToSyncQueue(id, 'DELETE', {});
    } catch (error) {
      console.error('[ProductRepository] Error deleting product:', error);
      throw error;
    }
  }

  /**
   * Get low stock products
   */
  async getLowStock(threshold: number = 10): Promise<Product[]> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM products WHERE active = 1 AND stock <= ? ORDER BY stock ASC',
        [threshold]
      );

      const products: Product[] = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        products.push(this.mapRowToProduct(result[0].rows.item(i)));
      }

      return products;
    } catch (error) {
      console.error('[ProductRepository] Error getting low stock products:', error);
      return [];
    }
  }

  /**
   * Adjust product stock
   */
  async adjustStock(productId: string, delta: number): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE products SET stock = stock + ?, updated_at = ?, synced = 0 WHERE id = ?',
        [delta, Date.now(), productId]
      );

      // Add to sync queue
      await this.addToSyncQueue(productId, 'UPDATE', { stockDelta: delta });
    } catch (error) {
      console.error('[ProductRepository] Error adjusting stock:', error);
      throw error;
    }
  }

  /**
   * Sync products from server
   */
  async syncFromServer(products: any[]): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();
      
      console.log(`[ProductRepository] 🔄 Starting sync with ${products.length} products from server`);
      
      // Get current local products count
      const localResult = await db.executeSql('SELECT COUNT(*) as count FROM products');
      const localCount = localResult[0].rows.item(0).count;
      console.log(`[ProductRepository] 📊 Current local products: ${localCount}`);
      
      // Get list of server product IDs
      const serverIds = products.map(p => p.id);
      console.log(`[ProductRepository] 🆔 Server product IDs:`, serverIds.slice(0, 5), serverIds.length > 5 ? `... (${serverIds.length} total)` : '');
      
      // Delete local products that don't exist on server anymore
      if (serverIds.length > 0) {
        const placeholders = serverIds.map(() => '?').join(',');
        const deleteResult = await db.executeSql(
          `DELETE FROM products WHERE id NOT IN (${placeholders})`,
          serverIds
        );
        console.log(`[ProductRepository] 🗑️  Deleted ${deleteResult[0].rowsAffected || 0} products not on server`);
      } else {
        // If server has no products, delete all products
        const deleteResult = await db.executeSql('DELETE FROM products');
        console.log(`[ProductRepository] 🗑️  Server empty - deleted all ${deleteResult[0].rowsAffected || 0} local products`);
      }
      
      // Execute each insert/update sequentially to avoid transaction issues
      for (const product of products) {
        await db.executeSql(
          `INSERT OR REPLACE INTO products (
            id, name, category, price, stock, sku, barcode, cost, gst_rate_bps, active, created_at, updated_at, synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
            1,
            now,
            now,
            1, // synced
          ]
        );
      }
      
      // Get final count
      const finalResult = await db.executeSql('SELECT COUNT(*) as count FROM products');
      const finalCount = finalResult[0].rows.item(0).count;
      console.log(`[ProductRepository] ✅ Sync complete: ${finalCount} products in SQLite`);
    } catch (error) {
      console.error('[ProductRepository] ❌ Error syncing from server:', error);
      throw error;
    }
  }

  /**
   * Mark product as synced
   */
  async markSynced(id: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE products SET synced = 1 WHERE id = ?',
        [id]
      );
    } catch (error) {
      console.error('[ProductRepository] Error marking as synced:', error);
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
        ['product', entityId, operation, JSON.stringify(payload), Date.now()]
      );
    } catch (error) {
      console.error('[ProductRepository] Error adding to sync queue:', error);
    }
  }

  /**
   * Map database row to Product object
   */
  private mapRowToProduct(row: any): Product {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      price: row.price,
      stock: row.stock,
      sku: row.sku,
      barcode: row.barcode,
      cost: row.cost,
      gstRateBps: row.gst_rate_bps,
      active: row.active === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      synced: row.synced,
    };
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

export const productRepository = new ProductRepository();
export default productRepository;
