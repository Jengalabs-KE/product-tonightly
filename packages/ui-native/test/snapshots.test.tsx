import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { stories } from "../src/gallery/stories";
import { StoryFrame } from "../src/gallery/Gallery";

// Rendered through react-native-web, the way Expo's web build draws the components.
describe("gallery snapshots", () => {
  for (const story of stories) {
    for (const theme of ["light", "dark"] as const) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }
});
