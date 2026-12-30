// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { classifyLabelFile, editableOpenedPath, openLabelFileText } from "./openLabelFile";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { designJsonToBtxml } from "@lwlabel/core/lib/btxml";
import { previewMigration } from "./migration/preview";
import { useLabelStore } from "../store/labelStore";

const XTC_JSON = JSON.stringify({ width: 100, height: 60, elements: [] });
const DESIGN_JSON = JSON.stringify({ schemaVersion: 1, pages: [] });

beforeEach(() => {
  useLabelStore.getState().newDesign();
  useLabelStore.getState().clearUserError();
});

describe("classifyLabelFile", () => {
  it("按内容区分设计文件与原始 ZPL", () => {
    expect(classifyLabelFile('{"version":1}')).toBe("design");
    expect(classifyLabelFile("^XA^FDx^FS^XZ")).toBe("zpl");
    expect(classifyLabelFile("hello world")).toBe("unknown");
    expect(classifyLabelFile("   ")).toBe("unknown");
  });

  it("round-trips exported LWLabelDocument XML through open, migration preview and openLabelFileText", () => {
    const designJson = serializeDesign(
      { widthMm: 100, heightMm: 60, dpmm: 8, printQuantity: 1 },
      [{ objects: [{ id: "t1", type: "text", x: 10, y: 10, rotation: 0,
        props: { content: "HI", fontHeight: 30, fontWidth: 0, rotation: "N", reverse: false } }] }] as unknown as Parameters<typeof serializeDesign>[1],
    );
    const xml = designJsonToBtxml(designJson);
    expect(xml).toContain("<LWLabelDocument");
    expect(classifyLabelFile(xml)).toBe("btxml");

    const preview = previewMigration("label.btxml", xml);
    expect(preview.status).toBe("ready");
    expect(preview.kind).toBe("btxml");
    expect(preview.objectCount).toBe(1);

    useLabelStore.getState().clearUserError();
    expect(openLabelFileText(xml)).toBe("btxml");
    expect(useLabelStore.getState().userError).toBeNull();
  });
});

describe("editableOpenedPath", () => {
  it("remembers paths that saving can overwrite in place", () => {
    expect(editableOpenedPath("C:\\in\\label.lw", DESIGN_JSON)).toBe("C:\\in\\label.lw");
    expect(editableOpenedPath("C:\\in\\label.prn", DESIGN_JSON)).toBe("C:\\in\\label.prn");
    expect(editableOpenedPath("C:\\in\\label.xtc", XTC_JSON)).toBe("C:\\in\\label.xtc");
    expect(editableOpenedPath("C:\\in\\LABEL.XTC", XTC_JSON)).toBe("C:\\in\\LABEL.XTC");
  });

  it("does not remember read-only source formats or mismatched content", () => {
    expect(editableOpenedPath("C:\\in\\label.ddl", "<DLabel/>")).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.zpl", "^XA^XZ")).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.json", DESIGN_JSON)).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.lw", XTC_JSON)).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.xtc", DESIGN_JSON)).toBeUndefined();
    expect(editableOpenedPath(undefined, DESIGN_JSON)).toBeUndefined();
  });
});

