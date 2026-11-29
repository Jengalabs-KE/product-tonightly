import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { stories } from "../src/gallery/stories";
import { StoryFrame } from "../src/gallery/Gallery";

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
