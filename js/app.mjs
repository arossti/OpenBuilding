/**
 * TakeOffEh — Application Controller
 * Main entry point. Wires all modules together.
 */

import {
  VERSION,
  SNAP_RADIUS_PX,
  METRIC_SCALES,
  IMPERIAL_SCALES,
  AREA_EDGE,
  AREA_FILL,
  WIN_EDGE,
  DOOR_EDGE,
  DOOR_FILL,
  WIN_FILL,
  STAIR_EDGE,
  STAIR_REFUSED,
  POLYLINE_EDGE
} from "./config.mjs";
import * as Loader from "./pdf-loader.mjs";
import * as SheetClassifier from "./sheet-classifier.mjs";
import * as ScaleManager from "./scale-manager.mjs";
import * as Viewer from "./canvas-viewer.mjs";
import * as PolygonTool from "./polygon-tool.mjs";
import * as VectorSnap from "./vector-snap.mjs";
import { extractDimensions } from "./dim-extract.mjs";
import { classifyLayers, shrinkWrapBuilding } from "./shrink-wrap.mjs";
import * as ScheduleParser from "./schedule-parser.mjs";
import * as ProjectStore from "./project-store.mjs";
import * as IDBStore from "./shared/indexed-db-store.mjs";
import { exportDxf } from "./dxf-export.mjs";
import * as GridTool from "./grid-tool.mjs";
import { wireMenubar } from "./menubar.mjs";
import { fillToolsMenu } from "./ob-apps.mjs";
import { fillDisclaimers } from "./ob-disclaimer.mjs";
import { renderEcosystemMap } from "./ecosystem-map.mjs";
import { renderStandards } from "./ob-standards.mjs";
import {
  toDescription,
  sayFine,
  roofQuestion,
  floorUnder,
  areaUnder,
  stairHoleRefusal,
  regimeOfPart,
  stairStoreyHeight,
  STAIR_NO_HEIGHT
} from "./description-export.mjs";
import { fitHole } from "./shared/stair-fit.mjs";
import {
  begin as beginStair,
  route as routeStair,
  pin as pinStair,
  aim as stairAim,
  nextCorner as stairNextCorner,
  footIn,
  footOf,
  replay as replayStair,
  said as stairSaid,
  drawnSheet,
  widthOf as stairWidthOf,
  WIDTH_MIN as STAIR_WIDTH_MIN,
  toFrame,
  fromFrame
} from "./shared/stair-draw.mjs";
import { snapWallPoint, latticeOf } from "./wall-snap.mjs";
import { DOOR_PRODUCTS, productOf, hostAt, onCentreline, widthOnQuantum, placeDoor, dragNode } from "./door-plan.mjs";
import { floorRings, jambAt, secondJamb, tidyTag } from "./plan-window.mjs";
import { tidySchedule, checkWindow, scheduleUse, windowProducts, curtainWalls } from "./shared/window-schedule.mjs";
import { topFloor, isFloor } from "./shared/top-floor.mjs";
import { parseLevels, sayLevels } from "./shared/levels.mjs";
import { storeyLevels, storeyAt, checkLevels, ruledOn, levelFromElevation } from "./shared/level-lines.mjs";
import { projectedFaces } from "./projected-faces.mjs";
import { parsePitch2, pitchLabel, pitchDegrees, pitchOf, degreesRefusal, PITCH_TIP } from "./shared/pitch.mjs";

/* ── DOM refs ─────────────────────────────────────────── */

var els = {};
var _currentPage = 0;
var _currentTool = "navigate";
var _measureMethod = "rectangle"; // "polygon" or "rectangle"
var _windowMode = "net"; // "net" or "add"
// Phase 4b.1 — bridge metadata selected at draw time. Stamped onto each
// new polygon's record via opts in startPolygon. Null when not classified.
var _componentTag = null;
var _assemblyPreset = null;
var _calibPoint1 = null;
var _rectStart = null; // first corner for bounding rectangle
var _rectCurrent = null; // live cursor position for rubber-band preview
// "Same size as…" (stamp tool, V4-7): the opening being copied, its outline
// relative to its top-left corner in metres, and the cursor for the preview.
var _stamp = null; // { type, mode, component, assembly_preset, scope, rel, rootId, label, count }
var _stampCursor = null;
var _snapTarget = null; // current snap indicator {x, y, type}
// Polylines (interior walls, footings) run square by default (Andy 2026-12-04):
// Shift releases the lock for one click. _wallCursor is where the next vertex lands.
var _orthoLock = true;
var _wallCursor = null;
// The Angled Gridline tool (Andy 2026-12-08): its first point, and where the
// second would land (snapped like the first: a drawing's vertex, else the grid
// and the quantum).
var _gridAngleP1 = null;
var _gridAngleCursor = null;
// A door in a run (js/door-plan.mjs), placed in two clicks: _doorHinge is the
// first ({ host, a, b, hinge }), _doorCursor where the pointer is (its preview).
var _doorHinge = null;
var _doorCursor = null;
var _doorProduct = DOOR_PRODUCTS[0].id;
// A window on the plan (js/plan-window.mjs, Phase 2a), placed in two clicks on a floor's edge: _winJamb is the
// first ({ host, a, b, at }), _winCursor where the pointer is; _winTag the tag the next ones take (the toolbar's).
var _winJamb = null;
var _winCursor = null;
var _winTag = null;
var _rulerStart = null; // first point for ruler/calibrate rubber-band
var _rulerCurrent = null; // live cursor position for ruler preview

// Persistent ruler lines per page: _rulers[pageNum] = [{p1, p2, pdfLength, lengthM}, ...]
var _rulers = {};
var _nextRulerId = 1;

// Ruler undo/redo
var _rulerUndoStack = [];
var _rulerRedoStack = [];

function _pushRulerUndo(pageNum) {
  var rulers = _rulers[pageNum] || [];
  _rulerUndoStack.push({ pageNum: pageNum, snapshot: JSON.parse(JSON.stringify(rulers)) });
  _rulerRedoStack = [];
  if (_rulerUndoStack.length > 50) _rulerUndoStack.shift();
}

function _undoRuler() {
  if (_rulerUndoStack.length === 0) return false;
  var entry = _rulerUndoStack.pop();
  _rulerRedoStack.push({ pageNum: entry.pageNum, snapshot: JSON.parse(JSON.stringify(_rulers[entry.pageNum] || [])) });
  _rulers[entry.pageNum] = entry.snapshot;
  return entry.pageNum;
}

function _redoRuler() {
  if (_rulerRedoStack.length === 0) return false;
  var entry = _rulerRedoStack.pop();
  _rulerUndoStack.push({ pageNum: entry.pageNum, snapshot: JSON.parse(JSON.stringify(_rulers[entry.pageNum] || [])) });
  _rulers[entry.pageNum] = entry.snapshot;
  return entry.pageNum;
}

// Unified undo history — tracks order of polygon vs ruler actions
var _undoOrder = []; // "polygon" | "ruler" | "grid"
var _redoOrder = [];

/* ── Boot ─────────────────────────────────────────────── */

function init() {
  console.log("[TakeOffEh] Booting v" + VERSION);
  fillToolsMenu(document.getElementById("to-view-menu"), "takeoff");
  fillDisclaimers();
  wireMenubar(document.querySelector("#toolbar .op-menubar"));
  _syncPlanWallsItem();
  renderStandards(document.getElementById("eco-standards")); // before the map, which lights its chips too
  renderEcosystemMap(document.getElementById("eco-map"), document.getElementById("eco-notes"), {
    onOpenPdf: () => document.getElementById("file-input").click()
  });

  els.fileInput = document.getElementById("file-input");
  els.dropZone = document.getElementById("drop-zone");
  els.viewerWrap = document.getElementById("viewer-wrap");
  els.thumbStrip = document.getElementById("thumb-strip");
  els.sheetInfo = document.getElementById("sheet-info");
  _wireSheetEditor();
  els.measurePanel = document.getElementById("measure-panel");
  els.paramsPanel = document.getElementById("params-panel");
  els.statusBar = document.getElementById("status-bar");
  els.zoomLabel = document.getElementById("zoom-label");
  els.scaleLabel = document.getElementById("scale-label");
  els.pageLabel = document.getElementById("page-label");
  els.toolBtns = document.querySelectorAll(".tool-btn[data-tool]");

  Viewer.init("viewer-container", "pdf-canvas", "overlay-canvas");

  // Sheet deep-link: listen for hash changes so the same Take Off tab can be
  // re-targeted by successive sheet clicks in OBJECTIVE's Trust dialog (target="takeoffeh-tab").
  window.addEventListener("hashchange", function () {
    _applySheetHash();
  });
  GridTool.init({
    redraw: function () {
      Viewer.requestRedraw();
    },
    toPdf: function (e) {
      return Viewer.eventToPdfCoords(e);
    },
    zoom: function () {
      return Viewer.getZoom();
    },
    calibration: _pageUnits,
    status: setStatus,
    changed: function (pageNum) {
      ProjectStore.saveGrid(pageNum, GridTool.getGrid(pageNum));
    },
    recorded: function () {
      _undoOrder.push("grid");
      _redoOrder = [];
    },
    operators: _pageOperators,
    storeys: function () {
      return storeyLevels(ProjectStore.getProject());
    },
    levelPage: function (pageNum) {
      var page = ProjectStore.getPage(pageNum);
      return !!page && (page.classification === "elevation" || page.classification === "section");
    },
    levelsChanged: _arbitrateLevels
  });
  Viewer.setDrawCallback(function (ctx, pageNum) {
    _drawProjectedFaces(ctx, pageNum);
    GridTool.draw(ctx, pageNum);
    PolygonTool.draw(ctx, pageNum);
    _drawRulers(ctx, pageNum);
    _drawRulerPreview(ctx);
    _drawRectPreview(ctx);
    _drawStairPreview(ctx);
    _drawStampPreview(ctx);
    _drawSnapIndicator(ctx);
    _drawWallPreview(ctx);
    _drawGridAnglePreview(ctx);
    _drawDoorPreview(ctx);
    _drawWindowPreview(ctx);
  });
  Viewer.onOverlayClick(_handleOverlayClick);
  Viewer.onOverlayMouseMove(_handleOverlayMouseMove);

  // Track polygon undo pushes in the unified undo order
  PolygonTool.onUndoPush(function () {
    _undoOrder.push("polygon");
    _redoOrder = [];
  });

  _bindFileInput();
  _bindJsonImport();
  _bindToolbar();
  _bindKeyboard();
  _wireObcPart();
  PolygonTool.setStairFitter(_stairFit);
  // the canvas's colours (js/config.mjs), one source for the panels' CSS (obstyles.css §5: var(--to-win) …)
  [
    ["--to-win", WIN_EDGE],
    ["--to-door", DOOR_EDGE],
    ["--to-stair", STAIR_EDGE],
    ["--to-stair-refused", STAIR_REFUSED],
    ["--to-polyline", POLYLINE_EDGE]
  ].forEach(function (c) {
    document.documentElement.style.setProperty(c[0], c[1]);
  });

  // Sync the component-tag select with the starting tool (navigate ⇒ hidden).
  _rebuildComponentTagSelect();
  _renderParamsPanel();

  setStatus("Ready — drop a PDF or click Browse", "ready");
  console.log("[TakeOffEh] Ready");

  // Attempt to restore the most recent session from IndexedDB. Silent no-op
  // if nothing is persisted yet. Status message updates on success.
  _tryRestoreLastSession().then(function (restored) {
    if (!restored) return;
    console.log("[TakeOffEh] Restore initiated from IndexedDB");
  });
}

/* ── File loading ─────────────────────────────────────── */

function _bindFileInput() {
  els.fileInput.addEventListener("change", function (e) {
    if (e.target.files.length > 0) _loadFile(e.target.files[0]);
  });
  els.dropZone.addEventListener("dragover", function (e) {
    e.preventDefault();
    els.dropZone.classList.add("drag-over");
  });
  els.dropZone.addEventListener("dragleave", function () {
    els.dropZone.classList.remove("drag-over");
  });
  els.dropZone.addEventListener("drop", function (e) {
    e.preventDefault();
    els.dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files.length > 0) _loadFile(e.dataTransfer.files[0]);
  });
}

function _loadFile(file) {
  if (file.type !== "application/pdf") {
    setStatus("Error: not a PDF file", "error");
    return;
  }
  setStatus("Loading " + file.name + "...", "busy");
  var reader = new FileReader();
  reader.onload = function (e) {
    loadPdf(e.target.result, file.name);
  };
  reader.readAsArrayBuffer(file);
}

function loadSample() {
  setStatus("Loading sample PDF...", "busy");
  // Source lives at docs/sample.pdf; staged into data/sample.pdf by
  // `npm run stage:data` locally and by the Pages deploy workflow.
  fetch("data/sample.pdf")
    .then(function (resp) {
      if (!resp.ok)
        throw new Error(
          "Could not fetch sample.pdf (" + resp.status + "). Run `npm run stage:data` to copy the fixture into data/."
        );
      return resp.arrayBuffer();
    })
    .then(function (buffer) {
      loadPdf(buffer, "Calgary-DP-BP-new-home-sample-drawings.pdf");
    })
    .catch(function (err) {
      setStatus("Error: " + err.message, "error");
    });
}

function loadPdf(buffer, fileName, opts) {
  opts = opts || {};
  console.log("[TakeOffEh] Loading:", fileName, "(" + (buffer.byteLength / 1048576).toFixed(1) + " MB)");

  Loader.reset();
  PolygonTool.reset();
  ScaleManager.reset();
  GridTool.reset();
  VectorSnap.reset();
  ProjectStore.reset();
  _rulers = {};
  _rulerUndoStack = [];
  _rulerRedoStack = [];
  _undoOrder = [];
  _redoOrder = [];
  _nextRulerId = 1;

  var loadingOverlay = document.getElementById("loading-overlay");
  var loadingBar = document.getElementById("loading-bar-fill");
  var loadingLabel = document.getElementById("loading-label");

  Loader.loadFromBuffer(buffer)
    .then(function (result) {
      console.log("[TakeOffEh] Loaded:", result.pageCount, "pages");
      ProjectStore.initFromPdf(fileName, result.pageCount);
      // Persist PDF bytes for cross-session restore — skipped in the restore
      // path since the bytes are already in IndexedDB.
      if (!opts.skipBlobPersist) {
        var pdfBlob = new Blob([buffer], { type: "application/pdf" });
        ProjectStore.setPdfBytes(pdfBlob).catch(function (err) {
          console.warn("[TakeOffEh] PDF blob persistence failed:", err);
        });
      }

      // Show loading overlay, hide drop zone
      els.dropZone.style.display = "none";
      loadingOverlay.style.display = "";

      var total = result.pageCount;

      // Build thumbnail placeholders
      _buildThumbnailPlaceholders(total);

      // Render thumbnails one by one with progress bar
      function renderNext(p) {
        if (p > total) {
          // All done — classify sheets, then show first page
          loadingLabel.textContent = "Classifying sheets...";
          loadingBar.style.width = "100%";

          return SheetClassifier.classifyAll().then(function (results) {
            ProjectStore.setClassifications(results);
            _updateThumbnailLabels(results);

            var planCount = 0;
            for (var i = 0; i < results.length; i++) {
              if (results[i].scale && results[i].scale.ratio) {
                ScaleManager.setPending(results[i].pageNum, results[i].scale.ratio, results[i].scale.raw);
              }
              if (results[i].classification === "plan") planCount++;
            }

            // Restore path — overlay the saved project on top of the fresh
            // init + classify that just ran. restoreProject replaces the
            // ProjectStore payload; _hydrateFromProjectData also loads
            // polygons, calibrations, and rulers into the live modules.
            var restored = null;
            if (opts.restoreData) {
              restored = _hydrateFromProjectData(opts.restoreData, result.pageCount);
              _updateThumbnailLabels(
                ProjectStore.getProject().pages.map(function (p) {
                  return { pageNum: p.pageNum, sheetId: p.sheetId, sheetTitle: p.sheetTitle };
                })
              );
            }

            // Hide loading, show viewer
            loadingOverlay.style.display = "none";
            els.viewerWrap.style.display = "";

            if (restored) {
              setStatus(
                "Session restored — " +
                  restored.areas +
                  " areas, " +
                  restored.windows +
                  " windows, " +
                  restored.rulers +
                  " rulers",
                "ready"
              );
            } else {
              setStatus("Found " + planCount + " plan sheets. Press S to confirm scale.", "ready");
            }
            // Refresh the geometry-params panel so restored project.params
            // populate (or fresh inits clear) the sidebar inputs.
            _renderParamsPanel();
            // If the URL was opened with #sheet=X, jump to that sheet.
            // Otherwise start on page 1. Hashchange listener (wired in init)
            // handles subsequent mid-session navigation.
            if (!_applySheetHash()) goToPage(1);

            // Re-enable autosave after the restore dust has settled.
            if (opts.restoreData) ProjectStore.resumeAutosave();

            // Background: find room schedule
            ScheduleParser.findRoomScheduleInDocument().then(function (schedData) {
              if (schedData) {
                ProjectStore.setRoomSchedule(schedData.rooms);
                console.log(
                  "[Take Off, Eh!] Room schedule on page",
                  schedData.pageNum,
                  "—",
                  schedData.rooms.length,
                  "rooms"
                );
              }
            });
          });
        }

        // Update progress
        var pct = Math.round((p / total) * 100);
        loadingBar.style.width = pct + "%";
        loadingLabel.textContent = "Reading page " + p + " / " + total;

        var canvas = els.thumbStrip.querySelectorAll(".thumb-canvas")[p - 1];
        return Loader.renderThumbnail(p, canvas, 120).then(function () {
          return renderNext(p + 1);
        });
      }

      return renderNext(1);
    })
    .catch(function (err) {
      setStatus("Error loading PDF: " + err.message, "error");
      loadingOverlay.style.display = "none";
      console.error(err);
      if (opts.restoreData) ProjectStore.resumeAutosave();
    });
}

// Auto-restore the most-recently-touched session from IndexedDB. Returns a
// Promise<boolean> — true if a restore was kicked off, false if nothing to
// restore (or restore was declined). Restore reuses loadPdf's render pipeline
// so calibrations, classifications, and polygons all flow through the same
// code path the JSON importer already exercises.
function _tryRestoreLastSession() {
  return IDBStore.listProjects()
    .then(function (projects) {
      if (!projects || projects.length === 0) return false;
      var latest = projects[0];
      if (!latest.projectJson || !latest.projectJson.pages) return false;
      return IDBStore.getPdfBytes(latest.uuid).then(function (blob) {
        // Missing or zero-byte blob = corrupt / never-persisted state. Don't
        // hand pdfjs an empty buffer (it throws InvalidPDFException and the
        // console lights up on every boot). Silently skip and drop the
        // orphan record so we don't retry it next session.
        if (!blob || blob.size === 0) {
          if (blob && blob.size === 0) {
            IDBStore.deleteProject(latest.uuid).catch(function () {
              /* best-effort cleanup */
            });
          }
          return false;
        }
        setStatus("Restoring " + latest.pdfFileName + "\u2026", "busy");
        ProjectStore.pauseAutosave();
        return blob.arrayBuffer().then(function (buffer) {
          loadPdf(buffer, latest.pdfFileName, {
            skipBlobPersist: true,
            restoreData: latest.projectJson
          });
          return true;
        });
      });
    })
    .catch(function (err) {
      console.warn("[TakeOffEh] restore failed:", err);
      return false;
    });
}

/* ── Navigation ───────────────────────────────────────── */

/**
 * Find the first page whose sheetId matches. Returns pageNum or null.
 * Used by the sheet-deep-link protocol (#sheet=A-301 URL fragment).
 */
function _findPageBySheetId(sheetId) {
  var project = ProjectStore.getProject();
  if (!project || !project.pages) return null;
  for (var i = 0; i < project.pages.length; i++) {
    if (project.pages[i].sheetId === sheetId) {
      return project.pages[i].pageNum;
    }
  }
  return null;
}

/**
 * Read the URL hash. If it encodes #sheet=X, jump to the page whose
 * sheetId matches. Returns true if we navigated, false if the hash was
 * absent or did not resolve. OBJECTIVE's Trust dialog (js/objective5.mjs)
 * emits these links with target="takeoffeh-tab" so subsequent clicks
 * reuse the same Take Off tab rather than spawning new ones.
 */
