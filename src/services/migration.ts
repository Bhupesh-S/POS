import database from './database';
import { authRepository } from '../repositories/AuthRepository';

const MIGRATION_NAME = 'async_storage_to_sqlite_v1';

/**
 * Migration Service
 * Handles one-time migration from AsyncStorage to SQLite
 * 
 * NOTE: AsyncStorage has been removed from the project.
 * For new installs, this just marks the migration as complete.
 * For existing users who already migrated, this is a no-op.
 */
class MigrationService {
  /**
   * Check if migration has already been completed
   */
  async isMigrationComplete(): Promise<boolean> {
    try {
      return await database.hasMigration(MIGRATION_NAME);
    } catch (error) {
      console.error('[Migration] Error checking migration status:', error);
      return false;
    }
  }

  /**
   * Run migration from AsyncStorage to SQLite
   * This is a one-time operation that runs on first launch after update
   * 
   * Since AsyncStorage has been removed, this now just marks the migration
   * as complete for new installs.
   */
  async runMigration(): Promise<{ success: boolean; error?: string }> {
    try {
      console.log('[Migration] Checking migration status...');

      // Check if already migrated
      const isComplete = await this.isMigrationComplete();
      if (isComplete) {
        console.log('[Migration] Already completed, skipping');
        return { success: true };
      }

      // For new installs (no AsyncStorage data to migrate), just mark as complete
      console.log('[Migration] New install detected, marking migration as complete...');
      
      await database.transaction(async (tx) => {
        // Record migration completion
        await tx.executeSql(
          'INSERT INTO migrations (version, name, executed_at) VALUES (?, ?, ?)',
          [1, MIGRATION_NAME, Date.now()]
        );
      });

      console.log('[Migration] Migration marked as complete');
      return { success: true };
    } catch (error: any) {
      console.error('[Migration] Migration failed:', error);
      return {
        success: false,
        error: error.message || 'Migration failed',
      };
    }
  }

  /**
   * Get migration status for UI display
   */
  async getMigrationStatus(): Promise<{
    isComplete: boolean;
  }> {
    try {
      const isComplete = await this.isMigrationComplete();
      
      return {
        isComplete,
      };
    } catch (error) {
      console.error('[Migration] Error getting migration status:', error);
      return {
        isComplete: false,
      };
    }
  }

  /**
   * Force re-run migration (for testing/debugging)
   */
  async forceMigration(): Promise<{ success: boolean; error?: string }> {
    try {
      // Delete migration record
      await database.executeSql(
        'DELETE FROM migrations WHERE name = ?',
        [MIGRATION_NAME]
      );

      // Run migration
      return await this.runMigration();
    } catch (error: any) {
      console.error('[Migration] Force migration failed:', error);
      return {
        success: false,
        error: error.message || 'Force migration failed',
      };
    }
  }
}

export const migrationService = new MigrationService();
export default migrationService;
