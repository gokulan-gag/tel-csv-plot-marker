import { useState, useMemo } from "react";
import Papa from "papaparse";
import Plot from "react-plotly.js";
import { Data, Layout, Shape, PlotRelayoutEvent } from "plotly.js";
import { CSVFileData, BoundingBox, Scaling } from "./types";

const PlotlyChart = ({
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
  const data: Data[] = useMemo(() => {
    return filesData
      .filter((file) => file.headers.includes(yColumn))
      .map((file) => {
        const xValues = file.data.map((row) => {
          const val = row[file.timeKey];
          return (typeof val === "number" ? val : 0) * scaling.x;
        });
        const yValues = file.data.map((row) => {
          const val = row[yColumn];
          return (typeof val === "number" ? val : 0) * scaling.y;
        });

        return {
          x: xValues,
          y: yValues,
          name: file.name,
          type: "scattergl",
          mode: "lines",
        } as Data;
      });
  }, [filesData, yColumn, scaling]);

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

  const layout: Partial<Layout> = {
    autosize: true,
    height: 400,
    margin: { t: 30, b: 50, l: 60, r: 20 },
    xaxis: { title: "Time (scaled)" },
    yaxis: { title: `${yColumn} (scaled)` },
    shapes: shapes as Shape[],
    dragmode: "drawrect",
    legend: { orientation: "h", y: -0.2 },
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-lg mb-6">
      <h3 className="text-xl font-semibold mb-4 text-gray-800 dark:text-gray-100">
        {yColumn}
      </h3>
      <div className="w-full overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <Plot
          data={data}
          layout={layout}
          config={{
            responsive: true,
            scrollZoom: true,
            modeBarButtonsToAdd: ["drawrect", "eraseshape"] as any,
            displaylogo: false,
          }}
          onRelayout={(e: PlotRelayoutEvent | any) => {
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
      </div>
    </div>
  );
};

export default function App() {
  const [filesData, setFilesData] = useState<CSVFileData[]>([]);
  const [scaling, setScaling] = useState<Scaling>({ x: 1, y: 1 });
  const [boundingBox, setBoundingBox] = useState<BoundingBox>({
    x0: "",
    x1: "",
    y0: "",
    y1: "",
  });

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
        complete: (results) => {
          const headers = (results.meta.fields || []).map((h) => h.trim());
          const timeKey = headers.find((h) => h.toUpperCase() === "TIME") || "";

          const cleanedData = (results.data as any[]).map((row: any) => {
            const newRow: Record<string, number | string> = {};
            Object.keys(row).forEach((key) => {
              newRow[key.trim()] = row[key];
            });
            return newRow;
          });

          newFilesData.push({
            name: file.name,
            headers,
            data: cleanedData,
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
          <p className="text-gray-600 dark:text-gray-400">
            Professional CSV charting and analysis tool for engineering
            datasets.
          </p>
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
                        {f.name}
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
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    X0
                  </label>
                  <input
                    type="number"
                    value={boundingBox.x0}
                    onChange={(e) => handleInputChange(e, "x0")}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="x0"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    X1
                  </label>
                  <input
                    type="number"
                    value={boundingBox.x1}
                    onChange={(e) => handleInputChange(e, "x1")}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="x1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Y0
                  </label>
                  <input
                    type="number"
                    value={boundingBox.y0}
                    onChange={(e) => handleInputChange(e, "y0")}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="y0"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Y1
                  </label>
                  <input
                    type="number"
                    value={boundingBox.y1}
                    onChange={(e) => handleInputChange(e, "y1")}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="y1"
                  />
                </div>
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
                  scaling={scaling}
                  boundingBox={boundingBox}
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