function _applySheetHash() {
  var hash = (window.location.hash || "").replace(/^#/, "");
  if (!hash) return false;
  var m = /(?:^|&)sheet=([^&]+)/.exec(hash);
  if (!m) return false;
  var targetSheet = decodeURIComponent(m[1]);
  var pageNum = _findPageBySheetId(targetSheet);
  if (!pageNum) {
    setStatus('Sheet "' + targetSheet + '" not found in the loaded drawing set.', "error");
    return false;
  }
  goToPage(pageNum);
  setStatus("Jumped to sheet " + targetSheet + " (page " + pageNum + ").", "ready");
  return true;
}

function goToPage(pageNum) {
  var pageCount = Loader.getPageCount();
  if (pageNum < 1 || pageNum > pageCount) return;
  _currentPage = pageNum;
  _stairDraw = null; // a stair in hand stays on the page it was started on
  _stairCursor = null;
  _stairRefusal = null;

  Viewer.showPage(pageNum).then(function (result) {
    if (!result) return;
    // Fit page to viewport on navigation
    Viewer.zoomFit();
    _highlightThumb(pageNum);
    els.pageLabel.textContent = "Page " + pageNum + " / " + pageCount;
    els.zoomLabel.textContent = Math.round(Viewer.getZoom() * 100) + "%";

    var pageData = ProjectStore.getPage(pageNum);
    _updateSheetInfo(pageData);
    _updateScaleLabel();
    _updateMeasurements(PolygonTool.getAllMeasurements(pageNum));

    VectorSnap.extractGeometry(pageNum);
    Loader.getPageSize(pageNum).then(function (size) {
      GridTool.setPage(pageNum, size);
      Viewer.requestRedraw();
    });

    // Auto-prompt scale panel on unscaled pages
    var scaleState = ScaleManager.getState(pageNum);
    if (scaleState === "none" || scaleState === "pending") {
      // Small delay so the page renders visibly first
      setTimeout(function () {
        openScalePanel(true);
      }, 350);
    }
  });
}

function nextPage() {
  goToPage(_currentPage + 1);
}
function prevPage() {
  goToPage(_currentPage - 1);
}

/* ── Overlay click handling ───────────────────────────── */

/* ── Scale Confirmation Panel ─────────────────────────── */

var _scaleSystem = "metric"; // "metric" or "imperial"
var _pendingRatio = null; // ratio selected in the Check Scale panel

function openScalePanel(autoPrompt) {
  if (!Loader.isLoaded()) return;
  var cal = ScaleManager.getCalibration(_currentPage);
  var detectedRatio = cal ? cal.ratio : null;
  var detectedLabel = cal ? cal.ratioLabel : null;

  // Dynamic title: guided prompt for unscaled pages, standard for manual S-key
  var titleEl = document.getElementById("scale-panel-title");
  if (autoPrompt) {
    titleEl.textContent = "Set or Accept Scale for This Page";
  } else {
    titleEl.textContent = "Check Scale";
  }

  // Auto-detect metric vs imperial from the detected label or ratio
  if (detectedRatio) {
    var inferredSystem = _inferScaleSystem(detectedRatio, detectedLabel);
    if (inferredSystem !== _scaleSystem) {
      setScaleSystem(inferredSystem);
    }
  }

  // Show detection info
  var detEl = document.getElementById("scale-detected");
  if (detectedRatio) {
    detEl.innerHTML =
      "Detected: <strong>" + (detectedLabel || "1:" + detectedRatio) + "</strong> (from title block text)";
  } else {
    detEl.innerHTML = "No scale detected on this page.";
  }

  // Populate dropdown with current system
  _populateScaleDropdown(detectedRatio);

  // Show panel
  document.getElementById("scale-backdrop").classList.add("visible");
  document.getElementById("scale-panel").classList.add("visible");
}

function closeScalePanel() {
  document.getElementById("scale-backdrop").classList.remove("visible");
  document.getElementById("scale-panel").classList.remove("visible");
}

/* ── Scale Feedback Dialogue ────────────────────────── */

var _scaleFeedbackCallback = null;

/**
 * Show a feedback/instruction dialogue after scale accept or verify.
 * @param {string} icon - emoji or text icon
 * @param {string} title - heading text
 * @param {string} bodyHtml - HTML body content
 * @param {string} titleColor - CSS colour for the title
 * @param {boolean} showRemember - show "Don't show again" checkbox
 * @param {Function} [onOk] - callback when OK is clicked (after closing)
 */
function _showScaleFeedback(icon, title, bodyHtml, titleColor, showRemember, onOk) {
  document.getElementById("scale-feedback-icon").textContent = icon;
  var titleEl = document.getElementById("scale-feedback-title");
  titleEl.textContent = title;
  titleEl.style.color = titleColor || "var(--text)";
  document.getElementById("scale-feedback-body").innerHTML = bodyHtml;

  var rememberWrap = document.getElementById("scale-feedback-remember-wrap");
  var rememberCheck = document.getElementById("scale-feedback-remember");
  rememberWrap.style.display = showRemember ? "flex" : "none";
  rememberCheck.checked = false;

  _scaleFeedbackCallback = onOk || null;

  document.getElementById("scale-feedback-backdrop").classList.add("visible");
  document.getElementById("scale-feedback-panel").classList.add("visible");
}

function closeScaleFeedback() {
  document.getElementById("scale-feedback-backdrop").classList.remove("visible");
  document.getElementById("scale-feedback-panel").classList.remove("visible");

  // Save "don't show again" preference if checked
  var rememberCheck = document.getElementById("scale-feedback-remember");
  if (rememberCheck.checked) {
    try {
      localStorage.setItem("pp_skip_calibrate_hint", "1");
    } catch (e) {
      /* ignore */
    }
  }

  // Fire callback (e.g., enter calibration mode)
  if (_scaleFeedbackCallback) {
    var cb = _scaleFeedbackCallback;
    _scaleFeedbackCallback = null;
    cb();
  }
}

function setScaleSystem(system) {
  _scaleSystem = system;
  document.getElementById("scale-toggle-metric").classList.toggle("active", system === "metric");
  document.getElementById("scale-toggle-imperial").classList.toggle("active", system === "imperial");

  var cal = ScaleManager.getCalibration(_currentPage);
  _populateScaleDropdown(cal ? cal.ratio : null);
  _renderParamsPanel(); // its lengths follow the units
  _refreshMeasurements(); // and the plan windows' in the sidebar
}

/**
 * Infer metric vs imperial from detected ratio and label text.
 * Imperial labels contain " or ' characters (e.g., 3/16"=1'-0").
 * Imperial-only ratios: 12, 16, 32, 64, 96, 128, 192.
 * Metric-only ratios: 1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000.
 * Shared: 48 (both lists) — fall back to label text.
 */
function _inferScaleSystem(ratio, label) {
  // Label text is most reliable — imperial labels have inch/foot marks
  if (label && (/["']/.test(label) || /\/\d+"/.test(label))) return "imperial";

  // Imperial-only ratios (not in metric list)
  var imperialOnly = { 12: 1, 16: 1, 32: 1, 64: 1, 96: 1, 128: 1, 192: 1 };
  if (imperialOnly[ratio]) return "imperial";

  // Everything else is metric (including 48 without imperial label)
  return "metric";
}

function _populateScaleDropdown(preselect) {
  var sel = document.getElementById("scale-select");
  var scales = _scaleSystem === "metric" ? METRIC_SCALES : IMPERIAL_SCALES;
  sel.innerHTML = '<option value="">— Select scale —</option>';
  for (var i = 0; i < scales.length; i++) {
    var opt = document.createElement("option");
    opt.value = scales[i].ratio;
    opt.textContent = scales[i].label;
    if (preselect && scales[i].ratio === preselect) opt.selected = true;
    sel.appendChild(opt);
  }
}

/** Accept scale provisionally — enables area math immediately. */
function acceptScale() {
  var sel = document.getElementById("scale-select");
  var ratio = parseInt(sel.value, 10);
  if (!ratio) {
    setStatus("Please select a scale from the dropdown", "error");
    return;
  }
  ScaleManager.accept(_currentPage, ratio);
  ProjectStore.saveCalibration(_currentPage, ScaleManager.getCalibration(_currentPage));
  GridTool.invalidate(_currentPage);
  closeScalePanel();

  _updateSheetInfo(ProjectStore.getPage(_currentPage));
  _updateScaleLabel();
  _refreshMeasurements();
  Viewer.requestRedraw();

  setStatus("Scale 1:" + ratio + " accepted. You can now measure. Press C to verify with calibration.", "ready");

  // Show "Accepted but not Verified" feedback
  _showScaleFeedback(
    "\u2713", // checkmark icon
    "Scale Accepted (Provisional)",
    "Scale 1:" +
      ratio +
      " is set for this page. Area measurements will work, but for highest accuracy you can verify by calibrating against a known dimension.<br><br>Press <b>C</b> at any time to calibrate.",
    "var(--gold)", // gold title colour, the theme's
    false // no "don't show again" for accept
  );
}

/** Accept + immediately enter calibration mode for empirical verification. */
function verifyScale() {
  var sel = document.getElementById("scale-select");
  var ratio = parseInt(sel.value, 10);
  if (!ratio) {
    setStatus("Please select a scale from the dropdown", "error");
    return;
  }
  _pendingRatio = ratio;
  closeScalePanel();

  // Check if user has opted out of the calibration instruction
  var skipHint = false;
  try {
    skipHint = localStorage.getItem("pp_skip_calibrate_hint") === "1";
  } catch (e) {
    /* ignore */
  }

  if (skipHint) {
    // Go straight to calibration mode
    setTool("calibrate");
    setStatus("Click two endpoints of a known dimension to verify 1:" + ratio, "busy");
  } else {
    // Show instruction dialogue first
    _showScaleFeedback(
      "\u{1F4CF}", // ruler icon
      "Calibrate: Verify Scale",
      "Click any <b>two points</b> on the drawing where you know the real-world distance (e.g., a dimension line, a door width, a grid spacing).<br><br>You\u2019ll be asked to enter the distance after clicking both points.",
      "var(--accent-lit)", // green title
      true, // show "don't show again" checkbox
      function () {
        // Callback when OK is clicked
        setTool("calibrate");
        setStatus("Click two endpoints of a known dimension to verify 1:" + ratio, "busy");
      }
    );
  }
}

/* ── Overlay click handling ───────────────────────────── */

function _handleOverlayClick(e) {
  var pt = Viewer.eventToPdfCoords(e);
  var hitRadius = 10 / (Viewer.getZoom() * (150 / 72)); // ~10 screen pixels → PDF units

  // Grid bubbles are grabbed in any tool; the angled-line pick takes its clicks.
  var gridSnap = VectorSnap.findSnap(_currentPage, pt, 12 / (Viewer.getZoom() * (150 / 72)));
  if (GridTool.handleMouseDown(e, pt, gridSnap ? { x: gridSnap.x, y: gridSnap.y } : null)) return;

  // The Angled Gridline tool: two snapped points, a new grid line through them
  if (_currentTool === "gridangle") {
    _handleGridAngleClick(pt);
    return;
  }

  // The door tool on a run: the door's two clicks (its own nodes stay draggable)
  if (_currentTool === "door" && _handlePlanDoorClick(e, pt, hitRadius)) return;
  // The window tool on a floor's edge (a plan): the window's two jambs
  if (_currentTool === "window" && _handlePlanWindowClick(e, pt, hitRadius)) return;

  // Tools that own their click: don't hijack to edit an adjacent polygon.
  // Polyline so interior walls drawn up to a slab edge don't drag/insert
  // vertices on the slab. Ruler so a ruler endpoint landing inside a
  // polygon edge's hit zone plants the endpoint instead of mutating the
  // polygon. Calibrate for the same reason — a user who calibrates after
  // areas have been drawn (rare but real) shouldn't modify geometry.
  var skipsPolygonEdit =
    _currentTool === "polyline" ||
    _currentTool === "ruler" ||
    _currentTool === "calibrate" ||
    _currentTool === "stamp" ||
    _currentTool === "stair";

  // Priority 1: Click near an existing vertex — start drag
  // (the door tool leaves the runs alone: a door sits on them)
  var runsStill = { skipPolylines: _currentTool === "door" };
  var hit = PolygonTool.hitTestVertex(_currentPage, pt, hitRadius, runsStill);
  if (hit && !PolygonTool.isDrawing() && !skipsPolygonEdit) {
    PolygonTool.startDrag(_currentPage, hit.polyIdx, hit.vertIdx);
    Viewer.onOverlayMouseMove(_handleDragMove);
    _bindDragEnd();
    var wrap = document.getElementById("viewer-wrap");
    if (wrap) wrap.style.cursor = "move";
    return;
  }

  // Priority 2: Click near an edge.
  //  - If the polygon carries shrink-wrap candidates AND the edge is
  //    orthogonal AND the user is NOT holding Option/Alt, drag the whole
  //    edge perpendicular to itself; release snaps to the nearest wall-
  //    candidate detent (C7b).
  //  - Option/Alt-click is the explicit opt-out: falls through to the
  //    legacy insert-vertex path. Needed when the user wants to capture
  //    a jog in the wall rather than nudge the whole edge. C7c will
  //    surface this via an ArchiCad-style popup instead of a modifier.
  //  - Non-orthogonal edges and hand-drawn polygons always use the
  //    insert-vertex path.
  var edgeHit = PolygonTool.hitTestEdge(_currentPage, pt, hitRadius, runsStill);
  if (edgeHit && !PolygonTool.isDrawing() && !skipsPolygonEdit) {
    var polysForEdge = PolygonTool.getPolygons(_currentPage);
    var edgePoly = polysForEdge[edgeHit.polyIdx];
    var orient = PolygonTool.edgeOrientation(edgePoly, edgeHit.edgeIdx);
    var hasCandidates = !!(edgePoly && edgePoly._shrinkCandidates);
    if (orient && hasCandidates && !e.altKey) {
      if (PolygonTool.startEdgeDrag(_currentPage, edgeHit.polyIdx, edgeHit.edgeIdx)) {
        Viewer.onOverlayMouseMove(_handleDragMove);
        _bindDragEnd();
        Viewer.requestRedraw();
        var wrap3 = document.getElementById("viewer-wrap");
        if (wrap3) wrap3.style.cursor = orient === "horizontal" ? "ns-resize" : "ew-resize";
        return;
      }
    }
    var newIdx = PolygonTool.insertVertex(_currentPage, edgeHit.polyIdx, edgeHit.edgeIdx, edgeHit.point);
    if (newIdx >= 0) {
      PolygonTool.startDrag(_currentPage, edgeHit.polyIdx, newIdx);
      Viewer.onOverlayMouseMove(_handleDragMove);
      _bindDragEnd();
      Viewer.requestRedraw();
      var wrap2 = document.getElementById("viewer-wrap");
      if (wrap2) wrap2.style.cursor = "move";
      return;
    }
  }

  // Snap to drawing geometry (endpoints and lines); a polyline's vertex is
  // placed on the walls' own rules (js/wall-snap.mjs)
  var rawPt = pt;
  var snapRadius = 12 / (Viewer.getZoom() * (150 / 72));
  if (_currentTool === "polyline") {
    var ws = _wallSnap(pt, e.shiftKey);
    pt = { x: ws.x, y: ws.y };
  } else {
    var snap = VectorSnap.findSnap(_currentPage, pt, snapRadius);
    if (snap) pt = { x: snap.x, y: snap.y };
  }

  if (_currentTool === "stamp") _handleStampClick(pt, rawPt);
  else if (_currentTool === "measure") _handleMeasureClick(pt);
  else if (_currentTool === "window") _handleWindowClick(pt);
  else if (_currentTool === "door") _handleDoorClick(pt);
  else if (_currentTool === "stair") _handleStairClick(pt);
  else if (_currentTool === "polyline") _handlePolylineClick(pt);
  else if (_currentTool === "calibrate") _handleCalibrateClick(pt);
  else if (_currentTool === "ruler") _handleRulerClick(pt);
}

function _handleDragMove(e) {
  var pt = Viewer.eventToPdfCoords(e);

  if (PolygonTool.isEdgeDragging()) {
    // Edge drag has no vector-snap overlay — it follows the pointer
    // freely and snaps to wall-candidate detents on release only.
    PolygonTool.moveEdgeDrag(pt);
    Viewer.requestRedraw();
    return;
  }

  if (!PolygonTool.isDragging()) return;
  // Snap during vertex drag
  var snapRadius = 12 / (Viewer.getZoom() * (150 / 72));
  var snap = VectorSnap.findSnap(_currentPage, pt, snapRadius);
  // a door's node stays on its run, on the quantum: pulling it stretches the door
  var dt = PolygonTool.dragTarget();
  if (dt && dt.poly && dt.poly.type === "plan_window") {
    var hostFloor = floorRings(PolygonTool.getPolygons(_currentPage)).filter(function (r) {
      return dt.poly.win && r.id === dt.poly.win.host;
    })[0];
    PolygonTool.moveDrag(
      dragNode(dt.poly, dt.vertIdx, snap || pt, hostFloor ? hostFloor.vertices : null, _doorLattice())
    );
    _snapTarget = null;
    Viewer.requestRedraw();
    return;
  }
  if (dt && dt.poly && dt.poly.type === "plan_door") {
    var hostRun = _doorRuns().filter(function (r) {
      return dt.poly.door && r.id === dt.poly.door.host;
    })[0];
    PolygonTool.moveDrag(dragNode(dt.poly, dt.vertIdx, snap || pt, hostRun ? hostRun.vertices : null, _doorLattice()));
    _snapTarget = null;
    Viewer.requestRedraw();
    return;
  }
  _snapTarget = snap;
  if (snap) pt = { x: snap.x, y: snap.y };
  PolygonTool.moveDrag(pt);
  Viewer.requestRedraw();
}

function _bindDragEnd() {
  function onUp() {
    window.removeEventListener("mouseup", onUp);
    var wrap = document.getElementById("viewer-wrap");
    var cursorMap = {
      measure: "crosshair",
      window: "crosshair",
      calibrate: "crosshair",
      ruler: "crosshair",
      gridangle: "crosshair",
      stair: "crosshair",
      stamp: "copy",
      navigate: "default"
    };

    if (PolygonTool.isEdgeDragging()) {
      var snap = PolygonTool.endEdgeDrag();
      setStatus(snap.snapped ? "Edge snapped to wall candidate." : "Edge moved.", "ready");
      _snapTarget = null;
      Viewer.onOverlayMouseMove(_handleOverlayMouseMove);
      if (wrap) wrap.style.cursor = cursorMap[_currentTool] || "default";
      _refreshMeasurements();
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      Viewer.requestRedraw();
      return;
    }

    if (PolygonTool.isDragging()) {
      var mergeRadius = 10 / (Viewer.getZoom() * (150 / 72));
      var merged = PolygonTool.endDrag(mergeRadius);
      if (merged) setStatus("Vertices merged", "ready");
      _snapTarget = null; // clear snap indicator
      Viewer.onOverlayMouseMove(_handleOverlayMouseMove);
      if (wrap) wrap.style.cursor = cursorMap[_currentTool] || "default";
      // Update measurements and save
      _refreshMeasurements();
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      Viewer.requestRedraw();
    }
  }
  window.addEventListener("mouseup", onUp);
}

function setMeasureMethod(method) {
  _measureMethod = method;
  _rectStart = null; // reset any in-progress rectangle
  document.getElementById("measure-method").value = method;
}

function setWindowMode(mode) {
  _windowMode = mode;
  var sel = document.getElementById("window-mode"); // removed 2026-11-25: openings always net
  if (sel) sel.value = mode;
}

/* ── Phase 4b.1 — Component tag + assembly preset ────── */

// Options per tool: the component taxonomy. Tags drive which dimensions a
// polygon feeds via js/shared/polygon-map.mjs (OBJECTIVE's Trust reads them).
var COMPONENT_OPTIONS = {
  measure: [
    { value: "", label: "(no tag)" },
    // Elevation sheets — surface-area tags
    { value: "wall_exterior", label: "Wall — exterior (elevation)" },
    { value: "wall_party", label: "Wall — party / demising (elevation)" },
    // Andy 2026-12-11 (docs/workplans/TAKEOFF-PROJECTED-HOSTS.md Phase 1c): drawn loosely round one view, it says
    // the view's facing, Preset and which openings are its own; the plan's faces are the wall. No area of its own.
    { value: "elevation_view", label: "View frame (elevation)" },
    // Plan sheets — area tags
    { value: "slab_foundation", label: "Slab — foundation (plan)" },
    { value: "slab_above_grade", label: "Slab — above-grade (plan)" },
    { value: "exterior_perimeter", label: "Exterior perimeter (plan)" },
    { value: "pad_pier", label: "Pad / pier (plan)" },
    { value: "roof_plan", label: "Roof — plan area" },
    { value: "roof_cavity", label: "Roof cavity insulation (plan)" },
    // Andy 2026-12-08: the eave is taken from the gable a user traces on the
    // elevation that shows it (its facing set): the eaves are the faces square to it
    { value: "roof_gable", label: "Roof — gable end (elevation)" },
    // Informational: mapped to no dimension
    { value: "footprint", label: "Building footprint (reference)" },
    { value: "site_area", label: "Site area (reference)" },
    { value: "building_envelope", label: "Building envelope (reference)" }
  ],
  polyline: [
    { value: "", label: "(no tag)" },
    { value: "wall_interior", label: "Wall — interior" },
    { value: "footing_interior", label: "Footing — interior" }
  ]
};

// Component tags where an assembly preset is meaningful — wall assemblies
// carry cladding + insulation + framing mixes that the polygon's consumers
// read. Slabs, roofs, and footings take their material spec from the
// consumer, not from the polygon.
var ASSEMBLY_COMPONENTS = {
  wall_exterior: true,
  elevation_view: true,
  wall_party: true,
  wall_interior: true,
  exterior_perimeter: true
};

// Geometry parameters — scalars that lift polygon measurements into
// dimensions (wall height × perimeter → area, etc.). OBJECTIVE's Trust
// reads these param_* names (js/objective/pdf-bridge-import.mjs). Stored on
// the project's params in IndexedDB.
var GEOMETRY_PARAMS = [
  { id: "param_basement_height_m", label: "Basement Height", unit: "m", step: 0.01, length: true },
  // Andy 2026-12-04: a slab on grade's frost walls, slab to footing. In the
  // building description (ABCD models the soil), never in OBJECTIVE's d_94.
  { id: "param_frost_wall_depth_m", label: "Frost Wall Depth", unit: "m", step: 0.01, length: true },
  // Andy 2026-12-08: rise:run as ABCD's protractor takes it (X:12 on the half-step,
  // kept as rise2), degrees a read-only readout; replaced param_roof_pitch_deg
  { id: "param_roof_rise2", label: "Roof Pitch", kind: "pitch", tip: PITCH_TIP },
  // Andy 2026-12-08: "16\" on any pitch is the extension that projects 16\" from
  // the wall face below the roof": a horizontal length, typed
  {
    id: "param_roof_overhang_m",
    label: "Overhang Width",
    unit: "m",
    step: 0.01,
    length: true,
    tip: 'Typed, a horizontal length from the wall\'s outside face, whatever the pitch (16" on any pitch projects 16")'
  },
  // Andy 2026-12-09: a flat roof's parapet, written as [roof] parapet (ABCD builds it on one ring
  // under a flat roof, outside the envelope: no cell, no take-off area)
  {
    id: "param_parapet_height_m",
    label: "Parapet Height",
    unit: "m",
    step: 0.01,
    length: true,
    tip: "A flat roof's parapet: the top storey's walls continued above the roof, from the roof's level to the parapet's top (Christin: 670 mm, detail 4/A408). Written under a flat roof on one ring; outside the envelope, so no cell and no take-off area"
  },
  // Andy 2026-12-07: the drawing's north arrow, its angle clockwise from the
  // sheet's up (Christin 45: the sheet's up is NorthWest). OBJECTIVE's import
  // turns each facing by it; the building description stays square to the sheet.
  // Andy 2026-12-08: shown as CAD measures an angle, counter-clockwise from the
  // sheet's right, so the default reads 90 (north up the sheet); kept as before
  // (clockwise from the sheet's up) for OBJECTIVE's import: kept = 90 - shown
  {
    id: "param_north_arrow_deg",
    label: "North Arrow",
    kind: "north",
    tip: "The north arrow as drawn, counter-clockwise from the sheet's right, as CAD measures it: 90\u00b0 is north straight up the sheet (the default), 45\u00b0 up and to the right"
  },
  // Andy 2026-12-19: a drawn stair's width where its own row says none (the Stair tool's 915 mm at the least)
  {
    id: "param_stair_width_m",
    label: "Stair Width",
    unit: "m",
    step: 0.005,
    length: true,
    tip: 'The width of a stair drawn with the Stair tool, where its own row in Stairs says none: 0.915 m (36") at the least, and the width with none said. Each landing is a square this wide'
  },
  { id: "param_footing_height_m", label: "Footing Height", unit: "m", step: 0.01, length: true },
  { id: "param_footing_width_m", label: "Footing Width", unit: "m", step: 0.01, length: true }
];

// The Storeys block (Andy 2026-12-08): ABCD's Settings > Project > XYZ
// Structural Grid & Storeys, in its order, so the description carries them and
// ABCD's import writes those fields. Floor-to-floor IS the Wall Height
// (param_wall_height_m: OBJECTIVE's, and the description's storey_height).
var STOREY_PARAMS = [
  { id: "param_ground_floor", label: "Ground Floor", kind: "numbering", tip: "The ground storey's number: 0 or 1" },
  {
    id: "param_storeys_above",
    label: "Above Grade Storeys",
    kind: "count",
    min: 1,
    max: 60, // Andy 2026-12-08: "We don't expect to need more than 60 stories"
    tip: "The ground storey up to the roof, the roof's level counted, as ABCD counts them: 8 storeys under a roof are 9"
  },
  {
    id: "param_storeys_below",
    label: "Below Grade Storeys",
    kind: "count",
    min: 0,
    max: 6, // Andy 2026-12-08: "Not more than 6 below grade stories"
    tip: "The storeys under the ground storey"
  },
  {
    id: "param_datum_asl_m",
    label: "Datum ASL",
    kind: "length",
    tip: "Level 0's finished floor above sea level"
  },
  {
    id: "param_wall_height_m",
    label: "Floor-to-floor",
    kind: "length",
    tip: "A storey's height, finished floor to finished floor (OBJECTIVE's wall height)"
  },
  {
    id: "param_ground_level_m",
    label: "Ground Level",
    kind: "length",
    tip: "The ground storey's level above the project's zero: the description's datum"
  },
  {
    id: "param_average_grade_m",
    label: "Average Grade BFF",
    kind: "grade",
    tip: "Tick, then the average grade below the ground storey's finished floor (BFF), positive down"
  },
  {
    id: "param_atypical",
    // Andy 2026-12-08: "phrase it like a question"
    label: "Any atypical floors?",
    kind: "atypical",
    tip: "List each storey whose height is not Floor-to-floor as storey: height, by its number: 3: 4.2, 7: 3.6 (metres) or 3: 13'-9\", 7: 12' (imperial)"
  }
];

// The panel's units (Andy 2026-12-08: "a metric/imperial units toggle"): the
// project's choice (param_units), else the sheet's units as the description
// reads them, else the app's toggle. Lengths are kept in metres.
function _panelImperial() {
  var u = ProjectStore.getParam("param_units");
  if (u === "imperial" || u === "metric") return u === "imperial";
  var pu = _currentPage ? _pageUnits(_currentPage) : null;
  return pu ? pu.imperial : _scaleSystem === "imperial";
}

/** A length typed in the panel → metres, or NaN; "" → null. */
function _parseLength(text, imperial) {
  var t = String(text == null ? "" : text).trim();
  if (!t) return null;
  if (imperial) {
    if (/['"]/.test(t)) {
      var r = parseLevels(t, true);
      return r.error || r.levels.length !== 1 ? NaN : r.levels[0];
    }
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) * 0.3048 : NaN; // a bare number: feet
  }
  var mm = t.match(/^(-?[\d\s]+(?:\.\d+)?)\s*mm$/i);
  if (mm) return Number(mm[1].replace(/\s+/g, "")) / 1000;
  var m = t.match(/^(-?\d+(?:\.\d+)?)\s*m?$/i);
  return m ? Number(m[1]) : NaN; // a bare number: metres, as the panel always took it
}

function _sayLength(m, imperial) {
  if (m == null || m === "" || !isFinite(Number(m))) return "";
  return imperial ? sayLevels([Number(m)], true) : String(Number(Number(m).toFixed(4)));
}

/** "3: 4.2, 7: 3.6" → { "3": 4.2, "7": 3.6 } metres, or { error }. */
function _parseAtypical(text, imperial) {
  var out = {};
  var parts = String(text || "")
    .split(/[,;]/)
    .map(function (x) {
      return x.trim();
    })
    .filter(Boolean);
  for (var i = 0; i < parts.length; i++) {
    var m = parts[i].match(/^(-?\d+)\s*[:=]\s*(.+)$/);
    var h = m ? _parseLength(m[2], imperial) : NaN;
    if (!m || !(h > 0)) return { error: "“" + parts[i] + "”: say a storey's number and its height, 3: 4.2" };
    out[m[1]] = h;
  }
  return { atypical: out };
}

function _sayAtypical(obj, imperial) {
  return Object.keys(obj || {})
    .sort(function (a, b) {
      return a - b;
    })
    .map(function (k) {
      return k + ": " + _sayLength(obj[k], imperial);
    })
    .join(", ");
}

// The grid the description writes: the lowest floor sheet's, else the first page's (read-only)
function _gridSaid() {
  var pages = ProjectStore.getProject().pages || [];
  var withGrid = pages.filter(function (p) {
    return p.grid && p.grid.lines && p.grid.lines.length;
  });
  if (!withGrid.length) return "none drawn";
  var g = withGrid[0];
  var sq = g.grid.lines.filter(function (l) {
    return !l.dir;
  });
  var cols = sq.filter(function (l) {
    return l.fam === "num";
  }).length;
  var rows = sq.length - cols;
  var ang = g.grid.lines.length - sq.length;
  return (
    cols + " \u00d7 " + rows + (ang ? " + " + ang + " angled" : "") + " (" + (g.sheetId || "page " + g.pageNum) + ")"
  );
}

// Render the Project Data panel in the sidebar. Values persist via
// ProjectStore.setParam → project.params → IndexedDB (where OBJECTIVE's
// Trust reads them).
/* ── The OBC Part: the OBC Matrix's Part menu, mirrored (Andy 2026-12-09) ──
 * One Part in this browser for both apps (OBC_Current_Part, as the matrix and
 * V3 keep it), copied into the project (param_obc_part) so its description
 * carries it: a stair hole's regime by default (regimeOfPart). A project
 * opened with its own Part sets the browser's; a project without one takes
 * the browser's; a change in the matrix's tab reaches this one. */
var OBC_PART_KEY = "OBC_Current_Part";
var OBC_PART_SHORT = { 2: "Part 2", 3: "Part 3", 9: "Part 9", 10: "Part 10", 11: "Part 11" };
function _showObcPart() {
  var p = ProjectStore.getParam("param_obc_part");
  var btn = document.getElementById("to-menu-part");
  if (btn) btn.textContent = OBC_PART_SHORT[p] || "Part";
  document.querySelectorAll("[data-part]").forEach(function (item) {
    item.classList.toggle("active", parseInt(item.getAttribute("data-part"), 10) === p);
  });
}
function setObcPart(n, fromBrowser) {
  n = parseInt(n, 10);
  if (!OBC_PART_SHORT[n]) return;
  ProjectStore.setParam("param_obc_part", n);
  if (!fromBrowser) {
    try {
      localStorage.setItem(OBC_PART_KEY, String(n));
    } catch {
      /* private mode: the project still keeps it */
    }
  }
  _showObcPart();
  _refreshMeasurements();
  Viewer.requestRedraw();
  var r = regimeOfPart(n);
  setStatus(
    OBC_PART_SHORT[n] + (r ? ": stair holes are " + r + " unless set" : ": stair holes say their own regime"),
    "ready"
  );
}
function _syncObcPart() {
  var p = ProjectStore.getParam("param_obc_part");
  var b = parseInt(localStorage.getItem(OBC_PART_KEY), 10);
  if (OBC_PART_SHORT[p]) {
    if (b !== p) localStorage.setItem(OBC_PART_KEY, String(p));
  } else if (OBC_PART_SHORT[b]) ProjectStore.setParam("param_obc_part", b);
  _showObcPart();
}
function _wireObcPart() {
  document.querySelectorAll("[data-part]").forEach(function (item) {
    item.addEventListener("click", function () {
      setObcPart(item.getAttribute("data-part"));
    });
  });
  window.addEventListener("storage", function (e) {
    if (e.key === OBC_PART_KEY && OBC_PART_SHORT[parseInt(e.newValue, 10)]) setObcPart(e.newValue, true);
  });
}

// Project Data (Andy 2026-12-09): the panel folds under its header, as OBJECTIVE's
// section cards do (.bw-asm-toggle), so the sheets keep the sidebar; kept in this
// browser. What the panel feeds, once a hint under the header, is its tooltip.
var PROJECT_DATA_KEY = "takeoffProjectDataOpen";
var PROJECT_DATA_TIP =
  "The project's storeys and building dimensions. OBJECTIVE takes them on import (perimeters \u2192 areas, areas \u2192 volumes); the storeys go to ABCD in the building description.";

function _projectDataIsOpen() {
  try {
    return localStorage.getItem(PROJECT_DATA_KEY) !== "0";
  } catch {
    return true;
  }
}

function _setProjectDataOpen(open) {
  try {
    localStorage.setItem(PROJECT_DATA_KEY, open ? "1" : "0");
  } catch {
    /* private mode: open for this page only */
  }
  _renderParamsPanel();
}

// Open Project Data at a field (a refusal that names it: the Stair tool's Floor-to-floor).
function _openProjectData(paramId) {
  if (!_projectDataIsOpen()) _setProjectDataOpen(true);
  // after the click that asked: the canvas takes the focus back on its own click
  setTimeout(function () {
    var f = document.getElementById("pdf-param-" + paramId);
    if (f) {
      f.scrollIntoView({ block: "nearest" });
      f.focus();
    }
  }, 0);
}

function _renderParamsPanel() {
  _syncObcPart();
  if (!els.paramsPanel) return;
  var imp = _panelImperial();
  var lu = imp ? "ft" : "m";
  var open = _projectDataIsOpen();
  var html =
    '<div class="pdf-params-header pdf-params-header-row" title="' +
    _esc(PROJECT_DATA_TIP) +
    '"><button type="button" class="bw-asm-toggle pdf-params-fold" aria-expanded="' +
    open +
    '" aria-label="Fold Project Data"><svg class="ob-icon" aria-hidden="true"><use href="graphics/icons.svg#lucide-chevron-right"></use></svg></button>' +
    '<span class="pdf-params-title">Project Data</span>' +
    '<span class="pdf-params-units" role="group" aria-label="Units">' +
    '<button type="button" data-units="metric" class="' +
    (imp ? "" : "active") +
    '" title="Lengths in metres">Metric</button>' +
    '<button type="button" data-units="imperial" class="' +
    (imp ? "active" : "") +
    '" title="Lengths in feet and inches">Imperial</button></span></div>';
  html += '<div class="pdf-params-body"' + (open ? "" : " hidden") + ">";
  html += '<div class="pdf-params-sub">Storeys</div><div class="pdf-params-rows">';
  STOREY_PARAMS.forEach(function (p) {
    var v = ProjectStore.getParam(p.id);
    var input;
    var unit = "";
    var id = "pdf-param-" + p.id;
    if (p.kind === "numbering") {
      var gf = String(v == null ? "" : v);
      input =
        '<select class="pdf-params-input pdf-params-short" id="' +
        id +
        '" data-param-key="' +
        p.id +
        '" data-kind="numbering"><option value=""' +
        (gf === "" ? " selected" : "") +
        "></option>" +
        ["0", "1"]
          .map(function (o) {
            return '<option value="' + o + '"' + (gf === o ? " selected" : "") + ">" + o + "</option>";
          })
          .join("") +
        "</select>";
    } else if (p.kind === "count") {
      // a dropdown with its limits (Andy 2026-12-08); a count kept past them still shows
      var cn = v == null || v === "" ? "" : String(v);
      var opts = [""];
      for (var c = p.min; c <= p.max; c++) opts.push(String(c));
      if (cn !== "" && opts.indexOf(cn) < 0) opts.push(cn);
      input =
        '<select class="pdf-params-input pdf-params-short" id="' +
        id +
        '" data-param-key="' +
        p.id +
        '" data-kind="count">' +
        opts
          .map(function (o) {
            return '<option value="' + o + '"' + (o === cn ? " selected" : "") + ">" + o + "</option>";
          })
          .join("") +
        "</select>";
    } else if (p.kind === "atypical") {
      input =
        '<input class="pdf-params-input pdf-params-wide" id="' +
        id +
        '" type="text" placeholder="3: ' +
        (imp ? "13'-9\", 7: 12'" : "4.2, 7: 3.6") +
        '" value="' +
        _esc(_sayAtypical(v, imp)) +
        '" data-param-key="' +
        p.id +
        '" data-kind="atypical" />';
    } else {
      input =
        '<input class="pdf-params-input" id="' +
        id +
        '" type="text" value="' +
        _esc(_sayLength(v, imp)) +
        '" data-param-key="' +
        p.id +
        '" data-kind="length" />';
      unit = lu;
    }
    var tick = "";
    if (p.kind === "grade") {
      // the tick beside its label, so the input stands in the column with the others
      var on = !!ProjectStore.getParam("param_average_grade_on");
      tick =
        '<input type="checkbox" class="pdf-params-tick" title="Average Grade, ticked"' + (on ? " checked" : "") + " />";
      if (!on) input = input.replace('class="pdf-params-input"', 'class="pdf-params-input" disabled');
    }
    html +=
      '<div class="pdf-params-row' +
      (p.kind === "atypical" ? " pdf-params-row-wide" : "") +
      '" title="' +
      _esc(p.tip) +
      '"><span class="pdf-params-label">' +
      tick +
      '<label for="' +
      id +
      '">' +
      p.label +
      "</label></span>" +
      input +
      '<span class="pdf-params-unit">' +
      unit +
      "</span></div>";
  });
  html +=
    '<div class="pdf-params-row pdf-params-row-said" title="The grid the description writes: drawn with the grid tool"><span class="pdf-params-label">Grid</span><span class="pdf-params-said">' +
    _esc(_gridSaid()) +
    "</span><span></span></div>";
  html += '</div><div class="pdf-params-sub">Building</div><div class="pdf-params-rows">';
  for (var i = 0; i < GEOMETRY_PARAMS.length; i++) {
    var p = GEOMETRY_PARAMS[i];
    var current = ProjectStore.getParam(p.id);
    var val = current != null ? current : "";
    var len = p.length;
    if (p.kind === "pitch") {
      html += _pitchRow(p);
      continue;
    }
    if (p.kind === "north") {
      html += _northRow(p);
      continue;
    }
    html +=
      '<div class="pdf-params-row"' +
      (p.tip ? ' title="' + _esc(p.tip) + '"' : "") +
      ">" +
      '<label class="pdf-params-label" for="pdf-param-' +
      p.id +
      '">' +
      p.label +
      "</label>" +
      '<input class="pdf-params-input' +
      (len ? "" : " pdf-params-short") +
      '" id="pdf-param-' +
      p.id +
      '" type="' +
      (len ? "text" : "number") +
      '" step="' +
      p.step +
      (p.id === "param_stair_width_m" ? '" placeholder="' + _esc(_sayLength(STAIR_WIDTH_MIN / 1000, imp)) : "") +
      '" value="' +
      _esc(len ? _sayLength(val, imp) : val) +
      '" data-param-key="' +
      p.id +
      '" data-kind="' +
      (len ? "length" : "plain") +
      '" />' +
      '<span class="pdf-params-unit">' +
      (len ? lu : p.unit) +
      "</span>" +
      "</div>";
  }
  html += "</div>" + _scheduleBlock(imp) + "</div>";
  els.paramsPanel.innerHTML = html;
  _wireSchedule();

  els.paramsPanel.querySelector(".pdf-params-header").addEventListener("click", function (e) {
    if (e.target.closest(".pdf-params-units")) return;
    _setProjectDataOpen(!_projectDataIsOpen());
  });

  els.paramsPanel.querySelectorAll(".pdf-params-units button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      ProjectStore.setParam("param_units", this.dataset.units);
      _renderParamsPanel();
      _refreshMeasurements(); // the plan windows' lengths follow the units
    });
  });
  var tick = els.paramsPanel.querySelector(".pdf-params-tick");
  if (tick)
    tick.addEventListener("change", function () {
      ProjectStore.setParam("param_average_grade_on", this.checked ? true : null);
      _renderParamsPanel();
    });
  var inputs = els.paramsPanel.querySelectorAll(".pdf-params-input");
  for (var j = 0; j < inputs.length; j++) {
    inputs[j].addEventListener("change", function () {
      var key = this.dataset.paramKey;
      var kind = this.dataset.kind;
      var v = this.value;
      if (kind === "length") {
        var m = _parseLength(v, _panelImperial());
        if (m !== null && !isFinite(m)) {
          setStatus(
            "“" +
              v +
              "” is not a length: " +
              (_panelImperial() ? "say 9'-1 1/2\" or 9 (feet)" : "say 3.2 (m) or 3200 mm"),
            "error"
          );
          this.classList.add("pdf-params-bad");
          return;
        }
        this.classList.remove("pdf-params-bad");
        if (key === "param_stair_width_m") {
          // a drawn stair is 915 mm wide at the least: a narrower width said is kept as that least
          var least = STAIR_WIDTH_MIN / 1000;
          if (m !== null && m < least) {
            setStatus(
              "A stair drawn here is " + STAIR_WIDTH_MIN + " mm wide at the least: Stair Width set to that",
              "busy"
            );
            m = least;
          } else setStatus(m === null ? "Stair Width cleared: " + STAIR_WIDTH_MIN + " mm" : "Stair Width set", "ready");
          ProjectStore.setParam(key, m);
          this.value = _sayLength(m, _panelImperial());
          _refreshMeasurements();
          Viewer.requestRedraw();
          return;
        }
        ProjectStore.setParam(key, m);
        this.value = _sayLength(m, _panelImperial());
        return;
      }
      if (kind === "atypical") {
        var a = _parseAtypical(v, _panelImperial());
        if (a.error) {
          setStatus(a.error, "error");
          this.classList.add("pdf-params-bad");
          return;
        }
        this.classList.remove("pdf-params-bad");
        ProjectStore.setParam(key, Object.keys(a.atypical).length ? a.atypical : null);
        this.value = _sayAtypical(a.atypical, _panelImperial());
        return;
      }
      if (kind === "north") {
        var nd = Number(v);
        if (v.trim() === "" || !isFinite(nd)) {
          ProjectStore.setParam(key, null);
          _renderParamsPanel();
          return;
        }
        var kept = _angle180(90 - nd);
        ProjectStore.setParam(key, kept === 0 ? null : kept);
        _renderParamsPanel();
        return;
      }
      if (kind === "pitch") {
        var r2 = parsePitch2(v);
        if (v.trim() !== "" && (r2 === null || r2 < 0)) {
          setStatus(
            "\u201c" +
              v +
              "\u201d " +
              (r2 !== null
                ? "is an inverted pitch: a roof here rises from its eaves"
                : "is not a pitch ABCD takes: the rise in 12 on the half-step (4, 6.5), at most 48"),
            "error"
          );
          this.classList.add("pdf-params-bad");
          return;
        }
        ProjectStore.setParam(key, v.trim() === "" ? null : r2);
        ProjectStore.setParam("param_roof_pitch_deg", null);
        setStatus(
          r2 === null
            ? "Roof Pitch cleared"
            : "Roof Pitch " + pitchLabel(r2) + " (" + pitchDegrees(r2).toFixed(1) + "°)",
          "ready"
        );
        _renderParamsPanel();
        return;
      }
      if (kind === "count" || kind === "numbering") {
        ProjectStore.setParam(key, v === "" ? null : Math.max(0, Math.round(Number(v))));
        return;
      }
      ProjectStore.setParam(key, v);
    });
    // a stair takes its storey's height: the holes on the sheet are fitted again
    inputs[j].addEventListener("change", function () {
      _refreshMeasurements();
      Viewer.requestRedraw();
    });
  }
}

/* ── The window schedule (TAKEOFF-PROJECTED-HOSTS Phase 2b) ── */

// Typed from the architect's schedule: one row per tag, its width, height and sill in the panel's units (metric:
// mm, a decimal is metres; imperial: its marks). A window placed on a plan takes its row by tag; a tag on the plans
// that the schedule lacks is listed under it, red.
var SCHEDULE_KEYS = ["tag", "width_m", "height_m", "sill_m"];

function _sayScheduleLength(m, imp) {
  if (m == null) return "";
  return imp ? sayLevels([m], true) : String(Math.round(m * 1000));
}

/** A length in Project Data's units, with its unit: 1524 mm, or 5'-0". The plan windows' one source. */
function _sayPanelLength(m) {
  var imp = _panelImperial();
  return imp ? sayLevels([m], true) : Math.round(m * 1000) + " mm";
}

function _planWindowsAll() {
  var out = [];
  (ProjectStore.getProject().pages || []).forEach(function (pg) {
    (pg.polygons || []).forEach(function (p) {
      if (p.type === "plan_window") out.push({ tag: p.win && p.win.tag, page: pg });
    });
  });
  return out;
}

function _scheduleBlock(imp) {
  var rows = tidySchedule(ProjectStore.getWindowSchedule());
  var use = scheduleUse(rows, _planWindowsAll());
  var unit = imp ? "" : " (mm)";
  var html =
    '<div class="pdf-params-sub" title="The architect\'s window schedule, typed: a window placed on a plan takes its height and sill by its tag">Window schedule</div>';
  html +=
    '<table class="pdf-sched"><thead><tr><th>Tag</th><th>Width' +
    unit +
    "</th><th>Height" +
    unit +
    "</th><th>Sill" +
    unit +
    "</th><th></th></tr></thead><tbody>";
  rows.concat([null]).forEach(function (r, i) {
    var at = r ? String(i) : "new";
    var n = r && use.used[r.tag] ? use.used[r.tag] : 0;
    html += "<tr" + (r ? ' data-row="' + i + '" title="' + _esc(_scheduleRowTitle(n)) + '"' : "") + ">";
    SCHEDULE_KEYS.forEach(function (k) {
      var v = r ? (k === "tag" ? r.tag : _sayScheduleLength(r[k], imp)) : "";
      html +=
        '<td><input class="pdf-sched-input' +
        (k === "tag" ? " pdf-sched-tag" : "") +
        '" data-row="' +
        at +
        '" data-key="' +
        k +
        '" value="' +
        _esc(v) +
        '"' +
        (!r && k === "tag" ? ' placeholder="+ tag"' : "") +
        (!r && k !== "tag" ? " disabled" : "") +
        " /></td>";
    });
    html += r ? '<td class="del-cell pdf-sched-del" data-row="' + i + '" title="Delete">\u00D7</td>' : "<td></td>";
    html += "</tr>";
    if (r) html += _scheduleProductRow(r, i);
  });
  html += "</tbody></table>";
  var miss = _scheduleMissingSaid(use);
  html += '<div class="pdf-sched-missing"' + (miss ? "" : " hidden") + ">" + _esc(miss) + "</div>";
  return html;
}

