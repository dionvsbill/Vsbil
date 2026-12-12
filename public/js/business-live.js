(() => {
  "use strict";

  let stopped = false;
  let controller = null;
  let retryDelay = 1000;
  let retryTimer = null;

  const accessToken = () => {
    try { return localStorage.getItem("vsbil_access_token") || ""; }
    catch { return ""; }
  };

  const notify = (payload) => {
    window.dispatchEvent(new CustomEvent("vsbil:business-update", { detail: payload }));
  };

  async function connect() {
    if (stopped) return;
    const token = accessToken();
    if (!token) {
      retryTimer = window.setTimeout(connect, 5000);
      return;
    }

    controller = new AbortController();
    try {
      const response = await fetch("/api/business/events", {
        method: "GET",
        headers: { Accept: "text/event-stream", Authorization: `Bearer ${token}` },
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        stopped = true;
        return;
      }
      if (!response.ok || !response.body) {
        throw new Error(`Live connection failed (${response.status})`);
      }

      retryDelay = 1000;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const eventName = frame.split("\n").find(line => line.startsWith("event:"))?.slice(6).trim();
          const dataLine = frame.split("\n").find(line => line.startsWith("data:"));
          if (eventName === "business:update" && dataLine) {
            try { notify(JSON.parse(dataLine.slice(5).trim())); } catch { /* Ignore malformed frames. */ }
          }
          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch (error) {
      if (!controller?.signal.aborted) console.warn("[business-live] Reconnecting:", error);
    } finally {
      controller = null;
    }

    if (!stopped) {
      retryTimer = window.setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 30_000);
    }
  }

  function stop() {
    stopped = true;
    if (retryTimer) window.clearTimeout(retryTimer);
    controller?.abort();
  }

  window.addEventListener("pagehide", stop, { once: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !stopped && !controller) {
      if (retryTimer) window.clearTimeout(retryTimer);
      connect();
    }
  });

  connect();
})();
