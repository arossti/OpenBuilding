// 4011-Dependency.js
// Dependency graph visualization using D3.js for TEUI Calculator v4.011
// Based on structure from 4007-dependency-graph.js
//
// This module provides interactive visualization of field dependencies and architectural
// relationships to help AI agents understand the application's execution flow and data dependencies.
//
// TODO - LOW PRIORITY UI/UX IMPROVEMENTS:
// - Fix architectural module borders (green=Foundation, blue=Coordination, red=Application)
// - Add focusOnNode implementation for better navigation
// - Optimize color mappings and legend organization
// - Performance improvements for large dependency graphs
// - Enhanced tooltip formatting and architectural module descriptions
// - Improve mobile responsiveness and touch interactions
//
// NOTE: Core functionality (field dependencies + architectural framework) is working.
// These improvements are aesthetic/UX enhancements, not mission-critical features.
//
// === AI AGENT USAGE EXAMPLES ===
// For programmatic access to dual-state dependencies (without UI visualization):
//
// // Get Target state dependencies (current visualization)
// const targetGraph = window.TEUI.StateManager.exportDependencyGraph("target");
//
// // Get Reference state dependencies (compliance calculations)
// const refGraph = window.TEUI.StateManager.exportDependencyGraph("reference");
//
// // Get complete dual-state analysis
// const analysis = window.TEUI.StateManager.getDualStateDependencyAnalysis();
// console.log(`Coverage: ${analysis.analysis.coverageRatio}, Total deps: ${analysis.analysis.totalDependencies}`);
//
// // Query specific dependency paths
// const climateToEnergy = refGraph.links.filter(l => l.source.includes("d_20"));

// Ensure TEUI namespace exists
window.TEUI = window.TEUI || {};

