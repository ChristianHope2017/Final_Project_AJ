// script.js
// Interactive multi-line D3 chart with color scale, clickable legend,
// smooth transitions, and SVG → PNG export functionality.

// -----------------------------
// Chart layout and sizing
// -----------------------------
const margin = { top: 40, right: 20, bottom: 50, left: 60 };
const svgWidth = 920;
const svgHeight = 480;
const width = svgWidth - margin.left - margin.right;
const height = svgHeight - margin.top - margin.bottom;

// Month labels used across chart
const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// Main SVG container
const svg = d3.select("#chart")
  .append("svg")
  .attr("width", svgWidth)
  .attr("height", svgHeight);

// Chart group with margin applied
const chartG = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// -----------------------------
// Scales + Axes
// -----------------------------
const x = d3.scalePoint().domain(months).range([0, width]).padding(0.5);
const y = d3.scaleLinear().range([height, 0]);

const xAxisG = chartG.append("g").attr("transform", `translate(0, ${height})`);
const yAxisG = chartG.append("g");

// Line generator using smooth curve
const line = d3.line()
  .x(d => x(d.month))
  .y(d => y(d.value))
  .curve(d3.curveMonotoneX);

// Categorical color palette
const color = d3.scaleOrdinal(d3.schemeTableau10);

// Tooltip div container
const tooltip = d3.select("body")
  .append("div")
  .attr("class", "tooltip")
  .style("display", "none");

// Global state used by multiple update functions
let dataset; // raw CSV rows
let series;  // processed district -> monthly values
let currentSelection = "All Districts"; // dropdown value
let legendState = {}; // tracks highlight/dim for each district


// -----------------------------
// Load CSV and initialize chart
// -----------------------------
d3.csv(dataUrl).then(raw => {

  // Convert all month strings to numeric rainfall values
  raw.forEach(r => months.forEach(m => r[m] = +r[m]));

  dataset = raw;
  const districtNames = raw.map(d => d.District_Location);

  // Convert each row into line-series format
  series = raw.map(row => ({
    id: row.District_Location,
    values: months.map(m => ({ month: m, value: row[m] })),
    color: null
  }));

  color.domain(districtNames);
  series.forEach(s => s.color = color(s.id));

  // Default legend state: everything normal
  series.forEach(s => legendState[s.id] = "normal");

  // Build dropdown menu
  const select = d3.select("#district-select");
  select.append("option").attr("value", "All Districts").text("All Districts");
  select.selectAll("option.district")
    .data(districtNames)
    .enter()
    .append("option")
    .attr("class", "district")
    .attr("value", d => d)
    .text(d => d);

  // Dropdown change handler
  select.on("change", function () {
    currentSelection = this.value;

    if (currentSelection === "All Districts") {
      // Reset to full view
      Object.keys(legendState).forEach(k => legendState[k] = "normal");
      updateLegend();
      showAllSeries(true);
    } else {
      // Highlight single series, dim all others
      Object.keys(legendState).forEach(k =>
        legendState[k] = (k === currentSelection ? "highlighted" : "dimmed")
      );
      updateLegend();
      showSingleSeries(currentSelection, true);
    }
  });

  drawLegend();     // Build legend
  showAllSeries(false); // Initial drawing
});


// -----------------------------
// LEGEND SYSTEM
// -----------------------------

// Build legend UI (color box + label)
function drawLegend() {
  const legendDiv = d3.select("#legend");
  legendDiv.html(""); // Clear old legend

  const items = legendDiv.selectAll(".legend-item")
    .data(series)
    .enter()
    .append("div")
    .attr("class", "legend-item")
    .on("click", (event, d) => {
      // If dropdown has a specific district selected, treat clicks as selection change
      if (currentSelection !== "All Districts") {
        d3.select("#district-select").property("value", d.id);
        currentSelection = d.id;

        Object.keys(legendState).forEach(k =>
          legendState[k] = (k === d.id ? "highlighted" : "dimmed")
        );

        updateLegend();
        showSingleSeries(d.id, true);
        return;
      }

      // If in All Districts mode: clicking toggles highlight/dim behavior.
      const state = legendState[d.id];

      if (state === "normal") {
        Object.keys(legendState).forEach(k =>
          legendState[k] = (k === d.id ? "highlighted" : "dimmed")
        );
        updateLegend();
        highlightSeries(d.id, true);

      } else if (state === "highlighted") {
        // Clicking highlighted returns chart to normal state
        Object.keys(legendState).forEach(k => legendState[k] = "normal");
        updateLegend();
        showAllSeries(true);

      } else if (state === "dimmed") {
        // Clicking dimmed highlights it
        Object.keys(legendState).forEach(k =>
          legendState[k] = (k === d.id ? "highlighted" : "dimmed")
        );
        updateLegend();
        highlightSeries(d.id, true);
      }
    });

  // Color square
  items.append("div")
    .attr("class", "legend-swatch")
    .style("background", d => d.color);

  // Text label
  items.append("div")
    .attr("class", "legend-label")
    .text(d => d.id);
}

