(function installAuditIsolation() {
  const query = new URLSearchParams(window.location.search);
  if (query.get("auratest") !== "1") {
    throw new Error("Audit isolation can only run in test mode.");
  }

  const isolation = {
    testMode: true,
    localStorageBlocked: true,
    localStorageAccessAttempts: 0,
    indexedDbAccesses: [],
    networkAttempts: [],
    policyViolations: []
  };

  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      isolation.localStorageAccessAttempts += 1;
      throw new Error("Production localStorage is blocked in the audit app.");
    }
  });

  const testDatabaseName = "auralearn-v34-course-materials-test";
  const nativeIndexedDb = window.indexedDB;
  const indexedDb = Object.freeze({
    open(name) {
      const databaseName = String(name);
      isolation.indexedDbAccesses.push({ operation: "open", name: databaseName });
      if (databaseName !== testDatabaseName) {
        throw new Error("Production IndexedDB is blocked in the audit app.");
      }
      return nativeIndexedDb.open.apply(nativeIndexedDb, arguments);
    },
    deleteDatabase(name) {
      const databaseName = String(name);
      isolation.indexedDbAccesses.push({ operation: "delete", name: databaseName });
      if (databaseName !== testDatabaseName) {
        throw new Error("Production IndexedDB is blocked in the audit app.");
      }
      return nativeIndexedDb.deleteDatabase.call(nativeIndexedDb, databaseName);
    },
    databases() {
      isolation.indexedDbAccesses.push({ operation: "list", name: "" });
      return Promise.resolve([]);
    }
  });
  Object.defineProperty(window, "indexedDB", {
    configurable: true,
    value: indexedDb
  });

  const blockNetwork = (apiName) => (...args) => {
    isolation.networkAttempts.push({
      api: apiName,
      url: args.length ? String(args[0]) : ""
    });
    return Promise.reject(new Error("Network access is blocked in the audit app."));
  };
  window.fetch = blockNetwork("fetch");
  if (window.XMLHttpRequest) {
    window.XMLHttpRequest = function AuditBlockedXmlHttpRequest() {
      isolation.networkAttempts.push({ api: "XMLHttpRequest", url: "" });
      throw new Error("Network access is blocked in the audit app.");
    };
  }
  if (window.WebSocket) {
    window.WebSocket = function AuditBlockedWebSocket(url) {
      isolation.networkAttempts.push({ api: "WebSocket", url: String(url) });
      throw new Error("Network access is blocked in the audit app.");
    };
  }
  if (navigator.sendBeacon) {
    navigator.sendBeacon = (url) => {
      isolation.networkAttempts.push({ api: "sendBeacon", url: String(url) });
      return false;
    };
  }
  document.addEventListener("securitypolicyviolation", (event) => {
    isolation.policyViolations.push({
      directive: event.violatedDirective,
      blockedURI: event.blockedURI
    });
  });
  window.__AURALEARN_AUDIT_ISOLATION__ = isolation;
})();
