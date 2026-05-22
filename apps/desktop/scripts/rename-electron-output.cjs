const fs = require("node:fs");
const path = require("node:path");

for (const entry of ["main/index", "preload/index"]) {
  const jsPath = path.join(__dirname, "..", "dist-electron", `${entry}.js`);
  const cjsPath = path.join(__dirname, "..", "dist-electron", `${entry}.cjs`);

  if (fs.existsSync(jsPath)) {
    fs.renameSync(jsPath, cjsPath);
  }
}

