import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useDeferredValue,
} from "react";
import Papa from "papaparse";
import Plot from "react-plotly.js";
import type { Data, Layout, Shape, PlotRelayoutEvent } from "plotly.js";
import type { CSVFileData, BoundingBox, Scaling } from "./types";

// Optimization: Use Intersection Observer to only render plots in view
const useInView = (options?: IntersectionObserverInit) => {
  const [isInView, setIsInView] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
    }, options);

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, [options]);

  return { ref, isInView };
};

const PlotlyChart = React.memo(
  ({
    yColumn,
    filesData,
    scaling,
    boundingBox,
    onBoundingBoxChange,
  }: {
    yColumn: string;
    filesData: CSVFileData[];
    scaling: Scaling;
    boundingBox: BoundingBox;
    onBoundingBoxChange: (box: BoundingBox) => void;
  }) => {
    const { ref, isInView } = useInView({
      threshold: 0.1,
      rootMargin: "200px",
    });

    const data: Data[] = useMemo(() => {
      // Only calculate data if the chart is in or near view to save CPU
      if (!isInView && filesData.length > 0) return [];

      return filesData
        .filter((file) => file.headers.includes(yColumn))
        .map((file) => {
          const rawX = file.columns[file.timeKey] || [];
          const rawY = file.columns[yColumn] || [];

          // Faster multiplication in loops
          const xValues = new Float64Array(rawX.length);
          const yValues = new Float64Array(rawY.length);

          for (let i = 0; i < rawX.length; i++) {
            xValues[i] = rawX[i] * scaling.x;
            yValues[i] = rawY[i] * scaling.y;
          }

          return {
            x: xValues,
            y: yValues,
            name: file.name,
            type: "scattergl",
            mode: "lines",
          } as Data;
        });
    }, [filesData, yColumn, scaling, isInView]);

    const shapes: Partial<Shape>[] = useMemo(() => {
      const { x0, x1, y0, y1 } = boundingBox;
      if (x0 === "" || x1 === "" || y0 === "" || y1 === "") return [];

      return [
        {
          type: "rect",
          xref: "x",
          yref: "y",
          x0: Number(x0),
          y1: Number(y1),
          x1: Number(x1),
          y0: Number(y0),
          line: {
            color: "rgba(255, 0, 0, 1)",
            width: 2,
          },
          fillcolor: "rgba(255, 0, 0, 0.1)",
        },
      ];
    }, [boundingBox]);

    const layout: Partial<Layout> = useMemo(
      () => ({
        autosize: true,
        height: 400,
        margin: { t: 30, b: 50, l: 60, r: 20 },
        xaxis: { title: { text: "Time (scaled)" } },
        yaxis: { title: { text: `${yColumn} (scaled)` } },
        shapes: shapes as Shape[],
        dragmode: "drawrect",
        legend: { orientation: "h", y: -0.2 },
        // Hovermode 'closest' is faster for scattergl
        hovermode: "closest",
      }),
      [yColumn, shapes],
    );

    return (
      <div
        ref={ref}
        className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-lg mb-6 min-h-[450px]"
      >
        <h3 className="text-xl font-semibold mb-4 text-gray-800 dark:text-gray-100">
          {yColumn}
        </h3>
        <div className="w-full h-[400px] overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center bg-gray-50 dark:bg-gray-900/50">
          {isInView ? (
            <Plot
              data={data}
              layout={layout}
              config={{
                responsive: true,
                scrollZoom: true,
                modeBarButtonsToAdd: ["drawrect", "eraseshape"],
                displaylogo: false,
              }}
              onRelayout={(e: PlotRelayoutEvent) => {
                if (e["shapes[0].x0"] !== undefined) {
                  onBoundingBoxChange({
                    x0: Number(e["shapes[0].x0"]).toFixed(4),
                    x1: Number(e["shapes[0].x1"]).toFixed(4),
                    y0: Number(e["shapes[0].y0"]).toFixed(4),
                    y1: Number(e["shapes[0].y1"]).toFixed(4),
                  });
                } else if (e.shapes && e.shapes.length > 0) {
                  const lastShape = e.shapes[e.shapes.length - 1];
                  if (lastShape.type === "rect") {
                    onBoundingBoxChange({
                      x0: Number(lastShape.x0).toFixed(4),
                      x1: Number(lastShape.x1).toFixed(4),
                      y0: Number(lastShape.y0).toFixed(4),
                      y1: Number(lastShape.y1).toFixed(4),
                    });
                  }
                }
              }}
              className="w-full h-full"
            />
          ) : (
            <div className="text-gray-400 flex flex-col items-center gap-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
              <p className="text-sm">Loading chart context...</p>
            </div>
          )}
        </div>
      </div>
    );
  },
);

