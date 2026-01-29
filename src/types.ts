export interface CSVFileData {
  name: string;
  headers: string[];
  columns: Record<string, number[]>;
  rowCount: number;
  timeKey: string;
  isValid: boolean;
}

export interface BoundingBox {
  x0: number | string;
  x1: number | string;
  y0: number | string;
  y1: number | string;
}