// A row's Product and its Wall assembly (Andy 2026-12-12), two dropdowns side by side: a Product is one of the
// Opening Builder's windows; a curtain wall is no product but a wall assembly (Andy: "Curtain walls are not products
// in the window dialogue but are actual wall assemblies"), the Assembly Builder's glazed walls. A row has one or the
// other, or neither: picking one clears the other. One the libraries lack stays shown, said, never swapped.
var _scheduleLibsReady = false;
function _scheduleLibs() {
  return Promise.all([_loadOpeningLib(), _loadAssemblyLib()]).then(function () {
    if (_scheduleLibsReady) return;
    _scheduleLibsReady = true;
    if (els.paramsPanel && els.paramsPanel.querySelector(".pdf-sched-product"))
      _redrawKeepingFocus(els.paramsPanel, _renderParamsPanel);
  });
}
function _schedulePick(i, key, cur, none, items, lacks, title) {
  var ready = _scheduleLibsReady;
  var known = !cur;
  var html = '<option value="">' + (ready ? none : "loading\u2026") + "</option>";
  items.forEach(function (o) {
    if (o.id === cur) known = true;
    html +=
      '<option value="' + _escAttr(o.id) + '"' + (o.id === cur ? " selected" : "") + ">" + _esc(o.label) + "</option>";
  });
  if (!known)
    html += '<option value="' + _escAttr(cur) + '" selected>' + _esc(cur + (ready ? lacks : "")) + "</option>";
  return (
    '<select class="pdf-sched-product" data-row="' +
    i +
    '" data-key="' +
    key +
    '" title="' +
    _escAttr(title) +
    '">' +
    html +
    "</select>"
  );
}
function _scheduleProductRow(r, i) {
  if (!_scheduleLibsReady) _scheduleLibs();
  return (
    '<tr class="pdf-sched-prod-row"><td colspan="5"><div class="pdf-sched-picks">' +
    _schedulePick(
      i,
      "product",
      r.product,
      "Product: none",
      _openingLib || [],
      " (not in the Opening Builder's library)",
      "Its window product, one of the Opening Builder's: written on every window of its tag in the building description"
    ) +
    _schedulePick(
      i,
      "preset",
      r.preset,
      "Assembly: none",
      curtainWalls(_assemblyLib),
      " (not in the Assembly Builder's library)",
      "A curtain wall: no product but a wall assembly, one of the Assembly Builder's glazed walls; every window of its tag is written as a curtain wall"
    ) +
    "</div></td></tr>"
  );
}

/** A row's product or wall assembly, said: "EPAL | Fixed - Aluminium (punched)", "curtain wall, wall assembly …", or "". */
function _scheduleProductSaid(r) {
  if (r.preset) {
    var cw = curtainWalls(_assemblyLib).filter(function (a) {
      return a.id === r.preset;
    })[0];
    return "curtain wall, wall assembly " + (cw ? cw.label : r.preset);
  }
  return r.product ? _productLabel(r.product) : "";
}

function _scheduleRowTitle(n) {
  return n ? n + " window(s) on the plans" : "no window on the plans yet";
}

/** The tags on the plans the schedule lacks, said ("" when none). */
function _scheduleMissingSaid(use) {
  var miss = Object.keys(use.missing);
  if (!miss.length) return "";
  return (
    "On the plans, not in the schedule: " +
    miss
      .map(function (t) {
        return t + " (" + use.missing[t] + ")";
      })
      .join(", ")
  );
}

// The schedule's counts and its list of tags it lacks, updated in place (its inputs keep their focus).
function _refreshScheduleUse() {
  if (!els.paramsPanel) return;
  var line = els.paramsPanel.querySelector(".pdf-sched-missing");
  if (!line) return;
  var rows = tidySchedule(ProjectStore.getWindowSchedule());
  var use = scheduleUse(rows, _planWindowsAll());
  var miss = _scheduleMissingSaid(use);
  line.textContent = miss;
  line.hidden = !miss;
  els.paramsPanel.querySelectorAll(".pdf-sched tr[data-row]").forEach(function (tr) {
    var r = rows[Number(tr.dataset.row)];
    if (r) tr.title = _scheduleRowTitle(use.used[r.tag] || 0);
  });
}

/**
 * Redraw a panel after a change event without losing the cell Tab or Enter went to: the redraw waits for the focus
 * to move, then focuses the redrawn cell with the same data-* attributes (or `then`, a selector, when given).
 */
function _redrawKeepingFocus(panel, redraw, then) {
  setTimeout(function () {
    var a = document.activeElement;
    var sel = null;
    if (a && panel && panel.contains(a) && a !== panel) {
      sel = a.tagName.toLowerCase();
      for (var i = 0; i < a.attributes.length; i++) {
        var at = a.attributes[i];
        if (at.name.indexOf("data-") === 0) sel += "[" + at.name + '="' + window.CSS.escape(at.value) + '"]';
      }
      if (sel === a.tagName.toLowerCase()) sel = null; // nothing to find it by
    }
    redraw();
    var f = (then && panel.querySelector(then)) || (sel && panel.querySelector(sel));
    if (f && !f.disabled) f.focus();
  }, 0);
}

function _wireSchedule() {
  var put = function (rows, said, then) {
    ProjectStore.setWindowSchedule(tidySchedule(rows));
    _redrawKeepingFocus(
      els.paramsPanel,
      function () {
        _renderParamsPanel();
        _refreshMeasurements();
        Viewer.requestRedraw();
      },
      then
    );
    if (said) setStatus(said, "ready");
  };
  // a refused cell shows the stored value again: the status names what was refused
  var back = function (inp, rows) {
    var r = rows[Number(inp.dataset.row)];
    var k = inp.dataset.key;
    inp.value = !r ? "" : k === "tag" ? r.tag : _sayScheduleLength(r[k], _panelImperial());
  };
  els.paramsPanel.querySelectorAll(".pdf-sched-input").forEach(function (inp) {
    inp.addEventListener("change", function () {
      var rows = tidySchedule(ProjectStore.getWindowSchedule());
      var key = this.dataset.key;
      var at = this.dataset.row;
      var text = this.value.trim();
      if (key === "tag") {
        var tag = tidyTag(text);
        var dup = rows.some(function (r, i) {
          return r.tag === tag && String(i) !== at;
        });
        if (dup) {
          setStatus(tag + " is in the schedule already: one row per tag", "error");
          back(this, rows);
          return;
        }
        if (at === "new") {
          if (tag) rows.push({ tag: tag, width_m: null, height_m: null, sill_m: null, product: "", preset: "" });
          put(
            rows,
            tag ? tag + " added: type its width, height and sill" : null,
            tag ? ".pdf-sched-input[data-row='" + (rows.length - 1) + "'][data-key='width_m']" : null
          );
          return;
        }
        if (!tag) {
          setStatus("A row needs its tag: delete the row with its \u00D7", "error");
          back(this, rows);
          return;
        }
        rows[Number(at)].tag = tag;
        put(rows, "Tag " + tag);
        return;
      }
      var imp = _panelImperial();
      var m = null;
      if (text) {
        var parsed = parseLevels(text, imp);
        m = parsed.error || parsed.levels.length !== 1 ? NaN : parsed.levels[0];
        var what = key === "width_m" ? "width" : key === "height_m" ? "height" : "sill";
        if (!isFinite(m) || (key === "sill_m" ? m < 0 : m <= 0)) {
          setStatus(
            "\u201c" +
              text +
              "\u201d is not a " +
              what +
              ": " +
              (imp ? "say 5'-6\" (its marks)" : "say 1676 (mm) or 1.676 (m)"),
            "error"
          );
          back(this, rows);
          return;
        }
      }
      rows[Number(at)][key] = m;
      put(rows, null);
    });
  });
  els.paramsPanel.querySelectorAll(".pdf-sched-product").forEach(function (sel) {
    sel.addEventListener("change", function () {
      var rows = tidySchedule(ProjectStore.getWindowSchedule());
      var r = rows[Number(this.dataset.row)];
      if (!r) return;
      // a product or a wall assembly: picking one clears the other
      r.product = this.dataset.key === "product" ? this.value : "";
      r.preset = this.dataset.key === "preset" ? this.value : "";
      put(rows, r.tag + ": " + (_scheduleProductSaid(r) || "no product, no wall assembly"));
    });
  });
  els.paramsPanel.querySelectorAll(".pdf-sched-del").forEach(function (td) {
    td.addEventListener("click", function () {
      var rows = tidySchedule(ProjectStore.getWindowSchedule());
      var gone = rows.splice(Number(this.dataset.row), 1)[0];
      put(rows, gone ? gone.tag + " deleted from the schedule" : null);
    });
  });
}

// Roof Pitch's row: rise:run typed as ABCD's protractor takes it, its angle a
// read-only readout beside it. An old project's degrees are not converted: the
// field asks for its rise (Andy 2026-12-08: "fallbacks quietly mask error").
function _pitchRow(p) {
  var pt = pitchOf({
    param_roof_rise2: ProjectStore.getParam(p.id),
    param_roof_pitch_deg: ProjectStore.getParam("param_roof_pitch_deg")
  });
  var old = pt.rise2 === undefined && pt.degrees !== undefined;
  var id = "pdf-param-" + p.id;
  // the rise typed, "in 12" fixed beside it (Andy 2026-12-08), the angle a readout
  return (
    '<div class="pdf-params-row pdf-params-row-pitch" title="' +
    _esc(old ? degreesRefusal(pt.degrees) + ". " + p.tip : p.tip) +
    '"><label class="pdf-params-label" for="' +
    id +
    '">' +
    p.label +
    '</label><span class="pdf-params-pair"><span class="pdf-params-readout" title="The angle, a readout only">' +
    (pt.rise2 !== undefined
      ? pitchDegrees(pt.rise2).toFixed(1) + "°"
      : old
        ? "was " + pt.degrees.toFixed(1) + "°"
        : "") +
    '</span><input class="pdf-params-input pdf-params-short' +
    (old ? " pdf-params-bad" : "") +
    '" id="' +
    id +
    '" type="number" min="0" max="48" step="0.5" placeholder="4" value="' +
    (pt.rise2 !== undefined ? pt.rise2 / 2 : "") +
    '" data-param-key="' +
    p.id +
    '" data-kind="pitch" /></span><span class="pdf-params-unit">in 12</span></div>'
  );
}

// An angle in (-180, 180].
function _angle180(d) {
  var a = ((d % 360) + 360) % 360;
  return a > 180 ? a - 360 : a;
}

// North Arrow's row: the angle as CAD measures it (90 = north up the sheet, the
// default shown when none is kept), kept clockwise from the sheet's up.
function _northRow(p) {
  var kept = ProjectStore.getParam(p.id);
  var shown = _angle180(90 - (kept == null || kept === "" ? 0 : Number(kept)));
  var id = "pdf-param-" + p.id;
  return (
    '<div class="pdf-params-row" title="' +
    _esc(p.tip) +
    '"><label class="pdf-params-label" for="' +
    id +
    '">' +
    p.label +
    '</label><input class="pdf-params-input pdf-params-short" id="' +
    id +
    '" type="number" step="1" min="-179" max="360" value="' +
    shown +
    '" data-param-key="' +
    p.id +
    '" data-kind="north" /><span class="pdf-params-unit">°</span></div>'
  );
}

function _rebuildComponentTagSelect() {
  var sel = document.getElementById("component-tag");
  if (!sel) return;
  var opts = COMPONENT_OPTIONS[_currentTool];
  if (!opts) {
    sel.style.display = "none";
    document.getElementById("assembly-preset").style.display = "none";
    return;
  }
  sel.style.display = "";
  sel.innerHTML = "";
  for (var i = 0; i < opts.length; i++) {
    var o = document.createElement("option");
    o.value = opts[i].value;
    o.textContent = opts[i].label;
    sel.appendChild(o);
  }
  // Preserve the user's selection if still valid under the new tool.
  var keep = false;
  for (var j = 0; j < opts.length; j++) {
    if (opts[j].value === _componentTag) {
      keep = true;
      break;
    }
  }
  if (!keep) _componentTag = null;
  // a polyline is an interior wall unless the user says otherwise
  if (!_componentTag && _currentTool === "polyline") _componentTag = "wall_interior";
  sel.value = _componentTag || "";
  _updateAssemblyPresetVisibility();
}

function _updateAssemblyPresetVisibility() {
  var presetSel = document.getElementById("assembly-preset");
  if (!presetSel) return;
  var on = !!(_componentTag && ASSEMBLY_COMPONENTS[_componentTag]);
  presetSel.style.display = on ? "" : "none";
  if (on) _loadAssemblyLib().then(_rebuildToolbarPresets);
}

// The toolbar's assembly select: the Assembly Builder's rows for the tag
// (Andy 2026-12-04: the polyline's walls take the full Wi list).
function _rebuildToolbarPresets() {
  var sel = document.getElementById("assembly-preset");
  if (!sel || !_componentTag) return;
  var opts = _presetOptionsFor(_componentTag);
  if (
    _assemblyPreset &&
    !opts.some(function (a) {
      return a.id === _assemblyPreset;
    })
  )
    _assemblyPreset = null;
  sel.innerHTML = "";
  var none = document.createElement("option");
  none.value = "";
  none.textContent = "(no assembly)";
  sel.appendChild(none);
  opts.forEach(function (a) {
    var o = document.createElement("option");
    o.value = a.id;
    o.textContent = a.name;
    sel.appendChild(o);
  });
  sel.value = _assemblyPreset || "";
}

function setComponentTag(value) {
  _componentTag = value || null;
  _updateAssemblyPresetVisibility();
}

function setAssemblyPreset(value) {
  _assemblyPreset = value || null;
}

/* ── Generic polygon/rectangle handlers (shared by Measure + Window) ── */

function _handleGenericPolygonClick(pt, opts) {
  if (!PolygonTool.isDrawing()) {
    PolygonTool.startPolygon(_currentPage, null, opts);
    PolygonTool.addVertex(pt);
    setStatus("Click vertices... close near first point to finish", "busy");
  } else {
    if (PolygonTool.isNearFirstVertex(pt, 12)) {
      PolygonTool.closePolygon();
      _onPolygonComplete(opts);
    } else {
      PolygonTool.addVertex(pt);
    }
  }
  Viewer.requestRedraw();
}

function _handleGenericRectangleClick(pt, opts) {
  if (!_rectStart) {
    _rectStart = pt;
    setStatus("Click opposite corner to complete rectangle", "busy");
  } else {
    var x1 = _rectStart.x,
      y1 = _rectStart.y;
    var x2 = pt.x,
      y2 = pt.y;
    PolygonTool.startPolygon(_currentPage, null, opts);
    PolygonTool.addVertex({ x: x1, y: y1 });
    PolygonTool.addVertex({ x: x2, y: y1 });
    PolygonTool.addVertex({ x: x2, y: y2 });
    PolygonTool.addVertex({ x: x1, y: y2 });
    PolygonTool.closePolygon();
    _rectStart = null;
    _rectCurrent = null;
    _onPolygonComplete(opts);
  }
  Viewer.requestRedraw();
}

function _handleMeasureClick(pt) {
  if (!ScaleManager.isCalibrated(_currentPage) && !PolygonTool.isDrawing() && !_rectStart) {
    setStatus("No confirmed scale. Press S to set scale first, or measurements will be uncalibrated.", "error");
  }
  var opts = { type: "area", component: _componentTag, assembly_preset: _assemblyPreset };
  if (_measureMethod === "rectangle") {
    _handleGenericRectangleClick(pt, opts);
  } else {
    _handleGenericPolygonClick(pt, opts);
  }
}

function _handleWindowClick(pt) {
  if (!ScaleManager.isCalibrated(_currentPage) && !PolygonTool.isDrawing() && !_rectStart) {
    setStatus("No confirmed scale. Press S to set scale first, or measurements will be uncalibrated.", "error");
  }
  // Window tool auto-tags as window_opening — the component picker is scoped
  // to measure/polyline tools where classification is ambiguous.
  // Openings always net out of their wall (Andy 2026-11-25: "the designed behaviour").
  var opts = { type: "window", mode: "net", component: "window_opening" };
  if (_measureMethod === "rectangle") {
    _handleGenericRectangleClick(pt, opts);
  } else {
    _handleGenericPolygonClick(pt, opts);
  }
}

// Door tool: an opening like a window, tagged door_opening. Doors nest in
// their wall and net out of it, and reach OBJECTIVE's S11 door rows.
function _handleDoorClick(pt) {
  if (!ScaleManager.isCalibrated(_currentPage) && !PolygonTool.isDrawing() && !_rectStart) {
    setStatus("No confirmed scale. Press S to set scale first, or measurements will be uncalibrated.", "error");
  }
  var opts = { type: "door", mode: "net", component: "door_opening" };
  if (_measureMethod === "rectangle") {
    _handleGenericRectangleClick(pt, opts);
  } else {
    _handleGenericPolygonClick(pt, opts);
  }
}

// The Stair tool. A stair is DRAWN landing to landing (Andy 2026-12-19;
// js/shared/stair-draw.mjs): click its FOOT, an end of the first riser; the
// cursor's reach from it says the way the stair climbs and the side its width is
// taken to, pulls the treads out and carries the next landing, and the start
// landing (a square the stair's width a side, at the storey's floor) falls behind
// the foot. The top landing drops where the storey's risers run out. A click on a landing with risers to go pins it, and the rest
// of the stair turns about it. The stair stands in a traced floor, and is
// refused while that storey has no height.
// A stair said by the HOLE it fits in (Andy 2026-12-09, ABCD BUILDING-GENERATION
// §9.13) is still read, drawn and written: a project's holes stay holes.
// The stair in hand: { anchor, k (mm to a page unit), f2f (mm), sheet, axis, st, pins, was, shown }
var _stairDraw = null;
var _stairCursor = null;
// Why the last click started no stair, and where: said at the click, as a stair in hand says its refusal
var _stairRefusal = null;

// A stair hole's sheet, as its row will say it: its own regime, else its Part's,
// else ABCD's built-in (Private); its run and width, else the built-in sheet's.
function _stairSheetOf(poly) {
  var st = (poly && poly.stair) || {};
  var sheet = { regime: st.regime || regimeOfPart(ProjectStore.getParam("param_obc_part")) || "Private" };
  if (st.run_m > 0) sheet.run = Math.round(st.run_m * 1000);
  if (st.width_m > 0) sheet.width = Math.round(st.width_m * 1000);
  return sheet;
}

// A drawn stair's whole sheet: its regime as a hole's, its run said or its regime's, its width said or the
// project's Stair Width (Project Data), 915 mm at the least
function _drawnSheetOf(poly) {
  var st = (poly && poly.stair) || {};
  return drawnSheet(
    st,
    st.regime || regimeOfPart(ProjectStore.getParam("param_obc_part")),
    ProjectStore.getParam("param_stair_width_m")
  );
}

// The storey a stair climbs from a point of its page: { k (mm to a page unit),
// f2f (mm) } or { error }; null without a scale.
function _stairStorey(pageNum, at) {
  var mPer = ScaleManager.pdfToMetres(pageNum, 1);
  if (!mPer || !at) return null;
  var floor = floorUnder(PolygonTool.getPolygons(pageNum), at, 0.05 / mPer);
  if (!floor) return { error: "its foot is in no traced floor" };
  var hgt = stairStoreyHeight(ProjectStore.getProject(), floor);
  if (!hgt) return { error: STAIR_NO_HEIGHT };
  return { k: 1000 * mPer, f2f: Math.round(hgt * 1000) };
}

// A page point from a drawn stair's foot, in its frame's axes (the frame's y runs up the sheet, the page's down)
function _fromStairFoot(d, pt) {
  return toFrame(d.axis, [(pt.x - d.foot.x) * d.k, -(pt.y - d.foot.y) * d.k]);
}

// Where a drawn stair's frame begins on the page: its foot stays where it was clicked, and the
// start landing (the frame's [0, w] square) falls behind it
function _stairOrigin(d, foot) {
  var o = fromFrame(d.axis, foot);
  return { x: d.foot.x - o[0] / d.k, y: d.foot.y + o[1] / d.k };
}

// A drawn stair's route as page points for the drawing (PolygonTool.drawDrawnStair): each
// square, landing and tread its four corners. `error`: why it is no whole stair.
function _stairParts(r, d, error) {
  var onPage = function (q) {
    var o = fromFrame(d.axis, q);
    return { x: d.anchor.x + o[0] / d.k, y: d.anchor.y - o[1] / d.k };
  };
  var quad = function (b) {
    return [b.min, [b.max[0], b.min[1]], b.max, [b.min[0], b.max[1]]].map(onPage);
  };
  if (!r) {
    // no stair yet: the start landing alone
    var w = d.sheet.width;
    return { start: quad({ min: [0, 0], max: [w, w] }), top: null, landings: [], treads: [], walk: [] };
  }
  var lay = r.layout;
  return {
    start: quad(lay.start),
    top: lay.top ? quad(lay.top) : null,
    landings: lay.landings.map(quad),
    treads: lay.treads.map(quad),
    walk: lay.walk.map(onPage),
    whole: r.complete && !error,
    text: stairSaid(r, d.f2f),
    flags: r.flags,
    error: error || null
  };
}

// A drawn stair made again from its clicks, on its storey's height and its row's sheet
function _drawnFit(poly, pageNum, start, far) {
  var s = _stairStorey(pageNum, start);
  if (!s) return null;
  if (s.error) return { error: s.error };
  var drawn = poly.stair.drawn;
  var d = { foot: start, k: s.k, f2f: s.f2f, axis: drawn.axis, sheet: _drawnSheetOf(poly) };
  d.anchor = _stairOrigin(d, footOf(d.sheet, drawn));
  var rp = replayStair(d.sheet, d.f2f, drawn, _fromStairFoot(d, far));
  return rp.route ? _stairParts(rp.route, d, rp.error) : { error: rp.error };
}

// The stair a hole takes (js/shared/stair-fit.mjs, ABCD's fit in 2-D), in page
// points for the drawing: { treads, landings, walk, text } or { error }; null
// without a scale. The hole in plan mm from its foot, y up the sheet. A stair
// drawn landing to landing is made from its own clicks (_drawnFit).
function _stairFit(poly, pageNum, foot, far) {
  if (poly && poly.stair && poly.stair.drawn) return _drawnFit(poly, pageNum, foot, far);
  var mPer = ScaleManager.pdfToMetres(pageNum, 1);
  if (!mPer || !foot || !far) return null;
  var floor = floorUnder(PolygonTool.getPolygons(pageNum), foot, 0.05 / mPer);
  if (!floor) return { error: "its foot is in no traced floor" };
  var hgt = stairStoreyHeight(ProjectStore.getProject(), floor);
  if (!hgt) return { error: STAIR_NO_HEIGHT };
  var k = 1000 * mPer;
  var hole = [
    [0, 0],
    [Math.round((far.x - foot.x) * k), Math.round(-(far.y - foot.y) * k)]
  ];
  var r = fitHole(hole, _stairSheetOf(poly), Math.round(hgt * 1000));
  if (r.error) return r;
  var toPage = function (p) {
    return { x: foot.x + p[0] / k, y: foot.y - p[1] / k };
  };
  var rectOf = function (q) {
    return [toPage(q.min), toPage(q.max)];
  };
  return {
    treads: r.treads.map(rectOf),
    landings: r.landings.map(rectOf),
    walk: r.walk.map(toPage),
    text:
      r.layout +
      (r.flights.length > 1 ? " " + r.flights.join(" + ") : "") +
      " \u00B7 " +
      r.risers +
      " R @ " +
      (Math.round(r.rise * 10) / 10).toFixed(1) +
      " mm" +
      (r.flags.length ? " \u00B7 " + r.flags.length + " flag" + (r.flags.length > 1 ? "s" : "") : ""),
    flags: r.flags
  };
}

// The stair the cursor asks for, on the stair in hand `d` (or a copy of it, to try a point). Until a
// landing is pinned the cursor's reach from the foot aims it (stair-draw.mjs aim): the way the first
// flight climbs and the side its width is taken to, so the start landing falls behind the foot.
function _stairRoute(pt, d) {
  d = d || _stairDraw;
  if (!d.st.pivot) {
    var a = stairAim(d.sheet, [(pt.x - d.foot.x) * d.k, -(pt.y - d.foot.y) * d.k], d.aim, false);
    d.aim = a;
    if (a) {
      d.axis = a.axis;
      d.anchor = _stairOrigin(d, footIn(d.sheet, a.start, a.body, a.back));
      d.st.heading = a.start;
    }
  }
  if (!d.aim) return { none: "move the way the stair climbs: the treads pull out of the first riser" };
  var c = _fromStairFoot(d, pt);
  var foot = footIn(d.sheet, d.aim.start, d.aim.body, d.aim.back);
  return routeStair(d.st, [c[0] + foot[0], c[1] + foot[1]]);
}

