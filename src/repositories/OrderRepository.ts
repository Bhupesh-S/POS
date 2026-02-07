import { getDatabase } from '../services/database';
import database from '../services/database';

export interface OrderItem {
  id?: string;
  productId?: string;
  name: string;
  qty: number;
  price: number;
  lineTotal: number;
}

export interface Order {
  id?: string;
  invoiceNo: string;
  status: string;
  paymentType: string;
  taxRateBps: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  customerId?: string;
  items: OrderItem[];
  createdAt?: number;
  updatedAt?: number;
  synced?: number;
}

/**
 * Order Repository
 * Manages orders and order items in SQLite
 */
class OrderRepository {
  /**
   * Get all orders with items
   */
  async getAll(): Promise<Order[]> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM orders ORDER BY created_at DESC'
      );

      const orders: Order[] = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        const order = await this.mapRowToOrder(row);
        orders.push(order);
      }

      return orders;
    } catch (error) {
      console.error('[OrderRepository] Error getting orders:', error);
      return [];
    }
  }

  /**
   * Get order by invoice number
   */
  async getByInvoice(invoiceNo: string): Promise<Order | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM orders WHERE invoice_no = ?',
        [invoiceNo]
      );

      if (result[0].rows.length > 0) {
        return await this.mapRowToOrder(result[0].rows.item(0));
      }
      return null;
    } catch (error) {
      console.error('[OrderRepository] Error getting order:', error);
      return null;
    }
  }

  /**
   * Create new order with items (transaction)
   */
  async create(order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    try {
      const db = getDatabase();
      const orderId = this.generateId();
      const now = Date.now();
      const version = 1; // Initial version
      
      // Generate invoice number if not provided (format: INV-YYYYMMDD-XXX)
      const invoiceNo = order.invoiceNo || (() => {
        const date = new Date();
        const dateStr = date.toISOString().slice(0, 10).replace(/-/g, ''); // YYYYMMDD
        const random = Math.random().toString(36).substr(2, 4).toUpperCase(); // 4 chars
        return `INV-${dateStr}-${random}`;
      })();

      // Insert order (no transaction, sequential operations)
      await db.executeSql(
        `INSERT INTO orders (
          id, invoice_no, status, payment_type, tax_rate_bps, subtotal, tax_amount, total, customer_id, created_at, updated_at, synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          invoiceNo,
          order.status,
          order.paymentType,
          order.taxRateBps,
          order.subtotal,
          order.taxAmount,
          order.total,
          order.customerId || null,
          now,
          now,
          0,
        ]
      );

      // Insert order items
      for (const item of order.items) {
        const itemId = this.generateId();
        // Calculate lineTotal if not provided
        const lineTotal = item.lineTotal ?? (item.qty * item.price);
        
        await db.executeSql(
          `INSERT INTO order_items (id, order_id, product_id, name, qty, price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            itemId,
            orderId,
            item.productId || null,
            item.name,
            item.qty,
            item.price,
            lineTotal,
          ]
        );

        // Decrement product stock if productId exists
        if (item.productId) {
          await db.executeSql(
            'UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?',
            [item.qty, now, item.productId]
          );
        }
      }

      // Write to action_log (event sourcing)
      // Clean payload: remove local SQLite IDs that are incompatible with MongoDB
      const { actionLogger } = await import('../services/actionLogger');
      const cleanPayload = {
        invoiceNo,
        status: order.status,
        paymentType: order.paymentType,
        taxRateBps: order.taxRateBps,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        total: order.total,
        customerId: order.customerId || '',
        items: order.items.map(item => ({
          productId: item.productId || '',
          name: item.name,
          qty: item.qty,
          price: item.price,
          lineTotal: item.lineTotal ?? (item.qty * item.price),
        })),
      };
      await actionLogger.recordAction('order', orderId, 'CREATE', cleanPayload, version);

      return {
        id: orderId,
        ...order,
        invoiceNo,  // Use the generated invoice number
        createdAt: now,
        updatedAt: now,
        synced: 0,
      };
    } catch (error) {
      console.error('[OrderRepository] Error creating order:', error);
      throw error;
    }
  }

  /**
   * Delete order
   */
  async delete(invoiceNo: string): Promise<void> {
    try {
      const order = await this.getByInvoice(invoiceNo);
      if (!order) return;

      await database.transaction(async (tx) => {
        // Delete order items (cascade will handle this, but explicit for clarity)
        await tx.executeSql('DELETE FROM order_items WHERE order_id = ?', [order.id]);
        
        // Delete order
        await tx.executeSql('DELETE FROM orders WHERE invoice_no = ?', [invoiceNo]);
      });

      // Add to sync queue
      await this.addToSyncQueue(order.id!, 'DELETE', {});
    } catch (error) {
      console.error('[OrderRepository] Error deleting order:', error);
      throw error;
    }
  }

  /**
   * Cancel order and restore stock
   */
  async cancel(invoiceNo: string): Promise<void> {
    try {
      const order = await this.getByInvoice(invoiceNo);
      if (!order) throw new Error('Order not found');
      if (order.status === 'CANCELLED') throw new Error('Order already cancelled');

      const now = Date.now();

      await database.transaction(async (tx) => {
        // Update order status
        await tx.executeSql(
          'UPDATE orders SET status = ?, updated_at = ?, synced = 0 WHERE invoice_no = ?',
          ['CANCELLED', now, invoiceNo]
        );

        // Restore stock for each item
        for (const item of order.items) {
          if (item.productId) {
            await tx.executeSql(
              'UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?',
              [item.qty, now, item.productId]
            );
          }
        }
      });

      // Add to sync queue
      await this.addToSyncQueue(order.id!, 'UPDATE', { status: 'CANCELLED' });
    } catch (error) {
      console.error('[OrderRepository] Error cancelling order:', error);
      throw error;
    }
  }

  /**
   * Get order items for an order
   */
  private async getOrderItems(orderId: string): Promise<OrderItem[]> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM order_items WHERE order_id = ?',
        [orderId]
      );

      const items: OrderItem[] = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        items.push({
          id: row.id,
          productId: row.product_id,
          name: row.name,
          qty: row.qty,
          price: row.price,
          lineTotal: row.line_total,
        });
      }

      return items;
    } catch (error) {
      console.error('[OrderRepository] Error getting order items:', error);
      return [];
    }
  }

  /**
   * Sync orders from server
   */
  async syncFromServer(orders: any[]): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();
      
      console.log(`[OrderRepository] 🔄 Starting sync with ${orders.length} orders from server`);
      
      // Get current local orders count
      const localResult = await db.executeSql('SELECT COUNT(*) as count FROM orders');
      const localCount = localResult[0].rows.item(0).count;
      console.log(`[OrderRepository] 📊 Current local orders: ${localCount}`);
      
      // Get list of server order invoice numbers (filter out undefined/null)
      const serverInvoiceNos = orders
        .map(o => o.invoiceNo || o.invoice_no)
        .filter(inv => inv != null && inv !== undefined);
      console.log(`[OrderRepository] 🆔 Server order invoices:`, serverInvoiceNos.slice(0, 3), serverInvoiceNos.length > 3 ? `... (${serverInvoiceNos.length} total)` : '');
      
      
      // Delete local orders that don't exist on server anymore
      // BUT ONLY if they're already synced (synced=1)
      // NEVER delete pending local orders (synced=0) - they need to be pushed to server
      if (serverInvoiceNos.length > 0) {
        const placeholders = serverInvoiceNos.map(() => '?').join(',');
        const deleteResult = await db.executeSql(
          `DELETE FROM orders WHERE invoice_no NOT IN (${placeholders}) AND synced = 1`,
          serverInvoiceNos
        );
        console.log(`[OrderRepository] 🗑️  Deleted ${deleteResult[0].rowsAffected || 0} synced orders not on server`);
        
        // Also delete orphaned order items (only for synced orders)
        const deleteItemsResult = await db.executeSql(
          `DELETE FROM order_items WHERE order_id NOT IN (SELECT id FROM orders)`
        );
        console.log(`[OrderRepository] 🗑️  Deleted ${deleteItemsResult[0].rowsAffected || 0} orphaned order items`);
      } else {
        // Server has no orders - this is OK, keep local pending orders
        // They will be pushed to server in next sync
        console.log(`[OrderRepository] ℹ️  Server empty - keeping local pending orders for push`);
      }
      
      // Sync each order
      for (const order of orders) {
        // Use invoice number from server (required field)
        const invoiceNo = order.invoiceNo || order.invoice_no;
        if (!invoiceNo) {
          console.warn('[OrderRepository] ⚠️  Skipping order without invoice number:', order);
          continue;
        }
        
        // Check if order already exists
        const existingResult = await db.executeSql(
          'SELECT id FROM orders WHERE invoice_no = ?',
          [invoiceNo]
        );

        if (existingResult[0].rows.length > 0) {
          // Order already exists, skip it
          console.log(`[OrderRepository] Order ${invoiceNo} already exists, skipping`);
          continue;
        }

        // Insert new order
        await db.executeSql(
          `INSERT INTO orders (
            id, invoice_no, status, payment_type, tax_rate_bps, subtotal, tax_amount, total, customer_id, created_at, updated_at, synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id || order._id,
            invoiceNo,
            order.status,
            order.paymentType,
            order.taxRateBps,
            order.subtotal,
            order.taxAmount,
            order.total,
            order.customerId || null,
            order.createdAt || now,
            order.updatedAt || now,
            1, // synced
          ]
        );

        // Delete existing order items for this order
        await db.executeSql(
          'DELETE FROM order_items WHERE order_id = ?',
          [order.id || order._id]
        );

        // Insert order items
        if (order.items && order.items.length > 0) {
          for (const item of order.items) {
            const itemId = this.generateId();
            // Calculate line_total if not provided
            const lineTotal = item.lineTotal || item.line_total || (item.qty * item.price);
            
            await db.executeSql(
              `INSERT INTO order_items (id, order_id, product_id, name, qty, price, line_total)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                itemId,
                order.id || order._id,
                item.productId || item.product_id || null,
                item.name,
                item.qty,
                item.price,
                lineTotal,
              ]
            );
          }
        }
      }
      
      // Get final count
      const finalResult = await db.executeSql('SELECT COUNT(*) as count FROM orders');
      const finalCount = finalResult[0].rows.item(0).count;
      console.log(`[OrderRepository] ✅ Sync complete: ${finalCount} orders in SQLite`);
    } catch (error) {
      console.error('[OrderRepository] ❌ Error syncing from server:', error);
      throw error;
    }
  }

  /**
   * Mark order as synced
   */
  async markSynced(id: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE orders SET synced = 1 WHERE id = ?',
        [id]
      );
    } catch (error) {
      console.error('[OrderRepository] Error marking as synced:', error);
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
        ['order', entityId, operation, JSON.stringify(payload), Date.now()]
      );
    } catch (error) {
      console.error('[OrderRepository] Error adding to sync queue:', error);
    }
  }

  /**
   * Map database row to Order object
   */
  private async mapRowToOrder(row: any): Promise<Order> {
    const items = await this.getOrderItems(row.id);

    return {
      id: row.id,
      invoiceNo: row.invoice_no,
      status: row.status,
      paymentType: row.payment_type,
      taxRateBps: row.tax_rate_bps,
      subtotal: row.subtotal,
      taxAmount: row.tax_amount,
      total: row.total,
      customerId: row.customer_id,
      items,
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

export const orderRepository = new OrderRepository();
export default orderRepository;
