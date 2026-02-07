import { Platform } from 'react-native';
import { authRepository } from '../repositories/AuthRepository';
import { productRepository } from '../repositories/ProductRepository';
import { categoryRepository } from '../repositories/CategoryRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { orderRepository } from '../repositories/OrderRepository';
import { settingsRepository } from '../repositories/SettingsRepository';

// API Configuration
// For Android emulator: 10.0.2.2 maps to host machine's localhost
// For iOS simulator: localhost works directly
export const API_BASE_URL = 'https://pos-backend-zxuj.onrender.com';

// Types
export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface ApiError {
  error: string;
}

// Token Management (now using SQLite via AuthRepository)
export const tokenManager = {
  async getToken(): Promise<string | null> {
    return await authRepository.getToken();
  },

  async setToken(token: string): Promise<void> {
    await authRepository.setToken(token);
  },

  async removeToken(): Promise<void> {
    await authRepository.removeToken();
  },

  async getUser(): Promise<User | null> {
    return await authRepository.getUser();
  },

  async setUser(user: User): Promise<void> {
    await authRepository.setUser(user);
  },

  async removeUser(): Promise<void> {
    await authRepository.removeUser();
  },

  async clearAll(): Promise<void> {
    await authRepository.clearAll();
  },
};

// Session management callback
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedCallback(callback: () => void) {
  onUnauthorized = callback;
}

// API Request Helper
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await tokenManager.getToken();
  
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> || {}),
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // Handle 401 Unauthorized - token expired or invalid
    if (response.status === 401) {
      // Clear tokens
      await tokenManager.clearAll();
      // Trigger logout callback if set
      if (onUnauthorized) {
        onUnauthorized();
      }
      const errorData: ApiError = await response.json().catch(() => ({
        error: 'Unauthorized - Please login again',
      }));
      throw new Error(errorData.error || 'Session expired. Please login again.');
    }

    if (!response.ok) {
      const errorData: ApiError = await response.json().catch(() => ({
        error: 'Network error',
      }));
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error: any) {
    // Provide more detailed error messages for network issues
    if (error.message === 'Network request failed' || error.message.includes('Failed to fetch') || error.message === 'Network error') {
      const offlineError = new Error('OFFLINE_MODE');
      (offlineError as any).isNetworkError = true;
      throw offlineError;
    }
    if (error.message.includes('timeout')) {
      const timeoutError = new Error('OFFLINE_MODE');
      (timeoutError as any).isNetworkError = true;
      throw timeoutError;
    }
    throw error;
  }
}

