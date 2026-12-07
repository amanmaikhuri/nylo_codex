import "dotenv/config";
import app from "./index.js";

const PORT = Number(process.env.PORT || 4000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("Nylo API could not listen: PORT must be an integer from 1 to 65535.");
  process.exit(1);
}

const server = app.listen(PORT, () => console.log("Nylo API listening on http://localhost:" + PORT));
server.on("error", error => {
  console.error("Nylo API could not listen:", error?.code || error?.name || "Error");
  process.exitCode = 1;
});
