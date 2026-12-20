// Server-only: a public dataset as a CSV file (lib/csv.ts), for anyone
// signed in, admin or not, at /datasets/<id>/csv. Anyone else is sent to sign
// in, and comes back to the dataset's page. Browsing needs no session; only
// the download does, and this is what checks it.
import { auth } from "@dqc/auth/server";
import type { DatasetRow } from "@dqc/data-contract";
import { CSV_BOM, csvFileName, csvHeader, csvRow } from "../../lib/csv";
import { datasetPagePath } from "../../lib/datasets";
import {
  type DatasetDefinition,
  findPublicDataset,
  readRows,
} from "./datasets.server";

/** Rows read at a time, so a big dataset is never held in memory whole. */
const BATCH_SIZE = 1000;

/** Like the newsletter archive, the files stay out of search results. */
const NO_INDEX = "noindex, nofollow";

function message(status: number, text: string) {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": NO_INDEX,
    },
  });
}

/**
 * The file's text, in pieces: the header row, then a piece for each batch of
 * rows, read in the dataset's order. An import that runs meanwhile can show
 * in the later batches.
 */
async function* csvPieces(dataset: DatasetDefinition, first: DatasetRow[]) {
  yield CSV_BOM + csvHeader(dataset.columns);
  let rows = first;
  let offset = 0;
  while (true) {
    if (rows.length > 0) {
      yield rows.map((row) => csvRow(dataset.columns, row)).join("");
    }
    if (rows.length < BATCH_SIZE) return;
    offset += BATCH_SIZE;
    rows = await readRows(dataset, { limit: BATCH_SIZE, offset });
  }
}

export async function datasetCsvResponse(request: Request, id: string) {
  const dataset = findPublicDataset(id);
  if (!dataset) return message(404, "There's no such dataset.");

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    const search = new URLSearchParams({ redirect: datasetPagePath(id) });
    return new Response(null, {
      status: 303,
      headers: {
        Location: `/login?${search}`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": NO_INDEX,
      },
    });
  }

  // The first batch before answering, so a failure to read is an error
  // rather than a file cut short.
  let first: DatasetRow[];
  try {
    first = await readRows(dataset, { limit: BATCH_SIZE, offset: 0 });
  } catch (error) {
    console.error(`Couldn't read ${id} for its CSV file:`, error);
    return message(500, "The file couldn't be made. Try again later.");
  }

  const pieces = csvPieces(dataset, first);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await pieces.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      } catch (error) {
        // Too late for an error response: the browser says the download
        // failed.
        console.error(`Writing ${id}'s CSV file failed:`, error);
        controller.error(error);
      }
    },
    async cancel() {
      await pieces.return(undefined);
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFileName(dataset.id, new Date())}"`,
      // Only for whoever is signed in: no shared cache keeps a copy.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": NO_INDEX,
    },
  });
}
