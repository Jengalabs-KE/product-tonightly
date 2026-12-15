import type { MetadataRoute } from "next";

// The installed web app. `share_target` lets a person share a TikTok or Instagram link to Plansy from their phone's
// share sheet; it opens Save from a link with the link filled in. Where it is not supported, paste works the same.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plansy",
    short_name: "Plansy",
    start_url: "/",
    display: "standalone",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
    share_target: { action: "/save-link", method: "GET", params: { title: "title", text: "text", url: "url" } },
  } as MetadataRoute.Manifest;
}
