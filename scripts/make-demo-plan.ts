/** Writes the demo house to a file, for the test Home Assistant and the Python tests. */
import { writeFileSync } from "node:fs";
import { buildDemoPlan } from "../preview/demo/build-plan.ts";

const file = new URL("../tests/fixtures/plans/valid/demo-house.json", import.meta.url);
writeFileSync(file, `${JSON.stringify(buildDemoPlan())}\n`);
