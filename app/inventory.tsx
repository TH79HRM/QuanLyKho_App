import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Modal,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect } from 'react-native-svg';
import BaseText from '../components/ui/BaseText';
import BaseCard from '../components/ui/BaseCard';
import ImageZoomModal from '../components/ui/ImageZoomModal';
import { useTheme } from '../hooks/useTheme';
import api from '../services/api';
import { API_URL } from '../src/config/env';
import { useAuth } from '../hooks/useAuth';

interface WarehouseItem {
  _id: string;
  code: string;
  name: string;
  region?: string;
  address?: string;
  status?: string; // 'ACTIVE' | 'INACTIVE'
  maxCapacity?: number;
  totalStock?: number;
  skuCount?: number;
  staffCount?: number;
  capacityPct?: number;
  branchId?: any;
}

interface InventoryDetailItem {
  _id: string;
  productId: {
    _id: string;
    name: string;
    sku: string;
    unit?: string;
    priceBase?: number;
    priceRetail?: number;
    priceDistributor?: number;
    images?: string[];
  };
  batchId?: {
    _id: string;
    batchNumber: string;
    expiryDate?: string;
    status?: string;
  };
  quantityActual: number;
  quantityReserved: number;
  daysUntilExpiry?: number | null;
  expiryLevel?: 'ok' | 'warn90' | 'warn60' | 'warn30' | 'expired';
}

const getProductImageUrl = (imagePath?: string) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
    return imagePath;
  }
  const cleanBase = API_URL.replace(/\/api\/?$/, '');
  let cleanPath = imagePath;
  if (cleanPath.startsWith('public/')) {
    cleanPath = cleanPath.substring(7);
  }
  if (!cleanPath.includes('/')) {
    cleanPath = `/uploads/images/${cleanPath}`;
  } else {
    cleanPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  }
  return `${cleanBase}${cleanPath}`;
};

// Pure SVG Barcode Component
const BarcodeView = ({ value, height = 26, width = 130 }: { value: string; height?: number; width?: number }) => {
  if (!value) return null;

  const generateBarPattern = (str: string) => {
    const bars: { width: number; isBlack: boolean }[] = [];

    // Start pattern
    bars.push({ width: 2, isBlack: true });
    bars.push({ width: 1, isBlack: false });
    bars.push({ width: 1, isBlack: true });
    bars.push({ width: 1, isBlack: false });

    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      const b1 = (code % 3) + 1;
      const s1 = ((code >> 1) % 2) + 1;
      const b2 = ((code >> 2) % 3) + 1;
      const s2 = ((code >> 3) % 2) + 1;

      bars.push({ width: b1, isBlack: true });
      bars.push({ width: s1, isBlack: false });
      bars.push({ width: b2, isBlack: true });
      bars.push({ width: s2, isBlack: false });
    }

    // Stop pattern
    bars.push({ width: 2, isBlack: true });
    bars.push({ width: 1, isBlack: false });
    bars.push({ width: 3, isBlack: true });

    return bars;
  };

  const bars = generateBarPattern(value);
  const totalUnits = bars.reduce((sum, b) => sum + b.width, 0);
  const unitWidth = width / totalUnits;

  let currentX = 0;

  return (
    <View style={{ alignItems: 'flex-start', marginVertical: 2 }}>
      <Svg width={width} height={height}>
        {bars.map((bar, index) => {
          const barWidth = bar.width * unitWidth;
          const x = currentX;
          currentX += barWidth;
          if (!bar.isBlack) return null;
          return <Rect key={index} x={x} y={0} width={barWidth} height={height} fill="#1E293B" />;
        })}
      </Svg>
      <BaseText variant="caption" style={{ fontSize: 9.5, color: '#475569', marginTop: 1, letterSpacing: 0.5, fontWeight: '600' }}>
        ||||| {value}
      </BaseText>
    </View>
  );
};