// Update legend opacity based on legendState mapping
function updateLegend() {
  const legendItems = d3.selectAll(".legend-item").data(series);

  legendItems.select(".legend-swatch")
    .style("opacity", d => legendState[d.id] === "dimmed" ? 0.35 : 1);

  legendItems.select(".legend-label")
    .style("opacity", d => legendState[d.id] === "dimmed" ? 0.5 : 1);
}


// -----------------------------
// FULL MULTI-SERIES DRAWING
// -----------------------------
function showAllSeries(animate = true) {

  // Set Y-axis domain using all districts
  const maxY = d3.max(series, s =>
    d3.max(s.values, v => v.value)
  );
  y.domain([0, maxY]).nice();

  xAxisG.transition().duration(animate ? 600 : 0).call(d3.axisBottom(x));
  yAxisG.transition().duration(animate ? 600 : 0).call(d3.axisLeft(y));

  // Data join on series
  const seriesSelection = chartG.selectAll(".series")
    .data(series, d => d.id);

  // Remove any no-longer-used series
  seriesSelection.exit()
    .transition().duration(600)
    .style("opacity", 0)
    .remove();

  // Create entering groups
  const seriesEnter = seriesSelection.enter()
    .append("g")
    .attr("class", "series")
    .style("opacity", 0);

  seriesEnter.append("path")
    .attr("class", "line")
    .attr("fill", "none")
    .attr("stroke-width", 2.5)
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round");

  seriesEnter.append("g")
    .attr("class", "points");

  const seriesMerged = seriesEnter.merge(seriesSelection);

  // Update line paths
  seriesMerged.select(".line")
    .transition().duration(animate ? 800 : 0)
    .attr("stroke", d => d.color)
    .attr("d", d => line(d.values))
    .style("opacity", d => legendState[d.id] === "dimmed" ? 0.12 : 1)
    .attr("stroke-width", d => legendState[d.id] === "highlighted" ? 4 : 2.5);

  // Update points for each series
  seriesMerged.select(".points")
    .each(function (s) {
      const pts = d3.select(this).selectAll("circle.point")
        .data(s.values, v => v.month);

      pts.exit().transition().duration(400).attr("r", 0).remove();

      pts.enter().append("circle")
        .attr("class", "point")
        .attr("r", 0)
        .attr("cx", v => x(v.month))
        .attr("cy", v => y(v.value))
        .merge(pts)
        .transition().duration(animate ? 800 : 0)
        .attr("cx", v => x(v.month))
        .attr("cy", v => y(v.value))
        .attr("r", legendState[s.id] === "dimmed" ? 2 : 4)
        .style("fill", s.color)
        .style("opacity", legendState[s.id] === "dimmed" ? 0.15 : 1);
    });

  // Fade-in animation for new elements
  seriesEnter
    .transition().duration(700)
    .style("opacity", 1);

  // Tooltip interactions
  chartG.selectAll("circle.point")
    .on("mousemove", (event, d) => {
      const seriesNode = d3.select(event.target.parentNode.parentNode).datum();
      tooltip.style("display", "block")
        .html(`<strong>${seriesNode.id}</strong><br>${d.month}: ${d.value} mm`)
        .style("left", (event.pageX + 12) + "px")
        .style("top", (event.pageY - 28) + "px");
    })
    .on("mouseout", () => tooltip.style("display", "none"));
}


