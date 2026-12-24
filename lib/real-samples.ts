import fs from "node:fs";
import path from "node:path";
import { RealSampleSchema, type RealSample } from "./samples";

/** Picker order. A file that has not been generated yet is left out. */
const REAL_SAMPLE_IDS = ["planted", "lora", "proteins"] as const;

/** Server only: read while the page is built. An invalid file fails the build. */
export function readRealSamples(dir = path.join(process.cwd(), "samples")): RealSample[] {
  return REAL_SAMPLE_IDS.flatMap((id) => {
    const file = path.join(dir, `${id}.json`);
    return fs.existsSync(file) ? [RealSampleSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")))] : [];
  });
}