const mockWarehouses: WarehouseItem[] = [
  {
    _id: 'wh-1',
    code: 'BD-01',
    name: 'Bình Dương',
    region: 'MIỀN NAM',
    address: 'Số 781, Quốc lộ 13, Khu phố Chánh Lộc 5, Phường Chánh Hiệp, Thành phố Hồ Chí Minh',
    status: 'ACTIVE',
    maxCapacity: 50000,
    totalStock: 1,
    skuCount: 1,
    staffCount: 1,
    capacityPct: 0,
  },
  {
    _id: 'wh-2',
    code: 'TG-01',
    name: 'Tiền Giang',
    region: 'KHU VỰC KHÁC',
    address: 'Số 199, Đường Trần Xuân Hòa, khu phố 1, Phường Mỹ Phước Tây, tỉnh Đồng Tháp',
    status: 'ACTIVE',
    maxCapacity: 50000,
    totalStock: 0,
    skuCount: 0,
    staffCount: 0,
    capacityPct: 0,
  },
  {
    _id: 'wh-3',
    code: 'TN-01',
    name: 'Tây Ninh',
    region: 'KHU VỰC KHÁC',
    address: 'Ô1/50, Khu phố Thanh Hà, Phường Gò Dầu, Tỉnh Tây Ninh',
    status: 'ACTIVE',
    maxCapacity: 50000,
    totalStock: 0,
    skuCount: 0,
    staffCount: 0,
    capacityPct: 0,
  },
  {
    _id: 'wh-4',
    code: 'HCM-01',
    name: 'TP. Hồ Chí Minh',
    region: 'MIỀN NAM',
    address: '123 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh',
    status: 'ACTIVE',
    maxCapacity: 100000,
    totalStock: 12500,
    skuCount: 45,
    staffCount: 8,
    capacityPct: 13,
  },
  {
    _id: 'wh-5',
    code: 'HN-01',
    name: 'Hà Nội',
    region: 'MIỀN BẮC',
    address: '45 Đường Phạm Hùng, Phường Mỹ Đình 2, Quận Cầu Giấy, TP. Hà Nội',
    status: 'ACTIVE',
    maxCapacity: 80000,
    totalStock: 34000,
    skuCount: 82,
    staffCount: 6,
    capacityPct: 43,
  },
  {
    _id: 'wh-6',
    code: 'DN-01',
    name: 'Đà Nẵng',
    region: 'MIỀN TRUNG',
    address: '88 Đường Nguyễn Tất Thành, Phường Thanh Khê Đông, Q. Thanh Khê, TP. Đà Nẵng',
    status: 'ACTIVE',
    maxCapacity: 60000,
    totalStock: 15000,
    skuCount: 30,
    staffCount: 4,
    capacityPct: 25,
  },
  {
    _id: 'wh-7',
    code: 'CT-01',
    name: 'Cần Thơ',
    region: 'MIỀN TÂY',
    address: '120 Đường 3 Tháng 2, Phường Hưng Lợi, Quận Ninh Kiều, TP. Cần Thơ',
    status: 'ACTIVE',
    maxCapacity: 55000,
    totalStock: 8200,
    skuCount: 20,
    staffCount: 3,
    capacityPct: 15,
  },
  {
    _id: 'wh-8',
    code: 'HP-01',
    name: 'Hải Phòng',
    region: 'MIỀN BẮC',
    address: 'Lô 32 Đường Lê Hồng Phong, Phường Đông Khê, Quận Ngô Quyền, TP. Hải Phòng',
    status: 'ACTIVE',
    maxCapacity: 45000,
    totalStock: 9100,
    skuCount: 18,
    staffCount: 3,
    capacityPct: 20,
  },
  {
    _id: 'wh-9',
    code: 'VT-01',
    name: 'Vũng Tàu',
    region: 'MIỀN NAM',
    address: '168 Đường 30 Tháng 4, Phường 11, TP. Vũng Tàu, Tỉnh Bà Rịa - Vũng Tàu',
    status: 'ACTIVE',
    maxCapacity: 40000,
    totalStock: 5400,
    skuCount: 14,
    staffCount: 2,
    capacityPct: 14,
  },
  {
    _id: 'wh-10',
    code: 'DL-01',
    name: 'Đắc Lắc',
    region: 'TÂY NGUYÊN',
    address: '52 Đường Nguyễn Tất Thành, Phường Tân Lợi, TP. Buôn Ma Thuột, Tỉnh Đắc Lắc',
    status: 'ACTIVE',
    maxCapacity: 50000,
    totalStock: 18000,
    skuCount: 25,
    staffCount: 3,
    capacityPct: 36,
  },
  {
    _id: 'wh-11',
    code: 'LD-01',
    name: 'Lâm Đồng',
    region: 'TÂY NGUYÊN',
    address: '12 Đường Trần Phú, Phường 3, TP. Đà Lạt, Tỉnh Lâm Đồng',
    status: 'ACTIVE',
    maxCapacity: 35000,
    totalStock: 4200,
    skuCount: 10,
    staffCount: 2,
    capacityPct: 12,
  },
  {
    _id: 'wh-12',
    code: 'KH-01',
    name: 'Khánh Hòa',
    region: 'MIỀN TRUNG',
    address: '90 Đường Trần Phú, Phường Lộc Thọ, TP. Nha Trang, Tỉnh Khánh Hòa',
    status: 'INACTIVE',
    maxCapacity: 30000,
    totalStock: 0,
    skuCount: 0,
    staffCount: 0,
    capacityPct: 0,
  },
];

