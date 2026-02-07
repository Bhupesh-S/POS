import SQLite from 'react-native-sqlite-storage';

// Enable promise API
SQLite.enablePromise(true);

const DATABASE_NAME = 'pos.db';
const DATABASE_VERSION = 1;

let dbInstance: SQLite.SQLiteDatabase | null = null;

/**
 * SQLite Database Service
 * Provides centralized database access, schema management, and transaction utilities
 */
class DatabaseService {
  private db: SQLite.SQLiteDatabase | null = null;

  /**
   * Initialize database connection and create schema if needed
   */
  async initialize(): Promise<void> {
    try {
      console.log('[Database] Initializing database...');
      
      // Open database connection
      this.db = await SQLite.openDatabase({
        name: DATABASE_NAME,
        location: 'default',
      });

      console.log('[Database] Connection established');

      // Create schema if not exists
      await this.createSchema();

      // Check and run migrations
      await this.runMigrations();

      dbInstance = this.db;
      console.log('[Database] Initialization complete');
    } catch (error) {
      console.error('[Database] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Get database instance
   */
  getDatabase(): SQLite.SQLiteDatabase {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Create database schema
   */
  private async createSchema(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    console.log('[Database] Creating schema...');

    // Create tables first
    const tableSchemas = [
      // Users table

      // Products table
      `CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT,
        price REAL NOT NULL,
        stock INTEGER DEFAULT 0,
        sku TEXT UNIQUE,
        barcode TEXT UNIQUE,
        cost REAL DEFAULT 0,
        gst_rate_bps INTEGER DEFAULT 0,
        active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Categories table
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Customers table
      `CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT,
        email TEXT,
        address TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Orders table
      `CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        invoice_no TEXT UNIQUE NOT NULL,
        status TEXT DEFAULT 'PAID',
        payment_type TEXT DEFAULT 'CASH',
        tax_rate_bps INTEGER DEFAULT 0,
        subtotal REAL NOT NULL,
        tax_amount REAL NOT NULL,
        total REAL NOT NULL,
        customer_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Order Items table
      `CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        product_id TEXT,
        name TEXT NOT NULL,
        qty INTEGER NOT NULL,
        price REAL NOT NULL,
        line_total REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      )`,

      // Ledger Entries table
      `CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        order_id TEXT,
        invoice_no TEXT,
        amount REAL DEFAULT 0,
        customer_id TEXT,
        payment_type TEXT DEFAULT 'CASH',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Settings table
      `CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY,
        company_name TEXT DEFAULT 'My Awesome POS',
        address TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        tax_rate_bps INTEGER DEFAULT 1800,
        currency TEXT DEFAULT 'INR',
        terms TEXT DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Auth tokens table (replaces AsyncStorage)
      `CREATE TABLE IF NOT EXISTS auth_tokens (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,

      // Users table for offline authentication
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT DEFAULT 'user',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      )`,

      // Migration tracking
      `CREATE TABLE IF NOT EXISTS migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        version INTEGER NOT NULL,
        name TEXT NOT NULL,
        executed_at INTEGER NOT NULL
      )`,

      // Sync queue for offline changes (old system - will be deprecated)
      `CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        attempts INTEGER DEFAULT 0
      )`,

      // Action log for event sourcing (new system)
      `CREATE TABLE IF NOT EXISTS action_log (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action_type TEXT NOT NULL,
        payload TEXT NOT NULL,
        version INTEGER NOT NULL,
        timestamp INTEGER NOT NULL,
        state TEXT DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        error_message TEXT,
        last_attempt INTEGER
      )`,

      `CREATE INDEX IF NOT EXISTS idx_action_log_state ON action_log(state)`,
      `CREATE INDEX IF NOT EXISTS idx_action_log_timestamp ON action_log(timestamp)`,
    ];

    // Execute all table creation statements
    try {
      for (let i = 0; i < tableSchemas.length; i++) {
        const sql = tableSchemas[i];
        console.log(`[Database] Creating table ${i + 1}/${tableSchemas.length}...`);
        
        // Debug: Show users table SQL
        if (sql.includes('CREATE TABLE IF NOT EXISTS users')) {
          console.log('[Database] Users table SQL:', sql);
        }
        
        await this.db.executeSql(sql);
      }
      console.log('[Database] All tables created successfully');
      
      // Debug: Verify users table schema
      const tableInfo = await this.db.executeSql("PRAGMA table_info(users)");
      console.log('[Database] Users table columns:', tableInfo[0].rows.length);
      for (let i = 0; i < tableInfo[0].rows.length; i++) {
        const col = tableInfo[0].rows.item(i);
        console.log(`[Database]   - ${col.name} (${col.type})`);
      }
    } catch (error) {
      console.error('[Database] Error creating tables:', error);
      throw error;
    }

    // Create indexes after tables are created
    const indexSchemas = [
      'CREATE INDEX IF NOT EXISTS idx_products_category ON products(category)',
      'CREATE INDEX IF NOT EXISTS idx_products_active ON products(active)',
      'CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id)',
      'CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)',
      'CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)',
      'CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id)',
    ];

    // Execute all index creation statements
    try {
      for (let i = 0; i < indexSchemas.length; i++) {
        const sql = indexSchemas[i];
        console.log(`[Database] Creating index ${i + 1}/${indexSchemas.length}...`);
        await this.db.executeSql(sql);
      }
      console.log('[Database] All indexes created successfully');
    } catch (error) {
      console.error('[Database] Error creating indexes:', error);
      throw error;
    }

    console.log('[Database] Schema created successfully');
  }

  /**
   * Run database migrations
   */
  private async runMigrations(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    // Check current version
    const result = await this.db.executeSql(
      'SELECT MAX(version) as version FROM migrations'
    );

    const currentVersion = result[0].rows.item(0)?.version || 0;

    if (currentVersion < DATABASE_VERSION) {
      console.log(`[Database] Running migrations from v${currentVersion} to v${DATABASE_VERSION}`);
      
      // Migration 1: Add version tracking columns for event sourcing
      if (currentVersion < 1) {
        console.log('[Database] Running migration 1: Add version tracking columns');
        
        try {
          // Add columns to products table
          await this.db.executeSql('ALTER TABLE products ADD COLUMN version INTEGER DEFAULT 1');
          await this.db.executeSql('ALTER TABLE products ADD COLUMN state TEXT DEFAULT "synced"');
          await this.db.executeSql('ALTER TABLE products ADD COLUMN last_sync_time INTEGER');
          
          // Add columns to customers table
          await this.db.executeSql('ALTER TABLE customers ADD COLUMN version INTEGER DEFAULT 1');
          await this.db.executeSql('ALTER TABLE customers ADD COLUMN state TEXT DEFAULT "synced"');
          await this.db.executeSql('ALTER TABLE customers ADD COLUMN last_sync_time INTEGER');
          
          // Add columns to orders table
          await this.db.executeSql('ALTER TABLE orders ADD COLUMN version INTEGER DEFAULT 1');
          await this.db.executeSql('ALTER TABLE orders ADD COLUMN state TEXT DEFAULT "synced"');
          await this.db.executeSql('ALTER TABLE orders ADD COLUMN last_sync_time INTEGER');
          
          // Add columns to categories table
          await this.db.executeSql('ALTER TABLE categories ADD COLUMN version INTEGER DEFAULT 1');
          await this.db.executeSql('ALTER TABLE categories ADD COLUMN state TEXT DEFAULT "synced"');
          await this.db.executeSql('ALTER TABLE categories ADD COLUMN last_sync_time INTEGER');
          
          // Record migration
          await this.db.executeSql(
            'INSERT INTO migrations (version, name, executed_at) VALUES (?, ?, ?)',
            [1, 'add_version_tracking_columns', Date.now()]
          );
          
          console.log('[Database] ✅ Migration 1 complete: Version tracking columns added');
        } catch (error) {
          console.error('[Database] Migration 1 failed:', error);
          throw error;
        }
      }
      
      console.log('[Database] Migrations complete');
    }
  }

  /**
   * Execute a transaction
   */
  async transaction<T>(
    callback: (tx: SQLite.Transaction) => Promise<T>
  ): Promise<T> {
    if (!this.db) throw new Error('Database not initialized');

    return new Promise((resolve, reject) => {
      this.db!.transaction(
        async (tx) => {
          try {
            const result = await callback(tx);
            resolve(result);
          } catch (error) {
            reject(error);
          }
        },
        (error) => {
          console.error('[Database] Transaction failed:', error);
          reject(error);
        }
      );
    });
  }

  /**
   * Execute SQL query
   */
  async executeSql(
    sql: string,
    params: any[] = []
  ): Promise<SQLite.ResultSet> {
    if (!this.db) throw new Error('Database not initialized');

    const results = await this.db.executeSql(sql, params);
    return results[0];
  }

  /**
   * Execute multiple SQL statements in a transaction
   */
  async executeBatch(statements: Array<{ sql: string; params?: any[] }>): Promise<void> {
    await this.transaction(async (tx) => {
      for (const stmt of statements) {
        await tx.executeSql(stmt.sql, stmt.params || []);
      }
    });
  }

  /**
   * Check if migration has been executed
   */
  async hasMigration(name: string): Promise<boolean> {
    const result = await this.executeSql(
      'SELECT COUNT(*) as count FROM migrations WHERE name = ?',
      [name]
    );
    return result.rows.item(0).count > 0;
  }

  /**
   * Record migration execution
   */
  async recordMigration(version: number, name: string): Promise<void> {
    await this.executeSql(
      'INSERT INTO migrations (version, name, executed_at) VALUES (?, ?, ?)',
      [version, name, Date.now()]
    );
  }

  /**
   * Close database connection
   */
  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
      dbInstance = null;
      console.log('[Database] Connection closed');
    }
  }

  /**
   * Drop all tables (for testing/reset)
   */
  async dropAllTables(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const tables = [
      'users',
      'products',
      'categories',
      'customers',
      'orders',
      'order_items',
      'ledger_entries',
      'settings',
      'auth_tokens',
      'migrations',
      'sync_queue',
    ];

    for (const table of tables) {
      await this.executeSql(`DROP TABLE IF EXISTS ${table}`);
    }

    console.log('[Database] All tables dropped');
  }
}

// Export singleton instance
export const database = new DatabaseService();

// Export database instance getter
export const getDatabase = (): SQLite.SQLiteDatabase => {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call database.initialize() first.');
  }
  return dbInstance;
};

export default database;
