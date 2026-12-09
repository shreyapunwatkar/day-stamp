# Run day.stamp on your laptop

Works on Windows, Mac and Linux. No keys needed.

## Once
1. Install **Node.js 22 or newer** (LTS) from nodejs.org. Restart the laptop after.
2. Unzip `day-stamp-laptop.zip`. You get a folder called `day-plan`.
3. Open a terminal **in that folder**:
   - Windows: open the folder, click the address bar, type `cmd`, press Enter.
   - Mac: right-click the folder → Services → New Terminal at Folder.
4. Type:
   ```
   npm install
   npm run build
   ```

5. Give the app a contact, so Wikipedia and Wikimedia don't limit it. Type this, with **your** GitHub name:
   ```
   echo FREE_MAPS_CONTACT=https://github.com/YOUR-NAME/day-stamp> .env
   ```
   (No GitHub yet? Any web address of yours works.)

## Every time
```
npm start
```
Open **http://localhost:8787** in Chrome. Stop it with **Ctrl + C** in the terminal.

## Other commands
- `npm test`: runs all the tests.
- `npm run dev`: for editing code; open http://localhost:5173 and changes show at once.
