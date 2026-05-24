const path = require("path");
const { run } = require("./runner");

const configPath = process.argv[2] || path.join(__dirname, "..", "config.yaml");
const dataPath = process.argv[3] || path.join(__dirname, "..", "data.xlsx");
const mode = process.argv[4] || "login";

run({ configPath, dataPath, mode }).catch((err) => {
  console.error("\n[FATAL]", err.message);
  process.exit(1);
});
