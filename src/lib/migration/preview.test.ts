import { beforeEach, describe, expect, it } from "vitest";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../../store/labelStore";
import { previewMigration } from "./preview";

const BT_XML = `<BarTenderDocument><Format Units="mm" Dpi="203" Width="100" Height="60"><Objects>
  <Object Type="Textbox" X="10" Y="5"><Property Name="Content">HI</Property><Property Name="FontSize">12</Property></Object>
  <Object Type="Code128" X="10" Y="25"><Property Name="Content">ABC</Property></Object>
</Objects></Format></BarTenderDocument>`;

beforeEach(() => {
  useLabelStore.getState().newDesign();
});

describe("previewMigration", () => {
  it("previews a BarTender XML with a review status and schematic objects", () => {
    const preview = previewMigration("label.btxml", BT_XML);
    expect(preview.status).toBe("ready");
    expect(preview.kind).toBe("bartender-xml");
    expect(preview.objectCount).toBe(2);
    expect(preview.manualCount).toBe(0);
    expect(preview.widthMm).toBe(100);
    expect(preview.heightMm).toBe(60);
    expect(preview.dpmm).toBe(8);
    expect(preview.pages[0]!.objects.map((o) => o.type)).toEqual(["text", "code128"]);
  });

  it("previews raw ZPL via the importer report", () => {
    const preview = previewMigration("label.zpl", "^XA^PW640^LL320^FO10,10^A0N,30,30^FDHELLO^FS^XZ");
    expect(preview.status).toBe("ready");
    expect(preview.kind).toBe("zpl");
    expect(preview.objectCount).toBeGreaterThan(0);
    expect(preview.widthMm).toBe(80);
    expect(preview.heightMm).toBe(40);
  });

  it("previews a design file and serializes pages/objects", () => {
    const s = useLabelStore.getState();
    const pages = [
      {
        objects: [
          { id: "t1", type: "text", x: 5, y: 5, rotation: 0, props: { content: "X" } },
        ],
      },
    ];
    const text = serializeDesign(
      s.label,
      pages as never,
      s.variables,
      s.columnMapping,
      s.dataSourceRef,
      s.printForm,
    );
    const preview = previewMigration("label.lw", text);
    expect(preview.status).toBe("ready");
    expect(preview.kind).toBe("design");
    expect(preview.objectCount).toBe(1);
    expect(preview.pages[0]!.objects[0]).toMatchObject({ type: "text", label: "X" });
  });

  it("blocks proprietary binaries with guidance codes", () => {
    expect(previewMigration("Label.BTW", "PK\u0003\u0004")).toMatchObject({ status: "blocked", blockCode: "btw" });
    expect(previewMigration("case.nlbl", "PK\u0003\u0004")).toMatchObject({ status: "blocked", blockCode: "nlbl" });
  });

  it("blocks NiceLabel print data and reports the variable count source", () => {
    const preview = previewMigration(
      "data.xml",
      `<labels _FORMAT="x.nlbl"><label><variable name="A"/><variable name="B"/></label></labels>`,
    );
    expect(preview.status).toBe("blocked");
    expect(preview.blockCode).toBe("nicelabel-data");
    expect(preview.blockVariables).toEqual(["A", "B"]);
  });

  it("blocks malformed design JSON and unknown text", () => {
    expect(previewMigration("bad.lw", "{")).toMatchObject({ status: "blocked", blockCode: "bad-file" });
    expect(previewMigration("notes.txt", "hello")).toMatchObject({ status: "blocked", blockCode: "bad-file" });
  });
});