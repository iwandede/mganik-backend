export interface ReduceStockRequest {
  quantity: number;
}

export interface ReduceStockResponse {
  success: boolean;
  message: string;
  data: {
    productId: number;
    productName: string;
    stockBefore: number;
    stockAfter: number;
    quantityReduced: number;
    timestamp: Date;
  };
}

export interface InventoryReportItem {
  id: number;
  name: string;
  stock: number;
  category: {
    id: number;
    name: string;
  };
}

export interface InventoryReportResponse {
  success: boolean;
  data: InventoryReportItem[];
  meta: {
    total: number;
    timestamp: Date;
  };
}

export interface ErrorResponse {
  success: false;
  error: string;
  details?: any;
}

export enum StockAction {
  REDUCE = 'REDUCE',
  ADD = 'ADD',
  ADJUST = 'ADJUST',
}