function _sentence(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function _handleStairClick(pt) {
  var d = _stairDraw;
  if (!d) {
    // a click that starts no stair says why where it was made, as well as in the status bar
    var refuse = function (msg) {
      setStatus(msg, "error");
      _stairRefusal = { at: pt, text: msg };
      Viewer.requestRedraw();
    };
    _stairRefusal = null;
    if (!ScaleManager.isCalibrated(_currentPage)) {
      refuse("No confirmed scale. Press S to set scale first: a stair is lengths on the plan.");
      return;
    }
    var upm = ScaleManager.pdfToMetres(_currentPage, 1);
    var floorTol = upm ? 0.05 / upm : 0;
    var floor = floorUnder(PolygonTool.getPolygons(_currentPage), pt, floorTol);
    if (!floor) {
      // An area with no Tag is offered its floor Tag, and the stair carries on in it; one tagged
      // otherwise, or a garage's slab, is named with what it is (the Tag is the user's to change)
      var under = areaUnder(PolygonTool.getPolygons(_currentPage), pt, floorTol);
      var name = under ? "\u201C" + (under.poly.label || "This area") + "\u201D" : "";
      var tagName = function (value) {
        var o = COMPONENT_OPTIONS.measure.filter(function (c) {
          return c.value === value;
        })[0];
        return o ? o.label : value;
      };
      if (!under) {
        refuse("A stair stands in a traced floor: click inside a floor slab on this plan");
        return;
      }
      if (under.why === "garage") {
        refuse(name + " is a garage\u2019s slab: a stair stands in a floor of the building");
        return;
      }
      if (under.why === "tag") {
        refuse(
          name + " is tagged " + tagName(under.poly.component) + ", not a floor slab: a stair stands in a floor slab"
        );
        return;
      }
      var floorTag = "slab_above_grade";
      if (
        !window.confirm(
          name +
            " has no Tag, so it is not yet a floor.\n\nTag it \u201C" +
            tagName(floorTag) +
            "\u201D and start the stair in it?\n\n(Its Tag can be changed in View > Measurement Summary.)"
        )
      ) {
        refuse(name + " has no Tag: a stair stands in a floor slab (its Tag is set in View > Measurement Summary)");
        return;
      }
      PolygonTool.setComponent(_currentPage, under.idx, floorTag);
      _refreshMeasurements();
      floor = floorUnder(PolygonTool.getPolygons(_currentPage), pt, floorTol);
      if (!floor) {
        refuse("A stair stands in a traced floor: click inside a floor slab on this plan");
        return;
      }
    }
    ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
    var refusal = stairHoleRefusal(ProjectStore.getProject(), floor);
    if (refusal) {
      refuse(refusal);
      _openProjectData("param_wall_height_m");
      return;
    }
    var storey = _stairStorey(_currentPage, pt);
    if (!storey || storey.error) {
      refuse(storey ? _sentence(storey.error) : "No confirmed scale. Press S to set scale first.");
      return;
    }
    var sheet = _drawnSheetOf(null);
    var st = beginStair(sheet, storey.f2f);
    if (st.error) {
      refuse(st.error);
      return;
    }
    _stairDraw = {
      foot: pt, // the first riser's end: the first click
      k: storey.k,
      f2f: storey.f2f,
      sheet: sheet,
      st: st,
      aim: null, // the way it climbs and the side of its width, from the cursor's reach
      axis: null,
      anchor: null, // its frame's corner on the page, behind the foot
      pins: [],
      was: [],
      shown: null
    };
    _stairCursor = pt;
    setStatus(
      "The first riser starts here. Pull the treads out the way the stair climbs: its " +
        sheet.width +
        " mm start landing falls behind (Tab steps it to another corner), and the top landing drops where the risers run out",
      "busy"
    );
  } else {
    var r = _stairRoute(pt);
    if (r.none || r.refused || r.hint) {
      setStatus(_sentence(r.none || r.refused || r.hint), r.hint ? "busy" : "error");
    } else if (r.complete) {
      // Its far node rests in the middle of its top landing where that makes the same stair, however far the
      // click was (the middle falls on a tread's edge, so it is tried a millimetre or two to each side)
      var top = r.layout.top;
      var made = JSON.stringify(r.chain);
      [
        [0, 0],
        [2, 2],
        [2, -2],
        [-2, 2],
        [-2, -2]
      ].some(function (o) {
        var mid = fromFrame(d.axis, [(top.min[0] + top.max[0]) / 2 + o[0], (top.min[1] + top.max[1]) / 2 + o[1]]);
        var rest = { x: d.anchor.x + mid[0] / d.k, y: d.anchor.y - mid[1] / d.k };
        var same = _stairRoute(rest, Object.assign({}, d, { st: Object.assign({}, d.st) }));
        if (same.none || !same.complete || JSON.stringify(same.chain) !== made) return false;
        pt = rest;
        return true;
      });
      // its width is left unsaid: it is the project's Stair Width until its own row says one
      PolygonTool.addDrawnStair(
        _currentPage,
        d.foot,
        pt,
        {
          axis: d.axis,
          start: r.chain.start,
          body: d.aim.body,
          back: !!d.aim.back,
          pins: d.pins,
          sheet: { run: d.sheet.run, width: d.sheet.width } // as drawn: its clicks are read on these
        },
        { run_m: d.sheet.run / 1000, width_m: null }
      );
      _stairDraw = null;
      _stairCursor = null;
      _refreshMeasurements();
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      setStatus(
        "Stair placed: " +
          stairSaid(r, d.f2f) +
          ". Pull its white node to draw it again. Click the next stair's start.",
        "ready"
      );
    } else {
      d.was.push({ st: d.st, shown: d.shown });
      d.pins.push(_fromStairFoot(d, pt));
      d.st = pinStair(d.st, r);
      d.shown = r;
      setStatus(
        "Landing pinned, " + r.left + " risers to go: the rest of the stair turns about it (Esc steps back)",
        "busy"
      );
    }
  }
  Viewer.requestRedraw();
}

// Tab on a stair in hand, before a landing is pinned: its start landing steps to the next of its four
// places about the first click (Andy 2026-12-19: "tab through all 4 corners"), and stays there
function _stairTab() {
  var d = _stairDraw;
  if (!d || !d.aim || d.st.pivot) return false;
  d.aim = stairNextCorner(d.aim);
  setStatus(
    "Start landing " +
      (d.aim.back
        ? "ahead of the click (the click is its back corner)"
        : "behind the click (the click is the first riser's end)") +
      ", the stair's width to its " +
      d.aim.body.toLowerCase() +
      ". Tab: the next corner",
    "busy"
  );
  Viewer.requestRedraw();
  return true;
}

// Esc on a stair in hand steps back one click: the last pinned landing, then the stair
function _stairBack() {
  var d = _stairDraw;
  if (d.was.length) {
    var was = d.was.pop();
    d.pins.pop();
    d.st = was.st;
    d.shown = was.shown;
    setStatus("Landing unpinned", "busy");
  } else {
    _stairDraw = null;
    _stairCursor = null;
    _stairRefusal = null;
    setStatus("Stair cancelled", "ready");
  }
  Viewer.requestRedraw();
}

// The stair in hand, under the cursor
function _drawStairPreview(ctx) {
  var d = _stairDraw;
  if (!d && _stairRefusal && _currentTool === "stair") {
    PolygonTool.drawDrawnStair(ctx, _stairRefusal.at, null, {
      preview: true,
      nodes: true,
      fit: { error: _stairRefusal.text }
    });
    return;
  }
  if (!d || !_stairCursor || _currentTool !== "stair") return;
  var fit = null;
  var r = _stairRoute(_stairCursor);
  if (!r.none) {
    fit = _stairParts(r, d, r.refused);
    if (!r.refused && !r.complete) fit.note = r.hint || "landing: " + r.left + " risers to go";
  } else if (d.aim) {
    // no tread yet: the start landing alone, behind the foot (or the stair as far as its last pinned landing)
    fit = _stairParts(d.shown, d, null);
    if (d.shown) fit.whole = false;
  }
  PolygonTool.drawDrawnStair(ctx, d.foot, d.aim ? _stairCursor : null, { preview: true, nodes: true, fit: fit });
}

function _handlePolylineClick(pt) {
  if (!ScaleManager.isCalibrated(_currentPage) && !PolygonTool.isDrawing()) {
    setStatus("No confirmed scale. Press S to set scale first, or measurements will be uncalibrated.", "error");
  }
  var opts = { type: "polyline", component: _componentTag, assembly_preset: _assemblyPreset };
  // Polylines are open paths — reuse polygon-click flow but closePolygon()
  // terminates at the double-click (enter key) rather than snapping to first vertex.
  if (!PolygonTool.isDrawing()) {
    PolygonTool.startPolygon(_currentPage, null, opts);
    PolygonTool.addVertex(pt);
    setStatus("Click vertices... press Enter or double-click to finish", "busy");
  } else {
    PolygonTool.addVertex(pt);
  }
  Viewer.requestRedraw();
}

// "Same size as…" (V4-7): the first click picks the window or door to copy;
// each click after places a copy with its top-left corner there (snapped to
// the drawing). A copy is linked to the first of its family (same_as), so
// OBJECTIVE's import groups them without asking. It keeps the source's size
// in metres, so a copy on a sheet at another scale is drawn at that scale.
function _upm(pageNum) {
  var cal = ProjectStore.getCalibration(pageNum);
  return (cal && cal.pdfUnitsPerMetre) || null;
}

function _handleStampClick(pt, rawPt) {
  if (!_stamp) {
    var polys = PolygonTool.getPolygons(_currentPage);
    var best = null;
    for (var i = 0; i < polys.length; i++) {
      var p = polys[i];
      if (!p.closed || (p.type !== "window" && p.type !== "door")) continue;
      if (!PolygonTool.pointInPolygon(rawPt, p.vertices)) continue;
      var a = PolygonTool.computeAreaPdf(p.vertices);
      if (!best || a < best.a) best = { p: p, a: a };
    }
    if (!best) {
      setStatus("Same size as…: click inside a window or door to copy it", "error");
      return;
    }
    var upm = _upm(_currentPage);
    if (!upm) {
      setStatus("Same size as…: this sheet has no scale. Press S to set it first.", "error");
      return;
    }
    var src = best.p;
    var xs = src.vertices.map(function (v) {
      return v.x;
    });
    var ys = src.vertices.map(function (v) {
      return v.y;
    });
    var minX = Math.min.apply(null, xs);
    var minY = Math.min.apply(null, ys);
    _stamp = {
      type: src.type,
      mode: src.mode || "net",
      component: src.component || (src.type === "door" ? "door_opening" : "window_opening"),
      assembly_preset: src.assembly_preset || null,
      scope: src.scope,
      rel: src.vertices.map(function (v) {
        return { x: (v.x - minX) / upm, y: (v.y - minY) / upm };
      }),
      rootId: src.same_as || src.id,
      label: src.label,
      count: 0
    };
    setStatus(
      "Same size as " + src.label + ": click to place each copy by its top-left corner · Esc to finish",
      "busy"
    );
    return;
  }
  var upmHere = _upm(_currentPage);
  if (!upmHere) {
    setStatus("Same size as…: this sheet has no scale. Press S to set it first.", "error");
    return;
  }
  PolygonTool.startPolygon(_currentPage, null, {
    type: _stamp.type,
    mode: _stamp.mode,
    component: _stamp.component,
    assembly_preset: _stamp.assembly_preset,
    scope: _stamp.scope,
    same_as: _stamp.rootId
  });
  for (var k = 0; k < _stamp.rel.length; k++)
    PolygonTool.addVertex({ x: pt.x + _stamp.rel[k].x * upmHere, y: pt.y + _stamp.rel[k].y * upmHere });
  PolygonTool.closePolygon();
  _stamp.count++;
  _refreshMeasurements();
  ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
  setStatus(
    _stamp.count + " cop" + (_stamp.count === 1 ? "y" : "ies") + " of " + _stamp.label + " placed · Esc to finish",
    "ready"
  );
  Viewer.requestRedraw();
}

function _drawStampPreview(ctx) {
  if (_currentTool !== "stamp" || !_stamp || !_stampCursor) return;
  var upm = _upm(_currentPage);
  if (!upm) return;
  var door = _stamp.type === "door";
  ctx.save();
  ctx.strokeStyle = door ? DOOR_EDGE : WIN_EDGE;
  ctx.fillStyle = door ? DOOR_FILL : WIN_FILL;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  for (var i = 0; i < _stamp.rel.length; i++) {
    var c = Viewer.pdfToCanvas({
      x: _stampCursor.x + _stamp.rel[i].x * upm,
      y: _stampCursor.y + _stamp.rel[i].y * upm
    });
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function _onPolygonComplete(opts) {
  var type = opts && opts.type;
  var label = type === "window" ? "Window" : type === "door" ? "Door" : type === "polyline" ? "Polyline" : "Area";
  setStatus(label + " measured" + (ScaleManager.isCalibrated(_currentPage) ? "" : " (uncalibrated)"), "ready");
  _refreshMeasurements();
  ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
}

function _handleCalibrateClick(pt) {
  if (!_calibPoint1) {
    _calibPoint1 = pt;
    _rulerStart = pt; // show rubber-band
    setStatus("Click second point of the dimension...", "busy");
  } else {
    _rulerStart = null;
    _rulerCurrent = null; // clear rubber-band
    var hint = _pendingRatio ? " (at 1:" + _pendingRatio + ")" : "";
    var input = prompt(
      "Enter the real-world distance between the two points" +
        hint +
        "\n\nExamples: '10.5 m', '35 ft', '8500 mm', '39-1 ft'"
    );
    if (input) {
      var parsed = _parseDistanceInput(input);
      if (parsed) {
        var meta = _pendingRatio
          ? { ratio: _pendingRatio, source: "check-scale", raw: "1:" + _pendingRatio }
          : { source: "manual" };
        ScaleManager.calibrate(_currentPage, _calibPoint1, pt, parsed.value, parsed.unit, meta);

        var badgeText = _pendingRatio ? "1:" + _pendingRatio : "calibrated";
        setStatus("Scale verified: " + badgeText + " (" + parsed.value + " " + parsed.unit + ")", "ready");

        ProjectStore.saveCalibration(_currentPage, ScaleManager.getCalibration(_currentPage));

        GridTool.invalidate(_currentPage);
        _updateSheetInfo(ProjectStore.getPage(_currentPage));
        _updateScaleLabel();
        _refreshMeasurements();
        Viewer.requestRedraw();

        // Show "Scale Verified!" confirmation
        _showScaleFeedback(
          "\u2713",
          "Scale Verified!",
          "Scale <b>" +
            badgeText +
            "</b> has been empirically calibrated using your reference dimension (" +
            parsed.value +
            " " +
            parsed.unit +
            ").<br><br>All area measurements on this page now use the verified scale.",
          "var(--accent-lit)",
          false
        );
      } else {
        setStatus("Could not parse. Use: '10.5 m', '35 ft', '8500 mm'", "error");
      }
    }
    _calibPoint1 = null;
    _pendingRatio = null;
    Viewer.requestRedraw();
    setTool("navigate");
  }
}

/* ── Ruler tool ───────────────────────────────────────── */

function _handleRulerClick(pt) {
  if (!_rulerStart) {
    _rulerStart = pt;
    setStatus("Click second point to complete ruler measurement", "busy");
  } else {
    // Create persistent ruler line
    var p1 = _rulerStart;
    var p2 = pt;
    var dx = p2.x - p1.x,
      dy = p2.y - p1.y;
    var pdfLen = Math.sqrt(dx * dx + dy * dy);
    var lengthM = ScaleManager.pdfToMetres(_currentPage, pdfLen);

    if (!_rulers[_currentPage]) _rulers[_currentPage] = [];
    _pushRulerUndo(_currentPage);
    _undoOrder.push("ruler");
    _redoOrder = [];
    _rulers[_currentPage].push({
      id: "ruler_" + _nextRulerId++,
      p1: p1,
      p2: p2,
      pdfLength: pdfLen,
      lengthM: lengthM
    });

    _rulerStart = null;
    _rulerCurrent = null;

    ProjectStore.saveRulers(_currentPage, _rulers[_currentPage]);

    var lenStr =
      lengthM !== null
        ? lengthM.toFixed(2) + " m / " + (lengthM * 3.28084).toFixed(2) + " ft"
        : pdfLen.toFixed(1) + " (uncalibrated)";
    setStatus("Ruler: " + lenStr, "ready");
    Viewer.requestRedraw();
  }
}

function _parseDistanceInput(str) {
  str = str.trim();

  // ── Feet-inches patterns (return decimal feet) ──

  // "19'-6 1/2"" or "19'-6 1/2" or "19-6 1/2" — feet, inches, fraction
  var m = str.match(/^(\d+)[''\-]\s*(\d+)\s+(\d+)\/(\d+)\s*[""']?\s*(?:ft|feet)?$/i);
  if (m) return { value: parseInt(m[1]) + (parseInt(m[2]) + parseInt(m[3]) / parseInt(m[4])) / 12, unit: "ft" };

  // "19'-6.5"" or "19-6.5" — feet, decimal inches
  m = str.match(/^(\d+)[''\-]\s*(\d+(?:\.\d+)?)\s*[""']?\s*(?:ft|feet)?$/i);
  if (m) return { value: parseInt(m[1]) + parseFloat(m[2]) / 12, unit: "ft" };

  // "19 6 1/2" — feet inches fraction (space separated)
  m = str.match(/^(\d+)\s+(\d+)\s+(\d+)\/(\d+)\s*(?:ft|feet)?$/i);
  if (m) return { value: parseInt(m[1]) + (parseInt(m[2]) + parseInt(m[3]) / parseInt(m[4])) / 12, unit: "ft" };

  // "19 6.5" — feet decimal-inches (space separated, no unit)
  m = str.match(/^(\d+)\s+(\d+(?:\.\d+)?)\s*(?:ft|feet)?$/i);
  if (m && parseFloat(m[2]) < 12) return { value: parseInt(m[1]) + parseFloat(m[2]) / 12, unit: "ft" };

  // ── Simple number + unit ──

  // "19.55'" or "19.55 ft" or "19.55ft" — decimal feet
  m = str.match(/^([\d.]+)\s*['']?\s*(ft|feet)\s*$/i);
  if (m) return { value: parseFloat(m[1]), unit: "ft" };

  // "19.55'" — just an apostrophe means feet
  m = str.match(/^([\d.]+)\s*['']\s*$/);
  if (m) return { value: parseFloat(m[1]), unit: "ft" };

  // "6.5"" or '6.5"' — just a quote means inches
  m = str.match(/^([\d.]+)\s*[""]?\s*(in|inches|")\s*$/i);
  if (m) return { value: parseFloat(m[1]), unit: "in" };

  // "10.5 m" or "8500 mm" or "35 ft" — number + explicit unit
  m = str.match(/^([\d.]+)\s*(m|mm|ft|feet|in|inches|metres|meters)\s*$/i);
  if (m) {
    var unitMap = { m: "m", mm: "mm", ft: "ft", feet: "ft", in: "in", inches: "in", metres: "m", meters: "m" };
    return { value: parseFloat(m[1]), unit: unitMap[m[2].toLowerCase()] || "m" };
  }

  // "19.55" — bare number, no unit. Assume the unit system from the scale panel toggle.
  m = str.match(/^([\d.]+)$/);
  if (m) {
    // If value > 100, likely mm. If < 100, likely metres or feet.
    var val = parseFloat(m[1]);
    var guessUnit = _scaleSystem === "imperial" ? "ft" : val > 100 ? "mm" : "m";
    return { value: val, unit: guessUnit };
  }

  return null;
}

function _handleOverlayMouseMove(e) {
  var pt = Viewer.eventToPdfCoords(e);
  var hitRadius = 10 / (Viewer.getZoom() * (150 / 72));
  var snapRadius = 12 / (Viewer.getZoom() * (150 / 72));

  if (_currentTool === "polyline") {
    _wallCursor = _wallSnap(pt, e.shiftKey);
    Viewer.requestRedraw();
  } else if (_wallCursor) {
    _wallCursor = null;
    Viewer.requestRedraw();
  }

  if (_currentTool === "gridangle") {
    _gridAngleCursor = _gridAngleSnap(pt);
    Viewer.requestRedraw();
  } else if (_gridAngleCursor) {
    _gridAngleCursor = null;
    Viewer.requestRedraw();
  }

  if (_currentTool === "door") {
    var hadDoor = !!_doorCursor;
    _doorCursor = _doorHinge ? { pointer: pt } : _doorHingeAt(pt);
    if (_doorCursor || hadDoor) Viewer.requestRedraw();
    if (_doorHinge) return;
  } else if (_doorCursor) {
    _doorCursor = null;
    Viewer.requestRedraw();
  }

  if (_currentTool === "window") {
    var hadWin = !!_winCursor;
    _winCursor = _winJamb ? { pointer: pt } : _winJambAt(pt);
    if (_winCursor || hadWin) Viewer.requestRedraw();
    if (_winJamb) return;
  } else if (_winCursor) {
    _winCursor = null;
    Viewer.requestRedraw();
  }

  // Track snap target for visual indicator
  var prevSnap = _snapTarget;
  _snapTarget = null;
  if (
    _currentTool === "measure" ||
    _currentTool === "window" ||
    _currentTool === "door" ||
    _currentTool === "stair" ||
    _currentTool === "calibrate" ||
    _currentTool === "ruler" ||
    _currentTool === "stamp"
  ) {
    _snapTarget = VectorSnap.findSnap(_currentPage, pt, snapRadius);
  }

  // "Same size as…": the copy follows the cursor (its top-left corner)
  if (_currentTool === "stamp" && _stamp) {
    _stampCursor = _snapTarget ? { x: _snapTarget.x, y: _snapTarget.y } : pt;
    Viewer.requestRedraw();
    return;
  }

  // Rubber-band for ruler / calibrate
  if (_rulerStart && (_currentTool === "ruler" || _currentTool === "calibrate")) {
    _rulerCurrent = _snapTarget ? { x: _snapTarget.x, y: _snapTarget.y } : pt;
    Viewer.requestRedraw();
    return;
  }

  // The stair in hand follows the cursor
  if (_stairDraw && _currentTool === "stair") {
    _stairCursor = _snapTarget ? { x: _snapTarget.x, y: _snapTarget.y } : pt;
    Viewer.requestRedraw();
    return;
  }

  // Rubber-band rectangle preview
  if (
    _rectStart &&
    (_currentTool === "measure" || _currentTool === "window" || _currentTool === "door") &&
    _measureMethod === "rectangle"
  ) {
    _rectCurrent = _snapTarget ? { x: _snapTarget.x, y: _snapTarget.y } : pt;
    Viewer.requestRedraw();
    return;
  }

  // Redraw if snap state changed (to show/hide indicator)
  if (_snapTarget !== prevSnap) Viewer.requestRedraw();

  // Show contextual cursor when hovering near draggable geometry — but not
  // while the polyline tool is active, since that tool ignores drag-edit
  // hit-tests (see _handleOverlayClick). Showing the move/cell cursor there
  // would mislead the user.
  //
  // Cursor vocabulary (C7a):
  //   move      — over a vertex (drag vertex)
  //   ew-resize — over a vertical orthogonal edge of a shrink-wrap polygon (edge-drag, x-axis)
  //   ns-resize — over a horizontal orthogonal edge of a shrink-wrap polygon (edge-drag, y-axis)
  //   cell      — over any edge without an edge-drag affordance, or when
  //               Option/Alt is held (explicit opt-out into insert-vertex mode)
  var altHeld = !!(e && e.altKey);
  var wrap = document.getElementById("viewer-wrap");
  if (!PolygonTool.isDrawing() && !_rectStart && _currentTool !== "polyline") {
    var vertHit = PolygonTool.hitTestVertex(_currentPage, pt, hitRadius);
    if (vertHit) {
      if (wrap) wrap.style.cursor = "move";
      return;
    }
    var edgeHit = PolygonTool.hitTestEdge(_currentPage, pt, hitRadius);
    if (edgeHit) {
      var polysForHover = PolygonTool.getPolygons(_currentPage);
      var hoverPoly = polysForHover[edgeHit.polyIdx];
      var hoverOrient = PolygonTool.edgeOrientation(hoverPoly, edgeHit.edgeIdx);
      var hoverHasCands = !!(hoverPoly && hoverPoly._shrinkCandidates);
      if (hoverOrient && hoverHasCands && !altHeld) {
        if (wrap) wrap.style.cursor = hoverOrient === "horizontal" ? "ns-resize" : "ew-resize";
      } else if (wrap) {
        wrap.style.cursor = "cell";
      }
      return;
    }
  }
  var cursorMap = {
    measure: "crosshair",
    window: "crosshair",
    polyline: "crosshair",
    calibrate: "crosshair",
    ruler: "crosshair",
    gridangle: "crosshair",
    stair: "crosshair",
    stamp: "copy",
    navigate: "default"
  };
  if (wrap) wrap.style.cursor = cursorMap[_currentTool] || "default";
}

/* ── Ruler drawing ─────────────────────────────────────── */

function _drawRulerLine(ctx, p1, p2, lengthM, color, showTicks) {
  var a = Viewer.pdfToCanvas(p1);
  var b = Viewer.pdfToCanvas(p2);
  var dx = b.x - a.x,
    dy = b.y - a.y;
  var len = Math.sqrt(dx * dx + dy * dy);
  if (len < 2) return;

  // Unit vector along the line and perpendicular
  var ux = dx / len,
    uy = dy / len;
  var px = -uy,
    py = ux; // perpendicular

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.fillStyle = color;

  // Main line
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  // End caps (small perpendicular lines)
  var capLen = 8;
  ctx.beginPath();
  ctx.moveTo(a.x + px * capLen, a.y + py * capLen);
  ctx.lineTo(a.x - px * capLen, a.y - py * capLen);
  ctx.moveTo(b.x + px * capLen, b.y + py * capLen);
  ctx.lineTo(b.x - px * capLen, b.y - py * capLen);
  ctx.stroke();

  // Tick marks
  if (showTicks && lengthM !== null && lengthM > 0) {
    // Determine tick interval based on scale system
    var isImperial = _scaleSystem === "imperial";
    var tickM = isImperial ? 0.3048 : 1.0; // 1 foot or 1 metre
    if (lengthM / tickM > 50) tickM *= 5; // avoid too many ticks
    if (lengthM / tickM > 50) tickM *= 2;
    if (lengthM / tickM < 3) tickM /= 2;

    var tickCount = Math.floor(lengthM / tickM);
    var tickLen = 5;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var t = 1; t <= tickCount; t++) {
      var frac = (t * tickM) / lengthM;
      var tx = a.x + dx * frac;
      var ty = a.y + dy * frac;
      ctx.moveTo(tx + px * tickLen, ty + py * tickLen);
      ctx.lineTo(tx - px * tickLen, ty - py * tickLen);
    }
    ctx.stroke();
  }

  // Label at midpoint
  var mx = (a.x + b.x) / 2;
  var my = (a.y + b.y) / 2;
  var labelText = "";
  if (lengthM !== null) {
    var isImp = _scaleSystem === "imperial";
    if (isImp) {
      var totalFt = lengthM * 3.28084;
      var feet = Math.floor(totalFt);
      var inches = Math.round((totalFt - feet) * 12);
      if (inches === 12) {
        feet++;
        inches = 0;
      }
      labelText = feet + "'-" + inches + '"';
    } else {
      labelText = lengthM < 1 ? (lengthM * 1000).toFixed(0) + " mm" : lengthM.toFixed(2) + " m";
    }
  }

  if (labelText) {
    // Offset label to one side of the line
    var labelOffset = 14;
    var lx = mx + px * labelOffset;
    var ly = my + py * labelOffset;

    ctx.font = "bold 14px Helvetica Neue, sans-serif";
    var tw = ctx.measureText(labelText).width;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.beginPath();
    ctx.roundRect(lx - tw / 2 - 6, ly - 10, tw + 12, 22, 4);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(labelText, lx, ly + 5);
  }

  ctx.restore();
}

/** Draw persistent ruler lines for a page. */
function _drawRulers(ctx, pageNum) {
  var rulers = _rulers[pageNum] || [];
  for (var i = 0; i < rulers.length; i++) {
    var r = rulers[i];
    _drawRulerLine(ctx, r.p1, r.p2, r.lengthM, "#ffd700", true);
  }
}

/** Draw the rubber-band preview while placing a ruler or calibrating. */
function _drawRulerPreview(ctx) {
  if (!_rulerStart || !_rulerCurrent) return;
  var pdfLen = Math.sqrt(Math.pow(_rulerCurrent.x - _rulerStart.x, 2) + Math.pow(_rulerCurrent.y - _rulerStart.y, 2));
  var lengthM = ScaleManager.pdfToMetres(_currentPage, pdfLen);
  var color = _currentTool === "ruler" ? "#ffd700" : "#ff8c00"; // gold for ruler, orange for calibrate
  _drawRulerLine(ctx, _rulerStart, _rulerCurrent, lengthM, color, true);
}

// Where a polyline's next vertex lands: ortho, the sheet's grid, another
// run's centreline, the sheet's wall centres, else the quantum from 1/A.
function _wallSnap(pt, shift) {
  var active = PolygonTool.activeVertices();
  var runs = PolygonTool.getPolygons(_currentPage)
    .filter(function (p) {
      return p.type === "polyline" && p.closed && p.vertices.length > 1;
    })
    .map(function (p) {
      return p.vertices;
    });
  return snapWallPoint(pt, {
    prev: active && active.length ? active[active.length - 1] : null,
    ortho: _orthoLock && !shift,
    reach: 12 / (Viewer.getZoom() * (150 / 72)),
    grid: GridTool.getGrid(_currentPage),
    runs: runs,
    sheet: GridTool.sheetTargets(_currentPage),
    quantumPt: _quantumPt(_currentPage)
  });
}

// The polyline's next segment, and what its end snapped to.
function _drawWallPreview(ctx) {
  if (_currentTool !== "polyline" || !_wallCursor) return;
  var c = Viewer.pdfToCanvas(_wallCursor);
  var active = PolygonTool.activeVertices();
  ctx.save();
  if (active && active.length) {
    var a = Viewer.pdfToCanvas(active[active.length - 1]);
    ctx.strokeStyle = "#ff5a5a";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  var held = _wallCursor.how.x !== "free" || _wallCursor.how.y !== "free";
  ctx.strokeStyle = held ? "#0f0" : "#ff5a5a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c.x - 7, c.y);
  ctx.lineTo(c.x + 7, c.y);
  ctx.moveTo(c.x, c.y - 7);
  ctx.lineTo(c.x, c.y + 7);
  ctx.stroke();
  var label = [];
  if (_wallCursor.how.x !== "free" && _wallCursor.how.x !== "quantum") label.push("x " + _wallCursor.how.x);
  if (_wallCursor.how.y !== "free" && _wallCursor.how.y !== "quantum") label.push("y " + _wallCursor.how.y);
  if (label.length) {
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillStyle = "#0f0";
    ctx.fillText(label.join(" \u00b7 "), c.x + 10, c.y - 10);
  }
  ctx.restore();
}

/* ── The Angled Gridline tool ────────────────────────── */

// A point of the angled line: a vertex of the drawing first (Andy: "from one
// vertex to another"), else the walls' rules without ortho (the grid, the
// sheet's wall centres, the quantum).
function _gridAngleSnap(pt) {
  var reach = 12 / (Viewer.getZoom() * (150 / 72));
  var v = VectorSnap.findSnap(_currentPage, pt, reach);
  if (v) return { x: v.x, y: v.y, how: "vertex" };
  var w = snapWallPoint(pt, {
    prev: null,
    ortho: false,
    reach: reach,
    grid: GridTool.getGrid(_currentPage),
    runs: [],
    sheet: GridTool.sheetTargets(_currentPage),
    quantumPt: _quantumPt(_currentPage)
  });
  var how = [];
  if (w.how.x !== "free" && w.how.x !== "quantum") how.push("x " + w.how.x);
  if (w.how.y !== "free" && w.how.y !== "quantum") how.push("y " + w.how.y);
  return { x: w.x, y: w.y, how: how.join(" \u00b7 ") };
}

function _handleGridAngleClick(pt) {
  if (!_currentPage) return;
  var p = _gridAngleSnap(pt);
  if (!_gridAngleP1) {
    _gridAngleP1 = { x: p.x, y: p.y };
    setStatus("Angled gridline: click its second point (Esc cancels)", "busy");
    Viewer.requestRedraw();
    return;
  }
  var p1 = _gridAngleP1;
  _gridAngleP1 = null;
  var r = GridTool.addAngledLine(_currentPage, p1, { x: p.x, y: p.y });
  if (r.error) setStatus(r.error, "error");
  Viewer.requestRedraw();
}

function _drawGridAnglePreview(ctx) {
  if (_currentTool !== "gridangle" || !_gridAngleCursor) return;
  var c = Viewer.pdfToCanvas(_gridAngleCursor);
  ctx.save();
  if (_gridAngleP1) {
    var a = Viewer.pdfToCanvas(_gridAngleP1);
    ctx.strokeStyle = "#e040fb"; // the angled line's colour (js/grid-tool.mjs)
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 4, 3, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#e040fb";
    ctx.beginPath();
    ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // its angle off square, as the line will be said
    var dx = Math.abs(_gridAngleCursor.x - _gridAngleP1.x);
    var dy = Math.abs(_gridAngleCursor.y - _gridAngleP1.y);
    if (dx || dy) {
      var off = (Math.atan2(Math.min(dx, dy), Math.max(dx, dy)) * 180) / Math.PI;
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.fillStyle = "#e040fb";
      ctx.fillText(off.toFixed(2) + "\u00b0 off square", c.x + 10, c.y + 18);
    }
  }
  var held = !!_gridAngleCursor.how;
  ctx.strokeStyle = held ? "#0f0" : "#e040fb";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c.x - 7, c.y);
  ctx.lineTo(c.x + 7, c.y);
  ctx.moveTo(c.x, c.y - 7);
  ctx.lineTo(c.x, c.y + 7);
  ctx.stroke();
  if (held) {
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillStyle = "#0f0";
    ctx.fillText(_gridAngleCursor.how, c.x + 10, c.y - 10);
  }
  ctx.restore();
}

/* ── Doors in runs (js/door-plan.mjs) ─────────────────── */

function _quantumPt(pageNum) {
  var units = _pageUnits(pageNum);
  // whole mm on every sheet, the description's quantum (Andy 2026-12-08)
  return units ? 0.001 * units.pdfUnitsPerMetre : null;
}

function _doorLattice() {
  return latticeOf(GridTool.getGrid(_currentPage), _quantumPt(_currentPage));
}

// the sheet's interior runs, the doors' hosts
function _doorRuns() {
  return PolygonTool.getPolygons(_currentPage)
    .filter(function (p) {
      return p.type === "polyline" && p.closed && p.component === "wall_interior" && p.vertices.length > 1;
    })
    .map(function (p) {
      return { id: p.id, vertices: p.vertices };
    });
}

// A hinge under the pointer: on the nearest run within reach (half a thick
// wall, at least 12 px), at a drawing point (a jamb line) if one is near,
// its position along the run on the quantum.
function _doorHingeAt(pt) {
  var upm = _upm(_currentPage);
  var px = 12 / (Viewer.getZoom() * (150 / 72));
  var host = hostAt(_doorRuns(), pt, Math.max(px, upm ? 0.15 * upm : 0));
  if (!host) return null;
  var snap = VectorSnap.findSnap(_currentPage, pt, px);
  var on = onCentreline(snap ? { x: snap.x, y: snap.y } : pt, host.a, host.b, _doorLattice());
  return { host: host.id, a: host.a, b: host.b, hinge: on };
}

function _doorWidthPt() {
  var prod = productOf(_doorProduct) || DOOR_PRODUCTS[0];
  var upm = _upm(_currentPage);
  return widthOnQuantum(prod.width_m * (upm || 72 / 0.0254 / 48), _doorLattice());
}

// The door tool's clicks on a run. Returns true when it took the click.
function _handlePlanDoorClick(e, pt, hitRadius) {
  if (_doorHinge) {
    // click 2: the quarter it swings into
    var d = placeDoor(_doorHinge.hinge, _doorHinge.a, _doorHinge.b, pt, _doorWidthPt());
    var prod = productOf(_doorProduct) || DOOR_PRODUCTS[0];
    PolygonTool.addPlanDoor(_currentPage, d.hinge, d.strike, {
      host: _doorHinge.host,
      toward: d.toward,
      product: prod.id,
      height_m: prod.height_m
    });
    _doorHinge = null;
    _doorCursor = _doorHingeAt(pt);
    ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus("Door placed: pull its white node to stretch it. Click a run for the next hinge.", "ready");
    return true;
  }
  if (PolygonTool.isDrawing() || _rectStart || _stairDraw) return false;
  // a door's own node: let the drag take it
  var hit = PolygonTool.hitTestVertex(_currentPage, pt, hitRadius, { skipPolylines: true });
  if (hit && hit.poly.type === "plan_door") return false;
  var h = _doorHingeAt(pt);
  if (!h) return false; // not on a run: the door tool's opening, as before
  _doorHinge = h;
  _doorCursor = { pointer: pt };
  Viewer.requestRedraw();
  setStatus("Hinge set. Click in the quarter the door swings into (Esc cancels).", "busy");
  return true;
}

function _drawDoorPreview(ctx) {
  if (_currentTool !== "door" || !_doorCursor) return;
  if (_doorHinge) {
    var d = placeDoor(_doorHinge.hinge, _doorHinge.a, _doorHinge.b, _doorCursor.pointer, _doorWidthPt());
    PolygonTool.drawPlanDoor(ctx, d.hinge, d.strike, d.toward, { preview: true, nodes: true });
    return;
  }
  // before click 1: where the hinge would land
  var c = Viewer.pdfToCanvas(_doorCursor.hinge);
  ctx.save();
  ctx.strokeStyle = DOOR_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillStyle = DOOR_EDGE;
  ctx.fillText("hinge", c.x + 10, c.y - 10);
  ctx.restore();
}

function setDoorProduct(id) {
  if (productOf(id)) _doorProduct = id;
}

/* ── Windows on the plan (js/plan-window.mjs, Phase 2a) ── */

// A jamb under the pointer: on the nearest floor edge within reach (12 px, at least 0.15 m), at a drawing's point
// (a jamb line) if one is near, its position along the edge on the quantum.
function _winJambAt(pt) {
  var upm = _upm(_currentPage);
  var px = 12 / (Viewer.getZoom() * (150 / 72));
  var snap = VectorSnap.findSnap(_currentPage, pt, px);
  return jambAt(
    floorRings(PolygonTool.getPolygons(_currentPage)),
    pt,
    Math.max(px, upm ? 0.15 * upm : 0),
    snap ? { x: snap.x, y: snap.y } : null,
    _doorLattice()
  );
}

// The window tool's clicks on a floor's edge. Returns true when it took the click.
function _handlePlanWindowClick(e, pt, hitRadius) {
  if (_winJamb) {
    var px = 12 / (Viewer.getZoom() * (150 / 72));
    var snap = VectorSnap.findSnap(_currentPage, pt, px);
    var b = secondJamb(_winJamb, snap ? { x: snap.x, y: snap.y } : pt, _doorLattice());
    var q = _quantumPt(_currentPage) || 1e-3;
    if (Math.hypot(b.x - _winJamb.at.x, b.y - _winJamb.at.y) < q) {
      setStatus("Its second jamb is on its first: click the other jamb along the same edge (Esc cancels)", "error");
      return true;
    }
    PolygonTool.addPlanWindow(_currentPage, _winJamb.at, b, { host: _winJamb.host, tag: _winTag });
    _winJamb = null;
    _winCursor = _winJambAt(pt);
    ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus(
      _winTag
        ? "Window " + _winTag + " placed: pull a node to stretch it. Click a floor edge for the next."
        : "Window placed, untagged (red): type its tag in the list, or the toolbar's Tag for the next ones",
      _winTag ? "ready" : "warning"
    );
    return true;
  }
  if (PolygonTool.isDrawing() || _rectStart || _stairDraw) return false;
  // a window's own node: let the drag take it
  var hit = PolygonTool.hitTestVertex(_currentPage, pt, hitRadius, { skipPolylines: true });
  if (hit && hit.poly.type === "plan_window") return false;
  var j = _winJambAt(pt);
  if (!j) return false; // not on a floor's edge: the window tool's opening, as before
  _winJamb = j;
  _winCursor = { pointer: pt };
  Viewer.requestRedraw();
  setStatus("Jamb set. Click the other jamb along the same edge (Esc cancels).", "busy");
  return true;
}

function _drawWindowPreview(ctx) {
  if (_currentTool !== "window" || !_winCursor) return;
  if (_winJamb) {
    var b = secondJamb(_winJamb, _winCursor.pointer, _doorLattice());
    PolygonTool.drawPlanWindow(ctx, _winJamb.at, b, { preview: true, nodes: true, untagged: !_winTag });
    return;
  }
  // before click 1: where the jamb would land
  var c = Viewer.pdfToCanvas(_winCursor.at);
  ctx.save();
  ctx.strokeStyle = WIN_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// The toolbar's Tag: the tag the next windows placed on the plan take
function setPlanWindowTag(text) {
  _winTag = tidyTag(text);
  setStatus(_winTag ? "The next windows are " + _winTag : "The next windows are untagged", "ready");
}

function toggleOrtho() {
  _orthoLock = !_orthoLock;
  var b = document.getElementById("ortho-toggle");
  if (b) b.classList.toggle("active", _orthoLock);
  setStatus(_orthoLock ? "Ortho on: polylines run square (Shift releases)" : "Ortho off", "ready");
}

function _drawSnapIndicator(ctx) {
  if (!_snapTarget) return;
  var p = Viewer.pdfToCanvas(_snapTarget);
  ctx.save();

  if (_snapTarget.type === "endpoint") {
    // Square indicator for endpoint snap
    ctx.strokeStyle = "#ff0";
    ctx.lineWidth = 2;
    var s = 8;
    ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
    // Crosshair
    ctx.beginPath();
    ctx.moveTo(p.x - s - 3, p.y);
    ctx.lineTo(p.x + s + 3, p.y);
    ctx.moveTo(p.x, p.y - s - 3);
    ctx.lineTo(p.x, p.y + s + 3);
    ctx.stroke();
  } else {
    // X indicator for line snap
    ctx.strokeStyle = "#0f0";
    ctx.lineWidth = 2;
    var r = 6;
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y - r);
    ctx.lineTo(p.x + r, p.y + r);
    ctx.moveTo(p.x + r, p.y - r);
    ctx.lineTo(p.x - r, p.y + r);
    ctx.stroke();
    // Circle
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function _drawRectPreview(ctx) {
  if (!_rectStart || !_rectCurrent) return;
  var p1 = Viewer.pdfToCanvas(_rectStart);
  var p2 = Viewer.pdfToCanvas(_rectCurrent);
  var x = Math.min(p1.x, p2.x);
  var y = Math.min(p1.y, p2.y);
  var w = Math.abs(p2.x - p1.x);
  var h = Math.abs(p2.y - p1.y);

  var isWin = _currentTool === "window";
  var isDoor = _currentTool === "door";
  var edgeCol = isDoor ? DOOR_EDGE : isWin ? WIN_EDGE : AREA_EDGE;
  var fillCol = isDoor ? DOOR_FILL : isWin ? WIN_FILL : AREA_FILL;

  ctx.save();
  ctx.strokeStyle = edgeCol;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.fillStyle = fillCol;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  // Show live dimensions if calibrated
  if (ScaleManager.isCalibrated(_currentPage)) {
    var dx = Math.abs(_rectCurrent.x - _rectStart.x);
    var dy = Math.abs(_rectCurrent.y - _rectStart.y);
    var widthM = ScaleManager.pdfToMetres(_currentPage, dx);
    var heightM = ScaleManager.pdfToMetres(_currentPage, dy);
    var areaM2 = widthM * heightM;
    if (areaM2 > 0.01) {
      var label = areaM2.toFixed(1) + " m\u00B2";
      ctx.setLineDash([]);
      ctx.font = "bold 18px Helvetica Neue, sans-serif";
      var tw = ctx.measureText(label).width;
      var cx = x + w / 2;
      var cy = y + h / 2;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2 - 8, cy - 12, tw + 16, 26, 4);
      ctx.fill();
      ctx.fillStyle = edgeCol;
      ctx.textAlign = "center";
      ctx.fillText(label, cx, cy + 7);
    }
  }

  ctx.restore();
}

/* ── Toolbar ──────────────────────────────────────────── */

function _bindToolbar() {
  for (var i = 0; i < els.toolBtns.length; i++) {
    els.toolBtns[i].addEventListener("click", function () {
      setTool(this.dataset.tool);
    });
  }
}

function setTool(tool) {
  if (tool !== "stamp" || _currentTool !== "stamp") {
    _stamp = null;
    _stampCursor = null;
  }
  _currentTool = tool;
  _doorHinge = null;
  _winJamb = null;
  _winCursor = null;
  _gridAngleP1 = null;
  if (tool === "gridangle") setStatus("Angled gridline: click two points along it, a vertex to a vertex", "busy");
  if (tool !== "stair") {
    _stairDraw = null;
    _stairCursor = null;
    _stairRefusal = null;
  }
  if (tool === "stair")
    setStatus(
      "Stair: click the end of its FIRST riser (inside a traced floor), then pull the treads out the way it climbs, to the top landing",
      "busy"
    );
  _doorCursor = null;
  var dp = document.getElementById("door-product");
  if (dp) dp.style.display = tool === "door" ? "" : "none";
  var wt = document.getElementById("plan-window-tag");
  if (wt) wt.style.display = tool === "window" ? "" : "none";
  if (tool === "stamp") setStatus("Same size as\u2026: click the window or door to copy", "busy");
  for (var i = 0; i < els.toolBtns.length; i++) {
    els.toolBtns[i].classList.toggle("active", els.toolBtns[i].dataset.tool === tool);
  }
  var viewer = document.getElementById("viewer-container");
  var cursorMap = {
    measure: "crosshair",
    window: "crosshair",
    polyline: "crosshair",
    calibrate: "crosshair",
    ruler: "crosshair",
    gridangle: "crosshair",
    stair: "crosshair",
    stamp: "copy",
    navigate: "default"
  };
  var wrap = document.getElementById("viewer-wrap");
  if (wrap) wrap.style.cursor = cursorMap[tool] || "default";
  // Repopulate the component-tag options for the new tool (measure vs polyline
  // have different taxonomies; other tools hide the selects entirely).
  _rebuildComponentTagSelect();
}

/* ── Undo / Redo — one order across polygons, rulers and the grid (⌘Z / ⇧⌘Z, Edit menu) ── */

// A grid step on another page is undone there, and said so.
// Edit ▸ Copy Grids (Andy 2026-12-09): the nearest earlier page's grid pasted
// onto this page where it stands on the sheet (GridTool.copyGrid), so grid A is
// one line on every sheet, each family moved whole to this sheet's own lines
// when the sheets do not register. From a page of this page's class (plan,
// elevation …) and scale; refused when the sheets differ in size.
function _sheetName(pg) {
  var d = ProjectStore.getPage(pg) || {};
  var id = d.sheetId;
  return "page " + pg + (id ? " (" + id + ")" : "");
}

function copyGrids() {
  var to = _currentPage;
  if (!to) return;
  var kind = (ProjectStore.getPage(to) || {}).classification || null;
  var ratio = ScaleManager.getRatio(to);
  var from = 0;
  var skipped = [];
  for (var p = to - 1; p >= 1 && !from; p--) {
    if (!GridTool.getGrid(p)) continue;
    var pk = (ProjectStore.getPage(p) || {}).classification || null;
    var pr = ScaleManager.getRatio(p);
    if (kind && pk && pk !== kind) continue; // a plan's grid on plans, an elevation's on elevations
    if (ratio && pr && Math.abs(pr - ratio) > 1e-6 * ratio) {
      skipped.push(_sheetName(p) + " is " + ScaleManager.getRatioLabel(p));
      continue;
    }
    from = p;
  }
  if (!from) {
    setStatus(
      "Copy Grids: no earlier " +
        (kind ? kind + " " : "") +
        "page" +
        (ratio ? " at " + ScaleManager.getRatioLabel(to) : "") +
        " has grid lines" +
        (skipped.length ? " (" + skipped.join("; ") + ")" : ""),
      "error"
    );
    return;
  }
  Promise.all([Loader.getPageSize(from), Loader.getPageSize(to)]).then(function (s) {
    if (_currentPage !== to) return;
    if (Math.abs(s[0].width - s[1].width) > 1 || Math.abs(s[0].height - s[1].height) > 1) {
      var sz = function (z) {
        return Math.round(z.width) + " \u00D7 " + Math.round(z.height) + " pt";
      };
      setStatus(
        "Copy Grids: " +
          _sheetName(from) +
          " is " +
          sz(s[0]) +
          ", this page " +
          sz(s[1]) +
          ": the sheets differ in size",
        "error"
      );
      return;
    }
    var had = GridTool.getGrid(to);
    var r = GridTool.copyGrid(from, to);
    if (!r) return;
    var moved = function (d, ways) {
      if (!d) return null;
      var m = ScaleManager.pdfToMetres(to, Math.abs(d));
      var mm = m !== null ? Math.round(m * 1000) : null;
      return (
        (mm === null ? Math.abs(d).toFixed(2) + " pt" : mm < 1 ? "under 1 mm" : mm + " mm") + " " + ways[d > 0 ? 1 : 0]
      );
    };
    var said = [];
    var off = false;
    if (r.shift) {
      var a = moved(r.shift.num, ["left", "right"]);
      var b = moved(r.shift.let, ["up", "down"]);
      if (a) said.push("numbers moved " + a);
      if (b) said.push("letters moved " + b);
      if (!a && !b) said.push("where it stood on the sheet");
      said.push(r.on + " of " + r.of + " square lines on this sheet's lines");
      off = r.of > 0 && r.on * 2 < r.of;
    } else said.push("where it stood on the sheet (this sheet's lines not read yet)");
    if (off) said.push("most do not stand on this sheet's lines: check it, or \u2318Z");
    setStatus(
      "Grid copied from " +
        _sheetName(from) +
        ": " +
        r.lines +
        " line" +
        (r.lines > 1 ? "s" : "") +
        (had ? ", replacing this page's " + had.lines.length : "") +
        " \u00B7 " +
        said.join(" \u00B7 ") +
        (off ? "" : " \u00B7 \u2318Z undoes it"),
      off ? "error" : "ready"
    );
  });
}

function _gridStep(pg, what) {
  if (pg == null) return;
  setStatus(what + " grid" + (pg !== _currentPage ? " (page " + pg + ")" : ""), "ready");
}

function undo() {
  if (_undoOrder.length === 0) return;
  var lastType = _undoOrder.pop();
  _redoOrder.push(lastType);
  if (lastType === "grid") {
    _gridStep(GridTool.undo(), "Undo");
  } else if (lastType === "ruler") {
    var rulerPg = _undoRuler();
    if (rulerPg !== false) ProjectStore.saveRulers(rulerPg, _rulers[rulerPg] || []);
    Viewer.requestRedraw();
    setStatus("Undo ruler", "ready");
  } else {
    // the store too: the description and the saved project read it (an undone change stayed in it until then)
    var undonePg = PolygonTool.undo();
    if (undonePg !== false) ProjectStore.savePolygons(undonePg, PolygonTool.getPolygons(undonePg));
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus("Undo", "ready");
  }
}

function redo() {
  if (_redoOrder.length === 0) return;
  var lastType = _redoOrder.pop();
  _undoOrder.push(lastType);
  if (lastType === "grid") {
    _gridStep(GridTool.redo(), "Redo");
  } else if (lastType === "ruler") {
    var redoPg = _redoRuler();
    if (redoPg !== false) ProjectStore.saveRulers(redoPg, _rulers[redoPg] || []);
    Viewer.requestRedraw();
    setStatus("Redo ruler", "ready");
  } else {
    var redonePg = PolygonTool.redo();
    if (redonePg !== false) ProjectStore.savePolygons(redonePg, PolygonTool.getPolygons(redonePg));
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus("Redo", "ready");
  }
}

/* ── Keyboard ─────────────────────────────────────────── */

function _bindKeyboard() {
  document.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    // Undo: Cmd+Z / Ctrl+Z; Redo: Cmd+Shift+Z / Ctrl+Shift+Z (also Edit ▸ Undo / Redo)
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }

    // Tab on a stair in hand steps its start landing round the first click
    if (e.key === "Tab" && _currentTool === "stair" && _stairTab()) {
      e.preventDefault();
      return;
    }

    switch (e.key) {
      case "Enter":
        // Finalize in-progress polyline. Polylines don't auto-close on
        // first-vertex snap like polygons, so they need an explicit end key.
        if (PolygonTool.isDrawing() && _currentTool === "polyline") {
          PolygonTool.closePolygon();
          _onPolygonComplete({ type: "polyline" });
          Viewer.requestRedraw();
        }
        break;
      case "Escape":
        if (GridTool.cancel()) break;
        if (_gridAngleP1) {
          _gridAngleP1 = null;
          Viewer.requestRedraw();
          setStatus("Angled gridline cancelled", "ready");
          break;
        }
        if (_doorHinge) {
          _doorHinge = null;
          _doorCursor = null;
          Viewer.requestRedraw();
          setStatus("Door cancelled", "ready");
          break;
        }
        if (_winJamb) {
          _winJamb = null;
          _winCursor = null;
          Viewer.requestRedraw();
          setStatus("Window cancelled", "ready");
          break;
        }
        // Cascade: cancel the most immediate in-progress action
        // 0a. Summary table open? Close it.
        if (document.getElementById("summary-panel").classList.contains("visible")) {
          closeSummaryTable();
          break;
        }
        // 0b. Scale feedback dialogue open? Close it.
        if (document.getElementById("scale-feedback-panel").classList.contains("visible")) {
          closeScaleFeedback();
          break;
        }
        // 1. Scale panel open? Close it.
        if (document.getElementById("scale-panel").classList.contains("visible")) {
          closeScalePanel();
          setStatus("Scale panel closed", "ready");
          break;
        }
        // 2. Ruler in progress? Cancel it.
        if (_rulerStart) {
          _rulerStart = null;
          _rulerCurrent = null;
          Viewer.requestRedraw();
          setStatus("Ruler cancelled", "ready");
          break;
        }
        // 3. A stair in hand? Step back one click.
        if (_stairDraw) {
          _stairBack();
          break;
        }
        // 3. Rectangle in progress? Cancel it.
        if (_rectStart) {
          _rectStart = null;
          _rectCurrent = null;
          Viewer.requestRedraw();
          setStatus("Rectangle cancelled", "ready");
          break;
        }
        // 3. Polygon being drawn? Delete the in-progress polygon.
        if (PolygonTool.isDrawing()) {
          PolygonTool.deleteLastPolygon(_currentPage);
          Viewer.requestRedraw();
          setStatus("Polygon cancelled", "ready");
          break;
        }
        // 4. Calibration first-point set? Cancel it.
        if (_calibPoint1) {
          _calibPoint1 = null;
          _pendingRatio = null;
          setStatus("Calibration cancelled", "ready");
          setTool("navigate");
          break;
        }
        // 5. If in a tool mode, return to navigate
        if (_currentTool !== "navigate") {
          setTool("navigate");
          setStatus("", "ready");
          break;
        }
        break;
      case "Delete":
      case "Backspace":
        // Shift+Delete: clear all rulers on current page
        if (e.shiftKey && _rulers[_currentPage] && _rulers[_currentPage].length > 0) {
          _pushRulerUndo(_currentPage);
          _undoOrder.push("ruler");
          _redoOrder = [];
          var count = _rulers[_currentPage].length;
          _rulers[_currentPage] = [];
          ProjectStore.saveRulers(_currentPage, []);
          Viewer.requestRedraw();
          setStatus(count + " ruler" + (count > 1 ? "s" : "") + " cleared", "ready");
          break;
        }
        // Delete last ruler if in ruler mode, otherwise last polygon
        if (_currentTool === "ruler" && _rulers[_currentPage] && _rulers[_currentPage].length > 0) {
          _pushRulerUndo(_currentPage);
          _undoOrder.push("ruler");
          _redoOrder = [];
          _rulers[_currentPage].pop();
          ProjectStore.saveRulers(_currentPage, _rulers[_currentPage]);
          Viewer.requestRedraw();
          setStatus("Ruler deleted", "ready");
          break;
        }
        if (!PolygonTool.isDrawing()) {
          PolygonTool.deleteLastPolygon(_currentPage);
          _refreshMeasurements();
          Viewer.requestRedraw();
          setStatus("Polygon deleted", "ready");
        }
        break;
      case "d":
        autoDetect();
        break;
      case "a":
        autoCalibrate();
        break;
      case "o":
        tightenOculus();
        break;
      case "l":
        setTool("ruler");
        break;
      case "s":
        openScalePanel();
        break;
      case "m":
        setTool("measure");
        break;
      case "w":
        setTool("window");
        break;
      case "e":
        setTool("door");
        break;
      case "p":
        setTool("polyline");
        break;
      case "g":
        setTool("gridangle");
        break;
      case "t":
        setTool("stair");
        break;
      case "k":
        setTool("stamp");
        break;
      case "r":
        setMeasureMethod(_measureMethod === "polygon" ? "rectangle" : "polygon");
        setTool("measure");
        setStatus("Measure: " + _measureMethod, "ready");
        break;
      case "c":
        setTool("calibrate");
        break;
      case "v":
        setTool("navigate");
        break;
      case "f":
        Viewer.zoomFit();
        break;
      case "ArrowRight":
      case "PageDown":
        e.preventDefault();
        nextPage();
        break;
      case "ArrowLeft":
      case "PageUp":
        e.preventDefault();
        prevPage();
        break;
      case "+":
      case "=":
        Viewer.zoomIn();
        break;
      case "-":
        Viewer.zoomOut();
        break;
    }
  });
}

/* ── Thumbnails ───────────────────────────────────────── */

function _buildThumbnailPlaceholders(pageCount) {
  els.thumbStrip.innerHTML = "";
  for (var p = 1; p <= pageCount; p++) {
    var wrapper = document.createElement("div");
    wrapper.className = "thumb-wrapper";
    wrapper.dataset.page = p;
    var canvas = document.createElement("canvas");
    canvas.className = "thumb-canvas";
    canvas.width = 120;
    canvas.height = 85;
    var label = document.createElement("span");
    label.className = "thumb-label";
    label.textContent = "Page " + p;
    wrapper.appendChild(canvas);
    wrapper.appendChild(label);
    els.thumbStrip.appendChild(wrapper);
    wrapper.addEventListener("click", function () {
      goToPage(parseInt(this.dataset.page, 10));
    });
  }
}

function _updateThumbnailLabels(classResults) {
  var wrappers = els.thumbStrip.querySelectorAll(".thumb-wrapper");
  for (var i = 0; i < classResults.length; i++) {
    var cr = classResults[i];
    if (wrappers[cr.pageNum - 1]) {
      var lbl = wrappers[cr.pageNum - 1].querySelector(".thumb-label");
      lbl.textContent = cr.sheetId || "Page " + cr.pageNum;
      lbl.title = cr.sheetTitle || "";
    }
  }
}

function _highlightThumb(pageNum) {
  var wrappers = els.thumbStrip.querySelectorAll(".thumb-wrapper");
  for (var i = 0; i < wrappers.length; i++) {
    wrappers[i].classList.toggle("active", parseInt(wrappers[i].dataset.page, 10) === pageNum);
  }
}

/* ── Info panels ──────────────────────────────────────── */

// Facing of a wall, set in the summary table beside its tag (Andy 2026-11-25:
// "Since the table already presents a surface to the user to tag the wall ...
// any windows a given wall hosts are included in the same orientation").
var FACINGS = ["North", "NorthEast", "East", "SouthEast", "South", "SouthWest", "West", "NorthWest"];
function _renderFacingSelect(polyIdx, pageNum, current, isWall) {
  if (!isWall) return "<td class='facing-cell'></td>";
  var html =
    "<td class='facing-cell'><select class='summary-facing-select bw-inline-select' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'><option value=''>\u2014</option>";
  for (var i = 0; i < FACINGS.length; i++) {
    html +=
      "<option value='" +
      FACINGS[i] +
      "'" +
      (current === FACINGS[i] ? " selected" : "") +
      ">" +
      FACINGS[i] +
      "</option>";
  }
  return html + "</select></td>";
}

function _updateSheetInfo(pageData) {
  if (!pageData) {
    els.sheetInfo.innerHTML = "";
    return;
  }
  els.sheetInfo.classList.remove("editing");
  var html = "<strong>" + _esc(pageData.sheetId || "\u2014") + "</strong>";
  var cls = pageData.classification || "other";
  html +=
    " <button type='button' class='sheet-class sheet-class-chip tag-" +
    cls +
    (pageData.sheet_by_hand ? " by-hand" : "") +
    "' title='" +
    (pageData.sheet_by_hand ? "Set by hand. " : "") +
    "Click to set the class and title of this sheet'>" +
    cls +
    "</button>";
  if (pageData.sheetTitle) html += "<br>" + _esc(pageData.sheetTitle);

  // Scale badge — three states
  var pageNum = pageData.pageNum;
  var scaleState = ScaleManager.getState(pageNum);
  var ratioLabel = ScaleManager.getRatioLabel(pageNum) || "";

  if (scaleState === "verified") {
    html += "<br><span class='scale-badge scale-verified'>" + ratioLabel + " \u2713</span>";
  } else if (scaleState === "accepted") {
    html += "<br><span class='scale-badge scale-accepted'>" + ratioLabel + " \u2713</span>";
    html += " <span class='to-hint'>C to verify</span>";
  } else if (scaleState === "pending") {
    html += "<br><span class='scale-badge scale-pending'>" + ratioLabel + " ?</span>";
    html += " <span class='to-hint'>Press S</span>";
  } else {
    html += "<br><span class='scale-badge scale-none'>No scale</span>";
  }

  // Legacy: show raw detection if present
  if (pageData.scale) {
  }
  els.sheetInfo.innerHTML = html;
}

// The class chip: a sheet's class and title set by hand, for a set whose title
// block the classifier can't read. The class decides Auto-Detect (plans and
// elevations) and its tag, and the description export's elevations / sections.
var SHEET_CLASSES = [
  "plan",
  "elevation",
  "section",
  "site",
  "detail",
  "schedule",
  "general",
  "structural",
  "mechanical",
  "electrical",
  "plumbing",
  "interior",
  "3d",
  "other"
];

function _openSheetEditor(pageNum) {
  var page = ProjectStore.getPage(pageNum);
  if (!page) return;
  var cls = page.classification || "other";
  var html = "<strong>" + _esc(page.sheetId || "\u2014") + "</strong> <select class='sheet-class-select'>";
  SHEET_CLASSES.forEach(function (c) {
    html += "<option value='" + c + "'" + (c === cls ? " selected" : "") + ">" + c + "</option>";
  });
  html +=
    "</select><br><input type='text' class='sheet-title-input' placeholder='Title' value='" +
    _esc(page.sheetTitle || "") +
    "' /><br><button type='button' class='sheet-edit-done'>Done</button> " +
    "<button type='button' class='sheet-edit-read' title='Read the class and title from the sheet again'>From the sheet</button>";
  els.sheetInfo.classList.add("editing");
  els.sheetInfo.innerHTML = html;
  els.sheetInfo.querySelector(".sheet-title-input").focus();
}

function _applySheetEditor(pageNum) {
  var sel = els.sheetInfo.querySelector(".sheet-class-select");
  var input = els.sheetInfo.querySelector(".sheet-title-input");
  if (!sel || !input) return;
  ProjectStore.setSheetByHand(pageNum, sel.value, input.value.trim());
  _afterSheetChange(pageNum);
  setStatus("Sheet set by hand: " + sel.value + (input.value.trim() ? " \u2014 " + input.value.trim() : ""), "ready");
}

function _readSheetAgain(pageNum) {
  SheetClassifier.classifyPage(pageNum).then(function (r) {
    ProjectStore.setClassifications([r]);
    _afterSheetChange(pageNum);
    setStatus(
      "Read from the sheet: " + (r.classification || "other") + (r.sheetTitle ? " \u2014 " + r.sheetTitle : ""),
      "ready"
    );
  });
}

function _afterSheetChange(pageNum) {
  var page = ProjectStore.getPage(pageNum);
  if (PolygonTool.getPolygons(pageNum).length) ProjectStore.savePolygons(pageNum, PolygonTool.getPolygons(pageNum));
  _updateThumbnailLabels([{ pageNum: pageNum, sheetId: page.sheetId, sheetTitle: page.sheetTitle }]);
  if (pageNum === _currentPage) _updateSheetInfo(page);
}

function _wireSheetEditor() {
  els.sheetInfo.addEventListener("click", function (e) {
    if (e.target.closest(".sheet-class-chip")) _openSheetEditor(_currentPage);
    else if (e.target.closest(".sheet-edit-done")) _applySheetEditor(_currentPage);
    else if (e.target.closest(".sheet-edit-read")) _readSheetAgain(_currentPage);
  });
  // The editor's keys are its own: Enter sets, Esc leaves; no tool shortcuts.
  els.sheetInfo.addEventListener("keydown", function (e) {
    if (!els.sheetInfo.classList.contains("editing")) return;
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      _applySheetEditor(_currentPage);
    } else if (e.key === "Escape") {
      _updateSheetInfo(ProjectStore.getPage(_currentPage));
    }
  });
}

function _updateScaleLabel() {
  var state = ScaleManager.getState(_currentPage);
  var label = ScaleManager.getRatioLabel(_currentPage) || "";

  if (state === "verified") {
    els.scaleLabel.textContent = label + " \u2713 verified";
    els.scaleLabel.style.color = "var(--accent-lit)";
  } else if (state === "accepted") {
    els.scaleLabel.textContent = label + " \u2713";
    els.scaleLabel.style.color = "var(--gold)"; // the theme's gold: the literal was 1.7:1 on light's bar
  } else if (state === "pending") {
    els.scaleLabel.textContent = label + " ?";
    els.scaleLabel.style.color = "var(--text-dim)";
  } else {
    els.scaleLabel.textContent = "No scale";
    els.scaleLabel.style.color = "";
  }
}

function _refreshMeasurements() {
  _updateMeasurements();
  _refreshScheduleUse(); // a window placed, deleted, undone or retyped changes the schedule's counts
}

function _updateMeasurements() {
  var assoc = PolygonTool.buildAssociationMap(_currentPage);
  var walls = assoc.walls;
  var orphans = assoc.orphanWindows;

  // Polylines — collected separately since they have length-only measurements.
  var allMeas = PolygonTool.getAllMeasurements(_currentPage);
  var polylines = [];
  var planDoors = [];
  var planWindows = [];
  var stairHoles = [];
  var allPolys = PolygonTool.getPolygons(_currentPage);
  allPolys.forEach(function (p, i) {
    if (p.type === "plan_door") planDoors.push({ poly: p, polyIdx: i });
    if (p.type === "plan_window") planWindows.push({ poly: p, polyIdx: i });
    if (p.type === "stair_hole") stairHoles.push({ poly: p, polyIdx: i });
  });
  for (var pi = 0; pi < allMeas.length; pi++) {
    if (allMeas[pi].type === "polyline") {
      // Find the raw array index for delete/rename wiring.
      for (var pj = 0; pj < allPolys.length; pj++) {
        if (allPolys[pj].id === allMeas[pi].id) {
          polylines.push({ measurement: allMeas[pi], polyIdx: pj });
          break;
        }
      }
    }
  }

  if (
    walls.length === 0 &&
    orphans.length === 0 &&
    polylines.length === 0 &&
    planDoors.length === 0 &&
    planWindows.length === 0 &&
    stairHoles.length === 0
  ) {
    els.measurePanel.innerHTML =
      "<p class='empty'>No measurements on this page.<br><span class='to-hint'>Press <b>M</b> to measure areas, <b>W</b> for windows, <b>P</b> for polylines.</span></p>";
    return;
  }

  var hasScale =
    (walls.length > 0 && walls[0].measurement.calibrated) ||
    (orphans.length > 0 && orphans[0].measurement.calibrated) ||
    (polylines.length > 0 && polylines[0].measurement.calibrated);
  var html = "";
  var netTotalM2 = 0,
    netTotalFt2 = 0;

  // ── Wall / Area rows ──
  if (walls.length > 0) {
    html += "<div class='measure-header'>Areas</div>";
    html += "<table><thead><tr><th>Label</th>";
    if (hasScale) {
      html += "<th>m\u00B2</th><th>ft\u00B2</th>";
    } else {
      html += "<th colspan='2' class='to-no-scale'>No scale \u2014 press S</th>";
    }
    html += "<th></th></tr></thead><tbody>";

    for (var a = 0; a < walls.length; a++) {
      var wall = walls[a];
      var wm = wall.measurement;
      var hasChildren = wall.children.length > 0;

      // Compute net area for this wall
      var wallNetM2 = wm.areaM2;
      var wallNetFt2 = wm.areaFt2;
      if (hasChildren && wm.areaM2 !== null) {
        for (var ci = 0; ci < wall.children.length; ci++) {
          var ch = wall.children[ci].measurement;
          if (ch.areaM2 !== null) {
            if (ch.mode !== "add") {
              wallNetM2 -= ch.areaM2;
              wallNetFt2 -= ch.areaFt2;
            } else {
              wallNetM2 += ch.areaM2;
              wallNetFt2 += ch.areaFt2;
            }
          }
        }
      }

      // Wall row — shows net area if it has children, gross otherwise
      var chevron = hasChildren
        ? "<span class='wall-toggle' data-wall-idx='" + a + "' data-expanded='0'>\u25B6</span> "
        : "";
      var netSuffix = hasChildren ? " <span class='net-label'>net</span>" : "";
      html +=
        "<tr><td class='label-cell' data-poly-idx='" +
        wall.polyIdx +
        "' title='Click to rename'>" +
        chevron +
        wm.label +
        netSuffix +
        "</td>";
      if (allPolys[wall.polyIdx] && allPolys[wall.polyIdx].component === "elevation_view") {
        // a view frame has no area of its own (Phase 1c): never in the Net Total
        html += "<td class='num' colspan='2'>view frame</td>";
      } else if (hasScale && wallNetM2 !== null) {
        html += "<td class='num'>" + wallNetM2.toFixed(2) + "</td>";
        html += "<td class='num'>" + wallNetFt2.toFixed(2) + "</td>";
        netTotalM2 += wallNetM2;
        netTotalFt2 += wallNetFt2;
      } else {
        html += "<td class='num' colspan='2'>\u2014</td>";
      }
      html += "<td class='del-cell' data-poly-idx='" + wall.polyIdx + "' title='Delete'>\u00D7</td></tr>";

      // Detail rows (hidden by default): gross + child windows
      if (hasChildren) {
        html += "<tr class='detail-row detail-gross' data-parent='" + a + "'><td>Gross</td>";
        if (hasScale && wm.areaM2 !== null) {
          html += "<td class='num'>" + wm.areaM2.toFixed(2) + "</td>";
          html += "<td class='num'>" + wm.areaFt2.toFixed(2) + "</td>";
        } else {
          html += "<td colspan='2'></td>";
        }
        html += "<td></td></tr>";

        for (var cj = 0; cj < wall.children.length; cj++) {
          var child = wall.children[cj];
          var cm = child.measurement;
          var cPrefix = cm.mode !== "add" ? "\u2212" : "+";
          html += "<tr class='detail-row to-win' data-parent='" + a + "'>";
          html +=
            "<td class='label-cell' data-poly-idx='" +
            child.polyIdx +
            "' title='Click to rename'>" +
            cPrefix +
            " " +
            cm.label +
            "</td>";
          if (hasScale && cm.areaM2 !== null) {
            html += "<td class='num'>" + cPrefix + cm.areaM2.toFixed(2) + "</td>";
            html += "<td class='num'>" + cPrefix + cm.areaFt2.toFixed(2) + "</td>";
          } else {
            html += "<td colspan='2'></td>";
          }
          html += "<td class='del-cell' data-poly-idx='" + child.polyIdx + "' title='Delete'>\u00D7</td></tr>";
        }
      }
    }

    // Net total row
    if (hasScale && walls.length > 1) {
      html += "<tr class='total-row'><td><strong>Net Total</strong></td>";
      html += "<td class='num'><strong>" + netTotalM2.toFixed(2) + "</strong></td>";
      html += "<td class='num'><strong>" + netTotalFt2.toFixed(2) + "</strong></td><td></td></tr>";
    }
    html += "</tbody></table>";
  }

  // ── Orphan windows (not inside any wall) ──
  if (orphans.length > 0) {
    html += "<div class='measure-header to-win'>Unassociated Windows</div>";
    html += "<table><tbody>";
    for (var o = 0; o < orphans.length; o++) {
      var om = orphans[o].measurement;
      var oPrefix = om.mode !== "add" ? "\u2212" : "+";
      html += "<tr class='to-win'>";
      html +=
        "<td class='label-cell' data-poly-idx='" +
        orphans[o].polyIdx +
        "' title='Click to rename'>" +
        om.label +
        "</td>";
      if (hasScale && om.areaM2 !== null) {
        html += "<td class='num'>" + oPrefix + om.areaM2.toFixed(2) + "</td>";
        html += "<td class='num'>" + oPrefix + om.areaFt2.toFixed(2) + "</td>";
      } else {
        html += "<td class='num' colspan='2'>\u2014</td>";
      }
      html += "<td class='del-cell' data-poly-idx='" + orphans[o].polyIdx + "' title='Delete'>\u00D7</td></tr>";
    }
    html += "</tbody></table>";
  }

  // ── Polylines (linear features — interior walls, interior footings) ──
  if (polylines.length > 0) {
    html += "<div class='measure-header to-polyline'>Polylines</div>";
    html += "<table><thead><tr><th>Label</th>";
    if (hasScale) {
      html += "<th>m</th><th>ft</th>";
    } else {
      html += "<th colspan='2' class='to-no-scale'>No scale</th>";
    }
    html += "<th></th></tr></thead><tbody>";
    for (var pk = 0; pk < polylines.length; pk++) {
      var pm = polylines[pk].measurement;
      html += "<tr class='to-polyline'>";
      html +=
        "<td class='label-cell' data-poly-idx='" +
        polylines[pk].polyIdx +
        "' title='Click to rename'>" +
        pm.label +
        "</td>";
      if (hasScale && pm.lengthM !== null) {
        html += "<td class='num'>" + pm.lengthM.toFixed(2) + "</td>";
        html += "<td class='num'>" + pm.lengthFt.toFixed(2) + "</td>";
      } else {
        html += "<td class='num' colspan='2'>\u2014</td>";
      }
      html += "<td class='del-cell' data-poly-idx='" + polylines[pk].polyIdx + "' title='Delete'>\u00D7</td></tr>";
    }
    html += "</tbody></table>";
  }

  // ── Doors in runs (js/door-plan.mjs): width as traced, the product sets the height ──
  if (planDoors.length > 0) {
    html += "<div class='measure-header to-door'>Doors in runs</div>";
    html += "<table><thead><tr><th>Label</th><th>Width</th><th>Product</th><th></th></tr></thead><tbody>";
    planDoors.forEach(function (d) {
      var v = d.poly.vertices;
      var wM = ScaleManager.pdfToMetres(_currentPage, Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y));
      var prod = (d.poly.door && d.poly.door.product) || "";
      html += "<tr class='to-door'>";
      html +=
        "<td class='label-cell' data-poly-idx='" + d.polyIdx + "' title='Click to rename'>" + d.poly.label + "</td>";
      html += "<td class='num'>" + (wM !== null ? _doorWidthSaid(wM) : "\u2014") + "</td>";
      html += "<td><select class='door-product-cell' data-poly-idx='" + d.polyIdx + "'>";
      DOOR_PRODUCTS.forEach(function (p) {
        html += "<option value='" + p.id + "'" + (p.id === prod ? " selected" : "") + ">" + _esc(p.label) + "</option>";
      });
      html += "</select></td>";
      html += "<td class='del-cell' data-poly-idx='" + d.polyIdx + "' title='Delete'>\u00D7</td></tr>";
    });
    html += "</tbody></table>";
  }

  // ── Windows on the plan (js/plan-window.mjs): jamb to jamb on a floor's edge, named by their tag ──
  if (planWindows.length > 0) {
    html += "<div class='measure-header to-win'>Windows on the plan</div>";
    var schedule = tidySchedule(ProjectStore.getWindowSchedule());
    html += "<table><thead><tr><th>Label</th><th>Width</th><th>Tag</th><th></th></tr></thead><tbody>";
    planWindows.forEach(function (d) {
      var v = d.poly.vertices;
      var wM = ScaleManager.pdfToMetres(_currentPage, Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y));
      var tag = (d.poly.win && d.poly.win.tag) || "";
      html += "<tr class='to-win'>";
      html +=
        "<td class='label-cell' data-poly-idx='" + d.polyIdx + "' title='Click to rename'>" + d.poly.label + "</td>";
      html += "<td class='num'>" + (wM !== null ? _sayPanelLength(wM) : "\u2014") + "</td>";
      html +=
        "<td><input class='win-tag-cell' data-poly-idx='" +
        d.polyIdx +
        "' size='6' placeholder='untagged' value='" +
        _escAttr(tag) +
        "'></td>";
      html += "<td class='del-cell' data-poly-idx='" + d.polyIdx + "' title='Delete'>\u00D7</td></tr>";
      // its row in the window schedule (Phase 2b): its height and sill, or why it cannot be written
      var chk = checkWindow(schedule, tag || null, wM, _sayPanelLength);
      var said =
        chk.state === "ok"
          ? chk.row.tag +
            ": " +
            _sayPanelLength(chk.row.height_m) +
            " high, sill " +
            _sayPanelLength(chk.row.sill_m) +
            (_scheduleProductSaid(chk.row) ? ", " + _scheduleProductSaid(chk.row) : "")
          : chk.said;
      // its ruling against an elevation's window (Phase 2c)
      var ruled = d.poly.win && d.poly.win.ruled;
      if (ruled) said += "; ruled: " + (ruled.by === "plan" ? "the plan's" : "the elevation's") + " stands";
      html +=
        "<tr><td colspan='4' class='win-check" +
        (chk.state === "ok" ? "" : " win-check-refused") +
        "'>" +
        _esc(said) +
        "</td></tr>";
    });
    html += "</tbody></table>";
  }

  // ── Stair holes: the rectangle each stair fits in (no area: ABCD fills it) ──
  if (stairHoles.length > 0) {
    html += "<div class='measure-header to-stair'>Stairs</div>";
    var partRegime = regimeOfPart(ProjectStore.getParam("param_obc_part"));
    html +=
      "<table><thead><tr><th>Label</th><th title='A stair drawn landing to landing says Drawn; a stair said by its hole, the hole\u2019s sides'>Long \u00D7 short</th><th title='By Part: Part 3 Public, Parts 2, 9, 10 and 11 Private. A new stair the code makes Public (in a change of use or a renovation) says Public here'>Regime</th><th title='A tread\u2019s run, mm (blank: the regime\u2019s)'>Run</th><th title='The stair\u2019s width, mm (blank: the regime\u2019s)'>Width</th><th></th></tr></thead><tbody>";
    stairHoles.forEach(function (d) {
      var st = d.poly.stair || {};
      var v = d.poly.vertices;
      var xM = ScaleManager.pdfToMetres(_currentPage, Math.abs(v[1].x - v[0].x));
      var yM = ScaleManager.pdfToMetres(_currentPage, Math.abs(v[1].y - v[0].y));
      var sides = st.drawn
        ? "Drawn"
        : xM !== null && yM !== null
          ? Math.round(Math.max(xM, yM) * 1000) + " \u00D7 " + Math.round(Math.min(xM, yM) * 1000) + " mm"
          : "\u2014";
      html += "<tr class='to-stair'>";
      html +=
        "<td class='label-cell' data-poly-idx='" + d.polyIdx + "' title='Click to rename'>" + d.poly.label + "</td>";
      html += "<td class='num'>" + sides + "</td>";
      html += "<td><select class='stair-cell' data-key='regime' data-poly-idx='" + d.polyIdx + "'>";
      [
        ["", "By Part" + (partRegime ? " (" + partRegime + ")" : ": none")],
        ["Private", "Private"],
        ["Public", "Public"]
      ].forEach(function (o) {
        html +=
          "<option value='" + o[0] + "'" + ((st.regime || "") === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      });
      html += "</select></td>";
      ["run_m", "width_m"].forEach(function (k) {
        // a drawn stair with no width of its own shows the one it takes (Project Data's Stair Width, 915 at the least)
        var takes = st.drawn && k === "width_m" ? String(_drawnSheetOf(d.poly).width) : "\u2014";
        html +=
          "<td><input class='stair-cell' data-key='" +
          k +
          "' data-poly-idx='" +
          d.polyIdx +
          "' size='5' placeholder='" +
          takes +
          "' value='" +
          (st[k] > 0 ? Math.round(st[k] * 1000) : "") +
          "'></td>";
      });
      html += "<td class='del-cell' data-poly-idx='" + d.polyIdx + "' title='Delete'>\u00D7</td></tr>";
      var fit = _stairFit(d.poly, _currentPage, v[0], v[1]);
      if (fit) {
        var fitSaid = fit.error
          ? fit.error
          : fit.text +
            (fit.flags.length
              ? ": " +
                fit.flags
                  .map(function (f) {
                    return f.what + " " + f.value + " [" + f.clause + "]";
                  })
                  .join(", ")
              : "");
        html +=
          "<tr><td colspan='6' class='stair-fit" +
          (fit.error ? " stair-fit-refused" : "") +
          "'>" +
          _esc(fitSaid) +
          "</td></tr>";
      }
    });
    html += "</tbody></table>";
  }

  // Undo hint
  html += "<div class='measure-hint'>";
  html += "<span class='key-hint'>\u2318Z</span> Undo &nbsp;";
  html += "<span class='key-hint'>Del</span> Delete last &nbsp;";
  html += "<span class='key-hint'>Esc</span> Cancel";
  html += "</div>";

  els.measurePanel.innerHTML = html;

  // Bind expand/collapse toggles
  var toggles = els.measurePanel.querySelectorAll(".wall-toggle");
  for (var t = 0; t < toggles.length; t++) {
    toggles[t].addEventListener("click", function (e) {
      e.stopPropagation(); // don't trigger label edit
      var wallIdx = this.dataset.wallIdx;
      var expanded = this.dataset.expanded === "1";
      this.dataset.expanded = expanded ? "0" : "1";
      this.textContent = expanded ? "\u25B6" : "\u25BC";
      var details = els.measurePanel.querySelectorAll(".detail-row[data-parent='" + wallIdx + "']");
      for (var d = 0; d < details.length; d++) {
        details[d].style.display = expanded ? "none" : "table-row";
      }
    });
  }

  // Bind click-to-rename on label cells
  var labelCells = els.measurePanel.querySelectorAll(".label-cell");
  for (var lc = 0; lc < labelCells.length; lc++) {
    labelCells[lc].addEventListener("click", function (e) {
      _startLabelEdit(this, parseInt(this.dataset.polyIdx, 10));
    });
  }

  // A door's product (and its height with it)
  var prodCells = els.measurePanel.querySelectorAll(".door-product-cell");
  for (var pc = 0; pc < prodCells.length; pc++) {
    prodCells[pc].addEventListener("change", function () {
      var prod = productOf(this.value);
      if (!prod) return;
      PolygonTool.setDoorProduct(_currentPage, parseInt(this.dataset.polyIdx, 10), prod.id, prod.height_m);
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      setStatus("Door: " + prod.label, "ready");
    });
  }

  // A plan window's tag (blank: untagged, drawn red)
  var tagCells = els.measurePanel.querySelectorAll(".win-tag-cell");
  for (var tc = 0; tc < tagCells.length; tc++) {
    tagCells[tc].addEventListener("change", function () {
      var tag = tidyTag(this.value);
      PolygonTool.setWindowTag(_currentPage, parseInt(this.dataset.polyIdx, 10), tag);
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      // its schedule row under it, and the schedule's list of tags it lacks
      _redrawKeepingFocus(els.measurePanel, function () {
        _refreshMeasurements();
        Viewer.requestRedraw();
      });
      setStatus(tag ? "Window: " + tag : "Window untagged", tag ? "ready" : "warning");
    });
  }

  // A stair hole's regime, run and width (blank: unsaid)
  var stairCells = els.measurePanel.querySelectorAll(".stair-cell");
  for (var sc = 0; sc < stairCells.length; sc++) {
    stairCells[sc].addEventListener("change", function () {
      var key = this.dataset.key;
      var idx = parseInt(this.dataset.polyIdx, 10);
      var set = {};
      if (key === "regime") set.regime = this.value || null;
      else {
        var text = this.value.trim();
        if (!text) set[key] = null;
        else {
          var parsed = parseLevels(text, false);
          if (parsed.error || parsed.levels.length !== 1 || !(parsed.levels[0] > 0)) {
            setStatus(
              "A stair's " + (key === "run_m" ? "run" : "width") + " is a length: say 280 (mm) or 0.280 (m)",
              "error"
            );
            _refreshMeasurements();
            return;
          }
          set[key] = parsed.levels[0];
          var drawnRow = (PolygonTool.getPolygons(_currentPage)[idx] || {}).stair;
          if (key === "width_m" && drawnRow && drawnRow.drawn) set[key] = stairWidthOf(set[key]) / 1000;
        }
      }
      PolygonTool.setStairHole(_currentPage, idx, set);
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      _refreshMeasurements();
      Viewer.requestRedraw();
      setStatus("Stair: " + (key === "regime" ? "regime" : key === "run_m" ? "run" : "width") + " set", "ready");
    });
  }

  // Bind delete buttons
  var delCells = els.measurePanel.querySelectorAll(".del-cell");
  for (var dc = 0; dc < delCells.length; dc++) {
    delCells[dc].addEventListener("click", function (e) {
      var idx = parseInt(this.dataset.polyIdx, 10);
      PolygonTool.deletePolygon(_currentPage, idx);
      ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
      _refreshMeasurements();
      Viewer.requestRedraw();
      setStatus("Measurement deleted", "ready");
    });
  }
}

// a door's width, in the sheet's units: 3'-0", 2'-8.5", 914 mm
function _doorWidthSaid(m) {
  var units = _pageUnits(_currentPage);
  if (!(units ? units.imperial : _scaleSystem === "imperial")) return Math.round(m * 1000) + " mm";
  var e = Math.round((m / 0.0254) * 8);
  var ft = Math.floor(e / 96);
  var inch = (e - ft * 96) / 8;
  return ft + "'-" + inch + '"';
}

function _esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;")
    .replace(/"/g, "&quot;");
}

function _startLabelEdit(cell, polyIdx) {
  var currentLabel = cell.textContent;
  var input = document.createElement("input");
  input.type = "text";
  input.value = currentLabel;
  input.className = "label-edit-input";
  input.style.width = "100%";
  cell.textContent = "";
  cell.appendChild(input);
  input.focus();
  input.select();

  function commit() {
    var newLabel = input.value.trim() || currentLabel;
    PolygonTool.renamePolygon(_currentPage, polyIdx, newLabel);
    ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
    Viewer.requestRedraw();
    _refreshMeasurements();
  }

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      _refreshMeasurements();
    }
  });
  input.addEventListener("blur", commit);
}

/* ── Status bar ───────────────────────────────────────── */

function setStatus(msg, type) {
  els.statusBar.textContent = msg;
  els.statusBar.className = "status-bar" + (type ? " status-" + type : "");
}

/* ── Auto-detect building outline ──────────────────────── */

var _detectCandidates = []; // cached candidates from last detect
var _detectIndex = 0; // which candidate we're showing

// MAGIC.md C4 — sheet-scope filter. Wand (autoDetect) and
// auto-calibrate only run on sheets classified as plan or elevation.
// Sections use the ruler tool for F2F / F2C heights (no fill capture).
// Sites / details / title sheets: manual measurement only.
function _requireDrawingSheet(pageNum, actionLabel) {
  var page = ProjectStore.getPage(pageNum);
  var cls = page && page.classification;
  if (cls === "plan" || cls === "elevation") return true;
  var msg;
  if (cls === "section") {
    msg =
      actionLabel +
      " is disabled on section sheets — use the ruler (L) for F2F / F2C heights, or draw polygons manually (M).";
  } else if (cls === "site") {
    msg = actionLabel + " is disabled on site plans — use manual measurement (M or R).";
  } else {
    msg =
      actionLabel +
      ' runs on plan or elevation sheets only (this sheet is classified as "' +
      (cls || "other") +
      '"). Use manual measurement (M or R) instead.';
  }
  setStatus(msg, "error");
  return false;
}

function autoDetect() {
  if (!Loader.isLoaded()) return;
  if (!_requireDrawingSheet(_currentPage, "Auto-Detect")) return;

  setStatus("Finding building outline...", "busy");
  var pageNum = _currentPage;

  Promise.all([Loader.getTextContent(pageNum), VectorSnap.extractGeometry(pageNum), Loader.getPageSize(pageNum)]).then(
    function (results) {
      var textItems = results[0];
      var geo = results[1];
      var size = results[2];

      // Raster PDF with no vector geometry — bail early.
      if (geo.segments.length === 0) {
        setStatus(
          "No vector data found — this appears to be a scanned/raster PDF. Use manual measurement (M or R).",
          "error"
        );
        console.log("[Auto-detect] Page has zero vector geometry. Raster/scanned PDF.");
        return;
      }

      // Layer-peel (C4): separate sheet-border chaff from drawing geometry.
      var layers = classifyLayers(geo.segments, textItems, size.width, size.height);

      // Shrink-wrap (C5): find the building outline via parallel-pair wall
      // detection + 5-95 percentile trimming of wall positions.
      var wrap = shrinkWrapBuilding(layers.drawingSegments, layers.drawingAreaBbox);

      console.log(
        "[Auto-detect] Page " +
          pageNum +
          ": " +
          geo.segments.length +
          " segments, layer-peel → " +
          layers.summary.drawing +
          " drawing / " +
          layers.summary.pageBorder +
          " pageBorder, shrink-wrap → " +
          (wrap && wrap.polygon
            ? wrap.wallHorizCount + "H + " + wrap.wallVertCount + "V walls, 4-vertex polygon"
            : "FAILED (" + (wrap ? wrap.reason : "null") + ")")
      );

      if (wrap && wrap.polygon) {
        var polyArea = _polygonArea(wrap.polygon);
        var shrinkCandidates = {
          vert: wrap.wallVertPositions || [],
          horiz: wrap.wallHorizPositions || []
        };
        _placeDetectedOutline(
          { path: wrap.polygon, area: polyArea, shrinkCandidates: shrinkCandidates },
          0,
          1,
          textItems
        );
        return;
      }

      // Fallback — legacy closed-polygon detector (kept until shrink-wrap
      // proves itself in real use; then retire per MAGIC.md C5 discussion).
      var candidates = VectorSnap.getClosedPathsByArea(pageNum, size.width, size.height);
      if (candidates.length > 0) {
        _placeDetectedOutline(candidates[0], 0, 1, textItems);
        setStatus(
          "Shrink-wrap did not find wall pairs (" +
            (wrap ? wrap.reason : "no drawing segments") +
            "). Fell back to first closed-polygon candidate.",
          "ready"
        );
        return;
      }

      setStatus(
        "No building outline detected on this page. " +
          (wrap && wrap.reason ? "Shrink-wrap: " + wrap.reason + ". " : "") +
          "Use manual measurement (M or R).",
        "error"
      );
    }
  );
}

/**
 * C7d / C7e — Oculus: step the detected polygon on the current page one
 * detent inward ("tighten") or outward ("loosen"). Each orthogonal edge
 * moves to its next candidate detent in the chosen direction; non-
 * orthogonal edges and already-at-limit edges stay put. Runs on the
 * first polygon that carries shrink-wrap candidates.
 */
function _offsetOculus(direction) {
  if (!Loader.isLoaded()) return;
  var idx = PolygonTool.findDetectedPolyIdx(_currentPage);
  if (idx < 0) {
    setStatus("No Auto-Detect polygon on this page — press D to detect first.", "error");
    return;
  }
  var inward = direction === "inward";
  var verb = inward ? "tighten" : "loosen";
  var verbPast = inward ? "tightened" : "loosened";
  var dirWord = inward ? "inward" : "outward";
  var limitWord = inward ? "innermost" : "outermost";
  var result = inward ? PolygonTool.tightenOneStep(_currentPage, idx) : PolygonTool.loosenOneStep(_currentPage, idx);
  if (result.edgesMoved === 0) {
    setStatus("Oculus: nothing to " + verb + (result.reason ? " — " + result.reason : "") + ".", "ready");
    return;
  }
  _refreshMeasurements();
  ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
  Viewer.requestRedraw();
  var noun = result.edgesMoved === 1 ? "edge" : "edges";
  var tail = result.edgesSkipped > 0 ? " (" + result.edgesSkipped + " already at " + limitWord + ")" : "";
  setStatus(
    "Oculus: " + verbPast + " " + result.edgesMoved + " " + noun + " " + dirWord + " one detent" + tail + ".",
    "ready"
  );
}

function tightenOculus() {
  _offsetOculus("inward");
}

function loosenOculus() {
  _offsetOculus("outward");
}

function _polygonArea(pts) {
  var a = 0;
  for (var i = 0; i < pts.length; i++) {
    var p0 = pts[i];
    var p1 = pts[(i + 1) % pts.length];
    a += p0.x * p1.y - p1.x * p0.y;
  }
  return Math.abs(a) / 2;
}

function _placeDetectedOutline(candidate, idx, total, textItems) {
  // Remove the previous detected polygon if cycling
  var polys = PolygonTool.getPolygons(_currentPage);
  for (var i = polys.length - 1; i >= 0; i--) {
    if (polys[i].label && polys[i].label.indexOf("Detected") === 0) {
      PolygonTool.deletePolygon(_currentPage, i);
      break;
    }
  }

  var verts = candidate.path;
  console.log("[Auto-detect] Placing polygon with " + verts.length + " vertices:");
  console.log("  First vertex: (" + verts[0].x.toFixed(1) + ", " + verts[0].y.toFixed(1) + ")");
  if (verts.length > 1)
    console.log(
      "  Last vertex: (" + verts[verts.length - 1].x.toFixed(1) + ", " + verts[verts.length - 1].y.toFixed(1) + ")"
    );

  // Log what pdfToCanvas would produce for the first vertex
  var testCanvas = Viewer.pdfToCanvas(verts[0]);
  console.log("  First vertex in canvas px: (" + testCanvas.x.toFixed(1) + ", " + testCanvas.y.toFixed(1) + ")");
  console.log(
    "  Canvas size: " + document.getElementById("pdf-canvas").width + "x" + document.getElementById("pdf-canvas").height
  );

  PolygonTool.startPolygon(_currentPage, "Detected " + (idx + 1) + "/" + total);
  for (var j = 0; j < verts.length; j++) {
    PolygonTool.addVertex({ x: verts[j].x, y: verts[j].y });
  }
  PolygonTool.closePolygon();

  // AT-2 / AT-3: auto-tag the placed polygon from the sheet's classification
  // + title keywords. Slab / roof / wall component tag + building/garage
  // scope + a wood-2x6 default preset for exterior walls. Fills in what
  // Andy calls "automated polygon data" so a user can click Auto-Detect
  // and immediately hand the result to OBJECTIVE's Trust without
  // additional manual tagging.
  var polysNow = PolygonTool.getPolygons(_currentPage);
  var newPolyIdx = polysNow.length - 1;
  var autoTag = _autoTagFromPage(_currentPage, textItems);
  if (newPolyIdx >= 0 && autoTag.component) {
    PolygonTool.setComponent(_currentPage, newPolyIdx, autoTag.component);
    if (autoTag.scope === "garage") {
      PolygonTool.setScope(_currentPage, newPolyIdx, "garage");
    }
    if (autoTag.preset) {
      PolygonTool.setAssemblyPreset(_currentPage, newPolyIdx, autoTag.preset);
    }
  }

  // C7 — attach wall-candidate arrays so subsequent edge-drag interactions
  // can snap through the shrink-wrap detents. Only present when the
  // polygon came from the shrink-wrap path (not the closed-polygon
  // fallback), so hand-edited polygons keep their legacy click-to-insert
  // behavior.
  if (newPolyIdx >= 0 && candidate.shrinkCandidates) {
    PolygonTool.setShrinkCandidates(_currentPage, newPolyIdx, candidate.shrinkCandidates);
  }

  _refreshMeasurements();
  ProjectStore.savePolygons(_currentPage, PolygonTool.getPolygons(_currentPage));
  Viewer.requestRedraw();

  // AT-1: switch to polygon-edit ("measure") mode so the user is in the
  // right context to refine the polygon — drag vertices today, drag edges
  // once C7 ships. Avoids the "D pressed, polygon appeared, now what?"
  // disorientation.
  setTool("measure");

  var areaM2 = ScaleManager.pdfAreaToM2(_currentPage, candidate.area);
  var areaStr = areaM2 !== null ? areaM2.toFixed(1) + " m\u00B2" : "(uncalibrated)";
  var hint = total > 1 ? " Press D again to cycle (" + (idx + 1) + "/" + total + ")." : "";
  var tagStr = "";
  if (autoTag && autoTag.component) {
    tagStr = " tagged " + autoTag.component;
    if (autoTag.scope === "garage") tagStr += " (garage)";
    if (autoTag.preset) tagStr += " · " + autoTag.preset;
    tagStr += ".";
  }
  setStatus("Outline: " + areaStr + ", " + verts.length + " vertices." + tagStr + hint, "ready");
}

/**
 * AT-2: derive the polygon's component tag + scope + assembly preset
 * from the page's sheet classification and title + page-text keywords.
 * Returns a `{component, scope, preset}` triple; any field may be null /
 * "building" default when classification doesn't resolve a specific value.
 *
 * Mapping table (MAGIC.md §0 AT prerequisites):
 *   plan + foundation       → slab_foundation,    building|garage, no preset
 *   plan + roof             → roof_plan,          building|garage, no preset
 *   plan + main/upper/...   → slab_above_grade,   building|garage, no preset
 *   elevation               → wall_exterior,      building|garage, wood_2x6
 *   "garage" text on page   → scope = "garage" regardless of classification
 *   anything else           → no auto-tag; user picks manually.
 *
 * Garage detection scans the FULL page text (not just the truncated
 * title) because title-blocks on garage sheets are frequently blank in
 * Calgary-style sample sets — the garage keyword only shows up as a
 * drawing caption ("GARAGE FLOOR PLAN") or callout ("GARAGE SLAB").
 * Trade-off: attached-garage PDFs (where the main-floor plan has a
 * "GARAGE" room label INSIDE the drawing) will also flip scope to
 * garage, which is wrong for the house polygon — user can manually
 * override via the Summary Table scope dropdown. Opt for auto-correct-
 * most-cases over miss-all-garages.
 */
function _autoTagFromPage(pageNum, textItems) {
  var page = ProjectStore.getPage(pageNum);
  if (!page) return { component: null, scope: "building", preset: null };
  var cls = page.classification;
  // Accents dropped, so the French words below read plainly.
  var title = (page.sheetTitle || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  var isGarage = /\bgarage\b/.test(title) || _pageTextContainsGarage(textItems);
  var scope = isGarage ? "garage" : "building";

  if (cls === "plan") {
    if (/\b(foundation|fondations?)\b/.test(title)) return { component: "slab_foundation", scope: scope, preset: null };
    if (/\b(roof|toits?|toitures?)\b/.test(title)) return { component: "roof_plan", scope: scope, preset: null };
    if (
      /\b(main|upper|lower|basement|ground|floor|sous-sol|rez-de-chaussee|etages?|niveaux?)\b/.test(title) ||
      isGarage
    ) {
      return { component: "slab_above_grade", scope: scope, preset: null };
    }
  } else if (cls === "elevation") {
    return { component: "wall_exterior", scope: scope, preset: null };
  }
  return { component: null, scope: scope, preset: null };
}

function _pageTextContainsGarage(textItems) {
  if (!textItems || !textItems.length) return false;
  for (var i = 0; i < textItems.length; i++) {
    if (/\bgarage\b/i.test(textItems[i].str || "")) return true;
  }
  return false;
}

/* ── Auto-calibrate from dimension strings (MAGIC C3) ───── */

// A declared scale and a detected scale agree if implied pdfUnitsPerMetre
// match within 3% — the threshold below which page-to-paper rescaling
// (ANSI D saved as 11x17 for printing) is usually not an issue.
var _SCALE_AGREEMENT_TOLERANCE = 0.03;

function autoCalibrate() {
  if (!Loader.isLoaded()) return;
  if (!_requireDrawingSheet(_currentPage, "Auto-Calibrate")) return;
  var pageNum = _currentPage;
  setStatus("Scanning text + geometry for dimension callouts...", "busy");

  Promise.all([Loader.getTextContent(pageNum), VectorSnap.extractGeometry(pageNum)]).then(function (results) {
    var textItems = results[0];
    var geo = results[1];
    var declaredCal = ScaleManager.getCalibration(pageNum);
    var declaredScale =
      declaredCal && declaredCal.ratio
        ? { ratio: declaredCal.ratio, raw: declaredCal.ratioLabel }
        : SheetClassifier.detectScale(textItems);

    var result = extractDimensions(textItems, geo.segments, { declaredScale: declaredScale });

    console.log(
      "[Auto-cal] Page " +
        pageNum +
        ": " +
        result.callouts.length +
        " paired callouts (" +
        result.unpaired.length +
        " parsed but unpaired), " +
        "declaredPPM=" +
        (result.declaredPdfUnitsPerMetre ? result.declaredPdfUnitsPerMetre.toFixed(2) : "?") +
        ", impliedMedian=" +
        (result.impliedPdfUnitsPerMetreMedian ? result.impliedPdfUnitsPerMetreMedian.toFixed(2) : "?") +
        ", agreement=" +
        (result.scaleAgreement !== null ? (result.scaleAgreement * 100).toFixed(2) + "%" : "?")
    );

    if (result.callouts.length === 0) {
      setStatus(
        "No dimension callouts paired to segments. " +
          (result.unpaired.length > 0
            ? result.unpaired.length + " dims parsed but none matched a segment length."
            : "No dim-shaped text found.") +
          " Try manual calibrate (C) instead.",
        "error"
      );
      _showScaleFeedback(
        "⚠️",
        "No Auto-Calibration Candidates",
        "Could not find a dimension string paired to a matching line segment on this page.<br><br>" +
          (result.unpaired.length > 0
            ? "<b>" +
              result.unpaired.length +
              "</b> dimension strings were parsed from the text, but none matched a segment length within the scale-agreement tolerance. The drawing may use curved leaders or the declared scale may be wildly off.<br><br>"
            : "No dimension strings were found in the page text.<br><br>") +
          "Press <b>C</b> to calibrate manually by clicking two points on a known dimension.",
        "var(--gold)",
        false
      );
      return;
    }

    // Pick the highest-confidence callout with a horizontal segment +
    // longest paired length. Horizontal building widths are the most
    // reliable real-world reference; longer segments give the smallest
    // relative error from pixel quantization.
    var sorted = result.callouts.slice().sort(function (a, b) {
      var aH = a.segment.orientation === "horizontal" ? 1 : 0;
      var bH = b.segment.orientation === "horizontal" ? 1 : 0;
      if (aH !== bH) return bH - aH;
      var scoreDiff = b.confidence - a.confidence;
      if (Math.abs(scoreDiff) > 0.05) return scoreDiff;
      return b.segment.length - a.segment.length;
    });
    var best = sorted[0];
    var detectedPPM = best.impliedPdfUnitsPerMetre;
    if (!isFinite(detectedPPM) || detectedPPM <= 0) {
      setStatus("Auto-calibrate found a candidate but failed to compute scale.", "error");
      return;
    }

    var declaredPPM = result.declaredPdfUnitsPerMetre;
    var hasDeclared = declaredPPM && isFinite(declaredPPM);
    var agreement = hasDeclared ? 1 - Math.abs(detectedPPM - declaredPPM) / declaredPPM : null;
    var disagree = hasDeclared && agreement !== null && agreement < 1 - _SCALE_AGREEMENT_TOLERANCE;

    var detectedRatio = _ppmToRatio(detectedPPM);
    var detectedLabel = "1:" + detectedRatio;

    if (hasDeclared && !disagree) {
      ScaleManager.calibrateFromDimension(pageNum, declaredPPM, {
        ratio: (declaredCal && declaredCal.ratio) || _ppmToRatio(declaredPPM),
        ratioLabel:
          (declaredCal && declaredCal.ratioLabel) ||
          (declaredScale && declaredScale.raw) ||
          "1:" + _ppmToRatio(declaredPPM),
        dimText: best.text,
        dimMeters: best.valueMeters,
        segmentLength: best.segment.length
      });
      ProjectStore.saveCalibration(pageNum, ScaleManager.getCalibration(pageNum));
      GridTool.invalidate(pageNum);
      closeScalePanel();
      _updateSheetInfo(ProjectStore.getPage(pageNum));
      _updateScaleLabel();
      _refreshMeasurements();
      Viewer.requestRedraw();
      setStatus(
        "Scale confirmed by auto-calibrate: " +
          ((declaredCal && declaredCal.ratioLabel) || "1:" + _ppmToRatio(declaredPPM)) +
          " (from " +
          result.callouts.length +
          " dim callouts)",
        "ready"
      );
      _showScaleFeedback(
        "✓✓",
        "Scale Confirmed",
        "Declared scale <b>" +
          ((declaredCal && declaredCal.ratioLabel) || declaredScale.raw) +
          "</b> is within " +
          ((1 - agreement) * 100).toFixed(1) +
          "% of the detected scale from " +
          result.callouts.length +
          " dimension callouts on this page.<br><br>" +
          'Reference: "<b>' +
          best.text +
          '</b>" = ' +
          best.valueMeters.toFixed(3) +
          "m on a " +
          best.segment.length.toFixed(0) +
          "pt segment.<br><br>" +
          "Page is now marked <b>VERIFIED</b> — area measurements use this scale.",
        "var(--accent-lit)",
        false
      );
      return;
    }

    if (disagree) {
      _showScaleDisagreement(pageNum, {
        declaredLabel: (declaredCal && declaredCal.ratioLabel) || declaredScale.raw,
        declaredRatio: (declaredCal && declaredCal.ratio) || _ppmToRatio(declaredPPM),
        declaredPPM: declaredPPM,
        detectedRatio: detectedRatio,
        detectedLabel: detectedLabel,
        detectedPPM: detectedPPM,
        bestText: best.text,
        bestMeters: best.valueMeters,
        bestSegmentLength: best.segment.length,
        calloutCount: result.callouts.length,
        disagreementPct: (1 - agreement) * 100
      });
      return;
    }

    // No declared scale — land detected directly.
    ScaleManager.calibrateFromDimension(pageNum, detectedPPM, {
      ratio: detectedRatio,
      ratioLabel: detectedLabel,
      dimText: best.text,
      dimMeters: best.valueMeters,
      segmentLength: best.segment.length
    });
    ProjectStore.saveCalibration(pageNum, ScaleManager.getCalibration(pageNum));
    GridTool.invalidate(pageNum);
    closeScalePanel();
    _updateSheetInfo(ProjectStore.getPage(pageNum));
    _updateScaleLabel();
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus("Auto-calibrated: " + detectedLabel + " from " + result.callouts.length + " dim callouts", "ready");
    _showScaleFeedback(
      "✨",
      "Auto-Calibrated",
      "Detected <b>" +
        detectedLabel +
        "</b> from " +
        result.callouts.length +
        " dimension callouts on this page.<br><br>" +
        'Reference: "<b>' +
        best.text +
        '</b>" = ' +
        best.valueMeters.toFixed(3) +
        "m on a " +
        best.segment.length.toFixed(0) +
        "pt segment.<br><br>" +
        "Page is now marked <b>VERIFIED</b>.",
      "var(--accent-lit)",
      false
    );
  });
}

// Disagreement modal — MVP uses window.confirm because the existing
// _showScaleFeedback widget is single-action (OK). A dedicated 3-way
// panel is a UX follow-up.
function _showScaleDisagreement(pageNum, info) {
  var msg =
    "Scale mismatch detected.\n\n" +
    "Declared scale: " +
    info.declaredLabel +
    " (~" +
    info.declaredPPM.toFixed(1) +
    " units/m)\n" +
    "Detected from dims: " +
    info.detectedLabel +
    " (~" +
    info.detectedPPM.toFixed(1) +
    " units/m)\n" +
    'Reference: "' +
    info.bestText +
    '" = ' +
    info.bestMeters.toFixed(3) +
    "m on " +
    info.bestSegmentLength.toFixed(0) +
    "pt (" +
    info.calloutCount +
    " dims total)\n" +
    "Disagreement: " +
    info.disagreementPct.toFixed(1) +
    "%\n\n" +
    "The PDF may have been printed at a different size than drawn.\n\n" +
    "OK = use DETECTED scale, Cancel = keep DECLARED scale.";
  var useDetected = window.confirm(msg);
  if (useDetected) {
    ScaleManager.calibrateFromDimension(pageNum, info.detectedPPM, {
      ratio: info.detectedRatio,
      ratioLabel: info.detectedLabel,
      dimText: info.bestText,
      dimMeters: info.bestMeters,
      segmentLength: info.bestSegmentLength
    });
    ProjectStore.saveCalibration(pageNum, ScaleManager.getCalibration(pageNum));
    GridTool.invalidate(pageNum);
    closeScalePanel();
    _updateSheetInfo(ProjectStore.getPage(pageNum));
    _updateScaleLabel();
    _refreshMeasurements();
    Viewer.requestRedraw();
    setStatus(
      "Using detected scale " +
        info.detectedLabel +
        " (declared was " +
        info.declaredLabel +
        ", " +
        info.disagreementPct.toFixed(1) +
        "% off)",
      "ready"
    );
  } else {
    setStatus(
      "Keeping declared scale " + info.declaredLabel + " (auto-detect suggested " + info.detectedLabel + ")",
      "ready"
    );
  }
}

// Inverse of ScaleManager.accept(): given pdfUnitsPerMetre, return the
// nearest integer 1:N ratio. mmPerPdfUnit = 25.4/72, so
// ratio = (72 * 1000) / (25.4 * ppm).
function _ppmToRatio(ppm) {
  if (!ppm || !isFinite(ppm) || ppm <= 0) return null;
  var r = (72 * 1000) / (25.4 * ppm);
  return Math.round(r);
}

/* ── Summary Table Modal ──────────────────────────────── */

function openSummaryTable() {
  if (!Loader.isLoaded()) return;
  _loadAssemblyLib();
  _renderSummaryTable();
  document.getElementById("summary-backdrop").classList.add("visible");
  document.getElementById("summary-panel").classList.add("visible");
}

function closeSummaryTable() {
  document.getElementById("summary-backdrop").classList.remove("visible");
  document.getElementById("summary-panel").classList.remove("visible");
}

// Pick a reliable descriptor for a sheet header. The title-block scan in
// sheet-classifier.mjs is best-effort and regularly picks up disclaimer /
// general-notes body text when the title block is missing or atypical — so
// only show sheetTitle if it's short and doesn't look like a sentence. In
// every other case, fall back to the deterministic classification
// ("Plan", "Elevation", etc.).
function _buildSheetTail(page) {
  var classification = page.classification ? _capitalize(page.classification) : "";
  var title = (page.sheetTitle || "").trim();
  // 80-char cap leaves headroom for multi-line stacks like
  // "FOUNDATION PLAN — Continuous Footings Layout". Sentence-prefix filter
  // still rejects prose that slips under the length limit.
  var looksLikeBodyText =
    title.length > 80 || /^(this|the following|all\s|general\s+notes|notes?:|drawings?\s)/i.test(title);
  if (title && !looksLikeBodyText) return " \u2014 " + title;
  if (classification) return " \u2014 " + classification;
  return "";
}

function _capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function _renderTagSelect(polyType, polyIdx, pageNum, currentValue) {
  if (polyType === "window" || polyType === "door") {
    // Openings are auto-tagged; keep static.
    return "<td class='tag-cell'>" + (currentValue || polyType + "_opening") + "</td>";
  }
  var toolKey = polyType === "polyline" ? "polyline" : "measure";
  var opts = COMPONENT_OPTIONS[toolKey] || [];
  var html = "<td class='tag-cell'>";
  html +=
    "<select class='summary-tag-select bw-inline-select' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'>";
  for (var i = 0; i < opts.length; i++) {
    var sel = opts[i].value === (currentValue || "") ? " selected" : "";
    html += "<option value='" + opts[i].value + "'" + sel + ">" + opts[i].label + "</option>";
  }
  html += "</select></td>";
  return html;
}

// Per-polygon scope: "building" (default) or "garage". Orthogonal to the
// component tag — a slab_foundation polygon with scope="garage" flows to
// garage_slab_area while the same tag with scope="building" flows to
// dim_foundation_slab_floor_area. See polygon-map.mjs targetDimsForScope.
function _renderScopeSelect(polyIdx, pageNum, currentScope) {
  var html = "<td class='scope-cell'>";
  html +=
    "<select class='summary-scope-select bw-inline-select' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'>";
  var scope = currentScope === "garage" ? "garage" : "building";
  html += "<option value='building'" + (scope === "building" ? " selected" : "") + ">Building</option>";
  html += "<option value='garage'" + (scope === "garage" ? " selected" : "") + ">Garage</option>";
  html += "</select></td>";
  return html;
}

// Per-polygon depth input, rendered only for components whose aggregator
// consumes depth (today: pad_pier plan-area * depth -> volume). Other tags
// render an em-dash so the column reads as "not applicable" rather than "zero".
function _renderDepthInput(component, polyIdx, pageNum, currentDepth) {
  if (!PolygonTool.componentCarriesDepth(component)) {
    return "<td class='depth-cell'>—</td>";
  }
  var val = currentDepth != null && isFinite(Number(currentDepth)) ? String(currentDepth) : "";
  var html = "<td class='depth-cell'>";
  html +=
    "<input type='number' step='0.01' min='0' class='summary-depth-input bw-inline-input' " +
    "data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "' " +
    "value='" +
    val +
    "' placeholder='m' />";
  html += "</td>";
  return html;
}

// A floor's (or a roof plan's) levels, in the Depth column: its top above the
// drawings' datum as the sections print it, one storey per level, so a typical
// plan is traced once ("3e au 7e": five levels). The building description
// stacks the storeys by them (js/shared/levels.mjs).
function _levelsImperial(pageNum) {
  var u = _pageUnits(pageNum);
  return u ? u.imperial : _scaleSystem === "imperial";
}

function _renderLevelsInput(poly, polyIdx, pageNum) {
  var imperial = _levelsImperial(pageNum);
  var roof = poly && poly.component === "roof_plan";
  var wall = poly && !roof && !isFloor(poly);
  var tip = roof
    ? "The roof's level: the top storey's ceiling, above the drawings' datum"
    : wall
      ? "The level of this wall's bottom edge, above the drawings' datum: its windows' storeys and sills are read from it (blank: the ground storey's level)"
      : "This floor's level above the drawings' datum, as the sections print it (" +
        (imperial ? "100'-0\"" : "10 000 mm, or 10.000 m") +
        "). One storey per level: list several for a typical plan.";
  return (
    "<td class='depth-cell'><input type='text' class='summary-levels-input bw-inline-input' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "' value='" +
    _escAttr(sayLevels(poly && poly.levels_m, imperial)) +
    "' placeholder='" +
    (roof ? "roof level" : wall ? "bottom level" : "level(s)") +
    "' title=\"" +
    tip +
    '" />' +
    (roof || wall ? "" : _renderStepInput(poly, polyIdx, pageNum, imperial)) +
    "</td>"
  );
}

// A floor's STEP (Andy 2026-12-11, ABCD BUILDING-GENERATION §9.19): a stepped area of a storey (the Huntsville MURB's lower
// lobby, -1400; its west zone, +600) is a zone of that storey, its floor at the storey's level + the step. Said
// here, signed, never inferred from a level near the storey's; the floor keeps its storey's level.
function _renderStepInput(poly, polyIdx, pageNum, imperial) {
  var step = poly && poly.step_m != null ? poly.step_m : null;
  return (
    "<input type='text' class='summary-step-input bw-inline-input' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "' value='" +
    _escAttr(step === null ? "" : (step > 0 ? "+" : "") + sayLevels([step], imperial)) +
    "' placeholder='step' title=\"" +
    "A stepped area of its storey: its floor stands this far from the storey's level, + up or - down (" +
    (imperial ? "-4'-7\"" : "-1 400 mm, or -1.400 m") +
    "). It stays a zone of the storey; blank or 0: none." +
    '" />'
  );
}

// Presets are the Assembly Builder's assemblies (Andy 2026-11-25), read from
// the published snapshot builders/assembly-builder.html (between its
// /*ASM-START*/ … /*ASM-END*/ markers) once, when the summary first opens.
// The building description (js/description-export.mjs) reads its layers.
var _assemblyLib = null;
var _assemblyLibLoad = null;
// The Opening Builder's windows (its published page, ABCD's seed openings.json), for the schedule's Product column
var _openingLib = null;
var _openingLibLoad = null;
function _loadOpeningLib() {
  if (_openingLibLoad) return _openingLibLoad;
  _openingLibLoad = fetch("builders/opening-builder.html")
    .then(function (r) {
      return r.ok ? r.text() : "";
    })
    .then(function (html) {
      _openingLib = windowProducts(html);
    })
    .catch(function (e) {
      _openingLib = [];
      console.warn("[TakeOffEh] opening library unavailable:", e);
    });
  return _openingLibLoad;
}
function _productLabel(id) {
  var hit = (_openingLib || []).filter(function (o) {
    return o.id === id;
  })[0];
  return hit ? hit.label : id;
}
function _loadAssemblyLib() {
  if (_assemblyLibLoad) return _assemblyLibLoad;
  _assemblyLib = [];
  _assemblyLibLoad = fetch("builders/assembly-builder.html")
    .then(function (r) {
      return r.ok ? r.text() : "";
    })
    .then(function (html) {
      var m = html.match(/\/\*ASM-START\*\/([\s\S]*?)\/\*ASM-END\*\//);
      if (!m) return;
      var lib = JSON.parse(m[1].trim().replace(/;$/, ""));
      _assemblyLib = (lib.assemblies || []).map(function (a) {
        return { id: a.id, name: a.name, cls: a["class"], exposure: a.exposure, layers: a.layers };
      });
      var panel = document.getElementById("summary-panel");
      if (panel && panel.classList.contains("visible")) _renderSummaryTable();
    })
    .catch(function (e) {
      console.warn("[TakeOffEh] assembly library unavailable:", e);
    });
  return _assemblyLibLoad;
}
function _escAttr(v) {
  return String(v).replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
function _presetOptionsFor(component) {
  var lib = _assemblyLib || [];
  var pick = function (cls, exposure) {
    return lib.filter(function (a) {
      return a.cls === cls && (!exposure || a.exposure === exposure);
    });
  };
  if (component === "wall_exterior" || component === "elevation_view") return pick("Wall", "outside");
  // interior walls are filed "adiabatic" (Wi) in the library: there is no "inside"
  if (component === "wall_interior") return pick("Wall", "adiabatic");
  if (component === "wall_party") return pick("Wall");
  if (component === "exterior_perimeter") return pick("Foundation");
  // Andy 2026-12-04: slabs, floors (interior floors are adiabatic in OBJECTIVE,
  // but still built) and the roof
  if (component === "slab_foundation") return pick("Floor", "ground");
  if (component === "slab_above_grade") return pick("Floor", "adiabatic").concat(pick("Floor", "outside"));
  if (component === "roof_plan") return pick("Roof", "outside");
  return [];
}

// A ground slab's second select: its foundation or frost walls' assembly.
function _renderFoundationSelect(polyIdx, pageNum, current) {
  var opts = (_assemblyLib || []).filter(function (a) {
    return a.cls === "Foundation";
  });
  var cur = current || "";
  var html =
    "<select class='summary-foundation-select bw-inline-select' title='Its foundation or frost walls (their area: perimeter \u00d7 Basement Height)' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'><option value=''>(fdn / frost walls)</option>";
  var found = false;
  for (var i = 0; i < opts.length; i++) {
    var sel = opts[i].id === cur ? " selected" : "";
    if (sel) found = true;
    html += "<option value='" + _escAttr(opts[i].id) + "'" + sel + ">walls: " + _escAttr(opts[i].name) + "</option>";
  }
  if (cur && !found) html += "<option value='" + _escAttr(cur) + "' selected>(legacy: " + _escAttr(cur) + ")</option>";
  return html + "</select>";
}

function _renderPresetSelect(component, polyIdx, pageNum, currentPreset, poly) {
  if (poly && poly.type === "window") return _renderCurtainSelect(polyIdx, pageNum, currentPreset);
  if (!PolygonTool.componentCarriesPreset(component)) {
    return "<td class='preset-cell'>\u2014</td>";
  }
  var opts = _presetOptionsFor(component);
  var cur = currentPreset || "";
  var html = "<td class='preset-cell'>";
  html +=
    "<select class='summary-preset-select bw-inline-select' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'><option value=''>(no assembly)</option>";
  var found = false;
  for (var i = 0; i < opts.length; i++) {
    var sel = opts[i].id === cur ? " selected" : "";
    if (sel) found = true;
    html += "<option value='" + _escAttr(opts[i].id) + "'" + sel + ">" + _escAttr(opts[i].name) + "</option>";
  }
  if (cur && !found) html += "<option value='" + _escAttr(cur) + "' selected>(legacy: " + _escAttr(cur) + ")</option>";
  html += "</select>";
  // A ground slab's foundation walls: a basement's, or the frost walls around
  // a slab on grade (Andy 2026-12-04, Greystone: "full depth frost walls, slab
  // on grade, no basement"). Their area reaches OBJECTIVE only with a
  // Basement Height (perimeter x height); the assembly is kept either way.
  if (component === "slab_foundation")
    html += _renderFoundationSelect(polyIdx, pageNum, poly && poly.foundation_preset);
  html += "</td>";
  return html;
}

// A window's Preset: a punched window (blank), or a curtain wall traced as one
// whole-wall window, its glazed wall assembly (Andy 2026-12-05: Christin's
// terrace and courtyard curtain walls, until ABCD builds curtain walls). The
// description names it as the opening's product; OBJECTIVE counts it as glazing.
function _renderCurtainSelect(polyIdx, pageNum, current) {
  var opts = (_assemblyLib || []).filter(function (a) {
    return a.cls === "Wall" && /curtain/i.test(a.id + " " + a.name);
  });
  var cur = current || "";
  var html =
    "<td class='preset-cell'><select class='summary-preset-select bw-inline-select' title='A punched window, or a curtain wall traced as one window: its glazed wall assembly' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'><option value=''>(punched window)</option>";
  var found = false;
  for (var i = 0; i < opts.length; i++) {
    var sel = opts[i].id === cur ? " selected" : "";
    if (sel) found = true;
    html +=
      "<option value='" + _escAttr(opts[i].id) + "'" + sel + ">curtain wall: " + _escAttr(opts[i].name) + "</option>";
  }
  if (cur && !found) html += "<option value='" + _escAttr(cur) + "' selected>(legacy: " + _escAttr(cur) + ")</option>";
  return html + "</select></td>";
}

// A floor's cell in the Facing column: the top floor, whose inside area is
// OBJECTIVE's ceiling (S11 Roof d_85; roadmap V4-7). One radio across the
// whole project; the default (the last floor sheet's) shows checked until the
// user moves it.
function _renderTopFloorCell(polyIdx, pageNum, top) {
  var on = top && top.pageNum === pageNum && top.polyIdx === polyIdx;
  var tip = on
    ? top.explicit
      ? "The top floor: its inside area is OBJECTIVE's ceiling (S11 Roof)"
      : "The top floor by default (the last floor sheet): its inside area is OBJECTIVE's ceiling (S11 Roof). Pick another floor to move it."
    : "Make this the top floor: its inside area becomes OBJECTIVE's ceiling (S11 Roof)";
  return (
    "<td class='facing-cell'><label class='summary-top-floor' title=\"" +
    tip +
    "\"><input type='radio' name='summary-top-floor' class='summary-top-floor-radio' data-poly-idx='" +
    polyIdx +
    "' data-page-num='" +
    pageNum +
    "'" +
    (on ? " checked" : "") +
    " /> top floor" +
    (on && !top.explicit ? " <span class='net-label'>default</span>" : "") +
    "</label></td>"
  );
}

// A stamped copy's mark in the summary table: "=" and its source's name.
function _sameAsMark(poly) {
  if (!poly || !poly.same_as) return "";
  var pages = ProjectStore.getProject().pages;
  var label = null;
  for (var i = 0; i < pages.length && !label; i++) {
    var polys = PolygonTool.getPolygons(pages[i].pageNum);
    for (var j = 0; j < polys.length; j++)
      if (polys[j].id === poly.same_as) {
        label = polys[j].label;
        break;
      }
  }
  return (
    " <span class='net-label' title='Same size as " +
    _escAttr(label || "its source") +
    ": OBJECTIVE counts them as one size'>= " +
    _escAttr(label || "copy") +
    "</span>"
  );
}

function _renderSummaryTable() {
  var project = ProjectStore.getProject();
  var top = topFloor(project);
  var html = "<table><thead><tr>";
  html += "<th>Sheet</th><th>Label</th>";
  html += "<th>Type</th><th>Tag</th><th>Scope</th><th>Facing</th><th>Preset</th>";
  html += "<th>Gross m\u00B2</th><th>Net m\u00B2</th>";
  html += "<th>Gross ft\u00B2</th><th>Net ft\u00B2</th>";
  html += "<th title='Depth (a pad or pier), or a floor\u2019s level(s): one storey per level'>Depth m / Level</th>";
  html += "<th>Length / Perim m</th><th></th>";
  html += "</tr></thead><tbody>";

  var grandGrossM2 = 0,
    grandNetM2 = 0,
    grandGrossFt2 = 0,
    grandNetFt2 = 0;
  var hasAnyData = false;
  var toggleIdx = 0;

  for (var p = 0; p < project.pages.length; p++) {
    var page = project.pages[p];
    var pageNum = page.pageNum;
    var assoc = PolygonTool.buildAssociationMap(pageNum);
    // Polylines are linear features — collected separately since they don't
    // associate with walls/windows and carry length instead of area.
    var allMeas = PolygonTool.getAllMeasurements(pageNum);
    var allPolys = PolygonTool.getPolygons(pageNum);
    var polylines = [];
    for (var mi = 0; mi < allMeas.length; mi++) {
      if (allMeas[mi].type !== "polyline") continue;
      for (var mj = 0; mj < allPolys.length; mj++) {
        if (allPolys[mj].id === allMeas[mi].id) {
          polylines.push({ measurement: allMeas[mi], polyIdx: mj });
          break;
        }
      }
    }
    if (assoc.walls.length === 0 && assoc.orphanWindows.length === 0 && polylines.length === 0) continue;

    var sheetLabel = page.sheetId || "Page " + pageNum;
    var tail = _buildSheetTail(page);
    hasAnyData = true;

    // Sheet header row
    html += "<tr class='summary-sheet-row'><td colspan='14'>" + sheetLabel + tail + "</td></tr>";

    var pageGrossM2 = 0,
      pageNetM2 = 0,
      pageGrossFt2 = 0,
      pageNetFt2 = 0;

    // Wall rows
    for (var w = 0; w < assoc.walls.length; w++) {
      var wall = assoc.walls[w];
      var wm = wall.measurement;
      var hasChildren = wall.children.length > 0;

      // Compute net
      var wallNetM2 = wm.areaM2;
      var wallNetFt2 = wm.areaFt2;
      if (hasChildren && wm.areaM2 !== null) {
        for (var ci = 0; ci < wall.children.length; ci++) {
          var ch = wall.children[ci].measurement;
          if (ch.areaM2 !== null) {
            if (ch.mode !== "add") {
              wallNetM2 -= ch.areaM2;
              wallNetFt2 -= ch.areaFt2;
            } else {
              wallNetM2 += ch.areaM2;
              wallNetFt2 += ch.areaFt2;
            }
          }
        }
      }

      if (wm.areaM2 !== null) {
        pageGrossM2 += wm.areaM2;
        pageGrossFt2 += wm.areaFt2;
        pageNetM2 += wallNetM2;
        pageNetFt2 += wallNetFt2;
      }

      // Wall row
      var chevron = hasChildren
        ? "<span class='wall-toggle' data-wall-idx='st" + toggleIdx + "' data-expanded='0'>\u25B6</span> "
        : "";
      var netSuffix = hasChildren ? " <span class='net-label'>net</span>" : "";
      html += "<tr>";
      html += "<td></td>";
      html +=
        "<td class='label-cell' data-poly-idx='" +
        wall.polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Click to rename'>" +
        chevron +
        wm.label +
        netSuffix +
        "</td>";
      html += "<td class='type-cell'>area</td>";
      html += _renderTagSelect("area", wall.polyIdx, pageNum, wm.component);
      html += _renderScopeSelect(wall.polyIdx, pageNum, wm.scope);
      // Facing is offered on any sheet (Andy 2026-12-03: a wall traced on a
      // wall SECTION must take a facing too). Only a polygon tagged as
      // something other than an exterior wall (a slab, a roof...) has none.
      var takesFacing =
        !wm.component ||
        wm.component === "wall_exterior" ||
        wm.component === "elevation_view" ||
        wm.component === "roof_gable";
      if (isFloor(allPolys[wall.polyIdx])) html += _renderTopFloorCell(wall.polyIdx, pageNum, top);
      else html += _renderFacingSelect(wall.polyIdx, pageNum, wm.facing, takesFacing);
      html += _renderPresetSelect(wm.component, wall.polyIdx, pageNum, wm.assembly_preset, allPolys[wall.polyIdx]);
      if (wm.component === "elevation_view") {
        // a frame has no area: the plan's faces behind it are the wall
        html += "<td class='num' colspan='4'>view frame</td>";
      } else if (wm.areaM2 !== null) {
        html += "<td class='num'>" + wm.areaM2.toFixed(2) + "</td>";
        html += "<td class='num'>" + wallNetM2.toFixed(2) + "</td>";
        html += "<td class='num'>" + wm.areaFt2.toFixed(2) + "</td>";
        html += "<td class='num'>" + wallNetFt2.toFixed(2) + "</td>";
      } else {
        html += "<td class='num' colspan='4'>\u2014</td>";
      }
      // an exterior wall on an elevation or section: the level of its bottom edge
      var wallLevel =
        takesFacing &&
        wm.component !== "elevation_view" &&
        (page.classification === "elevation" || page.classification === "section");
      if (isFloor(allPolys[wall.polyIdx]) || wm.component === "roof_plan" || wallLevel)
        html += _renderLevelsInput(allPolys[wall.polyIdx], wall.polyIdx, pageNum);
      else html += _renderDepthInput(wm.component, wall.polyIdx, pageNum, wm.depth_m);
      html += "<td class='num'>" + (wm.perimeterM !== null ? wm.perimeterM.toFixed(2) : "") + "</td>";
      html +=
        "<td class='del-cell' data-poly-idx='" +
        wall.polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Delete'>\u00D7</td>";
      html += "</tr>";

      // Detail rows (children)
      if (hasChildren) {
        for (var cj = 0; cj < wall.children.length; cj++) {
          var child = wall.children[cj];
          var cm = child.measurement;
          var cPrefix = cm.mode !== "add" ? "\u2212" : "+";
          html += "<tr class='detail-row to-win' data-parent='st" + toggleIdx + "'>";
          html += "<td></td>";
          html +=
            "<td class='label-cell' data-poly-idx='" +
            child.polyIdx +
            "' data-page-num='" +
            pageNum +
            "' title='Click to rename'>" +
            cPrefix +
            " " +
            cm.label +
            "</td>";
          html += "<td class='type-cell'>" + (cm.type || "window") + _sameAsMark(allPolys[child.polyIdx]) + "</td>";
          html += _renderTagSelect(cm.type || "window", child.polyIdx, pageNum, cm.component);
          html += _renderScopeSelect(child.polyIdx, pageNum, cm.scope);
          html += "<td class='facing-cell'>" + (wm.facing ? "\u21b3 " + wm.facing : "") + "</td>";
          html += _renderPresetSelect(
            cm.component,
            child.polyIdx,
            pageNum,
            cm.assembly_preset,
            allPolys[child.polyIdx]
          );
          if (cm.areaM2 !== null) {
            html += "<td class='num'>" + cPrefix + cm.areaM2.toFixed(2) + "</td>";
            html += "<td class='num'></td>";
            html += "<td class='num'>" + cPrefix + cm.areaFt2.toFixed(2) + "</td>";
            html += "<td class='num'></td>";
          } else {
            html += "<td colspan='4'></td>";
          }
          html += _renderDepthInput(cm.component, child.polyIdx, pageNum, cm.depth_m);
          html += "<td class='num'>" + (cm.perimeterM !== null ? cm.perimeterM.toFixed(2) : "") + "</td>";
          html +=
            "<td class='del-cell' data-poly-idx='" +
            child.polyIdx +
            "' data-page-num='" +
            pageNum +
            "' title='Delete'>\u00D7</td>";
          html += "</tr>";
        }
        toggleIdx++;
      }
    }

    // Orphan windows
    for (var o = 0; o < assoc.orphanWindows.length; o++) {
      var om = assoc.orphanWindows[o].measurement;
      var oPrefix = om.mode !== "add" ? "\u2212" : "+";
      html += "<tr class='to-win'>";
      html += "<td></td>";
      html +=
        "<td class='label-cell' data-poly-idx='" +
        assoc.orphanWindows[o].polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Click to rename'>" +
        om.label +
        " (unassociated)</td>";
      html +=
        "<td class='type-cell'>" +
        (om.type || "window") +
        _sameAsMark(allPolys[assoc.orphanWindows[o].polyIdx]) +
        "</td>";
      html += _renderTagSelect(om.type || "window", assoc.orphanWindows[o].polyIdx, pageNum, om.component);
      html += _renderScopeSelect(assoc.orphanWindows[o].polyIdx, pageNum, om.scope);
      html += "<td class='facing-cell'></td>";
      html += _renderPresetSelect(
        om.component,
        assoc.orphanWindows[o].polyIdx,
        pageNum,
        om.assembly_preset,
        allPolys[assoc.orphanWindows[o].polyIdx]
      );
      if (om.areaM2 !== null) {
        html += "<td class='num'>" + oPrefix + om.areaM2.toFixed(2) + "</td><td class='num'></td>";
        html += "<td class='num'>" + oPrefix + om.areaFt2.toFixed(2) + "</td><td class='num'></td>";
      } else {
        html += "<td colspan='4'>\u2014</td>";
      }
      html += _renderDepthInput(om.component, assoc.orphanWindows[o].polyIdx, pageNum, om.depth_m);
      html += "<td class='num'>" + (om.perimeterM !== null ? om.perimeterM.toFixed(2) : "") + "</td>";
      html +=
        "<td class='del-cell' data-poly-idx='" +
        assoc.orphanWindows[o].polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Delete'>\u00D7</td>";
      html += "</tr>";
    }

    // Polyline rows — linear features (interior walls, interior footings).
    // Length goes in the shared "Length / Perim m" column; area columns blank.
    for (var pk = 0; pk < polylines.length; pk++) {
      var ple = polylines[pk];
      var pm = ple.measurement;
      html += "<tr class='to-polyline'>";
      html += "<td></td>";
      html +=
        "<td class='label-cell' data-poly-idx='" +
        ple.polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Click to rename'>" +
        pm.label +
        "</td>";
      html += "<td class='type-cell'>polyline</td>";
      html += _renderTagSelect("polyline", ple.polyIdx, pageNum, pm.component);
      html += _renderScopeSelect(ple.polyIdx, pageNum, pm.scope);
      html += "<td class='facing-cell'></td>";
      html += _renderPresetSelect(pm.component, ple.polyIdx, pageNum, pm.assembly_preset);
      html += "<td class='num' colspan='4'>\u2014</td>";
      html += _renderDepthInput(pm.component, ple.polyIdx, pageNum, pm.depth_m);
      html += "<td class='num'>" + (pm.lengthM !== null ? pm.lengthM.toFixed(2) : "") + "</td>";
      html +=
        "<td class='del-cell' data-poly-idx='" +
        ple.polyIdx +
        "' data-page-num='" +
        pageNum +
        "' title='Delete'>\u00D7</td>";
      html += "</tr>";
    }

    // Page subtotal — only meaningful when the page has area measurements.
    if (assoc.walls.length > 1 || assoc.orphanWindows.length > 0) {
      html += "<tr class='summary-total-row'><td></td><td>" + sheetLabel + " Total</td>";
      html += "<td colspan='5'></td>";
      html += "<td class='num'>" + pageGrossM2.toFixed(2) + "</td>";
      html += "<td class='num'>" + pageNetM2.toFixed(2) + "</td>";
      html += "<td class='num'>" + pageGrossFt2.toFixed(2) + "</td>";
      html += "<td class='num'>" + pageNetFt2.toFixed(2) + "</td>";
      html += "<td colspan='3'></td></tr>";
    }

    grandGrossM2 += pageGrossM2;
    grandNetM2 += pageNetM2;
    grandGrossFt2 += pageGrossFt2;
    grandNetFt2 += pageNetFt2;
  }

  // Grand total
  if (hasAnyData) {
    html += "<tr class='summary-grand-total'><td></td><td>Grand Total</td>";
    html += "<td colspan='5'></td>";
    html += "<td class='num'>" + grandGrossM2.toFixed(2) + "</td>";
    html += "<td class='num'>" + grandNetM2.toFixed(2) + "</td>";
    html += "<td class='num'>" + grandGrossFt2.toFixed(2) + "</td>";
    html += "<td class='num'>" + grandNetFt2.toFixed(2) + "</td>";
    html += "<td colspan='3'></td></tr>";
  }

  html += "</tbody></table>";

  if (!hasAnyData) {
    html = "<p class='empty summary-empty'>No measurements yet. Press <b>M</b> to measure areas.</p>";
  }

  document.getElementById("summary-content").innerHTML = html;

  // Bind chevron toggles
  var panel = document.getElementById("summary-content");
  var toggles = panel.querySelectorAll(".wall-toggle");
  for (var t = 0; t < toggles.length; t++) {
    toggles[t].addEventListener("click", function (e) {
      e.stopPropagation();
      var wallIdx = this.dataset.wallIdx;
      var expanded = this.dataset.expanded === "1";
      this.dataset.expanded = expanded ? "0" : "1";
      this.textContent = expanded ? "\u25B6" : "\u25BC";
      var details = panel.querySelectorAll(".detail-row[data-parent='" + wallIdx + "']");
      for (var d = 0; d < details.length; d++) {
        details[d].style.display = expanded ? "none" : "table-row";
      }
    });
  }

  // Bind label rename
  var labelCells = panel.querySelectorAll(".label-cell");
  for (var lc = 0; lc < labelCells.length; lc++) {
    labelCells[lc].addEventListener("click", function (e) {
      var polyIdx = parseInt(this.dataset.polyIdx, 10);
      var pageNum = parseInt(this.dataset.pageNum, 10);
      _startSummaryLabelEdit(this, pageNum, polyIdx);
    });
  }

  // Bind delete buttons
  var delCells = panel.querySelectorAll(".del-cell");
  for (var dc = 0; dc < delCells.length; dc++) {
    delCells[dc].addEventListener("click", function (e) {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.deletePolygon(pg, idx);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      _renderSummaryTable();
      if (pg === _currentPage) {
        _refreshMeasurements();
        Viewer.requestRedraw();
      }
      setStatus("Measurement deleted", "ready");
    });
  }

  // Bind inline Tag + Preset selects — changing either one re-classifies
  // the polygon, persists via savePolygons, and re-renders the table (so
  // the preset column visibility updates when Tag toggles in/out of a
  // wall-type component).
  var tagSelects = panel.querySelectorAll(".summary-tag-select");
  for (var ts = 0; ts < tagSelects.length; ts++) {
    tagSelects[ts].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setComponent(pg, idx, this.value);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      _renderSummaryTable();
      setStatus("Tag updated", "ready");
      if (pg === _currentPage) {
        _refreshMeasurements();
        // a host retagged as a view frame (or back) changes the plan's walls drawn over it, and their status
        Viewer.requestRedraw();
      }
    });
  }

  var foundationSelects = panel.querySelectorAll(".summary-foundation-select");
  for (var fd = 0; fd < foundationSelects.length; fd++) {
    foundationSelects[fd].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setFoundationPreset(pg, idx, this.value);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      setStatus("Foundation walls' assembly updated", "ready");
    });
  }

  var presetSelects = panel.querySelectorAll(".summary-preset-select");
  for (var ps = 0; ps < presetSelects.length; ps++) {
    presetSelects[ps].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setAssemblyPreset(pg, idx, this.value);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      setStatus("Preset updated", "ready");
    });
  }

  // Scope selects — flipping to "garage" reroutes a polygon's contribution
  // to the garage_* dim counterpart via polygon-map's two-scope aggregator.
  // No re-render needed: only the polygon record changes, visible columns
  // (Tag/Preset/Depth) are unaffected.
  var facingSelects = panel.querySelectorAll(".summary-facing-select");
  for (var fs = 0; fs < facingSelects.length; fs++) {
    facingSelects[fs].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setFacing(pg, idx, this.value);
      // A facing says the polygon is an exterior wall: tag an untagged one so
      // OBJECTIVE's import counts it whatever the sheet's classification.
      var poly = PolygonTool.getPolygons(pg)[idx];
      if (this.value && poly && !poly.component) PolygonTool.setComponent(pg, idx, "wall_exterior");
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      setStatus(this.value ? "Facing set: " + this.value + " (its windows and doors too)" : "Facing cleared", "ready");
      _renderSummaryTable();
    });
  }

  // The top floor: one across the project. Picking a floor sets it there and
  // clears it on every other floor, on every sheet.
  var topRadios = panel.querySelectorAll(".summary-top-floor-radio");
  for (var tr = 0; tr < topRadios.length; tr++) {
    topRadios[tr].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      var pages = ProjectStore.getProject().pages;
      for (var pi = 0; pi < pages.length; pi++) {
        var n = pages[pi].pageNum;
        var polys = PolygonTool.getPolygons(n);
        var changed = false;
        for (var k = 0; k < polys.length; k++) {
          var want = n === pg && k === idx;
          if ((polys[k].top_floor === true) !== want) {
            PolygonTool.setTopFloor(n, k, want);
            changed = true;
          }
        }
        if (changed) ProjectStore.savePolygons(n, polys);
      }
      var poly = PolygonTool.getPolygons(pg)[idx];
      setStatus("Top floor: " + ((poly && poly.label) || "floor") + " (OBJECTIVE's ceiling, S11 Roof)", "ready");
      _renderSummaryTable();
    });
  }

  var scopeSelects = panel.querySelectorAll(".summary-scope-select");
  for (var ss = 0; ss < scopeSelects.length; ss++) {
    scopeSelects[ss].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setScope(pg, idx, this.value);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      setStatus("Scope updated: " + this.value, "ready");
      // a garage floor is never the top floor: the default may move
      if (isFloor(Object.assign({}, PolygonTool.getPolygons(pg)[idx], { scope: "building" }))) _renderSummaryTable();
    });
  }

  var levelInputs = panel.querySelectorAll(".summary-levels-input");
  for (var li = 0; li < levelInputs.length; li++) {
    levelInputs[li].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      var imperial = _levelsImperial(pg);
      var r = parseLevels(this.value, imperial);
      if (r.error) {
        setStatus(r.error, "error");
        this.value = sayLevels(PolygonTool.getPolygons(pg)[idx].levels_m, imperial);
        return;
      }
      PolygonTool.setLevels(pg, idx, r.levels);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      this.value = sayLevels(r.levels, imperial);
      setStatus(
        r.levels.length
          ? "Level" + (r.levels.length > 1 ? "s " : " ") + this.value + (r.levels.length > 1 ? ": one storey each" : "")
          : "Level cleared",
        "ready"
      );
    });
  }

  var stepInputs = panel.querySelectorAll(".summary-step-input");
  for (var si = 0; si < stepInputs.length; si++) {
    stepInputs[si].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      var imperial = _levelsImperial(pg);
      var poly = PolygonTool.getPolygons(pg)[idx];
      var was = poly && poly.step_m != null ? poly.step_m : null;
      var say = function (v) {
        return v === null ? "" : (v > 0 ? "+" : "") + sayLevels([v], imperial);
      };
      var r = parseLevels(this.value, imperial);
      if (r.error || r.levels.length > 1) {
        setStatus(r.error ? r.error.replace("is not a level", "is not a step") : "A floor has one step", "error");
        this.value = say(was);
        return;
      }
      var step = r.levels.length && r.levels[0] !== 0 ? r.levels[0] : null;
      PolygonTool.setStep(pg, idx, step);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      this.value = say(step);
      setStatus(
        step === null
          ? "Step cleared: " + ((poly && poly.label) || "the floor") + " stands at its storey's level"
          : "Step " +
              this.value +
              ": " +
              ((poly && poly.label) || "the floor") +
              " is a zone of its storey, its floor that far from the storey's level",
        "ready"
      );
    });
  }

  // Depth inputs — meaningful for pad_pier (plan-area * depth -> volume).
  // Use `change` (not `input`) so partial typing doesn't thrash the save
  // pipeline; the value commits when the field loses focus or Enter is pressed.
  var depthInputs = panel.querySelectorAll(".summary-depth-input");
  for (var di = 0; di < depthInputs.length; di++) {
    depthInputs[di].addEventListener("change", function () {
      var idx = parseInt(this.dataset.polyIdx, 10);
      var pg = parseInt(this.dataset.pageNum, 10);
      PolygonTool.setDepth(pg, idx, this.value);
      ProjectStore.savePolygons(pg, PolygonTool.getPolygons(pg));
      setStatus("Depth updated", "ready");
    });
  }
}

