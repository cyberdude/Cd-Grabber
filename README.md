# CD File Rescue Program

A resilient Node.js program that copies files and directories from a failing CD to local storage with automatic retry and crash recovery.

## Features

- **Automatic State Persistence**: Saves progress in `state.json` so you can resume after crashes
- **Smart Recovery**: Detects CD disconnections and automatically retries after 5 seconds
- **Recursive Copying**: Handles both files and directories (using `cp -R` for directories)
- **Progress Tracking**: Shows real-time progress with detailed logging
- **Crash-Resistant**: If the program crashes, just restart it - it will resume from where it left off

## Usage

1. **Start the program:**
   ```bash
   # Using default CD path (/Volumes/Music Backup 2)
   node index.js
   
   # Using custom CD path
   node index.js "/Volumes/My CD Name"
   
   # Show help
   node index.js --help
   npm run help
   ```

2. **First Run:**
   - The program will wait for the CD to be mounted at the specified path
   - Once detected, it scans all files and directories recursively
   - Creates `state.json` to track progress
   - Starts copying items one by one

3. **After a Crash:**
   - Simply restart the program with `npm start`
   - It will load the existing `state.json` and resume copying unprocessed items
   - No need to rescan the CD

4. **Output:**
   - All files are copied to `./copied-files/` directory
   - Progress is displayed in the console

## How It Works

1. **State Management**: Checks if `state.json` exists on startup
   - If yes: Resume from saved state
   - If no: Wait for CD, scan it, and create state

2. **Processing Loop**: For each item in state:
   - Tries to copy using `cp` (files) or `cp -R` (directories)
   - Marks item as processed on success
   - Saves state after each successful copy
   - Skips and continues if copy fails

3. **Disconnect Handling**: 
   - Detects when CD becomes unavailable
   - Waits 5 seconds
   - Checks if CD is back online
   - Retries the same item

4. **Completion**: Exits when all items are processed

## Files

- `index.js` - Main program
- `package.json` - Project configuration
- `state.json` - Auto-generated progress tracker (do not delete while copying!)
- `copied-files/` - Destination directory for rescued files

## Notes

- The program treats directories as single items - if a directory copy fails, it skips that entire directory
- State is saved after every successful copy to ensure minimal data loss on crashes
- The program will keep waiting for the CD to come back online during disconnections