// DependencyGraph class for rendering dependency visualizations
window.TEUI.DependencyGraph = class DependencyGraph {
  constructor(
    containerSelector = "#dependencyDiagram .section-content .dependency-graph-container"
  ) {
    // Target specific container
    this.containerSelector = containerSelector;
    this.data = null;
    this.svg = null;
    this.simulation = null;
    this.width = 0;
    this.height = 0;

    // Visualization settings (Enhanced for architectural + field dependencies)
    this.settings = {
      nodeRadius: 15, // Base node size
      moduleNodeRadius: 25, // Larger size for architectural modules
      linkDistance: 150, // Increased link distance to give nodes more space
      chargeStrength: -600, // Stronger repulsion to prevent node overlap
      colorScheme: {
        // === ARCHITECTURAL MODULE GROUPS (AI Agent Framework) ===
        "🏗️ Foundation": "#2E8B57", // Sea Green - Core foundation modules
        "🧮 Coordination": "#4169E1", // Royal Blue - Coordination layer
        "🎯 Application": "#DC143C", // Crimson - Application layer sections

        // === SECTION GROUPS (User-facing names) ===
        "01. Totals": "#b07aa1", // Purple
        "02. Building Information": "#4e79a7", // Blue
        "03. Climate Calculations": "#f28e2c", // Orange
        "04. Actual vs. Target": "#e15759", // Red
        "05. CO2e Emissions": "#59a14f", // Green
        "06. Renewable Energy": "#59a14f", // Green
        "07. Water and DHW": "#1170aa", // Dark Blue
        "08. Indoor Air Quality": "#66c2a5", // Teal
        "09. Occupant & Internal Gains": "#ff9d9a", // Light Orange
        "10. Radiant Gains": "#fdae6b", // Light Orange
        "11. Transmission Losses": "#76b7b2", // Teal/Green
        "12. Volume and Surface": "#9c755f", // Brown
        "13. Mechanical Loads": "#af7aa1", // Purple
        "14. TEDI & TELI": "#bab0ab", // Grey
        "15. TEUI": "#b3b3cc", // Light Gray/Blue
        Other: "#8da0cb", // Light Blue/Grey Fallback
      },
      labelFontSize: 12, // Increased font size for better readability
      tooltipDelay: 500,
    };

    // "force" (as activated) or "hierarchical": the layout on screen
    this.layout = "force";

    // TODO: Consider moving colorScheme to a shared config?
  }

  /**
   * Initialize the graph from state manager data
   */
  initialize() {
    const stateManager = window.TEUI?.StateManager;
    const fieldManager = window.TEUI?.FieldManager;

    if (!stateManager || !fieldManager) {
      console.error(
        "[DependencyGraph] StateManager or FieldManager is required."
      );
      this.showErrorMessage("Initialization failed: Core modules not found.");
      return false; // Indicate failure
    }

    // Get dependency data FIRST
    try {
      if (typeof stateManager.exportDependencyGraph !== "function") {
        throw new Error(
          "StateManager does not have exportDependencyGraph method."
        );
      }
      this.data = stateManager.exportDependencyGraph();
      if (!this.data || !this.data.nodes || !this.data.links) {
        throw new Error("Invalid data format from exportDependencyGraph.");
      }
      console.log(
        "[DependencyGraph] Data loaded:",
        this.data.nodes.length,
        "nodes,",
        this.data.links.length,
        "links"
      );

      // Add group/type info to nodes
      this.enhanceNodeData(fieldManager);
    } catch (error) {
      console.error(
        "[DependencyGraph] Failed to get or process dependency data:",
        error
      );
      this.showErrorMessage(`Data loading failed: ${error.message}`);
      return false; // Indicate failure
    }

    // Data is loaded, now safe to setup UI that might depend on it
    return true; // Indicate success
  }

  /** Helper to add group/type info */
  enhanceNodeData(fieldManager) {
    this.data.nodes.forEach(node => {
      const fieldDef = fieldManager.getField(node.id);
      node.type = fieldDef?.type || "unknown";
      // Basic grouping (can be refined)
      if (!node.group) {
        node.group = this.getNodeGroup(node.id, fieldDef); // Use internal helper
      }
    });
  }

  /** Helper to determine node group */
  getNodeGroup(nodeId, fieldDef) {
    // Prioritize section info if available - now returns camelCase to match colorScheme
    if (fieldDef?.section) {
      // Return the section as-is since it's already in camelCase
      return fieldDef.section;
    }

    // Fallback to prefix-based section identification (camelCase)
    if (
      nodeId.startsWith("d_11") ||
      nodeId.startsWith("h_11") ||
      nodeId.startsWith("i_11")
    )
      return "transmissionLosses";
    if (nodeId.startsWith("d_13") || nodeId.startsWith("h_13"))
      return "mechanicalLoads";
    if (nodeId.startsWith("g_6")) return "mechanicalLoads"; // Equipment loads
    if (nodeId.startsWith("h_6")) return "mechanicalLoads"; // Equipment-related

    return "Other";
  }

  // Add this method to enhance node labels based on their values
  enhanceNodeLabel(node) {
    const stateManager = window.TEUI?.StateManager;
    if (!stateManager) return node.id;

    // Get the current value from StateManager
    const value = stateManager.getValue(node.id);

    // Create a more descriptive label
    let label = node.label || node.id;

    // Handle special cases for specific nodes or patterns
    if (node.id.startsWith("g_67") || node.id.startsWith("h_67")) {
      // Equipment nodes
      if (value !== null && value !== undefined && value !== "") {
        // Format using the standard global method
        const formattedValue = this.formatNodeValue(node.id, value);
        return `${label} (${formattedValue})`;
      }
      return label;
    }

    if (value !== null && value !== undefined && value !== "") {
      // For short values, append to the label
      if (value.toString().length < 20) {
        // Format using the standard global method
        const formattedValue = this.formatNodeValue(node.id, value);
        return `${label}: ${formattedValue}`;
      }
      // For longer values, just use the label
    }

    return label;
  }

  /**
   * Format a node value using the standard StateManager formatNumber method
   * @param {string} nodeId - The node ID
   * @param {any} value - The value to format
   * @returns {string} The formatted value
   */
  formatNodeValue(nodeId, value) {
    // Determine format type based on node ID patterns
    let formatType = "number-2dp";

    // Determine format based on nodeId conventions similar to how other sections do it
    if (nodeId.startsWith("g_") && !nodeId.startsWith("g_6")) {
      formatType = "number-3dp"; // U-Values typically have 3 decimal places
    } else if (nodeId.startsWith("f_") && !nodeId.startsWith("f_32")) {
      formatType = "number-2dp"; // RSI values typically have 2 decimal places
    } else if (nodeId === "d_107") {
      formatType = "percent-2dp"; // WWR (Window to Wall Ratio) is a percentage
    } else if (
      nodeId.startsWith("h_") &&
      parseFloat(value) <= 1 &&
      parseFloat(value) > 0
    ) {
      formatType = "percent-1dp"; // Small values in h_ are often percentages
    } else if (nodeId.includes("_14") || nodeId.includes("_15")) {
      // TEDI/TELI/TEUI sections typically have specific formats
      if (nodeId.endsWith("_144") || nodeId.endsWith("_145")) {
        formatType = "percent-0dp"; // Reduction percentages
      } else if (nodeId.endsWith("_141") || nodeId.endsWith("_142")) {
        formatType = "currency-2dp"; // Cost metrics
      }
    } else if (
      [
        "d_101",
        "d_102",
        "d_106",
        "i_101",
        "i_102",
        "i_103",
        "i_104",
        "k_101",
        "k_102",
        "k_103",
        "k_104",
      ].includes(nodeId)
    ) {
      formatType = "number-2dp-comma"; // Areas and kWh values with commas
    }

    // Use the global formatNumber function if available
    if (typeof window.TEUI?.formatNumber === "function") {
      return window.TEUI.formatNumber(value, formatType);
    }

    // Fallback to basic formatting if the global function isn't available
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return value;

    if (formatType.includes("percent")) {
      // Handle percentage formatting
      const decimals = formatType.includes("0dp")
        ? 0
        : formatType.includes("1dp")
          ? 1
          : 2;
      return (
        (numValue * 100).toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }) + "%"
      );
    } else if (formatType.includes("currency")) {
      // Handle currency formatting
      const decimals = formatType.includes("0dp")
        ? 0
        : formatType.includes("3dp")
          ? 3
          : 2;
      return (
        "$" +
        numValue.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      );
    } else {
      // Handle regular number formatting
      const decimals = formatType.includes("3dp") ? 3 : 2;
      const useCommas = formatType.includes("comma");
      return numValue.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: useCommas,
      });
    }
  }

  /**
   * Setup the SVG container
   */
  setupSvg() {
    const container = document.querySelector(this.containerSelector);
    if (!container) {
      console.error(
        `[DependencyGraph] Container not found: ${this.containerSelector}`
      );
      return;
    }

    // Clear any existing content (e.g., previous error message)
    container.innerHTML = "";

    // Create main container for the graph itself (ensure it's added)
    const graphContainer = document.createElement("div");
    graphContainer.className = "dependency-graph-svg-wrapper";
    container.appendChild(graphContainer);

    // The drawing's size is its frame's (obstyles.css, S17: the frame follows the window), in pixels, and its
    // viewBox is that same size: one unit a pixel on screen. A viewBox fixed at activation scaled the whole
    // drawing and left it cut off or letterboxed once the window changed (docs/workplans/O5-LIGHT-MODE.md, T4);
    // resized() keeps it in step. On paper, where the frame is the sheet's, the viewBox fits the last view to it.
    this.wrapper = graphContainer;
    if (!this.measure()) {
      this.width = container.clientWidth || 800;
      this.height = 650;
    }

    // Create SVG
    this.svg = d3
      .select(graphContainer)
      .append("svg")
      .attr("width", "100%")
      .attr("height", "100%")
      .attr("viewBox", `0 0 ${this.width} ${this.height}`)
      .attr("preserveAspectRatio", "xMidYMid meet")
      .style("cursor", "pointer"); // Set pointer cursor to indicate it's clickable

    if (typeof ResizeObserver !== "undefined") {
      if (this.resizeObserver) this.resizeObserver.disconnect();
      this.resizeObserver = new ResizeObserver(() => {
        clearTimeout(this.resizeTimer);
        this.resizeTimer = setTimeout(() => this.resized(), 150);
      });
      this.resizeObserver.observe(graphContainer);
    }

    // Zoom is now automatically enabled after activation (no overlay needed)

    // Create a group for the graph content (nodes and links)
    this.svg.append("g").attr("class", "graph-content");

    // Add arrow marker definition for the links
    this.svg
      .append("defs")
      .append("marker")
      .attr("id", "arrowhead")
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 35) // Increased to place arrows further from nodes
      .attr("refY", 0)
      .attr("orient", "auto")
      .attr("markerWidth", 8) // Larger arrowhead
      .attr("markerHeight", 8)
      .attr("xoverflow", "visible")
      .append("svg:path")
      .attr("d", "M 0,-5 L 10,0 L 0,5")
      .style("fill", "var(--dg-arrow, #666)") // Darker gray for better visibility
      .style("stroke", "none");

    // Create zoom behavior and store it for later use (e.g., resetView)
    this.zoom = d3
      .zoom()
      .scaleExtent([0.1, 4])
      .on("zoom", event => {
        this.svg
          .select("g.graph-content") // Target the correct group
          .attr("transform", event.transform);
        // A label holds its size on screen while the graph is zoomed out (the whole graph fits at about a
        // twentieth: a 12 px label drawn in the graph's units was 1 px tall); zoomed in past 1 it grows with it
        this.svg.style("--dg-k", Math.min(event.transform.k, 1));
      });

    // Apply zoom behavior immediately (activation button replaces overlay pattern)
    this.svg
      .call(this.zoom)
      .style("cursor", "grab") // Indicate pan is available
      .on("mousedown.cursor", function () {
        d3.select(this).style("cursor", "grabbing");
      })
      .on("mouseup.cursor", function () {
        d3.select(this).style("cursor", "grab");
      });

    // Listen for fullscreen changes to reapply zoom behavior
    document.addEventListener("fullscreenchange", () => {
      if (
        document.fullscreenElement &&
        document.fullscreenElement.classList.contains(
          "dependency-graph-svg-wrapper"
        )
      ) {
        // Re-enable zoom in fullscreen mode without overlay
        this.svg.on(".zoom", null); // Remove existing zoom first
        this.svg.call(this.zoom).style("cursor", "grab");
      } else if (!document.fullscreenElement) {
        // Left by Escape as well as by the button: the floating panels are fullscreen's alone
        this.leftFullscreen();
      }
    });
  }

  /** Out of fullscreen, however it was left: the floating controls, info panel and legend go, the button's icon returns */
  leftFullscreen() {
    const w = this.wrapper;
    if (!w) return;
    if (this.fullscreenButton)
      this.fullscreenButton.innerHTML =
        '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-maximize"></use></svg>';
    const controls = w.querySelector(".dependency-graph-floating-controls");
    const info = w.querySelector(".dependency-graph-floating-info");
    if (controls) controls.style.display = "none";
    if (info) info.style.display = "none";
    this.floatingLegendButton = null;
    this.showLegend(false);
    this.floatingInfoPanel = null;
  }

  /** The legend shown or hidden, and each of its buttons (the page's, fullscreen's copy) saying what a click will do */
  showLegend(visible) {
    if (!this.legendElement) return;
    this.legendElement.style.display = visible ? "block" : "none";
    const label = visible ? "Hide Legend" : "Show Legend";
    if (this.legendToggleButton) this.legendToggleButton.textContent = label;
    if (this.floatingLegendButton) this.floatingLegendButton.textContent = label;
  }

  /** The frame's size on screen, kept as the drawing's; false while it has none (its section is closed) */
  measure() {
    const w = this.wrapper ? this.wrapper.clientWidth : 0;
    const h = this.wrapper ? this.wrapper.clientHeight : 0;
    if (!(w > 0 && h > 0)) return false;
    this.width = w;
    this.height = h;
    if (this.svg) this.svg.attr("viewBox", `0 0 ${w} ${h}`);
    return true;
  }

  /** The frame changed size (the window, the sidebar, fullscreen): centre the forces there and fit the graph again */
  resized() {
    const w = this.width;
    const h = this.height;
    if (!this.measure() || (w === this.width && h === this.height)) return;
    // Hierarchical is laid out for its frame's shape, its columns' names spaced for the fitted zoom: lay it out anew
    if (this.layout === "hierarchical") {
      this.applyLayers();
      return;
    }
    if (this.simulation) {
      this.simulation
        .force("center", d3.forceCenter(this.width / 2, this.height / 2))
        .force("x", d3.forceX(this.width / 2).strength(0.05))
        .force("y", d3.forceY(this.height / 2).strength(0.05));
    }
    this.fitGraphToContainer(250);
  }

  // --- Methods copied from 4007 (render, createFilterControls, etc.) ---
  // --- Need review and potential adaptation for TEUI 4.011 ---

  /**
   * Create filter controls (Adapted from 4007)
   * @param {Element} container - The parent container element (outside the SVG wrapper)
   */
  createFilterControls(parentElement) {
    // DUPLICATE FIX: Clear any existing controls first to prevent double headers
    const existingControls = parentElement.querySelector(
      ".dependency-graph-controls"
    );
    if (existingControls) {
      existingControls.remove();
    }

    const controlsContainer = document.createElement("div");
    controlsContainer.className = "dependency-graph-controls";
    // Create a search box
    const searchContainer = document.createElement("div");
    searchContainer.className = "dependency-graph-search-container";
    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.placeholder = "Search fields (e.g., d_119)";
    searchInput.className = "form-control form-control-sm";
    this.searchInput = searchInput; // Store reference

    searchContainer.appendChild(searchInput);
    controlsContainer.appendChild(searchContainer);

    // Create group filter
    const groupFilterContainer = document.createElement("div");
    groupFilterContainer.className = "dependency-graph-group-filter";
    const groupSelect = document.createElement("select");
    groupSelect.className = "form-select form-select-sm";
    this.groupSelect = groupSelect; // Store reference

    // Add "All Groups" option
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.text = "All Groups";
    groupSelect.appendChild(allOption);

    // Group options will be populated AFTER data is loaded

    groupFilterContainer.appendChild(groupSelect);
    controlsContainer.appendChild(groupFilterContainer);

    // Add layout controls
    const layoutContainer = document.createElement("div");
    layoutContainer.className = "dependency-graph-layout-container";
    // Force directed button
    const forceButton = document.createElement("button");
    forceButton.textContent = "Force Layout";
    forceButton.className = "btn btn-outline-secondary btn-sm layout-button"; // Start with force not active
    forceButton.onclick = () => this.switchLayout("force");
    this.forceButton = forceButton; // Store ref

    // Hierarchical button (activation sets Force Layout as the active one)
    const hierarchicalButton = document.createElement("button");
    hierarchicalButton.textContent = "Hierarchical";
    hierarchicalButton.className =
      "btn btn-outline-secondary btn-sm layout-button active";
    hierarchicalButton.onclick = () => this.switchLayout("hierarchical");
    this.hierarchicalButton = hierarchicalButton; // Store ref

    // Reset View button - centers and fits graph to viewport
    const resetButton = document.createElement("button");
    resetButton.textContent = "Re-Centre";
    resetButton.className = "btn btn-outline-secondary btn-sm";
    resetButton.title = "Centre and fit graph to viewport";
    resetButton.onclick = () => this.resetView();
    this.resetButton = resetButton;

    // Fullscreen button
    const fullscreenButton = document.createElement("button");
    fullscreenButton.innerHTML = '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-maximize"></use></svg>'; // Bootstrap icon
    fullscreenButton.title = "Toggle Fullscreen";
    fullscreenButton.className =
      "btn btn-outline-secondary btn-sm dependency-graph-fullscreen-button";
    this.fullscreenButton = fullscreenButton; // Store ref

    // Toggle legend button
    const legendToggleButton = document.createElement("button");
    legendToggleButton.textContent = "Show Legend";
    legendToggleButton.title = "Show/Hide Legend";
    legendToggleButton.className = "btn btn-outline-secondary btn-sm";
    legendToggleButton.onclick = () => this.toggleLegend();
    this.legendToggleButton = legendToggleButton; // Store ref

    layoutContainer.appendChild(forceButton);
    layoutContainer.appendChild(hierarchicalButton);
    layoutContainer.appendChild(resetButton); // Button visible but non-functional
    layoutContainer.appendChild(legendToggleButton);
    layoutContainer.appendChild(fullscreenButton);
    controlsContainer.appendChild(layoutContainer);

    // Prepend controls to the parent element
    parentElement.prepend(controlsContainer);
  }

  /**
   * Create info panel for node details (Adapted from 4007)
   * @param {Element} container - The parent container element
   */
  createInfoPanel(parentElement) {
    // DUPLICATE FIX: Clear any existing info panel first to prevent duplicates
    const existingPanel = parentElement.querySelector(".dependency-info-panel");
    if (existingPanel) {
      existingPanel.remove();
    }

    const infoPanel = document.createElement("div");
    infoPanel.className = "dependency-info-panel alert alert-secondary";
    infoPanel.style.display = "none"; // Hidden by default, toggled by JS
    infoPanel.setAttribute("role", "alert");

    const title = document.createElement("h6"); // Use h6 for less emphasis
    title.className = "info-title alert-heading";
    title.textContent = "Field Information";

    const value = document.createElement("p");
    value.className = "info-value";
    const dependencies = document.createElement("p");
    dependencies.className = "info-dependencies";
    const dependents = document.createElement("p");
    dependents.className = "info-dependents";
    infoPanel.appendChild(title);
    infoPanel.appendChild(value);
    infoPanel.appendChild(dependencies);
    infoPanel.appendChild(dependents);

    // Prepend info panel
    parentElement.prepend(infoPanel);
    this.infoPanel = infoPanel; // Store reference
  }

  /**
   * Setup event listeners for controls and graph elements (Adapted from 4007)
   */
  setupEvents() {
    // Filter events
    if (this.searchInput) {
      this.searchInput.addEventListener("input", () => {
        this.filterGraph(
          this.searchInput.value,
          this.groupSelect?.value || "all"
        );
      });
    }
    if (this.groupSelect) {
      this.groupSelect.addEventListener("change", () => {
        this.filterGraph(this.searchInput?.value || "", this.groupSelect.value);
      });
    }

    // Reset button event - enabled (already set in button creation)
    // No need to reassign onclick here, it's set when button is created

    // Fullscreen button event
    if (this.fullscreenButton) {
      this.fullscreenButton.onclick = () => this.toggleFullscreen();
    }

    // Node hover/click events (add after nodes are created in render)
    if (this.nodeGroups) {
      this.nodeGroups
        .on("mouseover", (event, _d) => {
          d3.select(event.currentTarget).select("text").style("display", null);
          // Optional: Add tooltip display logic here if needed
        })
        .on("mouseout", (event, d) => {
          // Hide label only if not the currently selected node
          if (!this.selectedNode || this.selectedNode.id !== d.id) {
            d3.select(event.currentTarget)
              .select("text")
              .style("display", "none");
          }
          // Optional: Hide tooltip here
        })
        .on("click", (event, d) => {
          this.selectedNode = d; // Track selected node
          this.showNodeInfo(d);
          event.stopPropagation(); // Prevent background click
        });
    }

    // Click on SVG background to clear selection
    if (this.svg) {
      this.svg.on("click", () => {
        this.selectedNode = null; // Clear selection
        this.hideNodeInfo();
        this.resetHighlighting();
      });
    }
  }

  /**
   * Render the graph (Adapted from 4007)
   */
  render() {
    if (!this.data || !this.svg) return;

    // Check if container exists
    const graphContent = this.svg.select("g.graph-content");
    if (graphContent.empty()) {
      console.error("[DependencyGraph] Graph content group not found.");
      return;
    }

    const { nodes, links } = this.data;

    // Pre-process nodes to enhance labels and handle duplicates
    nodes.forEach(node => {
      node.enhancedLabel = this.enhanceNodeLabel(node);
    });

    // Calculate node sizes only if not already assigned
    // This ensures sizes don't get recalculated when rerendering
    if (
      !nodes.some(node => Object.prototype.hasOwnProperty.call(node, "size"))
    ) {
      console.log("[DependencyGraph] Calculating node sizes...");
      // Calculate in-degree (dependencies) and out-degree (dependents) for each node
      const counts = {};
      nodes.forEach(node => {
        counts[node.id] = { dependencies: 0, dependents: 0, total: 0 };
      });

      links.forEach(link => {
        const sourceId =
          typeof link.source === "object" ? link.source.id : link.source;
        const targetId =
          typeof link.target === "object" ? link.target.id : link.target;

        if (counts[sourceId]) counts[sourceId].dependents += 1;
        if (counts[targetId]) counts[targetId].dependencies += 1;
      });

      // Calculate total connections and assign node sizes
      nodes.forEach(node => {
        // Architectural modules get special sizing and styling
        if (node.type === "module") {
          node.size = this.settings.moduleNodeRadius;
          node.isArchitectural = true;
          node.isInfluential = true; // All architectural modules are influential
        } else if (counts[node.id]) {
          counts[node.id].total =
            counts[node.id].dependencies + counts[node.id].dependents;
          // Set a node size based on connections: base size + scaled by connections
          node.size =
            this.settings.nodeRadius *
            (1 + 0.4 * Math.sqrt(counts[node.id].total));

          // Identify high-influence field nodes
          node.isInfluential = false;
          const influentialNodes = ["d_113", "d_51", "d_118", "d_53", "g_67"];
          if (influentialNodes.includes(node.id)) {
            node.isInfluential = true;
            // Make influential nodes even bigger
            node.size = Math.max(node.size, this.settings.nodeRadius * 2.5);
          }
        } else {
          node.size = this.settings.nodeRadius;
        }
      });
    }

    // Create a force simulation
    this.simulation = d3
      .forceSimulation(nodes)
      .force(
        "link",
        d3
          .forceLink(links)
          .id(d => d.id)
          .distance(this.settings.linkDistance)
      )
      .force(
        "charge",
        d3.forceManyBody().strength(this.settings.chargeStrength)
      )
      .force("center", d3.forceCenter(this.width / 2, this.height / 2))
      .force(
        "collision",
        d3.forceCollide().radius(d => d.size * 2.5)
      ) // Use dynamic collision radius
      // Add gentle centering forces to keep disconnected components closer
      .force("x", d3.forceX(this.width / 2).strength(0.05))
      .force("y", d3.forceY(this.height / 2).strength(0.05))
      .on("tick", () => this.ticked());

    // --- Links --- Use curved paths instead of straight lines
    this.links = graphContent
      .selectAll("path.link")
      .data(links, d => `${d.source.id || d.source}-${d.target.id || d.target}`) // Key function for object constancy
      .join(
        enter =>
          enter
            .append("path")
            .attr("class", "link")
            .style("stroke", "var(--dg-link, #999)")
            .style("stroke-opacity", 0.6)
            .style("stroke-width", 1.5)
            .style("fill", "none")
            .attr("marker-end", "url(#arrowhead)"),
        update => update, // No update needed for static properties
        exit => exit.remove()
      );

    // --- Nodes ---
    this.nodeGroups = graphContent
      .selectAll("g.node")
      .data(nodes, d => d.id) // Key function for object constancy
      .join(
        enter => {
          const g = enter.append("g").attr("class", "node");

          // Add a white background circle for node labels
          g.append("circle")
            .attr("class", "node-background")
            .attr("r", d => d.size + 10) // Slightly larger than the node
            .style("fill", "var(--dg-halo, white)")
            .style("opacity", 0) // Hidden by default
            .style("pointer-events", "none"); // Don't interfere with clicks

          // Add main circle for node
          g.append("circle")
            .attr("r", d => d.size) // Use dynamic size
            .attr("class", d => {
              // Add architectural layer classes for CSS styling
              if (d.isArchitectural && d.architecturalLayer) {
                return `arch-${d.architecturalLayer.toLowerCase()}`;
              }
              return "";
            })
            .style("cursor", "pointer");
          // Note: stroke and stroke-width are handled by CSS classes for architectural nodes
          // and by .style() in the update section for regular nodes

          g.append("text")
            .attr("dx", d => d.size + 5) // Dynamic offset based on node size
            .attr("dy", ".35em")
            .style("font-size", `calc(${this.settings.labelFontSize}px / var(--dg-k, 1))`)
            .style("fill", "var(--dg-ink, #000)") // Black text for better contrast
            // its halo, drawn under the letters at the label's own scale
            .style("paint-order", "stroke")
            .style("stroke", "var(--dg-halo, white)")
            .style("stroke-width", "calc(3px / var(--dg-k, 1))")
            .style("stroke-linejoin", "round")
            .style("font-weight", "500") // Semi-bold text
            .style("pointer-events", "none") // Labels don't block clicks on circle
            .style("display", "none"); // Hide labels initially

          // Add styled tooltip element
          g.append("title")
            .style("font-weight", "bold")
            .style("font-size", "14px"); // Larger tooltip text

          g.call(
            d3
              .drag()
              .on("start", (event, d) => this.dragstarted(event, d))
              .on("drag", (event, d) => this.dragged(event, d))
              .on("end", (event, d) => this.dragended(event, d))
          );

          return g;
        },
        update => update, // Most updates handled by ticked()
        exit => exit.remove()
      );

    // --- Update Node Appearance (for enter and update selections) ---
    this.nodeGroups
      .select("circle:not(.node-background)")
      .attr("r", d => d.size) // Update radius for existing nodes
      .style("fill", d => {
        // Architectural modules use their group color with special styling
        if (d.isArchitectural) {
          const color =
            this.settings.colorScheme[d.group] ||
            this.settings.colorScheme.Other;
          return color;
        }
        // High-influence field nodes get bright red
        if (d.isInfluential) {
          return "#ff5252"; // Bright red for influential field nodes
        }
        const color =
          this.settings.colorScheme[d.group] || this.settings.colorScheme.Other;
        return color;
      })
      .style("stroke", d => {
        // Architectural nodes get styled via CSS classes, regular nodes get white stroke
        return d.isArchitectural ? null : "var(--dg-node-line, #fff)";
      })
      .style("stroke-width", d => {
        // Architectural nodes get styled via CSS classes, regular nodes get 2px stroke
        return d.isArchitectural ? null : 2;
      })
      .style("filter", d => {
        // Filter also handled by CSS for architectural nodes
        if (d.isArchitectural) {
          return null;
        } else if (d.isInfluential) {
          return "drop-shadow(0px 0px 12px rgba(255,82,82,0.9))"; // Enhanced glow for influential field nodes
        } else {
          return "drop-shadow(0px 2px 3px rgba(0,0,0,0.2))"; // Regular shadow for other nodes
        }
      });

    // Update the background circle size to match node size
    this.nodeGroups.select(".node-background").attr("r", d => d.size + 10);

    this.nodeGroups
      .select("text")
      .attr("dx", d => d.size + 5) // Update text position
      .text(d => d.enhancedLabel || d.label || d.id) // Use enhanced label
      .style(
        "text-shadow",
        "0 0 3px var(--dg-halo, white), 0 0 3px var(--dg-halo, white), 0 0 3px var(--dg-halo, white), 0 0 3px var(--dg-halo, white)"
      ); // Add text shadow for better readability

    this.nodeGroups.select("title").text(d => {
      let tooltip = `${d.enhancedLabel || d.label || d.id}`;
      tooltip += `\nID: ${d.id}`;
      tooltip += `\nGroup: ${d.group}`;
      tooltip += `\nType: ${d.type}`;

      // Enhanced tooltip for architectural modules
      if (d.isArchitectural) {
        tooltip += `\n━━━ ARCHITECTURAL MODULE ━━━`;
        if (d.description) {
          tooltip += `\nFunction: ${d.description}`;
        }
        tooltip += `\n★ AI AGENT FRAMEWORK NODE ★`;
        tooltip += `\nPurpose: Shows execution flow & dependencies`;
      } else {
        // Add the value to tooltip for field nodes
        const stateManager = window.TEUI?.StateManager;
        if (stateManager) {
          const value = stateManager.getValue(d.id);
          if (value !== null && value !== undefined && value !== "") {
            // Format the value using our formatting helper
            const formattedValue = this.formatNodeValue(d.id, value);
            tooltip += `\nValue: ${formattedValue}`;
          }
        }

        if (d.isInfluential) tooltip += "\n★ HIGH INFLUENCE FIELD ★";
      }

      return tooltip;
    });
  }

  // --- Other methods copied from 4007 (ticked, drag handlers, filtering, layout, info panel, highlighting) ---
  // --- Review for adaptation needed ---

  ticked() {
    if (!this.links || !this.nodeGroups) return;

    // Update links as curved paths
    this.links.attr("d", d => {
      const sourceX = d.source.x;
      const sourceY = d.source.y;
      const targetX = d.target.x;
      const targetY = d.target.y;

      // Get node radius for arrow positioning
      const nodeRadius = d.target.size || this.settings.nodeRadius;

      // Calculate direction vector
      const dx = targetX - sourceX;
      const dy = targetY - sourceY;
      const len = Math.sqrt(dx * dx + dy * dy);

      // If nodes are very close, draw a straight line
      if (len < nodeRadius * 4) {
        // Calculate endpoint to account for node radius and arrow
        const endX = len === 0 ? targetX : targetX - (dx * nodeRadius) / len;
        const endY = len === 0 ? targetY : targetY - (dy * nodeRadius) / len;
        return `M${sourceX},${sourceY}L${endX},${endY}`;
      }

      // For distant nodes, create a curved path
      // Calculate control point for quadratic curve
      // Offset depends on the vector between points
      const offset = Math.min(40, len / 4);
      const midX = (sourceX + targetX) / 2;
      const midY = (sourceY + targetY) / 2;

      // Calculate perpendicular offset for control point
      // This creates a curve perpendicular to the direct line
      const perpX = (-dy / len) * offset;
      const perpY = (dx / len) * offset;

      // Control point
      const cpX = midX + perpX;
      const cpY = midY + perpY;

      // Calculate endpoint to account for node radius and arrow
      const endX = len === 0 ? targetX : targetX - (dx * nodeRadius) / len;
      const endY = len === 0 ? targetY : targetY - (dy * nodeRadius) / len;

      // Create a quadratic Bezier curve path
      return `M${sourceX},${sourceY}Q${cpX},${cpY},${endX},${endY}`;
    });

    this.nodeGroups.attr("transform", d => `translate(${d.x}, ${d.y})`);
  }

  // In Hierarchical the forces are stopped and stay stopped: a dragged node moves alone, its links following
  dragstarted(event, d) {
    if (this.layout === "hierarchical") return;
    if (!event.active) this.simulation.alphaTarget(0.3).restart();
    d.fx = d.x;
    d.fy = d.y;
  }

  dragged(event, d) {
    if (this.layout === "hierarchical") {
      d.x = event.x;
      d.y = event.y;
      this.ticked();
      return;
    }
    d.fx = event.x;
    d.fy = event.y;
  }

  dragended(event, _d) {
    if (this.layout === "hierarchical") return;
    if (!event.active) this.simulation.alphaTarget(0);
    // Keep node fixed after dragging? Optional.
    // d.fx = null;
    // d.fy = null;
  }

  filterGraph(searchText, group) {
    if (!this.nodeGroups || !this.links) return;

    const searchLower = searchText.toLowerCase();

    this.nodeGroups.style("opacity", d => {
      const matchesSearch =
        searchLower === "" || d.id.toLowerCase().includes(searchLower);
      const matchesGroup = group === "all" || d.group === group;
      return matchesSearch && matchesGroup ? 1 : 0.1;
    });

    this.links.style("opacity", d => {
      const sourceVisible = this.isNodeVisible(d.source, searchLower, group);
      const targetVisible = this.isNodeVisible(d.target, searchLower, group);
      return sourceVisible && targetVisible ? 0.6 : 0.05;
    });

    // Hide info panel if current selection is filtered out
    if (
      this.selectedNode &&
      !this.isNodeVisible(this.selectedNode, searchLower, group)
    ) {
      this.hideNodeInfo();
    }
  }

  isNodeVisible(node, searchLower, group) {
    // Need to handle cases where source/target might just be IDs during filtering
    const nodeId = typeof node === "object" ? node.id : node;
    const nodeObj = this.getNodeById(nodeId);
    if (!nodeObj) return false;

    const matchesSearch =
      searchLower === "" || nodeObj.id.toLowerCase().includes(searchLower);
    const matchesGroup = group === "all" || nodeObj.group === group;
    return matchesSearch && matchesGroup;
  }

  /** Force Layout or Hierarchical: the buttons' state, the nodes' places, and the graph fitted to its frame */
  switchLayout(layout) {
    // The buttons' state: the page's two, and fullscreen's copies of them
    const pressed = layout === "force" ? "Force Layout" : "Hierarchical";
    document
      .querySelectorAll(".layout-button")
      .forEach(button =>
        button.classList.toggle(
          "active",
          button.textContent.trim() === pressed
        )
      );

    if (layout === "force") {
      // Restore forces and restart simulation
      if (!this.simulation) return; // Should not happen if rendered
      this.layout = "force";
      this.drawColumns([]);
      this.simulation
        .force(
          "link",
          d3
            .forceLink(this.data.links)
            .id(d => d.id)
            .distance(this.settings.linkDistance)
        )
        .force(
          "charge",
          d3.forceManyBody().strength(this.settings.chargeStrength)
        )
        .force("center", d3.forceCenter(this.width / 2, this.height / 2))
        .force(
          "collision",
          d3.forceCollide().radius(this.settings.nodeRadius * 2)
        )
        // Add gentle centering forces to keep disconnected components closer
        .force("x", d3.forceX(this.width / 2).strength(0.05))
        .force("y", d3.forceY(this.height / 2).strength(0.05))
        .alpha(1) // Reheat the simulation
        .restart();
      // The view was fitted to the hierarchy: fit it to the forces' graph once it has settled, as activation does
      clearTimeout(this.settleTimer);
      this.settleTimer = setTimeout(() => this.fitGraphToContainer(), 1500);
      console.log("[DependencyGraph] Switched to Force layout.");
    } else if (layout === "hierarchical") {
      // The forces stop: the hierarchy sets every node's place itself
      clearTimeout(this.settleTimer);
      if (this.simulation) this.simulation.stop();
      this.layout = "hierarchical";
      this.applyLayers();
      console.log("[DependencyGraph] Switched to Hierarchical layout.");
    }
  }

  /**
   * The hierarchy, by section: where each node stands (pure: it reads the nodes and links, and draws nothing).
   *
   * Down the drawing a node's band is its DEPTH, the longest chain of dependencies under it: the fields nothing
   * feeds are the top band, and every link runs downward (a link that closes a loop is the one exception: it is
   * left out of the depths and runs up). Across the drawing each SECTION keeps one column, in the sections' order;
   * a band's nodes of one section fill their column line by line in the sheet's order (row, then column letter).
   * The columns' widths are chosen so the whole drawing takes the frame's shape (`aspect`, width over height), and no
   * column's left edge is nearer the next one's than `pitch`, so that their names can be told apart.
   *
   * It is a count over the nodes and links, a few milliseconds for O5's 1,839 nodes and 3,078 links. The layout
   * library it replaces (Dagre, 2026-12-18) held the page for 27 to 39 s on them and returned a drawing 106,601 px
   * wide and 2,087 tall; Safari crashed on it in fullscreen on Andy's desktop (docs/workplans/O5-LIGHT-MODE.md §7).
   *
   * @returns {{ at: Map<string, {x: number, y: number, depth: number}>,
   *             columns: {group: string, x: number, width: number}[],
   *             width: number, height: number, depths: number, loops: number }}
   */
  static layers(nodes, links, aspect, pitch = 0) {
    const GAP = 16; // between two nodes of a line, and between two lines
    const BAND = 70; // more, between two depths
    const COLUMN = 80; // between two sections
    const count = nodes.length;
    const idOf = end => (end !== null && typeof end === "object" ? end.id : end);
    const index = new Map(nodes.map((node, i) => [node.id, i]));

    const out = nodes.map(() => []);
    const fed = new Uint8Array(count);
    links.forEach(link => {
      const from = index.get(idOf(link.source));
      const to = index.get(idOf(link.target));
      if (from === undefined || to === undefined || from === to) return;
      out[from].push(to);
      fed[to] = 1;
    });

    // The links less any that closes a loop: a walk from the fields nothing feeds, then from whatever is left
    const dag = nodes.map(() => []);
    const waits = new Int32Array(count);
    const state = new Uint8Array(count); // 0 not reached, 1 on the walk's path, 2 done
    let loops = 0;
    const walk = root => {
      if (state[root]) return;
      state[root] = 1;
      const path = [root];
      const next = [0];
      while (path.length) {
        const here = path[path.length - 1];
        const i = next[next.length - 1]++;
        if (i >= out[here].length) {
          state[here] = 2;
          path.pop();
          next.pop();
          continue;
        }
        const to = out[here][i];
        if (state[to] === 1) {
          loops++;
          continue;
        }
        dag[here].push(to);
        waits[to]++;
        if (state[to] === 0) {
          state[to] = 1;
          path.push(to);
          next.push(0);
        }
      }
    };
    for (let i = 0; i < count; i++) if (!fed[i]) walk(i);
    for (let i = 0; i < count; i++) walk(i);

    // Depth: the longest chain of links above a node
    const depth = new Int32Array(count);
    const queue = [];
    for (let i = 0; i < count; i++) if (waits[i] === 0) queue.push(i);
    for (let q = 0; q < queue.length; q++) {
      const here = queue[q];
      dag[here].forEach(to => {
        if (depth[to] < depth[here] + 1) depth[to] = depth[here] + 1;
        if (--waits[to] === 0) queue.push(to);
      });
    }
    let depths = 0;
    for (let i = 0; i < count; i++) if (depth[i] + 1 > depths) depths = depth[i] + 1;

    // A column per section
    const groups = window.TEUI.DependencyGraph.sections(nodes);
    const column = new Map(groups.map((group, i) => [group, i]));
    const foot = node => 2 * (node.size || 15) + GAP;
    const row = nodes.map(node => {
      const found = /\d+/.exec(node.id);
      return found ? Number(found[0]) : Infinity;
    });

    // cells[section][depth]: its nodes, in the sheet's order
    const cells = groups.map(() => Array.from({ length: depths }, () => []));
    nodes.forEach((node, i) => {
      cells[column.get(node.group || "Other")][depth[i]].push(i);
    });
    const widest = groups.map(() => 0); // a section's widest node
    const fullest = groups.map(() => 0); // its fullest cell, laid end to end
    cells.forEach((ofGroup, g) =>
      ofGroup.forEach(cell => {
        cell.sort(
          (a, b) =>
            row[a] - row[b] ||
            nodes[a].id.localeCompare(nodes[b].id, undefined, { numeric: true })
        );
        let length = 0;
        cell.forEach(i => {
          const f = foot(nodes[i]);
          length += f;
          if (f > widest[g]) widest[g] = f;
        });
        if (length > fullest[g]) fullest[g] = length;
      })
    );

    // With each section's fullest cell folded into `lines` lines: every column's width, every band's height
    const plan = lines => {
      const widths = groups.map((_, g) =>
        Math.max(widest[g], Math.ceil(fullest[g] / lines), pitch - COLUMN)
      );
      const bands = new Array(depths).fill(0);
      const flowed = cells.map((ofGroup, g) =>
        ofGroup.map((cell, d) => {
          const made = [];
          let line = null;
          let run = 0;
          let tall = 0;
          cell.forEach(i => {
            const f = foot(nodes[i]);
            if (!line || run + f > widths[g]) {
              line = { nodes: [], height: 0 };
              made.push(line);
              run = 0;
            }
            line.nodes.push(i);
            run += f;
            if (f > line.height) {
              tall += f - line.height;
              line.height = f;
            }
          });
          if (tall > bands[d]) bands[d] = tall;
          return made;
        })
      );
      const width =
        widths.reduce((sum, w) => sum + w, 0) + COLUMN * (groups.length - 1);
      const height =
        bands.reduce((sum, h) => sum + h, 0) + BAND * Math.max(depths - 1, 0);
      return { widths, bands, flowed, width, height };
    };
    const shape = aspect > 0 && isFinite(aspect) ? aspect : 1.6;
    let best = null;
    for (let lines = 1; lines <= 60; lines++) {
      const tried = plan(lines);
      tried.off = Math.abs(Math.log(tried.width / tried.height / shape));
      if (!best || tried.off < best.off) best = tried;
    }

    const at = new Map();
    const columns = [];
    let left = 0;
    groups.forEach((group, g) => {
      columns.push({ group, x: left, width: best.widths[g] });
      let top = 0;
      best.flowed[g].forEach((made, d) => {
        let y = top;
        made.forEach(line => {
          let x = left;
          line.nodes.forEach(i => {
            const f = foot(nodes[i]);
            at.set(nodes[i].id, {
              x: x + f / 2,
              y: y + line.height / 2,
              depth: depth[i],
            });
            x += f;
          });
          y += line.height;
        });
        top += best.bands[d] + BAND;
      });
      left += best.widths[g] + COLUMN;
    });
    return {
      at,
      columns,
      width: best.width,
      height: best.height,
      depths,
      loops,
    };
  }

  /** The nodes' sections, in the order of their columns: the numbered sections first and in their order */
  static sections(nodes) {
    const numbered = name => /^\d/.test(name);
    return [...new Set(nodes.map(node => node.group || "Other"))].sort(
      (a, b) =>
        numbered(b) - numbered(a) ||
        a.localeCompare(b, undefined, { numeric: true })
    );
  }

  /** Hierarchical: every node to its place in the hierarchy, each section's name over its column, the view fitted */
  applyLayers() {
    if (!this.data || !this.nodeGroups || !this.links) {
      console.warn(
        "[DependencyGraph] Cannot apply the Hierarchical layout - missing data/elements"
      );
      return;
    }
    // The shape to fill is the frame less what the fit keeps clear for the columns' names
    const clear = this.fitInset(
      window.TEUI.DependencyGraph.sections(this.data.nodes)
    );
    const wide = this.width - clear.left - clear.right;
    const high = this.height - clear.top;
    const framed = wide > 0 && high > 0;
    const lay = pitch =>
      window.TEUI.DependencyGraph.layers(
        this.data.nodes,
        this.data.links,
        framed ? wide / high : 0,
        pitch
      );
    // Laid out once to learn the zoom it will be fitted at, then again with the columns far enough apart at that
    // zoom for their slanted names to clear each other (22 px on screen; a little more, as the drawing widens)
    let laid = lay(0);
    if (framed) {
      const zoom = Math.min(wide / laid.width, high / laid.height, 1.5);
      laid = lay((22 / zoom) * 1.15);
    }
    this.data.nodes.forEach(node => {
      const place = laid.at.get(node.id);
      if (!place) return;
      node.x = place.x;
      node.y = place.y;
    });
    this.drawColumns(laid.columns);
    this.ticked(); // the links and the nodes, to their new places
    this.fitGraphToContainer(400);
  }

  /** Each section's name over its column (Hierarchical; none in Force Layout), slanted so narrow columns' names clear */
  drawColumns(columns) {
    if (!this.svg) return;
    const content = this.svg.select("g.graph-content");
    if (content.empty()) return;
    this.columns = columns;
    content
      .selectAll("text.dg-column")
      .data(columns, d => d.group)
      .join("text")
      .attr("class", "dg-column")
      .attr("transform", d => `translate(${d.x + 20}, ${-30}) rotate(-45)`)
      // as a node's label: its size held on screen while the graph is zoomed out
      .style(
        "font-size",
        `calc(${this.settings.labelFontSize}px / var(--dg-k, 1))`
      )
      .style("font-weight", "600")
      .style("fill", "var(--dg-ink, #000)")
      .style("pointer-events", "none")
      .text(d => d.group);
  }

  /**
   * What the fit keeps clear of the graph, in pixels of the frame: in Hierarchical the columns' slanted names, over
   * the graph and past its left and right edges, and in fullscreen the panels floating over the top of the frame.
   */
  fitInset(names) {
    const groups = names || (this.columns || []).map(d => d.group);
    if (this.layout !== "hierarchical" || !groups.length)
      return { top: 0, left: 0, right: 0 };
    const size = this.settings.labelFontSize;
    // a name's length at 45 degrees; one further left has the columns to its right to run over (22 px apiece)
    const reaches = groups.map(
      name => Math.ceil(String(name).length * size * 0.58 * Math.SQRT1_2) + 16
    );
    const reach = Math.max(...reaches);
    const past = Math.max(
      ...reaches.map((r, i) => r - 22 * (groups.length - 1 - i))
    );
    let panels = 0;
    if (this.wrapper && document.fullscreenElement === this.wrapper) {
      const frame = this.wrapper.getBoundingClientRect();
      this.wrapper
        .querySelectorAll(
          ".dependency-graph-floating-controls, .dependency-graph-floating-info"
        )
        .forEach(panel => {
          const box = panel.getBoundingClientRect();
          if (box.height > 0 && box.top - frame.top < frame.height / 3)
            panels = Math.max(panels, box.bottom - frame.top);
        });
    }
    return {
      top: reach + panels,
      left: size,
      right: Math.max(Math.min(past, this.width / 6), 0),
    };
  }

  resetView() {
    if (!this.svg || !this.zoom) return;

    // Clear filters to show all nodes
    if (this.searchInput) this.searchInput.value = "";
    if (this.groupSelect) this.groupSelect.value = "all";
    this.filterGraph("", "all");

    // Fit the graph to the current viewport (works in both normal and fullscreen)
    this.fitGraphToContainer();
  }

  showNodeInfo(node) {
    if (!node) return;

    const stateManager = window.TEUI?.StateManager;
    if (!stateManager) return;

    this.highlightNode(node);
    this.selectedNode = node; // Store reference to selected node

    // Update regular info panel
    if (this.infoPanel) {
      const title = this.infoPanel.querySelector(".info-title");
      const value = this.infoPanel.querySelector(".info-value");
      const dependencies = this.infoPanel.querySelector(".info-dependencies");
      const dependents = this.infoPanel.querySelector(".info-dependents");

      if (title)
        title.textContent =
          node.enhancedLabel || `${node.label || node.id} (${node.id})`;

      const currentValue = stateManager.getValue(node.id);
      if (value) {
        // Format the value using our formatting helper
        const formattedValue =
          currentValue !== null && currentValue !== undefined
            ? this.formatNodeValue(node.id, currentValue)
            : "N/A";

        value.innerHTML = `<strong>Current Value:</strong> ${formattedValue}`;
        value.innerHTML += `<br><strong>ID:</strong> ${node.id}`;
      }

      // Use the already processed links data for connections
      const fieldDependencies = this.data.links
        .filter(link => (link.target.id || link.target) === node.id)
        .map(link => link.source.id || link.source);

      if (dependencies) {
        dependencies.innerHTML = `<strong>Depends on:</strong> ${fieldDependencies.length > 0 ? fieldDependencies.join(", ") : "None"}`;
        dependencies.style.fontWeight =
          fieldDependencies.length > 0 ? "400" : "normal";
      }

      const fieldDependents = this.data.links
        .filter(link => (link.source.id || link.source) === node.id)
        .map(link => link.target.id || link.target);

      if (dependents) {
        dependents.innerHTML = `<strong>Influences:</strong> ${fieldDependents.length > 0 ? fieldDependents.join(", ") : "None"}`;
        dependents.style.fontWeight =
          fieldDependents.length > 0 ? "400" : "normal";
      }

      this.infoPanel.style.display = "block";
    }

    // Also update floating info panel if in fullscreen mode
    // Check if we're in fullscreen mode
    if (document.fullscreenElement && this.floatingInfoPanel) {
      this.updateFullscreenInfoPanel(node);
    }
  }

  hideNodeInfo() {
    // Hide regular info panel
    if (this.infoPanel) {
      this.infoPanel.style.display = "none";
    }

    // Also hide floating info panel if in fullscreen mode
    if (this.floatingInfoPanel) {
      this.floatingInfoPanel.style.display = "none";
    }

    // Don't reset highlighting here, only on background click or new selection
  }

  resetHighlighting() {
    if (!this.nodeGroups || !this.links) return;
    this.nodeGroups
      .style("opacity", 1)
      .select("circle:not(.node-background)")
      // an architectural node's ring is its class's (obstyles.css): an inline stroke here once wiped it
      .style("stroke", d => (d.isArchitectural ? null : "var(--dg-node-line, #fff)"))
      .style("stroke-width", d => (d.isArchitectural ? null : 2))
      .attr("r", d => d.size); // Use the node's stored size instead of this.settings.nodeRadius

    this.nodeGroups.select(".node-background").style("opacity", 0); // Hide backgrounds

    this.nodeGroups.select("text").style("display", "none"); // Hide all labels

    this.links
      .style("opacity", 0.6)
      .style("stroke", "var(--dg-link, #999)")
      .style("stroke-width", 1.5);

    this.selectedNode = null; // Clear selected node reference
  }

  highlightNode(node) {
    if (!this.nodeGroups || !this.links || !node) return;

    this.resetHighlighting(); // Clear previous highlights

    this.nodeGroups.style("opacity", 0.2); // More faded for better contrast
    this.links.style("opacity", 0.1); // More faded for better contrast

    const connectedLinks = this.data.links.filter(
      l =>
        (l.source.id || l.source) === node.id ||
        (l.target.id || l.target) === node.id
    );

    const connectedNodeIds = new Set([node.id]);
    connectedLinks.forEach(l => {
      connectedNodeIds.add(l.source.id || l.source);
      connectedNodeIds.add(l.target.id || l.target);
    });

    // Highlight connected nodes
    this.nodeGroups
      .filter(d => connectedNodeIds.has(d.id))
      .style("opacity", 1)
      .select("text")
      .style("display", null); // Show labels for highlighted

    // Highlight background for connected nodes
    this.nodeGroups
      .filter(d => connectedNodeIds.has(d.id))
      .select(".node-background")
      .style("opacity", 0.7); // Show background for text readability

    // Bold stroke for the selected node but keep its original size
    this.nodeGroups
      .filter(d => d.id === node.id)
      .select("circle:not(.node-background)")
      .style("stroke", "var(--dg-select, #333)")
      .style("stroke-width", 3)
      .attr("r", d => d.size * 1.4); // Increase from 1.2 to 1.4 for more emphasis

    // Highlight connected links
    this.links
      .filter(
        l =>
          (l.source.id || l.source) === node.id ||
          (l.target.id || l.target) === node.id
      )
      .style("opacity", 0.8)
      .style("stroke-width", 2)
      .style("stroke", l =>
        (l.source.id || l.source) === node.id
          ? "var(--dg-out, #cc0000)"
          : "var(--dg-in, #0077cc)"
      ); // Red outgoing, Blue incoming
  }

  getNodeById(id) {
    return this.data?.nodes.find(node => node.id === id);
  }

  focusOnNode(nodeId) {
    // TODO: Implement focus logic if needed
    console.warn("focusOnNode not fully implemented");
    const node = this.getNodeById(nodeId);
    if (node) {
      this.showNodeInfo(node);
    }
  }

  showErrorMessage(message) {
    const container = document.querySelector(this.containerSelector);
    if (container) {
      container.innerHTML = `<div class="alert alert-danger">${message}</div>`;
    }
  }

  /** Toggle fullscreen mode with controls and info panel */
  toggleFullscreen() {
    // Target the SVG wrapper directly for fullscreen
    const graphWrapper = document.querySelector(
      "#dependencyDiagram .dependency-graph-svg-wrapper"
    );
    if (!graphWrapper) return;

    const controlsContainer = document.querySelector(
      "#dependencyDiagram .dependency-graph-controls-wrapper"
    );
    const _infoPanel = document.querySelector(
      "#dependencyDiagram .dependency-graph-info-wrapper"
    );

    // Create or get our floating controls container for fullscreen mode
    let floatingControls = graphWrapper.querySelector(
      ".dependency-graph-floating-controls"
    );
    if (!floatingControls) {
      floatingControls = document.createElement("div");
      floatingControls.className = "dependency-graph-floating-controls";
      floatingControls.style.display = "none"; // Hidden by default, shown in fullscreen
      graphWrapper.appendChild(floatingControls);
    }

    // Create a visible floating info panel for fullscreen mode
    // IMPORTANT: Create and append to the graph wrapper, not document.body
    let floatingInfoPanel = graphWrapper.querySelector(
      ".dependency-graph-floating-info"
    );
    if (!floatingInfoPanel) {
      floatingInfoPanel = document.createElement("div");
      floatingInfoPanel.className = "dependency-graph-floating-info";
      floatingInfoPanel.style.display = "none"; // Hidden by default, shown in fullscreen

      // Create an always-visible info panel structure in fullscreen
      floatingInfoPanel.innerHTML = `
                <div class="dependency-info-panel">
                    <h6 class="info-title">Node Information</h6>
                    <p class="info-value">Click on a node to see details</p>
                    <p class="info-dependencies"></p>
                    <p class="info-dependents"></p>
                    <p class="info-note">
                        <strong>Note:</strong> Red nodes with glow effect have high influence on building performance.
                    </p>
                </div>
            `;
      // Important change: append to graphWrapper instead of document.body
      graphWrapper.appendChild(floatingInfoPanel);
    }

    if (!document.fullscreenElement) {
      // Enter fullscreen
      if (graphWrapper.requestFullscreen) {
        graphWrapper.requestFullscreen();
      } else if (graphWrapper.mozRequestFullScreen) {
        /* Firefox */
        graphWrapper.mozRequestFullScreen();
      } else if (graphWrapper.webkitRequestFullscreen) {
        /* Chrome, Safari & Opera */
        graphWrapper.webkitRequestFullscreen();
      } else if (graphWrapper.msRequestFullscreen) {
        /* IE/Edge */
        graphWrapper.msRequestFullscreen();
      }

      // Change icon
      if (this.fullscreenButton)
        this.fullscreenButton.innerHTML =
          '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-minimize"></use></svg>';

      // Show floating controls and info in fullscreen
      document.addEventListener(
        "fullscreenchange",
        () => {
          if (document.fullscreenElement) {
            // Clone the controls into the floating panel
            if (controlsContainer) {
              floatingControls.innerHTML = ""; // Clear previous content
              const controlsClone = controlsContainer.cloneNode(true);

              // Extract just the inner controls (not the wrapper)
              const innerControls = controlsClone.querySelector(
                ".dependency-graph-controls"
              );
              if (innerControls) {
                // The copy has no Refresh button: its id is the page's one, and the buttons below are found by
                // their place among the layout buttons (unscoped, the first of them was this one)
                const refreshCopy = innerControls.querySelector("#s17ActivateBtn");
                if (refreshCopy) refreshCopy.remove();
                floatingControls.appendChild(innerControls);

                // Re-attach event handlers to cloned controls
                const searchInput =
                  floatingControls.querySelector('input[type="text"]');
                if (searchInput) {
                  searchInput.addEventListener("input", () => {
                    this.filterGraph(
                      searchInput.value,
                      floatingControls.querySelector("select")?.value || "all"
                    );
                  });
                }

                const groupSelect = floatingControls.querySelector("select");
                if (groupSelect) {
                  groupSelect.addEventListener("change", () => {
                    this.filterGraph(
                      floatingControls.querySelector('input[type="text"]')
                        ?.value || "",
                      groupSelect.value
                    );
                  });
                }

                // Re-attach layout buttons
                const forceButton = floatingControls.querySelector(
                  ".dependency-graph-layout-container button:nth-child(1)"
                );
                if (forceButton) {
                  forceButton.onclick = () => this.switchLayout("force");
                }

                const hierarchicalButton = floatingControls.querySelector(
                  ".dependency-graph-layout-container button:nth-child(2)"
                );
                if (hierarchicalButton) {
                  hierarchicalButton.onclick = () =>
                    this.switchLayout("hierarchical");
                }

                // Reset button in fullscreen
                const resetButton = floatingControls.querySelector(
                  ".dependency-graph-layout-container button:nth-child(3)"
                );
                if (resetButton) {
                  resetButton.onclick = () => this.resetView();
                }

                const legendButton = floatingControls.querySelector(
                  ".dependency-graph-layout-container button:nth-child(4)"
                );
                if (legendButton) {
                  legendButton.onclick = () => this.toggleLegend();
                  this.floatingLegendButton = legendButton;
                }

                // Replace fullscreen button with exit button
                const fullscreenButton = floatingControls.querySelector(
                  ".dependency-graph-layout-container button:nth-child(5)"
                );
                if (fullscreenButton) {
                  fullscreenButton.innerHTML =
                    '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-minimize"></use></svg>';
                  fullscreenButton.onclick = () => this.toggleFullscreen();
                }
              }

              floatingControls.style.display = "block";
            }

            // Show and store the floating info panel in fullscreen
            this.floatingInfoPanel = floatingInfoPanel; // Store reference
            this.floatingInfoPanel.style.display = "block"; // Explicitly show it

            // If there's a selected node already, update the info panel with its info
            if (this.selectedNode) {
              this.updateFullscreenInfoPanel(this.selectedNode);
            } else {
              // Update with default message if no node selected
              const panel = this.floatingInfoPanel.querySelector(
                ".dependency-info-panel"
              );
              if (panel) {
                const title = panel.querySelector(".info-title");
                const value = panel.querySelector(".info-value");
                if (title) title.textContent = "Dependency Graph";
                if (value)
                  value.innerHTML =
                    "<strong>Click on a node to see details</strong>";
              }
            }

            // Show legend in fullscreen too
            this.showLegend(true);
          }
        },
        { once: true }
      );
    } else {
      // Exit fullscreen
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.mozCancelFullScreen) {
        /* Firefox */
        document.mozCancelFullScreen();
      } else if (document.webkitExitFullscreen) {
        /* Chrome, Safari and Opera */
        document.webkitExitFullscreen();
      } else if (document.msExitFullscreen) {
        /* IE/Edge */
        document.msExitFullscreen();
      }

      // The icon, the floating panels and the legend: leftFullscreen(), on the fullscreenchange that follows
      // (the same for Escape)
    }
  }

  /** Populate the group filter dropdown based on node data */
  populateGroupFilter() {
    if (!this.groupSelect || !this.data?.nodes) return;

    // Clear existing options except 'All Groups'
    while (this.groupSelect.options.length > 1) {
      this.groupSelect.remove(1);
    }

    // Get unique, sorted groups from the enhanced node data
    const groupsInData = [
      ...new Set(this.data.nodes.map(n => n.group).filter(g => g)),
    ].sort();
    groupsInData.forEach(group => {
      const option = document.createElement("option");
      option.value = group;
      option.text = group; // Use the full section name now
      this.groupSelect.appendChild(option);
    });
  }

  /**
   * Create color legend
   */
  createLegend() {
    // Check if the SVG container exists
    const container = document.querySelector(this.containerSelector);
    if (!container) return;

    // Create the legend container
    const legend = document.createElement("div");
    legend.className = "dependency-graph-legend";
    legend.style.display = "none"; // Hidden by default, toggled by JS

    // Create legend title
    const title = document.createElement("div");
    title.className = "dependency-graph-legend-title";
    title.textContent = "Section Groups";
    legend.appendChild(title);

    // Add legend items
    const itemsContainer = document.createElement("div");
    itemsContainer.className = "dependency-graph-legend-items";

    // Note: backgroundColor and border colors below are set dynamically from data
    // Sort color scheme entries for consistent display
    const entries = Object.entries(this.settings.colorScheme);
    entries.sort((a, b) => {
      // Try to extract numbers from the beginning of group names for sorting
      const numA = parseInt(a[0].match(/^(\d+)\./)?.[1] || "999");
      const numB = parseInt(b[0].match(/^(\d+)\./)?.[1] || "999");
      return numA - numB;
    });

    // Create legend items (exclude architectural layers as they appear in separate section below)
    entries.forEach(([group, color]) => {
      // Skip architectural layer groups (they're shown in the Architectural Layers section)
      if (
        group === "🏗️ Foundation" ||
        group === "🧮 Coordination" ||
        group === "🎯 Application"
      ) {
        return;
      }

      const item = document.createElement("div");
      item.className = "dependency-graph-legend-item";
      const colorBox = document.createElement("span");
      colorBox.className = "dependency-graph-legend-color-box";
      // As a variable, for the stylesheet to paint: an inline background beginning rgb(24… or rgb(25… is taken
      // for one of V3's light panels and repainted (obstyles.css §8b), which blanked three of these swatches
      colorBox.style.setProperty("--dg-swatch", color);

      const label = document.createElement("span");
      label.className = "dependency-graph-legend-label";
      label.textContent = group;

      item.appendChild(colorBox);
      item.appendChild(label);
      itemsContainer.appendChild(item);
    });

    legend.appendChild(itemsContainer);

    // Add architectural layer legend section
    const archTitle = document.createElement("div");
    archTitle.className = "dependency-graph-legend-arch-title";
    archTitle.textContent = "Architectural Layers";
    legend.appendChild(archTitle);

    // Add architectural layer items
    const archItems = [
      {
        name: "🏗️ Foundation",
        color: "#2E7D32",
        description: "Core infrastructure (StateManager, FieldManager)",
      },
      {
        name: "🧮 Coordination",
        color: "#1565C0",
        description: "Orchestration layer (Calculator, Reference System)",
      },
      {
        name: "🎯 Application",
        color: "#C62828",
        description: "Section modules (S01-S18)",
      },
    ];

    archItems.forEach(item => {
      const itemDiv = document.createElement("div");
      itemDiv.className = "dependency-graph-legend-arch-item";
      const indicator = document.createElement("div");
      indicator.className = "dependency-graph-legend-arch-indicator";
      indicator.style.border = `3px solid ${item.color}`;

      const label = document.createElement("span");
      label.className = "dependency-graph-legend-arch-label";
      label.textContent = item.name;

      itemDiv.appendChild(indicator);
      itemDiv.appendChild(label);
      legend.appendChild(itemDiv);
    });

    // Add to the graph container (which should be a relatively positioned parent)
    const graphContainer = document.querySelector(
      `${this.containerSelector} .dependency-graph-svg-wrapper`
    );
    if (graphContainer) {
      graphContainer.appendChild(legend);
      this.legendElement = legend;
    }
  }

  toggleLegend() {
    if (!this.legendElement) {
      this.createLegend();
    }

    if (this.legendElement) {
      this.showLegend(this.legendElement.style.display === "none");
    }
  }

  /**
   * Fit the graph to fill the container
   * Uses D3's zoom transform to scale the graph appropriately
   */
  fitGraphToContainer(duration = 750) {
    if (
      !this.svg ||
      !this.zoom ||
      !this.data ||
      !this.data.nodes ||
      this.data.nodes.length === 0
    )
      return;

    // PERFORMANCE FIX: Split heavy operation across multiple frames to avoid violations
    // Step 1: Calculate bounds in first frame (lightweight)
    requestAnimationFrame(() => {
      try {
        // Get the current bounds of the nodes
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;

        this.data.nodes.forEach(node => {
          if (node.x < minX) minX = node.x;
          if (node.x > maxX) maxX = node.x;
          if (node.y < minY) minY = node.y;
          if (node.y > maxY) maxY = node.y;
        });

        // Step 2: Calculate dimensions and scale in second frame
        requestAnimationFrame(() => {
          try {
            // Add some padding
            const padding = 50;
            minX -= padding;
            minY -= padding;
            maxX += padding;
            maxY += padding;

            // Calculate the scale needed to fit the graph
            const graphWidth = maxX - minX;
            const graphHeight = maxY - minY;
            // less what is kept clear of the graph (Hierarchical: the columns' names; fullscreen: its panels)
            const clear = this.fitInset();
            const containerWidth = this.width - clear.left - clear.right;
            const containerHeight = this.height - clear.top;

            if (
              graphWidth <= 0 ||
              graphHeight <= 0 ||
              containerWidth <= 0 ||
              containerHeight <= 0
            ) {
              console.warn(
                "[DependencyGraph] Invalid dimensions for fitting graph",
                {
                  graph: { width: graphWidth, height: graphHeight },
                  container: { width: containerWidth, height: containerHeight },
                }
              );
              return;
            }

            const scaleX = containerWidth / graphWidth;
            const scaleY = containerHeight / graphHeight;
            const scale = Math.min(scaleX, scaleY, 1.5); // Cap at 1.5x to avoid excessive scaling

            // Calculate the translation needed to center the graph
            const centerX = (minX + maxX) / 2;
            const centerY = (minY + maxY) / 2;

            const translateX =
              clear.left + containerWidth / 2 - centerX * scale;
            const translateY =
              clear.top + containerHeight / 2 - centerY * scale;

            // Step 3: Apply transform in third frame (allows D3 to optimize)
            requestAnimationFrame(() => {
              try {
                // Use the stored zoom behavior's transform
                this.svg
                  .transition()
                  .duration(duration)
                  .call(
                    this.zoom.transform,
                    d3.zoomIdentity
                      .translate(translateX, translateY)
                      .scale(scale)
                  );

                // console.log(
                //   "[DependencyGraph] Fitted graph to container with scale",
                //   scale,
                // );
              } catch (error) {
                console.error(
                  "[DependencyGraph] Error applying graph transform",
                  error
                );
              }
            });
          } catch (error) {
            console.error(
              "[DependencyGraph] Error calculating graph dimensions",
              error
            );
          }
        });
      } catch (error) {
        console.error(
          "[DependencyGraph] Error calculating graph bounds",
          error
        );
      }
    });
  }

  // Update fullscreen info panel method
  updateFullscreenInfoPanel(node) {
    if (!this.floatingInfoPanel || !node) return;

    const stateManager = window.TEUI?.StateManager;
    if (!stateManager) return;

    const panel = this.floatingInfoPanel.querySelector(
      ".dependency-info-panel"
    );
    if (!panel) return;

    // Ensure floating panel is visible
    this.floatingInfoPanel.style.display = "block";

    // Draw attention to the update (the shadows are the stylesheet's: .is-updated)
    const floating = this.floatingInfoPanel;
    floating.classList.add("is-updated");
    setTimeout(() => floating.classList.remove("is-updated"), 300);

    const title = panel.querySelector(".info-title");
    const value = panel.querySelector(".info-value");
    const dependencies = panel.querySelector(".info-dependencies");
    const dependents = panel.querySelector(".info-dependents");

    if (title)
      title.textContent =
        node.enhancedLabel || `${node.label || node.id} (${node.id})`;

    const currentValue = stateManager.getValue(node.id);
    if (value) {
      // Format the value using our formatting helper
      const formattedValue =
        currentValue !== null && currentValue !== undefined
          ? this.formatNodeValue(node.id, currentValue)
          : "N/A";

      value.innerHTML = `<strong>Current Value:</strong> ${formattedValue}`;
      value.innerHTML += `<br><strong>ID:</strong> ${node.id}`;

      // If it's an influential node, add a note with stronger styling
      if (node.isInfluential) {
        value.innerHTML += `<br><strong class="dependency-influence">★ HIGH INFLUENCE NODE ★</strong>`;
      }
    }

    // Use the already processed links data for connections
    const fieldDependencies = this.data.links
      .filter(link => (link.target.id || link.target) === node.id)
      .map(link => {
        // Try to get enhanced labels for dependencies
        const sourceNode = this.data.nodes.find(
          n => n.id === (link.source.id || link.source)
        );
        return sourceNode?.enhancedLabel || link.source.id || link.source;
      });

    if (dependencies) {
      // Format dependencies list with better styling
      if (fieldDependencies.length > 0) {
        const depList = fieldDependencies
          .map(
            dep =>
              `<span class="dependency-chip dependency-chip-in">${dep}</span>`
          )
          .join(" ");
        dependencies.innerHTML = `<strong>Depends on:</strong><div class="dependency-chips">${depList}</div>`;
      } else {
        dependencies.innerHTML = `<strong>Depends on:</strong> None`;
      }
    }

    const fieldDependents = this.data.links
      .filter(link => (link.source.id || link.source) === node.id)
      .map(link => {
        // Try to get enhanced labels for dependents
        const targetNode = this.data.nodes.find(
          n => n.id === (link.target.id || link.target)
        );
        return targetNode?.enhancedLabel || link.target.id || link.target;
      });

    if (dependents) {
      // Format dependents list with better styling
      if (fieldDependents.length > 0) {
        const depList = fieldDependents
          .map(
            dep =>
              `<span class="dependency-chip dependency-chip-out">${dep}</span>`
          )
          .join(" ");
        dependents.innerHTML = `<strong>Influences:</strong><div class="dependency-chips">${depList}</div>`;
      } else {
        dependents.innerHTML = `<strong>Influences:</strong> None`;
      }
    }
  }
};