function _startSummaryLabelEdit(cell, pageNum, polyIdx) {
  var currentLabel = cell.textContent
    .replace(/^[\u25B6\u25BC]\s*/, "")
    .replace(/\s*net$/, "")
    .trim();
  var input = document.createElement("input");
  input.type = "text";
  input.value = currentLabel;
  input.className = "label-edit-input";
  input.style.width = "100%";
  cell.textContent = "";
  cell.appendChild(input);
  input.focus();
  input.select();

  function commit() {
    var newLabel = input.value.trim() || currentLabel;
    PolygonTool.renamePolygon(pageNum, polyIdx, newLabel);
    ProjectStore.savePolygons(pageNum, PolygonTool.getPolygons(pageNum));
    if (pageNum === _currentPage) {
      Viewer.requestRedraw();
      _refreshMeasurements();
    }
    _renderSummaryTable();
  }

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      _renderSummaryTable();
    }
  });
  input.addEventListener("blur", commit);
}

/* ── Export ────────────────────────────────────────────── */

function exportCSV() {
  ProjectStore.download(ProjectStore.measurementsToCSV(), "takeoffeh-measurements.csv", "text/csv");
}

function exportJSON() {
  ProjectStore.download(ProjectStore.toJSON(), "takeoffeh-project.json", "application/json");
}

