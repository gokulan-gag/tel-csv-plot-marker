Your task is to generate a complete React-vite and tailwindcss based charting solution that supports loading and visualizing multiple CSV files with potentially different numbers of columns.

========================
CORE FUNCTIONAL REQUIREMENTS
========================

1. CSV INGESTION
- Allow the user to select and load multiple CSV files at the same time.
- Parse all CSV files using a robust CSV parser (e.g., PapaParse).
- Treat the first row of each CSV as column headers.
- Do NOT assume fixed column positions.
- Trim column names and preserve their exact spelling (including units in brackets).

2. COLUMN GROUPING LOGIC
- For every CSV file, read all column names dynamically.
- Identify a common X-axis column, typically named "TIME" (case-insensitive match).
- All other columns are treated as Y-axis metrics.
- Group Y-axis columns across all CSV files by **exact column name match**.
  Example:
    - "Turbine Mass Flow Rate [mT] (g/s)" from all CSV files
      → one combined chart
    - "TC Speed [NTC] (rpm)" from all CSV files
      → another combined chart
- If a CSV file does not contain a given column, skip it for that chart.
- There may be more than two columns per CSV; build charts for every non-TIME column found.

3. CHART CREATION
- Generate one chart per unique Y-axis column name.
- Each chart:
  - Uses TIME as the X-axis
  - Plots one line per CSV file
  - Labels each line with the source CSV file name
- Charts must render dynamically based on uploaded files and discovered columns.

========================
INTERACTIVE FEATURES (MANDATORY)
========================

Each generated chart MUST support:

1. AXIS UNIT SCALING
- Provide user input fields to scale X-axis and Y-axis values independently.
- Scaling must be applied dynamically without reloading data.
- Axis labels must reflect the applied scaling.

2. RECTANGLE BOUNDING BOX
- Allow users to define a rectangular bounding box using numeric inputs:
  - x0, x1, y0, y1
- Render the bounding box using Plotly `shapes.type = "rect"`.
- Bounding box must update live when inputs change.

3. DRAW RECTANGLE ON CHART
- Enable Plotly’s native rectangle drawing mode (`dragmode: "drawrect"`).
- Capture drawn rectangle coordinates via chart events.
- Sync drawn rectangle values back to the bounding box input fields.

4. ZOOM AND PAN
- Enable zoom, pan, autoscale, and reset controls.
- Zooming and panning must not break bounding box rendering.

5. USER INPUT → REDRAW
- Any change to:
  - Axis scaling
  - Bounding box values
  - Loaded CSV files
- Must immediately re-render the affected charts.

========================
TECHNICAL CONSTRAINTS
========================

- Framework: React (functional components + hooks)
- Chart library: Plotly.js via react-plotly.js
- CSV parsing: PapaParse
- State management must be clean and predictable
- Avoid hardcoded column names except for TIME detection
- Handle large CSV files efficiently (prefer Plotly `scattergl` if needed)

========================
OUTPUT EXPECTATIONS
========================

The output must include:
- React component structure
- CSV parsing and grouping logic
- Dynamic chart rendering logic
- Plotly configuration for all interactive features
- Clear, readable, production-quality code

Do NOT:
- Hardcode column names
- Assume only two columns per CSV
- Merge unrelated metrics into the same chart
- Ignore missing columns in some CSVs

Your solution must be deterministic, scalable, and suitable for real-world engineering datasets.
