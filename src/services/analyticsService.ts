import { orderRepository } from '../repositories/OrderRepository';
import { productRepository } from '../repositories/ProductRepository';
import { customerRepository } from '../repositories/CustomerRepository';
import { categoryRepository } from '../repositories/CategoryRepository';

interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  lowStock: number;
  taxCollected: number;
  profit: number;
  revenueChange: number;
  ordersChange: number;
  productsChange: number;
  lowStockChange: number;
}

interface WeeklySalesItem {
  day: string;
  sales: number;
}

interface Transaction {
  invoiceNo: string;
  date: number;
  total: number;
}

interface TopSellingProduct {
  name: string;
  qty: number;
}

interface DashboardData {
  stats: DashboardStats;
  weeklySales: WeeklySalesItem[];
  recentTransactions: Transaction[];
  topSelling: TopSellingProduct[];
}

interface SalesReport {
  totalRevenue: number;
  taxCollected: number;
  cogs: number;
  profit: number;
  series: Array<{ date: string; total: number }>;
  count: number;
}

interface TaxReport {
  totalTax: number;
  byRate: Record<string, number>;
  series: Array<{ date: string; tax: number }>;
  count: number;
}

interface ProfitReport {
  revenue: number;
  cogs: number;
  profit: number;
  count: number;
  products: Array<{ name: string; revenue: number; cost: number; profit: number }>;
  categories: Array<{ category: string; revenue: number; cost: number; profit: number }>;
  series: Array<{ date: string; profit: number }>;
}

interface InventoryReport {
  totals: {
    stockUnits: number;
    stockValueCost: number;
    stockValueRetail: number;
    lowStock: number;
  };
  rows: Array<{
    name: string;
    sku: string;
    stock: number;
    category: string;
    cost: number;
    price: number;
    stockValueCost: number;
    stockValueRetail: number;
    lowStock: boolean;
  }>;
  threshold: number;
}

/**
 * Analytics Service
 * Provides offline-first analytics by calculating stats from SQLite data
 * Replicates MongoDB backend analytics logic
 */