// A page's scale and units, or null when it has none: inches for a sheet
// measured in feet or inches, millimetres otherwise.
/* ── The plan's walls on an elevation (TAKEOFF-PROJECTED-HOSTS.md Phase 1b) ── */

// Each view's faces as the plan and the storeys make them, drawn under the trace (not editable): solid where the
// face is nearest the viewer, dashed where it is recessed, the parapet a band over the top storey. The check is by
// eye (the drawn faces sit on the architect's wall lines, or the plan, the levels or the grid are wrong), and by
// the openings: one whose centre is on no face is named in the status. View ▸ Plan's Walls on Elevations hides it.
var _planWalls = (typeof localStorage === "undefined" ? null : localStorage.getItem("takeoff.planWalls")) !== "off";
var _faces = { key: null, res: null, said: null };

function _projectedFor(pageNum) {
  var key = pageNum + ":" + ProjectStore.revision();
  if (_faces.key !== key) {
    _faces.key = key;
    _faces.res = projectedFaces(ProjectStore.getProject(), pageNum);
    _sayProjected(pageNum, _faces.res);
  }
  return _faces.res;
}

function _sayProjected(pageNum, r) {
  var page = ProjectStore.getPage(pageNum) || {};
  var sheet = page.sheetId || "page " + pageNum;
  var text;
  if (r.refused) text = sheet + ": the plan's walls are not drawn: " + r.refused;
  else
    text =
      sheet +
      ", the plan's walls: " +
      r.views
        .map(function (v) {
          if (v.refused) return v.facing + " not drawn (" + v.refused + ")";
          return (
            v.facing +
            " from " +
            v.datum +
            (v.off.length
              ? ", " +
                v.off.length +
                " of " +
                v.openings +
                " openings on no face (" +
                v.off.slice(0, 4).join("; ") +
                ")"
              : ", its " + v.openings + " openings on its faces")
          );
        })
        .join(" · ");
  if (text === _faces.said) return;
  _faces.said = text;
  var bad =
    r.refused ||
    r.views.some(function (v) {
      return v.refused || v.off.length;
    });
  setStatus(text, bad ? "error" : "ready");
}