// --- Initialization Logic (Adapted from 4007) ---

// Global instance variable
let teuiDependencyGraphInstance = null;

/**
 * Create initial controls row with activation button and placeholder controls
 * All controls except Activate button are disabled until graph is activated
 */
function createInitialControlsRow(controlsWrapper) {
  // Create the controls container (same structure as full controls)
  const controlsContainer = document.createElement("div");
  controlsContainer.className = "dependency-graph-controls";

  // Create activation button
  const activateBtn = document.createElement("button");
  activateBtn.id = "s17ActivateBtn";
  activateBtn.className = "btn btn-primary btn-sm";
  activateBtn.innerHTML = '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-network"></use></svg> Activate Graph';
  activateBtn.addEventListener("click", activateDependencyGraph);

  // Create search container (disabled)
  const searchContainer = document.createElement("div");
  searchContainer.className = "dependency-graph-search-container";
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.placeholder = "Search fields (e.g., d_119)";
  searchInput.className = "form-control form-control-sm";
  searchInput.disabled = true;
  searchContainer.appendChild(searchInput);

  // Create group filter (disabled)
  const groupFilterContainer = document.createElement("div");
  groupFilterContainer.className = "dependency-graph-group-filter";
  const groupSelect = document.createElement("select");
  groupSelect.className = "form-select form-select-sm";
  groupSelect.disabled = true;
  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.text = "All Groups";
  groupSelect.appendChild(allOption);
  groupFilterContainer.appendChild(groupSelect);

  // Create layout controls container (disabled buttons)
  const layoutContainer = document.createElement("div");
  layoutContainer.className = "dependency-graph-layout-container";

  const forceButton = document.createElement("button");
  forceButton.textContent = "Force Layout";
  forceButton.className = "btn btn-outline-secondary btn-sm layout-button";
  forceButton.disabled = true;

  const hierarchicalButton = document.createElement("button");
  hierarchicalButton.textContent = "Hierarchical";
  hierarchicalButton.className =
    "btn btn-outline-secondary btn-sm layout-button active";
  hierarchicalButton.disabled = true;

  const resetButton = document.createElement("button");
  resetButton.textContent = "Re-Centre";
  resetButton.className = "btn btn-outline-secondary btn-sm";
  resetButton.title = "Centre and fit graph to viewport";
  resetButton.disabled = true;

  const legendToggleButton = document.createElement("button");
  legendToggleButton.textContent = "Show Legend";
  legendToggleButton.title = "Show/Hide Legend";
  legendToggleButton.className = "btn btn-outline-secondary btn-sm";
  legendToggleButton.disabled = true;

  const fullscreenButton = document.createElement("button");
  fullscreenButton.innerHTML = '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-maximize"></use></svg>';
  fullscreenButton.title = "Toggle Fullscreen";
  fullscreenButton.className = "btn btn-outline-secondary btn-sm";
  fullscreenButton.disabled = true;

  layoutContainer.appendChild(forceButton);
  layoutContainer.appendChild(hierarchicalButton);
  layoutContainer.appendChild(resetButton);
  layoutContainer.appendChild(legendToggleButton);
  layoutContainer.appendChild(fullscreenButton);

  // Assemble controls row
  controlsContainer.appendChild(activateBtn);
  controlsContainer.appendChild(searchContainer);
  controlsContainer.appendChild(groupFilterContainer);
  controlsContainer.appendChild(layoutContainer);

  controlsWrapper.appendChild(controlsContainer);
}