// -----------------------------
// SINGLE-SERIES MODE (Dropdown)
// -----------------------------
function showSingleSeries(districtId, animate = true) {

  const s = series.find(x => x.id === districtId);

  const maxY = d3.max(s.values, v => v.value);
  y.domain([0, maxY]).nice();

  xAxisG.transition().duration(animate ? 600 : 0).call(d3.axisBottom(x));
  yAxisG.transition().duration(animate ? 600 : 0).call(d3.axisLeft(y));

  const seriesSelection = chartG.selectAll(".series")
    .data([s], d => d.id);

  // Remove all but the selected series
  seriesSelection.exit()
    .transition().duration(600)
    .style("opacity", 0)
    .remove();

  const seriesEnter = seriesSelection.enter()
    .append("g")
    .attr("class", "series")
    .style("opacity", 0);

  seriesEnter.append("path")
    .attr("class", "line")
    .attr("fill", "none")
    .attr("stroke-width", 3)
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round");

  seriesEnter.append("g").attr("class", "points");

  const seriesMerged = seriesEnter.merge(seriesSelection);

  seriesMerged.select(".line")
    .transition().duration(animate ? 800 : 0)
    .attr("stroke", s.color)
    .attr("d", line(s.values))
    .style("opacity", 1)
    .attr("stroke-width", 3);

  const pts = seriesMerged.select(".points")
    .selectAll("circle.point").data(s.values, v => v.month);

  pts.exit().transition().duration(400).attr("r", 0).remove();

  pts.enter().append("circle")
    .attr("class", "point")
    .attr("r", 0)
    .attr("cx", v => x(v.month))
    .attr("cy", v => y(v.value))
    .merge(pts)
    .transition().duration(animate ? 800 : 0)
    .attr("cx", v => x(v.month))
    .attr("cy", v => y(v.value))
    .attr("r", 5)
    .style("fill", s.color)
    .style("opacity", 1);

  // fade in newly added
  seriesEnter.transition().duration(700).style("opacity", 1);

  // Tooltip binding
  chartG.selectAll("circle.point")
    .on("mousemove", (event, d) => {
      tooltip.style("display", "block")
        .html(`<strong>${s.id}</strong><br>${d.month}: ${d.value} mm`)
        .style("left", (event.pageX + 12) + "px")
        .style("top", (event.pageY - 28) + "px");
    })
    .on("mouseout", () => tooltip.style("display", "none"));
}


// -----------------------------
// HIGHLIGHT MODE (Legend Click)
// -----------------------------
function highlightSeries(districtId, animate = true) {

  // First ensure all series exist on screen
  showAllSeries(false);

  chartG.selectAll(".series")
    .transition().duration(animate ? 600 : 0)
    .style("opacity", d => legendState[d.id] === "dimmed" ? 0.12 : 1);

  chartG.selectAll(".line")
    .transition().duration(animate ? 600 : 0)
    .attr("stroke-width", d => legendState[d.id] === "highlighted" ? 4 : 2.2);
}


// -----------------------------
// PNG EXPORT FUNCTIONALITY
// -----------------------------
document.getElementById("export-png").addEventListener("click", () => {

  const svgNode = document.querySelector("#chart svg");
  const serializer = new XMLSerializer();
  let svgString = serializer.serializeToString(svgNode);

  // Inline CSS rules → ensures exported PNG matches styles
  const cssText = Array.from(document.styleSheets)
    .map(sheet => {
      try {
        return Array.from(sheet.cssRules)
          .map(rule => rule.cssText)
          .join("\n");
      } catch (e) {
        return "";
      }
    })
    .join("\n");

  svgString = `<svg xmlns='http://www.w3.org/2000/svg'>` + svgString + `</svg>`;

  // Encode SVG → Image → Canvas → PNG
  const imgsrc = 'data:image/svg+xml;base64,' +
    btoa(unescape(encodeURIComponent(svgString)));

  const canvas = document.createElement("canvas");
  canvas.width = svgNode.width.baseVal.value;
  canvas.height = svgNode.height.baseVal.value;

  const ctx = canvas.getContext("2d");

  const image = new Image();
  image.onload = function () {
    ctx.fillStyle = "#ffffff"; // white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    const a = document.createElement("a");
    a.download = "belize_rainfall_chart.png";
    a.href = canvas.toDataURL("image/png");
    a.click();
  };

  image.onerror = function (err) {
    console.error("Could not export PNG", err);
    alert("Export failed — see console for details.");
  };

  image.src = imgsrc;
});
