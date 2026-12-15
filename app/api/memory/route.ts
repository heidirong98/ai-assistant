import { privateApi } from "../../../lib/server";
import { store } from "../../../lib/store";
import {
  reviewInput,
  reviewRules,
  parseReview,
} from "../../../lib/memory-review";
import { modelStore, modelStep, modelFailure } from "../../../lib/model";
import { valid } from "../../../lib/state";
import { memoryView, updateMemory } from "../../../lib/memory-center";

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function snapshot() {
  const db = store(),
    models = modelStore(),
    info = models.info();
  return reply({
    ...memoryView(db.read(), db.growth.view(models)),
    model: info.enabled
      ? {
          version: info.version,
          host: new URL(info.baseUrl).host,
          name: info.model,
        }
      : undefined,
  });
}
export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  return snapshot();
}
export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const data = await r.json().catch(() => null);
  const db = store(),
    state = db.read(),
    models = modelStore();
  if (data?.action === "review") {
    if (
      data.rev !== state.rev ||
      data.cursor !== state.inboxCursor ||
      data.version !== models.info().version
    )
      return reply(null, 409);
    const input = reviewInput(
      memoryView(state, db.growth.view(models)),
      data.ids,
    );
    if (!input) return reply(null, 400);
    try {
      const connection = models.active(data.version);
      if (!connection) return reply(null, 409);
      const result = await modelStep(
        connection,
        [
          { role: "system", content: reviewRules },
          { role: "user", content: JSON.stringify(input) },
        ],
        [],
        { signal: r.signal },
      );
      const expired = privateApi(r);
      if (expired) return expired;
      if (!db.isCurrent(state) || models.info().version !== data.version)
        return reply(null, 409);
      return reply(parseReview(result.content!, input.length));
    } catch (err) {
      return modelFailure(err);
    }
  }
  const status = updateMemory(state, db.growth.view(modelStore()), data);
  if (status !== 200) return reply(null, status);
  if (!valid(state)) return reply(null, 400);
  if (!db.write(state)) return reply(null, 409);
  return snapshot();
}
