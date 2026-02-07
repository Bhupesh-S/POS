import { getDatabase } from '../services/database';
import type { User } from '../services/api';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'user_data';

/**
 * Auth Repository
 * Manages authentication tokens and user data in SQLite
 * Replaces AsyncStorage for auth persistence
 */
class AuthRepository {
  /**
   * Get authentication token
   */
  async getToken(): Promise<string | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT value FROM auth_tokens WHERE key = ?',
        [TOKEN_KEY]
      );

      if (result[0].rows.length > 0) {
        return result[0].rows.item(0).value;
      }
      return null;
    } catch (error) {
      console.error('[AuthRepository] Error getting token:', error);
      return null;
    }
  }

  /**
   * Set authentication token
   */
  async setToken(token: string): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();

      await db.executeSql(
        `INSERT OR REPLACE INTO auth_tokens (key, value, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
        [TOKEN_KEY, token, now, now]
      );
    } catch (error) {
      console.error('[AuthRepository] Error setting token:', error);
      throw error;
    }
  }

  /**
   * Remove authentication token
   */
  async removeToken(): Promise<void> {
    try {
      const db = getDatabase();
      await db.executeSql('DELETE FROM auth_tokens WHERE key = ?', [TOKEN_KEY]);
    } catch (error) {
      console.error('[AuthRepository] Error removing token:', error);
      throw error;
    }
  }

  /**
   * Get user data
   */
  async getUser(): Promise<User | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT value FROM auth_tokens WHERE key = ?',
        [USER_KEY]
      );

      if (result[0].rows.length > 0) {
        return JSON.parse(result[0].rows.item(0).value);
      }
      return null;
    } catch (error) {
      console.error('[AuthRepository] Error getting user:', error);
      return null;
    }
  }

  /**
   * Set user data
   */
  async setUser(user: User): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();

      await db.executeSql(
        `INSERT OR REPLACE INTO auth_tokens (key, value, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
        [USER_KEY, JSON.stringify(user), now, now]
      );
    } catch (error) {
      console.error('[AuthRepository] Error setting user:', error);
      throw error;
    }
  }

  /**
   * Remove user data
   */
  async removeUser(): Promise<void> {
    try {
      const db = getDatabase();
      await db.executeSql('DELETE FROM auth_tokens WHERE key = ?', [USER_KEY]);
    } catch (error) {
      console.error('[AuthRepository] Error removing user:', error);
      throw error;
    }
  }

  /**
   * Clear all auth data (token + user)
   */
  async clearAll(): Promise<void> {
    try {
      const db = getDatabase();
      await db.executeSql('DELETE FROM auth_tokens WHERE key IN (?, ?)', [
        TOKEN_KEY,
        USER_KEY,
      ]);
    } catch (error) {
      console.error('[AuthRepository] Error clearing auth data:', error);
      throw error;
    }
  }

  /**
   * Store user credentials for offline login
   */
  async storeUserCredentials(email: string, passwordHash: string, user: User): Promise<void> {
    try {
      const db = getDatabase();
      const now = Date.now();
      
      await db.executeSql(
        `INSERT OR REPLACE INTO users (id, email, password_hash, name, role, created_at, updated_at, synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, email.toLowerCase(), passwordHash, user.name, user.role, now, now, 1]
      );
      
      console.log('[AuthRepository] User credentials stored for offline login');
    } catch (error) {
      console.error('[AuthRepository] Error storing user credentials:', error);
      throw error;
    }
  }

  /**
   * Verify credentials for offline login
   */
  async verifyOfflineCredentials(email: string, passwordHash: string): Promise<User | null> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT * FROM users WHERE email = ? AND password_hash = ?',
        [email.toLowerCase(), passwordHash]
      );
      
      if (result[0].rows.length > 0) {
        const row = result[0].rows.item(0);
        console.log('[AuthRepository] Offline credentials verified');
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
        };
      }
      
      console.log('[AuthRepository] Offline credentials invalid');
      return null;
    } catch (error) {
      console.error('[AuthRepository] Error verifying offline credentials:', error);
      return null;
    }
  }

  /**
   * Check if user exists locally
   */
  async userExistsLocally(email: string): Promise<boolean> {
    try {
      const db = getDatabase();
      const result = await db.executeSql(
        'SELECT id FROM users WHERE email = ?',
        [email.toLowerCase()]
      );
      return result[0].rows.length > 0;
    } catch (error) {
      console.error('[AuthRepository] Error checking user existence:', error);
      return false;
    }
  }
}

export const authRepository = new AuthRepository();
export default authRepository;
