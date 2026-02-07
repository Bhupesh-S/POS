import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Dimensions,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
} from 'react-native';
import Svg, { Line, Circle, Rect, Text as SvgText, Path } from 'react-native-svg';
import RNPrint from 'react-native-print';
import { Calendar, Download, TrendingUp, IndianRupee, Package, Users, ArrowLeft, RefreshCw, X } from 'lucide-react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, SIZES, SHADOWS } from '../constants/theme';
import api from '../services/api';

const { width } = Dimensions.get('window');

interface Product {
  name: string;
  revenue: number;
  qty: number;
}

interface ReportData {
  totalRevenue: number;
  totalOrders: number;
  totalProductsSold: number;
  avgOrderValue: number;
  topProducts: Product[];
  allProducts: Product[];
  series: { date: string; total: number }[];
}

const ReportsScreen: React.FC = () => {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  
  // Initialize with current month
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const [fromDate, setFromDate] = useState(firstDayOfMonth);
  const [toDate, setToDate] = useState(now);
  const [tempFromDate, setTempFromDate] = useState('');
  const [tempToDate, setTempToDate] = useState('');

  // Auto-refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchReportData();
    }, [fromDate, toDate])
  );

  const handleRefresh = () => {
    fetchReportData(true);
  };

  const fetchReportData = async (isRefreshing = false) => {
    try {
      if (isRefreshing) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      
      // Use selected date range
      const fromDateCopy = new Date(fromDate);
      fromDateCopy.setHours(0, 0, 0, 0);
      
      const toDateCopy = new Date(toDate);
      toDateCopy.setHours(23, 59, 59, 999);
      
      // Fetch both sales report and orders to get detailed product info
      const [salesReport, ordersData] = await Promise.all([
        api.getSalesReport(fromDateCopy.toISOString(), toDateCopy.toISOString()),
        api.getOrders()
      ]);
      
      // Filter orders by date range
      const filteredOrders = ordersData.orders.filter((order: any) => {
        const orderDate = new Date(order.date);
        return orderDate >= fromDateCopy && orderDate <= toDateCopy;
      });
      
      // Aggregate products from orders
      const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
      let totalProductsSold = 0;
      
      for (const order of filteredOrders) {
        for (const item of order.items || []) {
          const existing = productMap.get(item.name) || { name: item.name, qty: 0, revenue: 0 };
          existing.qty += item.qty;
          existing.revenue += item.price * item.qty;
          productMap.set(item.name, existing);
          totalProductsSold += item.qty;
        }
      }
      
      // Convert to array and sort by quantity (most bought)
      const allProducts = Array.from(productMap.values())
        .sort((a, b) => b.qty - a.qty);
      const topProducts = allProducts.slice(0, 5);
      
      const avgOrderValue = filteredOrders.length > 0 
        ? salesReport.totalRevenue / filteredOrders.length 
        : 0;
      
      setReportData({
        totalRevenue: salesReport.totalRevenue || 0,
        totalOrders: filteredOrders.length || 0,
        totalProductsSold,
        avgOrderValue,
        topProducts,
        allProducts,
        series: salesReport.series || [],
      });
    } catch (err: any) {
      console.error('Error fetching report:', err);
      setError(err.message || 'Failed to load report data');
      if (!isRefreshing) {
        Alert.alert('Error', err.message || 'Failed to load report data');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const openDatePicker = () => {
    setTempFromDate(formatDateForInput(fromDate));
    setTempToDate(formatDateForInput(toDate));
    setShowDatePicker(true);
  };

  const formatDateForInput = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDateForDisplay = (date: Date) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  };

  const applyDateRange = () => {
    if (!tempFromDate || !tempToDate) {
      Alert.alert('Error', 'Please select both start and end dates');
      return;
    }

    const from = new Date(tempFromDate);
    const to = new Date(tempToDate);

    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      Alert.alert('Error', 'Invalid date format');
      return;
    }

    if (from > to) {
      Alert.alert('Error', 'Start date must be before end date');
      return;
    }

    setFromDate(from);
    setToDate(to);
    setShowDatePicker(false);
  };

  const setQuickRange = (range: 'today' | 'week' | 'month' | 'year') => {
    const now = new Date();
    const end = new Date(now);
    let start = new Date(now);

    switch (range) {
      case 'today':
        start.setHours(0, 0, 0, 0);
        break;
      case 'week':
        start.setDate(now.getDate() - 7);
        break;
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1);
        break;
    }

    setTempFromDate(formatDateForInput(start));
    setTempToDate(formatDateForInput(end));
  };

  const exportToPDF = async () => {
    try {
      setExporting(true);
      
      if (!reportData) {
        Alert.alert('Error', 'No data to export');
        return;
      }

      // Format dates for display
      const fromDateStr = formatDateForDisplay(fromDate);
      const toDateStr = formatDateForDisplay(toDate);
      const generatedDate = new Date().toLocaleString();

      // Calculate additional metrics for charts
      const totalProductRevenue = reportData.allProducts.reduce((sum, p) => sum + p.revenue, 0);
      const topProducts = reportData.allProducts.slice(0, 5);
      const maxQty = Math.max(...topProducts.map(p => p.qty), 1);
      
      // Generate bar chart HTML for top products
      const barChartHTML = topProducts.map((product, index) => {
        const percentage = (product.qty / maxQty) * 100;
        const colors = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444'];
        const color = colors[index % colors.length];
        
        return `
          <div style="margin-bottom: 20px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <span style="font-weight: 600; color: #1A1D2E;">${product.name}</span>
              <span style="font-weight: 700; color: #3B82F6;">${product.qty} units</span>
            </div>
            <div style="background: #F1F5F9; height: 32px; border-radius: 16px; overflow: hidden;">
              <div style="background: ${color}; height: 100%; width: ${percentage}%; border-radius: 16px; transition: width 0.3s ease;"></div>
            </div>
          </div>
        `;
      }).join('');

      // Generate revenue breakdown pie chart data
      const revenueBreakdown = topProducts.map((product, index) => {
        const colors = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444'];
        const percentage = ((product.revenue / totalProductRevenue) * 100).toFixed(1);
        return `
          <div style="display: flex; align-items: center; margin-bottom: 12px;">
            <div style="width: 16px; height: 16px; background: ${colors[index % colors.length]}; border-radius: 4px; margin-right: 12px;"></div>
            <div style="flex: 1;">
              <div style="display: flex; justify-content: space-between;">
                <span style="font-size: 14px; color: #64748B;">${product.name}</span>
                <span style="font-weight: 600; color: #1A1D2E;">${percentage}%</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      // Generate HTML content for the report
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #333;
            }
            .header {
              text-align: center;
              margin-bottom: 40px;
              border-bottom: 3px solid #3B82F6;
              padding-bottom: 20px;
            }
            .header h1 {
              color: #3B82F6;
              margin: 0;
              font-size: 32px;
            }
            .date-info {
              color: #666;
              font-size: 14px;
              margin-top: 10px;
            }
            .stats-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 20px;
              margin-bottom: 40px;
            }
            .stat-card {
              background: #F8FAFC;
              padding: 20px;
              border-radius: 12px;
              border-left: 4px solid #3B82F6;
            }
            .stat-title {
              color: #64748B;
              font-size: 14px;
              margin-bottom: 8px;
            }
            .stat-value {
              color: #1A1D2E;
              font-size: 24px;
              font-weight: bold;
            }
            .section {
              margin-top: 40px;
            }
            .section-title {
              font-size: 20px;
              font-weight: bold;
              color: #1A1D2E;
              margin-bottom: 20px;
              padding-bottom: 10px;
              border-bottom: 2px solid #E2E8F0;
            }
            .products-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
              background: #FFFFFF;
              border-radius: 12px;
              overflow: hidden;
              box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
            }
            .products-table th {
              background-color: #F1F5F9;
              padding: 16px 20px;
              text-align: left;
              font-weight: 600;
              border-bottom: 2px solid #E2E8F0;
              font-size: 13px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .products-table td {
              padding: 16px 20px;
              border-bottom: 1px solid #E2E8F0;
              font-size: 14px;
            }
            .products-table tr:nth-child(even) {
              background-color: #F8FAFC;
            }
            .text-right {
              text-align: right;
            }
            .footer {
              margin-top: 60px;
              text-align: center;
              color: #999;
              font-size: 12px;
              padding-top: 20px;
              border-top: 1px solid #E2E8F0;
            }
            .chart-container {
              background: #FFFFFF;
              padding: 24px;
              border-radius: 12px;
              border: 1px solid #E2E8F0;
              margin-bottom: 30px;
            }
            .two-column {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 30px;
              margin-bottom: 40px;
            }
            .legend-item {
              display: flex;
              align-items: center;
              margin-bottom: 12px;
            }
            .progress-bar {
              background: #F1F5F9;
              height: 32px;
              border-radius: 16px;
              overflow: hidden;
              margin-bottom: 20px;
            }
            .progress-fill {
              height: 100%;
              border-radius: 16px;
              transition: width 0.3s ease;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>SALES REPORT</h1>
            <p class="date-info">${fromDateStr} - ${toDateStr}</p>
            <p class="date-info">Generated on ${generatedDate}</p>
          </div>
          
          <div class="stats-grid">
            <div class="stat-card" style="border-left-color: #3B82F6;">
              <div class="stat-title">Total Revenue</div>
              <div class="stat-value" style="color: #3B82F6;">₹${reportData.totalRevenue.toLocaleString()}</div>
            </div>
            <div class="stat-card" style="border-left-color: #8B5CF6;">
              <div class="stat-title">Transactions</div>
              <div class="stat-value" style="color: #8B5CF6;">${reportData.totalOrders}</div>
            </div>
            <div class="stat-card" style="border-left-color: #10B981;">
              <div class="stat-title">Products Sold</div>
              <div class="stat-value" style="color: #10B981;">${reportData.totalProductsSold}</div>
            </div>
            <div class="stat-card" style="border-left-color: #F59E0B;">
              <div class="stat-title">Avg. Order Value</div>
              <div class="stat-value" style="color: #F59E0B;">₹${Math.round(reportData.avgOrderValue)}</div>
            </div>
          </div>

          <div class="two-column">
            <div class="section">
              <h2 class="section-title">Top 5 Products by Units Sold</h2>
              <div class="chart-container">
                ${barChartHTML}
              </div>
            </div>

            <div class="section">
              <h2 class="section-title">Revenue Distribution</h2>
              <div class="chart-container">
                ${revenueBreakdown}
              </div>
            </div>
          </div>
          
          <div class="section">
            <h2 class="section-title">Complete Products Performance</h2>
            <table class="products-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product Name</th>
                  <th class="text-right">Units Sold</th>
                  <th class="text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                ${reportData.allProducts.map((product, index) => `
                  <tr>
                    <td>${index + 1}</td>
                    <td>${product.name}</td>
                    <td class="text-right">${product.qty}</td>
                    <td class="text-right">₹${product.revenue.toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          
          <div class="footer">
            <p>This report was automatically generated by the POS System</p>
            <p>${generatedDate}</p>
          </div>
        </body>
        </html>
      `;

      // Print or save as PDF
      await RNPrint.print({
        html: htmlContent,
      });
      
    } catch (err: any) {
      console.error('Error exporting report:', err);
      Alert.alert('Error', 'Failed to export report');
    } finally {
      setExporting(false);
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading report...</Text>
      </View>
    );
  }

  if (error && !reportData) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable style={styles.retryButton} onPress={() => fetchReportData()}>
          <RefreshCw size={20} color={COLORS.textOnPrimary} />
          <Text style={styles.retryButtonText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (!reportData) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <Text style={styles.errorText}>No data available</Text>
        <Pressable style={styles.retryButton} onPress={() => fetchReportData()}>
          <RefreshCw size={20} color={COLORS.textOnPrimary} />
          <Text style={styles.retryButtonText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const stats = [
    { 
      title: 'Total Revenue', 
      value: `₹${reportData.totalRevenue.toLocaleString()}`, 
      icon: IndianRupee, 
      color: COLORS.blue, 
      bgColor: COLORS.blueLight 
    },
    { 
      title: 'Transactions', 
      value: reportData.totalOrders.toString(), 
      icon: TrendingUp, 
      color: COLORS.indigo, 
      bgColor: COLORS.indigoLight 
    },
    { 
      title: 'Products Sold', 
      value: reportData.totalProductsSold.toString(), 
      icon: Package, 
      color: COLORS.green, 
      bgColor: COLORS.greenLight 
    },
    { 
      title: 'Avg. Order Value', 
      value: `₹${Math.round(reportData.avgOrderValue)}`, 
      icon: Users, 
      color: COLORS.orange, 
      bgColor: COLORS.orangeLight 
    },
  ];

  // Render Sales Trend Chart
  const renderSalesTrendChart = (series: { date: string; total: number }[]) => {
    if (!series || series.length === 0) return null;

    const chartWidth = width - SPACING.lg * 4;
    const chartHeight = 200;
    const padding = { top: 20, right: 20, bottom: 40, left: 50 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    const maxRevenue = Math.max(...series.map(s => s.total), 1);
    const minRevenue = 0;

    // Create points for the line
    const points = series.map((item, index) => {
      const x = padding.left + (index / (series.length - 1 || 1)) * graphWidth;
      const y = padding.top + graphHeight - ((item.total - minRevenue) / (maxRevenue - minRevenue)) * graphHeight;
      return { x, y, value: item.total, date: item.date };
    });

    // Create path for area fill
    const areaPath = points.length > 0 
      ? `M ${points[0].x} ${chartHeight - padding.bottom} ` +
        points.map(p => `L ${p.x} ${p.y}`).join(' ') +
        ` L ${points[points.length - 1].x} ${chartHeight - padding.bottom} Z`
      : '';

    // Create path for line
    const linePath = points.length > 0
      ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ')
      : '';

    return (
      <Svg width={chartWidth} height={chartHeight}>
        {/* Area fill */}
        <Path d={areaPath} fill={COLORS.primaryLight} opacity={0.3} />
        
        {/* Line */}
        <Path d={linePath} stroke={COLORS.primary} strokeWidth={3} fill="none" />
        
        {/* Points */}
        {points.map((point, index) => (
          <Circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={4}
            fill={COLORS.primary}
          />
        ))}

        {/* Y-axis labels */}
        <SvgText
          x={5}
          y={padding.top}
          fontSize={10}
          fill={COLORS.textSecondary}
        >
          ₹{Math.round(maxRevenue).toLocaleString()}
        </SvgText>
        <SvgText
          x={5}
          y={chartHeight - padding.bottom + 5}
          fontSize={10}
          fill={COLORS.textSecondary}
        >
          ₹0
        </SvgText>

        {/* X-axis labels (show first, middle, last) */}
        {points.length > 0 && (
          <>
            <SvgText
              x={points[0].x}
              y={chartHeight - 10}
              fontSize={10}
              fill={COLORS.textSecondary}
              textAnchor="middle"
            >
              {new Date(points[0].date).getDate()}
            </SvgText>
            {points.length > 2 && (
              <SvgText
                x={points[Math.floor(points.length / 2)].x}
                y={chartHeight - 10}
                fontSize={10}
                fill={COLORS.textSecondary}
                textAnchor="middle"
              >
                {new Date(points[Math.floor(points.length / 2)].date).getDate()}
              </SvgText>
            )}
            <SvgText
              x={points[points.length - 1].x}
              y={chartHeight - 10}
              fontSize={10}
              fill={COLORS.textSecondary}
              textAnchor="middle"
            >
              {new Date(points[points.length - 1].date).getDate()}
            </SvgText>
          </>
        )}
      </Svg>
    );
  };

  // Render Top Products Bar Chart
  const renderTopProductsChart = (products: Product[]) => {
    if (!products || products.length === 0) return null;

    const chartWidth = width - SPACING.lg * 4;
    const barHeight = 48;
    const barSpacing = 20;
    const chartHeight = products.length * (barHeight + barSpacing) + 20;
    const maxQty = Math.max(...products.map(p => p.qty), 1);
    const maxBarWidth = chartWidth - 160;

    // Color palette for bars
    const barColors = [
      '#3B82F6', // Blue
      '#8B5CF6', // Purple
      '#10B981', // Green
      '#F59E0B', // Amber
      '#EF4444', // Red
    ];

    return (
      <Svg width={chartWidth} height={chartHeight}>
        {products.map((product, index) => {
          const barWidth = Math.max((product.qty / maxQty) * maxBarWidth, 60);
          const y = index * (barHeight + barSpacing);
          const barColor = barColors[index % barColors.length];

          return (
            <React.Fragment key={index}>
              {/* Background bar (track) */}
              <Rect
                x={140}
                y={y + 8}
                width={maxBarWidth}
                height={barHeight - 16}
                fill="#F1F5F9"
                rx={16}
              />

              {/* Animated bar */}
              <Rect
                x={140}
                y={y + 8}
                width={barWidth}
                height={barHeight - 16}
                fill={barColor}
                rx={16}
                opacity={0.9}
              />

              {/* Product name */}
              <SvgText
                x={5}
                y={y + barHeight / 2 + 5}
                fontSize={13}
                fill={COLORS.textPrimary}
                fontWeight="600"
              >
                {product.name.length > 17 ? product.name.substring(0, 17) + '...' : product.name}
              </SvgText>

              {/* Quantity label inside or outside bar */}
              <SvgText
                x={barWidth > 80 ? 140 + barWidth - 35 : 145 + barWidth + 8}
                y={y + barHeight / 2 + 5}
                fontSize={15}
                fill={barWidth > 80 ? '#FFFFFF' : COLORS.textPrimary}
                fontWeight="700"
              >
                {product.qty}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    );
  };

  const getPeriodLabel = () => {
    const sameMonth = fromDate.getMonth() === toDate.getMonth() && 
                      fromDate.getFullYear() === toDate.getFullYear();
    const sameDay = sameMonth && fromDate.getDate() === toDate.getDate();
    
    if (sameDay) {
      return formatDateForDisplay(fromDate);
    } else if (sameMonth) {
      return `${fromDate.getDate()}-${toDate.getDate()} ${formatDateForDisplay(toDate).split(' ')[0]} ${toDate.getFullYear()}`;
    }
    return `${formatDateForDisplay(fromDate)} - ${formatDateForDisplay(toDate)}`;
  };

  return (
    <ScrollView 
      style={styles.container} 
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          colors={[COLORS.primary]}
          tintColor={COLORS.primary}
        />
      }
    >
      <View style={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable 
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <ArrowLeft size={20} color={COLORS.textOnPrimary} />
            </Pressable>
            
            <Pressable style={styles.dateFilter} onPress={openDatePicker}>
              <Calendar size={16} color={COLORS.primary} />
              <Text style={styles.dateFilterText}>{getPeriodLabel()}</Text>
            </Pressable>
          </View>
          
          <Pressable 
            style={[styles.exportButton, exporting && styles.exportButtonDisabled]} 
            onPress={exportToPDF}
            disabled={exporting}
          >
            {exporting ? (
              <ActivityIndicator size="small" color={COLORS.textOnPrimary} />
            ) : (
              <>
                <Download size={18} color={COLORS.textOnPrimary} />
                <Text style={styles.exportButtonText}>Export</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          {stats.map((stat, index) => (
            <View key={`stat-${stat.title}-${index}`} style={styles.statCard}>
              <View style={[styles.statIconBox, { backgroundColor: stat.bgColor }]}>
                <stat.icon size={24} color={stat.color} />
              </View>
              <View style={styles.statContent}>
                <Text style={styles.statTitle}>{stat.title}</Text>
                <Text style={styles.statValue}>{stat.value}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Sales Trend Chart */}
        {reportData.series && reportData.series.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sales Trend</Text>
            <Text style={styles.cardSubtitle}>Revenue Over Time</Text>
            <View style={styles.chartContainer}>
              {renderSalesTrendChart(reportData.series)}
            </View>
          </View>
        )}

        {/* Top Products Chart */}
        {reportData.topProducts.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Top Products Performance</Text>
            <Text style={styles.cardSubtitle}>Units Sold Comparison</Text>
            <View style={styles.chartContainer}>
              {renderTopProductsChart(reportData.topProducts)}
            </View>
          </View>
        )}

        {/* Top Products */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Top Products (Most Bought)</Text>
          {reportData.topProducts.length > 0 ? (
            <View style={styles.productsList}>
              {reportData.topProducts.map((product, index) => (
                <View key={`product-${product.name}-${index}`} style={styles.productItem}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>#{index + 1}</Text>
                  </View>
                  <View style={styles.productLeft}>
                    <View style={styles.productImage}>
                      <Text style={styles.productImageText}>IMG</Text>
                    </View>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName}>{product.name}</Text>
                      <Text style={styles.productRevenue}>₹{product.revenue.toLocaleString()}</Text>
                    </View>
                  </View>
                  
                  <View style={styles.productRight}>
                    <View style={styles.quantityBadge}>
                      <Text style={styles.quantityText}>{product.qty}</Text>
                    </View>
                    <Text style={styles.unitsSoldText}>units</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.noDataText}>No products sold in this period</Text>
          )}
        </View>
      </View>

      {/* Date Picker Modal */}
      <Modal
        visible={showDatePicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Date Range</Text>
              <Pressable onPress={() => setShowDatePicker(false)}>
                <X size={24} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            {/* Quick Range Buttons */}
            <View style={styles.quickRangeContainer}>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('today')}>
                <Text style={styles.quickRangeText}>Today</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('week')}>
                <Text style={styles.quickRangeText}>Last 7 Days</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('month')}>
                <Text style={styles.quickRangeText}>This Month</Text>
              </Pressable>
              <Pressable style={styles.quickRangeButton} onPress={() => setQuickRange('year')}>
                <Text style={styles.quickRangeText}>This Year</Text>
              </Pressable>
            </View>

            {/* Date Inputs */}
            <View style={styles.dateInputsContainer}>
              <View style={styles.dateInputWrapper}>
                <Text style={styles.dateInputLabel}>From Date</Text>
                <TextInput
                  style={styles.dateInput}
                  value={tempFromDate}
                  onChangeText={setTempFromDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={COLORS.textTertiary}
                />
              </View>

              <View style={styles.dateInputWrapper}>
                <Text style={styles.dateInputLabel}>To Date</Text>
                <TextInput
                  style={styles.dateInput}
                  value={tempToDate}
                  onChangeText={setTempToDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={COLORS.textTertiary}
                />
              </View>
            </View>

            {/* Apply Button */}
            <Pressable style={styles.applyButton} onPress={applyDateRange}>
              <Text style={styles.applyButtonText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  errorText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    borderRadius: SIZES.radiusMd,
    ...SHADOWS.sm,
  },
  dateFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: SIZES.radiusMd,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dateFilterText: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  backButton: {
    width: 40,
    height: 40,
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusMd,
  },
  exportButtonDisabled: {
    opacity: 0.6,
  },
  exportButtonText: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textOnPrimary,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  statCard: {
    width: (width - SPACING.lg * 2 - SPACING.md) / 2,
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    flexDirection: 'row',
    gap: SPACING.md,
    ...SHADOWS.md,
  },
  statIconBox: {
    width: 48,
    height: 48,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statContent: {
    flex: 1,
    justifyContent: 'center',
  },
  statTitle: {
    fontSize: SIZES.fontXs,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  statValue: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    ...SHADOWS.md,
  },
  cardTitle: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  cardSubtitle: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  chartContainer: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  productsList: {
    gap: SPACING.md,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.md,
  },
  rankBadge: {
    width: 32,
    height: 32,
    backgroundColor: COLORS.primaryLight,
    borderRadius: SIZES.radiusFull,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: SIZES.fontSm,
    fontWeight: '700',
    color: COLORS.primary,
  },
  productLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  productImage: {
    width: 48,
    height: 48,
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImageText: {
    fontSize: SIZES.fontXs,
    fontWeight: '700',
    color: COLORS.textTertiary,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: SIZES.fontBase,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs / 2,
  },
  productRevenue: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  productCategory: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
  },
  productRight: {
    alignItems: 'center',
  },
  quantityBadge: {
    minWidth: 50,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.primaryLight,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
  },
  quantityText: {
    fontSize: SIZES.fontLg,
    fontWeight: '700',
    color: COLORS.primary,
  },
  unitsSoldText: {
    fontSize: SIZES.fontXs,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs / 2,
    fontWeight: '500',
  },
  noDataText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: SPACING.xl,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.primary,
    borderRadius: SIZES.radiusMd,
    marginTop: SPACING.lg,
  },
  retryButtonText: {
    fontSize: SIZES.fontBase,
    fontWeight: '600',
    color: COLORS.textOnPrimary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.xl,
    width: '100%',
    maxWidth: 400,
    ...SHADOWS.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  modalTitle: {
    fontSize: SIZES.fontXl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  quickRangeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  quickRangeButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: SIZES.radiusMd,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickRangeText: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  dateInputsContainer: {
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  dateInputWrapper: {
    gap: SPACING.xs,
  },
  dateInputLabel: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dateInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusMd,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
  applyButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md,
    borderRadius: SIZES.radiusMd,
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: SIZES.fontBase,
    fontWeight: '700',
    color: COLORS.textOnPrimary,
  },
});

export default ReportsScreen;
