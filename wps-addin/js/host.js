// 宿主适配层：从 WPS 表格读取当前选区的值矩阵
// 只依赖 window.Application（由 WPS 加载项注入）；同时兼容 Node 单测（module.exports）
var WpsSheet = (function () {
    "use strict"

    function app() {
        try { return window.Application } catch (e) { return null }
    }

    function isMatrix(v) {
        return Object.prototype.toString.call(v) === "[object Array]"
    }

    /**
     * 读取当前选区：
     *   { ok:true, matrix:[[...表头],[...数据]...], sheetName:"Sheet1", address:"A1:D12" }
     *   { ok:false, error:"..." }
     * Value2 对多格区域返回二维数组，对单格返回标量，这里统一成二维数组。
     */
    function readSelection() {
        var a = app()
        if (!a) return { ok: false, error: "未连接到 WPS（请在 WPS 表格中使用本加载项）" }
        var sel = null
        try { sel = a.Selection } catch (e0) { sel = null }
        if (!sel) return { ok: false, error: "当前没有打开表格" }
        try {
            var areas = sel.Areas
            if (areas && areas.Count > 1) {
                return { ok: false, error: "请选择连续的单元格区域（不支持多块选区）" }
            }
        } catch (e1) {}
        var values
        try {
            values = sel.Value2
        } catch (e2) {
            return { ok: false, error: "读取选区失败：" + (e2 && e2.message ? e2.message : e2) }
        }
        if (!isMatrix(values)) values = [[values]]
        var matrix = []
        for (var i = 0; i < values.length; i++) {
            var row = values[i]
            matrix.push(isMatrix(row) ? row.slice() : [row])
        }
        var sheetName = ""
        var address = ""
        try { var sh = a.ActiveSheet; if (sh && sh.Name) sheetName = String(sh.Name) } catch (e3) {}
        try { address = String(sel.Address(false, false) || "") } catch (e4) {}
        return { ok: true, matrix: matrix, sheetName: sheetName, address: address }
    }

    return { readSelection: readSelection }
})()

if (typeof module !== "undefined" && module.exports) {
    module.exports = WpsSheet
}