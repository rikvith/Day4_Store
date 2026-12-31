import {randomBytes} from "node:crypto";
import fs from "node:fs";
if (!fs.existsSync(".env")) {
  fs.writeFileSync(".env", [
    "MONGO_URI=mongodb://127.0.0.1:27017/day4_store",
    "JWT_SECRET="+randomBytes(40).toString("hex"),
    "PORT=5080",""
  ].join("\n"),{flag:"wx",mode:0o600});
  console.log("Created backend/.env");
}
console.log("Settings ready. Run npm start.");
