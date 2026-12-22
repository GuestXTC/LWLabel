// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import { InlineTextEditor } from "./InlineTextEditor";
import type { LeafObject } from "@lwlabel/core/registry";
import type { TextProps } from "@lwlabel/core/registry/text";

afterEach(cleanup);

const textObj = (content: string, extra: Partial<TextProps> = {}) =>
  ({
    id: "t1",
    type: "text",
    x: 0,
    y: 0,
    props: { content, fontHeight: 40, fontWidth: 0, rotation: "N", ...extra },
  }) as unknown as LeafObject & { type: "text"; props: TextProps };

const baseProps = {
  rect: { x: 10, y: 20, width: 90, height: 26 },
  scale: 8,
  dpmm: 8,
  viewRotation: 0,
  viewCenter: { x: 100, y: 100 },
};

describe("InlineTextEditor", () => {
  it("renders the current content and commits on Enter", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    const { container } = render(
      <InlineTextEditor
        {...baseProps}
        obj={textObj("ABC")}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(ta.value).toBe("ABC");
    fireEvent.change(ta, { target: { value: "XYZ" } });
    fireEvent.keyDown(ta, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("XYZ");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("cancels on Escape without committing", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    const { container } = render(
      <InlineTextEditor
        {...baseProps}
        obj={textObj("ABC")}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "changed" } });
    fireEvent.keyDown(ta, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("commits once on blur and ignores the later double finish", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    const { container } = render(
      <InlineTextEditor
        {...baseProps}
        obj={textObj("ABC")}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "ABB" } });
    fireEvent.blur(ta);
    fireEvent.keyDown(ta, { key: "Escape" });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("ABB");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("grows single-line editor width with long CJK content instead of capping at 520px", () => {
    const { container } = render(
      <InlineTextEditor
        {...baseProps}
        obj={textObj("备注：75um蓝色原膜")}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    const initial = Number.parseFloat(ta.style.width);
    fireEvent.change(ta, { target: { value: "备注：75um蓝色原膜交0-3g 第二行备注内容" } });
    const grown = Number.parseFloat(ta.style.width);
    expect(grown).toBeGreaterThan(520);
    expect(grown).toBeGreaterThan(initial);
  });

  it("keeps Enter as a newline in block (multiline) text and commits on Ctrl+Enter", () => {
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    const { container } = render(
      <InlineTextEditor
        {...baseProps}
        obj={textObj("line1", { textMode: "fb", blockWidth: 200 })}
        onCommit={onCommit}
        onCancel={onCancel}
      />,
    );
    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.keyDown(ta, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(ta, { key: "Enter", ctrlKey: true });
    expect(onCommit).toHaveBeenCalledWith("line1");
  });
});