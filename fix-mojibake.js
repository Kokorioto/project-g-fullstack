// fix-mojibake.js
const fs = require("fs");
const path = require("path");

const ROOTS = ["frontend/src", "backend"]; // ajusta si es necesario

const MAP = {
  "Ã¡": "á",
  "Ã©": "é",
  "Ã­": "í",
  "Ã³": "ó",
  "Ãº": "ú",
  "Ã±": "ñ",
  "Ã": "Á",
  "Ã‰": "É",
  "Ã": "Í",
  "Ã“": "Ó",
  "Ãš": "Ú",
  "Ã‘": "Ñ",
};

function shouldProcess(file) {
  return [".js", ".jsx", ".ts", ".tsx", ".json", ".html"].includes(
    path.extname(file)
  );
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "dist", ".git"].includes(entry.name)) continue;
      walk(full);
    } else if (shouldProcess(full)) {
      let content = fs.readFileSync(full, "utf8");
      let original = content;
      for (const [bad, good] of Object.entries(MAP)) {
        content = content.split(bad).join(good);
      }
      if (content !== original) {
        console.log("Arreglando:", full);
        fs.writeFileSync(full, content, "utf8");
      }
    }
  }
}

for (const root of ROOTS) {
  if (fs.existsSync(root)) walk(root);
}