/**
 * Create loading placeholder message
 */
function createLoadingPlaceholder(graphContainer) {
  const placeholder = document.createElement("div");
  placeholder.id = "s17LoadingPlaceholder";
  placeholder.className = "teui-loading-placeholder";
  placeholder.innerHTML =
    "<p>Click 'Activate Graph' to visualize field dependencies and architectural relationships.</p>";
  placeholder.style.cssText =
    "padding: 40px 20px; text-align: center; background: #f9f9f9; border-radius: 4px; color: #666;";

  // Insert at the beginning of graph container
  graphContainer.insertBefore(placeholder, graphContainer.firstChild);
}

/**
 * Activate the dependency graph (show and render)
 */
function activateDependencyGraph() {
  const graphContainer = document.querySelector(
    "#dependencyDiagram .section-content .dependency-graph-container"
  );
  const placeholder = document.getElementById("s17LoadingPlaceholder");
  const activateBtn = document.getElementById("s17ActivateBtn");

  if (!graphContainer) return;

  // Show graph container with proper height, hide placeholder
  // Its height is the stylesheet's (obstyles.css, S17), by the window's
  graphContainer.style.display = "block";
  graphContainer.classList.add("activated");
  if (placeholder) placeholder.style.display = "none";

  // Update button text
  if (activateBtn) {
    activateBtn.innerHTML =
      '<svg class="ob-icon ob-icon-em" aria-hidden="true"><use href="graphics/icons.svg#lucide-refresh-cw"></use></svg> Refresh Graph';
  }

  // If graph not yet created, create it now
  if (!teuiDependencyGraphInstance) {
    const controlsContainer = document.querySelector(
      "#dependencyDiagram .dependency-graph-controls-wrapper"
    );
    const infoPanelContainer = document.querySelector(
      "#dependencyDiagram .dependency-graph-info-wrapper"
    );

    // Remove the initial placeholder controls
    const existingControls = controlsContainer.querySelector(
      ".dependency-graph-controls"
    );
    if (existingControls) {
      existingControls.remove();
    }

    // Create the graph instance
    teuiDependencyGraphInstance = new window.TEUI.DependencyGraph();

    // Initialize and render
    if (teuiDependencyGraphInstance.initialize()) {
      teuiDependencyGraphInstance.createInfoPanel(infoPanelContainer);
      teuiDependencyGraphInstance.createFilterControls(controlsContainer);
      teuiDependencyGraphInstance.populateGroupFilter();

      // Move activation button to the beginning of the new controls row
      const controlsRow = controlsContainer.querySelector(
        ".dependency-graph-controls"
      );
      if (controlsRow && activateBtn) {
        controlsRow.insertBefore(activateBtn, controlsRow.firstChild);
      }

      teuiDependencyGraphInstance.setupSvg();

      if (teuiDependencyGraphInstance.svg) {
        teuiDependencyGraphInstance.render();

        // Set force button as active by default
        if (teuiDependencyGraphInstance.forceButton)
          teuiDependencyGraphInstance.forceButton.classList.add("active");
        if (teuiDependencyGraphInstance.hierarchicalButton)
          teuiDependencyGraphInstance.hierarchicalButton.classList.remove(
            "active"
          );

        // Fit graph after animation settles
        setTimeout(() => {
          teuiDependencyGraphInstance.fitGraphToContainer();
        }, 1500);

        // Create legend (hidden by default)
        teuiDependencyGraphInstance.createLegend();
        teuiDependencyGraphInstance.setupEvents();

        graphInitialized = true;
      }
    }
  } else {
    // Graph already exists, just refresh it. render() starts the forces again: in Hierarchical they stop at once
    // and the hierarchy is laid out anew, which fits the view itself
    teuiDependencyGraphInstance.render();
    if (teuiDependencyGraphInstance.layout === "hierarchical") {
      teuiDependencyGraphInstance.switchLayout("hierarchical");
    } else {
      setTimeout(() => {
        teuiDependencyGraphInstance.fitGraphToContainer();
      }, 1500);
    }
  }
}