function _drawProjectedFaces(ctx, pageNum) {
  if (!_planWalls) return;
  var page = ProjectStore.getPage(pageNum);
  if (!page || (page.classification !== "elevation" && page.classification !== "section")) return;
  var r = _projectedFor(pageNum);
  if (!r || r.refused) return;
  var px = 1 / Math.max(Viewer.getZoom(), 0.05);
  var rect = function (f) {
    var a = Viewer.pdfToCanvas({ x: f.x0, y: f.y0 });
    var b = Viewer.pdfToCanvas({ x: f.x1, y: f.y1 });
    return [a.x, a.y, b.x - a.x, b.y - a.y];
  };
  ctx.save();
  r.views.forEach(function (v) {
    if (v.refused) return;
    v.faces.forEach(function (f) {
      var q = rect(f);
      ctx.fillStyle = f.solid ? "rgba(77, 208, 225, 0.08)" : "rgba(77, 208, 225, 0.03)";
      ctx.fillRect(q[0], q[1], q[2], q[3]);
      ctx.strokeStyle = f.solid ? "rgba(77, 208, 225, 0.95)" : "rgba(77, 208, 225, 0.55)";
      ctx.lineWidth = Math.min(6, Math.max(1, 1.5 * px));
      ctx.setLineDash(f.solid ? [] : [6 * px, 4 * px]);
      ctx.strokeRect(q[0], q[1], q[2], q[3]);
    });
    v.parapet.forEach(function (f) {
      var q = rect(f);
      ctx.strokeStyle = "rgba(255, 176, 0, 0.8)";
      ctx.lineWidth = Math.min(6, Math.max(1, 1.25 * px));
      ctx.setLineDash([4 * px, 3 * px]);
      ctx.strokeRect(q[0], q[1], q[2], q[3]);
    });
  });
  ctx.restore();
}

