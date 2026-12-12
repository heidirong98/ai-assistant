import { allowed } from "../../../../lib/server";
import { store } from "../../../../lib/store";
import { captureFrom } from "../../../../lib/pocket";

// The paired device can only append a private summary. No read, publish or account rights.
export async function POST(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  const token = r.headers
    .get("authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token || !store().inbox.permits(token))
    return new Response(null, { status: 401 });
  const item = await r.json().catch(() => null);
  if (
    !item ||
    typeof item.body !== "string" ||
    item.body.length > 600 ||
    !/^[a-f0-9]{64}$/.test(item.id)
  )
    return new Response(null, { status: 400 });
  const note = captureFrom({
    body: item.body,
    id: item.id,
    kind: "问题",
    source: "Mac · 自选摘要",
    time: Date.now(),
  });
  if (!note) return new Response(null, { status: 400 });
  return new Response(null, {
    status: store().inbox.append(note) === "conflict" ? 409 : 204,
  });
}
