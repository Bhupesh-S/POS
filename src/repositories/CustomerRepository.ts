import { getDatabase } from '../services/database';
import database from '../services/database';

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  createdAt?: number;
  updatedAt?: number;
  synced?: number;
}

/**
 * Customer Repository
 * Manages customer data in SQLite
 */
class CustomerRepository {
  /**
   * Get all customers with optional search
   */
  async getAll(query?: string): Promise<Customer[]> {
    try {
      const db = getDatabase();
      let sql = 'SELECT * FROM customers';
      const params: any[] = [];

      if (query) {
        sql += ' WHERE name LIKE ? OR phone LIKE ? OR email LIKE ?';
        const searchTerm = `%${query}%`;
        params.push(searchTerm, searchTerm, searchTerm);
      }

      sql += ' ORDER BY name ASC';

      const result = await db.executeSql(sql, params);
      const customers: Customer[] = [];

      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        customers.push(this.mapRowToCustomer(row));
      }

      return customers;
    } catch (error) {
      console.error('[CustomerRepository] Error getting customers:', error);
      return [];
    }
  }

  /**
   * Get customer by ID
   */
  async getById(id: string): Promise<Customer | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM customers WHERE id = ?',
        [id]
      );

      if (result[0].rows.length > 0) {
        return this.mapRowToCustomer(result[0].rows.item(0));
      }
      return null;
    } catch (error) {
      console.error('[CustomerRepository] Error getting customer:', error);
      return null;
    }
  }

  /**
   * Create new customer
   */
  async create(customer: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>): Promise<Customer> {
    try {
      const id = this.generateId();
      const now = Date.now();
      const version = 1;

      await database.executeSql(
        `INSERT INTO customers (id, name, phone, email, address, created_at, updated_at, synced, version, state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          customer.name,
          customer.phone || null,
          customer.email || null,
          customer.address || null,
          now,
          now,
          0,
          version,
          'pending',
        ]
      );

      // Write to action_log
      // Clean payload: remove local SQLite ID
      const { actionLogger } = await import('../services/actionLogger');
      const cleanPayload = {
        name: customer.name,
        phone: customer.phone || '',
        email: customer.email || '',
        address: customer.address || '',
      };
      await actionLogger.recordAction('customer', id, 'CREATE', cleanPayload, version);

      return {
        id,
        ...customer,
        createdAt: now,
        updatedAt: now,
        synced: 0,
      };
    } catch (error) {
      console.error('[CustomerRepository] Error creating customer:', error);
      throw error;
    }
  }

  /**
   * Update customer
   */
  async update(id: string, updates: Partial<Customer>): Promise<Customer | null> {
    try {
      const now = Date.now();
      const fields: string[] = [];
      const params: any[] = [];

      if (updates.name !== undefined) {
        fields.push('name = ?');
        params.push(updates.name);
      }
      if (updates.phone !== undefined) {
        fields.push('phone = ?');
        params.push(updates.phone);
      }
      if (updates.email !== undefined) {
        fields.push('email = ?');
        params.push(updates.email);
      }
      if (updates.address !== undefined) {
        fields.push('address = ?');
        params.push(updates.address);
      }

      fields.push('updated_at = ?', 'synced = ?', 'version = version + 1', 'state = ?');
      params.push(now, 0, 'pending');
      params.push(id);

      const sql = `UPDATE customers SET ${fields.join(', ')} WHERE id = ?`;
      await database.executeSql(sql, params);

      const result = await database.executeSql('SELECT version FROM customers WHERE id = ?', [id]);
      const newVersion = result.rows.item(0)?.version || 1;

      // Write to action_log
      const { actionLogger } = await import('../services/actionLogger');
      await actionLogger.recordAction('customer', id, 'UPDATE', updates, newVersion);

      return await this.getById(id);
    } catch (error) {
      console.error('[CustomerRepository] Error updating customer:', error);
      throw error;
    }
  }

  /**
   * Get customer order history
   */
  async getOrderHistory(customerId: string): Promise<any[]> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        `SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC`,
        [customerId]
      );

      const orders: any[] = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        orders.push({
          invoiceNo: row.invoice_no,
          date: row.created_at,
          subtotal: row.subtotal,
          taxAmount: row.tax_amount,
          total: row.total,
          status: row.status,
        });
      }

      return orders;
    } catch (error) {
      console.error('[CustomerRepository] Error getting order history:', error);
      return [];
    }
  }

  /**
   * Sync customers from server
   */
  async syncFromServer(customers: any[]): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();
      
      // Get list of server customer IDs
      const serverIds = customers.map(c => c.id);
      
      // Delete local customers that don't exist on server anymore
      if (serverIds.length > 0) {
        const placeholders = serverIds.map(() => '?').join(',');
        await db.executeSql(
          `DELETE FROM customers WHERE id NOT IN (${placeholders})`,
          serverIds
        );
      } else {
        await db.executeSql('DELETE FROM customers');
      }
      
      // Execute each insert/update sequentially to avoid transaction issues
      for (const customer of customers) {
        await db.executeSql(
          `INSERT OR REPLACE INTO customers (id, name, phone, email, address, created_at, updated_at, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer.id,
            customer.name,
            customer.phone || null,
            customer.email || null,
            customer.address || null,
            now,
            now,
            1,
          ]
        );
      }
      
      console.log(`[CustomerRepository] Synced ${customers.length} customers from server`);
    } catch (error) {
      console.error('[CustomerRepository] Error syncing from server:', error);
      throw error;
    }
  }

  /**
   * Mark customer as synced
   */
  async markSynced(id: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE customers SET synced = 1 WHERE id = ?',
        [id]
      );
    } catch (error) {
      console.error('[CustomerRepository] Error marking as synced:', error);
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
        ['customer', entityId, operation, JSON.stringify(payload), Date.now()]
      );
    } catch (error) {
      console.error('[CustomerRepository] Error adding to sync queue:', error);
    }
  }

  /**
   * Map database row to Customer object
   */
  private mapRowToCustomer(row: any): Customer {
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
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

export const customerRepository = new CustomerRepository();
export default customerRepository;
