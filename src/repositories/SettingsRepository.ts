import { getDatabase } from '../services/database';
import database from '../services/database';

export interface Settings {
  id?: string;
  companyName: string;
  address: string;
  phone: string;
  email: string;
  taxRateBps: number;
  currency: string;
  terms: string;
  createdAt?: number;
  updatedAt?: number;
  synced?: number;
}

/**
 * Settings Repository
 * Manages application settings in SQLite (singleton)
 */
class SettingsRepository {
  /**
   * Get settings (singleton)
   */
  async get(): Promise<Settings | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql('SELECT * FROM settings LIMIT 1');

      if (result[0].rows.length > 0) {
        const row = result[0].rows.item(0);
        return {
          id: row.id,
          companyName: row.company_name,
          address: row.address,
          phone: row.phone,
          email: row.email,
          taxRateBps: row.tax_rate_bps,
          currency: row.currency,
          terms: row.terms,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          synced: row.synced,
        };
      }

      // Create default settings if none exist
      return await this.createDefault();
    } catch (error) {
      console.error('[SettingsRepository] Error getting settings:', error);
      return null;
    }
  }

  /**
   * Update settings
   */
  async update(settings: Partial<Settings>): Promise<Settings | null> {
    try {
      const existing = await this.get();
      const id = existing?.id || this.generateId();
      const now = Date.now();

      const companyName = settings.companyName ?? existing?.companyName ?? 'My Awesome POS';
      const address = settings.address ?? existing?.address ?? '';
      const phone = settings.phone ?? existing?.phone ?? '';
      const email = settings.email ?? existing?.email ?? '';
      const taxRateBps = settings.taxRateBps ?? existing?.taxRateBps ?? 1800;
      const currency = settings.currency ?? existing?.currency ?? 'INR';
      const terms = settings.terms ?? existing?.terms ?? '';

      await database.executeSql(
        `INSERT OR REPLACE INTO settings (
          id, company_name, address, phone, email, tax_rate_bps, currency, terms, created_at, updated_at, synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          companyName,
          address,
          phone,
          email,
          taxRateBps,
          currency,
          terms,
          existing?.createdAt || now,
          now,
          0, // not synced
        ]
      );

      // Add to sync queue
      await this.addToSyncQueue(id, 'UPDATE', settings);

      return await this.get();
    } catch (error) {
      console.error('[SettingsRepository] Error updating settings:', error);
      throw error;
    }
  }

  /**
   * Create default settings
   */
  private async createDefault(): Promise<Settings> {
    const id = this.generateId();
    const now = Date.now();

    const defaultSettings: Settings = {
      id,
      companyName: 'My Awesome POS',
      address: '',
      phone: '',
      email: '',
      taxRateBps: 1800,
      currency: 'INR',
      terms: '',
      createdAt: now,
      updatedAt: now,
      synced: 0,
    };

    await database.executeSql(
      `INSERT INTO settings (
        id, company_name, address, phone, email, tax_rate_bps, currency, terms, created_at, updated_at, synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        defaultSettings.companyName,
        defaultSettings.address,
        defaultSettings.phone,
        defaultSettings.email,
        defaultSettings.taxRateBps,
        defaultSettings.currency,
        defaultSettings.terms,
        now,
        now,
        0,
      ]
    );

    return defaultSettings;
  }

  /**
   * Sync settings from server
   */
  async syncFromServer(settings: any): Promise<void> {
    try {
      const id = this.generateId();
      const now = Date.now();

      await database.executeSql(
        `INSERT OR REPLACE INTO settings (
          id, company_name, address, phone, email, tax_rate_bps, currency, terms, created_at, updated_at, synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          settings.companyName,
          settings.address,
          settings.phone,
          settings.email,
          settings.taxRateBps,
          settings.currency,
          settings.terms,
          now,
          now,
          1, // synced
        ]
      );
    } catch (error) {
      console.error('[SettingsRepository] Error syncing from server:', error);
      throw error;
    }
  }

  /**
   * Mark settings as synced
   */
  async markSynced(): Promise<void> {
    try {
      await database.executeSql('UPDATE settings SET synced = 1');
    } catch (error) {
      console.error('[SettingsRepository] Error marking as synced:', error);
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
        ['settings', entityId, operation, JSON.stringify(payload), Date.now()]
      );
    } catch (error) {
      console.error('[SettingsRepository] Error adding to sync queue:', error);
    }
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

export const settingsRepository = new SettingsRepository();
export default settingsRepository;
