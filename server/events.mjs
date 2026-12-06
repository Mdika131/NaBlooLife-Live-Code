// SSE client registry, broadcast helpers and the browser command bus.
import { CORS_HEADERS, bridgeError, newId } from "./util.mjs";

const HEARTBEAT_MS = 15000;
const DEFAULT_REQUEST_TIMEOUT = 10000;

function sseWrite(res, event, data) {
  if (!res || res.writableEnded || res.destroyed || !res.writable) return false;
  try {
    res.write("event: " + event + "\n" + "data: " + JSON.stringify(data === undefined ? null : data) + "\n\n");
    return true;
  } catch {
    return false;
  }
}

/**
 * Owns the connected browser tabs and pending command requests.
 * The returned methods are copied onto the bridge object by main.mjs.
 */
export function createEvents(bridge, options = {}) {
  const clients = new Map();
  const pending = new Map();
  const heartbeatMs = Number.isFinite(options.heartbeatMs) ? Math.max(1000, options.heartbeatMs) : HEARTBEAT_MS;
  let closed = false;

  function pendingKey(clientId, id) {
    return clientId + ":" + id;
  }

  function rejectPendingForClient(clientId, reason) {
    for (const [key, entry] of pending) {
      if (entry.clientId !== clientId) continue;
      pending.delete(key);
      clearTimeout(entry.timer);
      entry.reject(reason);
    }
  }

  function removeClient(clientId) {
    const client = clients.get(clientId);
    if (!client) return false;
    clients.delete(clientId);
    broadcast("presence", { clients: clients.size });
    rejectPendingForClient(clientId, bridgeError("client_disconnected", "The game tab disconnected before it answered."));
    try {
      client.res.end();
    } catch {
      // The socket is already gone.
    }
    return true;
  }

  function sendTo(clientId, event, data) {
    const client = clients.get(clientId);
    if (!client) return false;
    if (!sseWrite(client.res, event, data)) {
      removeClient(clientId);
      return false;
    }
    return true;
  }

  function broadcast(event, data, opts = {}) {
    const exceptValue = opts && opts.except;
    const except =
      exceptValue instanceof Set
        ? exceptValue
        : new Set(Array.isArray(exceptValue) ? exceptValue : exceptValue ? [exceptValue] : []);
    let sent = 0;
    for (const client of [...clients.values()]) {
      if (except.has(client.id)) continue;
      if (sseWrite(client.res, event, data)) sent += 1;
      else removeClient(client.id);
    }
    return sent;
  }

  function addClient(req, res) {
    if (closed) throw bridgeError("server_closed", "The bridge is shutting down.");
    const url = new URL(req.url || "/", "http://localhost");
    const query = url.searchParams;
    const id = newId("c");

    res.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    if (typeof res.flushHeaders === "function") res.flushHeaders();
    if (req.socket) {
      req.socket.setTimeout(0);
      req.socket.setNoDelay?.(true);
      req.socket.setKeepAlive?.(true);
    }

    const now = Date.now();
    const client = {
      id,
      res,
      info: {
        userAgent: String(req.headers["user-agent"] || ""),
        title: query.get("title") || "",
        page: query.get("page") || "",
        name: query.get("name") || "",
      },
      editor: null,
      connectedAt: now,
      lastSeen: now,
    };
    clients.set(id, client);

    const cleanup = () => removeClient(id);
    req.on("close", cleanup);
    req.on("aborted", cleanup);
    res.on("close", cleanup);
    res.on("error", cleanup);

    let files = [];
    try {
      files = bridge.files.list();
    } catch {
      files = [];
    }

    const hello = {
      clientId: id,
      version: bridge.version,
      workspace: bridge.workspace,
      gameRoot: bridge.gameRoot,
      allowEval: !!bridge.allowEval,
      clients: clients.size,
      files,
      settings: {
        allowEval: !!bridge.allowEval,
        noSw: bridge.noSw !== false,
        version: bridge.version,
        port: bridge.port,
      },
    };
    if (!sendTo(id, "hello", hello)) removeClient(id);
    else broadcast("presence", { clients: clients.size });
    return client;
  }

  function request(clientId, name, args, timeoutMs) {
    return new Promise((resolve, reject) => {
      const client = clients.get(clientId);
      if (!client) {
        reject(bridgeError("no_client", "Game tab " + clientId + " is not connected."));
        return;
      }
      const id = newId("cmd");
      const parsedTimeout = Number(timeoutMs);
      const timeout = Number.isFinite(parsedTimeout) ? Math.max(1, parsedTimeout) : DEFAULT_REQUEST_TIMEOUT;
      const timer = setTimeout(() => {
        pending.delete(pendingKey(clientId, id));
        reject(
          bridgeError(
            "timeout",
            "The game tab did not answer " + name + " within " + timeout + " ms.",
          ),
        );
      }, timeout);
      timer.unref?.();
      pending.set(pendingKey(clientId, id), { id, clientId, name, resolve, reject, timer });
      if (!sendTo(clientId, "command", { id, name, args: args === undefined ? {} : args })) {
        pending.delete(pendingKey(clientId, id));
        clearTimeout(timer);
        reject(bridgeError("no_client", "The game tab disconnected before the command could be sent."));
      }
    });
  }

  function requestAny(name, args, timeoutMs) {
    let chosen = null;
    for (const client of clients.values()) {
      if (!chosen || client.lastSeen > chosen.lastSeen) chosen = client;
    }
    if (!chosen) {
      return Promise.reject(
        bridgeError(
          "no_client",
          "No game tab is connected. Open the game through the bridge (/game.html) and open the Live Code panel first.",
        ),
      );
    }
    return request(chosen.id, name, args, timeoutMs);
  }

  function resolveReply(clientId, id, ok, result, error) {
    let entry = null;
    if (clientId) entry = pending.get(pendingKey(clientId, id)) || null;
    if (!entry) {
      for (const candidate of pending.values()) {
        if (candidate.id === id) {
          entry = candidate;
          break;
        }
      }
    }
    if (!entry) return false;
    pending.delete(pendingKey(entry.clientId, entry.id));
    clearTimeout(entry.timer);
    const client = clients.get(entry.clientId);
    if (client) client.lastSeen = Date.now();
    if (ok === false) {
      let failure;
      if (error instanceof Error) failure = error;
      else if (error && typeof error === "object") {
        failure = bridgeError("command_failed", String(error.message || "The game command failed."), error);
      } else {
        failure = bridgeError("command_failed", String(error || "The game command failed."));
      }
      if (!failure.code) failure.code = "command_failed";
      if (result !== undefined) failure.result = result;
      entry.reject(failure);
    } else {
      entry.resolve(result);
    }
    return true;
  }

  function touch(clientId) {
    const client = clients.get(clientId);
    if (!client) return false;
    client.lastSeen = Date.now();
    return true;
  }

  const heartbeat = setInterval(() => {
    const ts = Date.now();
    for (const client of [...clients.values()]) {
      if (!sseWrite(client.res, "ping", { ts })) removeClient(client.id);
    }
  }, heartbeatMs);
  heartbeat.unref?.();

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(bridgeError("server_closed", "The bridge is shutting down."));
    }
    pending.clear();
    for (const client of clients.values()) {
      try {
        client.res.end();
      } catch {
        // Already closed.
      }
    }
    clients.clear();
  }

  return { clients, addClient, removeClient, sendTo, broadcast, request, requestAny, resolveReply, touch, close };
}

export default createEvents;
