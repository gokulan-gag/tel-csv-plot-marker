export interface CSVFileData {
  name: string;
  headers: string[];
  data: Record<string, number | string>[];
  timeKey: string;
}

export interface BoundingBox {
  x0: number | string;
  x1: number | string;
  y0: number | string;
  y1: number | string;
}

export interface Scaling {
  x: number;
  y: number;
}