/**
 * Initialize the dependency graph visualization
 */
function initializeDependencyGraph() {
  // Prevent double initialization
  if (teuiDependencyGraphInstance) {
    return;
  }

  // Assume D3 is loaded globally via index.html
  if (typeof d3 === "undefined") {
    console.error("D3.js not found. Ensure it is included in index.html.");
    const container = document.querySelector(
      "#dependencyDiagram .section-content"
    );
    if (container)
      container.innerHTML =
        '<div class="alert alert-danger">Error: D3.js library not loaded.</div>';
    return;
  }

  // Proceed with initialization now that D3 is assumed available
  initializeGraphInstanceAndUI();
}

// Track if graph has already been initialized to prevent double-initialization
let graphInitialized = false;

/**
 * Creates the graph instance, loads data, creates UI elements, and renders.
 */
function initializeGraphInstanceAndUI() {
  // Prevent double initialization
  if (graphInitialized) {
    console.log(
      "[DependencyGraph] Already initialized, skipping re-initialization"
    );
    return;
  }

  const graphContainer = document.querySelector(
    "#dependencyDiagram .section-content .dependency-graph-container"
  );
  const controlsContainer = document.querySelector(
    "#dependencyDiagram .dependency-graph-controls-wrapper"
  ); // Separate container for controls
  const infoPanelContainer = document.querySelector(
    "#dependencyDiagram .dependency-graph-info-wrapper"
  ); // Separate container for info

  if (!graphContainer || !controlsContainer || !infoPanelContainer) {
    console.warn(
      "[DependencyGraph] Required containers not found. Initialization deferred."
    );
    return;
  }

  // Create initial controls row with disabled buttons and placeholder
  createInitialControlsRow(controlsContainer);
  createLoadingPlaceholder(graphContainer);

  // Graph will be created when user clicks Activate button
  // Mark setup as complete
  graphInitialized = true;
}

// --- Trigger Initialization ---

// Initialize when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  if (document.querySelector("#dependencyDiagram .section-content")) {
    // Defer initialization to prevent blocking
    setTimeout(() => {
      initializeDependencyGraph();
    }, 800);
  }
});

// Listen for tab visibility changes
document.addEventListener("shown.bs.tab", function (event) {
  if (event.target.getAttribute("data-bs-target") === "#dependencyDiagram") {
    if (!teuiDependencyGraphInstance) {
      initializeDependencyGraph();
    }
  }
});

// Export utility functions for global access if needed
window.TEUI.DependencyGraphUtils = {
  initialize: initializeDependencyGraph,
  focusOnNode: nodeId => {
    teuiDependencyGraphInstance?.focusOnNode(nodeId);
  },
  getInstance: () => teuiDependencyGraphInstance,
};

// SECTION17 FIX: Expose the main initialization functions to global TEUI namespace
// These are the exact functions Section17 is looking for
window.TEUI.initializeDependencyGraph = initializeDependencyGraph;
window.TEUI.initializeGraphInstanceAndUI = initializeGraphInstanceAndUI;

// console.log("[4011-Dependency.js] Module loaded.");