const mockDetailInventory: InventoryDetailItem[] = [
  {
    _id: 'inv-1',
    productId: {
      _id: 'p-1',
      name: 'Bánh ốc quế (giòn)',
      sku: 'BANH_OC_QUE',
      unit: 'Thùng',
      priceBase: 100000,
      priceRetail: 318000,
      priceDistributor: 290000,
    },
    batchId: {
      _id: 'b-1',
      batchNumber: 'LO-260719-724',
      expiryDate: '2027-09-30T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 0,
    quantityReserved: 0,
    daysUntilExpiry: 438,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-2',
    productId: {
      _id: 'p-2',
      name: 'Nước chấm chay Vạn Thiên 520ml',
      sku: 'NC_VAN_THIEN',
      unit: 'Chai',
      priceBase: 25000,
      priceRetail: 62100,
      priceDistributor: 55000,
    },
    batchId: {
      _id: 'b-2',
      batchNumber: 'LO-260719-384',
      expiryDate: '2027-07-19T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 1,
    quantityReserved: 0,
    daysUntilExpiry: 365,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-3',
    productId: {
      _id: 'p-3',
      name: 'Bánh tiramisu tam giác vị chà bông',
      sku: 'BANH_KEO-TH79-40933',
      unit: 'Hộp',
      priceBase: 80000,
      priceRetail: 178000,
      priceDistributor: 150000,
    },
    batchId: {
      _id: 'b-3',
      batchNumber: 'LO-180826-551',
      expiryDate: '2026-08-18T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 50,
    quantityReserved: 5,
    daysUntilExpiry: 28,
    expiryLevel: 'warn30',
  },
  {
    _id: 'inv-4',
    productId: {
      _id: 'p-4',
      name: 'Bánh tiramisu tam giác vị dâu',
      sku: 'BANH_KEO-TH79-64117',
      unit: 'Hộp',
      priceBase: 80000,
      priceRetail: 178000,
      priceDistributor: 150000,
    },
    batchId: {
      _id: 'b-4',
      batchNumber: 'LO-121026-992',
      expiryDate: '2026-10-12T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 30,
    quantityReserved: 0,
    daysUntilExpiry: 84,
    expiryLevel: 'warn90',
  },
  {
    _id: 'inv-5',
    productId: {
      _id: 'p-5',
      name: 'Bánh tiramisu tam giác vị socola',
      sku: 'BANH_KEO-TH79-34450',
      unit: 'Hộp',
      priceBase: 80000,
      priceRetail: 178000,
      priceDistributor: 150000,
    },
    batchId: {
      _id: 'b-5',
      batchNumber: 'LO-050426-102',
      expiryDate: '2026-04-05T00:00:00.000Z',
      status: 'EXPIRED',
    },
    quantityActual: 5,
    quantityReserved: 0,
    daysUntilExpiry: -106,
    expiryLevel: 'expired',
  },
  {
    _id: 'inv-6',
    productId: {
      _id: 'p-6',
      name: 'Hạt nêm Knorr 900g',
      sku: 'KNORR-900G',
      unit: 'Gói',
      priceBase: 50000,
      priceRetail: 76000,
      priceDistributor: 68000,
    },
    batchId: {
      _id: 'b-6',
      batchNumber: 'LO-010127-111',
      expiryDate: '2027-01-01T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 120,
    quantityReserved: 5,
    daysUntilExpiry: 165,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-7',
    productId: {
      _id: 'p-7',
      name: 'Dầu ăn Cái Lân 1L',
      sku: 'CAI_LAN_1L',
      unit: 'Chai',
      priceBase: 32000,
      priceRetail: 48000,
      priceDistributor: 42000,
    },
    batchId: {
      _id: 'b-7',
      batchNumber: 'LO-151226-402',
      expiryDate: '2026-12-15T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 200,
    quantityReserved: 20,
    daysUntilExpiry: 148,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-8',
    productId: {
      _id: 'p-8',
      name: 'Bột mì cao cấp Meizan 1kg',
      sku: 'MEIZAN_1KG',
      unit: 'Bao',
      priceBase: 16000,
      priceRetail: 25000,
      priceDistributor: 21000,
    },
    batchId: {
      _id: 'b-8',
      batchNumber: 'LO-200926-888',
      expiryDate: '2026-09-20T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 80,
    quantityReserved: 0,
    daysUntilExpiry: 62,
    expiryLevel: 'warn90',
  },
  {
    _id: 'inv-9',
    productId: {
      _id: 'p-9',
      name: 'Nước tương Chinsu 500ml',
      sku: 'CHINSU_500ML',
      unit: 'Chai',
      priceBase: 12000,
      priceRetail: 18000,
      priceDistributor: 15000,
    },
    batchId: {
      _id: 'b-9',
      batchNumber: 'LO-100227-303',
      expiryDate: '2027-02-10T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 150,
    quantityReserved: 0,
    daysUntilExpiry: 205,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-10',
    productId: {
      _id: 'p-10',
      name: 'Sữa tươi Vinamilk không đường 1L',
      sku: 'VNM_1L',
      unit: 'Hộp',
      priceBase: 24000,
      priceRetail: 36000,
      priceDistributor: 31000,
    },
    batchId: {
      _id: 'b-10',
      batchNumber: 'LO-050826-616',
      expiryDate: '2026-08-05T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 60,
    quantityReserved: 10,
    daysUntilExpiry: 15,
    expiryLevel: 'warn30',
  },
  {
    _id: 'inv-11',
    productId: {
      _id: 'p-11',
      name: 'Mì Hảo Hảo tôm chua cay 75g',
      sku: 'HAO_HAO_TCC',
      unit: 'Thùng',
      priceBase: 95000,
      priceRetail: 125000,
      priceDistributor: 110000,
    },
    batchId: {
      _id: 'b-11',
      batchNumber: 'LO-301126-707',
      expiryDate: '2026-11-30T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 300,
    quantityReserved: 15,
    daysUntilExpiry: 133,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-12',
    productId: {
      _id: 'p-12',
      name: 'Nước ngọt Coca-Cola 320ml',
      sku: 'COCA_320ML',
      unit: 'Thùng',
      priceBase: 180000,
      priceRetail: 235000,
      priceDistributor: 210000,
    },
    batchId: {
      _id: 'b-12',
      batchNumber: 'LO-150127-999',
      expiryDate: '2027-01-15T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 80,
    quantityReserved: 0,
    daysUntilExpiry: 179,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-13',
    productId: {
      _id: 'p-13',
      name: 'Bia 333 Export 330ml',
      sku: 'BIA_333_CAN',
      unit: 'Thùng',
      priceBase: 220000,
      priceRetail: 265000,
      priceDistributor: 245000,
    },
    batchId: {
      _id: 'b-13',
      batchNumber: 'LO-201026-123',
      expiryDate: '2026-10-20T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 45,
    quantityReserved: 2,
    daysUntilExpiry: 92,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-14',
    productId: {
      _id: 'p-14',
      name: 'Nước khoáng La Vie 500ml',
      sku: 'LAVIE_500ML',
      unit: 'Thùng',
      priceBase: 75000,
      priceRetail: 98000,
      priceDistributor: 88000,
    },
    batchId: {
      _id: 'b-14',
      batchNumber: 'LO-010327-444',
      expiryDate: '2027-03-01T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 110,
    quantityReserved: 0,
    daysUntilExpiry: 224,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-15',
    productId: {
      _id: 'p-15',
      name: 'Nước rửa bát Surf hương chanh 3.6kg',
      sku: 'SURF_CHANH_36KG',
      unit: 'Can',
      priceBase: 70000,
      priceRetail: 105000,
      priceDistributor: 92000,
    },
    batchId: {
      _id: 'b-15',
      batchNumber: 'LO-181126-876',
      expiryDate: '2026-11-18T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 65,
    quantityReserved: 3,
    daysUntilExpiry: 121,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-16',
    productId: {
      _id: 'p-16',
      name: 'Nước giặt OMO Matic 3.6kg',
      sku: 'OMO_MATIC_36KG',
      unit: 'Túi',
      priceBase: 135000,
      priceRetail: 185000,
      priceDistributor: 165000,
    },
    batchId: {
      _id: 'b-16',
      batchNumber: 'LO-251226-555',
      expiryDate: '2026-12-25T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 40,
    quantityReserved: 0,
    daysUntilExpiry: 158,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-17',
    productId: {
      _id: 'p-17',
      name: 'Kem đánh răng P/S Bảo Vệ 123 240g',
      sku: 'PS_123_240G',
      unit: 'Hộp',
      priceBase: 22000,
      priceRetail: 34000,
      priceDistributor: 29000,
    },
    batchId: {
      _id: 'b-17',
      batchNumber: 'LO-080926-222',
      expiryDate: '2026-09-08T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 180,
    quantityReserved: 5,
    daysUntilExpiry: 50,
    expiryLevel: 'warn60',
  },
  {
    _id: 'inv-18',
    productId: {
      _id: 'p-18',
      name: 'Dầu gội Clear Bạc Hà 630g',
      sku: 'CLEAR_BAC_HA_630G',
      unit: 'Chai',
      priceBase: 110000,
      priceRetail: 155000,
      priceDistributor: 138000,
    },
    batchId: {
      _id: 'b-18',
      batchNumber: 'LO-140227-321',
      expiryDate: '2027-02-14T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 75,
    quantityReserved: 0,
    daysUntilExpiry: 209,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-19',
    productId: {
      _id: 'p-19',
      name: 'Sữa tắm Lifebuoy Bảo Vệ Vượt Trội 850g',
      sku: 'LIFEBUOY_850G',
      unit: 'Chai',
      priceBase: 125000,
      priceRetail: 172000,
      priceDistributor: 152000,
    },
    batchId: {
      _id: 'b-19',
      batchNumber: 'LO-300826-654',
      expiryDate: '2026-08-30T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 90,
    quantityReserved: 4,
    daysUntilExpiry: 41,
    expiryLevel: 'warn60',
  },
  {
    _id: 'inv-20',
    productId: {
      _id: 'p-20',
      name: 'Giấy ăn Paseo 250 tờ',
      sku: 'PASEO_250TO',
      unit: 'Gói',
      priceBase: 15000,
      priceRetail: 24000,
      priceDistributor: 20000,
    },
    batchId: {
      _id: 'b-20',
      batchNumber: 'LO-111127-777',
      expiryDate: '2027-11-11T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 250,
    quantityReserved: 10,
    daysUntilExpiry: 479,
    expiryLevel: 'ok',
  },
  {
    _id: 'inv-21',
    productId: {
      _id: 'p-21',
      name: 'Tương ớt Tuấn Phát 500g',
      sku: 'TUAN_PHAT_500G',
      unit: 'Chai',
      priceBase: 10000,
      priceRetail: 16000,
      priceDistributor: 13000,
    },
    batchId: {
      _id: 'b-21',
      batchNumber: 'LO-020926-987',
      expiryDate: '2026-09-02T00:00:00.000Z',
      status: 'ACTIVE',
    },
    quantityActual: 100,
    quantityReserved: 0,
    daysUntilExpiry: 44,
    expiryLevel: 'warn60',
  },
];

const ITEMS_PER_PAGE = 5;
const PRODS_PER_PAGE = 5;

import NoPermissionGuard from '../components/ui/NoPermissionGuard';
import { useAppPermissions } from '../hooks/useAppPermissions';

export default function InventoryScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { hasPermission, loadingPermissions } = useAppPermissions();


  const userBranchId = (user?.branchId as any)?._id || user?.branchId;
  const isGlobalUser = !userBranchId || ['SUPER_ADMIN', 'CEO', 'DIRECTOR'].includes(user?.role || '') || user?.permissions?.includes('view_all_branches') || user?.permissions?.includes('full_control');

  const filterByBranch = (list: WarehouseItem[]) => {
    if (isGlobalUser || !userBranchId) return list;
    return list.filter((wh: any) => {
      const whBranchId = (wh.branchId as any)?._id || wh.branchId;
      return !whBranchId || whBranchId === userBranchId;
    });
  };

  // Warehouse List States
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Warehouse Detail Modal States
  const [selectedWarehouseDetail, setSelectedWarehouseDetail] = useState<WarehouseItem | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalInventory, setModalInventory] = useState<InventoryDetailItem[]>([]);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [modalPage, setModalPage] = useState(1);

  // Zoom Modal States
  const [zoomModalVisible, setZoomModalVisible] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState<string>('');

  const fetchWarehouses = async (searchVal = '') => {
    setLoading(true);
    try {
      const response = await api.get('/warehouses', {
        params: {
          search: searchVal,
        },
      });

      const backendWarehouses = response.data?.data?.warehouses || [];
      if (backendWarehouses.length > 0) {
        setWarehouses(filterByBranch(backendWarehouses));
      } else {
        filterMockWarehouses(searchVal);
      }
    } catch (error) {
      console.warn('Lỗi lấy danh sách kho từ API, dùng dữ liệu mẫu:', error);
      filterMockWarehouses(searchVal);
    } finally {
      setLoading(false);
    }
  };

  const filterMockWarehouses = (text: string) => {
    if (!text.trim()) {
      setWarehouses(filterByBranch(mockWarehouses as any));
    } else {
      const q = text.toLowerCase();
      const filtered = mockWarehouses.filter(
        (wh) =>
          wh.name.toLowerCase().includes(q) ||
          wh.code.toLowerCase().includes(q) ||
          (wh.region && wh.region.toLowerCase().includes(q)) ||
          (wh.address && wh.address.toLowerCase().includes(q))
      );
      setWarehouses(filtered);
    }
  };

  useEffect(() => {
    fetchWarehouses();
  }, []);

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    setCurrentPage(1);
    fetchWarehouses(text);
  };

  const onRefresh = () => {
    setRefreshing(true);
    setCurrentPage(1);
    fetchWarehouses(searchQuery).then(() => {
      setRefreshing(false);
    });
  };

  // Open Warehouse Detail Modal & Fetch products for selected warehouse
  const openWarehouseDetail = async (wh: WarehouseItem) => {
    setSelectedWarehouseDetail(wh);
    setModalVisible(true);
    setModalLoading(true);
    setModalSearchQuery('');
    setModalPage(1);

    try {
      const res = await api.get(`/warehouses/${wh._id}/inventory`);
      const invData = res.data?.data?.inventory || [];
      if (invData.length > 0) {
        setModalInventory(invData);
      } else {
        setModalInventory(mockDetailInventory);
      }
    } catch (err) {
      console.warn('Lỗi lấy chi tiết tồn kho:', err);
      setModalInventory(mockDetailInventory);
    } finally {
      setModalLoading(false);
    }
  };

  // Local filtering & pagination calculation for Warehouses
  const filteredWarehouses = useMemo(() => {
    if (!searchQuery.trim()) return warehouses;
    const q = searchQuery.toLowerCase();
    return warehouses.filter(
      (wh) =>
        wh.name.toLowerCase().includes(q) ||
        wh.code.toLowerCase().includes(q) ||
        (wh.region && wh.region.toLowerCase().includes(q)) ||
        (wh.address && wh.address.toLowerCase().includes(q))
    );
  }, [warehouses, searchQuery]);

  const totalPages = Math.ceil(filteredWarehouses.length / ITEMS_PER_PAGE) || 1;

  const paginatedWarehouses = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredWarehouses.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredWarehouses, currentPage]);

  // Filtering & pagination for Warehouse Detail Products inside Modal
  const filteredModalInventory = useMemo(() => {
    if (!modalSearchQuery.trim()) return modalInventory;
    const q = modalSearchQuery.toLowerCase();
    return modalInventory.filter((item) => {
      const pName = item.productId?.name?.toLowerCase() || '';
      const pSku = item.productId?.sku?.toLowerCase() || '';
      const bNum = item.batchId?.batchNumber?.toLowerCase() || '';
      return pName.includes(q) || pSku.includes(q) || bNum.includes(q);
    });
  }, [modalInventory, modalSearchQuery]);

  const modalTotalPages = Math.ceil(filteredModalInventory.length / PRODS_PER_PAGE) || 1;

  const paginatedModalInventory = useMemo(() => {
    const startIndex = (modalPage - 1) * PRODS_PER_PAGE;
    return filteredModalInventory.slice(startIndex, startIndex + PRODS_PER_PAGE);
  }, [filteredModalInventory, modalPage]);

  const renderWarehouseCard = ({ item }: { item: WarehouseItem }) => {
    const isActive = item.status !== 'INACTIVE';
    const capacityPct = item.capacityPct || 0;
    const maxCapStr = (item.maxCapacity || 50000).toLocaleString('vi-VN');

    return (
      <TouchableOpacity activeOpacity={0.85} onPress={() => openWarehouseDetail(item)}>
        <BaseCard style={[styles.card, { marginBottom: spacing.md }]}>
          {/* Header Row: Code Badge, Status Badge & Link Detail */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.badgeRow}>
              {/* Code Badge */}
              <View style={styles.codeBadge}>
                <BaseText style={styles.codeBadgeText}>{item.code || 'KH-00'}</BaseText>
              </View>
              {/* Status Badge */}
              <View style={[styles.statusBadge, isActive ? styles.statusActive : styles.statusInactive]}>
                <BaseText style={[styles.statusText, isActive ? styles.statusActiveText : styles.statusInactiveText]}>
                  {isActive ? 'Hoạt động' : 'Tạm dừng'}
                </BaseText>
              </View>
            </View>

            {/* Chi tiết link */}
            <TouchableOpacity
              style={styles.detailLink}
              onPress={() => openWarehouseDetail(item)}
            >
              <BaseText variant="caption" style={[styles.detailLinkText, { color: colors.primary }]}>
                Chi tiết →
              </BaseText>
            </TouchableOpacity>
          </View>

          {/* Warehouse Title & Region */}
          <View style={{ marginTop: 6 }}>
            <BaseText variant="body" style={styles.warehouseName}>
              {item.name}
            </BaseText>
            <BaseText variant="caption" style={styles.regionText}>
              {item.region ? item.region.toUpperCase() : 'KHU VỰC KHÁC'}
            </BaseText>
          </View>

          {/* Address */}
          {!!item.address && (
            <BaseText variant="caption" style={styles.addressText} numberOfLines={2}>
              {item.address}
            </BaseText>
          )}

          {/* Capacity Bar */}
          <View style={{ marginTop: 10 }}>
            <View style={styles.capacityHeaderRow}>
              <BaseText variant="caption" style={styles.capacityLabel}>
                Sức chứa kho
              </BaseText>
              <BaseText variant="caption" style={[styles.capacityValue, { color: colors.primary }]}>
                {capacityPct}%
              </BaseText>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, capacityPct))}%`, backgroundColor: colors.primary }]} />
            </View>
          </View>

          {/* Metrics Box (ĐANG CHỨA | NHÂN VIÊN | SỨC CHỨA) */}
          <View style={styles.metricsBox}>
            <View style={styles.metricCol}>
              <BaseText variant="caption" style={styles.metricLabel}>
                ĐANG CHỨA
              </BaseText>
              <BaseText variant="body" style={styles.metricValue}>
                {item.totalStock ?? 0}
              </BaseText>
            </View>

            <View style={[styles.metricCol, styles.metricColBorder]}>
              <BaseText variant="caption" style={styles.metricLabel}>
                NHÂN VIÊN
              </BaseText>
              <BaseText variant="body" style={styles.metricValue}>
                {item.staffCount ?? 0}
              </BaseText>
            </View>

            <View style={styles.metricCol}>
              <BaseText variant="caption" style={styles.metricLabel}>
                SỨC CHỨA
              </BaseText>
              <BaseText variant="body" style={styles.metricValue}>
                {maxCapStr}
              </BaseText>
            </View>
          </View>
        </BaseCard>
      </TouchableOpacity>
    );
  };

  const renderPaginationFooter = () => {
    if (filteredWarehouses.length === 0) return null;

    return (
      <View style={styles.paginationContainer}>
        {/* Navigation Buttons Row */}
        <View style={styles.paginationControlsRow}>
          {/* Previous Page Button */}
          <TouchableOpacity
            style={[styles.pageNavBtn, currentPage === 1 && styles.pageNavBtnDisabled]}
            disabled={currentPage === 1}
            onPress={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
          >
            <Ionicons name="chevron-back" size={16} color={currentPage === 1 ? '#94A3B8' : colors.primary} />
            <BaseText
              variant="caption"
              style={[styles.pageNavText, { color: currentPage === 1 ? '#94A3B8' : colors.primary }]}
            >
              Trang trước
            </BaseText>
          </TouchableOpacity>

          {/* Page Counter Label */}
          <BaseText variant="caption" style={styles.pageInfoText}>
            Trang {currentPage} / {totalPages} ({filteredWarehouses.length} kho)
          </BaseText>

          {/* Next Page Button */}
          <TouchableOpacity
            style={[styles.pageNavBtn, currentPage === totalPages && styles.pageNavBtnDisabled]}
            disabled={currentPage === totalPages}
            onPress={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
          >
            <BaseText
              variant="caption"
              style={[styles.pageNavText, { color: currentPage === totalPages ? '#94A3B8' : colors.primary }]}
            >
              Trang sau
            </BaseText>
            <Ionicons name="chevron-forward" size={16} color={currentPage === totalPages ? '#94A3B8' : colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Page Pills list if more than 1 page */}
        {totalPages > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsContainer}>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
              const isActivePage = pageNum === currentPage;
              return (
                <TouchableOpacity
                  key={pageNum}
                  onPress={() => setCurrentPage(pageNum)}
                  style={[
                    styles.pillBtn,
                    isActivePage ? { backgroundColor: colors.primary } : styles.pillBtnInactive,
                  ]}
                >
                  <BaseText
                    variant="caption"
                    style={{
                      fontWeight: 'bold',
                      color: isActivePage ? '#FFFFFF' : '#475569',
                      fontSize: 12,
                    }}
                  >
                    {pageNum}
                  </BaseText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>
    );
  };

  // Render Product Card inside Warehouse Detail Modal
  const renderDetailItem = ({ item }: { item: InventoryDetailItem }) => {
    const p = item.productId || ({} as any);
    const b = item.batchId || ({} as any);
    const unitStr = p.unit || 'Cái';
    const priceRetail = p.priceRetail || 0;
    const priceDistributor = p.priceDistributor || 0;
    const qtyActual = item.quantityActual || 0;
    const qtyAvail = Math.max(0, qtyActual - (item.quantityReserved || 0));

    const daysLeft = item.daysUntilExpiry;
    let statusBadgeColor = '#10B981'; // Green
    let statusBadgeBg = '#E6F4EA';
    let statusText = 'Bình thường';

    if (daysLeft !== null && daysLeft !== undefined) {
      if (daysLeft < 0) {
        statusBadgeColor = '#DC2626';
        statusBadgeBg = '#FEE2E2';
        statusText = 'Hết hạn';
      } else if (daysLeft <= 30) {
        statusBadgeColor = '#DC2626';
        statusBadgeBg = '#FEE2E2';
        statusText = 'Nguy cơ hết hạn';
      } else if (daysLeft <= 90) {
        statusBadgeColor = '#D97706';
        statusBadgeBg = '#FEF3C7';
        statusText = 'Sắp hết hạn';
      }
    }

    const barcodeVal = b.batchNumber || p.sku || 'SP-0000';
    const expiryDateStr = b.expiryDate
      ? new Date(b.expiryDate).toLocaleDateString('vi-VN')
      : 'Không giới hạn';

    return (
      <BaseCard style={styles.detailCard}>
        {/* Top Header: Image, Product Name, Unit & Status Badge */}
        <View style={styles.detailTopRow}>
          <View style={styles.prodImgWrapper}>
            {p.images && p.images.length > 0 ? (
              <TouchableOpacity
                activeOpacity={0.8}
                style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
                onPress={() => {
                  if (p.images && p.images.length > 0) {
                    setZoomImageUrl(getProductImageUrl(p.images[0]));
                    setZoomTitle(p.name || 'Ảnh sản phẩm');
                    setZoomModalVisible(true);
                  }
                }}
              >
                <Image source={{ uri: getProductImageUrl(p.images[0]) }} style={styles.prodImg} />
              </TouchableOpacity>
            ) : (
              <Ionicons name="cube-outline" size={24} color="#64748B" />
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <BaseText variant="body" style={styles.detailProdName} numberOfLines={2}>
              {p.name || 'Sản phẩm'}
            </BaseText>
            <View style={styles.unitBadge}>
              <BaseText style={styles.unitBadgeText}>ĐVT: {unitStr}</BaseText>
            </View>
          </View>

          {/* Status Badge */}
          <View style={[styles.detailStatusBadge, { backgroundColor: statusBadgeBg }]}>
            <View style={[styles.statusDot, { backgroundColor: statusBadgeColor }]} />
            <BaseText style={[styles.detailStatusText, { color: statusBadgeColor }]}>
              {statusText}
            </BaseText>
          </View>
        </View>

        {/* Barcode & Expiry Section (HSD Tự Nhiên Không Cắt Dòng) */}
        <View style={styles.barcodeBox}>
          {/* Barcode SVG */}
          <View style={{ width: 80 }}>
            <BarcodeView value={barcodeVal} height={20} width={80} />
          </View>

          {/* HSD Display */}
          <View style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'center', paddingLeft: 4 }}>
            <View style={styles.hsdRow}>
              <Ionicons name="calendar-outline" size={11} color="#475569" style={{ marginRight: 2 }} />
              <Text style={{ fontSize: 10, color: '#475569' }}>
                HSD: <Text style={{ fontWeight: '700', color: '#0F172A' }}>{expiryDateStr}</Text>
              </Text>
            </View>
            {daysLeft !== null && daysLeft !== undefined && (
              <View
                style={{
                  backgroundColor: statusBadgeBg,
                  marginTop: 3,
                  paddingHorizontal: 8,
                  paddingVertical: 2.5,
                  borderRadius: 6,
                  flexDirection: 'row',
                  alignItems: 'center',
                  alignSelf: 'flex-end',
                }}
              >
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: statusBadgeColor,
                    marginRight: 4,
                  }}
                />
                <Text style={{ fontSize: 10, fontWeight: '700', color: statusBadgeColor, lineHeight: 14 }}>
                  {daysLeft < 0 ? `Hết hạn ${Math.abs(daysLeft)}\u00A0ngày` : `Còn ${daysLeft}\u00A0ngày`}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Info Grid: Siêu nhỏ gọn (Tồn kho & Giá lẻ / đại lý) */}
        <View style={styles.detailGridBox}>
          <View style={styles.detailGridRow}>
            {/* Cột 1: Tồn kho (Thực tế / Khả dụng) */}
            <View style={{ flex: 1, paddingRight: 6 }}>
              <BaseText variant="caption" style={styles.gridLabel}>
                TỒN KHO (TT / KD)
              </BaseText>
              <Text style={{ marginTop: 2, color: '#0F172A', fontSize: 11.5 }}>
                <Text style={{ fontWeight: '800', color: '#0F172A', fontSize: 12.5 }}>{qtyActual}</Text>
                {' / '}
                <Text style={{ fontWeight: '800', color: '#10B981', fontSize: 12.5 }}>{qtyAvail}</Text>
                {' '}
                <Text style={{ fontSize: 10.5, color: '#64748B', fontWeight: '600' }}>{unitStr}</Text>
              </Text>
            </View>

            {/* Cột 2: Giá bán (Lẻ / Đại lý) - Nhỏ gọn */}
            <View style={{ flex: 1, alignItems: 'flex-end', borderLeftWidth: 1, borderLeftColor: '#E2E8F0', paddingLeft: 8 }}>
              <BaseText variant="caption" style={styles.gridLabel}>
                GIÁ BÁN (LẺ / ĐẠI LÝ)
              </BaseText>
              <View style={{ marginTop: 2, alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 11, color: '#334155', fontWeight: '600' }}>
                  Giá lẻ: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{priceRetail.toLocaleString('vi-VN')} đ</Text>
                </Text>
                <Text style={{ fontSize: 11, color: '#0284C7', fontWeight: '600', marginTop: 1 }}>
                  Đại lý: <Text style={{ fontWeight: '800', color: '#0284C7' }}>{priceDistributor.toLocaleString('vi-VN')} đ</Text>
                </Text>
              </View>
            </View>
          </View>
        </View>
      </BaseCard>
    );
  };

  const renderModalPaginationFooter = () => {
    if (filteredModalInventory.length === 0) return null;

    return (
      <View style={styles.paginationContainer}>
        {/* Navigation Controls Row */}
        <View style={styles.paginationControlsRow}>
          <TouchableOpacity
            style={[styles.pageNavBtn, modalPage === 1 && styles.pageNavBtnDisabled]}
            disabled={modalPage === 1}
            onPress={() => setModalPage((prev) => Math.max(1, prev - 1))}
          >
            <Ionicons name="chevron-back" size={16} color={modalPage === 1 ? '#94A3B8' : colors.primary} />
            <BaseText
              variant="caption"
              style={[styles.pageNavText, { color: modalPage === 1 ? '#94A3B8' : colors.primary }]}
            >
              Trang trước
            </BaseText>
          </TouchableOpacity>

          <BaseText variant="caption" style={styles.pageInfoText}>
            Trang {modalPage} / {modalTotalPages} ({filteredModalInventory.length} sản phẩm)
          </BaseText>

          <TouchableOpacity
            style={[styles.pageNavBtn, modalPage === modalTotalPages && styles.pageNavBtnDisabled]}
            disabled={modalPage === modalTotalPages}
            onPress={() => setModalPage((prev) => Math.min(modalTotalPages, prev + 1))}
          >
            <BaseText
              variant="caption"
              style={[styles.pageNavText, { color: modalPage === modalTotalPages ? '#94A3B8' : colors.primary }]}
            >
              Trang sau
            </BaseText>
            <Ionicons name="chevron-forward" size={16} color={modalPage === modalTotalPages ? '#94A3B8' : colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Page Pills */}
        {modalTotalPages > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsContainer}>
            {Array.from({ length: modalTotalPages }, (_, i) => i + 1).map((pageNum) => {
              const isActivePage = pageNum === modalPage;
              return (
                <TouchableOpacity
                  key={pageNum}
                  onPress={() => setModalPage(pageNum)}
                  style={[
                    styles.pillBtn,
                    isActivePage ? { backgroundColor: colors.primary } : styles.pillBtnInactive,
                  ]}
                >
                  <BaseText
                    variant="caption"
                    style={{
                      fontWeight: 'bold',
                      color: isActivePage ? '#FFFFFF' : '#475569',
                      fontSize: 12,
                    }}
                  >
                    {pageNum}
                  </BaseText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>
    );
  };

  if (!loadingPermissions && !hasPermission('inventory:view')) {
    return (
      <NoPermissionGuard
        title="Xem tồn kho"
        message="Tài khoản của bạn không có quyền xem dữ liệu tồn kho hệ thống."
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
      {/* 1. Curved Dome Top Header Banner */}
      <View
        style={[
          styles.headerBanner,
          {
            backgroundColor: colors.primary,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: 14,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
          },
        ]}
      >
        {/* Header Title Row */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.navBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <BaseText style={styles.headerTitle}>
            Kho hàng
          </BaseText>
          <TouchableOpacity
            activeOpacity={0.8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: 'rgba(255,255,255,0.2)',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.3)',
            }}
            onPress={() => router.push('/stocktake' as any)}
          >
            <Ionicons name="clipboard-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
            <BaseText style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
              Kiểm kê
            </BaseText>
          </TouchableOpacity>
        </View>

        {/* Search Input embedded in Dome Header */}
        <View style={styles.searchSection}>
          <View style={styles.searchInputWrapper}>
            <Ionicons name="search" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm kiếm theo tên, mã hoặc địa chỉ kho..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={handleSearchChange}
            />
            {!!searchQuery && (
              <TouchableOpacity onPress={() => handleSearchChange('')}>
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* Content Area */}
      {loading && warehouses.length === 0 ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={paginatedWarehouses}
          keyExtractor={(item) => item._id}
          renderItem={renderWarehouseCard}
          contentContainerStyle={{ paddingTop: 16, paddingHorizontal: spacing.md, paddingBottom: spacing.lg }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="business-outline" size={48} color="#CBD5E1" />
              <BaseText variant="body" color="textSecondary" style={{ marginTop: 8 }}>
                Không tìm thấy kho hàng nào
              </BaseText>
            </View>
          }
          ListFooterComponent={renderPaginationFooter}
        />
      )}

      {/* 2. Warehouse Products Detail Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={[styles.container, { backgroundColor: '#F8FAFC', paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          {/* Modal Header */}
          <View style={[styles.modalHeader, { backgroundColor: colors.primary }]}>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <BaseText style={styles.modalTitle} numberOfLines={1}>
                {selectedWarehouseDetail ? selectedWarehouseDetail.name : 'Chi tiết kho'}
              </BaseText>
              <BaseText style={styles.modalSubtitle}>
                {selectedWarehouseDetail?.code || ''} • Tồn kho & Lô hàng
              </BaseText>
            </View>
            <View style={{ width: 40 }} />
          </View>

          {/* Modal Search Input */}
          <View style={styles.modalSearchSection}>
            <View style={styles.searchInputWrapper}>
              <Ionicons name="search" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Tìm kiếm tên SP, SKU hoặc Mã lô..."
                placeholderTextColor="#94A3B8"
                value={modalSearchQuery}
                onChangeText={(text) => {
                  setModalSearchQuery(text);
                  setModalPage(1);
                }}
              />
              {!!modalSearchQuery && (
                <TouchableOpacity onPress={() => { setModalSearchQuery(''); setModalPage(1); }}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Modal Product List */}
          {modalLoading ? (
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <BaseText variant="caption" color="textSecondary" style={{ marginTop: 8 }}>
                Đang tải sản phẩm kho...
              </BaseText>
            </View>
          ) : (
            <FlatList
              data={paginatedModalInventory}
              keyExtractor={(item) => item._id}
              renderItem={renderDetailItem}
              contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 20 }}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="cube-outline" size={48} color="#CBD5E1" />
                  <BaseText variant="body" color="textSecondary" style={{ marginTop: 8 }}>
                    Không có sản phẩm nào trong kho này
                  </BaseText>
                </View>
              }
              ListFooterComponent={renderModalPaginationFooter}
            />
          )}
        </View>
      </Modal>
      <ImageZoomModal
        visible={zoomModalVisible}
        imageUrl={zoomImageUrl}
        title={zoomTitle}
        onClose={() => setZoomModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // Dome Header Banner
  headerBanner: {
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  headerRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontWeight: '800',
    fontSize: 18,
    color: '#FFFFFF',
  },

  // Search embedded in Dome Header
  searchSection: {
    marginTop: 8,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#1E293B',
    paddingVertical: 0,
  },

  // Card Styles
  card: {
    padding: 14,
    borderRadius: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  codeBadge: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 6,
  },
  codeBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 12,
  },
  statusActive: {
    backgroundColor: '#E6F4EA',
  },
  statusInactive: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  statusActiveText: {
    color: '#137333',
  },
  statusInactiveText: {
    color: '#DC2626',
  },

  detailLink: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  detailLinkText: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  warehouseName: {
    fontWeight: '700',
    fontSize: 15,
    color: '#0F172A',
  },
  regionText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  addressText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 6,
    lineHeight: 16,
  },

  // Capacity Bar
  capacityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  capacityLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  capacityValue: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
  },

  // Metrics Box
  metricsBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginTop: 10,
    paddingVertical: 8,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricColBorder: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },

  // Modal Styles
  modalHeader: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalTitle: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  modalSubtitle: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  modalSearchSection: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },

  // Product Detail Card Styles
  detailCard: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  detailTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  prodImgWrapper: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  prodImg: {
    width: 44,
    height: 44,
    resizeMode: 'cover',
  },
  detailProdName: {
    fontWeight: '700',
    fontSize: 13.5,
    color: '#0F172A',
    lineHeight: 18,
  },
  unitBadge: {
    backgroundColor: '#E0F2FE',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginTop: 3,
  },
  unitBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0284C7',
  },

  detailStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  detailStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },

  // Barcode Box
  barcodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expiryInfoCol: {
    alignItems: 'flex-end',
  },
  hsdRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hsdDateText: {
    fontSize: 11.5,
    color: '#0F172A',
  },
  daysBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  daysText: {
    fontSize: 10,
    fontWeight: '700',
  },

  // Detail Grid Box
  detailGridBox: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailGridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.3,
  },
  gridSubLabel: {
    fontSize: 9.5,
    color: '#94A3B8',
    marginBottom: 2,
  },

  // Pagination
  paginationContainer: {
    marginTop: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  paginationControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 4,
  },
  pageNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  pageNavBtnDisabled: {
    backgroundColor: '#F8FAFC',
    opacity: 0.6,
  },
  pageNavText: {
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: 4,
  },
  pageInfoText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  pillsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  pillBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 3,
  },
  pillBtnInactive: {
    backgroundColor: '#F1F5F9',
  },

  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
