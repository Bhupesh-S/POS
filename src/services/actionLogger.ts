import database from './database';

/**
 * Action Logger Service
 * Records all user actions to action_log table for event sourcing
 */
class ActionLogger {
  /**
   * Generate unique action ID
   */
  private generateActionId(): string {
    return `action_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Record a user action
   */
  async recordAction(
    entityType: string,
    entityId: string,
    actionType: 'CREATE' | 'UPDATE' | 'DELETE',
    payload: any,
    version: number
  ): Promise<string> {
    try {
      const actionId = this.generateActionId();
      const timestamp = Date.now();

      await database.executeSql(
        `INSERT INTO action_log (
          id, entity_type, entity_id, action_type, payload, version, timestamp, state, retry_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          actionId,
          entityType,
          entityId,
          actionType,
          JSON.stringify(payload),
          version,
          timestamp,
          'pending',
          0,
        ]
      );

      console.log(`[ActionLogger] ✅ Recorded ${actionType} action for ${entityType}:${entityId} (v${version})`);
      return actionId;
    } catch (error) {
      console.error('[ActionLogger] Error recording action:', error);
      throw error;
    }
  }

  /**
   * Get all pending actions (for sync)
   */
  async getPendingActions(): Promise<any[]> {
    try {
      const result = await database.executeSql(
        'SELECT * FROM action_log WHERE state = ? ORDER BY timestamp ASC',
        ['pending']
      );

      const actions: any[] = [];
      for (let i = 0; i < result.rows.length; i++) {
        const row = result.rows.item(i);
        actions.push({
          id: row.id,
          entityType: row.entity_type,
          entityId: row.entity_id,
          actionType: row.action_type,
          payload: JSON.parse(row.payload),
          version: row.version,
          timestamp: row.timestamp,
          retryCount: row.retry_count,
        });
      }

      return actions;
    } catch (error) {
      console.error('[ActionLogger] Error getting pending actions:', error);
      return [];
    }
  }

  /**
   * Get failed actions (for user review)
   */
  async getFailedActions(): Promise<any[]> {
    try {
      const result = await database.executeSql(
        'SELECT * FROM action_log WHERE state = ? ORDER BY timestamp DESC',
        ['failed']
      );

      const actions: any[] = [];
      for (let i = 0; i < result.rows.length; i++) {
        const row = result.rows.item(i);
        actions.push({
          id: row.id,
          entityType: row.entity_type,
          entityId: row.entity_id,
          actionType: row.action_type,
          payload: JSON.parse(row.payload),
          version: row.version,
          timestamp: row.timestamp,
          retryCount: row.retry_count,
          errorMessage: row.error_message,
          lastAttempt: row.last_attempt,
        });
      }

      return actions;
    } catch (error) {
      console.error('[ActionLogger] Error getting failed actions:', error);
      return [];
    }
  }

  /**
   * Mark action as completed
   */
  async markCompleted(actionId: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE action_log SET state = ?, last_attempt = ? WHERE id = ?',
        ['completed', Date.now(), actionId]
      );
      console.log(`[ActionLogger] ✅ Action ${actionId} marked as completed`);
    } catch (error) {
      console.error('[ActionLogger] Error marking action completed:', error);
    }
  }

  /**
   * Mark action as failed (NEVER delete)
   */
  async markFailed(actionId: string, errorMessage: string): Promise<void> {
    try {
      await database.executeSql(
        `UPDATE action_log 
         SET state = ?, error_message = ?, last_attempt = ?, retry_count = retry_count + 1 
         WHERE id = ?`,
        ['failed', errorMessage, Date.now(), actionId]
      );
      console.log(`[ActionLogger] ⚠️  Action ${actionId} marked as failed (kept for retry)`);
    } catch (error) {
      console.error('[ActionLogger] Error marking action failed:', error);
    }
  }

  /**
   * Retry a failed action
   */
  async retryAction(actionId: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE action_log SET state = ?, retry_count = 0, error_message = NULL WHERE id = ?',
        ['pending', actionId]
      );
      console.log(`[ActionLogger] 🔄 Action ${actionId} queued for retry`);
    } catch (error) {
      console.error('[ActionLogger] Error retrying action:', error);
    }
  }

  /**
   * Retry all failed actions
   */
  async retryAllFailed(): Promise<number> {
    try {
      const result = await database.executeSql(
        'UPDATE action_log SET state = ?, retry_count = 0, error_message = NULL WHERE state = ?',
        ['pending', 'failed']
      );
      const count = result.rowsAffected || 0;
      console.log(`[ActionLogger] 🔄 ${count} failed actions queued for retry`);
      return count;
    } catch (error) {
      console.error('[ActionLogger] Error retrying all failed:', error);
      return 0;
    }
  }

  /**
   * Dismiss a failed action (explicit user choice only)
   */
  async dismissAction(actionId: string): Promise<void> {
    try {
      await database.executeSql(
        'UPDATE action_log SET state = ? WHERE id = ?',
        ['dismissed', actionId]
      );
      console.log(`[ActionLogger] 🗑️  Action ${actionId} dismissed by user`);
    } catch (error) {
      console.error('[ActionLogger] Error dismissing action:', error);
    }
  }

  /**
   * Get action statistics
   */
  async getStats(): Promise<{ pending: number; failed: number; completed: number }> {
    try {
      const result = await database.executeSql(
        `SELECT 
          SUM(CASE WHEN state = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN state = 'failed' THEN 1 ELSE 0 END) as failed,
          SUM(CASE WHEN state = 'completed' THEN 1 ELSE 0 END) as completed
         FROM action_log`
      );

      const row = result.rows.item(0);
      return {
        pending: row.pending || 0,
        failed: row.failed || 0,
        completed: row.completed || 0,
      };
    } catch (error) {
      console.error('[ActionLogger] Error getting stats:', error);
      return { pending: 0, failed: 0, completed: 0 };
    }
  }
}

export const actionLogger = new ActionLogger();
export default actionLogger;
