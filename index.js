import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Parse command-line arguments
const args = process.argv.slice(2);
const CD_PATH = args[0] || "/Volumes/Music Backup 2";

// Configuration
const DEST_PATH = path.join(__dirname, "copied-files");
const STATE_FILE = path.join(__dirname, "state.json");
const RETRY_DELAY = 5000; // 5 seconds

// State Management Functions
function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, "utf8");
      const state = JSON.parse(data);
      console.log(
        `[STATE] Loaded existing state with ${state.items.length} items`
      );
      const processed = state.items.filter(
        (item) => item.hasBeenProcessed
      ).length;
      console.log(
        `[STATE] Progress: ${processed}/${state.items.length} items processed`
      );
      return state;
    }
    console.log("[STATE] No existing state found, will scan CD");
    return null;
  } catch (error) {
    console.error("[ERROR] Failed to load state:", error.message);
    return null;
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch (error) {
    console.error("[ERROR] Failed to save state:", error.message);
  }
}

// CD Scanner Functions
function isCDMounted() {
  try {
    return fs.existsSync(CD_PATH) && fs.statSync(CD_PATH).isDirectory();
  } catch (error) {
    return false;
  }
}

function scanDirectory(dirPath, relativeTo) {
  const items = [];

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      const relativePath = path.relative(relativeTo, fullPath);

      items.push({
        path: relativePath,
        hasBeenProcessed: false,
      });

      // Recursively scan subdirectories
      if (entry.isDirectory()) {
        try {
          const subItems = scanDirectory(fullPath, relativeTo);
          items.push(...subItems);
        } catch (error) {
          console.warn(`[WARN] Could not scan subdirectory: ${relativePath}`);
        }
      }
    }
  } catch (error) {
    console.error(
      `[ERROR] Failed to scan directory: ${dirPath}`,
      error.message
    );
  }

  return items;
}

function scanCD() {
  console.log(`[SCAN] Scanning CD at: ${CD_PATH}`);
  const items = scanDirectory(CD_PATH, CD_PATH);
  console.log(`[SCAN] Found ${items.length} items to copy`);
  return { items };
}

// Copy Functions
function copyItem(sourcePath, destPath, isRetry = false) {
  try {
    const sourceStats = fs.statSync(sourcePath);
    const isDirectory = sourceStats.isDirectory();

    // Ensure destination parent directory exists
    const destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    // Use cp command with appropriate flags
    const command = isDirectory
      ? `cp -Rv "${sourcePath}" "${destPath}"`
      : `cp -v "${sourcePath}" "${destPath}"`;

    execSync(command, { stdio: "inherit" });
    return true;
  } catch (error) {
    // Check if it's a CD disconnection error
    if (
      error.message.includes("ENOENT") ||
      error.message.includes("ENOTDIR") ||
      error.message.includes("No such file") ||
      error.message.includes("not a directory")
    ) {
      if (!isRetry) {
        throw new Error("CD_DISCONNECTED");
      }
    }
    return false;
  }
}

// Main Processing Loop
async function processItems(state) {
  // Create destination directory if it doesn't exist
  if (!fs.existsSync(DEST_PATH)) {
    fs.mkdirSync(DEST_PATH, { recursive: true });
    console.log(`[SETUP] Created destination directory: ${DEST_PATH}`);
  }

  const totalItems = state.items.length;
  let processedCount = state.items.filter(
    (item) => item.hasBeenProcessed
  ).length;

  for (let i = 0; i < state.items.length; i++) {
    const item = state.items[i];

    if (item.hasBeenProcessed) {
      continue;
    }

    const sourcePath = path.join(CD_PATH, item.path);
    const destPath = path.join(DEST_PATH, item.path);

    console.log(`\n[COPY] (${processedCount + 1}/${totalItems}) ${item.path}`);

    let success = false;
    let retryCount = 0;

    while (!success) {
      try {
        success = copyItem(sourcePath, destPath, retryCount > 0);

        if (success) {
          console.log(`[SUCCESS] Copied: ${item.path}`);
          item.hasBeenProcessed = true;
          processedCount++;
          saveState(state);
        } else {
          console.log(`[SKIP] Failed to copy (skipping): ${item.path}`);
          item.hasBeenProcessed = true; // Mark as processed to skip on next run
          processedCount++;
          saveState(state);
          break; // Move to next item
        }
      } catch (error) {
        if (error.message === "CD_DISCONNECTED") {
          console.log(
            `[DISCONNECTED] CD not accessible, waiting ${
              RETRY_DELAY / 1000
            } seconds...`
          );
          await wait(RETRY_DELAY);

          // Wait for CD to come back online
          while (!isCDMounted()) {
            console.log(
              "[WAITING] CD not mounted, checking again in 5 seconds..."
            );
            await wait(RETRY_DELAY);
          }

          console.log("[RECONNECTED] CD is back online, resuming...");
          retryCount++;
        } else {
          console.error(`[ERROR] Unexpected error: ${error.message}`);
          item.hasBeenProcessed = true; // Mark as processed to skip
          processedCount++;
          saveState(state);
          break;
        }
      }
    }
  }

  console.log("\n[COMPLETE] All items have been processed!");
  console.log(`[SUMMARY] Successfully copied files to: ${DEST_PATH}`);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Main Entry Point
async function main() {
  // Show help if requested
  if (args.includes("--help") || args.includes("-h")) {
    console.log("=== CD File Rescue Program ===\n");
    console.log("Usage: node index.js [CD_PATH]\n");
    console.log("Arguments:");
    console.log(
      '  CD_PATH    Path to CD/drive to copy from (default: "/Volumes/Music Backup 2")\n'
    );
    console.log("Examples:");
    console.log('  node index.js "/Volumes/My CD"');
    console.log('  node index.js "/Volumes/Music Backup 2"');
    process.exit(0);
  }

  console.log("=== CD File Rescue Program ===\n");
  console.log(`[CONFIG] CD Path: ${CD_PATH}`);
  console.log(`[CONFIG] Destination: ${DEST_PATH}\n`);

  // Check if state exists
  let state = loadState();

  if (!state) {
    // No state file, need to scan CD
    console.log("[INIT] Waiting for CD to be mounted...");

    while (!isCDMounted()) {
      console.log(`[WAITING] CD not found at: ${CD_PATH}`);
      console.log(
        `[WAITING] Checking again in ${RETRY_DELAY / 1000} seconds...`
      );
      await wait(RETRY_DELAY);
    }

    console.log("[INIT] CD detected!");
    state = scanCD();
    saveState(state);
    console.log("[STATE] Initial state saved\n");
  }

  // Process all items
  await processItems(state);

  console.log("\n[EXIT] Program finished successfully");
  process.exit(0);
}

// Run the program
main().catch((error) => {
  console.error("[FATAL ERROR]", error);
  process.exit(1);
});