class AnalyticsService {
  /**
   * Get dashboard analytics for a time period
   */
  async getDashboardAnalytics(period: 'today' | '7d' | '30d' = '7d'): Promise<DashboardData> {
    try {
      console.log(`[Analytics] Getting dashboard data for period: ${period}`);

      const now = new Date();
      const startDate = this.getStartDate(period, now);

      // Fetch all data
      const [allOrders, allProducts, currentOrders, previousOrders] = await Promise.all([
        orderRepository.getAll(),
        productRepository.getAll(),
        this.getOrdersInRange(startDate, now),
        this.getOrdersInRange(this.getPreviousStartDate(period, startDate), startDate),
      ]);

      // Calculate current period stats
      const totalRevenue = currentOrders.reduce((sum, o) => sum + (o.total || 0), 0);
      const taxCollected = currentOrders.reduce((sum, o) => sum + (o.taxAmount || 0), 0);
      const totalOrders = currentOrders.length;

      // Calculate COGS and profit
      const productCostMap = new Map(allProducts.map(p => [p.id, p.cost || 0]));
      let cogs = 0;
      for (const order of currentOrders) {
        for (const item of order.items) {
          const cost = productCostMap.get(item.productId || '') || 0;
          cogs += (item.qty || 0) * cost;
        }
      }
      const profit = totalRevenue - cogs;

      // Calculate previous period stats for comparison
      const prevRevenue = previousOrders.reduce((sum, o) => sum + (o.total || 0), 0);
      const prevOrders = previousOrders.length;

      // Calculate changes
      const revenueChange = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;
      const ordersChange = prevOrders > 0 ? ((totalOrders - prevOrders) / prevOrders) * 100 : 0;

      // Count low stock items
      const lowStockThreshold = 10;
      const lowStockItems = allProducts.filter(p => p.active && (p.stock || 0) <= lowStockThreshold);

      // Weekly sales data
      const weeklySales = this.calculateWeeklySales(currentOrders, startDate, now);

      // Recent transactions
      const recentTransactions = currentOrders
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 5)
        .map(o => ({
          invoiceNo: o.invoiceNo,
          date: o.createdAt || Date.now(),
          total: o.total || 0,
        }));

      // Top selling products
      const topSelling = this.calculateTopSelling(currentOrders);

      const stats: DashboardStats = {
        totalRevenue,
        totalOrders,
        totalProducts: allProducts.filter(p => p.active).length,
        lowStock: lowStockItems.length,
        taxCollected,
        profit,
        revenueChange: Math.round(revenueChange),
        ordersChange: Math.round(ordersChange),
        productsChange: 0,
        lowStockChange: 0,
      };

      return {
        stats,
        weeklySales,
        recentTransactions,
        topSelling,
      };
    } catch (error) {
      console.error('[Analytics] Error getting dashboard analytics:', error);
      throw error;
    }
  }

  /**
   * Get sales report
   */
  async getSalesReport(from?: string, to?: string): Promise<SalesReport> {
    try {
      const fromDate = from ? new Date(from) : new Date(0);
      const toDate = to ? new Date(to) : new Date();
      toDate.setHours(23, 59, 59, 999);

      const [orders, products] = await Promise.all([
        this.getOrdersInRange(fromDate, toDate),
        productRepository.getAll(),
      ]);

      const totalRevenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
      const taxCollected = orders.reduce((sum, o) => sum + (o.taxAmount || 0), 0);

      // Calculate COGS
      const productCostMap = new Map(products.map(p => [p.id, p.cost || 0]));
      let cogs = 0;
      for (const order of orders) {
        for (const item of order.items) {
          const cost = productCostMap.get(item.productId || '') || 0;
          cogs += (item.qty || 0) * cost;
        }
      }

      const profit = totalRevenue - cogs;

      // Group by day
      const byDay: Record<string, number> = {};
      for (const order of orders) {
        const date = new Date(order.createdAt || 0);
        const key = date.toISOString().slice(0, 10);
        byDay[key] = (byDay[key] || 0) + (order.total || 0);
      }

      const series = Object.entries(byDay).map(([date, total]) => ({ date, total }));

      return {
        totalRevenue,
        taxCollected,
        cogs,
        profit,
        series,
        count: orders.length,
      };
    } catch (error) {
      console.error('[Analytics] Error getting sales report:', error);
      throw error;
    }
  }

  /**
   * Get tax report
   */
  async getTaxReport(from?: string, to?: string): Promise<TaxReport> {
    try {
      const fromDate = from ? new Date(from) : new Date(0);
      const toDate = to ? new Date(to) : new Date();
      toDate.setHours(23, 59, 59, 999);

      const orders = await this.getOrdersInRange(fromDate, toDate);

      let totalTax = 0;
      const byRate: Record<string, number> = {};
      const byDay: Record<string, number> = {};

      for (const order of orders) {
        const rate = order.taxRateBps || 0;
        const tax = order.taxAmount || 0;
        totalTax += tax;
        byRate[rate] = (byRate[rate] || 0) + tax;

        const date = new Date(order.createdAt || 0);
        const key = date.toISOString().slice(0, 10);
        byDay[key] = (byDay[key] || 0) + tax;
      }

      const series = Object.entries(byDay).map(([date, tax]) => ({ date, tax }));

      return {
        totalTax,
        byRate,
        series,
        count: orders.length,
      };
    } catch (error) {
      console.error('[Analytics] Error getting tax report:', error);
      throw error;
    }
  }

  /**
   * Get profit report
   */
  async getProfitReport(from?: string, to?: string): Promise<ProfitReport> {
    try {
      const fromDate = from ? new Date(from) : new Date(0);
      const toDate = to ? new Date(to) : new Date();
      toDate.setHours(23, 59, 59, 999);

      const [orders, products] = await Promise.all([
        this.getOrdersInRange(fromDate, toDate),
        productRepository.getAll(),
      ]);

      const costMap = new Map(products.map(p => [p.id, p.cost || 0]));
      const catMap = new Map(products.map(p => [p.id, p.category || 'Uncategorized']));

      let revenue = 0;
      let cogs = 0;
      const productAgg = new Map<string, { name: string; revenue: number; cost: number }>();
      const categoryAgg = new Map<string, { category: string; revenue: number; cost: number }>();
      const byDay: Record<string, number> = {};

      for (const order of orders) {
        let orderRevenue = 0;
        let orderCost = 0;

        for (const item of order.items) {
          const lineRevenue = (item.price || 0) * (item.qty || 0);
          const lineCost = (costMap.get(item.productId || '') || 0) * (item.qty || 0);
          orderRevenue += lineRevenue;
          orderCost += lineCost;

          // Product aggregation
          const pKey = item.productId || item.name;
          const prevP = productAgg.get(pKey) || { name: item.name, revenue: 0, cost: 0 };
          prevP.revenue += lineRevenue;
          prevP.cost += lineCost;
          productAgg.set(pKey, prevP);

          // Category aggregation
          const cKey = catMap.get(item.productId || '') || 'Uncategorized';
          const prevC = categoryAgg.get(cKey) || { category: cKey, revenue: 0, cost: 0 };
          prevC.revenue += lineRevenue;
          prevC.cost += lineCost;
          categoryAgg.set(cKey, prevC);
        }

        revenue += orderRevenue;
        cogs += orderCost;

        const date = new Date(order.createdAt || 0);
        const key = date.toISOString().slice(0, 10);
        byDay[key] = (byDay[key] || 0) + (orderRevenue - orderCost);
      }

      const profit = revenue - cogs;
      const productRows = Array.from(productAgg.values()).map(r => ({
        ...r,
        profit: r.revenue - r.cost,
      }));
      const categoryRows = Array.from(categoryAgg.values()).map(r => ({
        ...r,
        profit: r.revenue - r.cost,
      }));
      const series = Object.entries(byDay).map(([date, profit]) => ({ date, profit }));

      return {
        revenue,
        cogs,
        profit,
        count: orders.length,
        products: productRows,
        categories: categoryRows,
        series,
      };
    } catch (error) {
      console.error('[Analytics] Error getting profit report:', error);
      throw error;
    }
  }

  /**
   * Get inventory report
   */
  async getInventoryReport(threshold: number = 5): Promise<InventoryReport> {
    try {
      const products = await productRepository.getAll();
      const activeProducts = products.filter(p => p.active);

      const rows = activeProducts.map(p => ({
        name: p.name,
        sku: p.sku || '',
        stock: p.stock || 0,
        category: p.category || 'Uncategorized',
        cost: p.cost || 0,
        price: p.price,
        stockValueCost: (p.cost || 0) * (p.stock || 0),
        stockValueRetail: p.price * (p.stock || 0),
        lowStock: (p.stock || 0) <= threshold,
      }));

      const totals = rows.reduce(
        (acc, r) => {
          acc.stockUnits += r.stock;
          acc.stockValueCost += r.stockValueCost;
          acc.stockValueRetail += r.stockValueRetail;
          acc.lowStock += r.lowStock ? 1 : 0;
          return acc;
        },
        { stockUnits: 0, stockValueCost: 0, stockValueRetail: 0, lowStock: 0 }
      );

      return { totals, rows, threshold };
    } catch (error) {
      console.error('[Analytics] Error getting inventory report:', error);
      throw error;
    }
  }

  /**
   * Helper: Get orders in date range
   */
  private async getOrdersInRange(from: Date, to: Date): Promise<any[]> {
    const allOrders = await orderRepository.getAll();
    return allOrders.filter(order => {
      const orderDate = order.createdAt || 0;
      return orderDate >= from.getTime() && orderDate <= to.getTime();
    });
  }

  /**
   * Helper: Get start date for period
   */
  private getStartDate(period: 'today' | '7d' | '30d', now: Date): Date {
    const start = new Date(now);
    switch (period) {
      case 'today':
        start.setHours(0, 0, 0, 0);
        break;
      case '7d':
        start.setDate(now.getDate() - 7);
        break;
      case '30d':
        start.setDate(now.getDate() - 30);
        break;
    }
    return start;
  }

  /**
   * Helper: Get previous period start date
   */
  private getPreviousStartDate(period: 'today' | '7d' | '30d', currentStart: Date): Date {
    const prev = new Date(currentStart);
    switch (period) {
      case 'today':
        prev.setDate(prev.getDate() - 1);
        break;
      case '7d':
        prev.setDate(prev.getDate() - 7);
        break;
      case '30d':
        prev.setDate(prev.getDate() - 30);
        break;
    }
    return prev;
  }

  /**
   * Helper: Calculate weekly sales
   */
  private calculateWeeklySales(orders: any[], startDate: Date, endDate: Date): WeeklySalesItem[] {
    const byDay: Record<string, number> = {};

    for (const order of orders) {
      const date = new Date(order.createdAt || 0);
      const dayLabel = `${date.getDate()}/${date.getMonth() + 1}`;
      byDay[dayLabel] = (byDay[dayLabel] || 0) + (order.total || 0);
    }

    return Object.entries(byDay).map(([day, sales]) => ({ day, sales }));
  }

  /**
   * Helper: Calculate top selling products
   */
  private calculateTopSelling(orders: any[]): TopSellingProduct[] {
    const productQty = new Map<string, { name: string; qty: number }>();

    for (const order of orders) {
      for (const item of order.items) {
        const key = item.productId || item.name;
        const prev = productQty.get(key) || { name: item.name, qty: 0 };
        prev.qty += item.qty || 0;
        productQty.set(key, prev);
      }
    }

    return Array.from(productQty.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }
}

export const analyticsService = new AnalyticsService();
export default analyticsService;
