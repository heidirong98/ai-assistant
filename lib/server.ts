export function allowed(r: Request) {
  const host = r.headers.get("host");
  return (
    !!host &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    (!r.headers.has("origin") ||
      r.headers.get("origin") === "http://" + host) &&
    (r.method === "GET" || r.headers.get("content-type") === "application/json")
  );
}
