function createRealtimeListenerManager({
  getCurrentUid,
  db,
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  pageSize,
  messageLimit
}) {
  let active = null;

  function createUidError() {
    const error = new Error("Realtime sync requires the currently authenticated account.");
    error.code = "auth/uid-mismatch";
    return error;
  }

  function start(uid, onChange, onError = () => {}) {
    if (!uid || typeof onChange !== "function") {
      throw new Error("Realtime sync requires an account UID and change handler.");
    }
    if (getCurrentUid() !== uid) throw createUidError();
    if (active?.uid === uid && !active.stopped) return active.stop;
    if (active) active.stop();

    const connection = {
      uid,
      subscriptions: new Map(),
      stopped: false,
      delivery: Promise.resolve(),
      stop: null
    };
    active = connection;

    function isCurrent() {
      return active === connection && !connection.stopped && getCurrentUid() === uid;
    }

    function reportError(error, key, type) {
      if (!isCurrent()) return;
      const unsubscribe = connection.subscriptions.get(key);
      connection.subscriptions.delete(key);
      if (unsubscribe) unsubscribe();
      if (key === "workspaces") stopPrefix("workspace:");
      const sessionMatch = key.match(/^workspace:([^:]+):sessions$/);
      if (sessionMatch) stopPrefix(`message:${sessionMatch[1]}:`);
      try {
        onError(error, { uid, key, type });
      } catch (handlerError) {
        console.error("AuraLearn realtime error handler failed:", handlerError);
      }
    }

    function emit(event) {
      if (!isCurrent()) return;
      connection.delivery = connection.delivery
        .then(() => {
          if (isCurrent()) return onChange({ ...event, uid });
          return undefined;
        })
        .catch((error) => {
          reportError(error, event.key, event.type);
        });
    }

    function stopPrefix(prefix) {
      for (const [key, unsubscribe] of connection.subscriptions) {
        if (!key.startsWith(prefix)) continue;
        connection.subscriptions.delete(key);
        unsubscribe();
      }
    }

    function listen(key, type, target, onNext) {
      if (connection.subscriptions.has(key) || !isCurrent()) return;
      let listening = true;
      const rawUnsubscribe = onSnapshot(
        target,
        (snapshot) => {
          if (!listening || !isCurrent()) return;
          try {
            onNext(snapshot);
          } catch (error) {
            reportError(error, key, type);
          }
        },
        (error) => {
          if (listening) reportError(error, key, type);
        }
      );
      connection.subscriptions.set(key, () => {
        listening = false;
        rawUnsubscribe();
      });
    }

    function watchDocument(type, key, reference, extra = {}) {
      let initial = true;
      listen(key, type, reference, (snapshot) => {
        const event = {
          ...extra,
          key: `${type}:${extra.workspaceId || ""}:${extra.sessionId || ""}:${snapshot.id || "main"}`,
          type,
          changeType: snapshot.exists() ? "upsert" : "removed",
          initial,
          id: snapshot.id || "main",
          data: snapshot.exists() ? snapshot.data() : null
        };
        initial = false;
        emit(event);
      });
    }

    function watchCollection(type, key, target, extra, onDocs) {
      let initial = true;
      listen(key, type, target, (snapshot) => {
        onDocs(snapshot);
        for (const change of snapshot.docChanges()) {
          emit({
            ...extra,
            key: `${type}:${extra.workspaceId || ""}:${extra.sessionId || ""}:${change.doc.id}`,
            type,
            changeType: change.type === "removed" ? "removed" : "upsert",
            initial,
            id: change.doc.id,
            data: change.type === "removed" ? null : change.doc.data()
          });
        }
        initial = false;
      });
    }

    function workspaceCollection(uid, workspaceId, name, sortField, direction = "asc", max = pageSize) {
      return query(
        collection(db, "users", uid, "workspaces", workspaceId, name),
        where("ownerId", "==", uid),
        where("workspaceId", "==", workspaceId),
        orderBy(sortField, direction),
        limit(max)
      );
    }

    function watchWorkspace(uid, workspaceId) {
      const prefix = `workspace:${workspaceId}:`;
      watchCollection(
        "concept",
        `${prefix}concepts`,
        workspaceCollection(uid, workspaceId, "concepts", "position"),
        { workspaceId },
        () => {}
      );
      watchCollection(
        "note",
        `${prefix}notes`,
        workspaceCollection(uid, workspaceId, "notes", "position"),
        { workspaceId },
        () => {}
      );
      watchCollection(
        "session",
        `${prefix}sessions`,
        workspaceCollection(uid, workspaceId, "sessions", "updatedAt", "desc"),
        { workspaceId },
        (snapshot) => {
          const currentSessions = new Set(snapshot.docs.map((item) => item.id));
          for (const item of snapshot.docs) watchSession(uid, workspaceId, item.id);
          for (const key of connection.subscriptions.keys()) {
            const messagePrefix = `message:${workspaceId}:`;
            if (!key.startsWith(messagePrefix)) continue;
            const sessionId = key.slice(messagePrefix.length);
            if (!sessionId.includes(":") && !currentSessions.has(sessionId)) {
              const unsubscribe = connection.subscriptions.get(key);
              connection.subscriptions.delete(key);
              if (unsubscribe) unsubscribe();
            }
          }
        }
      );
    }

    function watchSession(uid, workspaceId, sessionId) {
      const key = `message:${workspaceId}:${sessionId}`;
      const target = query(
        collection(db, "users", uid, "workspaces", workspaceId, "sessions", sessionId, "messages"),
        where("ownerId", "==", uid),
        where("sessionId", "==", sessionId),
        orderBy("position", "desc"),
        limit(messageLimit)
      );
      watchCollection("message", key, target, { workspaceId, sessionId }, () => {});
    }

    connection.stop = () => {
      if (connection.stopped) return;
      connection.stopped = true;
      for (const unsubscribe of connection.subscriptions.values()) unsubscribe();
      connection.subscriptions.clear();
      if (active === connection) active = null;
    };

    try {
      const userPath = ["users", uid];
      watchDocument("profile", "profile", doc(db, ...userPath, "profile", "main"));
      watchDocument("settings", "settings", doc(db, ...userPath, "settings", "main"));
      const workspaces = query(
        collection(db, ...userPath, "workspaces"),
        where("ownerId", "==", uid),
        orderBy("updatedAt", "desc"),
        limit(pageSize)
      );
      watchCollection("workspace", "workspaces", workspaces, {}, (snapshot) => {
        const currentWorkspaces = new Set(snapshot.docs.map((item) => item.id));
        for (const item of snapshot.docs) watchWorkspace(uid, item.id);
        for (const key of connection.subscriptions.keys()) {
          const match = key.match(/^workspace:([^:]+):(concepts|notes|sessions)$/);
          if (match && !currentWorkspaces.has(match[1])) {
            stopPrefix(`workspace:${match[1]}:`);
          }
        }
      });
    } catch (error) {
      connection.stop();
      throw error;
    }

    return connection.stop;
  }

  function stop(uid) {
    if (!active || (uid && active.uid !== uid)) return;
    active.stop();
  }

  return {
    start,
    stop,
    stopAll: () => stop(),
    listenerCount: (uid) => active?.uid === uid ? active.subscriptions.size : 0
  };
}

export { createRealtimeListenerManager };
