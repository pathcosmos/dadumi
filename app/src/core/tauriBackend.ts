import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Backend, ProgressEvent } from "./runner";

interface RustProgress {
  job_id: string;
  ratio: number;
  done: boolean;
  ok: boolean;
  error?: string | null;
}

export const tauriBackend: Backend = {
  render: (jobId, passes, totalDuration, passLogPrefix, output, parallel) =>
    invoke("render", { jobId, passes, totalDuration, passLogPrefix, outputPart: output.part, outputFinal: output.final, parallel: parallel ?? null }),
  removePart: (path) => invoke("remove_part", { path }),
  runFfmpeg: (jobId, args) => invoke("run_ffmpeg", { jobId, args }),
  fileSize: (path) => invoke("file_size", { path }),
  removeFile: (path) => invoke("remove_temp_file", { path }),
  tempDir: () => invoke("temp_dir"),
  cancel: (jobId) => invoke("cancel_render", { jobId }),
  onProgress(cb) {
    const un = listen<RustProgress>("render-progress", (e) =>
      cb({ jobId: e.payload.job_id, ratio: e.payload.ratio, done: e.payload.done, ok: e.payload.ok, error: e.payload.error } satisfies ProgressEvent),
    );
    return () => void un.then((f) => f());
  },
  load: () => invoke<string>("load_queue"),
  save: (json) => invoke("save_queue", { json }),
};
