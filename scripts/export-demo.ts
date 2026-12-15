import { createInitialState } from "../src/lib/peta/seed";
const state = createInitialState();
state.project = { name: "Dummy · Skor Turnamen", description: state.project.description };
// UTF-8 hex avoids SQL escaping and SQL-mode differences. Never replace an existing seed.
const hex = Buffer.from(JSON.stringify(state), "utf8").toString("hex");
console.log(
  `INSERT INTO peta_testing.projects (seed_key, name, description, snapshot) VALUES ('dummy', 'Dummy · Skor Turnamen', 'Aplikasi skor pertandingan (data simulasi)', CONVERT(0x${hex} USING utf8mb4)) ON DUPLICATE KEY UPDATE id = id;`,
);