describe("openLabelFileText", () => {
  it("无法识别的文件仍落到原来的错误提示", () => {
    expect(openLabelFileText("hello world")).toBe("unknown");
    expect(useLabelStore.getState().userError).not.toBeNull();
  });

  it("别人给的 .zpl 指令文本也按内容识别并导入", () => {
    const zpl = "^XA^FO10,10^A0N,30,30^FDHELLO^FS^XZ";
    useLabelStore.getState().clearUserError();
    expect(classifyLabelFile(zpl)).toBe("zpl");
    expect(openLabelFileText(zpl)).toBe("zpl");
    expect(useLabelStore.getState().userError).toBeNull();
    expect(useLabelStore.getState().pages.flatMap((p) => p.objects).length).toBeGreaterThan(0);
  });

  // 纯 ZPL 不携带密度：打开它不能继承当前标签的 12 dpmm（300 dpi），
  // 否则同一份指令在不同标签页里打开的尺寸会不一样。缺省按 8 点/毫米。
  it("opens plain ZPL at the 203 dpi default, not the open tab's density", () => {
    useLabelStore.setState({ label: { widthMm: 100, heightMm: 60, dpmm: 12 } });
    openLabelFileText("^XA^PW640^LL320^FO10,10^FDX^FS^XZ");
    const label = useLabelStore.getState().label;
    expect(label.dpmm).toBe(8);
    expect(label.widthMm).toBe(80);
    expect(label.heightMm).toBe(40);
  });

  it("keeps .ddl tables at the bottom layer and restores their font metadata", () => {
    const formData = JSON.stringify([
      {
        datas: [
          {
            textList: [{ text: '10-20g' }],
            crossColumns: 1,
            crossRows: 1,
            itemScaleWidth: 40,
            itemScaleHeight: 8,
            fontFamily: '微软雅黑',
            fontSize: 9,
            fontBold: false,
          },
        ],
      },
    ]).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xml = `<?xml version='1.0' encoding='UTF-8'?><DLabel><paper w="57" h="40" printerdpi="203"><labelobjects>
      <drawobj l="4" t="2" w="40" h="5" itemtype="5" alignment="4" fontfamily="微软雅黑" fontsize="9" fontbold="false"><textlist><text value="苏州市越阳电子材料有限公司" /></textlist></drawobj>
      <drawobj l="1" t="1" w="53" h="37" itemtype="12" row="1" column="1" tablelinewidth="0.3" formDataJson="${formData}"/>
    </labelobjects></paper></DLabel>`;
    expect(openLabelFileText(xml)).toBe("ddl");
    const objects = useLabelStore.getState().pages[0]!.objects;
    expect(objects[0]!.type).toBe("table");
    expect(objects[1]!.type).toBe("text");
    // 字体族映射到系统字体文件名，并保留粗细；默认内置粗体会导致字体不像原文件。
    const tableProps = (objects[0] as { props?: { printerFontName?: string } }).props;
    expect(tableProps?.printerFontName).toMatch(/msyh/i);
    const textProps = (objects[1] as { props?: { printerFontName?: string; bold?: boolean } }).props;
    expect(textProps?.printerFontName).toMatch(/msyh/i);
    expect(textProps?.bold).toBeUndefined();
  });

  it("classifies BarTender and NiceLabel XML separately from LWLabel BTXML", () => {
    const lwBtxml = `<BarTenderDocument Version="1.0"><Format/><Payload Encoding="base64">eyJsYWJlbCI6e319</Payload></BarTenderDocument>`;
    expect(classifyLabelFile(lwBtxml)).toBe("btxml");
    expect(classifyLabelFile(`<BarTenderDocument><Format/></BarTenderDocument>`)).toBe("bartender-xml");
    expect(
      classifyLabelFile(`<BarTenderDocument><Format/><Payload>{"label":{}}</Payload></BarTenderDocument>`),
    ).toBe("btxml");
    expect(classifyLabelFile(`<NiceLabelDocument><Page/></NiceLabelDocument>`)).toBe("nicelabel-xml");
    expect(classifyLabelFile(`<labels><label><variable name="A"/></label></labels>`)).toBe("nicelabel-xml");
  });

  it("imports a BarTender XML subset into the canvas", () => {
    const xml = `<BarTenderDocument><Format Units="mm" Dpi="203" Width="100" Height="60"><Objects>
      <Object Type="Textbox" X="10" Y="5"><Property Name="Content">HELLO</Property><Property Name="FontSize">12</Property></Object>
      <Object Type="QRCode" X="70" Y="25"><Property Name="Content">Q1</Property></Object>
    </Objects></Format></BarTenderDocument>`;
    expect(openLabelFileText(xml)).toBe("bartender-xml");
    expect(useLabelStore.getState().userError).toBeNull();
    expect(useLabelStore.getState().pages[0]!.objects.length).toBe(2);
    expect(useLabelStore.getState().label.widthMm).toBe(100);
  });

  it("refuses NiceLabel XML with guidance instead of importing an empty canvas", () => {
    openLabelFileText(`<labels _FORMAT="x"><label><variable name="SN"/></label></labels>`);
    const err = useLabelStore.getState().userError?.message ?? "";
    expect(err).toContain("print data");
    expect(err).toContain("1");
    expect(useLabelStore.getState().pages[0]!.objects.length).toBe(0);
  });
});
