import { inject } from "./vercel-analytics.mjs";

if (location.origin === "https://openncm.pedrobrasil.com.br") {
  inject({
    mode: "production",
    beforeSend(event) {
      const { origin, pathname } = new URL(event.url, location.origin);
      return { ...event, url: origin + pathname };
    }
  });
}
