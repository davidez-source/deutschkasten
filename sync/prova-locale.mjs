/* Server di prova sul proprio computer: lo stesso worker.js, con un database in memoria.
   Uso:  node sync/prova-locale.mjs [porta]      (serve Node 22.5 o più recente)
   Le app aperte da localhost o 127.0.0.1 lo trovano da sole sulla porta 8790. */
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.js";

const PORT = +(process.argv[2] || 8790);
const sql = new DatabaseSync(":memory:");
const prepare = (text) => {
  const st = sql.prepare(text), make = (args) => ({
    bind: (...a) => make(a),
    first: async () => { const r = st.get(...args); return r ? { ...r } : null; },
    run: async () => ({ meta: { changes: Number(st.run(...args).changes) } })
  });
  return make([]);
};
const ORIGINS = [8765, 8766, 8767, 8080].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]).join(",");
const env = { DB: { prepare }, ORIGINS };

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await worker.fetch(new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: req.headers, body: req.method === "POST" ? body : undefined }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`Sincronizzazione di prova su http://localhost:${PORT}`));
