// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFollowingCard } from "./useFollowingCard";

// A page 5000 px tall with the card starting 200 px down; the window is 800 px high.
let height;
let cardTop;
let listHeight;
function List({ subject }) {
  const cols = useRef(null);
  useFollowingCard(cols, subject);
  return (
    <div ref={cols} data-testid="cols">
      <section className="detail" style={{ "--follows-page": "1" }} />
    </div>
  );
}
const card = () => document.querySelector(".detail");
const scrollTo = (y) =>
  act(() => {
    window.scrollY = y;
    window.dispatchEvent(new Event("scroll"));
  });

beforeEach(() => {
  window.scrollY = 0;
  window.innerHeight = 800;
  height = 1200;
  cardTop = 200;
  listHeight = 5000;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect() {
    if (this.className === "detail") return { top: cardTop };
    return { top: 200 - window.scrollY, bottom: 200 + listHeight - window.scrollY };
  });
});
afterEach(() => vi.restoreAllMocks());

describe("the card next to a long list", () => {
  it("leaves a card that fits the window to the CSS", () => {
    height = 600;
    render(<List subject="a" />);
    scrollTo(900);
    expect(card().style.position).toBe("");
  });

  it("moves a tall card with the page until its end shows, and back", () => {
    render(<List subject="a" />);
    cardTop = 100;
    scrollTo(100);
    expect(card().style.position).toBe("relative");
    expect(card().style.top).toBe("0px");
    // Its end (1200 px below its top) is on screen: held there.
    cardTop = -450;
    scrollTo(650);
    expect(card().style.position).toBe("sticky");
    expect(card().style.top).toBe("-416px");
    cardTop = -416;
    scrollTo(1500);
    expect(card().style.position).toBe("sticky");
    // Going up it moves with the page from where it was.
    scrollTo(1400);
    expect(card().style.position).toBe("relative");
    expect(card().style.top).toBe("784px");
    cardTop = 20;
    scrollTo(950);
    expect(card().style.position).toBe("");
  });

  it("ignores the page being held at the top by a dialog, and recovers a card left out of sight", () => {
    render(<List subject="a" />);
    cardTop = -100;
    scrollTo(300);
    expect(card().style.position).toBe("relative");
    document.body.classList.add("drawer-open");
    scrollTo(0);
    expect(card().style.position).toBe("relative");
    document.body.classList.remove("drawer-open");
    // Back at the same place nothing moves; far below the window it returns to its top.
    scrollTo(300);
    expect(card().style.position).toBe("relative");
    cardTop = 900;
    scrollTo(300);
    expect(card().style.position).toBe("");
  });

  it("goes up with a list that gets shorter", () => {
    render(<List subject="a" />);
    cardTop = -100;
    scrollTo(2000);
    expect(card().style.top).toBe("1700px");
    listHeight = 1500;
    act(() => window.dispatchEvent(new Event("resize")));
    expect(card().style.top).toBe("300px");
  });

  it("starts a new subject from its top", () => {
    const view = render(<List subject="a" />);
    cardTop = 100;
    scrollTo(100);
    expect(card().style.position).toBe("relative");
    view.rerender(<List subject="b" />);
    expect(card().style.position).toBe("");
  });
});
