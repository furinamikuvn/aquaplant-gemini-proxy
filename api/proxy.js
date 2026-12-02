export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export default async function handler(req, res) {
  try {
    const rawPath = req.query.__path;
    const cleanPath = Array.isArray(rawPath) ? rawPath.join("/") : String(rawPath || "").replace(/^\/+/, "");
    const targetUrl = new URL(`https://generativelanguage.googleapis.com/${cleanPath}`);

    for (const [k, v] of Object.entries(req.query)) {
      if (k === "__path") continue;
      if (Array.isArray(v)) {
        v.forEach((item) => targetUrl.searchParams.append(k, String(item)));
      } else if (v !== undefined) {
        targetUrl.searchParams.set(k, String(v));
      }
    }

    const forwardHeaders = {};
    for (const h of ["content-type", "x-goog-api-key", "x-goog-api-client", "authorization", "accept"]) {
      if (req.headers[h]) {
        forwardHeaders[h] = req.headers[h];
      }
    }

    const hasBody = !["GET", "HEAD"].includes(req.method);
    const body = hasBody ? await readRawBody(req) : undefined;

    const upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers: forwardHeaders,
      body: hasBody && body && body.length > 0 ? body : undefined,
    });

    const respBuffer = Buffer.from(await upstream.arrayBuffer());
    const respType = upstream.headers.get("content-type") || "application/json";
    res.status(upstream.status).setHeader("content-type", respType).send(respBuffer);
  } catch (err) {
    res.status(502).json({ error: { message: "Proxy upstream error", detail: String(err) } });
  }
}