function togglePlanWalls() {
  _planWalls = !_planWalls;
  try {
    localStorage.setItem("takeoff.planWalls", _planWalls ? "on" : "off");
  } catch {
    /* private mode: the choice lasts the session */
  }
  _syncPlanWallsItem();
  _faces.said = null;
  Viewer.requestRedraw();
  setStatus(_planWalls ? "The plan's walls are drawn on elevations" : "The plan's walls are hidden", "ready");
}

function _syncPlanWallsItem() {
  var mark = document.getElementById("to-plan-walls-mark");
  if (mark) mark.textContent = _planWalls ? "✓" : "";
}

/* ── Level lines: the user arbitrates a disagreement (TAKEOFF-PROJECTED-HOSTS.md Phase 1a) ── */

// Andy 2026-12-11: "IF the level line differs from the set stories from elsewhere, read or user-typed, then some
// form of arbitration should derive which is correct before proceeding." Two level lines of one view measure a
// storey's height on the sheet; where it differs from the storeys' own (the floors' Levels) by more than 2 quanta,
// a dialogue lays out the evidence (each neighbouring pair on the sheet, measured against the storeys) and asks:
// the storeys are right (the line is ruled, kept where the architect drew it), the elevation is right (the storey's
// level is retyped from the sheet, on every floor, the roof plan and host that carries it), or the line goes.
// Escape decides nothing: the line stays red until it is ruled on.
function _arbitrateLevels(pageNum, line) {
  var cal = ScaleManager.getCalibration(pageNum);
  if (!cal || !cal.pdfUnitsPerMetre) {
    setStatus("Set this sheet's scale: a level line is read against the storeys at the sheet's scale", "error");
    return;
  }
  var storeys = storeyLevels(ProjectStore.getProject());
  var chk = checkLevels(GridTool.levelLines(pageNum), cal.pdfUnitsPerMetre, storeys);
  var open = chk.pairs.filter(function (p) {
    return (p.upper === line || p.lower === line) && !p.agree && !ruledOn(p);
  });
  if (!open.length) {
    var mine = chk.pairs.filter(function (p) {
      return p.upper === line || p.lower === line;
    });
    if (mine.length)
      setStatus(
        "Level line " + storeyAt(storeys, line.level_m).name + ": the sheet agrees with the storeys (within 2 mm)",
        "ready"
      );
    return;
  }
  _levelDialog(pageNum, line, open[0], chk, storeys, cal);
}

function _levelDialog(pageNum, line, pair, chk, storeys, cal) {
  var imperial = _levelsImperial(pageNum);
  var mm = function (m) {
    return sayLevels([Math.round(m * 1000) / 1000], imperial) + (imperial ? "" : " mm");
  };
  var nm = function (l) {
    return storeyAt(storeys, l.level_m).name;
  };
  var page = ProjectStore.getPage(pageNum) || {};
  var sheet = page.sheetId || "page " + pageNum;
  var mine = storeyAt(storeys, line.level_m);
  var other = line === pair.upper ? pair.lower : pair.upper;
  var fromSheet = levelFromElevation(pair, line, storeys);
  var dlg = document.getElementById("to-levels");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "to-levels";
    dlg.className = "to-dialog";
    document.body.appendChild(dlg);
  }
  var esc = function (t) {
    return String(t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  // the evidence: every neighbouring pair on this sheet, so a line that disagrees alone shows itself
  var rows = chk.pairs
    .map(function (p) {
      return (
        "<li>" +
        esc(nm(p.lower) + " → " + nm(p.upper)) +
        ": the sheet " +
        esc(mm(p.measured)) +
        ", the storeys " +
        esc(mm(p.said)) +
        (p.agree ? " ✓" : " (" + esc((p.off > 0 ? "+" : "") + mm(p.off)) + ")") +
        "</li>"
      );
    })
    .join("");
  var others = chk.pairs.filter(function (p) {
    return p !== pair;
  });
  var lead =
    others.length &&
    others.every(function (p) {
      return p.agree;
    })
      ? "The sheet's other levels agree with the storeys, so its scale holds: the likelier fault is this line, or " +
        mine.name +
        "'s Level."
      : others.length
        ? "Other pairs disagree too: check the sheet's scale before ruling."
        : "One pair is all the sheet gives: nothing else on it says which is right.";
  dlg.innerHTML =
    '<form method="dialog">' +
    '<h2 class="to-dialog-title" tabindex="-1" autofocus>The elevation and the storeys disagree</h2>' +
    "<p>On " +
    esc(sheet) +
    ", " +
    esc(nm(pair.lower) + " → " + nm(pair.upper)) +
    " measures " +
    esc(mm(pair.measured)) +
    "; the storeys say " +
    esc(mm(pair.said)) +
    ". " +
    esc(mine.name) +
    "'s level, " +
    esc(mm(mine.level)) +
    ", comes from " +
    esc(mine.floors.join("; ")) +
    ".</p>" +
    "<ul>" +
    rows +
    "</ul>" +
    "<p>" +
    esc(lead) +
    "</p>" +
    '<div class="to-dialog-actions">' +
    '<button class="browse-btn" value="remove">Remove the line</button>' +
    (fromSheet.error
      ? ""
      : '<button class="browse-btn" value="sheet">The elevation: ' +
        esc(mine.name) +
        " becomes " +
        esc(mm(fromSheet.level)) +
        "</button>") +
    '<button class="browse-btn primary" value="storeys">The storeys are right</button>' +
    "</div></form>";
  dlg.returnValue = "";
  dlg.onclose = function () {
    var v = dlg.returnValue;
    if (v === "storeys") {
      GridTool.ruleLevel(pageNum, line, { by: "storeys", off: pair.off, with: other.level_m });
      setStatus(
        "The storeys stand: " +
          sheet +
          "'s " +
          mine.name +
          " line is " +
          mm(Math.abs(pair.off)) +
          " off them, kept where the sheet draws it",
        "ready"
      );
    } else if (v === "sheet") {
      var n = _retypeStoreyLevel(mine.level, fromSheet.level);
      GridTool.retypeLevel(mine.level, fromSheet.level);
      setStatus(
        mine.name +
          " is now " +
          mm(fromSheet.level) +
          " (was " +
          mm(mine.level) +
          "), from " +
          sheet +
          ": " +
          n +
          " trace(s) retyped",
        "ready"
      );
      if (document.getElementById("summary-panel").classList.contains("visible")) _renderSummaryTable();
    } else if (v === "remove") {
      GridTool.removeLevelLine(pageNum, line);
      setStatus("Level line removed", "ready");
    } else {
      setStatus(
        "Not ruled: " + sheet + "'s " + mine.name + " line stays red until it is (move it, or name it again)",
        "error"
      );
    }
    Viewer.requestRedraw();
  };
  dlg.showModal();
}

/** A storey's level retyped on every trace that carries it (floors, the roof plan, hosts). → the count. */
function _retypeStoreyLevel(from, to) {
  var n = 0;
  (ProjectStore.getProject().pages || []).forEach(function (page) {
    var polys = PolygonTool.getPolygons(page.pageNum);
    var hit = false;
    polys.forEach(function (p, idx) {
      if (!p.levels_m || !p.levels_m.length) return;
      var lv = p.levels_m.map(function (v) {
        return Math.abs(v - from) <= 1e-6 ? to : v;
      });
      if (lv.join() === p.levels_m.join()) return;
      PolygonTool.setLevels(page.pageNum, idx, lv);
      hit = true;
      n++;
    });
    if (hit) ProjectStore.savePolygons(page.pageNum, polys);
  });
  return n;
}

function _pageUnits(pageNum) {
  var cal = ScaleManager.getCalibration(pageNum);
  if (!cal || !cal.pdfUnitsPerMetre) return null;
  // the description's rule (description-export.mjs): this sheet's calibration
  // unit, else what the sheets say (a calibration's unit, a detected scale),
  // else the toggle, so the lattice drawn on is the one the description writes
  var imperial = cal.refUnit ? cal.refUnit === "ft" || cal.refUnit === "in" : null;
  if (imperial === null) {
    var said = ((ProjectStore.getProject() || {}).pages || [])
      .map(function (pg) {
        var c = pg.calibration || {};
        if (c.refUnit) return c.refUnit === "ft" || c.refUnit === "in";
        if (pg.scale && pg.scale.type) return pg.scale.type === "imperial";
        return null;
      })
      .filter(function (v) {
        return v !== null;
      });
    imperial = said.length ? said.indexOf(true) >= 0 : _scaleSystem === "imperial";
  }
  return { pdfUnitsPerMetre: cal.pdfUnitsPerMetre, imperial: imperial };
}

// A page's operator list with what the vector readers need alongside it.
function _pageOperators(pageNum) {
  return Promise.all([
    Loader.getOperatorList(pageNum),
    Loader.getViewportTransform(pageNum),
    Loader.getPageSize(pageNum)
  ]).then(function (r) {
    return { ops: r[0], vpTx: r[1], OPS: Loader.getOPS(), width: r[2].width, height: r[2].height };
  });
}

// The page on screen as a DXF at true scale, its line work sorted onto layers
// (js/dxf-export.mjs). Needs the page's scale: accepted or verified.
function exportDXF() {
  var pageNum = _currentPage;
  if (!Loader.isLoaded() || !pageNum) {
    setStatus("Open a drawing first", "error");
    return;
  }
  var cal = ScaleManager.getCalibration(pageNum);
  if (!cal || !cal.pdfUnitsPerMetre) {
    setStatus("Set this page's scale (Check Scale or Calibrate) before exporting a DXF", "error");
    return;
  }
  var imperial = cal.refUnit ? cal.refUnit === "ft" || cal.refUnit === "in" : _scaleSystem === "imperial";
  setStatus("Writing DXF for page " + pageNum + "…", "busy");
  _pageOperators(pageNum)
    .then(function (r) {
      var res = exportDxf(r.ops, r.vpTx, r.OPS, {
        pdfUnitsPerMetre: cal.pdfUnitsPerMetre,
        imperial: imperial,
        pageWidth: r.width,
        pageHeight: r.height
      });
      var base = (ProjectStore.getProject().fileName || "drawing").replace(/\.pdf$/i, "");
      ProjectStore.download(res.dxf, base + "-p" + pageNum + ".dxf", "application/dxf");
      console.log("[TakeOffEh] DXF page " + pageNum, res.stats);
      var walls = res.stats.layers.WALLS ? res.stats.layers.WALLS.entities : 0;
      setStatus(
        "DXF written: " +
          (res.stats.bytes / 1048576).toFixed(1) +
          " MB, " +
          Object.keys(res.stats.layers).length +
          " layers, " +
          walls +
          " wall faces (" +
          (imperial ? "inches" : "mm") +
          ")",
        "ready"
      );
    })
    .catch(function (err) {
      console.error("[TakeOffEh] DXF export failed", err);
      setStatus("DXF export failed: " + err.message, "error");
    });
}

// The whole trace as the building description (ABCD G1 TOML, opened in ABCD by
// File ▸ Open…): the grid, the storeys, each plan's zones and openings, and the
// roof (js/description-export.mjs).
function exportDescription() {
  if (!Loader.isLoaded()) {
    setStatus("Open a drawing first", "error");
    return;
  }
  var project = ProjectStore.getProject();
  // a pitch with no gable traced: a hip, Take Off surmises, but asks (Andy 2026-12-08)
  var ask = roofQuestion(project);
  if (ask && window.confirm(ask)) {
    ProjectStore.setParam("param_roof_shape", "hip");
    project = ProjectStore.getProject();
  }
  var gridPage = (project.pages || []).filter(function (p) {
    return p.grid && p.grid.lines && p.grid.lines.length;
  })[0];
  // the grid page's calibrated unit, else the sheets' scale labels, else the toggle
  var cal = gridPage ? ScaleManager.getCalibration(gridPage.pageNum) : null;
  var imperial = cal && cal.refUnit ? cal.refUnit === "ft" || cal.refUnit === "in" : undefined;
  Promise.all([_loadAssemblyLib(), _loadOpeningLib()]).then(function () {
    _describe(imperial);
  });
}

// The description, once each plan window an elevation's window disputes is ruled on (Phase 2c): a dispute opens
// the dialogue; a ruling writes again (the next dispute asks in turn); Escape writes it as it stands, the disputed
// windows unwritten and said at the top of the file.
function _describe(imperial) {
  var project = ProjectStore.getProject();
  var r = toDescription(project, {
    library: _assemblyLib || [],
    openings: _openingLib || undefined,
    imperial: imperial,
    fallbackImperial: _scaleSystem === "imperial"
  });
  if (r.refused) {
    setStatus(r.refused, "error");
    return;
  }
  var disputes = r.disputes || [];
  if (disputes.length) {
    var first = disputes[0];
    _windowDialog(
      disputes.filter(function (d) {
        return d.page === first.page && d.id === first.id;
      }),
      function (ruled) {
        if (ruled) _describe(imperial);
        else _writeDescription(project, r);
      }
    );
    return;
  }
  _writeDescription(project, r);
}

function _writeDescription(project, r) {
  var base = (project.fileName || "drawing.pdf").replace(/\.pdf$/i, "");
  ProjectStore.download(r.text, base + "-description.toml", "application/toml");
  // the grid's largest snap onto the quantum, and a snap near half the
  // quantum flagged: the scale is off (said by the page-grid export, retired)
  var g = r.gridLargest;
  var half = g.snap > 0.4 * r.quantum.m;
  setStatus(
    "Description written on the " +
      r.quantum.label +
      " quantum: " +
      (r.gridAlone
        ? "the grid" +
          (r.storeys ? " and the Storeys block's " + r.storeys + " storeys" : " alone") +
          " (no floors traced yet)"
        : r.plans + " plan(s)") +
      "; the grid's largest snap " +
      sayFine(g.snap, r.quantum) +
      (g.what ? " (" + g.what + ")" : "") +
      (half ? ": near half the quantum, check the scale" : "") +
      (r.warnings.length ? "; " + r.warnings.length + " \u26a0 at the top of the file (" + r.warnings[0] + ")" : ""),
    r.warnings.length || half ? "error" : "ready"
  );
}

/* ── Plan and elevation windows: the user arbitrates a disagreement (TAKEOFF-PROJECTED-HOSTS.md Phase 2c) ── */

// Andy 2026-12-11, §7 Q4: "Disagreements need user-arbitration in some form of dialogue". A window placed on the
// plan and an elevation's window that are one opening (the same storey and face line, overlapping along the face
// and up it) but differ by more than 2 quanta in centre, width, sill or height: the dialogue lays out each storey's
// evidence and asks which is right. The ruling is kept on the plan window (`win.ruled`); Escape decides nothing.
function _windowDialog(list, done) {
  var d0 = list[0];
  var q = function (n) {
    return _sayPanelLength(n / 1000);
  };
  var esc = function (t) {
    return String(t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  var said = function (o) {
    return q(o.width) + " wide, " + q(o.height) + " high, sill " + q(o.sill);
  };
  var rows = list
    .map(function (d) {
      var p = d.plan;
      var e = d.elevation;
      var ax = p.ax;
      var off = p.at[ax] - e.at[ax];
      var differ = [];
      if (off)
        differ.push(
          "its centre " +
            q(Math.abs(off)) +
            " " +
            (ax === 0 ? (off > 0 ? "east" : "west") : off > 0 ? "north" : "south")
        );
      if (p.width !== e.width)
        differ.push("width " + (p.width > e.width ? "+" : "\u2212") + q(Math.abs(p.width - e.width)));
      if (p.sill !== e.sill) differ.push("sill " + (p.sill > e.sill ? "+" : "\u2212") + q(Math.abs(p.sill - e.sill)));
      if (p.height !== e.height)
        differ.push("height " + (p.height > e.height ? "+" : "\u2212") + q(Math.abs(p.height - e.height)));
      return (
        "<li>Storey " +
        (d.k + 1) +
        ": the plan " +
        esc(said(p)) +
        "; " +
        esc(e.label) +
        " " +
        esc(said(e)) +
        " (the plan's: " +
        esc(differ.join(", ")) +
        ")</li>"
      );
    })
    .join("");
  var dlg = document.getElementById("to-windows");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "to-windows";
    dlg.className = "to-dialog";
    document.body.appendChild(dlg);
  }
  dlg.innerHTML =
    '<form method="dialog">' +
    '<h2 class="to-dialog-title" tabindex="-1" autofocus>The plan and the elevation disagree</h2>' +
    "<p>" +
    esc(d0.tag) +
    ", placed on " +
    esc(d0.sheet) +
    "'s plan with its row in the window schedule, and " +
    esc(d0.elevation.label) +
    " stand on one " +
    esc(d0.plan.facing) +
    " face as one opening, more than " +
    esc(q(2)) +
    " apart:</p>" +
    "<ul>" +
    rows +
    "</ul>" +
    "<p>Until it is ruled on, neither is written.</p>" +
    '<div class="to-dialog-actions">' +
    '<button class="browse-btn" value="elevation">The elevation is right</button>' +
    '<button class="browse-btn" value="plan">The plan is right</button>' +
    "</div></form>";
  dlg.returnValue = "";
  dlg.onclose = function () {
    var by = dlg.returnValue;
    if (by === "plan" || by === "elevation") {
      var idx = PolygonTool.getPolygons(d0.page).findIndex(function (p) {
        return p.id === d0.id;
      });
      PolygonTool.ruleWindow(d0.page, idx, {
        by: by,
        against: list.map(function (d) {
          return d.elevation.src;
        })
      });
      ProjectStore.savePolygons(d0.page, PolygonTool.getPolygons(d0.page));
      if (d0.page === _currentPage) _refreshMeasurements();
      setStatus(
        d0.tag + " (" + d0.sheet + "): " + (by === "plan" ? "the plan's" : "the elevation's") + " stands",
        "ready"
      );
      done(true);
    } else {
      // written as it stands, then said: the disputed windows are not in it
      done(false);
      setStatus(
        "Not ruled: " +
          d0.tag +
          " (" +
          d0.sheet +
          ") and " +
          d0.elevation.label +
          " are not in the description written (Export asks again)",
        "error"
      );
    }
  };
  dlg.showModal();
}

/* ── JSON Import ──────────────────────────────────────── */

function _bindJsonImport() {
  var jsonInput = document.getElementById("json-input");
  if (jsonInput) {
    jsonInput.addEventListener("change", function (e) {
      if (e.target.files.length > 0) _importJsonFile(e.target.files[0]);
      e.target.value = ""; // reset so same file can be re-imported
    });
  }
}

// Hydrate live modules (PolygonTool, ScaleManager, ruler state) from a
// persisted project JSON. Used by both JSON import and IndexedDB restore.
// Caller is responsible for having loaded the PDF first (polyline rendering
// needs an active page / scale calibration).
function _hydrateFromProjectData(data, pdfPageCount) {
  ProjectStore.restoreProject(data);

  var areaCount = 0,
    winCount = 0,
    rulerCount = 0;
  var maxPage = Math.min(data.pageCount, pdfPageCount);

  for (var i = 0; i < maxPage; i++) {
    var page = data.pages[i];
    var pageNum = page.pageNum || i + 1;
    if (page.polygons && page.polygons.length > 0) {
      PolygonTool.loadPolygons(pageNum, page.polygons);
      for (var pi = 0; pi < page.polygons.length; pi++) {
        if (page.polygons[pi].type === "window") winCount++;
        else areaCount++;
      }
    }
    if (page.calibration) ScaleManager.restoreCalibration(pageNum, page.calibration);
    if (page.grid) GridTool.loadGrid(pageNum, page.grid);
    if (page.rulers && page.rulers.length > 0) {
      _rulers[pageNum] = page.rulers.slice();
      rulerCount += page.rulers.length;
    }
  }

  _rulerUndoStack = [];
  _rulerRedoStack = [];
  _undoOrder = [];
  _redoOrder = [];

  return { areas: areaCount, windows: winCount, rulers: rulerCount };
}

function _importJsonFile(file) {
  var reader = new FileReader();
  reader.onload = function (e) {
    try {
      var data = JSON.parse(e.target.result);
    } catch (err) {
      setStatus("Import failed: invalid JSON file", "error");
      return;
    }

    if (!data.pages || !data.pageCount) {
      setStatus("Import failed: not a Take Off, Eh! project file", "error");
      return;
    }

    if (!Loader.isLoaded()) {
      setStatus("Load the PDF first, then import measurements", "error");
      return;
    }

    var pdfPageCount = Loader.getPageCount();
    if (data.pageCount !== pdfPageCount) {
      var proceed = confirm(
        "Project has " +
          data.pageCount +
          " pages but the loaded PDF has " +
          pdfPageCount +
          " pages.\n\nImport anyway? (measurements will be applied to matching page numbers)"
      );
      if (!proceed) return;
    }

    // The project takes over the session the PDF opened, and is saved now:
    // OBJECTIVE's Trust reads the newest saved session, which was the empty
    // one opening the PDF made (its PDF bytes are stored under its uuid).
    var session = ProjectStore.getProject();
    if (session.uuid) data.uuid = session.uuid;
    if (session.fileName) data.fileName = session.fileName;
    data.updatedAt = new Date().toISOString();

    var counts = _hydrateFromProjectData(data, pdfPageCount);
    ProjectStore.resumeAutosave();
    _renderParamsPanel();
    var areaCount = counts.areas;
    var winCount = counts.windows;
    var rulerCount = counts.rulers;

    // Refresh current page display
    var pageData = ProjectStore.getPage(_currentPage);
    _updateSheetInfo(pageData);
    _updateScaleLabel();
    // the prompt the PDF's opening raised asks nothing once the project has said this page's scale
    var scaleNow = ScaleManager.getState(_currentPage);
    if (scaleNow !== "none" && scaleNow !== "pending") closeScalePanel();
    _refreshMeasurements();
    Viewer.requestRedraw();

    setStatus(
      "Imported: " +
        areaCount +
        " areas, " +
        winCount +
        " windows, " +
        rulerCount +
        " rulers from " +
        (data.fileName || "project"),
      "ready"
    );
  };
  reader.readAsText(file);
}

/* ── Public API (exposed to HTML onclick handlers) ────── */

window.PP = {
  togglePlanWalls: togglePlanWalls,
  goToPage: goToPage,
  nextPage: nextPage,
  prevPage: prevPage,
  zoomIn: function () {
    Viewer.zoomIn();
  },
  zoomOut: function () {
    Viewer.zoomOut();
  },
  zoomFit: function () {
    Viewer.zoomFit();
  },
  exportCSV: exportCSV,
  exportJSON: exportJSON,
  exportDXF: exportDXF,
  exportDescription: exportDescription,
  undo: undo,
  redo: redo,
  copyGrids: copyGrids,
  openPdf: function () {
    els.fileInput.click();
  },
  openProject: function () {
    document.getElementById("json-input").click();
  },
  toggleOrtho: toggleOrtho,
  setDoorProduct: setDoorProduct,
  setPlanWindowTag: setPlanWindowTag,
  // Scale panel
  openScalePanel: openScalePanel,
  closeScalePanel: closeScalePanel,
  setScaleSystem: setScaleSystem,
  acceptScale: acceptScale,
  verifyScale: verifyScale,
  closeScaleFeedback: closeScaleFeedback,
  // Measure method
  setMeasureMethod: setMeasureMethod,
  setWindowMode: setWindowMode,
  // Phase 4b.1 — component tag + assembly preset
  setComponentTag: setComponentTag,
  setAssemblyPreset: setAssemblyPreset,
  // Auto-detect
  autoDetect: autoDetect,
  // Auto-calibrate (MAGIC C3)
  autoCalibrate: autoCalibrate,
  // C7d / C7e oculus — offset all edges one detent inward / outward
  tightenOculus: tightenOculus,
  loosenOculus: loosenOculus,
  // Summary table
  openSummaryTable: openSummaryTable,
  closeSummaryTable: closeSummaryTable,
  // Sample
  loadSample: loadSample
};

/* ── Boot ─────────────────────────────────────────────── */

document.addEventListener("DOMContentLoaded", init);
