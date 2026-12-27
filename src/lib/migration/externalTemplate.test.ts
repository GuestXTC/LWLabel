import { describe, expect, it } from "vitest";
import { importZplText } from "@lwlabel/core/lib/zplImportService";
import {
  looksLikeBinaryTemplateText,
  migrateExternalXml,
  unsupportedExternalFileKind,
} from "./externalTemplate";

const BT_XML = `<?xml version="1.0" encoding="utf-8"?>
<BarTenderDocument>
  <Format Units="mm" Dpi="203" Width="100" Height="60">
    <NamedSubString Name="SN"/>
    <Objects>
      <Object Type="Textbox" X="10" Y="5" Rotation="N">
        <Property Name="Content">Hello &amp; World</Property>
        <Property Name="FontSize">12</Property>
      </Object>
      <Object Type="Code128" X="10" Y="25">
        <Property Name="Content">ABC123</Property>
        <Property Name="Height">10</Property>
      </Object>
      <Object Type="QRCode" X="70" Y="25">
        <Property Name="Content">Q</Property>
        <Property Name="Magnification">5</Property>
      </Object>
      <Object Type="Ellipse" X="1" Y="1"/>
    </Objects>
  </Format>
</BarTenderDocument>`;

describe("migrateExternalXml", () => {
  it("converts the BarTender subset into ZPL that the shared importer accepts", () => {
    const out = migrateExternalXml(BT_XML);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.vendor).toBe("bartender");
    expect(out.dpmm).toBe(8);
    expect(out.widthMm).toBe(100);
    expect(out.heightMm).toBe(60);
    expect(out.convertedObjects).toBe(3);
    // 10 mm -> 80 dots, 5 mm -> 40 dots; 12 pt -> 34 dots; 10 mm bar height -> 80 dots.
    expect(out.zpl).toContain("^FO80,40^A0N,34,34N^FDHello & World^FS");
    expect(out.zpl).toContain("^FO80,200^BCN,80,Y,N,N^FDABC123^FS");
    expect(out.zpl).toContain("^FO560,200^BQN,2,5^FDQA,Q^FS");
    expect(out.findings.map((f) => f.command)).toEqual([
      'Variable "SN" (bind manually)',
      'Object "Ellipse" not mapped',
    ]);

    const imported = importZplText(out.zpl, out.dpmm);
    expect(imported.pages[0]!.objects.length).toBe(3);
    expect(imported.labelConfig.widthMm).toBe(100);
    expect(imported.labelConfig.heightMm).toBe(60);
  });

  it("honours inch units and Dpmm, and reports missing geometry/resolution", () => {
    const xml = `<BarTenderDocument><Format Units="in" Dpmm="8" Width="4" Height="2">
      <Objects><Object Type="Code39" X="0.5" Y="0.25"><Property Name="Content">X1</Property></Object></Objects>
    </Format></BarTenderDocument>`;
    const out = migrateExternalXml(xml);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.widthMm).toBeCloseTo(101.6);
    expect(out.heightMm).toBeCloseTo(50.8);
    expect(out.zpl).toContain(`^PW${Math.round(101.6 * 8)}`);
    expect(out.zpl).toContain("^FO102,51^B3N,N,50,Y,N^FDX1^FS");
  });

  it("escapes ^ and ~ in field data so the shared importer reads them back literally", () => {
    const xml = `<BarTenderDocument><Format Dpmm="8" Width="80" Height="40"><Objects>
      <Object Type="Text" X="0" Y="0"><Property Name="Content">A^B~C\\D</Property><Property Name="FontSize">10</Property></Object>
    </Objects></Format></BarTenderDocument>`;
    const out = migrateExternalXml(xml);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.zpl).toContain("^FH_^FDA_5EB_7EC\\D^FS");
    const imported = importZplText(out.zpl, 8);
    const text = imported.pages[0]!.objects[0] as { props?: { content?: string } };
    expect(text.props?.content).toBe("A^B~C\\D");
  });

  it("reports rotation and font fallbacks instead of guessing silently", () => {
    const xml = `<BarTenderDocument><Format Dpmm="8" Width="50" Height="30"><Objects>
      <Object Type="Text" X="0" Y="0" Rotation="45"><Property Name="Content">A</Property></Object>
      <Object Type="Text" X="0" Y="5"><Property Name="Content">B</Property></Object>
    </Objects></Format></BarTenderDocument>`;
    const out = migrateExternalXml(xml);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.findings.some((f) => f.command.includes("rotation not mapped"))).toBe(true);
    expect(out.findings.some((f) => f.command.includes("font size missing"))).toBe(true);
  });

  it("recognises NiceLabel print data and returns its variables without converting", () => {
    const out = migrateExternalXml(
      `<labels _FORMAT="case.nlbl"><label><variable name="SN">001</variable><variable name="LOT">A</variable></label></labels>`,
    );
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.vendor).toBe("nicelabel");
    expect(out.code).toBe("nicelabel_data_only");
    expect(out.variables).toEqual(["SN", "LOT"]);
    expect(out.formatName).toBe("case.nlbl");
  });

  it("diagnoses private NiceLabel template XML and unrecognised roots", () => {
    const tpl = migrateExternalXml(`<NiceLabelDocument><Page/></NiceLabelDocument>`);
    expect(tpl.ok).toBe(false);
    if (!tpl.ok) expect(tpl.code).toBe("nicelabel_template_unsupported");
    const other = migrateExternalXml(`<Something><X/></Something>`);
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.code).toBe("unrecognized");
    expect(migrateExternalXml("not xml").ok).toBe(false);
  });

  it("returns no_objects when nothing supported can be converted", () => {
    const out = migrateExternalXml(
      `<BarTenderDocument><Format Dpmm="8" Width="50" Height="30"><Objects><Object Type="Image"/></Objects></Format></BarTenderDocument>`,
    );
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.code).toBe("no_objects");
  });

  it("flags proprietary template kinds and binary text", () => {
    expect(unsupportedExternalFileKind("Label.BTW")).toBe("btw");
    expect(unsupportedExternalFileKind("label.nlbl")).toBe("nlbl");
    expect(unsupportedExternalFileKind("label.btxml")).toBeNull();
    expect(looksLikeBinaryTemplateText("PK\u0003\u0004")).toBe(true);
    expect(looksLikeBinaryTemplateText("<a/>")).toBe(false);
  });
});