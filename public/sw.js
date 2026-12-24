/* Mexico Press Freedom Monitor — Web Push service worker.
 * Receives push payloads from /api pipeline and shows native notifications. */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "Mexico Press Freedom Monitor", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Mexico Press Freedom Monitor";
  const options = {
    body: data.body || "",
    icon: data.icon || "/og-logo.png",
    badge: data.badge || "/og-logo.png",
    image: typeof data.image === "string" && /^https:\/\//.test(data.image) ? data.image : undefined,
    data: { url: data.url || "https://www.mexicopressmonitor.org" },
    tag: data.tag || undefined,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "https://www.mexicopressmonitor.org";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === url && "focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