// API Methods
export const api = {
  // Health Check
  async healthCheck(): Promise<{ ok: boolean }> {
    return await apiRequest('/health');
  },

  // Authentication
  async login(email: string, password: string): Promise<AuthResponse> {
    // Create a simple hash for password (Base64 for demo - use proper hashing in production)
    // Simple Base64 encoding for React Native
    const passwordHash = password.split('').map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    
    try {
      // Try online login first
      console.log('[API] Attempting online login...');
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const errorData: ApiError = await response.json().catch(() => ({
          error: 'Login failed',
        }));
        throw new Error(errorData.error || 'Login failed');
      }

      const data: AuthResponse = await response.json();
      
      // Store credentials for offline use
      try {
        await authRepository.storeUserCredentials(email, passwordHash, data.user);
      } catch (dbError) {
        // Log the error but don't fail the login
        console.error('[API] Failed to store credentials for offline use:', dbError);
        // User is still logged in, just won't have offline access
      }
      
      // Store token and user
      await tokenManager.setToken(data.token);
      await tokenManager.setUser(data.user);
      
      console.log('[API] Online login successful');
      
      // Trigger initial data sync for offline mode
      console.log('[API] Starting initial data sync...');
      this.initialDataSync().catch(error => {
        console.error('[API] Initial data sync failed:', error);
        // Don't fail login if sync fails
      });
      
      return data;
    } catch (error: any) {
      // If network error, try offline login
      if (error.message === 'Network request failed' || error.message.includes('Failed to fetch')) {
        console.log('[API] Network unavailable, attempting offline login...');
        
        const user = await authRepository.verifyOfflineCredentials(email, passwordHash);
        
        if (user) {
          // Generate a local token for offline session
          const offlineToken = `offline_${Date.now()}_${user.id}`;
          await tokenManager.setToken(offlineToken);
          await tokenManager.setUser(user);
          
          console.log('[API] ✅ Offline login successful');
          return { token: offlineToken, user };
        } else {
          // Check if user exists locally but wrong password
          const userExists = await authRepository.userExistsLocally(email);
          if (userExists) {
            throw new Error('Invalid password');
          } else {
            throw new Error('Please connect to internet for first-time login');
          }
        }
      }
      
      // Re-throw other errors (invalid credentials, etc.)
      throw error;
    }
  },

  async signup(name: string, email: string, password: string): Promise<AuthResponse> {
    // Signup doesn't require auth token, so we make a direct request
    const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, email, password }),
    });

    if (!response.ok) {
      const errorData: ApiError = await response.json().catch(() => ({
        error: 'Signup failed',
      }));
      throw new Error(errorData.error || 'Signup failed');
    }

    const data: AuthResponse = await response.json();
    await tokenManager.setToken(data.token);
    await tokenManager.setUser(data.user);
    return data;
  },

  async getCurrentUser(): Promise<{ user: User }> {
    return await apiRequest('/api/auth/me');
  },
  async logout(): Promise<void> {
    await tokenManager.clearAll();
  },

  // Products (Online-First)
  async getProducts(query?: string, category?: string): Promise<{ products: any[] }> {
    try {
      // 1. Try to fetch from backend first (online-first)
      const params = new URLSearchParams();
      if (query) params.append('q', query);
      if (category && category !== 'All') params.append('category', category);
      const queryString = params.toString();
      
      console.log('[API] Fetching products from server...');
      const response: any = await apiRequest(`/api/products${queryString ? `?${queryString}` : ''}`);
      
      // 2. Update SQLite with fresh data from server
      if (response.products) {
        await productRepository.syncFromServer(response.products);
        console.log('[API] ✅ Using live data from server');
        return response;
      }
      
      return { products: [] };
    } catch (error: any) {
      // 3. Network error - fall back to SQLite (offline mode)
      if (error.isNetworkError) {
        console.log('[API] 📴 Offline - using local products from SQLite');
        const localProducts = await productRepository.getAll(query, category);
        return { products: localProducts };
      } else if (error.message === 'Unauthorized' || error.message.includes('401')) {
        console.log('[API] Session expired, using local products');
        const localProducts = await productRepository.getAll(query, category);
        return { products: localProducts };
      } else {
        console.warn('[API] Error fetching products:', error.message);
        // For other errors, also fall back to local data
        const localProducts = await productRepository.getAll(query, category);
        return { products: localProducts };
      }
    }
  },

  async createProduct(product: any): Promise<{ product: any }> {
    // 1. Create in SQLite immediately
    const created = await productRepository.create(product);

    // 2. Sync will happen via sync queue
    return { product: created };
  },

  async updateProduct(id: string, product: any): Promise<{ product: any }> {
    // 1. Update in SQLite immediately
    const updated = await productRepository.update(id, product);

    // 2. Sync will happen via sync queue
    return { product: updated };
  },

  async deleteProduct(id: string): Promise<void> {
    // 1. Delete in SQLite immediately (soft delete)
    await productRepository.delete(id);

    // 2. Sync will happen via sync queue
  },

  // Categories (Offline-First)
  async getCategories(): Promise<{ categories: any[] }> {
    const localCategories = await categoryRepository.getAll();

    try {
      const response: any = await apiRequest('/api/categories');
      if (response.categories) {
        await categoryRepository.syncFromServer(response.categories);
      }
    } catch (error: any) {
      if (error.isNetworkError) {
        console.log('[API] Using local categories (offline mode)');
      } else if (error.message === 'Unauthorized' || error.message.includes('401')) {
        console.log('[API] Session expired, using local categories');
      } else {
        console.warn('[API] Error syncing categories:', error.message);
      }
    }

    // Normalize category IDs for consistent rendering
    return { 
      categories: localCategories.map(cat => ({
        ...cat,
        _id: cat.id, // Add _id alias for compatibility
      }))
    };
  },

  async createCategory(name: string): Promise<{ category: any }> {
    const created = await categoryRepository.create(name);
    return { category: created };
  },

  async deleteCategory(id: string): Promise<void> {
    await categoryRepository.delete(id);
  },

  // Customers (Online-First)
  async getCustomers(query?: string): Promise<{ customers: any[] }> {
    try {
      // 1. Try to fetch from backend first
      const queryString = query ? `?q=${encodeURIComponent(query)}` : '';
      console.log('[API] Fetching customers from server...');
      const response: any = await apiRequest(`/api/customers${queryString}`);

      // 2. Update SQLite with fresh data
      if (response.customers) {
        await customerRepository.syncFromServer(response.customers);
        console.log('[API] ✅ Using live customers from server');
        return response;
      }

      return { customers: [] };
    } catch (error: any) {
      // 3. Fall back to SQLite when offline
      if (error.isNetworkError) {
        console.log('[API] 📴 Offline - using local customers from SQLite');
      } else if (error.message === 'Unauthorized' || error.message.includes('401')) {
        console.log('[API] Session expired, using local customers');
      } else {
        console.warn('[API] Error fetching customers:', error.message);
      }
      
      const localCustomers = await customerRepository.getAll(query);
      return { customers: localCustomers };
    }
  },

  async createCustomer(customer: any): Promise<{ customer: any }> {
    const created = await customerRepository.create(customer);
    return { customer: created };
  },

  async updateCustomer(id: string, customer: any): Promise<{ customer: any }> {
    const updated = await customerRepository.update(id, customer);
    return { customer: updated };
  },

  async getCustomerHistory(id: string): Promise<{ orders: any[] }> {
    const orders = await customerRepository.getOrderHistory(id);
    return { orders };
  },

  // Orders (Offline-First with background sync)
  async getOrders(): Promise<{ orders: any[] }> {
    try {
      // 1. Try to fetch from backend and sync to SQLite
      console.log('[API] Fetching orders from server...');
      const response: any = await apiRequest('/api/orders');
      
      // 2. Update SQLite with fresh data
      if (response.orders) {
        await orderRepository.syncFromServer(response.orders);
        console.log('[API] ✅ Orders synced from server');
      }
    } catch (error: any) {
      // Sync failed - that's OK, we'll use local data
      if (error.isNetworkError) {
        console.log('[API] 📴 Offline - using local orders');
      } else if (error.message === 'Unauthorized' || error.message.includes('401')) {
        console.log('[API] Session expired, using local orders');
      } else {
        console.warn('[API] Error fetching orders:', error.message);
      }
    }
    
    // 3. Always return local SQLite data (offline-first)
    const localOrders = await orderRepository.getAll();
    return { orders: localOrders.map(o => ({
      id: o.invoiceNo,
      date: new Date(o.createdAt!).toISOString().slice(0, 10),
      customer: o.customerId || 'Walk-in Customer',
      total: o.total,
      subtotal: o.subtotal,
      taxAmount: o.taxAmount,
      status: o.status === 'PENDING' ? 'Pending' : 'Paid',
      items: o.items.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
    })) };
  },

  async getOrderByInvoice(invoiceNo: string): Promise<any> {
    const order = await orderRepository.getByInvoice(invoiceNo);
    if (!order) return null;

    return {
      id: order.invoiceNo,
      date: order.createdAt,
      customer: order.customerId || 'Walk-in Customer',
      status: order.status,
      paymentType: order.paymentType,
      taxRateBps: order.taxRateBps,
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      total: order.total,
      items: order.items.map(i => ({
        productId: i.productId,
        name: i.name,
        qty: i.qty,
        price: i.price,
        lineTotal: i.lineTotal,
      })),
    };
  },

  async getOrder(invoiceNo: string): Promise<any> {
    return await this.getOrderByInvoice(invoiceNo);
  },

  async createOrder(order: any): Promise<{ orderId: string; invoiceNo: string }> {
    const created = await orderRepository.create(order);
    return { orderId: created.id!, invoiceNo: created.invoiceNo };
  },

  async deleteOrder(invoiceNo: string): Promise<void> {
    await orderRepository.delete(invoiceNo);
  },

  async cancelOrder(invoiceNo: string): Promise<{ success: boolean; status: string }> {
    await orderRepository.cancel(invoiceNo);
    return { success: true, status: 'CANCELLED' };
  },

  async adjustInventory(productId: string, delta: number, reason?: string): Promise<any> {
    await productRepository.adjustStock(productId, delta);
    const product = await productRepository.getById(productId);
    return { success: true, product };
  },


  // Settings (Offline-First)
  async getSettings(): Promise<{ settings: any }> {
    const localSettings = await settingsRepository.get();

    try {
      const response: any = await apiRequest('/api/store/settings');
      if (response.settings) {
        await settingsRepository.syncFromServer(response.settings);
      }
    } catch (error: any) {
      if (error.isNetworkError) {
        console.log('[API] Using local settings (offline mode)');
      } else if (error.message === 'Unauthorized' || error.message.includes('401')) {
        console.log('[API] Session expired, using local settings');
      } else {
        console.log('[API] Error syncing settings, using local settings:', error.message);
      }
    }

    if (!localSettings) {
      return { settings: {} };
    }

    return {
      settings: {
        companyName: localSettings.companyName,
        address: localSettings.address,
        phone: localSettings.phone,
        email: localSettings.email,
        taxRate: String(Math.round((localSettings.taxRateBps || 0) / 100)),
        currency: localSettings.currency,
        terms: localSettings.terms,
      },
    };
  },

  async updateSettings(settings: any): Promise<{ settings: any }> {
    const taxRateBps = Number(settings.taxRate || 0) * 100;
    await settingsRepository.update({
      ...settings,
      taxRateBps,
    });

    return await this.getSettings();
  },

  // Analytics (Offline-First)
  async getDashboardAnalytics(period: 'today' | '7d' | '30d' = '7d'): Promise<any> {
    const { analyticsService } = await import('./analyticsService');
    return await analyticsService.getDashboardAnalytics(period);
  },

  // Reports (Offline-First)
  async getSalesReport(from?: string, to?: string): Promise<any> {
    const { analyticsService } = await import('./analyticsService');
    return await analyticsService.getSalesReport(from, to);
  },

  async getTaxReport(from?: string, to?: string): Promise<any> {
    const { analyticsService } = await import('./analyticsService');
    return await analyticsService.getTaxReport(from, to);
  },

  async getProfitReport(from?: string, to?: string): Promise<any> {
    const { analyticsService } = await import('./analyticsService');
    return await analyticsService.getProfitReport(from, to);
  },

  async getInventoryReport(threshold?: number): Promise<any> {
    const { analyticsService } = await import('./analyticsService');
    return await analyticsService.getInventoryReport(threshold || 5);
  },

  // Ledger
  async getLedger(from?: string, to?: string): Promise<any> {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const queryString = params.toString();
    return await apiRequest(`/api/ledger${queryString ? `?${queryString}` : ''}`);
  },


  async getLowStock(threshold: number = 10): Promise<{ products: any[] }> {
    try {
      // Try to get from server first
      return await apiRequest(`/api/inventory/low-stock?threshold=${threshold}`);
    } catch (error) {
      // Fall back to local calculation
      console.log('[API] Using local low stock calculation');
      const products = await productRepository.getAll();
      const lowStockProducts = products.filter(
        p => p.active && (p.stock || 0) <= threshold
      );
      return { products: lowStockProducts };
    }
  },

  // Export/Import
  async exportDatabase(encrypt: boolean = true): Promise<{
    success: boolean;
    filePath?: string;
    error?: string;
  }> {
    const { exportService } = await import('./exportService');
    return await exportService.exportDatabase(encrypt);
  },

  async importDatabase(
    filePath: string,
    strategy: 'replace' | 'merge' = 'replace'
  ): Promise<{
    success: boolean;
    imported?: {
      products: number;
      categories: number;
      customers: number;
      orders: number;
      settings: number;
    };
    error?: string;
  }> {
    const { importService } = await import('./importService');
    return await importService.importDatabase(filePath, strategy);
  },

  async listExports(): Promise<
    Array<{
      name: string;
      path: string;
      size: number;
      modifiedTime: number;
    }>
  > {
    const { exportService } = await import('./exportService');
    return await exportService.listExports();
  },

  async deleteExport(filePath: string): Promise<boolean> {
    const { exportService } = await import('./exportService');
    return await exportService.deleteExport(filePath);
  },

  async getExportInfo(filePath: string): Promise<{
    success: boolean;
    metadata?: any;
    version?: string;
    timestamp?: number;
    error?: string;
  }> {
    const { exportService } = await import('./exportService');
    return await exportService.getExportInfo(filePath);
  },

  /**
   * Initial data sync after login
   * Preloads all data from server to SQLite for offline access
   */
  async initialDataSync(): Promise<void> {
    console.log('[API] Syncing all data to SQLite...');
    
    try {
      // Sync in parallel for faster loading
      await Promise.all([
        this.getProducts().then(() => console.log('[API] ✅ Products synced')),
        this.getCategories().then(() => console.log('[API] ✅ Categories synced')),
        this.getCustomers().then(() => console.log('[API] ✅ Customers synced')),
        this.getOrders().then(() => console.log('[API] ✅ Orders synced')),
        this.getSettings().then(() => console.log('[API] ✅ Settings synced')),
      ]);
      
      console.log('[API] ✅ Initial data sync complete');
    } catch (error) {
      console.error('[API] Error during initial data sync:', error);
      throw error;
    }
  },

  // Backup & Restore
  async exportBackup(): Promise<any> {
    return await apiRequest('/api/backup/export');
  },

  async importBackup(backupData: any, mode: 'merge' | 'replace' = 'merge'): Promise<{
    success: boolean;
    imported: {
      products: number;
      customers: number;
      orders: number;
      categories: number;
    };
    errors?: string[];
  }> {
    return await apiRequest('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify({ data: backupData, mode }),
    });
  },
};

export default api;