export default function App() {
  const [filesData, setFilesData] = useState<CSVFileData[]>([]);
  const [scaling, setScaling] = useState<Scaling>({ x: 1, y: 1 });
  const [boundingBox, setBoundingBox] = useState<BoundingBox>({
    x0: "",
    x1: "",
    y0: "",
    y1: "",
  });

  // Use deferred values to keep input fields snappy even with many charts
  const deferredScaling = useDeferredValue(scaling);
  const deferredBoundingBox = useDeferredValue(boundingBox);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFilesData: CSVFileData[] = [];
    let processedCount = 0;

    Array.from(files).forEach((file) => {
      Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results: Papa.ParseResult<Record<string, unknown>>) => {
          const headers = (results.meta.fields || []).map((h) => h.trim());
          const timeKey = headers.find((h) => h.toUpperCase() === "TIME") || "";

          // Performance Optimization: Convert array of objects to object of arrays
          const columns: Record<string, number[]> = {};
          headers.forEach((h) => {
            columns[h] = [];
          });

          results.data.forEach((row: Record<string, unknown>) => {
            headers.forEach((h) => {
              const val = row[h] as unknown as number;
              columns[h].push(typeof val === "number" ? val : 0);
            });
          });

          newFilesData.push({
            name: file.name,
            headers,
            columns,
            rowCount: results.data.length,
            timeKey,
          });

          processedCount++;
          if (processedCount === files.length) {
            setFilesData((prev) => [...prev, ...newFilesData]);
          }
        },
      });
    });
  };

  const uniqueYColumns = useMemo(() => {
    const cols = new Set<string>();
    filesData.forEach((file) => {
      file.headers.forEach((header) => {
        if (header.toUpperCase() !== "TIME" && header !== "") {
          cols.add(header);
        }
      });
    });
    return Array.from(cols);
  }, [filesData]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    key: keyof BoundingBox,
  ) => {
    setBoundingBox((prev) => ({ ...prev, [key]: e.target.value }));
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-10">
          <h1 className="text-4xl font-extrabold tracking-tight mb-2 bg-linear-to-r from-blue-600 to-indigo-500 bg-clip-text text-transparent">
            TEL Plot Marker
          </h1>
          <p className="text-gray-600 dark:text-gray-400">CSV analysis tool.</p>
        </header>

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
          {/* File Upload Section */}
          <div className="lg:col-span-1 bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <span className="p-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 rounded-lg">
                📁
              </span>
              CSV Ingestion
            </h2>
            <div className="flex flex-col gap-4">
              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">
                    <span className="font-semibold">Click to upload</span> or
                    drag and drop
                  </p>
                  <p className="text-xs text-gray-400">
                    Select multiple CSV files
                  </p>
                </div>
                <input
                  type="file"
                  multiple
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>

              {filesData.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase text-gray-500 mb-2">
                    Loaded Files:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {filesData.map((f, i) => (
                      <span
                        key={i}
                        className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded-md text-xs border border-gray-200 dark:border-gray-700"
                      >
                        {f.name} ({f.rowCount.toLocaleString()} pts)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Controls Section */}
          <div className="lg:col-span-2 bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                <span className="p-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-lg">
                  ⚖️
                </span>
                Axis Scaling
              </h2>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    X-Axis Scale
                  </label>
                  <input
                    type="number"
                    value={scaling.x}
                    onChange={(e) =>
                      setScaling((prev) => ({
                        ...prev,
                        x: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Y-Axis Scale
                  </label>
                  <input
                    type="number"
                    value={scaling.y}
                    onChange={(e) =>
                      setScaling((prev) => ({
                        ...prev,
                        y: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                <span className="p-1.5 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-lg">
                  🔲
                </span>
                Bounding Box
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {["x0", "x1", "y0", "y1"].map((key) => (
                  <div key={key}>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase text-[10px]">
                      {key}
                    </label>
                    <input
                      type="number"
                      value={boundingBox[key as keyof BoundingBox]}
                      onChange={(e) =>
                        handleInputChange(e, key as keyof BoundingBox)
                      }
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      placeholder={key}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <main>
          {uniqueYColumns.length > 0 ? (
            <div className="grid grid-cols-1 gap-8">
              {uniqueYColumns.map((col) => (
                <PlotlyChart
                  key={col}
                  yColumn={col}
                  filesData={filesData}
                  scaling={deferredScaling}
                  boundingBox={deferredBoundingBox}
                  onBoundingBoxChange={setBoundingBox}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 bg-gray-100/50 dark:bg-gray-900/50 rounded-3xl border border-dashed border-gray-300 dark:border-gray-800">
              <span className="text-4xl mb-4">📊</span>
              <p className="text-gray-500">
                No data to display. Upload CSV files to generate charts.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
