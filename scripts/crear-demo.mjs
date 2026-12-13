import { writeFileSync } from "node:fs";
import { jornadaExample } from "./jornada-example.mjs";

writeFileSync(new URL("./ejemplo.json", import.meta.url), JSON.stringify(jornadaExample()));
