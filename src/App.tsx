import React, { useState, useMemo, useEffect, useRef } from "react";
import Papa from "papaparse";
import Plot from "react-plotly.js";
import type { Data, Layout, Shape } from "plotly.js";
import type { CSVFileData, BoundingBox } from "./types";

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
    boundingBox,
    onBoundingBoxChange,
    visibility,
  }: {
    yColumn: string;
    filesData: CSVFileData[];
    boundingBox: BoundingBox;
    onBoundingBoxChange: (box: BoundingBox) => void;
    visibility: "all" | "valid" | "invalid";
  }) => {
    const { ref, isInView } = useInView({
      threshold: 0.1,
      rootMargin: "200px",
    });

    const data: Data[] = useMemo(() => {
      // Only calculate data if the chart is in or near view to save CPU
      if (!isInView && filesData.length > 0) return [];

      const invalidPalette = [
        "#f59e0b", // Amber-500
        "#f97316", // Orange-500
        "#f43f5e", // Rose-500
        "#d946ef", // Fuchsia-500
        "#06b6d4", // Cyan-500
        "#8b5cf6", // Violet-500 (distinct from Indigo)
        "#ec4899", // Pink-500
      ];

      return filesData
        .filter((file) => {
          if (!file.headers.includes(yColumn)) return false;
          if (visibility === "valid") return file.isValid;
          if (visibility === "invalid") return !file.isValid;
          return true;
        })
        .map((file, index) => {
          const rawX = file.columns[file.timeKey] || [];
          const rawY = file.columns[yColumn] || [];

          const xValues = new Float64Array(rawX.length);
          const yValues = new Float64Array(rawY.length);

          for (let i = 0; i < rawX.length; i++) {
            xValues[i] = rawX[i];
            yValues[i] = rawY[i];
          }

          // Assign a stable color for invalid files based on their index
          const color = file.isValid
            ? "#10b981"
            : invalidPalette[index % invalidPalette.length];

          return {
            x: xValues,
            y: yValues,
            name: `${file.name}${file.isValid ? " (Valid)" : " (Invalid)"}`,
            type: "scattergl",
            mode: "lines",
            line: {
              color: color,
              width: file.isValid ? 2.5 : 1.5,
              dash: file.isValid ? "solid" : "dash",
            },
            opacity: file.isValid ? 1 : 0.8,
          } as Data;
        });
    }, [filesData, yColumn, isInView, visibility]);

    const shapes = useMemo(() => {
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
            color: "red",
            width: 2,
          },
          fillcolor: "rgba(255, 255, 255)",
          layer: "above",
        },
      ];
    }, [boundingBox]);

    const layout: Partial<Layout> = useMemo(
      () => ({
        autosize: true,
        height: 400,
        margin: { t: 30, b: 50, l: 60, r: 20 },
        xaxis: { title: { text: "Time" } },
        yaxis: { title: { text: yColumn } },
        dragmode: "zoom",
        shapes: shapes as Partial<Shape>[],
        legend: { orientation: "h", y: -0.2 },
        hovermode: "x unified",
        uirevision: "true",
      }),
      [yColumn, shapes],
    );

    return (
      <div
        ref={ref}
        className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg mb-8 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
          <h3 className="text-2xl font-bold text-gray-800 dark:text-gray-100">
            {yColumn}
          </h3>

          <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
            <p className="text-xs font-bold uppercase text-gray-500 mb-3">
              Bounding Box (Plot Marker)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(["x0", "x1", "y0", "y1"] as const).map((key) => (
                <div key={key}>
                  <label className="block text-[10px] font-bold text-gray-400 mb-1 uppercase">
                    {key}
                  </label>
                  <input
                    type="number"
                    value={boundingBox[key]}
                    onChange={(e) =>
                      onBoundingBoxChange({
                        ...boundingBox,
                        [key]: e.target.value,
                      })
                    }
                    className="w-full px-2 py-1.5 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder={key}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="w-full h-[400px] overflow-hidden rounded-xl border border-gray-100 dark:border-gray-700 flex items-center justify-center bg-gray-50 dark:bg-gray-900/50">
          {isInView ? (
            <Plot
              data={data}
              layout={layout}
              config={{
                responsive: true,
                scrollZoom: true,
                displaylogo: false,
                modeBarButtonsToAdd: ["select2d"],
              }}
              onSelected={(e) => {
                if (!e || !e.range) return;
                onBoundingBoxChange({
                  x0: e.range.x[0].toFixed(2),
                  x1: e.range.x[1].toFixed(2),
                  y0: e.range.y[0].toFixed(2),
                  y1: e.range.y[1].toFixed(2),
                });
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
  const [boundingBoxes, setBoundingBoxes] = useState<
    Record<string, BoundingBox>
  >({});
  const [visibility, setVisibility] = useState<"all" | "valid" | "invalid">(
    "all",
  );

  // State for bounding boxes

  const handleFileUpload = (
    event: React.ChangeEvent<HTMLInputElement>,
    isValid: boolean,
  ) => {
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
            isValid,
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

  const handleBoundingBoxChange = React.useCallback(
    (col: string, box: BoundingBox) => {
      setBoundingBoxes((prev) => ({
        ...prev,
        [col]: box,
      }));
    },
    [],
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-10">
          <h1 className="text-4xl font-extrabold tracking-tight mb-2 bg-linear-to-r from-blue-600 to-indigo-500 bg-clip-text text-transparent">
            TEL Plot Marker
          </h1>
          <p className="text-gray-600 dark:text-gray-400">CSV analysis tool.</p>
        </header>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* File Upload Section */}
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Valid Files
            </h2>
            <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-emerald-200 dark:border-emerald-900/30 rounded-xl cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-900/10 transition-colors">
              <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center px-4">
                <p className="mb-2 text-sm text-emerald-700 dark:text-emerald-300">
                  <span className="font-semibold text-emerald-600">
                    Upload Valid
                  </span>{" "}
                  CSVs
                </p>
                <p className="text-[10px] text-emerald-500/70">
                  Highlighted as solid emerald lines
                </p>
              </div>
              <input
                type="file"
                multiple
                accept=".csv"
                className="hidden"
                onChange={(e) => handleFileUpload(e, true)}
              />
            </label>
          </div>
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-red-600 dark:text-red-400">
              <span className="w-2 h-2 rounded-full bg-red-500"></span>
              Invalid Files
            </h2>
            <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-red-200 dark:border-red-900/30 rounded-xl cursor-pointer hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors">
              <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center px-4">
                <p className="mb-2 text-sm text-red-700 dark:text-red-300">
                  <span className="font-semibold text-red-600">
                    Upload Invalid
                  </span>{" "}
                  CSVs
                </p>
                <p className="text-[10px] text-red-500/70">
                  Highlighted as dashed red lines
                </p>
              </div>
              <input
                type="file"
                multiple
                accept=".csv"
                className="hidden"
                onChange={(e) => handleFileUpload(e, false)}
              />
            </label>
          </div>
        </section>

        {/* Files List */}
        {filesData.length > 0 && (
          <section className="mb-8">
            <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800">
              <p className="text-xs font-semibold uppercase text-gray-500 mb-3">
                Loaded Files:
              </p>
              <div className="flex flex-col gap-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                {filesData.map((f, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border ${
                      f.isValid
                        ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200"
                        : "bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800/50 text-red-800 dark:text-red-200"
                    }`}
                  >
                    <span className="truncate flex-1 font-medium">
                      {f.name}
                    </span>
                    <span className="ml-2 opacity-60 text-[10px] whitespace-nowrap">
                      {f.rowCount.toLocaleString()} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Visibility Toggler */}
        <section className="mb-8">
          <div className="flex ml-auto w-fit bg-gray-100 dark:bg-gray-800 p-1.5 rounded-xl border border-gray-200 dark:border-gray-700">
            {(["all", "valid", "invalid"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setVisibility(mode)}
                className={`cursor-pointer px-5 py-2 rounded-lg text-xs font-bold transition-all duration-200 capitalize ${
                  visibility === mode
                    ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-sm ring-1 ring-gray-200 dark:ring-gray-600"
                    : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                }`}
              >
                {mode === "all" ? "Show Both" : `${mode} Only`}
              </button>
            ))}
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
                  boundingBox={
                    boundingBoxes[col] || {
                      x0: "",
                      x1: "",
                      y0: "",
                      y1: "",
                    }
                  }
                  onBoundingBoxChange={(box) =>
                    handleBoundingBoxChange(col, box)
                  }
                  visibility={visibility}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 bg-gray-100/50 dark:bg-gray-900/50 rounded-3xl border border-dashed border-gray-300 dark:border-gray-800">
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
