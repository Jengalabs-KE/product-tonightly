// Web preview of the native gallery (react-native-web on react-dom). The real check is the Gallery screen on a phone.
import { createRoot } from "react-dom/client";
import { Gallery } from "./Gallery";
import { WEB_FONTS } from "../theme";

const q = new URLSearchParams(location.search);
const only = q.get("story") ?? undefined;
// ?static lays the page out without a scroll view (for screenshots).
createRoot(document.getElementById("root")!).render(<Gallery only={only} fonts={WEB_FONTS} scroll={!q.has("static")} />);
